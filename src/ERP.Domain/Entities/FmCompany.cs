namespace ERP.Domain.Entities;

public class FmCompany
{
    public string CompCode { get; set; } = string.Empty;
    public string CompName { get; set; } = string.Empty;
    public string? ClientId { get; set; }
}
