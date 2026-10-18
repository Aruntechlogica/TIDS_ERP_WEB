// Sidebar icons for legacy ADM_MENU entries.
//
// Three ways a menu gets its icon, in priority order:
//   1. ADM_MENU.MENU_IMAGE — a Lucide icon name held in the database, so admins can
//      set icons without a code change (see db/ADM_MENU_IMAGE.sql). Unknown or legacy
//      values (old desktop paths like "img\sales.bmp") simply don't resolve and fall
//      through, so bad data can never blank out a menu.
//   2. MENU_ICONS — an explicit MENU_ID → icon map, for pinning in code.
//   3. ICON_RULES — the first matching name pattern wins, so ORDER MATTERS:
//      "Internal Stock Transfer" must hit the transfer rule before the stock one.
import {
  CheckCircle2,
  Home, Settings, Users, LayoutGrid, FileText, ShoppingCart, Boxes, ShieldCheck,
  Landmark, HandCoins, Banknote, ShoppingBag, Cog, ArrowLeftRight, Database,
  BarChart3, Truck, Wrench, Receipt, Percent, Building2, Wallet, ClipboardList,
  MapPin, Contact, Package, Coins, Ruler, Tag, CalendarDays, Network,
  Barcode, Printer, CreditCard, Globe, SlidersHorizontal, Smartphone, Upload,
  FileSignature, MessageSquare, PieChart, Link2, Activity, List, FileSpreadsheet, Undo2,
  // ── Extras, so more of lucide.dev resolves without a code change ──
  CalendarCheck, CalendarClock, CalendarDays as CalendarRange, Clock, Bell, Star,
  Bookmark, Briefcase, Building, Calculator, CircleDollarSign,
  ClipboardCheck, Factory, Files, Folder, FolderOpen, Gauge, Handshake, Key, Layers,
  LayoutDashboard, LineChart, Lock, Mail, Map, Notebook, Phone, Scale, Send, Share2,
  ShieldAlert, ShoppingBasket, Sparkles, Store, Table, Target, Ticket, Trash2, TrendingUp,
  UserCheck, UserPlus, Warehouse, Zap,
  type LucideIcon,
} from 'lucide-react';

/**
 * Icons addressable by name from the database (MENU_IMAGE). Only these are
 * resolvable — an unlisted name falls through to the rules below rather than
 * erroring, which keeps a typo in the data harmless.
 */
export const ICON_LIBRARY: Record<string, LucideIcon> = {
  CheckCircle2,
  Home, Settings, Users, LayoutGrid, FileText, ShoppingCart, Boxes, ShieldCheck,
  Landmark, HandCoins, Banknote, ShoppingBag, Cog, ArrowLeftRight, Database,
  BarChart3, Truck, Wrench, Receipt, Percent, Building2, Wallet, ClipboardList,
  MapPin, Contact, Package, Coins, Ruler, Tag, CalendarDays, Network,
  Barcode, Printer, CreditCard, Globe, SlidersHorizontal, Smartphone, Upload,
  FileSignature, MessageSquare, PieChart, Link2, Activity, List, FileSpreadsheet, Undo2,
  CalendarCheck, CalendarClock, CalendarRange, Clock, Bell, Star,
  Bookmark, Briefcase, Building, Calculator, CircleDollarSign,
  ClipboardCheck, Factory, Files, Folder, FolderOpen, Gauge, Handshake, Key, Layers,
  LayoutDashboard, LineChart, Lock, Mail, Map, Notebook, Phone, Scale, Send, Share2,
  ShieldAlert, ShoppingBasket, Sparkles, Store, Table, Target, Ticket, Trash2, TrendingUp,
  UserCheck, UserPlus, Warehouse, Zap,
};

/**
 * lucide.dev lists icons in kebab-case ("calendar-check") but the components are
 * PascalCase ("CalendarCheck"), so a name copied straight from the site would never
 * match. Normalise both, case-insensitively, and accept spaces/underscores too.
 */
function resolveIcon(name: string): LucideIcon | undefined {
  const direct = ICON_LIBRARY[name];
  if (direct) return direct;

  const pascal = name
    .trim()
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map(w => w[0].toUpperCase() + w.slice(1))
    .join('');

  return ICON_LIBRARY[pascal]
    ?? Object.entries(ICON_LIBRARY)
      .find(([k]) => k.toLowerCase() === pascal.toLowerCase())?.[1];
}

/** The icon names an admin can choose from — for a picker in the Menu Entry screen. */
export const ICON_NAMES = Object.keys(ICON_LIBRARY).sort();

/** menuId → icon. Highest priority; add an entry to override the rules below. */
export const MENU_ICONS: Record<string, LucideIcon> = {
  // e.g. 'OMP001': Database,
};

/**
 * Ordered name patterns. First match wins — put the more specific pattern first
 * (transfer before stock, receivable/payable before account).
 */
const ICON_RULES: [RegExp, LucideIcon][] = [
  // ── Specific first ──
  [/transfer|movement/, ArrowLeftRight],
  [/approval|authoriz|authoris/, ShieldCheck],
  [/receivable|collection|receipt/, HandCoins],
  [/payable|payment|expense/, Banknote],
  [/dashboard|home/, Home],

  // ── Entities — before the module rules, so "Customer Related" doesn't
  //    fall through to the generic Sales icon. ──
  [/customer|client|debtor/, Contact],
  [/supplier|vendor|creditor/, Truck],
  [/location|warehouse|store|branch|site/, MapPin],
  [/item|product|material|sku/, Package],
  [/currency|exchange|rate/, Coins],
  [/unit|uom|measure|size/, Ruler],
  [/category|group|class|type|brand/, Tag],
  [/period|calendar|year|date|season/, CalendarDays],
  [/division|department|segment/, Network],

  // ── Modules ──
  [/master|setup|configuration/, Database],
  [/account|ledger|journal|finance/, Landmark],
  [/purchase|procure/, ShoppingCart],
  [/sale|selling/, ShoppingBag],
  [/invoice|billing|bill/, Receipt],
  [/inventory|stock/, Boxes],
  [/process|production|manufactur/, Cog],
  [/report|analysis|statement/, BarChart3],
  [/administration|admin|security|permission/, Settings],
  [/user|employee|staff|hr|payroll/, Users],
  [/delivery|dispatch|shipment|logistic/, Truck],
  [/maintenance|service|repair/, Wrench],
  [/tax|vat|duty/, Percent],
  [/company|branch|division|organisation|organization/, Building2],
  [/cash|bank|fund/, Wallet],
  [/order|request|requisition/, ClipboardList],
  [/document|note|letter/, FileText],
];

/** The icon for a menu: DB value, then explicit id mapping, then name rules, then default. */
export function iconForMenu(menuId: string, name: string, image?: string | null): LucideIcon {
  const fromDb = image?.trim();
  if (fromDb) {
    const icon = resolveIcon(fromDb);
    if (icon) return icon;
  }

  const pinned = MENU_ICONS[menuId];
  if (pinned) return pinned;

  const n = (name ?? '').toLowerCase();
  for (const [pattern, icon] of ICON_RULES) {
    if (pattern.test(n)) return icon;
  }
  return LayoutGrid;
}
