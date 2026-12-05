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
    `après ${seconds(after)}, total ${seconds(total)}, outils : ${tools}.`
  );
}
