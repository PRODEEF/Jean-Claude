import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text as NativeText, View } from "react-native";
import {
  addTaskListItemsPayloadSchema,
  createEventsPayloadSchema,
  createRecurringEventPayloadSchema,
  createTaskListsPayloadSchema,
  deleteItemPayloadSchema,
  updateEventPayloadSchema,
  updateTaskListDueDatePayloadSchema,
  type Suggestion,
  type TaskListWithTasks,
} from "@jc/domain";
import { fontSize, fontWeight, MIN_TOUCH_TARGET, radius, spacing } from "@jc/design";
import { FONT_FAMILY } from "@/shared/lib/fonts";
import { useTheme } from "@/shared/providers/theme-provider";
import { Text } from "@/shared/ui/text";
import { useDetailPane } from "@/shared/providers/detail-pane";
import { useTaskLists } from "@/shared/hooks/use-task-lists";
import { useSuggestions } from "./hooks/use-suggestions";
import { ResolvedSuggestionNote, SuggestionCard } from "./SuggestionCard";
import type { ProposedList } from "@/features/calendar/ProposedLists";

/**
 * Une proposition de l'assistant, dans le volet de droite : la même carte que
 * dans le fil, déplacée. L'assistant propose, rien n'est créé avant le geste
 * de l'utilisateur (§12.1).
 *
 * Elle relit les propositions du fil plutôt que de recevoir l'objet : une fois
 * validée ou ignorée, la carte laisse la place à la note de résultat.
 */
export function SuggestionPaneBody({
  conversationId,
  suggestionId,
  placeInLists,
  placeInTodo,
}: {
  conversationId: string;
  suggestionId: string;
  /**
   * Place la carte d'une todoliste proposée dans « Mes listes », à sa date dans
   * l'ordre du temps. Sans cela, la carte s'affiche seule (autres propositions).
   */
  placeInLists?: (card: ReactNode, dueAt: string | null) => ReactNode;
  /**
   * Place la carte d'une proposition datée (liste, rendez-vous récurrent,
   * rendez-vous) dans « Calendrier – Todo », à partir de sa date.
   */
  placeInTodo?: (card: ReactNode, startsAt: string, lists?: ProposedList[]) => ReactNode;
}) {
  const { pending, resolved, resolve } = useSuggestions(conversationId);
  const pane = useDetailPane();
  // Les listes du compte : une complétion (« ajoute du lait aux courses ») se place à la date de la
  // liste visée, qu'on la voie dans la Todo (Yann, 18 décembre).
  const taskLists = useTaskLists().data;
  const suggestion = [...pending, ...resolved].find((item) => item.id === suggestionId);

  if (!suggestion) {
    return <Text className="text-sm text-muted-foreground">Cette proposition n'existe plus.</Text>;
  }

  if (suggestion.status !== "pending") {
    // Tranchée, la proposition laisse sa note au-dessus de la Todo de son jour : le volet
    // ne se vide pas (Yann, 1er décembre : « quand c'est ignoré on ne voit plus la todo »).
    const day = proposedDueAt(suggestion, taskLists);
    const note = <ResolvedSuggestionNote suggestion={suggestion} />;
    return day !== null && placeInTodo ? <>{placeInTodo(note, day)}</> : note;
  }

  const lists = proposedLists(suggestion, taskLists);
  // Plusieurs rendez-vous dans une phrase font plusieurs cartes : une fois celle-ci tranchée, le
  // volet passe à la suivante au lieu de rester sur ce qui vient d'être créé (Yann, 22 décembre).
  const next = pending.find((item) => item.id !== suggestion.id);
  const openNext = () => {
    if (!next) return false;
    pane.open({ kind: "suggestion", conversationId, suggestionId: next.id });
    return true;
  };
  const renderCard = (actionsOnly: boolean) => (
    <View>
      <SuggestionCard
        flat
        // Dans le volet de droite, la question est toujours dans la conversation à côté (ou dans
        // le renvoi « Voir la proposition » quand le modèle n'a rien écrit) : la répéter au-dessus
        // de la carte n'ajoute que du texte, et ses `**` s'y affichaient tels quels (Yann, 5 décembre).
        repeatsThread
        actionsOnly={actionsOnly}
        suggestion={suggestion}
        pendingAction={
          resolve.isPending && resolve.variables?.id === suggestion.id
            ? resolve.variables.action
            : null
        }
        onAccept={(input) =>
          resolve.mutate(
            { id: suggestion.id, action: "accept", ...input },
            {
              // Valider ouvre le volet sur ce qui vient d'être créé : on voit tout de
              // suite ce qu'on retrouvera ensuite. Datée, dans « Calendrier – Todo » ;
              // sans date, dans « Mes listes ».
              onSuccess: (result) => {
                if (openNext()) return;
                const created = result.taskLists[0];
                if (!created || !OPENS_CREATED.has(suggestion.kind)) return;
                pane.open({
                  kind: "list",
                  listId: created.id,
                  ...(created.dueAt ? { view: "todo" as const } : {}),
                });
              },
            },
          )
        }
        onDismiss={() =>
          resolve.mutate({ id: suggestion.id, action: "dismiss" }, { onSuccess: openNext })
        }
      />
    </View>
  );
  const card = renderCard(false);

  // Une todoliste proposée sans date lisible s'ouvre elle aussi dans « Calendrier – Todo », à
  // aujourd'hui, la carte au-dessus : « Voir la proposition » ramenait sur « Mes listes »
  // (Yann, 12 décembre).
  const startsAt =
    proposedDueAt(suggestion, taskLists) ??
    (OPENS_TODAY.has(suggestion.kind) ? new Date().toISOString() : null);
  if (startsAt !== null && placeInTodo) {
    return (
      <>{lists ? placeInTodo(renderCard(true), startsAt, lists) : placeInTodo(card, startsAt)}</>
    );
  }
  if (suggestion.kind === "create_task_list" && placeInLists) {
    return <>{placeInLists(card, startsAt)}</>;
  }
  return card;
}

