import type { CalendarRange } from "@jc/domain";
import { addDays, startOfDay } from "@/shared/lib/dates";

/** Fenêtre à demander à l'API pour afficher `days`, bornes locales en UTC. */
export function rangeOf(days: Date[]): CalendarRange {
  const first = days[0] ?? new Date();
  const last = days[days.length - 1] ?? first;
  return {
    from: startOfDay(first).toISOString(),
    to: addDays(startOfDay(last), 1).toISOString(),
  };
}
