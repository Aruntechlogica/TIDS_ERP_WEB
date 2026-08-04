using Dapper;
using Elsa.Extensions;
using Elsa.Workflows;
using Elsa.Workflows.Attributes;
using Elsa.Workflows.Models;
using Microsoft.Extensions.Configuration;
using Oracle.ManagedDataAccess.Client;

namespace ERP.Workflows.Studio.Activities;

/// <summary>
/// Faithful reproduction of the Oracle trigger OM_CUSTOMER_TRG01 as an editable
/// designer block: keeps FM_CUSTOMER in sync with OM_CUSTOMER.
///   INSERT → the trigger's 5-column insert
///   UPDATE → the trigger's full column update (by CUST_CODE)
///   DELETE → delete by CUST_CODE
/// Runs against the ERP Oracle DB (Erp:OracleConnectionString).
/// </summary>
[Activity("ERP", "Customer", "Sync a customer to FM_CUSTOMER (exact OM_CUSTOMER_TRG01 logic).")]
public class SyncCustomerActivity : CodeActivity
{
    [Input(Description = "Operation: INSERT, UPDATE or DELETE.")]
    public Input<string> Operation { get; set; } = default!;

    // ── Key + insert columns (CUST_CODE max 6, CUST_SHORT_NAME is NOT NULL in FM_CUSTOMER) ──
    [Input(Description = "CUST_CODE (max 6 chars).")] public Input<string> CustomerCode { get; set; } = default!;
    [Input(Description = "CUST_NAME.")] public Input<string?> CustomerName { get; set; } = default!;
    [Input(Description = "CUST_SHORT_NAME (required for INSERT).")] public Input<string?> ShortName { get; set; } = default!;
    [Input(Description = "CUST_MAIN_ACNT_CODE.")] public Input<string?> MainAccountCode { get; set; } = default!;
    [Input(Description = "CUST_VAT_NO.")] public Input<string?> VatNo { get; set; } = default!;

    // ── Extra columns the trigger's UPDATE sets ──
    [Input(Description = "CUST_LONG_NAME.")] public Input<string?> LongName { get; set; } = default!;
    [Input(Description = "CUST_INV_ADD_1.")] public Input<string?> InvAdd1 { get; set; } = default!;
    [Input(Description = "CUST_INV_ADD_2.")] public Input<string?> InvAdd2 { get; set; } = default!;
    [Input(Description = "CUST_INV_ADD_3.")] public Input<string?> InvAdd3 { get; set; } = default!;
    [Input(Description = "CUST_DEL_ADD_1.")] public Input<string?> DelAdd1 { get; set; } = default!;
    [Input(Description = "CUST_DEL_ADD_2.")] public Input<string?> DelAdd2 { get; set; } = default!;
    [Input(Description = "CUST_DEL_ADD_3.")] public Input<string?> DelAdd3 { get; set; } = default!;
    [Input(Description = "CUST_CONTACT.")] public Input<string?> Contact { get; set; } = default!;
    [Input(Description = "CUST_PHONE.")] public Input<string?> Phone { get; set; } = default!;
    [Input(Description = "CUST_TELEX_FAX.")] public Input<string?> TelexFax { get; set; } = default!;
    [Input(Description = "CUST_COU_CODE.")] public Input<string?> CouCode { get; set; } = default!;
    [Input(Description = "CUST_CIT_CODE.")] public Input<string?> CitCode { get; set; } = default!;
    [Input(Description = "CUST_ARE_CODE.")] public Input<string?> AreCode { get; set; } = default!;
    [Input(Description = "CUST_CG_CODE.")] public Input<string?> CgCode { get; set; } = default!;
    [Input(Description = "CUST_CREDIT_CONTROL_YN.")] public Input<string?> CreditControlYn { get; set; } = default!;
    [Input(Description = "CUST_REGULAR_YN.")] public Input<string?> RegularYn { get; set; } = default!;
    [Input(Description = "CUST_FRZ_FLAG.")] public Input<string?> FrzFlag { get; set; } = default!;
    [Input(Description = "CUST_CR_UID.")] public Input<string?> CrUid { get; set; } = default!;
    [Input(Description = "CUST_CR_DT (yyyy-MM-dd).")] public Input<DateTime?> CrDt { get; set; } = default!;
    [Input(Description = "CUST_UPD_UID.")] public Input<string?> UpdUid { get; set; } = default!;
    [Input(Description = "CUST_UPD_DT (yyyy-MM-dd).")] public Input<DateTime?> UpdDt { get; set; } = default!;
    [Input(Description = "CUST_CHECK_REQ_YN.")] public Input<string?> CheckReqYn { get; set; } = default!;
    [Input(Description = "CUST_TRADE_LICENSE_EXP_DT (yyyy-MM-dd).")] public Input<DateTime?> TradeLicenseExpDt { get; set; } = default!;

