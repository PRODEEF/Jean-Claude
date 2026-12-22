import { Fragment, useRef, useState, type Ref } from "react";
import { Platform, Pressable, TextInput, View } from "react-native";
import { Plus } from "lucide-react-native";
import type { CalendarEntry, MomentKey, Task, TaskList, TaskListWithTasks } from "@jc/domain";
import {
  busyIntervalsOfDay,
  calendarDayOf,
  dayOfTask,
  dueForMoment,
  dueForPlace,
  dueOnForDay,
  firstFreeSlot,
  momentOf,
  momentsOfDay,
  openTaskCount,
  startOfDay,
  atOccurrence,
  isSeriesOccurrence,
} from "@jc/domain";
import { formatFullDay, formatTime, isSameDay } from "@/shared/lib/dates";
import { useBreakpoint } from "@/shared/hooks/use-breakpoint";
import { FONT_FAMILY } from "@/shared/lib/fonts";
import { useTheme } from "@/shared/providers/theme-provider";
import { TaskRowBlankZone, TaskRowCheckbox } from "@/shared/ui/task-list-card";
import { useDayPartBounds } from "@/shared/hooks/use-profile";
import { useFolderChoices, type FolderChoice } from "@/shared/hooks/use-folder-choices";
import { useTaskActions, useTaskLists } from "@/shared/hooks/use-task-lists";
import { useSeriesChoice } from "@/shared/providers/series-choice";
import { TaskDialog } from "@/features/todo/TaskDialog";
import { TaskListDeleteDialog } from "@/features/todo/TaskListDeleteDialog";
import { TaskListDialog, type TaskListTarget } from "@/features/todo/TaskListDialog";
import { ListCard } from "@/features/todo/ListCard";
import { eventTextTone, eventTone } from "./MonthGrid";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon";
import { Text } from "@/shared/ui/text";
import { EventFormDialog, type EventDialogTarget } from "./EventFormDialog";
import {
  useListDragHandle,
  useMomentDropZone,
  type DayDrag,
  type DropPlace,
} from "./lib/list-drag";
import { isWholeDay, ProposedLists, type ProposedList, type TodoProposal } from "./ProposedLists";

/** Heure proposée à un événement créé sur « Journée » puis rendu précis : 9 h. */
const DEFAULT_CREATE_MINUTE = 9 * 60;
/**
 * Écart entre deux journées de la Todo : fixe, non réglable (Yann, 30 novembre : le même
 * partout, et moins grand que les 192 pt de la V0.00.23). 96 pt sur grand écran, 120 pt sur
 * téléphone.
 */
const DAY_GAP_DESKTOP = 96;
const DAY_GAP_COMPACT = 120;

/**
 * Écart entre deux journées, en points. Un seul calcul pour les deux endroits où deux
 * journées se suivent : dans un bloc (`DueListsBoard`) et d'un bloc à l'autre (`TodoView`) ;
 * sans cela l'écart changeait au passage d'un mois ou du jour de départ (Yann, 30 novembre).
 */
export function dayGap(desktop: boolean): number {
  return desktop ? DAY_GAP_DESKTOP : DAY_GAP_COMPACT;
}
/** Début du matin pour la recherche d'un créneau libre — le matin n'a pas de borne de réglage. */
const MORNING_FROM_HOUR = 8;

export type DueListsBoardProps = {
  /** Les jours à afficher, dans l'ordre — une semaine ou un mois selon l'appelant. */
  days: Date[];
  lists: TaskListWithTasks[];
  /**
   * Rendez-vous du mois, sans ceux qu'une todoliste porte déjà : cette liste
   * s'affiche elle-même, la montrer deux fois ferait doublon.
   */
  events: CalendarEntry[];
  onOpenEvent: (event: CalendarEntry) => void;
  /** Une proposition de Jean-Claude, écrite à sa place en attendant d'être validée. */
  proposal?: TodoProposal | undefined;
  /** Posé sur la proposition affichée : la vue défile jusqu'à elle (Yann, 17 décembre). */
  proposalRef?: Ref<View> | undefined;
};

