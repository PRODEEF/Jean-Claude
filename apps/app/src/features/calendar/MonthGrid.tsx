import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { CalendarDays, ListChecks, Users } from "lucide-react-native";
import type { CalendarEntry, TaskListWithTasks } from "@jc/domain";
import { calendarDayOf, eventsOfDay, isListDone, listsOfDay, openTaskCount } from "@jc/domain";
import { Icon } from "@/shared/ui/icon";
import { listTint } from "@/shared/lib/list-color";
import { useTheme } from "@/shared/providers/theme-provider";
import { Text } from "@/shared/ui/text";
import { addDays, formatTime, isSameDay, monthShort, weekdayLabels } from "@/shared/lib/dates";
import { useNow } from "@/shared/hooks/use-now";
import { usePointerDropTarget, usePointerListDrag } from "./lib/pointer-drag";

export type MonthGridHandle = {
  /**
   * Amène la semaine de `date` en haut de la grille. Une date hors de la fenêtre
   * affichée est retenue : la grille s'y rend dès que la fenêtre la couvre.
   */
  scrollToDate: (date: Date, animated: boolean) => void;
};

export type MonthGridProps = {
  /** Les semaines affichées, mois après mois : la fenêtre s'allonge en défilant. */
  weeks: Date[][];
  /** Jour sur lequel la grille s'ouvre, et où elle revient quand la fenêtre est refaite. */
  anchor: Date;
  /** Premier jour de la semaine, d'après les réglages du calendrier. */
  firstDay: 0 | 1;
  /** Le mois lu en haut de l'écran a changé : le bandeau le reprend. */
  onVisibleMonthChange: (month: Date) => void;
  /** Le haut / le bas de la fenêtre est proche : à elle de s'allonger. */
  onNearStart: () => void;
  onNearEnd: () => void;
  events: CalendarEntry[];
  /** Todolistes échues, toutes listes confondues : ce qui charge la journée (A.2). */
  lists: TaskListWithTasks[];
  /** Le jour cliqué, ou `null` tant que l'utilisateur n'en a choisi aucun. */
  selectedDay: Date | null;
  onSelectDay: (day: Date) => void;
  onOpenEvent: (event: CalendarEntry) => void;
  /**
   * Ouvre une liste. Absent quand le volet de droite n'existe pas (téléphone) :
   * la ligne de la liste reste alors un simple repère.
   */
  onOpenList?: (list: TaskListWithTasks) => void;
  /**
   * Une liste lâchée sur un jour (web) : elle garde son heure, seul le jour
   * change. `fromDay` est le jour (`AAAA-MM-JJ`) d'où on l'a prise : une liste
   * qui figure là par ses seules tâches datées ne se déplace pas comme les autres.
   */
  onMoveList: (listId: string, day: Date, fromDay: string) => void;
  /** Une liste lâchée sur une autre du même jour (`day`) : elles échangent leurs heures. */
  onSwapLists: (draggedId: string, targetId: string, day: string) => void;
  /** En deçà du point de rupture : pastilles au lieu des titres. */
  compact: boolean;
};

/** Épaisseur du liseré de couleur à gauche d'un rendez-vous ou d'une liste. */
const MARKER_WIDTH = 3;

/** Semaines visibles à la fois : la hauteur d'une ligne s'en déduit. */
const VISIBLE_WEEKS = 5;
/** Marge, en semaines, à partir de laquelle la fenêtre s'allonge. */
const EDGE_WEEKS = 3;

/** Ce qu'une cellule tient sous son numéro de jour : au-delà, elle déborde. */
const MAX_LINES_PER_CELL = 4;
/** Lignes montrées quand « N autres » prend la cinquième place. */
const LINES_BEFORE_MORE = 3;

/**
 * Grille mensuelle, qui défile de mois en mois sans interruption (Yann, 9 décembre).
 *
 * Les noms de jours restent en tête. Ce sont les semaines qui défilent, dans
 * le cadre : le haut de la grille ne quitte pas l'écran. Le 1er de chaque mois
 * porte le nom du mois ; les mois pairs et impairs alternent de teinte.
 *
 * En `compact`, les titres cèdent la place à des pastilles : un titre dans une
 * cellule étroite se tronque au deuxième caractère (§4.2).
 */
