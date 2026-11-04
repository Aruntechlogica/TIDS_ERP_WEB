import { describe, expect, it } from 'vitest';
import type { GridConfig } from '../masters/registry';
import { mergePreview, patchLoaded, previewInput, sameInput } from './preview';

const grid: GridConfig = {
  source: 'items', title: 'Items', minRows: 1, newRow: () => ({}),
  columns: [
    { name: 'inviItemCode', label: 'Item', widget: 'text' },
    { name: 'inviQty', label: 'Qty', widget: 'qty' },
    { name: 'inviRate', label: 'Rate', widget: 'money' },
    { name: 'inviFcVal', label: 'Value', widget: 'money', readOnly: true, calc: { '*': [{ var: 'inviQty' }, { var: 'inviRate' }] } },
    { name: 'inviFcTaxVal', label: 'Tax', widget: 'money', readOnly: true },
  ],
};

describe('previewInput', () => {
  it('keeps only the typed cells', () => {
    expect(previewInput(grid, [{ inviItemCode: 'A', inviQty: 2, inviRate: 5, inviFcVal: 10, inviFcTaxVal: 0.5 }]))
      .toEqual([{ inviItemCode: 'A', inviQty: 2, inviRate: 5 }]);
  });
  it('treats a worked-out change as no change', () => {
    expect(sameInput(grid, [{ inviItemCode: 'A', inviQty: 2, inviFcTaxVal: 0 }], [{ inviItemCode: 'A', inviQty: 2, inviFcTaxVal: 9 }])).toBe(true);
    expect(sameInput(grid, [{ inviItemCode: 'A', inviQty: 2 }], [{ inviItemCode: 'A', inviQty: 3 }])).toBe(false);
  });
});

describe('mergePreview', () => {
  const rows = [{ inviItemCode: 'A', inviFcTaxVal: 0 }, { inviItemCode: '', inviFcTaxVal: 0 }];
  it('fills the previewed fields by index and skips unreadable lines', () => {
    expect(mergePreview(rows, [{ inviFcTaxVal: 0.5 }, null])).toEqual([{ inviItemCode: 'A', inviFcTaxVal: 0.5 }, rows[1]]);
  });
  it('leaves a field the server left empty as it is', () => {
    expect(mergePreview([{ inviFcVal: 1, inviFcTaxVal: 0.25 }], [{ inviFcVal: 2, inviFcTaxVal: null }])).toEqual([{ inviFcVal: 2, inviFcTaxVal: 0.25 }]);
  });
  it('as a document opens, fills only what a line lacks', () => {
    const loaded = [{ inviFcVal: 10, inviFcTaxVal: 0 }, { inviFcVal: 20, inviFcTaxVal: 1 }];
    expect(mergePreview(loaded, [{ inviFcVal: 11, inviFcTaxVal: 0.5 }, { inviFcVal: 21, inviFcTaxVal: 1.05 }], true))
      .toEqual([{ inviFcVal: 10, inviFcTaxVal: 0.5 }, loaded[1]]);
  });
  it('returns the same array when nothing changed', () => {
    expect(mergePreview(rows, [{ inviFcTaxVal: 0 }, null])).toBe(rows);
    expect(mergePreview(rows, [])).toBe(rows);
  });
});

describe('patchLoaded', () => {
  it('patches only the loaded rows the user has not touched', () => {
    const loaded = [{ inviItemCode: 'A', inviQty: 1, inviFcTaxVal: 0 }, { inviItemCode: 'B', inviQty: 1, inviFcTaxVal: 0 }];
    const onScreen = [{ inviItemCode: 'A', inviQty: 1, inviFcTaxVal: 0 }, { inviItemCode: 'B', inviQty: 4, inviFcTaxVal: 0 }];
    expect(patchLoaded(grid, loaded, onScreen, [{ inviFcTaxVal: 0.05 }, { inviFcTaxVal: 0.2 }]))
      .toEqual([{ inviItemCode: 'A', inviQty: 1, inviFcTaxVal: 0.05 }, loaded[1]]);
  });
});