    protected override async ValueTask ExecuteAsync(ActivityExecutionContext context)
    {
        var config = context.GetRequiredService<IConfiguration>();
        var connStr = config["Erp:OracleConnectionString"];
        if (string.IsNullOrWhiteSpace(connStr))
            throw new InvalidOperationException("Erp:OracleConnectionString is not configured on the Studio server.");

        var op = (context.Get(Operation) ?? "").Trim().ToUpperInvariant();
        var code = context.Get(CustomerCode);
        var ct = context.CancellationToken;

        var p = new DynamicParameters();
        p.Add("code", code);
        p.Add("name", context.Get(CustomerName));
        p.Add("shortName", context.Get(ShortName));
        p.Add("mainAcnt", context.Get(MainAccountCode));
        p.Add("vatNo", context.Get(VatNo));
        p.Add("longName", context.Get(LongName));
        p.Add("invAdd1", context.Get(InvAdd1)); p.Add("invAdd2", context.Get(InvAdd2)); p.Add("invAdd3", context.Get(InvAdd3));
        p.Add("delAdd1", context.Get(DelAdd1)); p.Add("delAdd2", context.Get(DelAdd2)); p.Add("delAdd3", context.Get(DelAdd3));
        p.Add("contact", context.Get(Contact));
        p.Add("phone", context.Get(Phone));
        p.Add("telexFax", context.Get(TelexFax));
        p.Add("couCode", context.Get(CouCode)); p.Add("citCode", context.Get(CitCode)); p.Add("areCode", context.Get(AreCode));
        p.Add("cgCode", context.Get(CgCode));
        p.Add("creditControlYn", context.Get(CreditControlYn));
        p.Add("regularYn", context.Get(RegularYn));
        p.Add("frzFlag", context.Get(FrzFlag));
        p.Add("crUid", context.Get(CrUid));
        p.Add("crDt", context.Get(CrDt));
        p.Add("updUid", context.Get(UpdUid));
        p.Add("updDt", context.Get(UpdDt));
        p.Add("checkReqYn", context.Get(CheckReqYn));
        p.Add("tradeLicExpDt", context.Get(TradeLicenseExpDt));

        await using var conn = new OracleConnection(connStr);
        await conn.OpenAsync(ct);

        string sql = op switch
        {
            "INSERT" =>
                "INSERT INTO FM_CUSTOMER (CUST_CODE, CUST_NAME, CUST_SHORT_NAME, CUST_MAIN_ACNT_CODE, CUST_VAT_NO) " +
                "VALUES (:code, :name, :shortName, :mainAcnt, :vatNo)",

            "UPDATE" =>
                "UPDATE FM_CUSTOMER SET " +
                "CUST_NAME = :name, CUST_SHORT_NAME = :shortName, CUST_LONG_NAME = :longName, " +
                "CUST_MAIN_ACNT_CODE = :mainAcnt, CUST_INV_ADD_1 = :invAdd1, CUST_INV_ADD_2 = :invAdd2, CUST_INV_ADD_3 = :invAdd3, " +
                "CUST_DEL_ADD_1 = :delAdd1, CUST_DEL_ADD_2 = :delAdd2, CUST_DEL_ADD_3 = :delAdd3, " +
                "CUST_CONTACT = :contact, CUST_PHONE = :phone, CUST_TELEX_FAX = :telexFax, " +
                "CUST_COU_CODE = :couCode, CUST_CIT_CODE = :citCode, CUST_ARE_CODE = :areCode, CUST_CG_CODE = :cgCode, " +
                "CUST_CREDIT_CONTROL_YN = :creditControlYn, CUST_REGULAR_YN = :regularYn, CUST_FRZ_FLAG = :frzFlag, " +
                "CUST_CR_UID = :crUid, CUST_CR_DT = :crDt, CUST_UPD_UID = :updUid, CUST_UPD_DT = :updDt, " +
                "CUST_CHECK_REQ_YN = :checkReqYn, CUST_TRADE_LICENSE_EXP_DT = :tradeLicExpDt, CUST_VAT_NO = :vatNo " +
                "WHERE CUST_CODE = :code",

            "DELETE" => "DELETE FROM FM_CUSTOMER WHERE CUST_CODE = :code",

            _ => throw new InvalidOperationException($"Unknown operation '{op}'. Use INSERT, UPDATE or DELETE.")
        };

        await conn.ExecuteAsync(new CommandDefinition(sql, p, cancellationToken: ct));
    }
}
