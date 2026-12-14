import { createContext, useContext, type ReactNode } from "react";

const SidebarCollapsedContext = createContext(false);
const MarginShownContext = createContext(false);

/**
 * La barre est-elle repliée ? Le bandeau des écrans s'en sert pour laisser
 * le titre commencer à droite du bouton qui la rouvre. `marginShown` dit si la
 * marge 2 est affichée : son bandeau bleu porte alors le titre de l'écran.
 */
export function SidebarChromeProvider({
  collapsed,
  marginShown,
  children,
}: {
  collapsed: boolean;
  marginShown: boolean;
  children: ReactNode;
}) {
  return (
    <SidebarCollapsedContext.Provider value={collapsed}>
      <MarginShownContext.Provider value={marginShown}>{children}</MarginShownContext.Provider>
    </SidebarCollapsedContext.Provider>
  );
}

export function useSidebarCollapsed(): boolean {
  return useContext(SidebarCollapsedContext);
}

export function useSidebarMarginShown(): boolean {
  return useContext(MarginShownContext);
}
