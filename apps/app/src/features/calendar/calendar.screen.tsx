import { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ListPlus, Plus } from "lucide-react-native";
import type { CalendarEntry, CalendarSearchResult, TaskList, TaskListWithTasks } from "@jc/domain";
import {
  busyIntervalsOfDay,
  calendarDayOf,
  datedLists,
  projectOccurrences,
  dueForMoment,
  dueForSlot,
  firstFreeSlot,
  momentOf,
  listsWithoutVisibleEvent,
} from "@jc/domain";
import { spacing } from "@jc/design";
import { useBreakpoint } from "@/shared/hooks/use-breakpoint";
import { useCalendarSettings } from "@/shared/lib/calendar-settings";
import { useCalendarDefaultView } from "@/shared/hooks/use-profile";
import { useDetailPane } from "@/shared/providers/detail-pane";
import { useTaskActions, useTaskLists } from "@/shared/hooks/use-task-lists";
import { Button } from "@/shared/ui/button";
import { GRID_MAX_WIDTH, ScreenShell, contentColumn } from "@/shared/ui/screen-shell";
import { Icon } from "@/shared/ui/icon";
import { Modal } from "@/shared/ui/modal";
import { Text } from "@/shared/ui/text";
import { CalendarToolbar, CalendarViewSwitch, type CalendarView } from "./CalendarToolbar";
import { publishHeaderSlot, useHeaderSlotHosted } from "@/shared/ui/header-slot";
import { EventDetailDialog } from "./EventDetailDialog";
import { recentPointer } from "@/shared/lib/last-pointer";
import { EventFormDialog, type EventDialogTarget } from "./EventFormDialog";
import { TodoView, type TodoViewHandle } from "./TodoView";
import { rangeOf } from "./lib/range";
import { TaskListDetailDialog } from "./TaskListDetailDialog";
import { TaskListDialog, type TaskListTarget } from "@/features/todo/TaskListDialog";
import { MonthGrid, type MonthGridHandle } from "./MonthGrid";
import { TimeGrid, type ListDropTarget } from "./TimeGrid";
import { YearGrid } from "./YearGrid";
import { CalendarSearchResults } from "./CalendarSearchResults";
import { useCalendarEvents, useListOccurrences } from "./hooks/use-calendar-events";
import { useCalendarSearch } from "./hooks/use-calendar-search";
import {
  addDays,
  addMonths,
  addYears,
  dayLabel,
  isSameDay,
  monthGrid,
  monthLabel,
  startOfDay,
  startOfWeek,
  weekDays,
  weeksBetweenMonths,
  yearBounds,
  yearLabel,
} from "@/shared/lib/dates";

/**
 * Fenêtre du Mois qui défile : des mois avant et après le mois affiché, allongée de
 * `MONTHS_PER_EXTENSION` quand on approche d'un bord.
 */
const MONTHS_BEFORE = 2;
const MONTHS_AFTER = 3;
const MONTHS_PER_EXTENSION = 3;

type MonthWindow = { from: Date; to: Date };

function windowAround(date: Date): MonthWindow {
  return { from: addMonths(date, -MONTHS_BEFORE), to: addMonths(date, MONTHS_AFTER) };
}

const monthIndex = (date: Date) => date.getFullYear() * 12 + date.getMonth();

/** Heure par défaut d'un événement créé sans viser de créneau. */
const DEFAULT_CREATE_MINUTE = 9 * 60;

/** Fenêtre à demander à l'API pour afficher `days`, bornes locales en UTC. */
/**
 * Ce que le volet ouvre pour une liste cliquée : la liste, et — quand elle se
 * répète — la date de la série sur laquelle on a cliqué, pour pouvoir agir sur
 * cette date seulement.
 */
function listPaneContent(list: TaskListWithTasks): {
  kind: "list";
  listId: string;
  occurrenceAt?: string;
  view?: "todo";
} {
  return {
    kind: "list",
    listId: list.id,
    ...(list.occurrenceAt ? { occurrenceAt: list.occurrenceAt } : {}),
    // Cliquée dans le calendrier, une liste datée s'ouvre dans « Calendrier – Todo »
    // (Yann, 26 novembre).
    ...(list.dueAt ? { view: "todo" as const } : {}),
  };
}

