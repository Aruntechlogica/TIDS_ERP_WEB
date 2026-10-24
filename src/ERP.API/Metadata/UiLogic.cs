using System.Globalization;
using System.Text.Json;

namespace ERP.API.Metadata;

/// <summary>
/// The JSON-Logic subset metadata rules may use (visible / readonly / required / calc /
/// enable rules). frontend/src/lib/ui/logic.ts implements the same operators with the same
/// semantics, so a field hidden or required in the browser is judged the same way when the
/// server validates the save. <see cref="Ops"/> is what UiCompiler accepts.
/// </summary>
public static class UiLogic
{
    public static readonly IReadOnlySet<string> Ops = new HashSet<string>(StringComparer.Ordinal)
    {
        "==", "===", "!=", "!==", ">", ">=", "<", "<=", "!", "!!", "and", "or", "if", "?:",
        "in", "cat", "+", "-", "*", "/", "%", "min", "max", "var", "missing",
        // ERP additions (same in logic.ts):
        "monthStart",   // {"monthStart":[{"var":"ghDt"}]} → first day of that month
        "round",        // {"round":[x, 3]} → x rounded half away from zero (Oracle ROUND)
        "sumOf",        // {"sumOf":["items","giFcVal"]} → total of a field over a line source
    };

    /// <param name="vars">Resolves a {"var":…} name (field id, "$ctx.x", "$parent.x") to its value.</param>
    public static object? Eval(JsonElement rule, Func<string, object?> vars)
    {
        switch (rule.ValueKind)
        {
            case JsonValueKind.Array:
                return rule.EnumerateArray().Select(e => Eval(e, vars)).ToList();
            case JsonValueKind.Object:
                break;
            default:
                return Literal(rule);
        }

        var op = rule.EnumerateObject().First();
        var args = op.Value.ValueKind == JsonValueKind.Array ? op.Value.EnumerateArray().ToList() : [op.Value];
        object? A(int i) => i < args.Count ? Eval(args[i], vars) : null;

        switch (op.Name)
        {
            case "var":
                var name = A(0)?.ToString() ?? "";
                var v = vars(name);
                return v is null || (v is string s0 && s0.Length == 0) ? (args.Count > 1 ? A(1) : v) : v;
            case "missing":
                return args.Select((_, i) => A(i)?.ToString() ?? "")
                    .Where(n => vars(n) is null or "").Cast<object?>().ToList();
            case "==": return LooseEq(A(0), A(1));
            case "!=": return !LooseEq(A(0), A(1));
            case "===": return StrictEq(A(0), A(1));
            case "!==": return !StrictEq(A(0), A(1));
            case "<" or "<=" or ">" or ">=":
                // {"<":[a,b,c]} is "between": a < b < c.
                var nums = args.Select((_, i) => Num(A(i))).ToList();
                bool Cmp(double x, double y) => op.Name switch { "<" => x < y, "<=" => x <= y, ">" => x > y, _ => x >= y };
                return nums.Count >= 2 && Cmp(nums[0], nums[1]) && (nums.Count < 3 || Cmp(nums[1], nums[2]));
            case "!": return !Truthy(A(0));
            case "!!": return Truthy(A(0));
            case "and":
            {
                object? last = true;
                for (var i = 0; i < args.Count; i++) { last = A(i); if (!Truthy(last)) return last; }
                return last;
            }
            case "or":
            {
                object? last = false;
                for (var i = 0; i < args.Count; i++) { last = A(i); if (Truthy(last)) return last; }
                return last;
            }
            case "if" or "?:":
                for (var i = 0; i + 1 < args.Count; i += 2)
                    if (Truthy(A(i))) return A(i + 1);
                return args.Count % 2 == 1 ? A(args.Count - 1) : null;
            case "in":
                var needle = A(0);
                return A(1) switch
                {
                    string hay => hay.Contains(Str(needle), StringComparison.Ordinal),
                    IEnumerable<object?> list => list.Any(x => StrictEq(x, needle) || LooseEq(x, needle)),
                    _ => false,
                };
            case "cat": return string.Concat(args.Select((_, i) => Str(A(i))));
            case "+": return args.Select((_, i) => Num(A(i))).Sum();
            case "*": return args.Select((_, i) => Num(A(i))).Aggregate(1d, (x, y) => x * y);
            case "-": return args.Count == 1 ? -Num(A(0)) : Num(A(0)) - Num(A(1));
            case "/": return Num(A(0)) / Num(A(1));
            case "%": return Num(A(0)) % Num(A(1));
            case "monthStart":
                return A(0) switch
                {
                    DateTime d => new DateTime(d.Year, d.Month, 1),
                    string s when DateTime.TryParse(s, CultureInfo.InvariantCulture, DateTimeStyles.None, out var d) => new DateTime(d.Year, d.Month, 1),
                    _ => null,
                };
            case "round":
                var digits = args.Count > 1 ? (int)Num(A(1)) : 0;
                return Math.Round(Num(A(0)), Math.Clamp(digits, 0, 15), MidpointRounding.AwayFromZero);
            case "sumOf":
                // The engine resolves "$sum:<source>.<field>" over the document's lines.
                return Num(vars($"$sum:{A(0)}.{A(1)}"));
            case "min": return args.Count == 0 ? null : args.Select((_, i) => Num(A(i))).Min();
            case "max": return args.Count == 0 ? null : args.Select((_, i) => Num(A(i))).Max();
            default:
                throw new InvalidOperationException($"Unsupported JSON-Logic operator '{op.Name}'.");
        }
    }

    public static bool Truthy(object? v) => v switch
    {
        null => false,
        bool b => b,
        string s => s.Length > 0,
        double d => d != 0 && !double.IsNaN(d),
        decimal m => m != 0,
        int i => i != 0,
        long l => l != 0,
        IEnumerable<object?> list => list.Any(),
        _ => true,
    };

    private static object? Literal(JsonElement e) => e.ValueKind switch
    {
        JsonValueKind.String => e.GetString(),
        JsonValueKind.Number => e.GetDouble(),
        JsonValueKind.True => true,
        JsonValueKind.False => false,
        _ => null,
    };

    private static bool IsNumeric(object? v) => v is double or decimal or int or long;

    private static double Num(object? v) => v switch
    {
        null => 0,
        double d => d,
        decimal m => (double)m,
        int i => i,
        long l => l,
        bool b => b ? 1 : 0,
        string s when double.TryParse(s, NumberStyles.Float, CultureInfo.InvariantCulture, out var d) => d,
        _ => double.NaN,
    };

    private static string Str(object? v) => v switch
    {
        null => "",
        bool b => b ? "true" : "false",
        double d => d.ToString(CultureInfo.InvariantCulture),
        decimal m => m.ToString(CultureInfo.InvariantCulture),
        DateTime dt => dt.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
        _ => v.ToString() ?? "",
    };

    // JS-style loose equality, restricted to the cases ERP rules meet: numbers compare as
    // numbers (so "5" == 5), null only equals null, everything else compares as text.
    private static bool LooseEq(object? a, object? b)
    {
        if (a is null || b is null) return a is null && b is null;
        if (IsNumeric(a) || IsNumeric(b)) return Num(a) == Num(b);
        if (a is bool || b is bool) return Truthy(a) == Truthy(b);
        return Str(a) == Str(b);
    }

    private static bool StrictEq(object? a, object? b)
    {
        if (a is null || b is null) return a is null && b is null;
        if (IsNumeric(a) && IsNumeric(b)) return Num(a) == Num(b);
        return a.GetType() == b.GetType() && Equals(a, b);
    }
}
