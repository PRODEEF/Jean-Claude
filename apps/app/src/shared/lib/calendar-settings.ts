import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

/** Réglages « Gestion du calendrier » : propres à l'appareil, sans colonne en base. */
export type CalendarSettings = {
  /** Premier jour de la semaine : 1 pour lundi, 0 pour dimanche. */
  weekStart: 0 | 1;
  /** Première heure montrée dans la grille des vues Jour et Semaine. */
  gridStart: number;
  /** Heure où la grille s'arrête (24 : minuit). */
  gridEnd: number;
  /** Trait de l'heure actuelle dans la colonne d'aujourd'hui. */
  nowLine: boolean;
};

export const DEFAULT_CALENDAR_SETTINGS: CalendarSettings = {
  weekStart: 1,
  gridStart: 0,
  gridEnd: 24,
  nowLine: true,
};

const KEY = "jc.calendarSettings";

let current: CalendarSettings = DEFAULT_CALENDAR_SETTINGS;
let loaded = false;
const listeners = new Set<() => void>();

function publish(next: CalendarSettings): void {
  current = next;
  for (const listener of listeners) listener();
}

/**
 * Relit ce qui est stocké en rattrapant champ par champ : une valeur absente ou
 * abîmée retombe sur son défaut, sans casser les autres.
 */
function parse(raw: string | null): CalendarSettings {
  if (!raw) return DEFAULT_CALENDAR_SETTINGS;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return DEFAULT_CALENDAR_SETTINGS;
    const read = (field: string): unknown => Reflect.get(value, field);
    const start = read("gridStart");
    const end = read("gridEnd");
    const gridStart =
      typeof start === "number" && Number.isInteger(start) && start >= 0 && start <= 12
        ? start
        : DEFAULT_CALENDAR_SETTINGS.gridStart;
    const gridEnd =
      typeof end === "number" && Number.isInteger(end) && end >= 13 && end <= 24
        ? end
        : DEFAULT_CALENDAR_SETTINGS.gridEnd;
    return {
      weekStart: read("weekStart") === 0 ? 0 : 1,
      gridStart,
      gridEnd,
      nowLine: read("nowLine") !== false,
    };
  } catch {
    return DEFAULT_CALENDAR_SETTINGS;
  }
}

function load(): void {
  if (Platform.OS === "web") {
    try {
      publish(parse(window.localStorage.getItem(KEY)));
    } catch {
      // Stockage bloqué (navigation privée) : les réglages restent ceux par défaut.
    }
    return;
  }
  AsyncStorage.getItem(KEY)
    .then((raw) => publish(parse(raw)))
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

function update(patch: Partial<CalendarSettings>): void {
  const next = { ...current, ...patch };
  publish(next);
  const raw = JSON.stringify(next);
  if (Platform.OS === "web") {
    try {
      window.localStorage.setItem(KEY, raw);
    } catch {
      // Sans stockage, le réglage ne vaut que pour cette session.
    }
    return;
  }
  AsyncStorage.setItem(KEY, raw).catch(() => undefined);
}

/** Les réglages du calendrier de cet appareil, et de quoi en changer un. */
export function useCalendarSettings(): [CalendarSettings, typeof update] {
  const settings = useSyncExternalStore(
    subscribe,
    () => current,
    () => DEFAULT_CALENDAR_SETTINGS,
  );
  return [settings, update];
}
