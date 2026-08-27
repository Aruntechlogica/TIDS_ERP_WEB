using FluentValidation;
using Microsoft.EntityFrameworkCore;
using ERP.API.Controllers;
using ERP.Application.Common.Interfaces;

namespace ERP.API.Validation;

/// <summary>
/// FluentValidation port of the Oracle trigger TRG_CHECK_INV_DATE
/// (BEFORE INSERT ON OT_INVOICE_HEAD). This is a pure GUARD — it writes nothing,
/// it only rejects an invoice whose date falls outside the company's current
/// accounting month, the app-layer equivalent of RAISE_APPLICATION_ERROR.
///
/// Applied on the CREATE path only, mirroring the trigger's INSERT timing.
///
/// The trigger's window (with the "Multiplex International" 2-day grace):
///     start = TO_DATE(CPMTH param, 'YYYYMM')                      (1st of the month)
///     end   = LAST_DAY(that month) + 2 days
/// and requires TRUNC(:NEW.INVH_DT) BETWEEN start AND end.
///
/// NOTE: the trigger also carried an `IF :NEW.INVH_STATUS = 0 THEN
/// RAISE(... 'Cancelation Not Allowed')` block, but it sat AFTER an IF that always
/// RETURNs or RAISEs, so it was unreachable dead code; the create DTO has no
/// status input either, so it is intentionally not ported.
/// </summary>
public sealed class InvoiceDtoValidator : AbstractValidator<InvoiceDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUser;

    public InvoiceDtoValidator(IApplicationDbContext context, ICurrentUserService currentUser)
    {
        _context = context;
        _currentUser = currentUser;

        // TRG_CHECK_INV_DATE — the reachable rule: the invoice date must fall in the
        // company's current accounting month (CPMTH) window. Modelled on the whole
        // DTO because the check needs both the date and the company code.
        RuleFor(x => x)
            .MustAsync(BeInCurrentPeriod)
            .WithName(nameof(InvoiceDto.Date))
            .WithErrorCode("-20001")
            .WithMessage("Sales date must be in the Current month");

        // TRG_BLOCK_RET_INVOICE — CRI (Wholesale Credit Invoice) cannot be raised
        // against customer WC0003 (Retail Division). Modelled on the DTO so the
        // rule sees TxnCode AND CustCode together, matching the trigger's WHEN +
        // body pair. Kept hard-coded to mirror the trigger; lift into a lookup
        // (e.g. OM_TXN_BLOCKED_CUST) once a second such rule shows up.
        RuleFor(x => x)
            .Must(x => !IsBlockedRetailCri(x.TxnCode, x.CustCode))
            .WithName(nameof(InvoiceDto.CustCode))
            .WithErrorCode("-20011")
            .WithMessage("You are not permitted to invoice to Retail Division");
    }

    private static bool IsBlockedRetailCri(string? txnCode, string? custCode) =>
        string.Equals(txnCode?.Trim(), "CRI", StringComparison.OrdinalIgnoreCase) &&
        string.Equals(custCode?.Trim(), "WC0003", StringComparison.OrdinalIgnoreCase);

    private async Task<bool> BeInCurrentPeriod(InvoiceDto dto, CancellationToken ct)
    {
        // INVH_COMP_CODE is resolved exactly as InvoiceController.Create does.
        var comp = _currentUser.CompCode ?? dto.CompCode ?? "";
        var invDate = (dto.Date ?? DateTime.Now).Date;

        // The CPMTH parameter is the current accounting month as a 'YYYYMM' string.
        var paraValue = await _context.OmCompParameters
            .Where(p => p.ParaCompCode == comp && p.ParaCode == "CPMTH")
            .Select(p => p.ParaValue)
            .FirstOrDefaultAsync(ct);

        // No CPMTH row → the trigger's SELECT ... INTO would raise NO_DATA_FOUND and
        // block the insert; reject here too rather than silently allowing any date.
        if (string.IsNullOrWhiteSpace(paraValue) || paraValue.Length < 6
            || !int.TryParse(paraValue.Substring(0, 4), out var yr)
            || !int.TryParse(paraValue.Substring(4, 2), out var mth)
            || mth < 1 || mth > 12)
            return false;

        // Oracle: start = TO_DATE(value,'YYYYMM') (1st of month);
        //         end   = LAST_DAY(that month) + 2 days.
        var startDt = new DateTime(yr, mth, 1);
        var endDt = startDt.AddMonths(1).AddDays(-1).AddDays(2);   // last day + 2

        return invDate >= startDt.Date && invDate <= endDt.Date;
    }
}
