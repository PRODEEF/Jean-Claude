/**
 * Où part le temps d'un tour, de la réception du message à la dernière écriture.
 *
 * La ligne « Tour : premier mot… fin… » ne comptait que le premier appel au modèle : sur
 * un envoi de 7 s, elle disait 0,8 s, et les 6 autres restaient sans explication (Yann,
 * 5 décembre). Celle-ci découpe tout le tour.
 */
export type TurnPhases = {
  /** Réception du message. */
  startedAt: number;
  /** Début du premier appel au modèle. */
  modelStartedAt: number;
  /** Fin du premier appel. */
  firstCallEndedAt: number;
  /** Durée d'un éventuel second appel (réponse après un appel d'outil), 0 sinon. */
  secondCallMs: number;
  /** Fin du tour, dernière écriture comprise. */
  endedAt: number;
  /** Outils appelés par le modèle au premier appel. */
  tools: string[];
  /** Modèle demandé par l'utilisateur, `null` s'il n'en a pas choisi. */
  requestedModel?: string | null;
  /** Modèle qui a réellement répondu : différent du demandé quand le repli a joué. */
  usedModel?: string | null;
};

const seconds = (ms: number) => `${(Math.max(0, ms) / 1000).toFixed(1)} s`;

/** Une ligne de journal : avant le modèle, premier appel, second appel, après, total, outils. */
export function describeTurn(phases: TurnPhases): string {
  const before = phases.modelStartedAt - phases.startedAt;
  const first = phases.firstCallEndedAt - phases.modelStartedAt;
  const total = phases.endedAt - phases.startedAt;
  // Le reste : écriture de la réponse, suggestions, titre. Calculé, pour que la somme tombe juste.
  const after = total - before - first - phases.secondCallMs;
  const tools = phases.tools.length > 0 ? phases.tools.join(", ") : "aucun";

  return (
    `Tour complet : avant le modèle ${seconds(before)}, premier appel ${seconds(first)}, ` +
    `second appel ${phases.secondCallMs > 0 ? seconds(phases.secondCallMs) : "—"}, ` +
    `après ${seconds(after)}, total ${seconds(total)}, outils : ${tools}, ` +
    `modèle demandé ${phases.requestedModel ?? "par défaut"}, répondu ${phases.usedModel ?? "—"}.`
  );
}

/**
 * De quoi se compose la consigne envoyée au modèle : le texte système, les outils (avec leur
 * nombre) et le fil de la conversation, en caractères. Un jeton vaut environ 3 à 4 caractères.
 *
 * Mesurée dans les tests, la consigne diffère de celle de la production (le rangement y est mis de
 * côté, la mémoire, l'agenda et les listes de l'utilisateur s'y ajoutent) : seule la ligne de
 * production dit ce que le modèle reçoit vraiment (Yann, 5 décembre : 10 698 jetons).
 */
export function describePrompt(request: {
  system?: string | undefined;
  messages: { content: string | unknown[] }[];
  tools?: { name: string }[] | undefined;
}): string {
  const system = request.system?.length ?? 0;
  const tools = request.tools ?? [];
  const toolChars = JSON.stringify(tools).length;
  const thread = request.messages.reduce(
    (total, message) =>
      total +
      (typeof message.content === "string"
        ? message.content.length
        : JSON.stringify(message.content).length),
    0,
  );
  const names = tools.length > 0 ? tools.map((tool) => tool.name).join(", ") : "aucun";

  return (
    `Consigne : système ${system} car., outils ${toolChars} car. (${tools.length} : ${names}), ` +
    `fil ${thread} car. (${request.messages.length} message${request.messages.length > 1 ? "s" : ""}).`
  );
}
