import { cors } from "hono/cors";
import { isAllowedOrigin } from "./allowed-origin.js";

/**
 * Durée pendant laquelle le navigateur retient la réponse à une vérification `OPTIONS`.
 *
 * Le site et l'API sont sur deux adresses : avant chaque appel, le navigateur envoie d'abord
 * une requête de vérification (130 à 200 ms chez Yann, avant l'appel lui-même). Sans cet en-tête
 * Firefox ne la garde que 5 secondes : `/me` et `/conversations/assistant` étaient revérifiés
 * cinq fois dans une même session. Chrome plafonne à 2 h, Firefox à 24 h.
 */
export const PREFLIGHT_MAX_AGE_SECONDS = 86_400;

/** CORS de l'API : les origines autorisées, les en-têtes lisibles par l'app, la mémoire des vérifications. */
export function corsMiddleware(corsOrigin: string) {
  const allowedOrigins = corsOrigin.split(",");

  return cors({
    // On renvoie l'origine appelante plutôt que `*`, sans quoi le navigateur
    // refuse les requêtes authentifiées.
    origin: (origin) =>
      corsOrigin === "*" || isAllowedOrigin(origin, allowedOrigins) ? origin : null,
    credentials: true,
    // Sans cela le navigateur cache ces deux en-têtes à l'app : la page « Diagnostic de
    // vitesse » ne verrait ni les durées du serveur ni la région de la fonction.
    exposeHeaders: ["Server-Timing", "X-Vercel-Id"],
    maxAge: PREFLIGHT_MAX_AGE_SECONDS,
  });
}
