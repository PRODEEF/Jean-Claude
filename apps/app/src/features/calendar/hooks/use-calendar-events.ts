import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  inverseEventPatch,
  movesEvent,
  type CalendarEntry,
  type CalendarRange,
  type CreateCalendarEvent,
  type UpdateCalendarEvent,
  type UpdateWorkspaceEvent,
} from "@jc/domain";
import { api } from "@/shared/lib/api";
import { useShortcuts } from "@/shared/providers/shortcuts";

/**
 * Événements de la fenêtre affichée.
 *
 * Les bornes entrent dans la clé de cache : passer d'août à septembre est un
 * autre jeu de données, pas une invalidation du précédent — revenir en arrière
 * réaffiche alors le mois déjà chargé sans requête.
 */
export function useCalendarEvents(range: CalendarRange, keepPrevious = false) {
  return useQuery({
    queryKey: ["calendar", range.from, range.to],
    queryFn: () => api.calendar.list(range),
    // Vue Todo : la fenêtre s'allonge en défilant. Garder la précédente évite
    // que les rendez-vous disparaissent le temps de relire la plus longue.
    ...(keepPrevious ? { placeholderData: keepPreviousData } : {}),
  });
}

/**
 * Dates des listes datées de la fenêtre, séries dépliées (fusion rendez-vous /
 * todo). Sous la clé `taskLists` : tout ce qui change une liste — cocher, déplacer
 * une date, supprimer — invalide déjà cette clé, donc les dates se relisent seules.
 */
export function useListOccurrences(range: CalendarRange, keepPrevious = false) {
  return useQuery({
    queryKey: ["taskLists", "occurrences", range.from, range.to],
    queryFn: () => api.tasks.occurrences(range),
    ...(keepPrevious ? { placeholderData: keepPreviousData } : {}),
  });
}

export function useCalendarActions() {
  const queryClient = useQueryClient();
  const { recordUndo } = useShortcuts();

  // Toutes les fenêtres sont invalidées, pas seulement celle affichée : un
  // événement déplacé d'un mois à l'autre disparaît d'une fenêtre et apparaît
  // dans une autre, et les deux sont en cache.
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["calendar"] });

  // Déplacer ou supprimer un rendez-vous peut aussi changer une todoliste
  // liée (A.3) : le serveur répercute déjà la date ou détache le lien, mais
  // Mes listes, la barre latérale et la vue Todo du calendrier partagent la
  // même clé de cache que le calendrier, qui doit être invalidée avec elle.
  const refreshWithLinkedTaskLists = () => {
    refresh();
    queryClient.invalidateQueries({ queryKey: ["taskLists"] });
  };

  // Un événement d'espace laisse une ligne dans le fil de sa conversation :
  // le fil ouvert doit la montrer sans attendre le temps réel.
  const refreshShared = () => {
    refresh();
    queryClient.invalidateQueries({ queryKey: ["group"] });
  };

  /** `groupId` : l'événement va au calendrier de tous les membres de cette conversation. */
  const create = useMutation({
    mutationFn: async ({ groupId, ...input }: CreateCalendarEvent & { groupId?: string }) => {
      if (!groupId) return void (await api.calendar.create(input));
      await api.workspaceEvents.create({
        groupId,
        title: input.title,
        notes: input.notes ?? null,
        startsAt: input.startsAt,
        endsAt: input.endsAt ?? null,
        allDay: input.allDay,
        reminderMinutesBefore: input.reminderMinutesBefore ?? null,
      });
    },
    onSuccess: (_event, variables) => (variables.groupId ? refreshShared() : refresh()),
  });

  // Le calendrier montre le changement dès le geste, sans attendre le serveur ni
  // la relecture qui suivait (deux allers-retours avant que rien ne bouge) ; il
  // revient en arrière si le serveur refuse. Même principe que les todolistes.
  const showFirst = async (change: (entries: CalendarEntry[]) => CalendarEntry[]) => {
    await queryClient.cancelQueries({ queryKey: ["calendar"] });
    const previous = queryClient.getQueriesData<CalendarEntry[]>({ queryKey: ["calendar"] });
    queryClient.setQueriesData<CalendarEntry[]>({ queryKey: ["calendar"] }, (entries) =>
      entries ? change(entries) : entries,
    );
    return { previous };
  };

  const putBack = (context: { previous: CalendarSnapshot } | undefined) => {
    for (const [key, entries] of context?.previous ?? []) queryClient.setQueryData(key, entries);
  };

  const write = async (event: EntryRef, patch: UpdateCalendarEvent) => {
    if (event.space) await api.workspaceEvents.update(event.id, sharedFields(patch));
    else await api.calendar.update(event.id, patch);
  };

  const refreshAfter = (event: EntryRef) =>
    event.space ? refreshShared() : refreshWithLinkedTaskLists();

  const update = useMutation({
    mutationFn: ({ event, patch }: { event: EntryRef; patch: UpdateCalendarEvent }) =>
      write(event, patch),
    onMutate: ({ event, patch }) =>
      showFirst((entries) =>
        entries.map((entry) => (entry.id === event.id ? withPatch(entry, patch) : entry)),
      ),
    onError: (_error, _variables, context) => putBack(context),
    // Le geste est déposé une fois le serveur d'accord : on n'annule pas ce qui n'a pas eu lieu.
    onSuccess: (_result, { event, patch }, context) => {
      const before = context?.previous
        .flatMap(([, entries]) => entries ?? [])
        .find((entry) => entry.id === event.id);
      const inverse = before ? inverseEventPatch(before, patch) : null;
      if (!inverse) return;
      recordUndo(movesEvent(inverse) ? "Rendez-vous déplacé" : "Rendez-vous modifié", {
        undo: async () => {
          await write(event, inverse);
          refreshAfter(event);
        },
        redo: async () => {
          await write(event, patch);
          refreshAfter(event);
        },
      });
    },
    // `onSettled` et non `onSuccess` : après un refus, la relecture remet aussi
    // le cache d'aplomb sur ce que le serveur a réellement.
    onSettled: (_result, _error, { event }) => refreshAfter(event),
  });

  const remove = useMutation({
    mutationFn: (event: EntryRef) =>
      event.space ? api.workspaceEvents.remove(event.id) : api.calendar.remove(event.id),
    onMutate: (event) => showFirst((entries) => entries.filter((entry) => entry.id !== event.id)),
    onError: (_error, _event, context) => putBack(context),
    onSettled: (_result, _error, event) =>
      event.space ? refreshShared() : refreshWithLinkedTaskLists(),
  });

  return { create, update, remove };
}

