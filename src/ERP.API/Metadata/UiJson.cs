using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.Unicode;

namespace ERP.API.Metadata;

/// <summary>Serializer settings shared by everything that reads or writes UI metadata JSON.</summary>
public static class UiJson
{
    // Keep Arabic (and every other script) as real characters instead of \uXXXX escapes,
    // while still escaping the HTML-sensitive ones. Smaller payloads, readable CLOBs.
    private static readonly JavaScriptEncoder Encoder = JavaScriptEncoder.Create(UnicodeRanges.All);

    /// <summary>For the stored server definition (UI_PUBLISHED.PUB_JSON): every non-null value written.</summary>
    public static readonly JsonSerializerOptions Stored = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        Encoder = Encoder,
    };

    /// <summary>
    /// For what the browser receives: also drops false / 0 defaults to keep payloads small.
    /// Client DTOs make any number that can legitimately be 0 (min, max) nullable.
    /// </summary>
    public static readonly JsonSerializerOptions Client = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingDefault,
        Encoder = Encoder,
    };

    /// <summary>Hex SHA-256 — the change-detection hash and the base of every ETag.</summary>
    public static string Hash(string text) => Hash(Encoding.UTF8.GetBytes(text));

    public static string Hash(byte[] bytes) => Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();

    /// <summary>Parses a JSON column. Null/blank → null. Throws <see cref="JsonException"/> on bad JSON.</summary>
    public static JsonElement? Parse(string? text)
    {
        if (string.IsNullOrWhiteSpace(text)) return null;
        using var doc = JsonDocument.Parse(text);
        return doc.RootElement.Clone();
    }
}
