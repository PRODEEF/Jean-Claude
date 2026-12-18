import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ScrollView,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { ChevronRight } from "lucide-react-native";
import type { CalendarEntry } from "@jc/domain";
import {
  datedLists,
  earlierTodoStart,
  listsOfDay,
  projectOccurrences,
  todoChunks,
  todoSpanDays,
  todoSpanFor,
  type TodoSpan,
} from "@jc/domain";
import { spacing } from "@jc/design";
import { useTaskLists } from "@/shared/hooks/use-task-lists";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon";
import { Switch } from "@/shared/ui/switch";
import { Text } from "@/shared/ui/text";
import { addMonths, isSameDay, monthLabel, startOfDay } from "@/shared/lib/dates";
import { useBreakpoint } from "@/shared/hooks/use-breakpoint";
import { useSpacingFactor } from "@/shared/hooks/use-spacing";
import { TaskRowHeightProvider } from "@/shared/ui/task-list-card";
import { TASK_ROW_HEIGHT } from "@/shared/lib/tasks";
import { DueListsBoard, dayGap } from "./DueListsBoard";
import type { TodoProposal } from "./ProposedLists";
import { useCalendarEvents, useListOccurrences } from "./hooks/use-calendar-events";
import { rangeOf } from "./lib/range";

/** Délai avant de défiler jusqu'à la proposition : ses lignes s'écrivent une à une, la vue mesure. */
const PROPOSAL_SCROLL_DELAY_MS = 400;
/** Ce qu'on garde au-dessus de la proposition en défilant jusqu'à elle : le jour reste lisible. */
const PROPOSAL_MARGIN = 120;

export type TodoViewHandle = {
  /** Repart du mois donné : son premier jour (ou aujourd'hui) est posé en haut. */
  goTo: (month: Date) => void;
};

/**
 * La vue Todo du calendrier : les jours avec leurs moments (matin, après-midi, soir) et
 * leurs listes, qu'on remonte dans le temps en défilant.
 *
 * Une seule définition, deux endroits : l'onglet « Todo » du calendrier et le volet de
 * droite « Calendrier – Todo » ouvert depuis un clic. Yann (30 novembre) : les deux vues
 * doivent être exactement les mêmes, même défilement vers le passé, même mise en page.
 *
 * `initialMonth` : le mois, ou le jour, sur lequel la vue s'ouvre. `anchor` et
 * `onMonthChange` : quand le mois du bandeau doit suivre ce qui est en haut de l'écran
 * (le calendrier) ; absents, la vue ne tient pas de bandeau (le volet).
 */
export const TodoView = forwardRef<
  TodoViewHandle,
  {
    initialMonth: Date;
    anchor?: Date;
    onMonthChange?: (month: Date) => void;
    onOpenEvent: (event: CalendarEntry) => void;
    /** Jour posé en haut à l'ouverture, quand ce n'est ni aujourd'hui ni le 1er du mois. */
    focusDay?: Date;
    /** Posé au-dessus des jours : la carte d'une proposition à valider. */
    above?: ReactNode;
    /** Une todoliste proposée, écrite à sa place dans le jour (la carte la suit). */
    proposal?: TodoProposal;
    /** Colonne de contenu : le calendrier borne la largeur, le volet remplit la sienne. */
    columnStyle?: StyleProp<ViewStyle>;
  }
