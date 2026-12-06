/**
 * Quand Jean-Claude prend la parole à l'ouverture de l'app (demande de Yann, 6 décembre :
 * « au bout de X secondes de connexion, une fenêtre voix animée se lance »).
 *
 * Il ne lit que ce qu'il a écrit et que l'utilisateur n'a pas encore vu : le point du matin, un
 * rappel. Rien n'est inventé pour la circonstance, et rien ne se lit deux fois.
 */

/** Délai entre l'arrivée sur l'app et l'apparition de la fenêtre. */
export const VOICE_GREETING_DELAY_MS = 4_000;

/** Au-delà, un message n'est plus « du matin » : le lire à voix haute serait déplacé. */
export const VOICE_GREETING_MAX_AGE_MS = 12 * 60 * 60 * 1000;

/** Le plus petit morceau d'un message de canal dont la voix a besoin. */
export type GreetingMessage = {
  role: string;
  content: string;
  createdAt: string;
};

/**
 * Le message à lire à voix haute, ou `null` s'il n'y a pas lieu de parler.
 *
 * Il faut : le réglage activé, de l'écrit non lu dans le canal, une fenêtre pas encore montrée
 * dans cette session, et que le dernier message soit de Jean-Claude, récent, et non vide.
 */
export function pickGreetingMessage(input: {
  enabled: boolean;
  unreadCount: number;
  alreadyShown: boolean;
  now: Date;
  messages: readonly GreetingMessage[];
}): GreetingMessage | null {
  if (!input.enabled || input.alreadyShown || input.unreadCount <= 0) return null;

  const latest = [...input.messages].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (!latest || latest.role !== "assistant" || latest.content.trim().length === 0) return null;

  const age = input.now.getTime() - new Date(latest.createdAt).getTime();
  // Une date illisible ou dans le futur ne dit rien de fiable : on ne parle pas.
  if (!Number.isFinite(age) || age < 0 || age > VOICE_GREETING_MAX_AGE_MS) return null;

  return latest;
}
