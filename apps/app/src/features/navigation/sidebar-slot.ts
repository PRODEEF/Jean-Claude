import { useSyncExternalStore, type ReactNode } from "react";

/**
 * Un emplacement de la marge 2 que l'écran ouvert remplit : Mails y pose son arborescence
 * (demande de Yann, 13 décembre). L'écran publie son contenu, la marge l'affiche ; tant que la marge
 * ne l'affiche pas (fenêtre étroite, navigation masquée), l'écran garde sa propre colonne.
 */
type Slot = { element: ReactNode | null; hosted: boolean };

let state: Slot = { element: null, hosted: false };
const listeners = new Set<() => void>();

function update(next: Partial<Slot>): void {
  const merged = { ...state, ...next };
  if (merged.element === state.element && merged.hosted === state.hosted) return;
  state = merged;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** L'écran dépose son contenu ; `null` le retire. */
export function publishSidebarSlot(element: ReactNode | null): void {
  update({ element });
}

/** La marge dit si elle montre le contenu déposé : l'écran retire alors sa propre colonne. */
export function setSidebarSlotHosted(hosted: boolean): void {
  update({ hosted });
}

export function useSidebarSlot(): ReactNode | null {
  return useSyncExternalStore(
    subscribe,
    () => state.element,
    () => state.element,
  );
}

export function useSidebarSlotHosted(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => state.hosted,
    () => state.hosted,
  );
}
