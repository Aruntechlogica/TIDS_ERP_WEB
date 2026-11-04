using System.Text.Json;
using ERP.Application.Common.Interfaces;

namespace ERP.API.Metadata;

/// <summary>
/// Field actions — "+ Attach …" at the foot of a dropdown, which adds what its list is missing without leaving the
/// document (docs/SALES_PARITY.md H10): a customer to the picked division, a term / currency / salesman to the picked
/// customer. A UI_ACTION with ACT_PLACE = 'FIELD' and ACT_TYPE = 'HOOK' names one of these handlers (ACT_TARGET), so
/// the database only ever chooses among code that exists; ACT_PARAMS says which field it sits on, which hidden fields
/// the small form asks for ("inputs"), which of them the field takes afterwards ("pick"), and how the handler's
/// arguments are read from the form ("args": default specs — {"field"}, {"ctx"}, {"const"}, {"menu"}).
/// The writes are the ones the old Sales pages made (SalesMastersController, MasterController); the company is always
/// the user's active one.
/// </summary>
public static class UiFieldActions
{
    public delegate Task<string?> Run(ISqlQuery sql, UiRequestCtx ctx, IReadOnlyDictionary<string, object?> args, CancellationToken ct);

    /// <summary>A handler: the arguments it needs, those it may take, and what it does (an error message, or null).</summary>
    public sealed record Handler(IReadOnlyList<string> Required, IReadOnlyList<string> Optional, Run Execute);

    public static readonly IReadOnlyDictionary<string, Handler> All = new Dictionary<string, Handler>(StringComparer.Ordinal)
    {
        ["sales.attachCustomer"] = new(["cust", "divn", "sm"], ["credit"], AttachCustomerAsync),
        ["sales.attachTerm"] = new(["cust", "term"], ["divn"], AttachTermAsync),
        ["sales.attachCurrency"] = new(["cust", "curr"], [], AttachCurrencyAsync),
        ["sales.attachSalesman"] = new(["cust", "divn", "sm"], [], AttachSalesmanAsync),
    };

    private static string S(IReadOnlyDictionary<string, object?> a, string k) => (a.GetValueOrDefault(k) as string ?? Convert.ToString(a.GetValueOrDefault(k)) ?? "").Trim();
    private static string Uid(UiRequestCtx ctx) => string.IsNullOrWhiteSpace(ctx.UserId) ? "SYSTEM" : ctx.UserId!;

    /// <summary>The customer becomes a credit customer of the active company and the division, with its salesman and
    /// credit limit — SalesMastersController.AddCustomerCompanyDivision.</summary>
    private static async Task<string?> AttachCustomerAsync(ISqlQuery sql, UiRequestCtx ctx, IReadOnlyDictionary<string, object?> a, CancellationToken ct)
    {
        var (cust, divn, sm, comp) = (S(a, "cust"), S(a, "divn"), S(a, "sm"), ctx.CompCode ?? "");
        var credit = a.GetValueOrDefault("credit") is decimal c ? c : 0m;
        if (await sql.ExecuteScalarAsync<decimal?>(
                "SELECT 1 FROM OM_CUST_COMP_DIVN WHERE CCDO_COMP_CODE = :comp AND CCDO_CUST_CODE = :cust AND CCDO_DIVN_CODE = :divn AND ROWNUM = 1",
                new { comp, cust, divn }, ct) == 1m)
            return null;   // already attached: picking it is all that's left
        var uid = Uid(ctx);
        await sql.ExecuteAsync("""
            INSERT INTO OM_CUST_COMP (CCO_CUST_CODE, CCO_COMP_CODE, CCO_CREDIT_LIMIT, CCO_FRZ_FLAG, CCO_CR_UID, CCO_CR_DT)
            SELECT :cust, :comp, :credit, 'N', :uid, SYSDATE FROM DUAL
             WHERE NOT EXISTS (SELECT 1 FROM OM_CUST_COMP WHERE CCO_CUST_CODE = :cust AND CCO_COMP_CODE = :comp)
            """, new { cust, comp, credit, uid }, ct);
        await sql.ExecuteAsync("DELETE FROM OM_CUST_CREDIT_DIV WHERE CD_COMP_CODE = :comp AND CD_CUST_CODE = :cust AND CD_DIVN_CODE = :divn",
            new { comp, cust, divn }, ct);
        await sql.ExecuteAsync("""
            INSERT INTO OM_CUST_COMP_DIVN (CCDO_COMP_CODE, CCDO_CUST_CODE, CCDO_DIVN_CODE, CCDO_SM_CODE, CCDO_PL_SEARCH_LVL, CCDO_PAY_TYPE,
                                           CCDO_CREDIT_LIMIT, CCDO_BLACK_LISTED_YN, CCDO_GREY_LISTED_YN, CCDO_FRZ_FLAG, CCDO_CR_UID, CCDO_CR_DT)
            VALUES (:comp, :cust, :divn, :sm, 0, 'CR', :credit, 'N', 'N', 'N', :uid, SYSDATE)
            """, new { comp, cust, divn, sm, credit, uid }, ct);
        return null;
    }

