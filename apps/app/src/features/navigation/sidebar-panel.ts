import { useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Ce que montre la marge 2 (la barre à côté de la bande d'icônes) : celui de l'icône choisie dans la
 * marge 1 (demande de Yann, 13 décembre). Chaque panneau porte son bandeau bleu ; Calendrier et Mes
 * listes n'ont encore rien dessous, Réglages y range ses rubriques, Mails son arborescence.
 */
export type SidebarPanel =
  | "assistant"
  | "conversations"
  | "folders"
  | "recents"
  | "collaborations"
  | "meeting"
  | "visio"
  | "mail"
  | "calendar"
  | "todo"
  | "settings";

const STORAGE_KEY = "jc.sidebar.panel";
const KNOWN: ReadonlySet<string> = new Set<SidebarPanel>([
  "assistant",
  "conversations",
  "folders",
  "recents",
  "collaborations",
  "meeting",
  "visio",
  "mail",
  "calendar",
  "todo",
  "settings",
]);

let current: SidebarPanel = "conversations";
const listeners = new Set<() => void>();

// Partagé entre la bande et la barre : ce sont deux instances du même composant.
AsyncStorage.getItem(STORAGE_KEY)
  .then((stored) => {
    if (stored && KNOWN.has(stored) && stored !== current) {
      current = stored as SidebarPanel;
      listeners.forEach((listener) => listener());
    }
  })
  // Stockage indisponible (navigation privée) : on repart de « Conversations ».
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

/** L'icône dont l'écran ouvert dépend ; `null` quand l'écran n'en désigne aucune (le diagnostic, la revue des retours). */
export function panelOfPath(pathname: string): SidebarPanel | null {
  if (pathname === "/assistant") return "assistant";
  if (pathname === "/mail") return "mail";
  if (pathname === "/calendar") return "calendar";
  if (pathname === "/todo") return "todo";
  if (pathname === "/meeting") return "meeting";
  if (pathname === "/visio") return "visio";
  if (pathname === "/settings") return "settings";
  if (pathname === "/collaboration" || pathname.startsWith("/workspace/")) return "collaborations";
  if (pathname === "/chat" || pathname.startsWith("/chat/")) return "conversations";
  return null;
}
