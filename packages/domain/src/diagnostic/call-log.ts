/**
 * Journal des derniers appels à l'API, pour la page « Diagnostic de vitesse » (équipe).
 *
 * Il remplace l'onglet Réseau du navigateur, que personne ne consulte sur téléphone : la
 * même lecture, sur les quatre plateformes. Seul ce qui sert à mesurer est gardé — jamais
 * le corps d'une requête, ni les paramètres, ni les identifiants du chemin.
 */

/** Une étape chronométrée par le serveur (`auth`, `total`…), en millisecondes. */
export type TimingStep = { name: string; ms: number };

export type ApiCall = {
  id: number;
  method: string;
  /** Chemin sans `/api`, identifiants remplacés par `:id`. */
  path: string;
  /** `null` : le réseau a échoué avant toute réponse. */
  status: number | null;
  /** Du départ de la requête à l'arrivée de ses en-têtes. */
  totalMs: number;
  /** Étapes mesurées par le serveur ; vide si l'en-tête n'a pas pu être lu. */
  steps: TimingStep[];
  /** Région de la fonction qui a répondu (`iad1`…), si Vercel l'a dite. */
  region: string | null;
};

/** Combien d'appels le journal garde : de quoi voir une séquence, pas un historique. */
export const CALL_LOG_SIZE = 20;

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** `/api/tasks/lists/3f2…` → `tasks/lists/:id` : le chemin sans rien de personnel. */
export function anonymizePath(pathname: string): string {
  return pathname.replace(/^\/api\//, "").replace(UUID, ":id");
}

/** Lit `total;dur=412, auth;dur=180` en étapes ; ignore ce qui n'a pas de durée lisible. */
export function parseServerTiming(header: string | null): TimingStep[] {
  if (!header) return [];
  return header.split(",").flatMap((part) => {
    const [name, ...params] = part.trim().split(";");
    const duration = params.map((param) => /^dur=([\d.]+)$/.exec(param.trim())?.[1]).find(Boolean);
    const ms = duration === undefined ? Number.NaN : Number(duration);
    return name && Number.isFinite(ms) ? [{ name, ms }] : [];
  });
}

/**
 * Région de la fonction, lue dans `x-vercel-id` (`cdg1::iad1::abc-123` : la région du
 * point d'entrée, puis celle de la fonction). Une seule région dans l'en-tête : c'est elle.
 */
export function functionRegion(vercelId: string | null): string | null {
  if (!vercelId) return null;
  const regions = vercelId.split("::").slice(0, -1);
  return regions.at(-1) ?? null;
}

/** Ajoute un appel en tête et ne garde que les `CALL_LOG_SIZE` plus récents. */
export function pushCall(log: readonly ApiCall[], call: ApiCall): ApiCall[] {
  return [call, ...log].slice(0, CALL_LOG_SIZE);
}

/** La durée d'une étape, ou `null` si le serveur ne l'a pas notée. */
export function stepMs(call: ApiCall, name: string): number | null {
  return call.steps.find((step) => step.name === name)?.ms ?? null;
}

/**
 * Où est passé le temps d'un appel : ce que le serveur a mis (`total`), dont la
 * vérification d'identité (`auth`), et le reste — réseau, navigateur, démarrage à froid.
 * `null` quand le serveur n'a rien dit : on ne devine pas.
 */
export function splitDuration(
  call: ApiCall,
): { serverMs: number; authMs: number; networkMs: number } | null {
  const serverMs = stepMs(call, "total");
  if (serverMs === null) return null;
  return {
    serverMs,
    authMs: stepMs(call, "auth") ?? 0,
    networkMs: Math.max(0, call.totalMs - serverMs),
  };
}

/** Médiane des durées : un appel isolé très lent ne dit pas ce qu'on vit d'habitude. */
export function medianMs(calls: readonly ApiCall[]): number | null {
  if (calls.length === 0) return null;
  const sorted = calls.map((call) => call.totalMs).sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const low = sorted[middle - 1] ?? 0;
  const high = sorted[middle] ?? 0;
  return sorted.length % 2 === 0 ? Math.round((low + high) / 2) : high;
}