    /// <summary>A payment term for the customer in the active company (and division) — the Customer master's Payment
    /// Details row (OM_CUST_PAYMENT_TERM), as the old page's "Attach a term" created it.</summary>
    private static async Task<string?> AttachTermAsync(ISqlQuery sql, UiRequestCtx ctx, IReadOnlyDictionary<string, object?> a, CancellationToken ct)
    {
        var (cust, term, divn, comp) = (S(a, "cust"), S(a, "term"), S(a, "divn"), ctx.CompCode ?? "");
        await sql.ExecuteAsync("""
            INSERT INTO OM_CUST_PAYMENT_TERM (CPT_SYS_ID, CPT_CUST_CODE, CPT_COMP_CODE, CPT_DIVN_CODE, CPT_TERM_CODE, CPT_FRZ_FLAG, CPT_CR_UID, CPT_CR_DT)
            SELECT (SELECT NVL(MAX(CPT_SYS_ID), 0) + 1 FROM OM_CUST_PAYMENT_TERM), :cust, :comp, :divn, :term, 'N', :uid, SYSDATE FROM DUAL
             WHERE NOT EXISTS (SELECT 1 FROM OM_CUST_PAYMENT_TERM WHERE CPT_CUST_CODE = :cust AND CPT_COMP_CODE = :comp
                                  AND NVL(CPT_DIVN_CODE, '~') = NVL(:divn, '~') AND CPT_TERM_CODE = :term)
            """, new { cust, comp, divn = divn.Length > 0 ? divn : null, term, uid = Uid(ctx) }, ct);
        return null;
    }

    /// <summary>A currency for the customer's sub-account (FM_SUB_CURR; the customer code when it has none), as the
    /// Customer master's Currency panel adds it.</summary>
    private static async Task<string?> AttachCurrencyAsync(ISqlQuery sql, UiRequestCtx ctx, IReadOnlyDictionary<string, object?> a, CancellationToken ct)
    {
        var (cust, curr) = (S(a, "cust"), S(a, "curr"));
        var sub = await sql.ExecuteScalarAsync<string?>("SELECT NVL(TRIM(CUST_SUB_ACNT_CODE), CUST_CODE) FROM OM_CUSTOMER WHERE CUST_CODE = :cust", new { cust }, ct);
        if (sub is null) return $"No customer '{cust}'.";
        await sql.ExecuteAsync("""
            INSERT INTO FM_SUB_CURR (SCURR_SYS_ID, SCURR_SUB_ACNT_CODE, SCURR_CURR_CODE, SCURR_FRZ_FLAG, SCURR_CR_UID, SCURR_CR_DT)
            SELECT (SELECT NVL(MAX(SCURR_SYS_ID), 0) + 1 FROM FM_SUB_CURR), :sub, :curr, 'N', :uid, SYSDATE FROM DUAL
             WHERE NOT EXISTS (SELECT 1 FROM FM_SUB_CURR WHERE SCURR_SUB_ACNT_CODE = :sub AND SCURR_CURR_CODE = :curr)
            """, new { sub, curr, uid = Uid(ctx) }, ct);
        return null;
    }

    /// <summary>The customer's salesman for the active company and division (one per customer and division, so this
    /// replaces it), with the salesman added to that company and division — SalesMastersController.UpdateCustCompDivnSalesman.</summary>
    private static async Task<string?> AttachSalesmanAsync(ISqlQuery sql, UiRequestCtx ctx, IReadOnlyDictionary<string, object?> a, CancellationToken ct)
    {
        var (cust, divn, sm, comp, uid) = (S(a, "cust"), S(a, "divn"), S(a, "sm").ToUpperInvariant(), ctx.CompCode ?? "", Uid(ctx));
        await sql.ExecuteAsync("""
            INSERT INTO OM_SALESMAN_COMP (SMC_CODE, SMC_COMP_CODE, SMC_FRZ_FLAG, SMC_CR_UID, SMC_CR_DT)
            SELECT :sm, :comp, 'N', :uid, SYSDATE FROM DUAL
             WHERE NOT EXISTS (SELECT 1 FROM OM_SALESMAN_COMP WHERE SMC_CODE = :sm AND SMC_COMP_CODE = :comp)
            """, new { sm, comp, uid }, ct);
        await sql.ExecuteAsync("""
            INSERT INTO OM_SALESMAN_COMP_DIVN (SMCD_CODE, SMCD_COMP_CODE, SMCD_DIVN_CODE, SMCD_FRZ_FLAG, SMCD_CR_UID, SMCD_CR_DT)
            SELECT :sm, :comp, :divn, 'N', :uid, SYSDATE FROM DUAL
             WHERE NOT EXISTS (SELECT 1 FROM OM_SALESMAN_COMP_DIVN WHERE SMCD_CODE = :sm AND SMCD_COMP_CODE = :comp AND SMCD_DIVN_CODE = :divn)
            """, new { sm, comp, divn, uid }, ct);
        var updated = await sql.ExecuteAsync("""
            UPDATE OM_CUST_COMP_DIVN SET CCDO_SM_CODE = :sm, CCDO_UPD_UID = :uid, CCDO_UPD_DT = SYSDATE
             WHERE CCDO_COMP_CODE = :comp AND CCDO_CUST_CODE = :cust AND CCDO_DIVN_CODE = :divn
            """, new { sm, comp, cust, divn, uid }, ct);
        return updated == 0 ? "The customer is not attached to this division — attach it first (Customer → Attach)." : null;
    }

    /// <summary>A posted form value as the handler takes it: text trimmed, a number as decimal, empty as null.</summary>
    public static object? Value(JsonElement v) => v.ValueKind switch
    {
        JsonValueKind.String => v.GetString() is { Length: > 0 } s ? s.Trim() : null,
        JsonValueKind.Number => v.GetDecimal(),
        JsonValueKind.True => "Y",
        JsonValueKind.False => "N",
        _ => null,
    };
}
