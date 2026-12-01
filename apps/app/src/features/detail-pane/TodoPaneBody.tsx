import { useState, type ReactNode } from "react";
import { View } from "react-native";
import type { CalendarEntry } from "@jc/domain";
import { startOfDay } from "@jc/domain";
import { EventDetailDialog } from "@/features/calendar/EventDetailDialog";
import { EventFormDialog, type EventDialogTarget } from "@/features/calendar/EventFormDialog";
import { TodoView } from "@/features/calendar/TodoView";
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

  return (
    <View style={{ height: Math.max(MIN_BODY_HEIGHT, viewport - BODY_PADDING) }}>
      {/* Remontée à neuf quand on vise un autre jour : la vue repart de ce jour. */}
      <TodoView
        key={startOfDay(from).getTime()}
        initialMonth={from}
        focusDay={from}
        onOpenEvent={setDetail}
        {...(above ? { above } : {})}
        {...(proposal ? { proposal } : {})}
      />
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
