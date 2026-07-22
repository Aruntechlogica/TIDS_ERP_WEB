// Central config for every config-driven master screen.
//
// To add a master: register one MasterConfig here, add a matching MasterDef on the backend
// (ERP.API/Masters/MasterRegistry.cs), and map its ADM_MENU id → `/m/<key>` in ../menuRoutes.ts.
// No new component or controller is needed — MasterPage.tsx renders the whole screen from this.
import { Building2, type LucideIcon } from 'lucide-react';

export type FieldType = 'text' | 'number' | 'select' | 'toggle' | 'textarea' | 'color';

export interface MasterFieldConfig {
  /** Must match the camelCase field name the API returns (e.g. "compCode"). */
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  maxLength?: number;
  /** For type 'select'. */
  options?: { value: string; label: string }[];
  /** Hint text under/inside the input. */
  placeholder?: string;
  /** Uppercase the value as the user types (codes). */
  upper?: boolean;
  /** Half-width in the 2-col form grid (default). Set true to span the full row. */
  full?: boolean;
  /** Groups the field under a titled section on the form. Fields with no section share the first group. */
  section?: string;
  /** Small helper line under the label (or beside a toggle). */
  description?: string;
}

export interface MasterColumnConfig {
  field: string;
  label: string;
  /** 'flag' renders an Active/Frozen pill from a bool; 'color' renders a swatch. */
  kind?: 'text' | 'flag' | 'color';
  /** Hide below md screens. */
  secondary?: boolean;
}

export interface MasterConfig {
  key: string;
  title: string;
  subtitle: string;
  icon: LucideIcon;
  /** The primary-key field (set once, at create; read-only on edit). */
  keyField: string;
  /** Field used as the row's headline label. */
  displayField: string;
  columns: MasterColumnConfig[];
  fields: MasterFieldConfig[];
  /** Optional per-section blurb shown in the form's left rail (keyed by section name). */
  sections?: Record<string, string>;
  /** Fields the search box matches against. */
  searchKeys: string[];
}

export const MASTERS: Record<string, MasterConfig> = {
  // ── Company (FM_COMPANY) ──
  company: {
    key: 'company',
    title: 'Company',
    subtitle: 'Maintain the companies (FM_COMPANY) available across the ERP.',
    icon: Building2,
    keyField: 'compCode',
    displayField: 'compName',
    columns: [
      { field: 'compCode', label: 'Code' },
      { field: 'compName', label: 'Company Name' },
      { field: 'compShortName', label: 'Short Name', secondary: true },
      { field: 'compVatNo', label: 'VAT No.', secondary: true },
      { field: 'compBackgndColor', label: 'Accent', kind: 'color', secondary: true },
      { field: 'compFrzFlag', label: 'Status', kind: 'flag' },
    ],
    fields: [
      { name: 'compCode', label: 'Company Code', type: 'text', required: true, maxLength: 6, upper: true, placeholder: 'e.g. 001', section: 'Identity' },
      { name: 'compName', label: 'Company Name', type: 'text', required: true, maxLength: 100, full: true, placeholder: 'Full registered name', section: 'Identity' },
      { name: 'compShortName', label: 'Short Name', type: 'text', maxLength: 30, placeholder: 'Shown in the company switcher', section: 'Identity' },
      { name: 'compNameInAr', label: 'Name (Arabic)', type: 'text', maxLength: 100, placeholder: 'اسم الشركة', section: 'Identity' },
      { name: 'compAdd1', label: 'Address', type: 'textarea', maxLength: 200, full: true, placeholder: 'Registered address', section: 'Contact & Tax' },
      { name: 'compVatNo', label: 'VAT Number', type: 'text', maxLength: 30, placeholder: 'Tax registration no.', section: 'Contact & Tax' },
      { name: 'compBackgndColor', label: 'Accent Colour', type: 'color', placeholder: '#2a54c0', section: 'Branding' },
      { name: 'compFrzFlag', label: 'Freeze company', type: 'toggle', section: 'Branding', description: 'Hidden from the company switcher when frozen.' },
    ],
    sections: {
      'Identity': 'Codes and names used to identify this company across the ERP.',
      'Contact & Tax': 'Registered address and tax registration details.',
      'Branding': 'How this company appears in the app.',
    },
    searchKeys: ['compCode', 'compName', 'compShortName', 'compVatNo'],
  },
};

export const getMasterConfig = (key: string): MasterConfig | undefined => MASTERS[key];
