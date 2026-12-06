import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "jc.voiceGreeting";

/**
 * « Me parler à l'ouverture » : réglage propre à l'appareil, désactivé d'office.
 *
 * Gardé sur l'appareil et non dans le profil : on le veut sur le téléphone du matin, pas forcément
 * sur l'ordinateur du bureau, et une voix qui se lance sans qu'on l'ait demandé serait intrusive
 * (§12.1 : suggestif, non intrusif). Aucun changement de base de données.
 */
let enabled = false;
const listeners = new Set<() => void>();

function publish(next: boolean): void {
  if (enabled === next) return;
  enabled = next;
  for (const listener of listeners) listener();
}

/** Relit le réglage gardé. Synchrone sur le web (aucun éclair), asynchrone sur mobile. */
function load(): void {
  if (Platform.OS === "web") {
    try {
      publish(window.localStorage.getItem(KEY) === "1");
    } catch {
      // Stockage bloqué (navigation privée) : le réglage reste désactivé.
    }
    return;
  }
  AsyncStorage.getItem(KEY)
    .then((raw) => publish(raw === "1"))
    .catch(() => undefined);
}

let loaded = false;

function subscribe(listener: () => void): () => void {
  if (!loaded) {
    loaded = true;
    load();
  }
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function save(next: boolean): void {
  publish(next);
  const raw = next ? "1" : "0";
  if (Platform.OS === "web") {
    try {
      window.localStorage.setItem(KEY, raw);
    } catch {
      // Sans stockage, le réglage ne survit pas au rechargement : il vaut pour cette session.
    }
    return;
  }
  AsyncStorage.setItem(KEY, raw).catch(() => undefined);
}

export function useVoiceGreetingSetting(): [boolean, (next: boolean) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => enabled,
    () => false,
  );
  return [value, save];
}