/**
 * Calendrier — vues jour, semaine, mois et année (§3, Phase B), plus Todo.
 *
 * Les quatre vues calendaires n'appellent pas quatre routes différentes :
 * elles demandent quatre fenêtres à la même. Changer de vue ou de période ne
 * fait donc que déplacer les bornes, et le mois déjà consulté revient du
 * cache. Todo s'y ajoute comme cinquième lecture, sans grille : les
 * todolistes du mois, et les rendez-vous rangés dans le moment de leur heure.
 *
 * Le bandeau de vue reste hors du défilement. Hors Todo, c'est l'intérieur de
 * la grille qui défile — les jours ou les heures — et non la page : le haut
 * du calendrier reste visible. Todo, lui, déroule ses listes dans la page.
 */
export function CalendarScreen() {
  const compact = useBreakpoint() === "compact";

  // `null` tant que l'utilisateur n'a pas touché au sélecteur : la vue suit
  // alors son réglage de compte, même si le profil arrive après le premier rendu.
  const defaultView = useCalendarDefaultView();
  const [chosenView, setView] = useState<CalendarView | null>(null);
  const view = chosenView ?? defaultView;
  const [anchor, setAnchor] = useState(() => new Date());
  const [{ weekStart }] = useCalendarSettings();
  const [monthWindow, setMonthWindow] = useState<MonthWindow>(() => windowAround(new Date()));
  const monthGrid = useRef<MonthGridHandle>(null);
  const [selectedDay, setSelectedDay] = useState(() => startOfDay(new Date()));
  // Le gris d'un jour n'apparaît qu'après un clic dessus : `selectedDay` existe
  // dès l'arrivée (il alimente l'agenda du jour), mais ce n'est pas un choix.
  const [pickedDay, setPickedDay] = useState<Date | null>(null);
  const [dialogTarget, setDialogTarget] = useState<EventDialogTarget | null>(null);
  const [listTarget, setListTarget] = useState<TaskListTarget | null>(null);
  /** Détail d'un événement au clic, avant tout formulaire de modification (§4.2). */
  const [eventDetail, setEventDetail] = useState<CalendarEntry | null>(null);
  /** Détail d'une todoliste échue, au clic depuis l'agenda du jour. */
  const [listDetail, setListDetail] = useState<TaskListWithTasks | null>(null);
  const pane = useDetailPane();
  // Le volet de droite quand il existe, la fenêtre de détail sinon (téléphone).
  const showList = (list: TaskListWithTasks) =>
    pane.available ? pane.open(listPaneContent(list)) : setListDetail(list);
  // Ce que le volet montre appartient au calendrier : il se ferme avec lui.
  const pickResult = (result: CalendarSearchResult) => {
    // Amener le calendrier sur la date trouvée, puis l'ouvrir : sans cela, le
    // résultat s'ouvrirait sur un écran qui montre tout autre chose.
    if (result.at) {
      const when = new Date(result.at);
      setAnchor(when);
      setSelectedDay(startOfDay(when));
      monthGrid.current?.scrollToDate(when, true);
    }
    setQuery("");
    if (result.kind === "list") {
      const list = storedLists?.find((candidate) => candidate.id === result.id);
      if (list) showList(list);
      return;
    }
    const entry = found.entryById.get(result.id);
    if (entry) openEvent(entry);
  };
  const closePane = pane.close;
  useEffect(() => closePane, [closePane]);
  const router = useRouter();
  const todoView = useRef<TodoViewHandle>(null);
  // Lien d'un rappel (« Voir le rendez-vous ») : le jour visé, puis le rendez-vous à ouvrir.
  const {
    day: dayParam,
    event: eventParam,
    view: viewParam,
  } = useLocalSearchParams<{
    day?: string;
    event?: string;
    view?: string;
  }>();

  const monthWeeks = useMemo(
    () => weeksBetweenMonths(monthWindow.from, monthWindow.to, weekStart),
    [monthWindow, weekStart],
  );
  // Le Mois lit toute sa fenêtre qui défile, quel que soit le mois du bandeau : changer de
  // mois en défilant ne relance donc aucune lecture.
  const days = useMemo(
    () => (view === "month" ? monthWeeks.flat() : visibleDays(view, anchor, weekStart)),
    [view, anchor, monthWeeks, weekStart],
  );
  const range = useMemo(() => rangeOf(days), [days]);
  // Quand la fenêtre s'allonge, les rendez-vous déjà lus restent à l'écran le temps de relire.
  const { data, isPending, isError } = useCalendarEvents(range, view === "month");
  const { data: storedLists } = useTaskLists();
  // Recherche du bandeau : rendez-vous et listes de toute la période, pas seulement
  // de celle qu'on voit (Yann, 3 décembre).
  const [query, setQuery] = useState("");
  const found = useCalendarSearch(query, storedLists);
  const { data: occurrences } = useListOccurrences(range, view === "month");
  // La grille horaire n'apparaît qu'une fois ses trois lectures arrivées pour la période
  // affichée (rendez-vous, listes, dates des séries). Avant, elle se dessinait vide puis se
  // décalait vers le bas à chaque lecture qui arrivait — le bandeau des listes sans heure se
  // posait au-dessus des heures — et l'utilisateur voyait « 9h » descendre doucement (Yann,
  // 30 novembre). Les périodes déjà vues reviennent du cache : la grille s'affiche aussitôt.
  const gridReady = data !== undefined && storedLists !== undefined && occurrences !== undefined;
  // Une liste qui se répète se lit à chacune de ses dates : tout ce qui suit lit
  // ces copies, pas la liste de base (fusion rendez-vous / todo, étape 5).
  const allLists = useMemo(
    () => (storedLists ? projectOccurrences(storedLists, occurrences) : storedLists),
    [storedLists, occurrences],
  );
  const { updateList, updateTask, setOccurrence } = useTaskActions();
  const [moveFailure, setMoveFailure] = useState<string | null>(null);
  // Une date d'une série lâchée sur un autre jour : on demande si elle seule bouge ou
  // toute la série (décision de Yann, 12 novembre).
  const [seriesMove, setSeriesMove] = useState<{
    listId: string;
    title: string;
    occurrenceAt: string;
    patch: { dueAt: string; dueAllDay: boolean };
  } | null>(null);
  // Rendus tels que le serveur les donne : le créneau d'une todoliste y est
  // désormais la projection de celle-ci (`slotForList`), et n'a plus à être
  // recomposé à l'affichage à partir de la liste qu'il représente.
  // Un rendez-vous converti en liste ne s'affiche qu'une fois : par sa liste. Tant
  // qu'il reste en base (la suppression est l'étape 6), l'original est masqué ici,
  // ce qui évite les doublons quel que soit l'ordre entre la conversion et le
  // déploiement.
  const events = useMemo(() => {
    const converted = new Set(
      (storedLists ?? []).flatMap((list) => (list.sourceEventId ? [list.sourceEventId] : [])),
    );
    return (data ?? []).filter((event) => !converted.has(event.id));
  }, [data, storedLists]);

  // Les todolistes échues se lisent dans le calendrier au même titre que les
  // rendez-vous : une journée chargée de todos est une journée chargée, et
  // devoir ouvrir un autre onglet pour s'en apercevoir ferait planifier à
  // l'aveugle.
  // Vues Jour/Semaine/Mois : une liste dont le rendez-vous est déjà dans la
  // fenêtre n'est pas redessinée (A.3). Si le lien existe mais que
  // l'événement n'est pas chargé, la liste reste visible — sinon elle
  // disparaissait des deux lectures.
  const dueLists = useMemo(
    () => listsWithoutVisibleEvent(allLists ?? [], new Set(events.map((event) => event.id))),
    [allLists, events],
  );
  // Vue Todo : les listes datées, toutes — une liste dont le créneau a été
  // posé n'est pas écartée ici, contrairement aux autres vues — plus les
  // rendez-vous qui ne sont pas ceux d'une liste.
  const allDatedLists = useMemo(() => datedLists(allLists ?? []), [allLists]);

  // La sélection suit la période affichée : sans cela, la liste du jour
  // resterait sur septembre alors que la grille montre octobre — le contresens
  // est immédiat sur téléphone, où c'est elle qui porte le détail.
  const shift = (direction: 1 | -1) => {
    const next = shiftAnchor(view, anchor, direction);
    setAnchor(next);
    if (view === "todo") todoView.current?.goTo(next);
    if (view === "month") monthGrid.current?.scrollToDate(next, true);
    setPickedDay(null);
    if (view === "week") setSelectedDay(startOfWeek(next, weekStart));
    else if (view !== "year") setSelectedDay(startOfDay(next));
  };

  const goToToday = () => {
    const today = new Date();
    setAnchor(today);
    if (view === "todo") todoView.current?.goTo(today);
    // Hors de la fenêtre, la grille retient la date et s'y rend dès que la fenêtre est refaite.
    if (view === "month") monthGrid.current?.scrollToDate(today, true);
    setSelectedDay(startOfDay(today));
    setPickedDay(null);
  };

  // Un mois lu en défilant devient le mois du bandeau, sans toucher à la fenêtre.
  const onVisibleMonthChange = (month: Date) => {
    setAnchor((current) => (monthIndex(current) === monthIndex(month) ? current : month));
    setSelectedDay(startOfDay(month));
    setPickedDay(null);
  };

  // Le mois visé sort de la fenêtre (« Aujourd'hui » de loin, un résultat de recherche) :
  // elle est refaite autour de lui, et la grille s'y rend.
  useEffect(() => {
    if (view !== "month") return;
    const index = monthIndex(anchor);
    if (index < monthIndex(monthWindow.from) || index > monthIndex(monthWindow.to)) {
      setMonthWindow(windowAround(anchor));
    }
  }, [view, anchor, monthWindow]);

  // Entrer dans la vue Todo repart du mois affiché : la vue se monte sur `anchor`.
  // Entrer dans le Mois refait la fenêtre autour de ce même mois.
  const changeView = (next: CalendarView) => {
    if (next === "month") setMonthWindow(windowAround(anchor));
    setView(next);
    // L'adresse suit la vue : la bande de gauche (« Calendrier » / « Todo ») sait laquelle est ouverte.
    router.setParams({ view: next });
  };

  // Jour, Semaine, Mois, Année, Todo montent dans le bandeau de tête (Yann, 28 décembre) ; la barre
  // du calendrier garde la navigation et la période.
  const switchInHeader = useHeaderSlotHosted();
  useEffect(() => {
    publishHeaderSlot(<CalendarViewSwitch view={view} onViewChange={changeView} />);
  });
  // Retiré une seule fois, au départ : un retrait à chaque rendu ferait clignoter le bandeau.
  useEffect(() => () => publishHeaderSlot(null), []);

  // Minuit, et non l'heure courante : une liste datée sur un jour n'a pas
  // d'horaire tant que l'utilisateur n'en pose pas un (§13.4.1).
  const dueDay = () => startOfDay(selectedDay).toISOString();

  // Le clic ouvre d'abord un détail, à la façon de Google Calendar (§4.2) — pas
  // directement le formulaire de modification. `editEvent` est le pas de plus,
  // déclenché depuis ce détail.
  //
  // Une todoliste datée avec horaire porte un événement (`list.eventId`) : la
  // grille l'affiche comme n'importe quel rendez-vous, mais le clic doit rouvrir
  // le détail de la liste — cochable — et non un détail de rendez-vous générique
  // qui ne montrerait rien de ce qu'il y a à faire.
  const openEvent = (event: CalendarEntry) => {
    const linkedList = allLists?.find((list) => list.eventId === event.id);
    if (linkedList) {
      showList(linkedList);
      return;
    }
    setEventDetail(event);
  };

  // La vue demandée par l'adresse (« ouvre le calendrier » depuis une conversation, bandeau du
  // volet) : elle l'emporte sur la vue d'ouverture du compte, et se rejoue si l'adresse change.
  useEffect(() => {
    const requested = asCalendarView(viewParam);
    if (requested) setView(requested);
  }, [viewParam]);

  // Lien d'un rappel : on se rend sur le jour, puis on ouvre le rendez-vous une fois lu.
  useEffect(() => {
    const match = dayParam ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayParam) : null;
    if (!match) return;
    const when = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (Number.isNaN(when.getTime())) return;
    setAnchor(when);
    setSelectedDay(startOfDay(when));
    setPickedDay(null);
    monthGrid.current?.scrollToDate(when, false);
    // Le rappel d'une liste arrive en vue Todo : la vue se monte sur le jour qu'on vient de poser.
    if (viewParam === "todo") setView("todo");
    // Le lien se rejoue : les paramètres sont lus une fois, pas à chaque changement de vue.
  }, [dayParam]);

  useEffect(() => {
    if (!eventParam || !dayParam) return;
    // Une série porte l'identifiant du premier rendez-vous : on cherche la date du jour visé.
    const entry = events.find(
      (candidate) =>
        candidate.id === eventParam && calendarDayOf(new Date(candidate.startsAt)) === dayParam,
    );
    if (!entry) return;
    openEvent(entry);
    // Les paramètres sont retirés : le même lien, recliqué plus tard, doit rouvrir le rendez-vous.
    router.setParams({ event: undefined, day: undefined });
    // `openEvent` est recréée à chaque rendu : seule l'arrivée des données ou du lien compte ici.
  }, [eventParam, dayParam, events]);
  const editEvent = (event: CalendarEntry) => {
    setEventDetail(null);
    setDialogTarget({ mode: "edit", event });
  };
  // Depuis une case de la grille, la fenêtre s'ouvre à côté du clic et ne le
  // recouvre pas ; le bouton « Événement » de la barre n'a pas de case à éviter.
  // Sans heure choisie (bouton, clic sur un jour), le premier créneau d'une
  // heure libre du jour — après ce qui est déjà en place (demande de Yann,
  // 23 novembre). Aujourd'hui, jamais une heure déjà écoulée.
  const freeMinuteOn = (day: Date) => {
    const now = new Date();
    return firstFreeSlot(
      busyIntervalsOfDay(day, allDatedLists, events),
      Math.max(DEFAULT_CREATE_MINUTE, isSameDay(day, now) ? (now.getHours() + 1) * 60 : 0),
    );
  };
  const createAt = (day: Date, minute = freeMinuteOn(day)) => {
    const anchor = recentPointer();
    setDialogTarget({ mode: "create", day, minute, ...(anchor ? { anchor } : {}) });
  };
  // Un jour cliqué en vue mois propose directement d'y poser un événement : la
  // sélection continue par ailleurs d'alimenter l'agenda du jour, en dessous.
  const selectDay = (day: Date) => {
    setSelectedDay(day);
    setPickedDay(day);
    createAt(day);
  };
  // Liste déposée sur un jour de la grille horaire : à l'heure lâchée, ou sans
  // heure depuis le bandeau. Un dépôt qui ne change rien n'appelle pas le serveur.
  // `dragKey` : « identifiant@jour d'origine », comme dans la vue Mois.
  const moveList = (dragKey: string, day: Date, target: ListDropTarget) => {
    const [listId = "", fromDay = ""] = dragKey.split("@");
    const saved = allLists?.find((candidate) => candidate.id === listId);
    if (!saved) return;
    const patch =
      target.kind === "slot" ? dueForSlot(day, target.minute) : dueForMoment(day, "anytime", saved);
    if (patch.dueAt === saved.dueAt && patch.dueAllDay === saved.dueAllDay) return;

    // Une date d'une série qu'on déplace : on demande « cette date seulement » ou « toute la
    // série », comme dans le Mois (Yann, 9 décembre) ; sans question, toute la série partait.
    if (saved.rrule !== null && fromDay) {
      const taken = allLists?.find(
        (candidate) =>
          candidate.id === listId && candidate.occurrenceAt && hasOwnDay(candidate, fromDay),
      );
      if (taken?.occurrenceAt) {
        setSeriesMove({ listId, title: saved.title, occurrenceAt: taken.occurrenceAt, patch });
        return;
      }
    }

    setMoveFailure(null);
    updateList.mutate(
      { id: listId, patch },
      { onError: () => setMoveFailure("Le déplacement a échoué. Réessayez dans un instant.") },
    );
  };

  const MOVE_FAILED = "Le déplacement a échoué. Réessayez dans un instant.";

  // Une liste figure à un jour par sa propre échéance, ou — sans elle — par
  // les tâches qu'on y a datées (`datedLists`). Dans le second cas, ce n'est
  // pas l'échéance de la liste qu'on déplace mais la date de ces tâches : sans
  // quoi la liste revenait à sa place, la projection restant sur l'ancien jour.
  const hasOwnDay = (list: TaskListWithTasks, day: string) =>
    list.dueAt !== null && calendarDayOf(new Date(list.dueAt)) === day;

  // Liste lâchée sur un jour de la vue mois : elle garde son heure (ou son
  // absence d'heure), seul le jour change, comme dans un agenda.
  const moveListToDay = (listId: string, day: Date, fromDay: string) => {
    const saved = allLists?.find((candidate) => candidate.id === listId);
    if (!saved) return;
    setMoveFailure(null);

    // La date prise, parmi les copies d'une série : c'est elle qui garde son heure, et
    // non la première date de la série, que `saved` désigne.
    const taken =
      saved.rrule !== null
        ? allLists?.find(
            (candidate) =>
              candidate.id === listId && candidate.occurrenceAt && hasOwnDay(candidate, fromDay),
          )
        : undefined;
    const from = taken ?? saved;

    if (!hasOwnDay(from, fromDay)) {
      const toDay = calendarDayOf(day);
      if (toDay === fromDay) return;
      for (const task of saved.tasks.filter((candidate) => candidate.dueOn === fromDay)) {
        updateTask.mutate(
          { listId, taskId: task.id, patch: { dueOn: toDay } },
          { onError: () => setMoveFailure(MOVE_FAILED) },
        );
      }
      return;
    }

    const patch = dueForMoment(day, momentOf(from), from);
    if (patch.dueAt === from.dueAt && patch.dueAllDay === from.dueAllDay) return;

    if (taken?.occurrenceAt) {
      setSeriesMove({ listId, title: saved.title, occurrenceAt: taken.occurrenceAt, patch });
      return;
    }
    updateList.mutate({ id: listId, patch }, { onError: () => setMoveFailure(MOVE_FAILED) });
  };

  // Même règle que dans le volet : échanger les heures plutôt que deviner un rang.
  const swapListHours = (draggedId: string, targetId: string, day: string) => {
    const dragged = allLists?.find((candidate) => candidate.id === draggedId);
    const target = allLists?.find((candidate) => candidate.id === targetId);
    if (!dragged || !target) return;
    setMoveFailure(null);

    // Une liste présente par ses tâches seules n'a pas d'heure à échanger.
    const draggedDue = dragged.dueAt;
    const targetDue = target.dueAt;
    if (!draggedDue || !targetDue || !hasOwnDay(dragged, day) || !hasOwnDay(target, day)) {
      setMoveFailure(
        "Cette liste n'a pas d'heure à elle ce jour-là. Ouvrez-la pour lui en donner une.",
      );
      return;
    }
    if (draggedDue === targetDue && dragged.dueAllDay === target.dueAllDay) return;

    const onError = () => setMoveFailure(MOVE_FAILED);
    updateList.mutate(
      { id: dragged.id, patch: { dueAt: targetDue, dueAllDay: target.dueAllDay ?? true } },
      { onError },
    );
    updateList.mutate(
      { id: target.id, patch: { dueAt: draggedDue, dueAllDay: dragged.dueAllDay ?? true } },
      { onError },
    );
  };

  // Une entrée du calendrier peut n'être que la projection des tâches d'un
  // jour (`datedLists`) : c'est la vraie liste qu'on modifie, sans quoi le
  // formulaire lui prêterait pour échéance le jour de ces tâches.
  const editList = (list: TaskList) => {
    setListDetail(null);
    setListTarget({
      mode: "edit",
      list: allLists?.find((candidate) => candidate.id === list.id) ?? list,
    });
  };

  return (
    <ScreenShell
      title="Calendrier"
      search={{
        value: query,
        onChange: setQuery,
        placeholder: "Chercher un rendez-vous ou une liste",
        accessibilityLabel: "Chercher un rendez-vous ou une liste",
        ...(found.active
          ? {
              results: (
                <CalendarSearchResults
                  results={found.results}
                  loading={found.loading}
                  onPick={pickResult}
                />
              ),
            }
          : {}),
      }}
      action={
        // Deux créations et non une : ce qu'on pose sur une journée est soit un
        // rendez-vous, soit ce qu'on doit y boucler. Le second bouton évite le
        // détour par l'onglet Mes listes pour dater une liste sur le jour qu'on
        // a justement sous les yeux.
        <View className="flex-row items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onPress={() =>
              setListTarget({ mode: "create", folderId: null, dueAt: dueDay(), dueAllDay: true })
            }
            accessibilityRole="button"
            accessibilityLabel="Nouvelle liste de tâches"
          >
            <Icon as={ListPlus} className="size-4" />
            {/* Sur téléphone, l'icône seule : avec son libellé, le bouton
                réduisait le titre de l'écran à « C… » (audit du 2 décembre).
                Le nom reste dit au lecteur d'écran. */}
            {compact ? null : <Text>Tâches</Text>}
          </Button>
          <Button
            size="sm"
            onPress={() =>
              setDialogTarget({
                mode: "create",
                day: selectedDay,
                minute: freeMinuteOn(selectedDay),
              })
            }
            accessibilityRole="button"
            accessibilityLabel="Nouvel événement"
          >
            <Icon as={Plus} className="size-4" />
            {compact ? null : <Text>Événement</Text>}
          </Button>
        </View>
      }
      maxWidth={GRID_MAX_WIDTH}
      scrolls={false}
    >
      <View className="min-h-0 flex-1">
        <View className="bg-background">
          <View style={[contentColumn(compact, GRID_MAX_WIDTH), { paddingVertical: spacing.md }]}>
            <CalendarToolbar
              label={periodLabel(view, anchor)}
              view={view}
              onViewChange={changeView}
              onPrevious={() => shift(-1)}
              onNext={() => shift(1)}
              onToday={goToToday}
              hideSwitcher={switchInHeader}
            />
          </View>
        </View>

        {view === "todo" ? (
          // La même vue que dans le volet de droite : un seul composant (Yann, 30 novembre).
          <TodoView
            ref={todoView}
            initialMonth={anchor}
            anchor={anchor}
            onMonthChange={setAnchor}
            onOpenEvent={openEvent}
            columnStyle={contentColumn(compact, GRID_MAX_WIDTH)}
          />
        ) : (
          <View
            className="min-h-0 flex-1 gap-3"
            style={[contentColumn(compact, GRID_MAX_WIDTH), { paddingVertical: spacing.md }]}
          >
            {isError ? (
              <Text className="text-destructive text-sm">
                Le calendrier n'a pas pu être chargé. Réessayez dans un instant.
              </Text>
            ) : null}

            {view === "month" ? (
              <MonthGrid
                ref={monthGrid}
                weeks={monthWeeks}
                anchor={anchor}
                firstDay={weekStart}
                onVisibleMonthChange={onVisibleMonthChange}
                onNearStart={() =>
                  setMonthWindow((window) => ({
                    ...window,
                    from: addMonths(window.from, -MONTHS_PER_EXTENSION),
                  }))
                }
                onNearEnd={() =>
                  setMonthWindow((window) => ({
                    ...window,
                    to: addMonths(window.to, MONTHS_PER_EXTENSION),
                  }))
                }
                events={events}
                lists={dueLists}
                selectedDay={pickedDay}
                onSelectDay={selectDay}
                onOpenEvent={openEvent}
                {...(pane.available
                  ? { onOpenList: (list) => pane.open(listPaneContent(list)) }
                  : {})}
                onMoveList={moveListToDay}
                onSwapLists={swapListHours}
                compact={compact}
              />
            ) : null}

            {view === "year" ? (
              <ScrollView style={{ flex: 1 }}>
                <YearGrid
                  anchor={anchor}
                  events={events}
                  onSelectMonth={(month) => {
                    setAnchor(month);
                    setSelectedDay(startOfDay(month));
                    setPickedDay(null);
                    setMonthWindow(windowAround(month));
                    setView("month");
                  }}
                />
              </ScrollView>
            ) : null}

            {(view === "day" || view === "week") && gridReady ? (
              <TimeGrid
                days={days}
                events={events}
                lists={dueLists}
                onOpenEvent={openEvent}
                onOpenList={showList}
                onCreateAt={createAt}
                onMoveList={moveList}
                onPrevious={() => shift(-1)}
                onNext={() => shift(1)}
              />
            ) : null}

            {moveFailure ? <Text className="text-destructive text-xs">{moveFailure}</Text> : null}
            {isPending ? <Text className="text-muted-foreground text-xs">Chargement…</Text> : null}
          </View>
        )}
      </View>

      <EventFormDialog target={dialogTarget} onClose={() => setDialogTarget(null)} />
      <EventDetailDialog
        event={eventDetail}
        onClose={() => setEventDetail(null)}
        onEdit={editEvent}
      />

      {/* La liste créée s'ouvre dans son onglet : c'est là qu'on la remplit,
          ligne par ligne, plutôt que dans une seconde saisie qui aurait à
          reproduire le même éditeur. */}
      <TaskListDialog
        target={listTarget}
        onClose={() => setListTarget(null)}
        onCreated={(created) => router.push(`/todo?list=${created.id}` as never)}
      />
      <TaskListDetailDialog
        list={listDetail}
        onClose={() => setListDetail(null)}
        onEdit={editList}
      />
      {seriesMove ? (
        <Modal
          open
          onClose={() => setSeriesMove(null)}
          variant="confirm"
          title={`Déplacer « ${seriesMove.title} » ?`}
          description="Ce rendez-vous se répète. Déplacer seulement cette date, ou toute la série ?"
          actions={[
            { label: "Annuler", onPress: () => setSeriesMove(null) },
            {
              label: "Cette date seulement",
              onPress: () => {
                const move = seriesMove;
                setSeriesMove(null);
                setMoveFailure(null);
                setOccurrence.mutate(
                  {
                    id: move.listId,
                    input: { occurrenceAt: move.occurrenceAt, movedTo: move.patch.dueAt },
                  },
                  { onError: () => setMoveFailure(MOVE_FAILED) },
                );
              },
            },
            {
              label: "Toute la série",
              variant: "default",
              onPress: () => {
                const move = seriesMove;
                setSeriesMove(null);
                setMoveFailure(null);
                updateList.mutate(
                  { id: move.listId, patch: move.patch },
                  { onError: () => setMoveFailure(MOVE_FAILED) },
                );
              },
            },
          ]}
        />
      ) : null}
    </ScreenShell>
  );
}

