import { themeSchema, type Theme } from "./preferences.schema";
import { hexColorSchema } from "../shared/primitives";

/** Clé de l'appareil sous laquelle on garde le dernier thème connu. */
export const REMEMBERED_THEME_KEY = "jc.theme";

/** Le dernier thème et la dernière couleur d'assistant lus dans le profil. */
export type RememberedTheme = { theme: Theme; accent: string };

/**
 * Relit ce qu'on a gardé. Le thème vient du profil, donc d'un appel réseau : tant qu'il n'a pas
 * répondu, l'app suivait le réglage de l'ordinateur et s'affichait en clair pour quelqu'un qui
 * a choisi le sombre (Yann, 5 décembre : plus d'une seconde, « absurde »). Une valeur gardée sur
 * l'appareil sert au premier affichage ; le profil la corrige s'il dit autre chose.
 *
 * Illisible ou absente, on ne devine rien : `null`.
 */
export function parseRememberedTheme(raw: string | null): RememberedTheme | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const theme = themeSchema.safeParse((value as Record<string, unknown>)["theme"]);
    const accent = hexColorSchema.safeParse((value as Record<string, unknown>)["accent"]);
    return theme.success && accent.success ? { theme: theme.data, accent: accent.data } : null;
  } catch {
    return null;
  }
}

export function serializeRememberedTheme(value: RememberedTheme): string {
  return JSON.stringify(value);
}