export const MonthGrid = forwardRef<MonthGridHandle, MonthGridProps>(function MonthGrid(
  {
  weeks,
  anchor,
  firstDay,
  onVisibleMonthChange,
  onNearStart,
  onNearEnd,
  events,
  lists,
  selectedDay,
  onSelectDay,
  onOpenEvent,
  onOpenList,
  onMoveList,
  onSwapLists,
  compact,
  },
  ref,
) {
  const today = useNow();
  const { palette } = useTheme();
  const scroller = useRef<ScrollView>(null);
  const [viewportHeight, setViewportHeight] = useState(0);
  const minRow = compact ? 64 : 96;
  const rowHeight = Math.max(minRow, Math.floor(viewportHeight / VISIBLE_WEEKS));

  const scrollY = useRef(0);
  const firstWeek = useRef<number | null>(null);
  const pendingDate = useRef<Date | null>(null);
  const extending = useRef({ start: false, end: false });
  const lastMonth = useRef<string>("");
  const quietUntil = useRef(0);

  const indexOfWeek = (date: Date) => {
    const time = date.getTime();
    return weeks.findIndex((week) => {
      const first = week[0];
      return first !== undefined && time >= first.getTime() && time < addDays(first, 7).getTime();
    });
  };

  const goTo = (date: Date, animated: boolean) => {
    const index = indexOfWeek(date);
    if (index < 0 || viewportHeight === 0) {
      pendingDate.current = date;
      return;
    }
    pendingDate.current = null;
    // Le défilement programmé passe devant tous les mois : le bandeau n'a pas à les
    // épeler un à un, il prend le dernier.
    quietUntil.current = Date.now() + (animated ? 700 : 150);
    scroller.current?.scrollTo({ y: index * rowHeight, animated });
  };

  useImperativeHandle(ref, () => ({ scrollToDate: goTo }));

  // La fenêtre a changé : soit un mois s'ajoute au-dessus (on rattrape sa hauteur pour que
  // rien ne bouge sous les yeux), soit elle est refaite ailleurs (on va à la date voulue).
  useLayoutEffect(() => {
    const first = weeks[0]?.[0]?.getTime() ?? null;
    if (first === null || viewportHeight === 0) return;
    const before = firstWeek.current;
    firstWeek.current = first;
    extending.current = { start: false, end: false };

    if (pendingDate.current) {
      goTo(pendingDate.current, false);
      return;
    }
    if (before === null) {
      goTo(anchor, false);
      return;
    }
    if (first < before) {
      const added = weeks.findIndex((week) => week[0]?.getTime() === before);
      if (added > 0) {
        scroller.current?.scrollTo({ y: scrollY.current + added * rowHeight, animated: false });
      } else {
        goTo(anchor, false);
      }
    }
    // Ne réagit qu’à un changement de fenêtre ou de hauteur, pas à `anchor` ni aux rappels.
  }, [weeks, viewportHeight, rowHeight]);

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = event.nativeEvent.contentOffset.y;
    scrollY.current = y;
    const top = Math.round(y / rowHeight);

    if (Date.now() >= quietUntil.current) {
      // Le mois du bandeau est celui de la deuxième ligne visible : la première est souvent
      // la fin du mois d'avant.
      const reading = weeks[Math.min(top + 1, weeks.length - 1)]?.[3];
      if (reading) {
        const key = `${reading.getFullYear()}-${reading.getMonth()}`;
        if (key !== lastMonth.current) {
          lastMonth.current = key;
          onVisibleMonthChange(new Date(reading.getFullYear(), reading.getMonth(), 1));
        }
      }
    }

    if (top < EDGE_WEEKS && !extending.current.start) {
      extending.current.start = true;
      onNearStart();
    }
    if (top + VISIBLE_WEEKS > weeks.length - EDGE_WEEKS && !extending.current.end) {
      extending.current.end = true;
      onNearEnd();
    }
  };

  const onViewportLayout = (event: LayoutChangeEvent) =>
    setViewportHeight(event.nativeEvent.layout.height);

  return (
    <View className="border-border min-h-0 flex-1 overflow-hidden rounded-xl border">
      <View className="border-border flex-row border-b">
        {weekdayLabels(firstDay).map((label) => (
          <View key={label} className="flex-1 px-2 py-2">
            <Text className="text-muted-foreground text-xs">{label}</Text>
          </View>
        ))}
      </View>

      <ScrollView
        ref={scroller}
        style={{ flex: 1 }}
        onLayout={onViewportLayout}
        onScroll={onScroll}
        scrollEventThrottle={32}
        showsVerticalScrollIndicator={false}
      >
        <View>
          {weeks.map((week) => (
            <View key={week[0]?.toISOString()} className="flex-row" style={{ height: rowHeight }}>
              {week.map((day) => {
                const oddMonth = day.getMonth() % 2 === 1;
                const isToday = isSameDay(day, today);
                const selected = selectedDay !== null && isSameDay(day, selectedDay);
                // Chaque liste garde son titre : une liste est une chose à part entière,
                // pas un compte de tâches fusionné avec celles du même jour (Yann,
                // 12 novembre). Rendez-vous et listes partagent donc le même budget
                // de lignes et le même « N autres » que Google Agenda.
                const entries = cellEntries(eventsOfDay(events, day), listsOfDay(lists, day));
                const openTasks = entries.reduce(
                  (count, entry) => count + (entry.kind === "list" ? openTaskCount(entry.list) : 0),
                  0,
                );
                const { shown, hidden } = fitEntries(entries, compact);

                return (
                  <DayCell
                    key={day.toISOString()}
                    droppable
                    onDropList={(dragKey) => {
                      const [listId = "", fromDay = ""] = dragKey.split("@");
                      onMoveList(listId, day, fromDay);
                    }}
                    className={`border-border min-w-0 flex-1 gap-1 border-b border-r p-1 ${
                      selected ? "bg-muted" : ""
                    }`}
                  >
                    {/* La cellule n'est pas elle-même pressable : elle porte les
                  rendez-vous, qui le sont, et un bouton dans un bouton n'est
                  pas du HTML valide. Le sélecteur de jour est donc posé en
                  fond — avant eux dans la pile, pour qu'ils captent l'appui
                  qui les vise — et le contenu inerte le laisse passer. */}
                    {/* Un mois sur deux est voilé : seule limite visible d'un défilement continu. */}
                    {oddMonth && !selected ? (
                      <View
                        pointerEvents="none"
                        style={[
                          StyleSheet.absoluteFill,
                          { backgroundColor: palette.textMuted, opacity: 0.07 },
                        ]}
                      />
                    ) : null}
                    <Pressable
                      style={StyleSheet.absoluteFill}
                      onPress={() => onSelectDay(day)}
                      accessibilityRole="button"
                      accessibilityLabel={`${day.getDate()}, ${entries.length} élément(s), ${openTasks} tâche(s) à faire`}
                      accessibilityState={{ selected }}
                    />

                    <View
                      className="flex-row items-center justify-end gap-1"
                      style={{ pointerEvents: "none" }}
                    >
                      {/* Le 1er d'un mois dit lequel commence : seul repère d'un défilement continu. */}
                      {day.getDate() === 1 ? (
                        <Text className="text-foreground text-xs font-semibold">
                          {monthShort(day)}
                        </Text>
                      ) : null}
                      <Text
                        className={`text-xs text-foreground ${
                          isToday
                            ? "bg-primary text-primary-foreground h-5 w-5 rounded-full text-center leading-5"
                            : ""
                        }`}
                      >
                        {day.getDate()}
                      </Text>
                    </View>

                    {/* `box-none` et non `none` : la colonne elle-même laisse passer
                  l'appui vers le sélecteur de jour, mais les lignes qu'elle
                  porte restent pressables. */}
                    <View className="gap-0.5" style={{ pointerEvents: "box-none" }}>
                      {shown.map((entry) => (
                        <EntryLine
                          key={entry.key}
                          entry={entry}
                          onOpenEvent={onOpenEvent}
                          // Poser une liste sur une autre du même jour échange
                          // leurs heures ; d'un autre jour, le dépôt tombe sur la case.
                          dayKey={calendarDayOf(day)}
                          onSwap={onSwapLists}
                          {...(onOpenList ? { onOpenList } : {})}
                        />
                      ))}
                      {hidden > 0 ? (
                        <View style={{ pointerEvents: "none" }}>
                          <Text className="text-muted-foreground px-1 text-xs">
                            {hidden === 1 ? "1 autre" : `${hidden} autres`}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </DayCell>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
});

/** Une ligne de cellule : un rendez-vous ou une liste, mêlés dans l'ordre du jour. */
type CellEntry =
  | { kind: "event"; key: string; sortAt: string; event: CalendarEntry }
  | { kind: "list"; key: string; sortAt: string; list: TaskListWithTasks };

/**
 * Les rendez-vous et les listes d'un jour, dans l'ordre du temps : ce qui dure
 * toute la journée d'abord, puis par heure.
 */
function cellEntries(events: CalendarEntry[], lists: TaskListWithTasks[]): CellEntry[] {
  const all: CellEntry[] = [
    ...events.map((event): CellEntry => ({
      kind: "event",
      key: `event-${event.id}`,
      sortAt: event.allDay ? "" : event.startsAt,
      event,
    })),
    ...lists.map((list): CellEntry => ({
      kind: "list",
      key: `list-${list.id}-${list.dueAt ?? ""}`,
      sortAt: list.dueAllDay === false ? (list.dueAt ?? "") : "",
      list,
    })),
  ];
  return all.sort((a, b) => a.sortAt.localeCompare(b.sortAt));
}

/**
 * Ce qu'une cellule montre, et ce qu'elle en tait.
 *
 * Jusqu'à 4 éléments, tous sont visibles ; à partir de 5, on en montre 3 et une
 * ligne « N autres » prend la place des suivants (décision de Yann, 17 novembre).
 * Sur téléphone, la cellule est trop étroite pour plus d'un titre : on montre le
 * premier, puis « N autres » (décision de Yann, 12 novembre).
 */
function fitEntries(
  entries: CellEntry[],
  compact: boolean,
): { shown: CellEntry[]; hidden: number } {
  if (compact) {
    const shown = entries.length <= 1 ? entries : entries.slice(0, 1);
    return { shown, hidden: entries.length - shown.length };
  }
  const shown =
    entries.length <= MAX_LINES_PER_CELL ? entries : entries.slice(0, LINES_BEFORE_MORE);
  return { shown, hidden: entries.length - shown.length };
}

/** La ligne d'un rendez-vous ou d'une liste, même allure : un titre précédé de son heure. */
function EntryLine({
  entry,
  onOpenEvent,
  onOpenList,
  dayKey,
  onSwap,
}: {
  entry: CellEntry;
  onOpenEvent: (event: CalendarEntry) => void;
  onOpenList?: (list: TaskListWithTasks) => void;
  dayKey: string;
  onSwap: (draggedId: string, targetId: string, day: string) => void;
}) {
  const { palette } = useTheme();
  if (entry.kind === "event") {
    const { event } = entry;
    return (
      <Pressable
        onPress={() => onOpenEvent(event)}
        accessibilityRole="button"
        accessibilityLabel={eventLabel(event)}
        className={`${eventTone(event)} flex-row items-center gap-0.5 rounded px-1 py-0.5`}
        style={{ borderLeftWidth: MARKER_WIDTH, borderLeftColor: palette.accent }}
      >
        <EventMark event={event} />
        <Text numberOfLines={1} className="text-accent-soft-foreground flex-1 text-xs leading-4">
          {event.allDay ? event.title : `${formatTime(event.startsAt)} ${event.title}`}
        </Text>
      </Pressable>
    );
  }

  const { list } = entry;
  const { scheme } = useTheme();
  // Le liseré dit la couleur de la liste, ou la couleur d'assistant quand elle n'en a pas.
  const marker = { borderLeftWidth: MARKER_WIDTH, borderLeftColor: list.color ?? palette.accent };
  // Couleur choisie par l'utilisateur ; sans elle, la couleur d'assistant.
  const tint = listTint(list.color, scheme);
  const done = isListDone(list);
  const timed = list.dueAllDay === false && list.dueAt !== null;
  const content = (
    <>
      <Icon as={ListChecks} size={10} className="text-accent-soft-foreground" />
      <Text
        numberOfLines={1}
        className={`text-accent-soft-foreground flex-1 text-xs leading-4 ${
          done ? "line-through opacity-60" : ""
        }`}
      >
        {timed && list.dueAt ? `${formatTime(list.dueAt)} ${list.title}` : list.title}
      </Text>
    </>
  );

  // Cliquable seulement quand il y a un volet où montrer la liste.
  if (onOpenList) {
    return (
      <DraggableListLine
        list={list}
        onOpen={() => onOpenList(list)}
        dragKey={`${list.id}@${dayKey}`}
        // Seule une liste prise le même jour s'échange ; d'un autre jour, le
        // dépôt tombe sur la case.
        canSwapWith={(dragKey) => {
          const [draggedId = "", fromDay = ""] = dragKey.split("@");
          return draggedId !== list.id && fromDay === dayKey;
        }}
        onSwap={(dragKey) => onSwap(dragKey.split("@")[0] ?? "", list.id, dayKey)}
        tint={tint}
        marker={marker}
      >
        {content}
      </DraggableListLine>
    );
  }

  return (
    <View
      className={`${tint ? "" : "bg-accent-soft"} flex-row items-center gap-0.5 rounded px-1 py-0.5`}
      style={{ pointerEvents: "none", ...marker, ...(tint ? { backgroundColor: tint } : {}) }}
    >
      {content}
    </View>
  );
}

/**
 * Cellule d'un jour : cible de dépôt d'une liste (web, souris).
 *
 * Composant à part parce que la cible est un hook, qu'on ne peut pas appeler
 * dans la boucle des jours. Seule une liste entière s'y pose : une ligne de
 * tâche glissée depuis une carte n'a pas de sens ici.
 */
function DayCell({
  droppable,
  onDropList,
  className,
  children,
}: {
  droppable: boolean;
  onDropList: (listId: string) => void;
  className: string;
  children: ReactNode;
}) {
  const zoneRef = useRef<View | null>(null);
  usePointerDropTarget(zoneRef, droppable, () => true, onDropList);
  return (
    <View ref={zoneRef} className={className}>
      {children}
    </View>
  );
}

/** Ligne de liste que l'on saisit pour la déplacer (web) ; l'appui simple l'ouvre. */
function DraggableListLine({
  list,
  dragKey,
  onOpen,
  canSwapWith,
  onSwap,
  tint,
  marker,
  children,
}: {
  list: TaskListWithTasks;
  dragKey: string;
  onOpen: () => void;
  canSwapWith: (draggedId: string) => boolean;
  onSwap: (draggedId: string) => void;
  /** Aplat choisi par l'utilisateur ; sans lui, la couleur d'assistant. */
  tint: string | undefined;
  /** Liseré à gauche : la couleur de la liste. */
  marker: { borderLeftWidth: number; borderLeftColor: string };
  children: ReactNode;
}) {
  const { cardRef } = usePointerListDrag(dragKey, Platform.OS === "web");
  usePointerDropTarget(cardRef, Platform.OS === "web", canSwapWith, onSwap);
  return (
    <Pressable
      ref={cardRef}
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`Voir la liste ${list.title}`}
      className={`${tint ? "" : "bg-accent-soft"} flex-row items-center gap-0.5 rounded px-1 py-0.5`}
      style={{ ...marker, ...(tint ? { backgroundColor: tint } : {}) }}
    >
      {children}
    </Pressable>
  );
}

/** Fond d'un rendez-vous : l'accent, ou l'ambre d'un événement d'espace. */
export function eventTone(event: CalendarEntry): string {
  return event.space ? "bg-shared-soft" : "bg-accent-soft";
}

/**
 * Picto d'un rendez-vous : un calendrier ; deux silhouettes quand l'événement
 * est au calendrier de tous les membres d'une conversation, pas seulement au sien.
 */
export function EventMark({ event }: { event: CalendarEntry }) {
  return (
    <Icon
      as={event.space ? Users : CalendarDays}
      size={10}
      className="text-accent-soft-foreground"
    />
  );
}

/** Libellé lu par un lecteur d'écran : l'espace, quand l'événement est partagé. */
export function eventLabel(event: CalendarEntry): string {
  return event.space
    ? `Modifier ${event.title}, ${event.space.workspaceName} · ${event.space.groupTitle}`
    : `Modifier ${event.title}`;
}