/**
 * Les listes datées d'une todoliste proposée, telles qu'elles s'écriront dans la Todo.
 * `undefined` pour les autres propositions, ou si une liste n'a pas de date : la carte
 * reste alors au-dessus des jours.
 */
function proposedLists(
  suggestion: Suggestion,
  taskLists: TaskListWithTasks[] | undefined,
): ProposedList[] | undefined {
  // Une complétion s'écrit à la date de la liste visée : les nouvelles lignes y apparaissent en
  // bleu, avec la carte dessous.
  if (suggestion.kind === "add_task_list_items") {
    const target = completedList(suggestion, taskLists);
    if (!target?.list.dueAt) return undefined;
    return [
      {
        title: `${target.list.title} : ajout`,
        dueAt: target.list.dueAt,
        items: target.items,
        appendToExisting: true,
      },
    ];
  }
  // Un rendez-vous proposé s'écrit lui aussi à son heure, dans son moment, comme une liste sans
  // ligne : « dentiste, samedi 15h » tombe à 15h00 et non au-dessus de la Todo (Yann, 18 décembre).
  if (suggestion.kind === "create_events") {
    const events = createEventsPayloadSchema.safeParse(suggestion.payload);
    if (!events.success) return undefined;
    return events.data.events.map((event) => ({
      title: event.title,
      dueAt: event.startsAt,
      items: [],
    }));
  }
  if (suggestion.kind !== "create_task_list") return undefined;
  const proposed = createTaskListsPayloadSchema.safeParse(suggestion.payload);
  if (!proposed.success) return undefined;
  const lists: ProposedList[] = [];
  for (const list of proposed.data.lists) {
    if (list.dueAt === null) return undefined;
    lists.push({
      title: list.title,
      dueAt: list.dueAt,
      items: list.items.map((item) => item.title),
    });
  }
  return lists;
}

/**
 * Les propositions qui ouvrent « Calendrier – Todo » à aujourd'hui quand elles n'ont pas de date :
 * la liste proposée, et les cases à cocher — on les voit se cocher à leur place.
 */
const OPENS_TODAY = new Set<Suggestion["kind"]>(["create_task_list", "update_task_list_items"]);

/** Les propositions dont la validation ouvre le volet sur ce qu'elles ont créé. */
const OPENS_CREATED = new Set<Suggestion["kind"]>([
  "create_task_list",
  "create_recurring_event",
  "create_events",
]);

/**
 * La date de la proposition : c'est elle qui la place dans le temps. `null` pour
 * une liste sans date, ou une proposition qui n'en porte pas.
 */
