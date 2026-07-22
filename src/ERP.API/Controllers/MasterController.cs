using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Text.Json;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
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
    [HttpGet("{key}")]
    public IActionResult List(string key)
    {
        if (!MasterRegistry.TryGet(key, out var def)) return NotFound($"Unknown master '{key}'.");

        var display = Prop(def, def.DisplayProp);
        // Materialise first (plain SELECT *), then order/project in memory — the reflection
        // calls below must never end up inside the EF expression tree (they can't be translated).
        var rows = LoadAll(def.EntityType)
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

        var keyProp = Prop(def, def.KeyProp);
        var keyValue = ReadValue(body, def.KeyProp) as string;
        if (string.IsNullOrWhiteSpace(keyValue))
            return BadRequest($"{Label(def.KeyProp)} is required.");

        // Null-check a fetched key rather than AnyAsync (Oracle renders a bare FALSE → ORA-00904).
        if (await FindAsync(def, keyValue) is not null)
            return Conflict($"A record with {Label(def.KeyProp)} '{keyValue}' already exists.");

        var entity = Activator.CreateInstance(def.EntityType)!;
        keyProp.SetValue(entity, Convert.ChangeType(keyValue, Underlying(keyProp)));
        ApplyEditableFields(def, entity, body);
        StampAudit(def, entity, isNew: true);

        _db.Add(entity);
        await _db.SaveChangesAsync();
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
        StampAudit(def, entity, isNew: false);

        await _db.SaveChangesAsync();
        return Ok(ToDict(def, entity));
    }

    // ── Delete ──────────────────────────────────────────────────────────
    [HttpDelete("{key}/{id}")]
    public async Task<IActionResult> Delete(string key, string id)
    {
        if (!MasterRegistry.TryGet(key, out var def)) return NotFound($"Unknown master '{key}'.");

        var entity = await FindAsync(def, id);
        if (entity is null) return NotFound();

        _db.Remove(entity);
        await _db.SaveChangesAsync();
        return NoContent();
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

    private async Task<object?> FindAsync(MasterDef def, string id)
    {
        var keyProp = Prop(def, def.KeyProp);
        var typedKey = Convert.ChangeType(id, Underlying(keyProp));
        return await _db.FindAsync(def.EntityType, typedKey);
    }

    /// <summary>Copy the request's editable, non-key fields onto the entity.</summary>
    private static void ApplyEditableFields(MasterDef def, object entity, Dictionary<string, JsonElement> body)
    {
        foreach (var field in def.Fields)
        {
            if (!field.Editable || field.Prop == def.KeyProp) continue;
            if (!TryGetJson(body, field.Prop, out var json)) continue;   // absent → leave as-is

            var pi = def.EntityType.GetProperty(field.Prop)!;
            pi.SetValue(entity, ConvertJson(json, field, pi));
        }
    }

    private void StampAudit(MasterDef def, object entity, bool isNew)
    {
        var uid = _currentUser.UserId;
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
            dict[Camel(field.Prop)] = field.IsYnFlag ? IsY(raw as string) : raw;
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
