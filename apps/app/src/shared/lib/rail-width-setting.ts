import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "jc.railWidth";

/**
 * Largeur de la bande de gauche agrandie. Par défaut, celle que demande le bouton le plus large
 * (« Nouvelle conversation »), pas plus (Yann, 28 décembre) ; la poignée de droite l'ajuste.
 */
export const RAIL_DEFAULT_WIDTH = 216;
export const RAIL_MIN_WIDTH = 168;
export const RAIL_MAX_WIDTH = 320;

let current = RAIL_DEFAULT_WIDTH;
let loaded = false;
const listeners = new Set<() => void>();

function clamp(value: number): number {
  return Math.min(RAIL_MAX_WIDTH, Math.max(RAIL_MIN_WIDTH, Math.round(value)));
}

function publish(next: number): void {
  if (next === current) return;
  current = next;
  for (const listener of listeners) listener();
}

function load(): void {
  if (Platform.OS === "web") {
    try {
      const raw = Number(window.localStorage.getItem(KEY));
      if (Number.isFinite(raw) && raw > 0) publish(clamp(raw));
    } catch {
      // Stockage bloqué (navigation privée) : la largeur par défaut reste en service.
    }
    return;
  }
  AsyncStorage.getItem(KEY)
    .then((stored) => {
      const raw = Number(stored);
      if (Number.isFinite(raw) && raw > 0) publish(clamp(raw));
    })
    .catch(() => undefined);
}

function subscribe(listener: () => void): () => void {
  if (!loaded) {
    loaded = true;
    load();
  }
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setRailWidth(width: number): void {
  const next = clamp(width);
  publish(next);
  if (Platform.OS === "web") {
    try {
      window.localStorage.setItem(KEY, String(next));
    } catch {
      // Sans stockage, la largeur vaut pour cette session.
    }
    return;
  }
  AsyncStorage.setItem(KEY, String(next)).catch(() => undefined);
}

export function useRailWidth(): [number, (width: number) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => current,
    () => RAIL_DEFAULT_WIDTH,
  );
  return [value, setRailWidth];
}
