import type { Context } from "hono";
import { createMiddleware } from "hono/factory";

const KEY = "serverTimings";

/**
 * Note la durée d'une étape de la requête (`auth`, par exemple).
 *
 * Posée sur le contexte plutôt que dans un journal : les durées repartent dans
 * l'en-tête `Server-Timing`, que le navigateur affiche dans l'onglet Réseau, là
 * où on regarde déjà quand un geste paraît lent (rework perf, 3 décembre).
 */
export function recordTiming(c: Context, name: string, milliseconds: number): void {
  const current: Record<string, number> = c.get(KEY) ?? {};
  current[name] = (current[name] ?? 0) + milliseconds;
  c.set(KEY, current);
}

/**
 * Chronomètre toute la requête et renvoie les étapes notées en `Server-Timing`.
 *
 * `total` va jusqu'au début de la réponse : pour un flux (le fil de conversation),
 * c'est le délai avant le premier octet, pas la durée du flux entier. Seuls des
 * noms d'étape et des durées sortent — rien qui porte une donnée de l'utilisateur.
 */
export const serverTiming = createMiddleware(async (c, next) => {
  const start = performance.now();
  await next();

  const steps: Record<string, number> = c.get(KEY) ?? {};
  const parts = Object.entries(steps).map(([name, ms]) => `${name};dur=${ms.toFixed(0)}`);
  parts.push(`total;dur=${(performance.now() - start).toFixed(0)}`);
  c.header("Server-Timing", parts.join(", "));
});
