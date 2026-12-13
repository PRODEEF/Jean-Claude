import { useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Ce que montre la marge 2 (la barre à côté de la bande d'icônes) : celui de l'icône choisie dans la
 * marge 1 (demande de Yann, 13 décembre). Calendrier, Mes listes et l'accueil de la collaboration
 * portent déjà leur propre navigation au centre : la marge 2 s'efface alors. Mails y pose la sienne.
 */
export type SidebarPanel =
  | "assistant"
  | "recents"
  | "folders"
  | "collaborations"
  | "meeting"
  | "visio"
  | "mail"
  | "calendar"
  | "todo"
  | "collaboration";

export const PANELS_WITHOUT_MARGIN: ReadonlySet<SidebarPanel> = new Set([
  "calendar",
  "todo",
  "collaboration",
]);

const STORAGE_KEY = "jc.sidebar.panel";
const KNOWN: ReadonlySet<string> = new Set<SidebarPanel>([
  "assistant",
  "recents",
  "folders",
  "collaborations",
  "meeting",
  "visio",
  "mail",
  "calendar",
  "todo",
  "collaboration",
]);

let current: SidebarPanel = "recents";
const listeners = new Set<() => void>();

// Partagé entre la bande et la barre : ce sont deux instances du même composant.
AsyncStorage.getItem(STORAGE_KEY)
  .then((stored) => {
    if (stored && KNOWN.has(stored) && stored !== current) {
      current = stored as SidebarPanel;
      listeners.forEach((listener) => listener());
    }
  })
  // Stockage indisponible (navigation privée) : on repart de « Récents ».
  .catch(() => undefined);

export function setSidebarPanel(panel: SidebarPanel): void {
  if (panel === current) return;
  current = panel;
  listeners.forEach((listener) => listener());
  AsyncStorage.setItem(STORAGE_KEY, panel).catch(() => undefined);
}

export function useSidebarPanel(): SidebarPanel {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => current,
    () => current,
  );
}

/** L'icône dont l'écran ouvert dépend ; `null` quand l'écran n'en désigne aucune (une conversation, les réglages). */
export function panelOfPath(pathname: string): SidebarPanel | null {
  if (pathname === "/assistant") return "assistant";
  if (pathname === "/mail") return "mail";
  if (pathname === "/calendar") return "calendar";
  if (pathname === "/todo") return "todo";
  if (pathname === "/meeting") return "meeting";
  if (pathname === "/visio") return "visio";
  if (pathname === "/collaboration") return "collaboration";
  if (pathname.startsWith("/workspace/")) return "collaborations";
  return null;
}