type CalendarSnapshot = [readonly unknown[], CalendarEntry[] | undefined][];

/**
 * L'entrée telle qu'elle sera une fois la modification enregistrée. Un champ
 * `undefined` laisse la valeur intacte, comme côté serveur.
 */
function withPatch(entry: CalendarEntry, patch: UpdateCalendarEvent): CalendarEntry {
  return {
    ...entry,
    ...(patch.title !== undefined ? { title: patch.title } : {}),
    ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
    ...(patch.startsAt !== undefined ? { startsAt: patch.startsAt } : {}),
    ...(patch.endsAt !== undefined ? { endsAt: patch.endsAt } : {}),
    ...(patch.allDay !== undefined ? { allDay: patch.allDay } : {}),
    ...(patch.rrule !== undefined ? { rrule: patch.rrule } : {}),
    ...(patch.reminderMinutesBefore !== undefined
      ? { reminderMinutesBefore: patch.reminderMinutesBefore }
      : {}),
    ...(patch.folderId !== undefined ? { folderId: patch.folderId } : {}),
  };
}

/** Ce qui suffit à savoir où écrire : un événement d'espace porte `space`. */
type EntryRef = Pick<CalendarEntry, "id" | "space">;

/**
 * Les champs qu'un événement d'espace connaît : ni récurrence ni dossier
 * propre. Écrit clé par clé, un `undefined` laissant la valeur intacte.
 */
function sharedFields(input: UpdateCalendarEvent): UpdateWorkspaceEvent {
  const fields: UpdateWorkspaceEvent = {};
  if (input.title !== undefined) fields.title = input.title;
  if (input.notes !== undefined) fields.notes = input.notes;
  if (input.startsAt !== undefined) fields.startsAt = input.startsAt;
  if (input.endsAt !== undefined) fields.endsAt = input.endsAt;
  if (input.allDay !== undefined) fields.allDay = input.allDay;
  if (input.reminderMinutesBefore !== undefined) {
    fields.reminderMinutesBefore = input.reminderMinutesBefore;
  }
  return fields;
}