/**
 * Où tombe la proposition dans un moment : ses listes de ce jour et de ce moment, et le rang de la
 * première liste plus tardive devant laquelle elle s'écrit (`lists.length` : tout au bout). Dans
 * l'ordre des heures, pas au bout du moment (Yann, 17 décembre : « obligé de scroller pour la voir »).
 */
function placeProposal(
  proposal: TodoProposal | undefined,
  day: Date,
  moment: string,
  lists: { dueAt: string | null }[],
  bounds: Parameters<typeof momentOf>[1],
): { proposed: ProposedList[]; before: number } {
  const proposed = (proposal?.lists ?? []).filter(
    (entry) =>
      isSameDay(new Date(entry.dueAt), day) &&
      momentOf({ dueAt: entry.dueAt, dueAllDay: isWholeDay(entry.dueAt) }, bounds) === moment,
  );
  const first = proposed[0];
  if (first === undefined) return { proposed, before: -1 };
  // Strictement plus tardive : à heure égale, la proposition passe après la liste déjà là.
  const later = lists.findIndex(
    (list) => list.dueAt !== null && new Date(list.dueAt) > new Date(first.dueAt),
  );
  return { proposed, before: later === -1 ? lists.length : later };
}

/**
 * Todolistes échues, un bloc par jour découpé en moments (A.2).
 *
 * Chaque liste s'édite comme dans Mes listes : une ligne par tâche, à cocher,
 * indenter et réordonner sur place. Les bandeaux matin, après-midi et soir
 * restent — c'est eux qui situent la journée, Mes listes ne les a pas. Les
 * rendez-vous s'y rangent aussi, au moment de leur heure : une journée chargée
 * de rendez-vous est une journée chargée.
 */
