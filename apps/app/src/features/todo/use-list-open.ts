import { useCallback, useEffect, useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "jc.todo.collapsed";
const OPENED_KEY = "jc.todo.opened";

/**
 * Listes repliées, retenues sur l'appareil (demande de Yann, 24 novembre) :
 * un chevron fermé le reste quand on change de section ou qu'on revient.
 *
 * L'état vit hors des composants. Une carte est démontée dès qu'on quitte son
 * écran, et un état local repartait chaque fois « déplié » ; le même module sert
 * donc « Mes listes » et le calendrier, qui montrent la même liste. Une
 * préférence d'affichage, sans valeur d'un appareil à l'autre.
 */
let collapsed = new Set<string>();
/** Listes que l'utilisateur a dépliées lui-même : elles restent ouvertes même vides. */
let opened = new Set<string>();
let loaded = false;
let persistScheduled = false;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((listener) => listener());

function readIds(stored: string | null): string[] {
  if (!stored) return [];
  const parsed: unknown = JSON.parse(stored);
  return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
}

function load() {
  if (loaded) return;
  loaded = true;
  Promise.all([AsyncStorage.getItem(STORAGE_KEY), AsyncStorage.getItem(OPENED_KEY)])
    .then(([storedCollapsed, storedOpened]) => {
      // Ce que l'utilisateur a déjà replié ou déplié pendant le chargement est gardé.
      collapsed = new Set([...readIds(storedCollapsed), ...collapsed]);
      opened = new Set([...readIds(storedOpened), ...opened]);
      emit();
    })
    // Stockage indisponible (navigation privée) : les listes gardent leur état par défaut.
    .catch(() => undefined);
}

function persist() {
  // Replier toutes les listes d'un coup appelle ce module une fois par carte :
  // une seule écriture suit.
  if (persistScheduled) return;
  persistScheduled = true;
  setTimeout(() => {
    persistScheduled = false;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify([...collapsed])).catch(() => undefined);
    AsyncStorage.setItem(OPENED_KEY, JSON.stringify([...opened])).catch(() => undefined);
  }, 0);
}

function setOpen(id: string, open: boolean) {
  if (collapsed.has(id) === !open && opened.has(id) === open) return;
  const nextCollapsed = new Set(collapsed);
  const nextOpened = new Set(opened);
  if (open) {
    nextCollapsed.delete(id);
    nextOpened.add(id);
  } else {
    nextCollapsed.add(id);
    nextOpened.delete(id);
  }
  collapsed = nextCollapsed;
  opened = nextOpened;
  persist();
  emit();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/**
 * Une liste est-elle dépliée ? Dépliée par défaut, sauf si elle n'a aucune sous-tâche : il n'y a
 * rien à montrer dedans (Yann, 28 décembre). Dès que l'utilisateur la plie ou la déplie, son choix
 * l'emporte.
 */
export function useListOpen(
  listId: string,
  defaultOpen = true,
): [boolean, (open: boolean) => void] {
  useEffect(load, []);
  const open = useSyncExternalStore(
    subscribe,
    () => (collapsed.has(listId) ? false : opened.has(listId) ? true : defaultOpen),
    () => defaultOpen,
  );
  const change = useCallback((next: boolean) => setOpen(listId, next), [listId]);
  return [open, change];
}
