import { describe, expect, it } from 'vitest';
import {
  HOME, closeTab, fallbackLabel, parseSaved, serializeTabs, splitHref, syncTabs, tabKeyFor, tabKeyOfHref,
  type Loc, type OpenTab,
} from './tabs';

const loc = (href: string, key = href): Loc => ({ ...splitHref(href), state: null, key });

describe('tabKeyFor', () => {
  it('puts a metadata screen’s list, new and edit pages in one tab per menu', () => {
    expect(tabKeyOfHref('/ui/customer?menu=ERPOPM013')).toBe('/ui/customer?menu=ERPOPM013');
    expect(tabKeyOfHref('/ui/customer/new?menu=ERPOPM013')).toBe('/ui/customer?menu=ERPOPM013');
    expect(tabKeyOfHref('/ui/customer/C%2F01/edit?menu=ERPOPM013')).toBe('/ui/customer?menu=ERPOPM013');
    expect(tabKeyOfHref('/ui/inv?menu=M1')).not.toBe(tabKeyOfHref('/ui/inv?menu=M2'));
    expect(tabKeyOfHref('/ui/customer')).toBe('/ui/customer');
  });

  it('keeps only the menu from the query string, encoded as routeForMenu writes it', () => {
    expect(tabKeyOfHref('/ui/so/7/edit?x=1&menu=A%20B#top')).toBe('/ui/so?menu=A%20B');
  });

  it('folds hand-built masters and the designer to their list', () => {
    expect(tabKeyOfHref('/m/company')).toBe('/m/company');
    expect(tabKeyOfHref('/m/company/new')).toBe('/m/company');
    expect(tabKeyOfHref('/m/company/5/edit')).toBe('/m/company');
    expect(tabKeyOfHref('/admin/screens/so', { superAdmin: true })).toBe('/admin/screens');
    expect(tabKeyOfHref('/admin/screens', { superAdmin: true })).toBe('/admin/screens');
  });

  it('gives each transaction code its own tab', () => {
    expect(tabKeyOfHref('/txn/INV/ISV')).toBe('/txn/INV/ISV');
    expect(tabKeyOfHref('/txn/INV')).toBe('/txn/INV');
    expect(tabKeyOfHref('/sales-order')).toBe('/sales-order');
    expect(tabKeyOfHref('/sales-order/SO1')).toBe('/sales-order/SO1');
  });

  it('treats the root as home and anything unknown as no tab', () => {
    expect(tabKeyFor('/')).toBe(HOME);
    expect(tabKeyFor('')).toBe(HOME);
    expect(tabKeyFor('/admin')).toBeNull();
    expect(tabKeyFor('/nope/at/all')).toBeNull();
    expect(tabKeyFor('/ui/customer/1/edit/extra')).toBeNull();
  });

  it('opens administration only for a SuperAdmin', () => {
    expect(tabKeyFor('/users')).toBeNull();
    expect(tabKeyFor('/menus')).toBeNull();
    expect(tabKeyFor('/admin/screens/so')).toBeNull();
    expect(tabKeyFor('/users', '', { superAdmin: true })).toBe('/users');
  });
});

describe('fallbackLabel', () => {
  it('names a screen from its key', () => {
    expect(fallbackLabel(HOME)).toBe('Dashboard');
    expect(fallbackLabel('/ui/customer_group?menu=X')).toBe('Customer Group');
    expect(fallbackLabel('/m/company')).toBe('Company');
    expect(fallbackLabel('/txn/INV/ISV')).toBe('INV ISV');
    expect(fallbackLabel('/sales-order')).toBe('Sales Order');
    expect(fallbackLabel('/admin/screens')).toBe('Screen Designer');
  });
});

describe('syncTabs', () => {
  it('adds a new module, moves an open one to where the user went, and ignores home', () => {
    const a = loc('/ui/customer?menu=M');
    let tabs: OpenTab[] = syncTabs([], a);
    expect(tabs.map(t => t.key)).toEqual(['/ui/customer?menu=M']);

    const b = loc('/m/company');
    tabs = syncTabs(tabs, b);
    expect(tabs.map(t => t.key)).toEqual(['/ui/customer?menu=M', '/m/company']);

    const edit = loc('/ui/customer/9/edit?menu=M');
    tabs = syncTabs(tabs, edit);
    expect(tabs).toHaveLength(2);
    expect(tabs[0].location).toBe(edit);

    expect(syncTabs(tabs, loc('/'))).toBe(tabs);
    expect(syncTabs(tabs, loc('/unknown'))).toBe(tabs);
  });

  it('returns the same list when nothing changed, and wakes a restored tab', () => {
    const a = loc('/m/company');
    const tabs = syncTabs([], a);
    expect(syncTabs(tabs, a)).toBe(tabs);

    const restored: OpenTab[] = [{ key: '/m/company', location: loc('/m/company', 'restored'), mounted: false }];
    const woke = syncTabs(restored, a);
    expect(woke[0].mounted).toBe(true);
    expect(woke[0].location).toBe(a);
  });
});

describe('closeTab', () => {
  const t = (key: string) => ({ key });
  const list = [t('a'), t('b'), t('c')];

  it('moves focus right, then left, then home when the active tab closes', () => {
    expect(closeTab(list, 'b', 'b')).toEqual({ tabs: [t('a'), t('c')], focus: t('c') });
    expect(closeTab(list, 'c', 'c')).toEqual({ tabs: [t('a'), t('b')], focus: t('b') });
    expect(closeTab([t('a')], 'a', 'a')).toEqual({ tabs: [], focus: HOME });
  });

  it('keeps focus when another tab closes, and ignores unknown keys', () => {
    expect(closeTab(list, 'a', 'c')).toEqual({ tabs: [t('b'), t('c')], focus: null });
    expect(closeTab(list, 'z', 'a')).toEqual({ tabs: list, focus: null });
  });
});

describe('saved tabs', () => {
  it('round-trips for the same company and is ignored for another', () => {
    const raw = serializeTabs([
      { key: '/ui/customer?menu=M', href: '/ui/customer/4/edit?menu=M', label: 'Customer' },
      { key: '/m/company', href: '/m/company' },
    ], '001');
    expect(parseSaved(raw, '001')).toEqual([
      { key: '/ui/customer?menu=M', href: '/ui/customer/4/edit?menu=M', label: 'Customer' },
      { key: '/m/company', href: '/m/company' },
    ]);
    expect(parseSaved(raw, '002')).toEqual([]);
    expect(parseSaved(raw, null)).toEqual([]);
  });

  it('reads the first strip’s [{path,label}] list once', () => {
    const old = JSON.stringify([{ path: '/m/company', label: 'Company' }, { path: '/', label: 'Home' }, { path: '/m/company/3/edit', label: 'Dup' }]);
    expect(parseSaved(old, '001')).toEqual([{ key: '/m/company', href: '/m/company', label: 'Company' }]);
  });

  it('drops junk, unknown routes and admin tabs a normal user can’t open', () => {
    expect(parseSaved('not json', '001')).toEqual([]);
    expect(parseSaved(null, '001')).toEqual([]);
    const raw = serializeTabs([{ key: 'x', href: '/users' }, { key: 'y', href: '/nowhere' }], '001');
    expect(parseSaved(raw, '001')).toEqual([]);
    expect(parseSaved(raw, '001', { superAdmin: true })).toEqual([{ key: '/users', href: '/users' }]);
  });
});
