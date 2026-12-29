import { useSyncExternalStore } from "react";

/**
 * Le dossier que « Mes dossiers » met en avant dans la barre : le dernier dossier traité, sélectionné
 * et déplié (Yann, 29 décembre : plutôt le dossier que sa conversation, souvent ancienne). Partagé
 * entre la bande, qui le choisit, et la barre, qui le montre ; effacé dès qu'on ouvre autre chose.
 */
let focused: string | null = null;
const listeners = new Set<() => void>();

export function setFocusedFolder(folderId: string | null): void {
  if (focused === folderId) return;
  focused = folderId;
  listeners.forEach((listener) => listener());
}

export function useFocusedFolder(): string | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => focused,
    () => focused,
  );
}
