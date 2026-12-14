import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { DEFAULT_WAVE_SETTINGS, parseWaveSettings, type WaveSettings } from "@jc/domain";

/** Le dessin de l'onde de la voix : propre à l'appareil, sans colonne en base (comme le calendrier). */
const KEY = "jc.voiceWave";

let current: WaveSettings = DEFAULT_WAVE_SETTINGS;
let loaded = false;
const listeners = new Set<() => void>();

function publish(next: WaveSettings): void {
  current = next;
  for (const listener of listeners) listener();
}

function load(): void {
  if (Platform.OS === "web") {
    try {
      publish(parseWaveSettings(window.localStorage.getItem(KEY)));
    } catch {
      // Stockage bloqué (navigation privée) : l'onde garde son dessin par défaut.
    }
    return;
  }
  AsyncStorage.getItem(KEY)
    .then((raw) => publish(parseWaveSettings(raw)))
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

function update(patch: Partial<WaveSettings>): void {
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

/** Le dessin de l'onde de cet appareil, et de quoi en changer un champ. */
export function useVoiceWaveSettings(): [WaveSettings, typeof update] {
  const settings = useSyncExternalStore(
    subscribe,
    () => current,
    () => DEFAULT_WAVE_SETTINGS,
  );
  return [settings, update];
}
