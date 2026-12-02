// Has a metadata form been changed since it was loaded (or opened blank)? Drives the unsaved-changes
// warning (lib/dirtyTracker): closing its tab, "Close all", switching company, signing out, reloading.
//
// Values compare as the form shows them, the same rule as a CHILD row's "changed" (children.ts): 30 and
// "30" are equal, and so are null, undefined and "". Key order doesn't matter, and a missing grid equals
// an empty one, so typing a value and erasing it again leaves the form unchanged.

const blank = (v: unknown) => v === undefined || v === null || v === '';
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function formChanged(now: unknown, before: unknown): boolean {
  if (now === before) return false;
  if (Array.isArray(now) || Array.isArray(before)) {
    const a = Array.isArray(now) ? now : blank(now) ? [] : null;
    const b = Array.isArray(before) ? before : blank(before) ? [] : null;
    if (!a || !b) return true;
    return a.length !== b.length || a.some((v, i) => formChanged(v, b[i]));
  }
  if (isObject(now) || isObject(before)) {
    const a = isObject(now) ? now : blank(now) ? {} : null;
    const b = isObject(before) ? before : blank(before) ? {} : null;
    if (!a || !b) return true;
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].some(k => formChanged(a[k], b[k]));
  }
  return String(now ?? '') !== String(before ?? '');
}
