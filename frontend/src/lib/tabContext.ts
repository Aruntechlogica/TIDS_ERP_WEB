// Which open-module tab a component is rendered in (components/MenuTabs.tsx → TabPanes).
// Every open tab stays mounted, hidden while another is in front, so a screen uses this to
// stay quiet when it isn't the one on screen (global keyboard shortcuts) and to tie its
// unsaved-changes entry (lib/dirtyTracker) to its tab.
import { createContext, useContext } from 'react';

export interface TabInfo {
  /** The tab's key (lib/tabs.ts tabKeyFor); '' outside the tab panes. */
  key: string;
  /** True while this tab is the one on screen. */
  active: boolean;
}

export const TabContext = createContext<TabInfo>({ key: '', active: true });

export const useTab = () => useContext(TabContext);
