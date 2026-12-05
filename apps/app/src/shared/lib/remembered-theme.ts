import { useLayoutEffect, useState } from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  parseRememberedTheme,
  REMEMBERED_THEME_KEY,
  serializeRememberedTheme,
  type RememberedTheme,
} from "@jc/domain";

/**
 * Le dernier thème connu de cet appareil, pour le tout premier affichage.
 *
 * Sur le web la lecture est synchrone et se fait avant l'affichage (`useLayoutEffect`) : aucune
 * image en clair pour quelqu'un qui a choisi le sombre. Sur mobile le stockage est asynchrone ;
 * l'app suit le réglage du système le temps de la lecture, ce qui est le meilleur choix probable.
 */
export function useRememberedTheme(): RememberedTheme | null {
  const [value, setValue] = useState<RememberedTheme | null>(null);

  useLayoutEffect(() => {
    if (Platform.OS === "web") {
      try {
        setValue(parseRememberedTheme(window.localStorage.getItem(REMEMBERED_THEME_KEY)));
      } catch {
        // Stockage bloqué (navigation privée) : on n'a simplement rien de gardé.
      }
      return;
    }
    AsyncStorage.getItem(REMEMBERED_THEME_KEY)
      .then((raw) => setValue(parseRememberedTheme(raw)))
      .catch(() => undefined);
  }, []);

  return value;
}

/** Garde le thème que le profil vient de donner, pour le prochain premier affichage. */
export function rememberTheme(value: RememberedTheme): void {
  const raw = serializeRememberedTheme(value);
  if (Platform.OS === "web") {
    try {
      window.localStorage.setItem(REMEMBERED_THEME_KEY, raw);
    } catch {
      // Sans stockage, le thème est simplement relu du profil à chaque ouverture.
    }
    return;
  }
  AsyncStorage.setItem(REMEMBERED_THEME_KEY, raw).catch(() => undefined);
}
