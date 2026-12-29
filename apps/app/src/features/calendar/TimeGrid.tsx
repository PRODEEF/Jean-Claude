import { useEffect, useMemo, useRef, type ReactNode } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type GestureResponderEvent,
} from "react-native";
import type { CalendarEntry, TaskListWithTasks } from "@jc/domain";
import {
  calendarDayOf,
  eventsOfDay,
  isListDone,
  layoutDayEvents,
  layoutDayLists,
  listsOfDay,
} from "@jc/domain";
import { ListChecks } from "lucide-react-native";
import { Icon } from "@/shared/ui/icon";
import { listPill } from "@/shared/lib/list-color";
import { useTheme } from "@/shared/providers/theme-provider";
import { Text } from "@/shared/ui/text";
import { EventMark, eventLabel, eventTextTone, eventTone } from "./MonthGrid";
import { useListDragHandle, useMomentDropZone } from "./lib/list-drag";
import { useDayPartBounds } from "@/shared/hooks/use-profile";
import { useNow } from "@/shared/hooks/use-now";
import { useCalendarSettings } from "@/shared/lib/calendar-settings";
import { formatDayLabel, formatTime, isSameDay } from "@/shared/lib/dates";
import { useSwipe } from "./lib/use-swipe";

export type TimeGridProps = {
  /** Les jours à mettre en colonnes : un seul en vue jour, sept en vue semaine. */
  days: Date[];
  events: CalendarEntry[];
  /** Todolistes échues, en bandeau au-dessus de la grille : elles chargent le jour. */
  lists: TaskListWithTasks[];
  onOpenEvent: (event: CalendarEntry) => void;
  /** Ouvre le détail cochable d'une liste posée dans le bandeau ou la grille. */
  onOpenList: (list: TaskListWithTasks) => void;
  /**
   * Appui sur un créneau libre — la minute est celle visée dans la colonne,
   * absente quand le geste ne dit pas où il a eu lieu (activation au clavier).
   */
  onCreateAt: (day: Date, minute?: number) => void;
  /** Une liste déposée sur un jour : à l'heure lâchée dans la grille, ou « dans la journée » depuis le bandeau. */
  onMoveList: (listId: string, day: Date, target: ListDropTarget) => void;
  /** Glissé de côté : la période d'avant et celle d'après. */
  onPrevious: () => void;
  onNext: () => void;
};

export type ListDropTarget = { kind: "slot"; minute: number } | { kind: "anytime" };

const HOUR_HEIGHT = 48;

/** Colonne des heures, à gauche de la grille. */
const GUTTER_WIDTH = 44;

/** En deçà, le titre d'un rendez-vous court n'est plus lisible. */
const MIN_EVENT_HEIGHT = 18;

/** Au-delà, le bandeau des tâches repousserait la grille hors de l'écran. */
const MAX_TASKS_PER_COLUMN = 3;

/** Marge laissée au-dessus du premier rendez-vous à l'ouverture. */
const LEAD_MINUTES = 60;

/**
 * Grille horaire, d'un jour ou d'une semaine.
 *
 * Une colonne par jour et une échelle d'heures : c'est la forme commune au
 * Calendrier iOS, à Google Calendar et à Fantastical (§4.2), et la vue jour
 * n'en est que le cas à une colonne. Les jours, la journée entière et les
 * listes restent en tête. Seules les heures défilent, dans le cadre.
 */
