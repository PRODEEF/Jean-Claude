/**
 * Une liste vue à une date d'une série qui se répète : elle porte la règle de répétition
 * et la date de cette occurrence (`occurrenceAt`, posée par `projectOccurrences`).
 *
 * C'est elle qui déclenche la question « cette date seulement ou toute la série » avant
 * un déplacement : sans date d'occurrence (la série elle-même, ou une liste ponctuelle),
 * il n'y a qu'une seule chose à modifier.
 */
export function isSeriesOccurrence(list: {
  rrule: string | null;
  occurrenceAt?: string | undefined;
}): list is { rrule: string; occurrenceAt: string } {
  return list.rrule !== null && list.occurrenceAt !== undefined;
}

/**
 * La liste enregistrée vue à la date de `shown` : les cartes de la Todo et du volet
 * affichent la liste enregistrée (pour ne pas écrire un sous-ensemble de ses tâches),
 * mais la date, l'heure et la date d'occurrence sont celles de l'entrée cliquée.
 * Les cases cochées sont aussi celles de cette date. Une liste ponctuelle, ou la série
 * elle-même, reste telle quelle.
 */
export function atOccurrence<
  T extends {
    dueAt: string | null;
    dueAllDay: boolean | null;
    tasks: { id: string; done: boolean }[];
  },
>(
  saved: T,
  shown: {
    rrule: string | null;
    occurrenceAt?: string | undefined;
    dueAt: string | null;
    dueAllDay: boolean | null;
    /** « Fait » de cette date : c'est lui que lit une liste sans tâche (`isListDone`). */
    doneAt?: string | null | undefined;
    tasks: { id: string; done: boolean }[];
  },
): T & { occurrenceAt?: string } {
  if (shown.rrule === null || shown.occurrenceAt === undefined) return saved;
  return {
    ...withTasksOf(saved, shown),
    dueAt: shown.dueAt,
    dueAllDay: shown.dueAllDay,
    // Sans tâche, la case de la liste est le « fait » de cette date, pas celui de la série.
    ...(shown.doneAt !== undefined ? { doneAt: shown.doneAt } : {}),
    occurrenceAt: shown.occurrenceAt,
  };
}

/**
 * Les sous-tâches cochées après avoir coché ou décoché `changedIds` : ce qui s'écrit pour
 * une date de série, qui garde la liste entière des cases cochées et non un seul changement.
 */
export function doneIdsAfter(
  tasks: readonly { id: string; done: boolean }[],
  changedIds: readonly string[],
  done: boolean,
): string[] {
  const changed = new Set(changedIds);
  return tasks.filter((task) => (changed.has(task.id) ? done : task.done)).map((task) => task.id);
}

/**
 * Les cases de la liste enregistrée telles qu'elles se lisent à la date de `shown` : la
 * carte affiche la liste enregistrée, mais ses cases sont celles de l'entrée cliquée.
 */
export function withTasksOf<T extends { tasks: { id: string; done: boolean }[] }>(
  saved: T,
  shown: { tasks: { id: string; done: boolean }[] },
): T {
  const done = new Map(shown.tasks.map((task) => [task.id, task.done]));
  return {
    ...saved,
    tasks: saved.tasks.map((task) => ({ ...task, done: done.get(task.id) ?? task.done })),
  };
}
