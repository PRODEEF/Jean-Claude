import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { DEFAULT_SPEECH_VOICE, SPEECH_VOICE_CHOICES } from "@jc/domain";

const KEY = "jc.speechVoice";

/**
 * Voix de Jean-Claude choisie dans les réglages, propre à l'appareil comme les autres réglages de
 * voix : aucun changement de base de données. Une valeur inconnue (voix retirée du catalogue)
 * retombe sur la voix en service.
 */
let current: string = DEFAULT_SPEECH_VOICE;
let loaded = false;
const listeners = new Set<() => void>();

function known(value: string | null): string {
  return SPEECH_VOICE_CHOICES.some((choice) => choice.id === value) && value !== null
    ? value
    : DEFAULT_SPEECH_VOICE;
}

function publish(next: string): void {
  if (current === next) return;
  current = next;
  for (const listener of listeners) listener();
}

function load(): void {
  if (Platform.OS === "web") {
    try {
      publish(known(window.localStorage.getItem(KEY)));
    } catch {
      // Stockage bloqué (navigation privée) : la voix en service reste celle de l'appareil.
    }
    return;
  }
  AsyncStorage.getItem(KEY)
    .then((raw) => publish(known(raw)))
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

/** La voix choisie, lisible hors d'un composant (lecteur audio, préparation d'un morceau). */
export function currentSpeechVoice(): string {
  if (!loaded) {
    loaded = true;
    load();
  }
  return current;
}

export function setSpeechVoice(voice: string): void {
  const next = known(voice);
  publish(next);
  if (Platform.OS === "web") {
    try {
      window.localStorage.setItem(KEY, next);
    } catch {
      // Sans stockage, le choix vaut pour cette session.
    }
    return;
  }
  AsyncStorage.setItem(KEY, next).catch(() => undefined);
}

export function useSpeechVoiceSetting(): [string, (voice: string) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => current,
    () => DEFAULT_SPEECH_VOICE,
  );
  return [value, setSpeechVoice];
}
