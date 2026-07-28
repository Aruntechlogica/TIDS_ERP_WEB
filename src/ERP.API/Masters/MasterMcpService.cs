using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Text.Json;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using ERP.Application.Common.Interfaces;
using ERP.Persistence;

namespace ERP.API.Masters;

/// <summary>
/// Master read/write for the MCP surface, so an AI client can create master records
/// from a spoken description (e.g. "add customer …"). It reuses <see cref="MasterRegistry"/>
/// exactly like the HTTP controller: only registered CLR properties are ever written,
/// EF maps them to the real columns, and the create is stamped from the caller's JWT.
/// Nothing here takes a table or column name from the client.
/// </summary>
public class MasterMcpService
{
    private readonly ERPDbContext _db;
    private readonly ICurrentUserService _currentUser;

    public MasterMcpService(ERPDbContext db, ICurrentUserService currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    /// <summary>The masters an AI may work with, with their key field.</summary>
    public IReadOnlyList<object> ListMasters() =>
        MasterRegistry.Defs.Select(kv => new
        {
            key = kv.Key,
            keyField = Camel(kv.Value.KeyProp),
            displayField = Camel(kv.Value.DisplayProp),
        }).ToList<object>();

    /// <summary>Field metadata for one master, so the AI knows what to fill in.</summary>
    public object? Describe(string key)
    {
        if (!MasterRegistry.TryGet(key, out var def)) return null;
        var required = RequiredProps(def);
        return new
        {
            key,
            keyField = Camel(def.KeyProp),
            fields = def.Fields.Select(f => new
            {
                name = Camel(f.Prop),
                type = f.IsYnFlag ? "flag" : f.IsDate ? "date" : f.IsNumeric ? "number" : "text",
                isKey = def.KeyProps.Contains(f.Prop),
                required = required.Contains(f.Prop),
                lookup = f.LookupMaster,
                editable = f.Editable,
            }),
        };
    }

    /// <summary>
    /// The properties a create cannot omit: the key parts, plus every mapped column the
    /// database declares NOT NULL. Taken from the EF model rather than a hand-kept list,
    /// so it stays right if the mapping changes. Audit columns are excluded — they are
    /// stamped from the JWT, never asked for.
    /// </summary>
    /// <remarks>
    /// Ordered by <see cref="MasterDef.Fields"/>, so the assistant asks in the order the
    /// screen shows — code, then name, then the accounts — rather than in whatever order
    /// a hash set happens to yield.
    /// </remarks>
    public IReadOnlyList<string> RequiredProps(MasterDef def)
    {
        var audit = new[] { def.CreatedByProp, def.CreatedAtProp, def.UpdatedByProp, def.UpdatedAtProp };
        var et = _db.Model.FindEntityType(def.EntityType);
        var seen = new HashSet<string>(StringComparer.Ordinal);
        var ordered = new List<string>();

        void Add(string prop)
        {
            if (seen.Add(prop)) ordered.Add(prop);
        }

        foreach (var kp in def.KeyProps) Add(kp);

        foreach (var f in def.Fields)
        {
            if (audit.Contains(f.Prop)) continue;
            // A YN flag defaults to "N", and a field with DefaultFromProp is filled from
            // another column on save — neither needs to be asked for.
            if (f.IsYnFlag || f.DefaultFromProp is not null || f.DefaultValue is not null) continue;

            var notNull = et?.FindProperty(f.Prop)?.IsNullable == false;
            if (notNull || def.RequiredProps.Contains(f.Prop)) Add(f.Prop);
        }

        // Anything declared required that is not one of the screen's fields at all. A field
        // that IS on the screen was already judged above — re-adding it here would undo the
        // skip for defaulted fields and ask for a value the server fills in anyway.
        foreach (var p in def.RequiredProps)
            if (!def.Fields.Any(f => f.Prop == p)) Add(p);

        return ordered;
    }

    /// <summary>
    /// A few real codes from a lookup master, as "CODE — Name" lines. Used when asking the
    /// user for a code they cannot be expected to recall, so the assistant can offer choices
    /// rather than demand one.
    /// </summary>
    public string OptionsText(string masterKey, string? codeProp = null, int max = 8)
    {
        if (!MasterRegistry.TryGet(masterKey, out var def)) return "";

        var keyPi = def.EntityType.GetProperty(codeProp ?? def.KeyProp);
        var namePi = def.EntityType.GetProperty(def.DisplayProp);
        if (keyPi is null) return "";

        var lines = LoadAll(def.EntityType)
            .Select(e => new
            {
                Code = keyPi.GetValue(e) as string,
                Name = namePi?.GetValue(e) as string,
            })
            .Where(x => !string.IsNullOrWhiteSpace(x.Code))
            .GroupBy(x => x.Code!, StringComparer.OrdinalIgnoreCase)
            .Select(g => g.First())
            .OrderBy(x => x.Code)
            .Take(max)
            .Select(x => string.IsNullOrWhiteSpace(x.Name) ? x.Code! : $"{x.Code} — {x.Name}")
            .ToList();

        return string.Join("; ", lines);
    }

    /// <summary>
    /// Does this code exist in the given master? Used to reject a lookup value the model
    /// copied from another field — "non-empty" is not the same as "real".
    /// </summary>
    public bool CodeExists(string masterKey, string? code, string? codeProp = null)
    {
        if (string.IsNullOrWhiteSpace(code)) return false;
        if (!MasterRegistry.TryGet(masterKey, out var def)) return false;

        var keyPi = def.EntityType.GetProperty(codeProp ?? def.KeyProp);
        if (keyPi is null) return false;

        var wanted = code.Trim();
        return LoadAll(def.EntityType).Any(e =>
            string.Equals(keyPi.GetValue(e) as string, wanted, StringComparison.OrdinalIgnoreCase));
    }

    /// <summary>Human label for a field, for the "what's missing" prompt.</summary>
    public static string Label(string prop)
    {
        var s = System.Text.RegularExpressions.Regex.Replace(Camel(prop), "([A-Z])", " $1").Trim();
        return char.ToUpperInvariant(s[0]) + s[1..];
    }

    /// <summary>
    /// Search a master by a free-text term across its string columns — used to resolve
    /// a spoken name ("retail group") to the code a foreign key needs.
    /// </summary>
    public object Search(string key, string term, int max = 20)
    {
        if (!MasterRegistry.TryGet(key, out var def)) return new { error = $"Unknown master '{key}'." };

        var q = (term ?? "").Trim().ToLowerInvariant();
        var props = def.Fields.Select(f => def.EntityType.GetProperty(f.Prop)!).ToList();
        var rows = LoadAll(def.EntityType)
            .Where(e => q.Length == 0 || props.Any(p => (p.GetValue(e) as string)?.ToLowerInvariant().Contains(q) == true))
            .Take(max)
            .Select(e => ToDict(def, e))
            .ToList();
        return new { key, count = rows.Count, rows };
    }

    /// <summary>Create one master record from a value bag. Returns the created row or an error.</summary>
    public async Task<(bool ok, object result)> CreateAsync(string key, Dictionary<string, JsonElement> values)
    {
        if (!MasterRegistry.TryGet(key, out var def)) return (false, new { error = $"Unknown master '{key}'." });

        // Every key part must be supplied.
        var keyValues = new List<string>();
        foreach (var kp in def.KeyProps)
        {
            var v = ReadString(values, kp);
            if (string.IsNullOrWhiteSpace(v)) return (false, new { error = $"{Camel(kp)} is required." });
            keyValues.Add(v.Trim());
        }

        var joined = string.Join('~', keyValues);
        if (await FindAsync(def, keyValues) is not null)
            return (false, new { error = $"A record with key '{joined}' already exists." });

        var entity = Activator.CreateInstance(def.EntityType)!;
        for (var i = 0; i < def.KeyProps.Count; i++)
        {
            var kp = Prop(def, def.KeyProps[i]);
            kp.SetValue(entity, Convert.ChangeType(keyValues[i], Underlying(kp)));
        }
        ApplyFields(def, entity, values);
        ApplyDefaults(def, entity);
        StampAudit(def, entity);

        _db.Add(entity);
        try
        {
            await _db.SaveChangesAsync();
        }
        catch (DbUpdateException ex)
        {
            return (false, new { error = ex.GetBaseException().Message });
        }
        return (true, ToDict(def, entity));
    }

    // ───────────────────────── helpers (mirror MasterController) ─────────────────────────

    private List<object> LoadAll(Type t)
    {
        var set = (System.Collections.IEnumerable)typeof(DbContext)
            .GetMethods().First(m => m.Name == "Set" && m.IsGenericMethodDefinition && m.GetParameters().Length == 0)
            .MakeGenericMethod(t).Invoke(_db, null)!;
        return set.Cast<object>().ToList();
    }

    private async Task<object?> FindAsync(MasterDef def, List<string> parts)
    {
        var typed = new object[parts.Count];
        for (var i = 0; i < parts.Count; i++)
            typed[i] = Convert.ChangeType(parts[i], Underlying(Prop(def, def.KeyProps[i])));
        return await _db.FindAsync(def.EntityType, typed);
    }

    private void ApplyFields(MasterDef def, object entity, Dictionary<string, JsonElement> values)
    {
        var et = _db.Model.FindEntityType(def.EntityType);
        foreach (var f in def.Fields)
        {
            if (!f.Editable || def.KeyProps.Contains(f.Prop)) continue;
            if (!TryGet(values, f.Prop, out var json)) continue;
            var pi = def.EntityType.GetProperty(f.Prop)!;
            var val = ConvertJson(json, f, pi);
            
            if (val is string s)
            {
                var max = et?.FindProperty(f.Prop)?.GetMaxLength();
                if (max is > 0 && s.Length > max) val = s[..max.Value];
            }
            
            pi.SetValue(entity, val);
        }
    }

    private void ApplyDefaults(MasterDef def, object entity)
    {
        var et = _db.Model.FindEntityType(def.EntityType);
        foreach (var f in def.Fields)
        {
            if (f.DefaultFromProp is null && f.DefaultValue is null) continue;
            var pi = def.EntityType.GetProperty(f.Prop);
            if (pi is null || !string.IsNullOrWhiteSpace(pi.GetValue(entity) as string)) continue;

            var src = f.DefaultFromProp is null ? null : def.EntityType.GetProperty(f.DefaultFromProp);
            var val = f.DefaultFromProp is null ? f.DefaultValue : src?.GetValue(entity) as string;
            if (string.IsNullOrWhiteSpace(val)) continue;
            var max = et?.FindProperty(f.Prop)?.GetMaxLength();
            if (max is > 0 && val!.Length > max) val = val[..max.Value];
            pi.SetValue(entity, val);
        }
    }

    private void StampAudit(MasterDef def, object entity)
    {
        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId!;
        var now = DateTime.Now;
        SetIf(def.EntityType, entity, def.CreatedByProp, uid);
        SetIf(def.EntityType, entity, def.CreatedAtProp, now);
        SetIf(def.EntityType, entity, def.UpdatedByProp, uid);
        SetIf(def.EntityType, entity, def.UpdatedAtProp, now);
    }

    private static void SetIf(Type t, object entity, string? prop, object? value)
    {
        if (string.IsNullOrEmpty(prop)) return;
        var pi = t.GetProperty(prop);
        if (pi is null) return;
        var target = Underlying(pi);
        pi.SetValue(entity, value is DateTime && target == typeof(DateTime) ? value : Convert.ChangeType(value, target));
    }

    private static Dictionary<string, object?> ToDict(MasterDef def, object e)
    {
        var d = new Dictionary<string, object?>();
        foreach (var f in def.Fields)
        {
            var raw = def.EntityType.GetProperty(f.Prop)!.GetValue(e);
            d[Camel(f.Prop)] = f.IsYnFlag ? string.Equals(raw as string, "Y", StringComparison.OrdinalIgnoreCase)
                : f.IsDate ? (raw is DateTime dt ? dt.ToString("yyyy-MM-dd") : null)
                : raw;
        }
        return d;
    }

    private static object? ConvertJson(JsonElement json, MasterField f, PropertyInfo pi)
    {
        if (json.ValueKind == JsonValueKind.Null) return f.IsYnFlag ? "N" : null;
        if (f.IsYnFlag)
        {
            var on = json.ValueKind == JsonValueKind.True
                     || (json.ValueKind == JsonValueKind.String && string.Equals(json.GetString(), "Y", StringComparison.OrdinalIgnoreCase))
                     || (json.ValueKind == JsonValueKind.String && bool.TryParse(json.GetString(), out var b) && b);
            return on ? "Y" : "N";
        }
        if (f.IsDate)
        {
            var raw = json.ValueKind == JsonValueKind.String ? json.GetString() : json.ToString();
            return DateTime.TryParse(raw, out var dt) ? dt : (object?)null;
        }
        if (f.IsNumeric)
        {
            var t = Underlying(pi);
            var n = json.ValueKind == JsonValueKind.Number ? json.GetDecimal()
                  : decimal.TryParse(json.GetString(), out var d) ? d : 0m;
            return Convert.ChangeType(n, t);
        }
        return json.ValueKind == JsonValueKind.String ? json.GetString() : json.ToString();
    }

    private static string? ReadString(Dictionary<string, JsonElement> v, string prop) =>
        TryGet(v, prop, out var j)
            ? (j.ValueKind == JsonValueKind.String ? j.GetString() : j.ToString())
            : null;

    private static bool TryGet(Dictionary<string, JsonElement> v, string prop, out JsonElement json)
    {
        foreach (var kv in v)
            if (string.Equals(kv.Key, Camel(prop), StringComparison.OrdinalIgnoreCase)
                || string.Equals(kv.Key, prop, StringComparison.OrdinalIgnoreCase))
            { json = kv.Value; return true; }
        json = default;
        return false;
    }

    private static PropertyInfo Prop(MasterDef def, string name) => def.EntityType.GetProperty(name)!;
    private static Type Underlying(PropertyInfo pi) => Nullable.GetUnderlyingType(pi.PropertyType) ?? pi.PropertyType;
    private static string Camel(string s) => string.IsNullOrEmpty(s) ? s : char.ToLowerInvariant(s[0]) + s[1..];
}