export function TimeGrid({
  days,
  events,
  lists,
  onOpenEvent,
  onOpenList,
  onCreateAt,
  onMoveList,
  onPrevious,
  onNext,
}: TimeGridProps) {
  const [{ gridStart, gridEnd, nowLine }] = useCalendarSettings();
  // Seules les heures choisies dans les réglages sont tracées : tout ce qui suit se
  // compte depuis `gridStart`, jamais depuis minuit.
  const hours24 = useMemo(
    () => Array.from({ length: gridEnd - gridStart }, (_, index) => gridStart + index),
    [gridStart, gridEnd],
  );
  const originMinute = gridStart * 60;
  const yOf = (minute: number) => ((minute - originMinute) / 60) * HOUR_HEIGHT;
  const today = useNow();
  const bounds = useDayPartBounds();
  const { scheme, palette } = useTheme();
  const swipe = useSwipe(onPrevious, onNext);

  const perDay = days.map((day) => {
    const dayEvents = eventsOfDay(events, day);
    // Une todoliste à heure précise se place comme un rendez-vous ; sans
    // heure, elle reste dans le bandeau plat au-dessus de la grille.
    const { timed: timedLists, untimed: dayLists } = layoutDayLists(
      listsOfDay(lists, day),
      day,
      bounds,
    );
    return {
      day,
      allDay: dayEvents.filter((event) => event.allDay),
      timed: layoutDayEvents(dayEvents, day),
      timedLists,
      lists: dayLists,
    };
  });

  const hasAllDay = perDay.some((column) => column.allDay.length > 0);
  const hasTasks = perDay.some((column) => column.lists.length > 0);
  const scroller = useRef<ScrollView>(null);
  const earliest = earliestMinute(perDay);
  const period = `${days[0]?.toISOString() ?? ""}:${days.length}`;

  const todayInView = days.some((day) => isSameDay(day, today));

  // À l'ouverture et à chaque changement de période : sur l'heure en cours
  // quand aujourd'hui est affiché — c'est là que l'on regarde —, sinon une
  // heure avant le premier créneau, pour le voir arriver plutôt que collé au bord.
  useEffect(() => {
    const now = new Date();
    const focus = todayInView ? now.getHours() * 60 + now.getMinutes() : earliest;
    const frame = requestAnimationFrame(() => {
      scroller.current?.scrollTo({ y: scrollOffset(focus, originMinute), animated: false });
    });
    return () => cancelAnimationFrame(frame);
  }, [earliest, period, todayInView, originMinute]);

  return (
    <View
      ref={swipe.zone}
      {...swipe.panHandlers}
      className="border-border min-h-0 flex-1 overflow-hidden rounded-xl border"
    >
      {/* Les séparateurs de colonnes sont tracés une seule fois, sur toute la hauteur, et non
          ligne par ligne (en-tête, journée, listes, heures) : chaque ligne arrondissait son
          trait à sa façon et la ligne verticale faisait une marche à chaque jonction (Yann,
          30 novembre). Les colonnes de chaque ligne partagent les mêmes largeurs : le trait
          tombe entre elles. */}
      <View
        pointerEvents="none"
        style={{ position: "absolute", top: 0, bottom: 0, left: GUTTER_WIDTH, right: 0 }}
        className="flex-row"
      >
        {days.map((day) => (
          <View key={day.toISOString()} className="border-border flex-1 border-l" />
        ))}
      </View>
      <View className="border-border flex-row border-b">
        <View style={{ width: GUTTER_WIDTH }} />
        {days.map((day) => (
          <View key={day.toISOString()} className="flex-1 items-center py-2">
            {/* Aujourd'hui : une pastille pleine, la même que dans le Mois. */}
            <Text
              className={`text-xs ${
                isSameDay(day, today)
                  ? "bg-primary text-primary-foreground rounded-full px-2 py-0.5 font-semibold"
                  : "text-muted-foreground"
              }`}
            >
              {formatDayLabel(day)}
            </Text>
          </View>
        ))}
      </View>

      {hasAllDay ? (
        <View className="border-border flex-row border-b">
          <View style={{ width: GUTTER_WIDTH }} className="justify-center px-1">
            <Text className="text-muted-foreground text-xs">journée</Text>
          </View>
          {perDay.map((column) => (
            <View key={column.day.toISOString()} className="min-h-8 flex-1 gap-0.5 p-0.5">
              {column.allDay.map((event) => (
                <Pressable
                  key={event.id}
                  onPress={() => onOpenEvent(event)}
                  accessibilityRole="button"
                  accessibilityLabel={eventLabel(event)}
                  className={`${eventTone(event)} flex-row items-center gap-0.5 rounded px-1 py-0.5`}
                >
                  <EventMark event={event} />
                  <Text
                    numberOfLines={1}
                    className={`${eventTextTone(event)} flex-1 text-xs leading-4`}
                  >
                    {event.title}
                  </Text>
                </Pressable>
              ))}
            </View>
          ))}
        </View>
      ) : null}

      {/* Les tâches ont leur propre bandeau, au-dessus des heures : une tâche
          « pour jeudi » n'occupe pas un créneau, mais elle pèse sur la journée
          et doit se voir sans changer d'onglet. */}
      {hasTasks ? (
        <View className="border-border flex-row border-b">
          <View style={{ width: GUTTER_WIDTH }} className="justify-center px-1">
            <Text className="text-muted-foreground text-xs">listes</Text>
          </View>
          {perDay.map((column) => (
            <DropZone
              key={column.day.toISOString()}
              day={column.day}
              today={today}
              className="min-h-8 flex-1 gap-0.5 p-0.5"
              onDropList={(listId) => onMoveList(listId, column.day, { kind: "anytime" })}
            >
              {column.lists.slice(0, MAX_TASKS_PER_COLUMN).map((list) => {
                // Sans couleur choisie, la pastille reste grise ; avec, elle prend la couleur de la
                // liste comme une liste à l'heure (Yann, 29 décembre : « SARAH OFF » restait grise).
                const pill = list.color ? listPill(list.color, scheme, palette) : null;
                return (
                  <DraggablePressable
                    key={list.id}
                    listId={`${list.id}@${calendarDayOf(column.day)}`}
                    onPress={() => onOpenList(list)}
                    accessibilityLabel={`Ouvrir la liste ${list.title}`}
                    className={pill ? "rounded px-1 py-0.5" : "bg-muted rounded px-1 py-0.5"}
                    {...(pill ? { style: { backgroundColor: pill.background } } : {})}
                  >
                    <Text
                      numberOfLines={1}
                      className={`${pill ? "" : "text-muted-foreground "}text-xs leading-4`}
                      {...(pill ? { style: { color: pill.foreground } } : {})}
                    >
                      {list.title}
                    </Text>
                  </DraggablePressable>
                );
              })}
              {column.lists.length > MAX_TASKS_PER_COLUMN ? (
                <Text className="text-muted-foreground px-1 text-xs">
                  +{column.lists.length - MAX_TASKS_PER_COLUMN}
                </Text>
              ) : null}
            </DropZone>
          ))}
        </View>
      ) : null}

      {/* Sans barre de défilement : elle prend de la largeur au corps de la grille et
          décale ses colonnes de celles de l'en-tête, qui est hors du défilement. */}
      <ScrollView ref={scroller} style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
        <View className="flex-row" style={{ height: hours24.length * HOUR_HEIGHT }}>
          <View style={{ width: GUTTER_WIDTH }}>
            {hours24.map((hour) => (
              <View key={hour} style={{ height: HOUR_HEIGHT }} className="items-end pr-1 pt-0.5">
                <Text className="text-muted-foreground text-xs">{hour}h</Text>
              </View>
            ))}
          </View>

          {perDay.map((column) => (
            <DropZone
              key={column.day.toISOString()}
              day={column.day}
              today={today}
              className="flex-1 overflow-hidden"
              onDropList={(listId, offsetY) =>
                onMoveList(listId, column.day, {
                  kind: "slot",
                  minute: (offsetY / HOUR_HEIGHT) * 60 + originMinute,
                })
              }
            >
              {hours24.map((hour) => (
                <View
                  key={hour}
                  style={{ height: HOUR_HEIGHT }}
                  className={hour === gridStart ? "" : "border-border border-t"}
                />
              ))}

              {/* Le jour en cours se détache d'un voile léger sur toute sa colonne. */}
              {isSameDay(column.day, today) ? (
                <View
                  pointerEvents="none"
                  style={[
                    StyleSheet.absoluteFill,
                    { backgroundColor: palette.accent, opacity: 0.07 },
                  ]}
                />
              ) : null}

              {/* Posé avant les événements : ceux-ci sont plus haut dans la
                pile et captent l'appui qui les vise. */}
              <Pressable
                style={StyleSheet.absoluteFill}
                accessibilityRole="button"
                accessibilityLabel={`Ajouter un événement le ${formatDayLabel(column.day)}`}
                onPress={(gesture) => {
                  const hour = pressedHour(gesture, gridStart, hours24.length);
                  if (hour === null) onCreateAt(column.day);
                  else onCreateAt(column.day, hour * 60);
                }}
              />

              {/* Todolistes échues à heure précise : même placement que les
                événements. L'appui ouvre le détail cochable, comme Google
                Calendar ouvre la fiche d'un rendez-vous (§4.2). */}
              {/* Même pastille que la vue Mois : icône, heure et titre, barrée quand
                tout est coché. Les listes à la même heure sont empilées par
                `layoutDayLists`, pas côte à côte. */}
              {column.timedLists.map((box) => (
                <DraggablePressable
                  key={box.list.id}
                  listId={`${box.list.id}@${calendarDayOf(column.day)}`}
                  onPress={() => onOpenList(box.list)}
                  accessibilityLabel={`Ouvrir la liste ${box.list.title}`}
                  className="absolute flex-row items-center gap-0.5 overflow-hidden rounded px-1 py-0.5"
                  style={{
                    // Couleur choisie par l'utilisateur ; sans elle, la couleur d'assistant.
                    backgroundColor: listPill(box.list.color, scheme, palette).background,
                    top: yOf(box.startMinute),
                    // 2 px de moins que la place réservée : un filet entre deux
                    // pastilles empilées, comme l'écart de la vue Mois.
                    height: Math.max(
                      ((box.endMinute - box.startMinute) / 60) * HOUR_HEIGHT - 2,
                      MIN_EVENT_HEIGHT,
                    ),
                    left: `${(box.lane / box.laneCount) * 100}%`,
                    width: `${100 / box.laneCount}%`,
                  }}
                >
                  <Icon
                    as={ListChecks}
                    size={10}
                    color={listPill(box.list.color, scheme, palette).foreground}
                  />
                  <Text
                    numberOfLines={1}
                    style={{ color: listPill(box.list.color, scheme, palette).foreground }}
                    className={`flex-1 text-xs leading-4 ${
                      isListDone(box.list) ? "line-through opacity-60" : ""
                    }`}
                  >
                    {box.list.dueAt
                      ? `${formatTime(box.list.dueAt)} ${box.list.title}`
                      : box.list.title}
                  </Text>
                </DraggablePressable>
              ))}

              {column.timed.map((box) => (
                <Pressable
                  key={box.event.id}
                  onPress={() => onOpenEvent(box.event)}
                  accessibilityRole="button"
                  accessibilityLabel={eventLabel(box.event)}
                  className={`${eventTone(box.event)} border-primary absolute overflow-hidden rounded border-l-2 px-1 py-0.5`}
                  style={{
                    top: yOf(box.startMinute),
                    height: Math.max(
                      ((box.endMinute - box.startMinute) / 60) * HOUR_HEIGHT,
                      MIN_EVENT_HEIGHT,
                    ),
                    left: `${(box.lane / box.laneCount) * 100}%`,
                    width: `${100 / box.laneCount}%`,
                  }}
                >
                  <View className="flex-row items-center gap-0.5">
                    <EventMark event={box.event} />
                    <Text
                      numberOfLines={1}
                      className={`${eventTextTone(box.event)} flex-1 text-xs leading-4`}
                    >
                      {box.event.title}
                    </Text>
                  </View>
                  <Text
                    numberOfLines={1}
                    className={`${eventTextTone(box.event)} text-xs leading-3 opacity-80`}
                  >
                    {formatTime(box.event.startsAt)}
                  </Text>
                </Pressable>
              ))}

              {/* Le trait de l'heure actuelle, comme Google Agenda : un point rouge et
                  une ligne, dans la colonne d'aujourd'hui seulement. */}
              {nowLine && isSameDay(column.day, today) ? (
                <NowLine
                  top={yOf(today.getHours() * 60 + today.getMinutes())}
                  visible={
                    today.getHours() * 60 + today.getMinutes() >= originMinute &&
                    today.getHours() * 60 + today.getMinutes() <= gridEnd * 60
                  }
                />
              ) : null}
            </DropZone>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

/**
 * Zone où l'on dépose une liste : un jour, passé compris (Yann, 29 novembre :
 * déplacer une tâche vers un jour passé doit être possible partout au calendrier).
 */
function DropZone({
  day,
  today,
  className,
  onDropList,
  children,
}: {
  day: Date;
  today: Date;
  className: string;
  onDropList: (listId: string, offsetY: number) => void;
  children: ReactNode;
}) {
  const zoneRef = useMomentDropZone(
    true,
    (drag) => drag.kind === "list",
    (drag, offsetY) => onDropList(drag.listId, offsetY),
  );
  return (
    <View ref={zoneRef} className={className}>
      {children}
    </View>
  );
}

/**
 * Pastille de liste que l'on peut aussi saisir pour la déplacer (web) ; l'appui
 * simple ouvre toujours son détail.
 */
function DraggablePressable({
  listId,
  onPress,
  accessibilityLabel,
  className,
  style,
  children,
}: {
  listId: string;
  onPress: () => void;
  accessibilityLabel: string;
  className: string;
  style?: React.ComponentProps<typeof Pressable>["style"];
  children: ReactNode;
}) {
  const { cardRef } = useListDragHandle(listId, Platform.OS === "web");
  return (
    <Pressable
      ref={cardRef}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      className={className}
      {...(style ? { style } : {})}
    >
      {children}
    </Pressable>
  );
}

/**
 * Heure visée par l'appui dans une colonne, ou `null` si le geste ne la donne pas.
 *
 * Sur le web, l'heure se lit à la position de l'appui **rapportée à la hauteur de la
 * colonne** (en pixels écran, mesurée sur l'élément lui-même), jamais à `offsetY`. Avec la
 * taille de texte du compte, l'application est agrandie par `zoom` sur la page : `offsetY`
 * sort alors multiplié par ce facteur, et l'heure proposée glissait de plus en plus loin du
 * clic (Yann, 30 novembre : cliquer à 14 h 30 proposait 16 h à « Grand », 23 h à « Très
 * grand »). Une fraction de la colonne ne dépend ni du zoom ni du navigateur.
 */
function pressedHour(
  gesture: GestureResponderEvent,
  firstHour: number,
  hourCount: number,
): number | null {
  const native: object = gesture.nativeEvent;
  if ("clientY" in native && typeof native.clientY === "number") {
    const target: unknown = gesture.currentTarget;
    if (
      typeof target === "object" &&
      target !== null &&
      "getBoundingClientRect" in target &&
      typeof target.getBoundingClientRect === "function"
    ) {
      const box: unknown = target.getBoundingClientRect();
      if (
        typeof box === "object" &&
        box !== null &&
        "top" in box &&
        "height" in box &&
        typeof box.top === "number" &&
        typeof box.height === "number" &&
        box.height > 0
      ) {
        return clampHour(
          firstHour + Math.floor(((native.clientY - box.top) / box.height) * hourCount),
          firstHour,
          hourCount,
        );
      }
    }
  }
  const y = pressOffsetY(gesture);
  return y === null
    ? null
    : clampHour(firstHour + Math.floor(y / HOUR_HEIGHT), firstHour, hourCount);
}

/**
 * Ordonnée de l'appui dans la colonne, ou `null` si le geste n'en porte pas.
 *
 * Sur iOS et Android, `onPress` reçoit un événement tactile qui porte
 * `locationY`. Sur le web, react-native-web lui passe l'événement `click` du
 * navigateur, qui n'a pas ce champ mais `offsetY` — relatif à la zone d'appui,
 * qui couvre toute la colonne. Lire `locationY` seul préremplissait donc le
 * formulaire à « NaN:00 » sur le web. Un appui au clavier n'a ni l'un ni
 * l'autre.
 */
function pressOffsetY(gesture: GestureResponderEvent): number | null {
  const native: object = gesture.nativeEvent;
  if (
    "locationY" in native &&
    typeof native.locationY === "number" &&
    Number.isFinite(native.locationY)
  ) {
    return native.locationY;
  }
  if (
    "offsetY" in native &&
    typeof native.offsetY === "number" &&
    Number.isFinite(native.offsetY)
  ) {
    return native.offsetY;
  }
  return null;
}

function clampHour(hour: number, firstHour: number, hourCount: number): number {
  return Math.min(Math.max(hour, firstHour), firstHour + hourCount - 1);
}

/** Trait horizontal de l'heure actuelle, posé par-dessus la colonne du jour. */
function NowLine({ top, visible }: { top: number; visible: boolean }) {
  if (!visible) return null;
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", left: 0, right: 0, top: top - 1, height: 2 }}
      className="bg-destructive"
    >
      <View
        style={{ position: "absolute", left: -4, top: -3, width: 8, height: 8, borderRadius: 4 }}
        className="bg-destructive"
      />
    </View>
  );
}

/** Première minute occupée par un rendez-vous ou une liste à l'heure, sur les jours affichés. */
function earliestMinute(
  columns: { timed: { startMinute: number }[]; timedLists: { startMinute: number }[] }[],
): number | null {
  let earliest: number | null = null;
  for (const column of columns) {
    for (const box of [...column.timed, ...column.timedLists]) {
      if (earliest === null || box.startMinute < earliest) earliest = box.startMinute;
    }
  }
  return earliest;
}

/** Défilement qui place la minute visée une heure sous le bord, sans passer minuit. */
function scrollOffset(focus: number | null, originMinute: number): number {
  if (focus === null) return 0;
  const minute = Math.max(originMinute, focus - LEAD_MINUTES);
  return ((minute - originMinute) / 60) * HOUR_HEIGHT;
}
