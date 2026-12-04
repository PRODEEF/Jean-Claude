import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  doneIdsAfter,
  isSeriesOccurrence,
  listCachePatch,
  withOccurrenceDone,
  withOccurrenceDoneTasks,
  type CreateTask,
  type CreateTaskList,
  type ListOccurrence,
  type ReplaceTasks,
  type SetOccurrence,
  type TaskListWithTasks,
  type UpdateTask,
  type UpdateTaskList,
} from "@jc/domain";
import { api } from "@/shared/lib/api";

/**
 * La plus grande page que l'API accepte (`cursorPaginationSchema`) : moins
 * d'allers-retours pour un compte qui reste sous ce volume, ce qui couvre
 * tout utilisateur réel aujourd'hui.
 */
const PAGE_SIZE = 100;

/**
 * Toutes les todolistes, tâches comprises (A.2).
 *
 * Une seule clé de cache pour l'onglet Mes listes, la barre latérale et le
 * calendrier : les trois lisent la même chose sous trois angles, et cocher une
 * tâche depuis l'un doit se voir aussitôt dans les deux autres.
 *
 * L'API est paginée par curseur (garde-fou pour un compte qui accumule
 * beaucoup de listes), mais ce hook en reste à un contrat « tout d'un coup » :
 * les trois écrans qui le consomment, et la recherche client sur ce qui est
 * déjà chargé, supposent la totalité des listes. Il boucle donc sur les pages
 * lui-même plutôt que de répercuter la pagination jusqu'ici.
 */
export function useTaskLists({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ["taskLists"],
    queryFn: () => fetchAllLists(),
    enabled,
  });
}

async function fetchAllLists(): Promise<TaskListWithTasks[]> {
  const lists: TaskListWithTasks[] = [];
  let cursor: string | undefined;

  do {
    const page = await api.tasks.lists({ cursor, limit: PAGE_SIZE });
    lists.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);

  return lists;
}

/**
 * Recharge ce que les todolistes alimentent.
 *
 * Le calendrier est invalidé avec elles : une échéance posée, déplacée ou
 * retirée synchronise l'événement lié côté serveur (A.3), et sans cela
 * l'agenda reste sur l'ancienne date jusqu'au rechargement de la page.
 */
function refreshTaskLists(queryClient: QueryClient): void {
  queryClient.invalidateQueries({ queryKey: ["taskLists"] });
  queryClient.invalidateQueries({ queryKey: ["calendar"] });
}

/** Clé commune des changements montrés avant la réponse du serveur. */
const OPTIMISTIC_KEY = ["taskLists", "optimistic"] as const;

/** `target` avec les seules clés renseignées de `patch` : un `undefined` laisse intact, un `null` efface. */
function withPatch<T extends object>(target: T, patch: object): T {
  const next = { ...target };
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) Object.assign(next, { [key]: value });
  }
  return next;
}

/**
 * La liste telle qu'elle s'affiche le temps que le serveur la crée. Son identifiant est
 * provisoire : elle est remplacée par la vraie dès la réponse.
 */
function pendingList(input: CreateTaskList): TaskListWithTasks {
  const now = new Date().toISOString();
  return {
    id: `pending-${Date.now()}-${Math.round(Math.random() * 1e9)}`,
    title: input.title,
    kind: input.kind,
    dueAt: input.dueAt ?? null,
    dueAllDay: input.dueAt ? (input.dueAllDay ?? false) : null,
    endsAt: input.endsAt ?? null,
    rrule: input.rrule ?? null,
    reminderMinutesBefore: input.reminderMinutesBefore ?? null,
    doneAt: null,
    notes: input.notes ?? null,
    location: input.location ?? null,
    color: input.color ?? null,
    eventId: null,
    sourceEventId: null,
    conversationId: null,
    folderId: input.folderId ?? null,
    createdByAssistant: false,
    createdAt: now,
    updatedAt: now,
    tasks: [],
  };
}