/** Jours couverts par la vue — la vue année n'en rend que ses deux bornes. */
function visibleDays(view: CalendarView, anchor: Date, weekStart: 0 | 1): Date[] {
  if (view === "day") return [startOfDay(anchor)];
  if (view === "week") return weekDays(anchor, weekStart);
  if (view === "month" || view === "todo") return monthGrid(anchor, weekStart);
  return yearBounds(anchor);
}

function shiftAnchor(view: CalendarView, anchor: Date, direction: 1 | -1): Date {
  if (view === "day") return addDays(anchor, direction);
  if (view === "week") return addDays(anchor, 7 * direction);
  if (view === "month" || view === "todo") return addMonths(anchor, direction);
  return addYears(anchor, direction);
}

/**
 * Période affichée dans le bandeau — seul texte de date, depuis la fusion
 * avec l'ancien texte de navigation (§4.2, disposition Google Agenda).
 *
 * En vue Semaine, le mois seul : une plage complète (« Semaine du 7 au 13
 * septembre ») ne tient pas à côté des autres commandes du bandeau, et le
 * mois suffit à la situer.
 */
function asCalendarView(value: string | undefined): CalendarView | null {
  switch (value) {
    case "day":
    case "week":
    case "month":
    case "year":
    case "todo":
      return value;
    default:
      return null;
  }
}

function periodLabel(view: CalendarView, anchor: Date): string {
  if (view === "day") return dayLabel(anchor);
  if (view === "week" || view === "month" || view === "todo") return monthLabel(anchor);
  return yearLabel(anchor);
}
