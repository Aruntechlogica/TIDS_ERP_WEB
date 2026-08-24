using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ERP.Application.Common.Interfaces;
using ERP.Persistence;

namespace ERP.API.Controllers;

/// <summary>
/// Aggregated figures for the home dashboard, built from real transaction data
/// (OT_INVOICE_HEAD) and the customer master (OM_CUSTOMER), scoped to the caller's
/// company. Everything is computed in one call:
///   • KPI tiles — this-month value + month-over-month delta for revenue, orders,
///     new customers, and average order value.
///   • Revenue Overview / Order Volume — the last 7 calendar months.
///   • Sales Distribution — revenue share by document type (INVH_TXN_CODE) for the
///     current quarter. There is no "channel" field, so the document type is the
///     closest real equivalent.
/// Revenue uses INVH_TOT_INC_TAX (tax-inclusive document total) across all invoices
/// in the period, regardless of confirm status.
/// </summary>
[Authorize]
[ApiController]
[Route("api/dashboard")]
public class DashboardController : ControllerBase
{
    private readonly ERPDbContext _db;
    private readonly ICurrentUserService _currentUser;

    public DashboardController(ERPDbContext db, ICurrentUserService currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    [HttpGet("summary")]
    public async Task<IActionResult> Summary(CancellationToken ct)
    {
        var comp = _currentUser.CompCode;

        // Company base currency (OM_COMP_PARAMETER PARA_CODE='BASE.CURR'), used to
        // label the money figures. Falls back to AED when the parameter is missing.
        var currency = "AED";
        if (!string.IsNullOrWhiteSpace(comp))
        {
            var baseCurr = await _db.OmCompParameters
                .Where(p => p.ParaCompCode == comp && p.ParaCode == "BASE.CURR")
                .Select(p => p.ParaValue)
                .FirstOrDefaultAsync(ct);
            if (!string.IsNullOrWhiteSpace(baseCurr)) currency = baseCurr.Trim();
        }

        var now = DateTime.Now;
        var monthStart = new DateTime(now.Year, now.Month, 1);
        var prevMonthStart = monthStart.AddMonths(-1);
        var nextMonthStart = monthStart.AddMonths(1);
        // Window covering the 7 months ending with the current one (inclusive).
        var windowStart = monthStart.AddMonths(-6);

        // ── Invoices in the 7-month window: pull the few columns we aggregate, then
        //    group in memory (keeps the SQL trivial and provider-agnostic). ──
        var invq = _db.OtInvoiceHeads.Where(h => h.InvhDt >= windowStart && h.InvhDt < nextMonthStart);
        if (!string.IsNullOrWhiteSpace(comp)) invq = invq.Where(h => h.InvhCompCode == comp);

        var invoices = await invq
            .Select(h => new { h.InvhDt, h.InvhTxnCode, Total = h.InvhTotIncTax ?? 0m })
            .ToListAsync(ct);

        // Monthly buckets (oldest → current), one point per calendar month.
        var months = new List<(DateTime start, string label)>();
        for (var i = 6; i >= 0; i--)
        {
            var m = monthStart.AddMonths(-i);
            months.Add((m, m.ToString("MMM", CultureInfo.InvariantCulture)));
        }

        var revenueSeries = months.Select(m => new
        {
            name = m.label,
            revenue = invoices.Where(x => x.InvhDt >= m.start && x.InvhDt < m.start.AddMonths(1)).Sum(x => x.Total),
        }).ToList();

        var ordersSeries = months.Select(m => new
        {
            name = m.label,
            orders = invoices.Count(x => x.InvhDt >= m.start && x.InvhDt < m.start.AddMonths(1)),
        }).ToList();

        // ── KPI tiles: this month vs last month. ──
        var curInv = invoices.Where(x => x.InvhDt >= monthStart && x.InvhDt < nextMonthStart).ToList();
        var prevInv = invoices.Where(x => x.InvhDt >= prevMonthStart && x.InvhDt < monthStart).ToList();

        decimal curRevenue = curInv.Sum(x => x.Total), prevRevenue = prevInv.Sum(x => x.Total);
        int curOrders = curInv.Count, prevOrders = prevInv.Count;
        decimal curAov = curOrders > 0 ? curRevenue / curOrders : 0m;
        decimal prevAov = prevOrders > 0 ? prevRevenue / prevOrders : 0m;

        // New customers created this month vs last month (customer master).
        var custq = _db.OmCustomers.AsQueryable();
        if (!string.IsNullOrWhiteSpace(comp)) custq = custq.Where(c => c.CustCompCode == comp);
        int curNewCust = await custq.CountAsync(c => c.CustCrDt >= monthStart && c.CustCrDt < nextMonthStart, ct);
        int prevNewCust = await custq.CountAsync(c => c.CustCrDt >= prevMonthStart && c.CustCrDt < monthStart, ct);

        // ── Sales Distribution — revenue share by document type, current quarter. ──
        var qStartMonth = ((now.Month - 1) / 3) * 3 + 1;
        var quarterStart = new DateTime(now.Year, qStartMonth, 1);
        var distribution = invoices
            .Where(x => x.InvhDt >= quarterStart && x.InvhDt < nextMonthStart)
            .GroupBy(x => string.IsNullOrWhiteSpace(x.InvhTxnCode) ? "—" : x.InvhTxnCode)
            .Select(g => new { name = g.Key, revenue = g.Sum(x => x.Total) })
            .Where(g => g.revenue > 0)
            .OrderByDescending(g => g.revenue)
            .ToList();
        var distTotal = distribution.Sum(d => d.revenue);
        var distributionOut = distribution.Select(d => new
        {
            name = d.name,
            value = distTotal > 0 ? Math.Round(d.revenue / distTotal * 100m, 1) : 0m,
            revenue = d.revenue,
        }).ToList();

        return Ok(new
        {
            currency,
            kpis = new
            {
                revenue = Kpi(curRevenue, prevRevenue),
                orders = Kpi(curOrders, prevOrders),
                newCustomers = Kpi(curNewCust, prevNewCust),
                avgOrderValue = Kpi(curAov, prevAov),
            },
            revenueSeries,
            ordersSeries,
            distribution = distributionOut,
        });
    }

    // Build a KPI cell: current value + month-over-month delta %. When the prior
    // period is zero, the delta is reported as 0 (nothing to compare against) rather
    // than a misleading +100%.
    private static object Kpi(decimal current, decimal previous)
    {
        decimal deltaPct = previous != 0 ? Math.Round((current - previous) / previous * 100m, 1) : 0m;
        return new { value = current, deltaPct, up = deltaPct >= 0 };
    }
}