export function DueListsBoard({
  days,
  lists,
  events,
  onOpenEvent,
  proposal,
  proposalRef,
}: DueListsBoardProps) {
  const today = new Date();
  const [listTarget, setListTarget] = useState<TaskListTarget | null>(null);
  const [eventTarget, setEventTarget] = useState<EventDialogTarget | null>(null);
  const [deleting, setDeleting] = useState<{ list: TaskList; occurrenceAt?: string } | null>(null);
  const [openedTask, setOpenedTask] = useState<Task | null>(null);
  // Resserré sur grand écran seulement : un mois entier de listes tient mal
  // sur téléphone où l'espace généreux protège du doigt, mais gagne à se
  // resserrer sur un écran large où plusieurs semaines sont visibles à la fois.
  const desktop = useBreakpoint() === "expanded";
  const bounds = useDayPartBounds();

  // La carte de validation suit la première des listes proposées ; le conteneur sert de repère
  // à la vue pour défiler jusqu'à la proposition.
  const renderProposal = (proposed: ProposedList[], current: TodoProposal) => {
    const first = current.lists[0];
    const holdsCard = first !== undefined && proposed.includes(first);
    return (
      <View ref={proposalRef}>
        <ProposedLists lists={proposed} card={holdsCard ? current.card : null} />
      </View>
    );
  };
  // Les listes telles qu'enregistrées : une entrée de `lists` peut n'être que
  // la projection d'une liste sur le jour de certaines de ses tâches, avec une
  // échéance remplacée par ce jour.
  const { data: savedLists } = useTaskLists();
  const folders = useFolderChoices();
  const { updateList, updateTask, createList, setOccurrence } = useTaskActions();
  const { askSeries } = useSeriesChoice();
  const [moveFailure, setMoveFailure] = useState<string | null>(null);
  /** La ligne vierge ouverte avant ou après une tâche principale par Entrée dans son titre. */
  const [draftMain, setDraftMain] = useState<{ listId: string; side: "before" | "after" } | null>(
    null,
  );
  /**
   * Où la liste tenue tomberait dans un moment : le trait d'insertion. La place vient de l'heure que
   * le dépôt lui donnerait (`dueForMoment`), pas du point exact lâché — les listes d'un moment
   * restent rangées par heure.
   */
  const [preview, setPreview] = useState<{ day: number; moment: MomentKey; index: number } | null>(
    null,
  );
  /**
   * L'échéance qu'aurait la liste tenue lâchée là : entre la voisine du dessus et celle du dessous,
   * d'après le curseur — et non plus une heure fixe du moment, qui la rangeait toujours au même endroit.
   */
  const placedDue = (
    day: Date,
    moment: MomentKey,
    saved: TaskListWithTasks,
    inMoment: TaskListWithTasks[],
    place: DropPlace,
  ) => {
    const others = inMoment.filter((item) => item.id !== saved.id && item.dueAt !== null);
    const before = [...others].reverse().find((item) => place.above.includes(item.id));
    const after = others.find((item) => !place.above.includes(item.id));
    return dueForPlace(
      day,
      moment,
      saved,
      { before: before?.dueAt ?? null, after: after?.dueAt ?? null },
      bounds,
    );
  };
  const showPreview = (
    drag: DayDrag | null,
    day: Date,
    moment: MomentKey,
    inMoment: TaskListWithTasks[],
    place: DropPlace,
  ) => {
    const saved =
      drag?.kind === "list" ? savedLists?.find((item) => item.id === drag.listId) : null;
    if (!drag || !saved) {
      setPreview((current) => (current === null ? current : null));
      return;
    }
    const due = new Date(placedDue(day, moment, saved, inMoment, place).dueAt).getTime();
    const index = inMoment.filter(
      (item) => item.dueAt !== null && new Date(item.dueAt).getTime() < due,
    ).length;
    const next = { day: startOfDay(day).getTime(), moment, index };
    setPreview((current) =>
      current &&
      current.day === next.day &&
      current.moment === next.moment &&
      current.index === index
        ? current
        : next,
    );
  };
  const previewHere = (day: Date, moment: MomentKey, index: number) =>
    preview !== null &&
    preview.day === startOfDay(day).getTime() &&
    preview.moment === moment &&
    preview.index === index;

  /**
   * Crée une liste sur un jour, au moment visé : la fenêtre s'ouvre déjà datée,
   * l'utilisateur n'a plus qu'à écrire le titre et ses tâches (§13.4.1).
   */
  const addList = (day: Date, moment: MomentKey) => {
    // Sans heure choisie, le formulaire propose le premier créneau d'une heure
    // libre du moment visé : après ce qui est déjà en place (demande de Yann,
    // 23 novembre).
    const fromHour =
      moment === "morning"
        ? MORNING_FROM_HOUR
        : moment === "afternoon"
          ? bounds.afternoonFrom
          : moment === "evening"
            ? bounds.eveningFrom
            : DEFAULT_CREATE_MINUTE / 60;
    const dayEvents = events.filter((event) => isSameDay(new Date(event.startsAt), day));
    const minute = firstFreeSlot(
      busyIntervalsOfDay(day, lists, dayEvents),
      // Aujourd'hui, pas de créneau déjà écoulé.
      Math.max(fromHour * 60, isSameDay(day, today) ? (today.getHours() + 1) * 60 : 0),
    );
    setEventTarget({ mode: "create", day, minute });
  };
  const fail = () => setMoveFailure("Le déplacement a échoué. Réessayez dans un instant.");

  /**
   * Crée une tâche principale — une liste — depuis la ligne de saisie d'un moment : on
   * écrit le titre, rien d'autre (§13.4.1). L'heure est celle qui suit ce que le moment
   * porte déjà : après la dernière liste ou le dernier rendez-vous, au premier créneau
   * d'une heure libre (Yann, 30 novembre).
   */
  const addMainTask = (
    title: string,
    day: Date,
    moment: MomentKey,
    inMoment: { lists: TaskListWithTasks[]; events: CalendarEntry[] },
  ) => {
    setMoveFailure(null);
    const failed = () => setMoveFailure("L'ajout a échoué. Réessayez dans un instant.");
    if (moment === "anytime") {
      createList.mutate(
        { title, kind: "todo", dueAt: startOfDay(day).toISOString(), dueAllDay: true },
        { onError: failed },
      );
      return;
    }

    const fromHour =
      moment === "morning"
        ? MORNING_FROM_HOUR
        : moment === "afternoon"
          ? bounds.afternoonFrom
          : bounds.eveningFrom;
    const dayEvents = events.filter((event) => isSameDay(new Date(event.startsAt), day));
    const afterExisting = busyIntervalsOfDay(day, inMoment.lists, inMoment.events).reduce(
      (latest, interval) => Math.max(latest, interval.to),
      fromHour * 60,
    );
    const minute = firstFreeSlot(
      busyIntervalsOfDay(day, lists, dayEvents),
      Math.max(afterExisting, isSameDay(day, today) ? (today.getHours() + 1) * 60 : 0),
    );
    const due = startOfDay(day);
    due.setHours(0, minute, 0, 0);
    createList.mutate(
      { title, kind: "todo", dueAt: due.toISOString(), dueAllDay: false },
      { onError: failed },
    );
  };

  /**
   * Une tâche principale écrite à la volée entre deux voisines : elle prend une heure entre celle
   * du dessus et celle du dessous, comme une liste qu'on glisse là (Yann, 16 décembre).
   */
  const addMainBeside = (
    title: string,
    day: Date,
    moment: MomentKey,
    neighbours: { before: string | null; after: string | null },
  ) => {
    setMoveFailure(null);
    createList.mutate(
      {
        title,
        kind: "todo",
        ...dueForPlace(day, moment, { dueAt: null, dueAllDay: null }, neighbours, bounds),
      },
      { onError: () => setMoveFailure("L'ajout a échoué. Réessayez dans un instant.") },
    );
  };

  /**
   * Dépose une liste ou une tâche sur un moment d'un jour. Seule l'échéance
   * d'une liste enregistrée se déplace : l'entrée recomposée pour le jour de
   * certaines de ses tâches n'a pas d'échéance à elle. Une tâche, elle, n'a
   * pas de créneau — le moment lâché ne compte pas, seul le jour.
   */
  const move = (
    drag: DayDrag,
    day: Date,
    moment: MomentKey,
    inMoment: TaskListWithTasks[],
    place: DropPlace,
  ) => {
    const saved = savedLists?.find((candidate) => candidate.id === drag.listId);
    if (!saved) return;
    setMoveFailure(null);

    if (drag.kind === "list") {
      const patch = placedDue(day, moment, saved, inMoment, place);
      const wholeSeries = () => updateList.mutate({ id: drag.listId, patch }, { onError: fail });
      // Une date d'une série : « tous les lundis à 10 h, je veux déplacer celui de lundi
      // prochain mais pas les autres » (Yann, 4 décembre).
      if (isSeriesOccurrence({ rrule: saved.rrule, occurrenceAt: drag.occurrenceAt })) {
        const occurrenceAt = drag.occurrenceAt;
        const movedTo = patch.dueAt;
        if (occurrenceAt && movedTo) {
          askSeries({
            title: saved.title,
            onAll: wholeSeries,
            onThisDate: () =>
              setOccurrence.mutate(
                { id: drag.listId, input: { occurrenceAt, movedTo } },
                { onError: fail },
              ),
          });
          return;
        }
      }
      wholeSeries();
      return;
    }
    updateTask.mutate(
      { listId: drag.listId, taskId: drag.taskId, patch: { dueOn: dueOnForDay(saved, day) } },
      { onError: fail },
    );
  };

  /** Pas vers la place qu'on occupe déjà. Un jour passé est permis (Yann, 29 novembre). */
  const canMoveTo = (
    drag: DayDrag,
    day: Date,
    moment: MomentKey,
    inMoment: TaskListWithTasks[],
    place: DropPlace,
  ) => {
    const saved = savedLists?.find((candidate) => candidate.id === drag.listId);
    if (!saved) return false;

    if (drag.kind === "task") {
      const task = saved.tasks.find((candidate) => candidate.id === drag.taskId);
      return task !== undefined && dayOfTask(saved, task) !== calendarDayOf(day);
    }
    if (saved.dueAt === null) return false;
    const due = placedDue(day, moment, saved, inMoment, place);
    return due.dueAt !== saved.dueAt || due.dueAllDay !== saved.dueAllDay;
  };

  const editedTask =
    openedTask === null
      ? null
      : ((savedLists ?? lists)
          .flatMap((list) => list.tasks)
          .find((task) => task.id === openedTask.id) ?? null);

  return (
    // Douze fois l'écart d'origine (16 et 20 pt) : les journées se lisaient collées
    // (demandes de Yann, 24 et 25 novembre, puis ×3 le 30 novembre).
    <View style={{ gap: dayGap(desktop) }}>
      {moveFailure ? <Text className="text-destructive text-sm">{moveFailure}</Text> : null}
      {days.map((day) => {
        const dayEvents = events
          .filter((event) => isSameDay(new Date(event.startsAt), day))
          .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
        const eventMoment = (event: CalendarEntry) =>
          momentOf({ dueAt: event.startsAt, dueAllDay: event.allDay }, bounds);
        const groups = momentsOfDay(
          lists,
          day,
          bounds,
          new Set(dayEvents.map((event) => eventMoment(event))),
        );
        const remaining = groups.reduce(
          (count, group) => count + group.lists.reduce((sum, list) => sum + openTaskCount(list), 0),
          0,
        );
        const isToday = isSameDay(day, today);

        return (
          // Pas de cadre autour de la journée : seul le fond de son titre la
          // distingue — gris, et bleu pour aujourd'hui (demande de Yann, 23 novembre).
          <View key={day.toISOString()} className="gap-2">
            <View
              className={`h-9 flex-row items-center justify-between gap-2 rounded-lg px-3 ${
                isToday ? "bg-primary" : "bg-border"
              }`}
            >
              <Text
                className={`text-sm font-semibold uppercase ${
                  isToday ? "text-primary-foreground" : "text-foreground"
                }`}
              >
                {formatFullDay(day)}
              </Text>
              <View className="flex-row items-center gap-1">
                {remaining > 0 ? (
                  <Text
                    className={`text-sm ${
                      isToday ? "text-primary-foreground" : "text-muted-foreground"
                    }`}
                  >
                    {remaining} à faire
                  </Text>
                ) : null}
                <AddListButton
                  onPrimary={isToday}
                  label={`Ajouter une liste le ${formatFullDay(day)}`}
                  onPress={() => addList(day, "anytime")}
                />
              </View>
            </View>

            {groups.map((group) => (
              <MomentSection
                key={group.moment.key}
                desktop={desktop}
                accepts={(drag, place) =>
                  canMoveTo(drag, day, group.moment.key, group.lists, place)
                }
                onDrop={(drag, _offsetY, place) =>
                  move(drag, day, group.moment.key, group.lists, place)
                }
                onHover={(drag, place) =>
                  showPreview(drag, day, group.moment.key, group.lists, place)
                }
              >
                {/* Bandeau gris sur toute la largeur : le moment structure la
                    journée. Même corps que le reste, mais en minuscules : le
                    jour est seul en majuscules, c'est lui qu'on lit d'abord.
                    `bg-border` et non `bg-muted` : ce dernier vaut la teinte
                    de fond des surfaces, quasi blanche, et le bandeau ne se
                    détachait presque pas de la carte du jour. */}
                <View className="bg-secondary h-7 flex-row items-center justify-between rounded-md px-2">
                  <Text className="text-foreground text-sm font-semibold">
                    {group.moment.label}
                  </Text>
                  <AddListButton
                    small
                    label={`Ajouter une liste, ${group.moment.label.toLowerCase()} du ${formatFullDay(day)}`}
                    onPress={() => addList(day, group.moment.key)}
                  />
                </View>
                {dayEvents
                  .filter((event) => eventMoment(event) === group.moment.key)
                  .map((event) => (
                    <EventLine key={event.id} event={event} onPress={() => onOpenEvent(event)} />
                  ))}
                {group.lists.map((list, position) => {
                  const saved = savedLists?.find((candidate) => candidate.id === list.id);
                  const dueOn = dueOnForDay(saved ?? list, day);
                  return (
                    <Fragment key={`${list.id}-${dueOn ?? "due"}`}>
                      {previewHere(day, group.moment.key, position) ? <InsertionLine /> : null}
                      {proposal &&
                      placeProposal(proposal, day, group.moment.key, group.lists, bounds).before ===
                        position
                        ? renderProposal(
                            placeProposal(proposal, day, group.moment.key, group.lists, bounds)
                              .proposed,
                            proposal,
                          )
                        : null}
                      {draftMain?.listId === list.id && draftMain.side === "before" ? (
                        <MainDraftRow
                          onCommit={(title) => {
                            addMainBeside(title, day, group.moment.key, {
                              before: group.lists[position - 1]?.dueAt ?? null,
                              after: list.dueAt,
                            });
                            setDraftMain(null);
                          }}
                          onCancel={() => setDraftMain(null)}
                        />
                      ) : null}
                      <DueList
                        list={list}
                        saved={saved}
                        movable={saved !== undefined && saved.dueAt === list.dueAt}
                        {...(dueOn ? { dueOn } : {})}
                        desktop={desktop}
                        folders={folders}
                        onOpenTask={setOpenedTask}
                        onEditList={(target) => setListTarget({ mode: "edit", list: target })}
                        onDeleteList={(target, occurrenceAt) =>
                          setDeleting({ list: target, ...(occurrenceAt ? { occurrenceAt } : {}) })
                        }
                        onTitleEnter={(side) => setDraftMain({ listId: list.id, side })}
                      />
                      {draftMain?.listId === list.id && draftMain.side === "after" ? (
                        <MainDraftRow
                          onCommit={(title) => {
                            addMainBeside(title, day, group.moment.key, {
                              before: list.dueAt,
                              after: group.lists[position + 1]?.dueAt ?? null,
                            });
                            setDraftMain(null);
                          }}
                          onCancel={() => setDraftMain(null)}
                        />
                      ) : null}
                    </Fragment>
                  );
                })}
                {previewHere(day, group.moment.key, group.lists.length) ? <InsertionLine /> : null}
                {(() => {
                  const place = placeProposal(proposal, day, group.moment.key, group.lists, bounds);
                  return place.before === group.lists.length && proposal
                    ? renderProposal(place.proposed, proposal)
                    : null;
                })()}
                {/* Vide, le moment ne montre qu'une case et « … » : rien à ajouter « à la
                    suite » de rien. Rempli, la ligne propose d'ajouter une tâche principale. */}
                <QuickAddRow
                  empty={
                    group.lists.length === 0 &&
                    !dayEvents.some((event) => eventMoment(event) === group.moment.key)
                  }
                  onAdd={(title) =>
                    addMainTask(title, day, group.moment.key, {
                      lists: group.lists,
                      events: dayEvents.filter((event) => eventMoment(event) === group.moment.key),
                    })
                  }
                />
              </MomentSection>
            ))}
          </View>
        );
      })}

      <EventFormDialog target={eventTarget} onClose={() => setEventTarget(null)} />
      <TaskListDialog target={listTarget} onClose={() => setListTarget(null)} />
      <TaskListDeleteDialog
        list={deleting?.list ?? null}
        occurrenceAt={deleting?.occurrenceAt}
        onClose={() => setDeleting(null)}
      />
      <TaskDialog task={editedTask} onClose={() => setOpenedTask(null)} />
    </View>
  );
}

