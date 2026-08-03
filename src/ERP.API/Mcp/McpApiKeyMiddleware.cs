namespace ERP.API.Mcp;

/// <summary>
/// Gates the MCP endpoint with a single shared API key so it can be exposed to an AI
/// client (ChatGPT, Claude Desktop/Code) without a full ERP login, yet not be wide open.
///
/// The client sends the key in the <c>X-API-Key</c> header (or <c>Authorization: Bearer</c>).
/// The expected value comes from configuration key <c>Mcp:ApiKey</c>. If that key is not
/// configured the endpoint is refused entirely rather than left unprotected.
/// </summary>
public static class McpApiKeyMiddleware
{
    private const string HeaderName = "X-API-Key";

    public static IApplicationBuilder UseMcpApiKey(this IApplicationBuilder app, string pathPrefix)
    {
        return app.Use(async (context, next) =>
        {
            if (!context.Request.Path.StartsWithSegments(pathPrefix))
            {
                await next();
                return;
            }

            var config = context.RequestServices.GetRequiredService<IConfiguration>();
            var expected = config["Mcp:ApiKey"];

            if (string.IsNullOrWhiteSpace(expected))
            {
                context.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
                await context.Response.WriteAsync("MCP endpoint is not configured (missing Mcp:ApiKey).");
                return;
            }

            if (!TryGetSuppliedKey(context, out var supplied) ||
                !CryptographicEquals(supplied, expected))
            {
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                await context.Response.WriteAsync("Missing or invalid API key.");
                return;
            }

            await next();
        });
    }

    private static bool TryGetSuppliedKey(HttpContext context, out string key)
    {
        if (context.Request.Headers.TryGetValue(HeaderName, out var header) &&
            !string.IsNullOrWhiteSpace(header))
        {
            key = header.ToString();
            return true;
        }

        var auth = context.Request.Headers.Authorization.ToString();
        if (auth.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            key = auth["Bearer ".Length..].Trim();
            return key.Length > 0;
        }

        // Fallback: the key in the query string (…/mcp?key=…). This exists because the
        // claude.ai / ChatGPT connector UIs cannot send a custom header — they only take
        // a URL. Query strings can appear in proxy/server logs, so prefer the header for
        // machine-to-machine clients (Claude Desktop/Code) and use this only for web UIs.
        if (context.Request.Query.TryGetValue("key", out var q) && !string.IsNullOrWhiteSpace(q))
        {
            key = q.ToString();
            return true;
        }

        key = string.Empty;
        return false;
    }

    // Constant-time comparison so a wrong key cannot be guessed byte-by-byte via timing.
    private static bool CryptographicEquals(string a, string b) =>
        System.Security.Cryptography.CryptographicOperations.FixedTimeEquals(
            System.Text.Encoding.UTF8.GetBytes(a),
            System.Text.Encoding.UTF8.GetBytes(b));
}
