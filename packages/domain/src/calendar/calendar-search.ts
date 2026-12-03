/**
 * Recherche dans le calendrier : rendez-vous et todolistes datées, par leur titre,
 * leurs notes, ou les tâches d'une liste (Yann, 3 décembre : « le search sur la vue
 * calendrier »).
 *
 * Logique pure, ici et non dans l'écran, pour que web, iOS et Android trouvent
 * la même chose. Les majuscules et les accents ne comptent pas : « the » trouve
 * « Thé », comme dans une barre de recherche ordinaire.
 */

export type SearchableEvent = {
  id: string;
  title: string;
  notes: string | null;
  startsAt: string;
  allDay: boolean;
};

export type SearchableList = {
  id: string;
  title: string;
  notes?: string | null;
  dueAt: string | null;
  dueAllDay?: boolean | null;
  /** Rendez-vous porté par la liste : il ne s'affiche qu'une fois, par elle. */
  eventId?: string | null;
  tasks: readonly { title: string }[];
};

export type CalendarSearchResult = {
  kind: "event" | "list";
  id: string;
  title: string;
  /** Début, ou échéance pour une liste ; `null` pour une liste sans date. */
  at: string | null;
  allDay: boolean;
  /** Ce qui a fait trouver le résultat quand ce n'est pas son titre : une tâche de la liste. */
  hint: string | null;
};

/** En deçà, un ou deux caractères ramèneraient presque tout le calendrier. */
export const CALENDAR_SEARCH_MIN_LENGTH = 2;
export const CALENDAR_SEARCH_LIMIT = 30;

function fold(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export function searchCalendar(
  events: readonly SearchableEvent[],
  lists: readonly SearchableList[],
  query: string,
  now: Date,
): CalendarSearchResult[] {
  const needle = fold(query.trim());
  if (needle.length < CALENDAR_SEARCH_MIN_LENGTH) return [];

  const has = (text: string | null | undefined): boolean =>
    text !== null && text !== undefined && fold(text).includes(needle);

  const carried = new Set(lists.flatMap((list) => (list.eventId ? [list.eventId] : [])));
  const found: CalendarSearchResult[] = [];

  for (const event of events) {
    if (carried.has(event.id)) continue;
    if (!has(event.title) && !has(event.notes)) continue;
    found.push({
      kind: "event",
      id: event.id,
      title: event.title,
      at: event.startsAt,
      allDay: event.allDay,
      hint: null,
    });
  }

  for (const list of lists) {
    const task =
      has(list.title) || has(list.notes) ? undefined : list.tasks.find((t) => has(t.title));
    if (!has(list.title) && !has(list.notes) && !task) continue;
    found.push({
      kind: "list",
      id: list.id,
      title: list.title,
      at: list.dueAt,
      allDay: list.dueAllDay === true,
      hint: task ? task.title : null,
    });
  }

  const distance = (result: CalendarSearchResult): number =>
    result.at === null ? Number.POSITIVE_INFINITY : Math.abs(Date.parse(result.at) - now.getTime());

  return found
    .sort((a, b) => distance(a) - distance(b) || a.title.localeCompare(b.title, "fr"))
    .slice(0, CALENDAR_SEARCH_LIMIT);
}
