import { describe, expect, it } from 'vitest';
import { applyChange, applyFill, depKey, descendants, isAbort, isComplete, latestRequest, needsServerSearch, optionText, type DepMap } from './lookups';

// Customer: invoice address Country → City → Area (Area names both), delivery address the same,
// plus a chain where the bottom only names its direct parent (A → B → C).
const deps: DepMap = {
  custCitCode: ['custCouCode'],
  custAreCode: ['custCouCode', 'custCitCode'],
  custDelCitCode: ['custDelCouCode'],
  custDelAreCode: ['custDelCouCode', 'custDelCitCode'],
  b: ['a'],
  c: ['b'],
};

describe('descendants', () => {
  it('walks the whole chain below a field, once each', () => {
    expect(descendants(deps, 'custCouCode')).toEqual(['custCitCode', 'custAreCode']);
    expect(descendants(deps, 'a')).toEqual(['b', 'c']);
    expect(descendants(deps, 'custAreCode')).toEqual([]);
  });
  it('does not loop on a cycle', () => {
    expect(descendants({ x: ['y'], y: ['x'] }, 'x')).toEqual(['y']);
  });
});

describe('applyChange — stale children are cleared', () => {
  const form = { custCouCode: 'UAE', custCitCode: 'DXB', custAreCode: 'DIP', custDelCouCode: 'UAE', custDelCitCode: 'ABD', a: '1', b: '2', c: '3' };

  it('clears City and Area when Country changes, and leaves the other address alone', () => {
    const next = applyChange(form, 'custCouCode', 'OMN', deps);
    expect(next).toMatchObject({ custCouCode: 'OMN', custCitCode: '', custAreCode: '', custDelCitCode: 'ABD' });
  });

  it('clears transitively even when the grandchild only names its parent', () => {
    expect(applyChange(form, 'a', '9', deps)).toMatchObject({ a: '9', b: '', c: '' });
  });

  it('keeps children when the value did not actually change', () => {
    expect(applyChange(form, 'custCouCode', 'UAE', deps)).toEqual(form);
  });

  it('a fill that sets parent and children together keeps them all', () => {
    // Picking a customer on a document fills its whole address.
    const next = applyChange({ ...form, cust: 'C1' }, 'cust', 'C2', deps, { custCouCode: 'OMN', custCitCode: 'MUS', custAreCode: 'RUWI' });
    expect(next).toMatchObject({ custCouCode: 'OMN', custCitCode: 'MUS', custAreCode: 'RUWI' });
  });

  it('a fill that changes only a parent clears the children it does not set', () => {
    expect(applyFill(form, deps, { custCouCode: 'OMN' })).toMatchObject({ custCouCode: 'OMN', custCitCode: '', custAreCode: '' });
  });
});

describe('depKey', () => {
  it('equal parent values give equal keys, blanks and nulls alike', () => {
    expect(depKey(['UAE', 'DXB'])).toBe(depKey(['UAE', 'DXB']));
    expect(depKey(['UAE', null])).toBe(depKey(['UAE', '']));
    expect(depKey(['UAE', 'DXB'])).not.toBe(depKey(['UAE', 'ABD']));
  });
});

describe('optionText', () => {
  const dubai = { value: 'DXB', label: 'DUBAI', labelAr: 'دبي' };
  it('reads as configured', () => {
    expect(optionText(dubai)).toBe('DXB - DUBAI');
    expect(optionText(dubai, 'NAME')).toBe('DUBAI');
    expect(optionText(dubai, 'NAME_CODE')).toBe('DUBAI (DXB)');
    expect(optionText(dubai, 'CODE')).toBe('DXB');
  });
  it('shows just the code when the name is blank or the same (the bare "OMAN")', () => {
    expect(optionText({ value: 'OMAN', label: 'OMAN' })).toBe('OMAN');
    expect(optionText({ value: 'X1', label: '' }, 'NAME')).toBe('X1');
  });
  it('uses the Arabic name in Arabic, the English one when there is none', () => {
    expect(optionText(dubai, 'NAME', 'ar')).toBe('دبي');
    expect(optionText({ value: 'DXB', label: 'DUBAI' }, 'NAME', 'ar')).toBe('DUBAI');
  });
});

describe('list completeness and server search', () => {
  it('a cached list is whole; a searched one only when short of its limit', () => {
    expect(isComplete(500, { cache: 'STATIC' })).toBe(true);
    expect(isComplete(12, { cache: 'NONE', maxRows: 50 })).toBe(true);
    expect(isComplete(50, { cache: 'NONE', maxRows: 50 })).toBe(false);
    expect(isComplete(3, { cache: 'NONE', maxRows: 50, searched: true })).toBe(false);
  });
  it('asks the server as you type only when the list may hold more', () => {
    expect(needsServerSearch(12, { cache: 'NONE', maxRows: 50 })).toBe(false);
    expect(needsServerSearch(50, { cache: 'NONE', maxRows: 50 })).toBe(true);
    expect(needsServerSearch(0, { cache: 'NONE', maxRows: 50, minChars: 2 })).toBe(true);
    expect(needsServerSearch(5000, { cache: 'STATIC', maxRows: 500 })).toBe(false);
  });
});

describe('latestRequest — rapid parent changes', () => {
  it('a newer request aborts the older one and makes its answer stale', () => {
    const slot = latestRequest();
    const first = slot.start();
    const second = slot.start();
    expect(first.signal.aborted).toBe(true);
    expect(first.isCurrent()).toBe(false);
    expect(second.isCurrent()).toBe(true);
    slot.cancel();
    expect(second.signal.aborted).toBe(true);
    expect(second.isCurrent()).toBe(false);
  });

  it('a slow answer for the old Country never overwrites the new one', async () => {
    const slot = latestRequest();
    let shown = '';
    const load = (country: string, ms: number) => {
      const req = slot.start();
      return new Promise<void>(resolve => setTimeout(() => { if (req.isCurrent()) shown = `cities of ${country}`; resolve(); }, ms));
    };
    await Promise.all([load('QTR', 30), load('OMN', 5)]);
    expect(shown).toBe('cities of OMN');
  });

  it('recognises an abort', () => {
    expect(isAbort(new DOMException('aborted', 'AbortError'))).toBe(true);
    expect(isAbort(new Error('boom'))).toBe(false);
  });
});
