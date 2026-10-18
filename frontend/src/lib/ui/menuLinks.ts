// Which ADM_MENU entries open a metadata screen (UI_MENU_SCREEN), as reported by
// /api/menu/my-menus. Kept here so routeForMenu (sidebar, favourites, menu search) can
// resolve a menu id without every caller passing the whole menu row around.
import type { MenuItem } from '../auth';

const links = new Map<string, { scrId: string; version: number }>();

export function setMenuScreens(menus: MenuItem[]): void {
  links.clear();
  for (const m of menus) if (m.scrId) links.set(m.menuId, { scrId: m.scrId, version: m.scrVersion ?? 0 });
}

export const screenForMenu = (menuId: string) => links.get(menuId);
