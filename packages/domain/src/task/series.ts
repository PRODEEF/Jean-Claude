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
 * Une liste ponctuelle, ou la série elle-même, reste telle quelle.
 */
export function atOccurrence<T extends { dueAt: string | null; dueAllDay: boolean | null }>(
  saved: T,
  shown: { rrule: string | null; occurrenceAt?: string | undefined } & {
    dueAt: string | null;
    dueAllDay: boolean | null;
  },
): T & { occurrenceAt?: string } {
  if (shown.rrule === null || shown.occurrenceAt === undefined) return saved;
  return {
    ...saved,
    dueAt: shown.dueAt,
    dueAllDay: shown.dueAllDay,
    occurrenceAt: shown.occurrenceAt,
  };
}
