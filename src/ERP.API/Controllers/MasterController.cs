using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ERP.API.Masters;
using ERP.Application.Common.Interfaces;
using ERP.Persistence;

namespace ERP.API.Controllers;

/// <summary>
/// One generic CRUD endpoint that serves every master registered in <see cref="MasterRegistry"/>.
/// A master screen therefore needs no bespoke controller: register the entity + fields once, and the
/// frontend <c>MasterPage</c> drives all of list/create/edit/delete through here.
///
/// Safety: table and column identifiers are never taken from the request — only registered CLR
/// properties are read/written, and EF maps them to the real Oracle columns (ERPDbContext). Values are
/// bound as EF parameters. Oracle has no boolean type, so 'Y'/'N' flag columns are surfaced as bools.
/// </summary>
[Authorize]
[ApiController]
[Route("api/master")]
public class MasterController : ControllerBase
{
    private readonly ERPDbContext _db;
    private readonly ICurrentUserService _currentUser;

    // Concrete ERPDbContext (not IApplicationDbContext) — the non-generic Set(Type)/FindAsync live on DbContext.
    public MasterController(ERPDbContext db, ICurrentUserService currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    // ── List ────────────────────────────────────────────────────────────
    /// <param name="includeFrozen">
    /// Frozen rows (freeze flag = 'Y') are hidden by default — a "deleted" record stays
    /// in the table but drops out of the list. Pass true to see them again, which is how
    /// a frozen row is found and un-frozen.
    /// </param>
    [HttpGet("{key}")]
    public IActionResult List(string key, [FromQuery] bool includeFrozen = false)
    {
        if (!MasterRegistry.TryGet(key, out var def)) return NotFound($"Unknown master '{key}'.");

        var display = Prop(def, def.DisplayProp);
        // Materialise first (plain SELECT *), then order/project in memory — the reflection
        // calls below must never end up inside the EF expression tree (they can't be translated).
        var all = LoadAll(def.EntityType);

        if (!includeFrozen && def.FreezeProp is not null)
        {
            var frz = Prop(def, def.FreezeProp);
            all = all.Where(e => !IsY(frz.GetValue(e) as string)).ToList();
        }

        var rows = all
            .OrderBy(e => display.GetValue(e) as string ?? string.Empty, StringComparer.OrdinalIgnoreCase)
            .Select(e => ToDict(def, e))
            .ToList();

        return Ok(rows);
    }

    // ── Single ──────────────────────────────────────────────────────────
    [HttpGet("{key}/{id}")]
    public async Task<IActionResult> Get(string key, string id)
    {
        if (!MasterRegistry.TryGet(key, out var def)) return NotFound($"Unknown master '{key}'.");

        var entity = await FindAsync(def, id);
        return entity is null ? NotFound() : Ok(ToDict(def, entity));
    }

    // ── Create ──────────────────────────────────────────────────────────
    [HttpPost("{key}")]
    public async Task<IActionResult> Create(string key, [FromBody] Dictionary<string, JsonElement> body)
    {
        if (!MasterRegistry.TryGet(key, out var def)) return NotFound($"Unknown master '{key}'.");

        // Every part of the key must be supplied on create (one part for most masters).
        var keyValues = new List<string>();
        foreach (var kp in def.KeyProps)
        {
            var v = ReadValue(body, kp) as string;
            if (string.IsNullOrWhiteSpace(v)) return BadRequest($"{Label(kp)} is required.");
            keyValues.Add(v.Trim());
        }

        // Null-check a fetched key rather than AnyAsync (Oracle renders a bare FALSE → ORA-00904).
        if (await FindAsync(def, JoinKey(keyValues)) is not null)
            return Conflict($"A record with key '{JoinKey(keyValues)}' already exists.");

        var entity = Activator.CreateInstance(def.EntityType)!;
        for (var i = 0; i < def.KeyProps.Count; i++)
        {
            var kp = Prop(def, def.KeyProps[i]);
            kp.SetValue(entity, Convert.ChangeType(keyValues[i], Underlying(kp)));
        }
        ApplyEditableFields(def, entity, body);
        ApplyDefaults(def, entity);
        StampAudit(def, entity, isNew: true);

        _db.Add(entity);
        var addErr = await SaveAsync(def);
        if (addErr != null) return BadRequest(addErr);
        return Ok(ToDict(def, entity));
    }

    // ── Update ──────────────────────────────────────────────────────────
    [HttpPut("{key}/{id}")]
    public async Task<IActionResult> Update(string key, string id, [FromBody] Dictionary<string, JsonElement> body)
    {
        if (!MasterRegistry.TryGet(key, out var def)) return NotFound($"Unknown master '{key}'.");

        var entity = await FindAsync(def, id);
        if (entity is null) return NotFound();

        ApplyEditableFields(def, entity, body);
        ApplyDefaults(def, entity);
        StampAudit(def, entity, isNew: false);

        var updErr = await SaveAsync(def);
        if (updErr != null) return BadRequest(updErr);
        return Ok(ToDict(def, entity));
    }

    // ── Delete ──────────────────────────────────────────────────────────
    /// <summary>
    /// Freezes the row rather than removing it: legacy tables carry a 'Y'/'N' freeze
    /// column, and rows are referenced by transactions and history that a physical
    /// delete would orphan. A frozen row disappears from the list but is fully
    /// recoverable — un-tick Freeze on the record to bring it back.
    ///
    /// A master with no freeze column falls back to a real delete.
    /// </summary>
    [HttpDelete("{key}/{id}")]
    public async Task<IActionResult> Delete(string key, string id)
    {
        if (!MasterRegistry.TryGet(key, out var def)) return NotFound($"Unknown master '{key}'.");

        var entity = await FindAsync(def, id);
        if (entity is null) return NotFound();

        if (def.FreezeProp is not null)
        {
            Prop(def, def.FreezeProp).SetValue(entity, "Y");
            StampAudit(def, entity, isNew: false);
        }
        else
        {
            _db.Remove(entity);
        }

        var delErr = await SaveAsync(def);
        if (delErr != null) return BadRequest(delErr);
        return NoContent();
    }

    /// <summary>A save failure the client can attach to a specific form field.</summary>
    public sealed class SaveError
    {
        /// <summary>camelCase field name, when the error can be traced to one.</summary>
        public string? Field { get; init; }
        public string Message { get; init; } = string.Empty;
    }

    /// <summary>
    /// Saves, translating Oracle constraint errors into a message the client can show
    /// against the offending field. Without this the client sees a raw
    /// ORA-12899/ORA-01400 and can't tell which field is at fault.
    /// Returns null on success.
    /// </summary>
    private async Task<SaveError?> SaveAsync(MasterDef def)
    {
        try
        {
            await _db.SaveChangesAsync();
            return null;
        }
        catch (DbUpdateException ex)
        {
            var msg = ex.GetBaseException().Message;

            // Oracle names the column as "SCHEMA"."TABLE"."COLUMN" — the LAST quoted
            // segment is the column, so anchor on all three rather than matching the
            // first one (which is the table, not the field).
            const string Qualified = "\"[^\"]+\"\\.\"[^\"]+\"\\.\"([^\"]+)\"";

            // ORA-12899: value too large for column "S"."T"."C" (actual: 4, maximum: 3)
            var tooLong = Regex.Match(msg, $"ORA-12899.*?{Qualified}.*?actual: (\\d+), maximum: (\\d+)");
            if (tooLong.Success)
            {
                var (field, label) = Describe(def, tooLong.Groups[1].Value);
                return new SaveError
                {
                    Field = field,
                    Message = $"{label} is too long — {tooLong.Groups[2].Value} characters given, maximum {tooLong.Groups[3].Value}.",
                };
            }

            // ORA-01400: cannot insert NULL into ("S"."T"."C")
            var notNull = Regex.Match(msg, $"ORA-01400.*?{Qualified}");
            if (notNull.Success)
            {
                var (field, label) = Describe(def, notNull.Groups[1].Value);
                return new SaveError { Field = field, Message = $"{label} is required." };
            }

            // ORA-00001: unique/primary key violated. This can come from the row being
            // written OR from a legacy trigger writing a second row behind it, so the
            // constraint name is the only clue to which.
            var dup = Regex.Match(msg, @"ORA-00001:[^(]*\(([^)]*)\)");
            if (dup.Success)
            {
                var trigger = Regex.Match(msg, @"ORA-04088: error during execution of trigger '([^']+)'");
                return new SaveError
                {
                    Message = trigger.Success
                        ? $"That record already exists — trigger {trigger.Groups[1].Value} tried to re-create it (constraint {dup.Groups[1].Value})."
                        : $"That record already exists (constraint {dup.Groups[1].Value}).",
                };
            }

            // Foreign-key violations. Oracle names the constraint —
            // ORA-02291: integrity constraint (OWNER.FK_NAME) violated — and without
            // it the message can't tell you WHICH reference is wrong.
            var fk = Regex.Match(msg, @"ORA-0229[12]:[^(]*\(([^)]*)\)");
            var name = fk.Success ? fk.Groups[1].Value : null;
            if (msg.Contains("ORA-02291"))
                return new SaveError
                {
                    Message = name is null
                        ? "A referenced record does not exist."
                        : $"A referenced record does not exist (constraint {name}).",
                };
            if (msg.Contains("ORA-02292"))
                return new SaveError
                {
                    Message = name is null
                        ? "This record is still referenced elsewhere."
                        : $"This record is still referenced elsewhere (constraint {name}).",
                };

            throw;
        }
    }

    /// <summary>
    /// Map an Oracle column back to the master's camelCase field name and a readable
    /// label, so the client can highlight the right input. Falls back to the raw
    /// column when the column isn't one this master exposes.
    /// </summary>
    private (string? Field, string Label) Describe(MasterDef def, string column)
    {
        var entity = _db.Model.FindEntityType(def.EntityType);
        foreach (var f in def.Fields)
        {
            var prop = entity?.FindProperty(f.Prop);
            var col = prop?.GetColumnName();
            if (string.Equals(col, column, StringComparison.OrdinalIgnoreCase))
                return (Camel(f.Prop), Camel(f.Prop));
        }
        return (null, column);
    }

    // ───────────────────────── helpers ─────────────────────────

    private List<object> LoadAll(Type entityType)
    {
        // DbContext.Set<TEntity>() is generic-only; reach it via reflection. Enumerating the
        // non-generic IQueryable runs a plain "SELECT *" and returns the entities as objects,
        // so no reflection ever leaks into the EF expression tree.
        var setMethod = typeof(Microsoft.EntityFrameworkCore.DbContext)
            .GetMethods()
            .First(m => m.Name == "Set" && m.IsGenericMethodDefinition && m.GetParameters().Length == 0)
            .MakeGenericMethod(entityType);
        var set = (IQueryable)setMethod.Invoke(_db, null)!;
        var list = new List<object>();
        foreach (var e in set) list.Add(e);
        return list;
    }

    /// <summary>
    /// Look a row up by its URL id. For a composite key the parts arrive joined by
    /// '~' in the order <see cref="MasterDef.KeyProps"/> declares them, which must
    /// match the order of the entity's HasKey(...) — that is the order EF expects.
    /// </summary>
    private async Task<object?> FindAsync(MasterDef def, string id)
    {
        var parts = SplitKey(id);
        if (parts.Length != def.KeyProps.Count) return null;

        var typed = new object[parts.Length];
        for (var i = 0; i < parts.Length; i++)
        {
            var kp = Prop(def, def.KeyProps[i]);
            typed[i] = Convert.ChangeType(parts[i], Underlying(kp));
        }
        return await _db.FindAsync(def.EntityType, typed);
    }

    // '~' separates composite key parts in a URL. Legacy codes are alphanumeric, so
    // it cannot collide with a real value.
    private const char KeySep = '~';
    private static string JoinKey(IEnumerable<string> parts) => string.Join(KeySep, parts);
    private static string[] SplitKey(string id) => id.Split(KeySep);

    /// <summary>Copy the request's editable, non-key fields onto the entity.</summary>
    private static void ApplyEditableFields(MasterDef def, object entity, Dictionary<string, JsonElement> body)
    {
        foreach (var field in def.Fields)
        {
            if (!field.Editable || def.KeyProps.Contains(field.Prop)) continue;
            if (!TryGetJson(body, field.Prop, out var json)) continue;   // absent → leave as-is

            var pi = def.EntityType.GetProperty(field.Prop)!;
            pi.SetValue(entity, ConvertJson(json, field, pi));
        }
    }

    /// <summary>
    /// Fill any field declaring <see cref="MasterField.DefaultFromProp"/> that the user
    /// left blank, copying from its source field. Truncated to the column's own width,
    /// since the source is often the longer of the two (COMP_SHORT_NAME → COMP_HEADER).
    /// Runs after ApplyEditableFields so it sees the values just written.
    /// </summary>
    private void ApplyDefaults(MasterDef def, object entity)
    {
        var entityType = _db.Model.FindEntityType(def.EntityType);

        foreach (var field in def.Fields)
        {
            if (field.DefaultFromProp is null) continue;

            var pi = def.EntityType.GetProperty(field.Prop);
            var source = def.EntityType.GetProperty(field.DefaultFromProp);
            if (pi is null || source is null) continue;
            if (!string.IsNullOrWhiteSpace(pi.GetValue(entity) as string)) continue;   // user supplied one

            var value = source.GetValue(entity) as string;
            if (string.IsNullOrWhiteSpace(value)) continue;

            var max = entityType?.FindProperty(field.Prop)?.GetMaxLength();
            if (max is > 0 && value.Length > max) value = value[..max.Value];
            pi.SetValue(entity, value);
        }
    }

    private void StampAudit(MasterDef def, object entity, bool isNew)
    {
        // Legacy audit columns are frequently NOT NULL (FM_DIVISION.DIVN_CR_UID,
        // FM_DEPARTMENT.DEPT_CR_UID), and Oracle stores '' as NULL — so fall back to
        // a sentinel rather than letting a missing user id become ORA-01400.
        var uid = string.IsNullOrWhiteSpace(_currentUser.UserId) ? "SYSTEM" : _currentUser.UserId;
        var now = DateTime.Now;   // legacy tables track SYSDATE (local)
        if (isNew)
        {
            SetIf(def.EntityType, entity, def.CreatedByProp, uid);
            SetIf(def.EntityType, entity, def.CreatedAtProp, now);
        }
        SetIf(def.EntityType, entity, def.UpdatedByProp, uid);
        SetIf(def.EntityType, entity, def.UpdatedAtProp, now);
    }

    private static void SetIf(Type type, object entity, string? prop, object? value)
    {
        if (string.IsNullOrEmpty(prop)) return;
        var pi = type.GetProperty(prop);
        if (pi is null) return;
        pi.SetValue(entity, value is DateTime && Underlying(pi) == typeof(DateTime) ? value : Coerce(value, pi));
    }

    private static object? Coerce(object? value, PropertyInfo pi)
    {
        if (value is null) return null;
        var t = Underlying(pi);
        return t.IsInstanceOfType(value) ? value : Convert.ChangeType(value, t);
    }

    /// <summary>Serialise an entity to a camelCase dict, mapping 'Y'/'N' flag columns to bools.</summary>
    private static Dictionary<string, object?> ToDict(MasterDef def, object entity)
    {
        var dict = new Dictionary<string, object?>();
        foreach (var field in def.Fields)
        {
            var raw = def.EntityType.GetProperty(field.Prop)!.GetValue(entity);
            dict[Camel(field.Prop)] =
                field.IsYnFlag ? IsY(raw as string)
                : field.IsDate ? (raw is DateTime d ? d.ToString("yyyy-MM-dd") : null)
                : raw;
        }
        return dict;
    }

    private static object? ConvertJson(JsonElement json, MasterField field, PropertyInfo pi)
    {
        if (json.ValueKind == JsonValueKind.Null) return field.IsYnFlag ? "N" : null;

        if (field.IsYnFlag)
        {
            var on = json.ValueKind == JsonValueKind.True
                     || (json.ValueKind == JsonValueKind.String && IsY(json.GetString()));
            return on ? "Y" : "N";
        }

        if (field.IsDate)
        {
            // The client sends 'yyyy-MM-dd'; an empty string means "no date".
            var raw = json.ValueKind == JsonValueKind.String ? json.GetString() : json.ToString();
            if (string.IsNullOrWhiteSpace(raw)) return null;
            return DateTime.TryParse(raw, out var dt) ? dt : null;
        }

        if (field.IsNumeric)
        {
            var t = Underlying(pi);
            var num = json.ValueKind == JsonValueKind.Number ? json.GetDecimal()
                    : decimal.TryParse(json.GetString(), out var d) ? d : 0m;
            return Convert.ChangeType(num, t);
        }

        return json.ValueKind == JsonValueKind.String ? json.GetString() : json.ToString();
    }

    /// <summary>Read a scalar value from the request for a given field (string form).</summary>
    private static object? ReadValue(Dictionary<string, JsonElement> body, string prop) =>
        TryGetJson(body, prop, out var json) && json.ValueKind == JsonValueKind.String
            ? json.GetString()
            : TryGetJson(body, prop, out var j2) ? j2.ToString() : null;

    private static bool TryGetJson(Dictionary<string, JsonElement> body, string prop, out JsonElement json)
    {
        // Accept either the camelCase wire name or the raw CLR prop name.
        foreach (var kv in body)
        {
            if (string.Equals(kv.Key, Camel(prop), StringComparison.OrdinalIgnoreCase)
                || string.Equals(kv.Key, prop, StringComparison.OrdinalIgnoreCase))
            {
                json = kv.Value;
                return true;
            }
        }
        json = default;
        return false;
    }

    private static PropertyInfo Prop(MasterDef def, string name) => def.EntityType.GetProperty(name)!;
    private static Type Underlying(PropertyInfo pi) => Nullable.GetUnderlyingType(pi.PropertyType) ?? pi.PropertyType;
    private static bool IsY(string? flag) => string.Equals(flag?.Trim(), "Y", StringComparison.OrdinalIgnoreCase);
    private static string Camel(string s) => string.IsNullOrEmpty(s) ? s : char.ToLowerInvariant(s[0]) + s[1..];
    private static string Label(string prop) => Camel(prop);
}
