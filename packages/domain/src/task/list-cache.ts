import type { ListOccurrence, UpdateTaskList } from "./task.schema";

/**
 * Ce que l'écran doit montrer d'une modification de liste avant la réponse du serveur.
 *
 * `done` n'est pas un champ de la liste : l'état « fait » d'une liste sans tâche se lit
 * dans `doneAt`. Recopier le patch tel quel laissait la case immobile jusqu'à la
 * réponse du serveur, deux à trois secondes (Yann, 4 décembre, vidéo : la case de
 * « 14h00 START-UP DAY »). Un champ non renseigné reste intact.
 */
export function listCachePatch(patch: UpdateTaskList, nowIso: string): Record<string, unknown> {
  const { done, ...rest } = patch;
  return done === undefined ? rest : { ...rest, doneAt: done ? nowIso : null };
}

/**
 * Les occurrences d'une série, une seule date cochée ou décochée : celle du jour visé,
 * les autres ne bougent pas. Le tableau d'origine n'est pas modifié.
 */
export function withOccurrenceDone(
  occurrences: readonly ListOccurrence[],
  listId: string,
  occurrenceAt: string,
  done: boolean,
  nowIso: string,
): ListOccurrence[] {
  return occurrences.map((occurrence) =>
    occurrence.listId === listId && occurrence.occurrenceAt === occurrenceAt
      ? { ...occurrence, doneAt: done ? nowIso : null }
      : occurrence,
  );
}

/**
 * Les occurrences d'une série, les sous-tâches cochées d'une seule date remplacées : les
 * autres dates ne bougent pas. Le tableau d'origine n'est pas modifié.
 */
export function withOccurrenceDoneTasks(
  occurrences: readonly ListOccurrence[],
  listId: string,
  occurrenceAt: string,
  doneTaskIds: readonly string[],
): ListOccurrence[] {
  return occurrences.map((occurrence) =>
    occurrence.listId === listId && occurrence.occurrenceAt === occurrenceAt
      ? { ...occurrence, doneTaskIds: [...doneTaskIds] }
      : occurrence,
  );
}