export function useTaskActions() {
  const queryClient = useQueryClient();
  const refresh = () => refreshTaskLists(queryClient);

  // Un déplacement ou un changement de date se voit tout de suite, avant la
  // réponse du serveur — comme dans Google Agenda. Si le serveur refuse, l'écran
  // revient à l'état d'avant. Le rechargement n'attend que le dernier geste en
  // cours : sans cela, la réponse du premier d'une rafale replaçait à l'écran
  // ce que le second n'avait pas encore confirmé.
  const showFirst = async (change: (lists: TaskListWithTasks[]) => TaskListWithTasks[]) => {
    await queryClient.cancelQueries({ queryKey: ["taskLists"] });
    const before = queryClient.getQueryData<TaskListWithTasks[]>(["taskLists"]);
    if (before) queryClient.setQueryData<TaskListWithTasks[]>(["taskLists"], change(before));
    return { before };
  };
  const putBack = (context: { before: TaskListWithTasks[] | undefined } | undefined) => {
    if (context?.before) queryClient.setQueryData(["taskLists"], context.before);
  };
  const refreshWhenLast = () => {
    if (queryClient.isMutating({ mutationKey: OPTIMISTIC_KEY }) <= 1) refresh();
  };

  // La liste créée se montre tout de suite, avant la réponse du serveur : la créer depuis
  // la Todo du calendrier n'était « pas instantané, pas fluide » (Yann, 30 novembre). Elle
  // prend sa vraie identité dès la réponse ; un refus la retire.
  const createList = useMutation({
    mutationKey: OPTIMISTIC_KEY,
    mutationFn: (input: CreateTaskList) => api.tasks.createList(input),
    onMutate: async (input) => {
      const pending = pendingList(input);
      const context = await showFirst((lists) => [...lists, pending]);
      return { ...context, pendingId: pending.id };
    },
    onSuccess: (created, _input, context) => {
      queryClient.setQueryData<TaskListWithTasks[]>(["taskLists"], (lists) =>
        lists?.map((list) =>
          list.id === context.pendingId ? { ...created, tasks: list.tasks } : list,
        ),
      );
    },
    onError: (_error, _input, context) => putBack(context),
    onSettled: refreshWhenLast,
  });

  const updateList = useMutation({
    mutationKey: OPTIMISTIC_KEY,
    mutationFn: (variables: { id: string; patch: UpdateTaskList }) =>
      api.tasks.updateList(variables.id, variables.patch),
    onMutate: (variables) => {
      const patch = listCachePatch(variables.patch, new Date().toISOString());
      return showFirst((lists) =>
        lists.map((list) => (list.id === variables.id ? withPatch(list, patch) : list)),
      );
    },
    onError: (_error, _variables, context) => putBack(context),
    onSettled: refreshWhenLast,
  });

  /** Les tâches saisies avec la liste, écrites d'un coup une fois la liste créée. */
  const fillList = useMutation({
    mutationFn: (variables: { listId: string; input: ReplaceTasks }) =>
      api.tasks.replaceTasks(variables.listId, variables.input),
    onSuccess: refresh,
  });

  // Même règle à la suppression : la liste disparaît tout de suite, et revient si le
  // serveur refuse.
  const removeList = useMutation({
    mutationKey: OPTIMISTIC_KEY,
    mutationFn: (id: string) => api.tasks.removeList(id),
    onMutate: (id) => showFirst((lists) => lists.filter((list) => list.id !== id)),
    onError: (_error, _id, context) => putBack(context),
    onSettled: refreshWhenLast,
  });

  // Une seule date d'une série : « cette date seulement », sans toucher à la série.
  // Cocher une date de la série se voit tout de suite, comme pour une liste ordinaire : la
  // case restait immobile jusqu'à la réponse du serveur (Yann, 4 décembre).
  const setOccurrence = useMutation({
    mutationFn: (variables: { id: string; input: SetOccurrence }) =>
      api.tasks.setOccurrence(variables.id, variables.input),
    onMutate: async ({ id, input }) => {
      if (input.done === undefined && input.doneTaskIds === undefined) return undefined;
      const key = ["taskLists", "occurrences"];
      await queryClient.cancelQueries({ queryKey: key });
      const before = queryClient.getQueriesData<ListOccurrence[]>({ queryKey: key });
      const now = new Date().toISOString();
      queryClient.setQueriesData<ListOccurrence[]>({ queryKey: key }, (occurrences) => {
        if (!occurrences) return occurrences;
        const { occurrenceAt, doneTaskIds } = input;
        const withDone =
          input.done === undefined
            ? occurrences
            : withOccurrenceDone(occurrences, id, occurrenceAt, input.done, now);
        return doneTaskIds === undefined
          ? withDone
          : withOccurrenceDoneTasks(withDone, id, occurrenceAt, doneTaskIds);
      });
      return { before };
    },
    onError: (_error, _variables, context) => {
      for (const [key, data] of context?.before ?? []) queryClient.setQueryData(key, data);
    },
    onSettled: refresh,
  });

  const addTask = useMutation({
    mutationFn: (variables: { listId: string; input: CreateTask }) =>
      api.tasks.addTask(variables.listId, variables.input),
    onSuccess: refresh,
  });

  const updateTask = useMutation({
    mutationKey: OPTIMISTIC_KEY,
    mutationFn: (variables: { listId: string; taskId: string; patch: UpdateTask }) =>
      api.tasks.updateTask(variables.listId, variables.taskId, variables.patch),
    onMutate: (variables) =>
      showFirst((lists) =>
        lists.map((list) =>
          list.id === variables.listId
            ? {
                ...list,
                tasks: list.tasks.map((task) =>
                  task.id === variables.taskId ? withPatch(task, variables.patch) : task,
                ),
              }
            : list,
        ),
      ),
    onError: (_error, _variables, context) => putBack(context),
    onSettled: refreshWhenLast,
  });

  const removeTask = useMutation({
    mutationFn: (variables: { listId: string; taskId: string }) =>
      api.tasks.removeTask(variables.listId, variables.taskId),
    onSuccess: refresh,
  });

  /**
   * Coche ou décoche des tâches d'une liste. Sur une date d'une série, les cases sont celles
   * de cette date seule (sinon cocher le lundi cochait aussi le lundi suivant, Yann, 4
   * décembre) : on écrit alors la liste entière des cases cochées de la date. Ailleurs, la
   * tâche elle-même.
   */
  const setTasksDone = (
    list: TaskListWithTasks,
    taskIds: readonly string[],
    done: boolean,
    options?: { onError?: () => void },
  ) => {
    if (isSeriesOccurrence(list)) {
      setOccurrence.mutate(
        {
          id: list.id,
          input: {
            occurrenceAt: list.occurrenceAt,
            doneTaskIds: doneIdsAfter(list.tasks, taskIds, done),
          },
        },
        options,
      );
      return;
    }
    for (const taskId of taskIds) {
      updateTask.mutate({ listId: list.id, taskId, patch: { done } }, options);
    }
  };

  return {
    createList,
    updateList,
    fillList,
    removeList,
    setOccurrence,
    addTask,
    updateTask,
    setTasksDone,
    removeTask,
  };
}

/**
 * Réécriture du contenu d'une liste depuis l'éditeur.
 *
 * Le rechargement n'a lieu qu'au succès : l'éditeur tient déjà l'état affiché,
 * et rafraîchir à chaque frappe lui reprendrait sa ligne en cours.
 *
 * Une portée par liste, et non une mutation partagée : deux réécritures de la
 * même liste ne partent alors jamais ensemble. Sans cela, un enregistrement
 * automatique et une sortie de champ pouvaient se croiser — la seconde ignorait
 * les identifiants que la première était en train d'attribuer, et le serveur
 * recréait les lignes concernées au lieu de les modifier, emportant leur
 * complétion et leurs notes.
 */
export function useReplaceTasks(listId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    scope: { id: `taskList-${listId}` },
    mutationFn: (input: ReplaceTasks) => api.tasks.replaceTasks(listId, input),
    onSuccess: () => refreshTaskLists(queryClient),
  });
}
