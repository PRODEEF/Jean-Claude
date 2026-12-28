import { useSyncExternalStore, type ReactNode } from "react";

/**
 * Un emplacement du bandeau de tête que l'écran ouvert remplit : les boutons de Mails et les vues du
 * Calendrier y montent (demande de Yann, 28 décembre : « chaque header doit aller dans le header »).
 * L'écran publie son contenu, le bandeau l'affiche ; tant que le bandeau ne l'affiche pas (fenêtre
 * étroite, téléphone), l'écran garde sa propre rangée. Même mécanique que `sidebar-slot`.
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
export function publishHeaderSlot(element: ReactNode | null): void {
  update({ element });
}

/** Le bandeau dit s'il montre le contenu déposé : l'écran retire alors sa propre rangée. */
export function setHeaderSlotHosted(hosted: boolean): void {
  update({ hosted });
}

export function useHeaderSlot(): ReactNode | null {
  return useSyncExternalStore(
    subscribe,
    () => state.element,
    () => state.element,
  );
}

export function useHeaderSlotHosted(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => state.hosted,
    () => state.hosted,
  );
}
