/** Durée prêtée à une liste sans durée annoncée : celle que le calendrier lui prête déjà. */
const DEFAULT_LIST_MINUTES = 60;
const MS_PER_MINUTE = 60_000;

interface ScheduledList {
  dueAt: string | null;
  durationMinutes?: number | undefined;
}

/**
 * Enchaîne dans la journée des listes que le modèle a posées à la même heure.
 *
 * Un message collé d'un bloc se sépare en plusieurs sujets (Planche, Pêche,
 * Appart'…) dits « à 14h » : les poser toutes à 14h les empilerait au calendrier.
 * La première garde son heure, chacune des suivantes commence quand la précédente
 * finit, avec la durée estimée de celle-ci (une heure à défaut).
 *
 * Une liste qui a déjà sa propre heure, ou aucune, n'est pas touchée : le modèle
 * a alors voulu quelque chose, et l'écraser contredirait la demande. Le calcul est
 * ici, pas dans le modèle, parce qu'une addition d'heures se trompe et se teste.
 */
export function chainListStarts<T extends ScheduledList>(lists: readonly T[]): T[] {
  const chained: T[] = [];
  lists.forEach((list, index) => {
    const previous = lists[index - 1];
    const previousChained = chained[index - 1];
    const sameAsPrevious =
      previous !== undefined &&
      previousChained !== undefined &&
      list.dueAt !== null &&
      previous.dueAt !== null &&
      Date.parse(list.dueAt) === Date.parse(previous.dueAt);

    if (!sameAsPrevious || previousChained === undefined || previousChained.dueAt === null) {
      chained.push(list);
      return;
    }

    const minutes = previousChained.durationMinutes ?? DEFAULT_LIST_MINUTES;
    const start = new Date(Date.parse(previousChained.dueAt) + minutes * MS_PER_MINUTE);
    chained.push({ ...list, dueAt: start.toISOString() });
  });
  return chained;
}