function proposedDueAt(
  suggestion: Suggestion,
  taskLists: TaskListWithTasks[] | undefined,
): string | null {
  if (suggestion.kind === "add_task_list_items") {
    return completedList(suggestion, taskLists)?.list.dueAt ?? null;
  }
  if (suggestion.kind === "create_task_list") {
    const proposed = createTaskListsPayloadSchema.safeParse(suggestion.payload);
    return proposed.success ? (proposed.data.lists[0]?.dueAt ?? null) : null;
  }
  if (suggestion.kind === "create_recurring_event") {
    const proposed = createRecurringEventPayloadSchema.safeParse(suggestion.payload);
    return proposed.success ? proposed.data.startsAt : null;
  }
  if (suggestion.kind === "create_events") {
    const proposed = createEventsPayloadSchema.safeParse(suggestion.payload);
    return proposed.success ? (proposed.data.events[0]?.startsAt ?? null) : null;
  }
  // Supprimer ou déplacer : le volet s'ouvre sur le jour de la chose visée (ou sa nouvelle date),
  // où elle est visible à sa place, au lieu d'une carte « Supprimer / Ignorer » seule.
  if (suggestion.kind === "delete_item") {
    const proposed = deleteItemPayloadSchema.safeParse(suggestion.payload);
    return proposed.success ? (proposed.data.at ?? null) : null;
  }
  if (suggestion.kind === "update_task_list_due_date") {
    const proposed = updateTaskListDueDatePayloadSchema.safeParse(suggestion.payload);
    return proposed.success ? proposed.data.dueAt : null;
  }
  if (suggestion.kind === "update_event") {
    const proposed = updateEventPayloadSchema.safeParse(suggestion.payload);
    return proposed.success ? (proposed.data.startsAt ?? null) : null;
  }
  return null;
}

/** La liste que complète une proposition `add_task_list_items`, et les lignes qu'elle y ajoute. */
function completedList(
  suggestion: Suggestion,
  taskLists: TaskListWithTasks[] | undefined,
): { list: TaskListWithTasks; items: string[] } | null {
  const payload = addTaskListItemsPayloadSchema.safeParse(suggestion.payload);
  if (!payload.success) return null;
  const list = taskLists?.find((candidate) => candidate.id === payload.data.listId);
  return list ? { list, items: payload.data.items.map((item) => item.title) } : null;
}

/**
 * Ce que le fil garde d'une proposition quand le volet de droite existe : le
 * message de l'assistant et un bouton pour la voir. La carte entière, avec ses
 * gestes, est dans le volet.
 */
export function SuggestionPointer({
  suggestion,
  onOpen,
  onDismiss,
  repeatsThread = false,
}: {
  suggestion: Suggestion;
  onOpen: () => void;
  /** Annule la proposition sans l'ouvrir : même geste que « Annuler » de la carte du volet. */
  onDismiss: () => void;
  /** La phrase est déjà écrite telle quelle juste au-dessus : seul le bouton reste. */
  repeatsThread?: boolean;
}) {
  const { palette } = useTheme();

  return (
    <View
      style={
        repeatsThread
          ? styles.pointerBare
          : [
              styles.pointer,
              { backgroundColor: palette.surfaceElevated, borderColor: palette.border },
            ]
      }
    >
      {repeatsThread ? null : (
        <NativeText style={[styles.message, { color: palette.text }]} numberOfLines={3}>
          {suggestion.message}
        </NativeText>
      )}
      {/* Mêmes boutons que la carte du volet (Poser / Annuler), pour que le geste soit le même
          d'où qu'on le fasse (Yann, 28 décembre). */}
      <View style={styles.buttons}>
        <Pressable
          onPress={onOpen}
          hitSlop={ACTION_HIT_SLOP}
          accessibilityRole="button"
          accessibilityLabel="Voir la proposition de Jean-Claude"
          style={[styles.action, { backgroundColor: palette.accent }]}
        >
          <NativeText style={[styles.actionLabel, { color: palette.accentText }]}>
            Voir la proposition
          </NativeText>
        </Pressable>
        <Pressable
          onPress={onDismiss}
          hitSlop={ACTION_HIT_SLOP}
          accessibilityRole="button"
          accessibilityLabel="Annuler la proposition"
          style={[styles.action, styles.secondary, { borderColor: palette.border }]}
        >
          <NativeText style={[styles.actionLabel, { color: palette.textMuted }]}>Annuler</NativeText>
        </Pressable>
      </View>
    </View>
  );
}

/** Même gabarit que Poser / Annuler de la carte : 28 pt à l'œil, 44 pt au doigt. */
const ACTION_HEIGHT = 28;
const ACTION_HIT_SLOP = (MIN_TOUCH_TARGET - ACTION_HEIGHT) / 2;

const styles = StyleSheet.create({
  pointerBare: { alignSelf: "flex-start" },
  pointer: {
    alignSelf: "flex-start",
    maxWidth: "85%",
    gap: spacing.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  message: { fontFamily: FONT_FAMILY, fontSize: fontSize.md, lineHeight: 22 },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  action: {
    minHeight: ACTION_HEIGHT,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
  secondary: { borderWidth: 1 },
  actionLabel: { fontFamily: FONT_FAMILY, fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
});
