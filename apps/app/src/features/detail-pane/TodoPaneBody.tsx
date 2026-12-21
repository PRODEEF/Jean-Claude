import { useRef, useState, type ReactNode } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import type { CalendarEntry } from "@jc/domain";
import { startOfDay } from "@jc/domain";
import { addMonths, monthLabel } from "@/shared/lib/dates";
import { useDetailPane } from "@/shared/providers/detail-pane";
import { CalendarToolbar, type CalendarView } from "@/features/calendar/CalendarToolbar";
import { EventDetailDialog } from "@/features/calendar/EventDetailDialog";
import { EventFormDialog, type EventDialogTarget } from "@/features/calendar/EventFormDialog";
import { TodoView, type TodoViewHandle } from "@/features/calendar/TodoView";
import type { TodoProposal } from "@/features/calendar/ProposedLists";
import { usePaneViewportHeight } from "./pane-viewport";

/** Hauteur minimale : en deçà, le volet ne montrerait pas même un jour. */
const MIN_BODY_HEIGHT = 320;
/** Marge intérieure du corps du volet (haut et bas), celle de son défilement. */
const BODY_PADDING = 24;

/**
 * La vue « Calendrier – Todo » dans le volet de droite : exactement celle de l'onglet
 * Todo du calendrier (`TodoView`), ouverte sur le jour visé (Yann, 30 novembre : les
 * deux vues doivent être les mêmes — défilement vers le passé, mois, jours sans liste).
 *
 * `above` : ce qui se pose au-dessus des jours — la carte d'une proposition à valider.
 */
export function TodoPaneBody({
  from,
  above,
  proposal,
}: {
  from: Date;
  above?: ReactNode;
  proposal?: TodoProposal;
}) {
  const viewport = usePaneViewportHeight();
  const [detail, setDetail] = useState<CalendarEntry | null>(null);
  const [editing, setEditing] = useState<EventDialogTarget | null>(null);
  const router = useRouter();
  const pane = useDetailPane();
  const todoView = useRef<TodoViewHandle>(null);
  // Le mois du bandeau suit ce qui est en haut de la vue, comme sur la page Calendrier.
  const [anchor, setAnchor] = useState(from);

  const goTo = (month: Date) => {
    setAnchor(month);
    todoView.current?.goTo(month);
  };
  // Le volet ne tient que la vue Todo : les autres vues sont celles de la vraie page, qu'on
  // ouvre — c'est la même page, pas une copie qui divergerait (Yann, 21 décembre).
  const changeView = (view: CalendarView) => {
    if (view === "todo") return;
    pane.close();
    router.push(`/calendar?view=${view}` as never);
  };

  return (
    <View style={{ height: Math.max(MIN_BODY_HEIGHT, viewport - BODY_PADDING) }}>
      {/* Le même bandeau que la page Calendrier : vues, mois, « Aujourd'hui ». */}
      <View className="pb-2">
        <CalendarToolbar
          label={monthLabel(anchor)}
          view="todo"
          onViewChange={changeView}
          onPrevious={() => goTo(addMonths(anchor, -1))}
          onNext={() => goTo(addMonths(anchor, 1))}
          onToday={() => goTo(new Date())}
        />
      </View>
      <View className="min-h-0 flex-1">
        {/* Remontée à neuf quand on vise un autre jour : la vue repart de ce jour. */}
        <TodoView
          ref={todoView}
          key={startOfDay(from).getTime()}
          initialMonth={from}
          focusDay={from}
          anchor={anchor}
          onMonthChange={setAnchor}
          onOpenEvent={setDetail}
          {...(above ? { above } : {})}
          {...(proposal ? { proposal } : {})}
        />
      </View>
      <EventDetailDialog
        event={detail}
        onClose={() => setDetail(null)}
        onEdit={(event) => {
          setDetail(null);
          setEditing({ mode: "edit", event });
        }}
      />
      <EventFormDialog target={editing} onClose={() => setEditing(null)} />
    </View>
  );
}