>(function TodoView(
  { initialMonth, anchor, onMonthChange, onOpenEvent, focusDay, above, proposal, columnStyle },
  ref,
) {
  const scroll = useRef<ScrollView>(null);
  // La proposition de Jean-Claude : la vue défile jusqu'à elle, sans qu'on ait à la chercher
  // dans la journée (Yann, 17 décembre : « obligé de scroller pour la voir »).
  const proposalNode = useRef<View>(null);
  const betweenDays = dayGap(useBreakpoint() === "expanded");
  // Espacement des lignes (Réglages › Apparence) : la hauteur d'une ligne de tâche.
  const rowHeight = TASK_ROW_HEIGHT * useSpacingFactor("todo");
  const [todoSpan, setTodoSpan] = useState<TodoSpan>(() => {
    const opening = todoSpanFor(initialMonth, new Date());
    return focusDay ? { ...opening, focus: startOfDay(focusDay) } : opening;
  });
  const todoDaysList = useMemo(() => todoSpanDays(todoSpan), [todoSpan]);
  // Un mois de plus que l'affiché : le mois qui apparaîtra en remontant est alors déjà
  // chargé, sans saut de page à son arrivée.
  const range = useMemo(
    () => rangeOf(todoSpanDays({ ...todoSpan, from: earlierTodoStart(todoSpan.from) })),
    [todoSpan],
  );
  const { data } = useCalendarEvents(range, true);
  const { data: storedLists } = useTaskLists();
  const { data: occurrences } = useListOccurrences(range, true);
  // Une liste qui se répète se lit à chacune de ses dates (fusion rendez-vous / todo).
  const allLists = useMemo(
    () => (storedLists ? projectOccurrences(storedLists, occurrences) : storedLists),
    [storedLists, occurrences],
  );
  // Un rendez-vous converti en liste ne s'affiche qu'une fois : par sa liste.
  const events = useMemo(() => {
    const converted = new Set(
      (storedLists ?? []).flatMap((list) => (list.sourceEventId ? [list.sourceEventId] : [])),
    );
    return (data ?? []).filter((event) => !converted.has(event.id));
  }, [data, storedLists]);

  // Vue Todo : les listes datées, toutes — une liste dont le créneau a été
  // posé n'est pas écartée ici, contrairement aux autres vues — plus les
  // rendez-vous qui ne sont pas ceux d'une liste.
  const allDatedLists = useMemo(() => datedLists(allLists ?? []), [allLists]);
  // Les rendez-vous que porte une todoliste s'affichent déjà avec elle.
  const standaloneEvents = useMemo(() => {
    const linked = new Set((allLists ?? []).map((list) => list.eventId));
    return events.filter((event) => !linked.has(event.id));
  }, [allLists, events]);

  /**
   * Affichés par défaut (demande de Yann) : chaque jour porte la trame
   * matin / après-midi / soir, et les journées vides aujourd'hui se rempliront
   * à l'usage — les masquer ferait d'un agenda un simple relevé.
   */
  const [hideEmptyDays, setHideEmptyDays] = useState(false);

  // Les jours de la vue Todo qui portent quelque chose, pour le masquage des
  // jours vides.
  const todoListDays = useMemo(
    () =>
      todoDaysList.filter(
        (day) =>
          listsOfDay(allDatedLists, day).length > 0 ||
          standaloneEvents.some((event) => isSameDay(new Date(event.startsAt), day)),
      ),
    [todoDaysList, allDatedLists, standaloneEvents],
  );
  const todoShownDays = hideEmptyDays ? todoListDays : todoDaysList;
  const todoChunkList = useMemo(
    () => todoChunks(todoShownDays, todoSpan.focus),
    [todoShownDays, todoSpan.focus],
  );

  // ── Défilement de la vue Todo ──
  // `pendingFocus` : le bloc de départ n'est pas encore posé en haut ; dès qu'il
  // est mesuré, on y défile. `chunkNodes` : les blocs affichés, mesurés à la
  // demande pour savoir quel mois on survole (leur position change à chaque mois
  // ajouté au-dessus, aucune valeur retenue ne resterait juste). `prependFrom` :
  // hauteur avant l'ajout d'un mois au-dessus, pour que la page ne saute pas.
  // Posé dès l'arrivée : quand Todo est la vue d'ouverture, personne n'appelle
  // `resetTodo` — la page restait sur le haut du mois précédent, « octobre »
  // un 23 novembre (retour de Yann, V0.00.92).
  const pendingFocus = useRef<number | null>(todoSpan.focus.getTime());
  const chunkNodes = useRef(new Map<number, { node: View; first: Date }>());
  const measuring = useRef(false);
  const scrollY = useRef(0);
  const contentHeight = useRef(0);
  const prependFrom = useRef<number | null>(null);

  const resetTodo = (month: Date) => {
    const next = todoSpanFor(month, new Date());
    // Même début et même jour de départ qu'affichés : le bloc de départ ne
    // change pas de place, donc aucune mesure ne viendra — « Aujourd'hui »
    // restait sans effet depuis la page d'ouverture. On défile alors
    // directement dessus (un mois ajouté plus bas ne le déplace pas).
    const samePlace =
      next.from.getTime() === todoSpan.from.getTime() &&
      next.focus.getTime() === todoSpan.focus.getTime();
    const inner = scroll.current?.getInnerViewNode();
    const target = chunkNodes.current.get(next.focus.getTime());
    if (samePlace && inner && target) {
      setTodoSpan(next);
      target.node.measureLayout(inner, (_left, top) =>
        scroll.current?.scrollTo({ y: top, animated: false }),
      );
      return;
    }
    pendingFocus.current = next.focus.getTime();
    setTodoSpan(next);
  };

  // Défile jusqu'à la proposition une seule fois par proposition : le temps que ses lignes
  // s'écrivent et que la vue ait pris ses mesures, puis on la laisse à l'utilisateur.
  const proposalKey = proposal ? JSON.stringify(proposal.lists) : null;
  useEffect(() => {
    if (proposalKey === null) return;
    const timer = setTimeout(() => {
      const inner = scroll.current?.getInnerViewNode();
      const node = proposalNode.current;
      if (!inner || !node) return;
      node.measureLayout(
        inner,
        (_left, top) =>
          // Sans glissement : une seule pose, sans mouvement de plus (Yann, 17 décembre).
          scroll.current?.scrollTo({ y: Math.max(0, top - PROPOSAL_MARGIN), animated: false }),
        () => undefined,
      );
    }, PROPOSAL_SCROLL_DELAY_MS);
    return () => clearTimeout(timer);
  }, [proposalKey]);

  const onChunkLayout = (first: Date, event: LayoutChangeEvent) => {
    if (pendingFocus.current === first.getTime()) {
      pendingFocus.current = null;
      scroll.current?.scrollTo({ y: event.nativeEvent.layout.y, animated: false });
    }
  };

  // Le mois du bandeau suit ce qui est en haut de l'écran.
  const syncMonthWithScroll = (y: number) => {
    const inner = scroll.current?.getInnerViewNode();
    if (!inner || measuring.current) return;
    const entries = [...chunkNodes.current.values()];
    let pending = entries.length;
    if (pending === 0) return;
    measuring.current = true;
    let current: Date | null = null;
    let currentTop = -Infinity;
    const done = () => {
      pending -= 1;
      if (pending > 0) return;
      measuring.current = false;
      if (
        current &&
        anchor &&
        onMonthChange &&
        (current.getMonth() !== anchor.getMonth() || current.getFullYear() !== anchor.getFullYear())
      ) {
        onMonthChange(new Date(current.getFullYear(), current.getMonth(), 1));
      }
    };
    for (const { node, first } of entries) {
      node.measureLayout(
        inner,
        (_left, top) => {
          if (top <= y + 80 && top > currentTop) {
            current = first;
            currentTop = top;
          }
          done();
        },
        done,
      );
    }
  };

  const onTodoScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = event.nativeEvent.contentOffset.y;
    const goingUp = y < scrollY.current;
    scrollY.current = y;
    syncMonthWithScroll(y);

    // Près du haut, en remontant : un mois de plus vers le passé. Seulement quand on remonte —
    // à l'ouverture du volet la vue se pose sur son jour, près du haut, et chargeait des mois
    // au-dessus sans que personne n'ait rien demandé : c'était le « mouvement » inutile
    // (Yann, 17 décembre).
    if (goingUp && y < 600 && prependFrom.current === null && pendingFocus.current === null) {
      prependFrom.current = contentHeight.current;
      // Sans rien d'ajouté (jours vides masqués), la hauteur ne bouge pas : on
      // libère le verrou quand même, pour que le mois suivant puisse venir.
      setTimeout(() => {
        prependFrom.current = null;
      }, 800);
      setTodoSpan((span) => ({ ...span, from: earlierTodoStart(span.from) }));
    }
  };

  const onTodoContentSize = (_width: number, height: number) => {
    // Le mois ajouté au-dessus pousse tout vers le bas : on rattrape de la
    // même hauteur pour que ce qu'on lisait reste sous les yeux.
    if (prependFrom.current !== null) {
      const added = height - prependFrom.current;
      prependFrom.current = null;
      if (added > 0) scroll.current?.scrollTo({ y: scrollY.current + added, animated: false });
    }
    contentHeight.current = height;
  };

  useImperativeHandle(ref, () => ({ goTo: resetTodo }));

  return (
    <TaskRowHeightProvider value={rowHeight}>
      {/* La carte à valider reste hors du défilement : la vue s'ouvre sur le jour visé, et
          une carte posée dans le défilement partait au-dessus, hors de l'écran, bouton
          « Valider » compris (Yann, 4 décembre : « rien dans la page calendrier »). */}
      {above ? (
        <View style={[columnStyle, { paddingTop: spacing.lg, paddingBottom: spacing.md }]}>
          {above}
        </View>
      ) : null}
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        scrollEventThrottle={50}
        onScroll={onTodoScroll}
        onContentSizeChange={onTodoContentSize}
        contentContainerStyle={[columnStyle, { paddingVertical: spacing.lg, gap: spacing.lg }]}
      >
        <View className="flex-row items-center justify-end gap-2">
          <Text className="text-muted-foreground text-xs">Jours sans liste</Text>
          <Switch
            value={!hideEmptyDays}
            onValueChange={(value) => setHideEmptyDays(!value)}
            accessibilityLabel="Afficher les jours sans liste"
          />
        </View>

        {hideEmptyDays && todoShownDays.length === 0 ? (
          <Text className="text-muted-foreground text-sm">Rien de prévu sur cette période.</Text>
        ) : (
          // Un bloc par mois (et un pour le jour de départ) : le mois en haut
          // de l'écran donne le libellé du bandeau, et on remonte le temps en
          // défilant. Chaque bloc commence à son premier jour : son titre dit le mois.
          todoChunkList.map((chunk, index) => {
            const first = chunk[0];
            if (!first) return null;
            return (
              <View
                key={first.getTime()}
                className="gap-3"
                // Même écart entre deux blocs qu'entre deux jours d'un bloc : l'écart du
                // conteneur (`spacing.lg`) est complété. Un `marginTop` plutôt qu'un conteneur
                // de plus : la position du bloc, mesurée pour le défilement, reste celle du contenu.
                style={index > 0 ? { marginTop: Math.max(0, betweenDays - spacing.lg) } : undefined}
                ref={(node) => {
                  if (node) chunkNodes.current.set(first.getTime(), { node, first });
                  else chunkNodes.current.delete(first.getTime());
                }}
                onLayout={(event) => onChunkLayout(first, event)}
              >
                {first.getDate() === 1 ? (
                  <Text className="text-muted-foreground text-xs font-semibold uppercase">
                    {monthLabel(first)}
                  </Text>
                ) : null}
                <DueListsBoard
                  days={chunk}
                  lists={allDatedLists}
                  events={standaloneEvents}
                  onOpenEvent={onOpenEvent}
                  proposal={proposal}
                  proposalRef={proposalNode}
                />
              </View>
            );
          })
        )}

        {/* Au bout, le mois suivant s'ajoute à la suite : on ne remonte pas
              jusqu'aux flèches pour aller plus loin. */}
        <View className="flex-row items-center justify-end gap-2 pt-2">
          <Button
            variant="outline"
            size="sm"
            onPress={() =>
              setTodoSpan((span) => ({
                ...span,
                toMonth: addMonths(span.toMonth, 1),
              }))
            }
            accessibilityRole="button"
            accessibilityLabel={`Afficher ${monthLabel(addMonths(todoSpan.toMonth, 1))}`}
          >
            <Text>{monthLabel(addMonths(todoSpan.toMonth, 1))}</Text>
            <Icon as={ChevronRight} className="size-4" />
          </Button>
        </View>
      </ScrollView>
    </TaskRowHeightProvider>
  );
});
