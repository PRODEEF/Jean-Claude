import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Réglage booléen propre à l'appareil, désactivé d'office.
 *
 * Gardé sur l'appareil et non dans le profil : on veut une voix sur le téléphone du matin, pas
 * forcément sur l'ordinateur du bureau, et une voix qui se lance sans qu'on l'ait demandée serait
 * intrusive (§12.1 : suggestif, non intrusif). Aucun changement de base de données.
 */
export function createDeviceSetting(key: string): {
  (): [boolean, (next: boolean) => void];
  /** Pose le réglage hors d'un composant : l'acceptation d'une proposition de l'assistant. */
  set: (next: boolean) => void;
} {
  let enabled = false;
  let loaded = false;
  const listeners = new Set<() => void>();

  function publish(next: boolean): void {
    if (enabled === next) return;
    enabled = next;
    for (const listener of listeners) listener();
  }

  // Synchrone sur le web (aucun éclair), asynchrone sur mobile.
  function load(): void {
    if (Platform.OS === "web") {
      try {
        publish(window.localStorage.getItem(key) === "1");
      } catch {
        // Stockage bloqué (navigation privée) : le réglage reste désactivé.
      }
      return;
    }
    AsyncStorage.getItem(key)
      .then((raw) => publish(raw === "1"))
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

  function save(next: boolean): void {
    publish(next);
    const raw = next ? "1" : "0";
    if (Platform.OS === "web") {
      try {
        window.localStorage.setItem(key, raw);
      } catch {
        // Sans stockage, le réglage ne survit pas au rechargement : il vaut pour cette session.
      }
      return;
    }
    AsyncStorage.setItem(key, raw).catch(() => undefined);
  }

  const useSetting = (): [boolean, (next: boolean) => void] => {
    const value = useSyncExternalStore(
      subscribe,
      () => enabled,
      () => false,
    );
    return [value, save];
  };
  return Object.assign(useSetting, { set: save });
}
