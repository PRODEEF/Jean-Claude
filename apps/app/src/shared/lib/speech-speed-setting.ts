import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "jc.speechSpeed";

/**
 * Les crans de vitesse de la voix. Entre 0,85× et 1,4× la voix reste naturelle : au-delà elle
 * devient hachée, d'où quatre crans et pas un curseur libre.
 */
export const SPEECH_SPEEDS = [
  { id: "slow", label: "Lente", rate: 0.85 },
  { id: "normal", label: "Normale", rate: 1 },
  { id: "fast", label: "Rapide", rate: 1.2 },
  { id: "faster", label: "Très rapide", rate: 1.4 },
] as const;

export type SpeechSpeedId = (typeof SPEECH_SPEEDS)[number]["id"];

const DEFAULT_SPEED: SpeechSpeedId = "normal";

/**
 * Vitesse de la voix choisie dans les réglages, propre à l'appareil comme les autres réglages de
 * voix : aucun changement de base de données. Une valeur inconnue retombe sur « Normale ».
 */
let current: SpeechSpeedId = DEFAULT_SPEED;
let loaded = false;
const listeners = new Set<() => void>();

function known(value: string | null): SpeechSpeedId {
  return SPEECH_SPEEDS.find((speed) => speed.id === value)?.id ?? DEFAULT_SPEED;
}

function publish(next: SpeechSpeedId): void {
  if (current === next) return;
  current = next;
  for (const listener of listeners) listener();
}

function load(): void {
  if (Platform.OS === "web") {
    try {
      publish(known(window.localStorage.getItem(KEY)));
    } catch {
      // Stockage bloqué (navigation privée) : la vitesse normale reste en service.
    }
    return;
  }
  AsyncStorage.getItem(KEY)
    .then((raw) => publish(known(raw)))
    .catch(() => undefined);
}

function ensureLoaded(): void {
  if (loaded) return;
  loaded = true;
  load();
}

function subscribe(listener: () => void): () => void {
  ensureLoaded();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Le coefficient de lecture choisi, lisible hors d'un composant (lecteur audio). */
export function currentSpeechRate(): number {
  ensureLoaded();
  return SPEECH_SPEEDS.find((speed) => speed.id === current)?.rate ?? 1;
}

export function setSpeechSpeed(speed: SpeechSpeedId): void {
  publish(speed);
  if (Platform.OS === "web") {
    try {
      window.localStorage.setItem(KEY, speed);
    } catch {
      // Sans stockage, le choix vaut pour cette session.
    }
    return;
  }
  AsyncStorage.setItem(KEY, speed).catch(() => undefined);
}

export function useSpeechSpeedSetting(): [SpeechSpeedId, (speed: SpeechSpeedId) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => current,
    () => DEFAULT_SPEED,
  );
  return [value, setSpeechSpeed];
}
