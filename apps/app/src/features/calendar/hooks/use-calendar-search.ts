import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CALENDAR_SEARCH_MIN_LENGTH,
  searchCalendar,
  type CalendarEntry,
  type CalendarSearchResult,
  type TaskListWithTasks,
} from "@jc/domain";
import { api } from "@/shared/lib/api";

/** Un an de part et d'autre d'aujourd'hui : assez pour retrouver un rendez-vous récent ou à venir. */
const SEARCH_SPAN_DAYS = 365;

/**
 * Résultats de la recherche du calendrier.
 *
 * Les rendez-vous sont lus sur toute la période, pas seulement sur celle affichée :
 * on cherche justement ce qu'on ne voit pas. La lecture ne part qu'une fois la
 * recherche commencée, et se range sous la clé `["calendar", …]` comme les autres :
 * un rendez-vous modifié invalide aussi celle-ci.
 */
export function useCalendarSearch(query: string, lists: TaskListWithTasks[] | undefined) {
  const active = query.trim().length >= CALENDAR_SEARCH_MIN_LENGTH;

  const day = new Date();
  day.setHours(0, 0, 0, 0);
  const dayKey = day.getTime();
  const range = useMemo(
    () => ({
      from: new Date(dayKey - SEARCH_SPAN_DAYS * 86_400_000).toISOString(),
      to: new Date(dayKey + SEARCH_SPAN_DAYS * 86_400_000).toISOString(),
    }),
    [dayKey],
  );

  const events = useQuery({
    queryKey: ["calendar", range.from, range.to],
    queryFn: () => api.calendar.list(range),
    enabled: active,
  });

  const results = useMemo(
    () => (active ? searchCalendar(events.data ?? [], lists ?? [], query, new Date()) : []),
    [active, events.data, lists, query],
  );
  const entryById = useMemo(
    () => new Map<string, CalendarEntry>((events.data ?? []).map((entry) => [entry.id, entry])),
    [events.data],
  );

  return { active, loading: active && events.isPending, results, entryById };
}

export type { CalendarSearchResult };