/**
 * « + » discret au bout d'une ligne : ajouter une liste à cet endroit.
 * `small` tient dans un bandeau de 28 pt ; la zone d'appui reste, elle, celle
 * d'un doigt (`hitSlop`).
 */
function AddListButton({
  label,
  onPress,
  small = false,
  onPrimary = false,
}: {
  label: string;
  onPress: () => void;
  small?: boolean;
  /** Posé sur le fond bleu d'aujourd'hui : l'icône passe en blanc. */
  onPrimary?: boolean;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      hitSlop={small ? 12 : 8}
      onPress={onPress}
      accessibilityLabel={label}
      className={small ? "size-6" : "size-7"}
    >
      <Icon
        as={Plus}
        size={small ? 14 : 16}
        className={onPrimary ? "text-primary-foreground" : "text-muted-foreground"}
      />
    </Button>
  );
}

/** Un rendez-vous dans son moment : l'heure, puis le titre. Un appui l'ouvre. */
function EventLine({ event, onPress }: { event: CalendarEntry; onPress: () => void }) {
  const time = event.allDay ? null : formatTime(event.startsAt);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Rendez-vous ${event.title}${time ? `, à ${time}` : ""}`}
      className={`${eventTone(event)} h-7 flex-row items-center gap-2 rounded-md px-2`}
    >
      {time ? (
        <Text className={`${eventTextTone(event)} text-sm font-semibold`}>{time}</Text>
      ) : null}
      <Text className={`${eventTextTone(event)} min-w-0 flex-1 text-sm`} numberOfLines={1}>
        {event.title}
      </Text>
    </Pressable>
  );
}

/**
 * Ligne de saisie d'une tâche principale, au bas d'un moment : une zone vierge, sans case ni « … »
 * tant qu'on n'écrit rien (Yann, 15 décembre). Entrée crée la tâche, qui prend l'heure suivant
 * celles du moment (voir `addMainTask`).
 */
function QuickAddRow({ empty, onAdd }: { empty: boolean; onAdd: (title: string) => void }) {
  const { palette } = useTheme();
  const [title, setTitle] = useState("");
  const input = useRef<TextInput>(null);

  const submit = () => {
    const written = title.trim();
    if (written.length === 0) return;
    onAdd(written);
    setTitle("");
  };

  return (
    <View className="flex-row items-center gap-2 px-2">
      {title.length === 0 ? (
        <TaskRowBlankZone
          label="Ajouter une tâche à ce moment"
          onPress={() => input.current?.focus()}
        />
      ) : (
        <TaskRowCheckbox done={false} pending label="Nouvelle tâche" onPress={() => undefined} />
      )}
      <TextInput
        ref={input}
        value={title}
        onChangeText={setTitle}
        onSubmitEditing={submit}
        submitBehavior="submit"
        placeholder={empty ? "" : "Ajouter une tâche"}
        placeholderTextColor={palette.textMuted}
        accessibilityLabel="Ajouter une tâche à ce moment"
        style={{ fontFamily: FONT_FAMILY, color: palette.text }}
        className={`flex-1 text-sm ${Platform.select({ web: "outline-none" }) ?? ""}`}
      />
    </View>
  );
}

/**
 * La ligne vierge qu'Entrée ouvre avant ou après une tâche principale : on écrit, Entrée l'enregistre
 * à sa place dans la journée. Vide, Retour arrière, Échap ou la sortie du champ la referment.
 */
function MainDraftRow({
  onCommit,
  onCancel,
}: {
  onCommit: (title: string) => void;
  onCancel: () => void;
}) {
  const { palette } = useTheme();
  const [title, setTitle] = useState("");
  const done = useRef(false);

  const finish = (commit: boolean) => {
    if (done.current) return;
    done.current = true;
    const written = title.trim();
    if (commit && written.length > 0) onCommit(written);
    else onCancel();
  };

  return (
    <View className="flex-row items-center gap-2 px-2">
      {title.length === 0 ? (
        <TaskRowBlankZone label="Nouvelle tâche principale" onPress={() => undefined} />
      ) : (
        <TaskRowCheckbox done={false} pending label="Nouvelle tâche" onPress={() => undefined} />
      )}
      <TextInput
        value={title}
        onChangeText={setTitle}
        autoFocus
        maxLength={120}
        onKeyPress={(event) => {
          const key = event.nativeEvent.key;
          if (key === "Escape" || (key === "Backspace" && title.length === 0)) {
            event.preventDefault();
            finish(false);
          } else if (key === "Enter") {
            event.preventDefault();
            finish(true);
          }
        }}
        onBlur={() => finish(true)}
        accessibilityLabel="Nouvelle tâche principale"
        style={{ fontFamily: FONT_FAMILY, color: palette.text }}
        className={`flex-1 text-sm font-semibold ${Platform.select({ web: "outline-none" }) ?? ""}`}
      />
    </View>
  );
}

/**
 * Le trait d'insertion d'une liste qu'on glisse : épais, avec un point au bout, dans la couleur
 * d'assistant. Sans hauteur propre : le faire apparaître ne décale rien, et le dépôt ne bouge pas.
 */
function InsertionLine() {
  return (
    <View pointerEvents="none" style={{ height: 0, zIndex: 2 }}>
      <View
        className="bg-primary absolute inset-x-0 flex-row items-center"
        style={{ top: -2, height: 4, borderRadius: 2 }}
      >
        <View className="bg-primary -ml-1 size-2.5 rounded-full" />
      </View>
    </View>
  );
}

/** Un moment d'un jour, cible de dépôt d'une liste. */
function MomentSection({
  desktop,
  accepts,
  onDrop,
  onHover,
  children,
}: {
  desktop: boolean;
  accepts: (drag: DayDrag, place: DropPlace) => boolean;
  onDrop: (drag: DayDrag, offsetY: number, place: DropPlace) => void;
  onHover: (drag: DayDrag | null, place: DropPlace) => void;
  children: React.ReactNode;
}) {
  const zoneRef = useMomentDropZone(true, accepts, onDrop, onHover);
  return (
    <View ref={zoneRef} className={desktop ? "gap-1" : "gap-2"}>
      {children}
    </View>
  );
}

/**
 * Une liste échue ce jour-là : la carte de « Mes listes », la même.
 *
 * En-tête (case, repli, titre, type, dossier, échéance, menu) et éditeur
 * viennent de `ListCard`, comme dans le volet de droite : le calendrier ne
 * garde que ce qui lui est propre, la poignée de déplacement. `saved` est la
 * liste enregistrée — `list` peut n'en être que les tâches de ce jour, et les
 * envoyer seules effacerait le reste.
 */
function DueList({
  list,
  saved,
  movable,
  dueOn,
  desktop,
  folders,
  onOpenTask,
  onEditList,
  onDeleteList,
  onTitleEnter,
}: {
  list: TaskListWithTasks;
  saved: TaskListWithTasks | undefined;
  /** Vrai quand l'entrée porte l'échéance de la liste elle-même, la seule qu'on déplace. */
  movable: boolean;
  /** Jour des lignes nouvelles — absent quand c'est déjà l'échéance de la liste. */
  dueOn?: string;
  desktop: boolean;
  folders: FolderChoice[];
  onOpenTask: (task: Task) => void;
  onEditList: (list: TaskList) => void;
  /** `occurrenceAt` : la date de la série sur laquelle on a cliqué, pour ne supprimer que celle-là. */
  onDeleteList: (list: TaskList, occurrenceAt?: string) => void;
  onTitleEnter: (side: "before" | "after") => void;
}) {
  // Le glisser-déposer n'existe que sur le web : sans lui, la poignée serait
  // un décor qui ne fait rien.
  const draggable = movable && Platform.OS === "web";
  const { cardRef, gripRef } = useListDragHandle(list.id, draggable, list.occurrenceAt);

  // Les listes arrivent de la même requête que `saved` : sans elle, rien à
  // montrer qu'on puisse éditer sans risque d'effacer des tâches.
  if (!saved) return null;
  const subset = isTaskSubset(saved, list);
  // La carte porte la date de cette entrée : l'éditer demande « cette date ou la série ».
  const card = atOccurrence(saved, list);

  return (
    <View ref={cardRef}>
      <ListCard
        flat
        list={card}
        folders={folders}
        desktop={desktop}
        query=""
        onOpenTask={onOpenTask}
        onEdit={() => onEditList(card)}
        onDelete={() => onDeleteList(saved, list.occurrenceAt)}
        onTitleEnter={onTitleEnter}
        {...(subset ? { visibleTaskIds: list.tasks.map((task) => task.id) } : {})}
        {...(dueOn ? { dueOnForNew: dueOn } : {})}
        placeAt={{ dueAt: list.dueAt, dueAllDay: list.dueAllDay }}
        {...(draggable ? { gripRef } : {})}
      />
    </View>
  );
}

/** La carte du jour ne montre-t-elle qu'une partie des tâches de la liste ? */
export function isTaskSubset(saved: TaskListWithTasks, shown: TaskListWithTasks): boolean {
  if (saved.tasks.length !== shown.tasks.length) return true;
  const ids = new Set(shown.tasks.map((task) => task.id));
  return saved.tasks.some((task) => !ids.has(task.id));
}
