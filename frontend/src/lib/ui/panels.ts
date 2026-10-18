// Custom panels a metadata section may name (UI_SECTION.SEC_COMPONENT). Keep in step with
// UiRegistry.Components on the server, which refuses to publish any other name. Lazy, so a
// panel's code (and its chart libraries) downloads only when its screen is opened.
import { lazy, type ComponentType } from 'react';
import type { MasterExtraProps } from '../masters/registry';

export const PANELS: Record<string, ComponentType<MasterExtraProps>> = {
  CompanyRevenue: lazy(() => import('../../components/masters/CompanyRevenue')),
  CustomerCompanies: lazy(() => import('../../components/masters/CustomerCompanies')),
  DivisionDepartments: lazy(() => import('../../components/masters/DivisionDepartments')),
  ItemChildren: lazy(() => import('../../components/masters/ItemChildren')),
  ItemGroupChildren: lazy(() => import('../../components/masters/ItemGroupChildren')),
  ItemTypeChildren: lazy(() => import('../../components/masters/ItemTypeChildren')),
  SalesmanScope: lazy(() => import('../../components/masters/SalesmanScope')),
  SupplierChildren: lazy(() => import('../../components/masters/SupplierChildren')),
};
