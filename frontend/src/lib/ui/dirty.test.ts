import { describe, expect, it } from 'vitest';
import { formChanged } from './dirty';

const loaded = {
  custCode: 'C001', custName: 'Acme', creditDays: 30, active: true, remarks: null,
  _lines: { terms: [{ _key: 'T1', termCode: 'NET30', days: 30 }] },
};

describe('formChanged', () => {
  it('is false for the form as loaded, in any key order', () => {
    expect(formChanged(loaded, loaded)).toBe(false);
    expect(formChanged({ ...loaded }, loaded)).toBe(false);
    const reordered = { _lines: { terms: [{ days: 30, termCode: 'NET30', _key: 'T1' }] }, remarks: null, active: true, creditDays: 30, custName: 'Acme', custCode: 'C001' };
    expect(formChanged(reordered, loaded)).toBe(false);
  });

  it('reads values as the form shows them', () => {
    expect(formChanged({ ...loaded, creditDays: '30' }, loaded)).toBe(false);          // typed back
    expect(formChanged({ ...loaded, remarks: '' }, loaded)).toBe(false);                // typed, then erased
    expect(formChanged({ ...loaded, extra: undefined }, loaded)).toBe(false);
    expect(formChanged({ ...loaded, _lines: undefined }, { ...loaded, _lines: {} })).toBe(false);
    expect(formChanged({ ...loaded, _lines: { terms: [] } }, { ...loaded, _lines: {} })).toBe(false);
  });

  it('sees a changed field or toggle', () => {
    expect(formChanged({ ...loaded, custName: 'Acme Ltd' }, loaded)).toBe(true);
    expect(formChanged({ ...loaded, active: false }, loaded)).toBe(true);
    expect(formChanged({ ...loaded, remarks: 'call first' }, loaded)).toBe(true);
  });

  it('sees a line edited, added or removed', () => {
    const terms = loaded._lines.terms;
    expect(formChanged({ ...loaded, _lines: { terms: [{ ...terms[0], days: 45 }] } }, loaded)).toBe(true);
    expect(formChanged({ ...loaded, _lines: { terms: [...terms, { termCode: 'NET60', days: 60 }] } }, loaded)).toBe(true);
    expect(formChanged({ ...loaded, _lines: { terms: [] } }, loaded)).toBe(true);
  });

  it('sees a grid or object replacing a plain value', () => {
    expect(formChanged({ a: [1] }, { a: 'x' })).toBe(true);
    expect(formChanged({ a: { b: 1 } }, { a: 'x' })).toBe(true);
  });
});
