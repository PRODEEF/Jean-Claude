import {
  DEFAULT_DAY_PART_BOUNDS,
  DEFAULT_MORNING_BRIEF_HOUR,
  type CalendarEvent,
  type TaskList,
} from "@jc/domain";
import { logger } from "../../core/logger.js";
import { admin } from "../../core/supabase/supabase.js";
import { occurrencesInRange } from "../../domain/calendar/occurrences.js";
import {
  listOccurrencesInRange,
  type OccurrenceOverride,
} from "../../domain/task/list-occurrences.js";
import { reminderRepository } from "../reminders/reminder.repository.js";
import type { BriefItem, BriefKind } from "./morning-brief.js";
import type {
  BriefRecipient,
  IMorningBriefRepository,
} from "./morning-brief.repository.interface.js";

/** Le réglage du périmètre de l'assistant qui commande chaque point. */
type ScopeKey = "morningReminders" | "afternoonBrief" | "eveningBrief";
const SCOPE_KEY: Record<BriefKind, ScopeKey> = {
  morning: "morningReminders",
  afternoon: "afternoonBrief",
  evening: "eveningBrief",
};

/** Code Postgres d'une violation de contrainte d'unicité. */
const UNIQUE_VIOLATION = "23505";

type EventRow = {
  id: string;
  title: string;
  notes: string | null;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  rrule: string | null;
  reminder_minutes_before: number | null;
  folder_id: string | null;
  conversation_id: string | null;
  created_by_assistant: boolean;
  created_at: string;
  updated_at: string;
};

type ListRow = {
  id: string;
  title: string;
  kind: "todo" | "shopping";
  due_at: string | null;
  due_all_day: boolean | null;
  ends_at: string | null;
  rrule: string | null;
  reminder_minutes_before: number | null;
  done_at: string | null;
  notes: string | null;
  event_id: string | null;
  conversation_id: string | null;
  folder_id: string | null;
  created_by_assistant: boolean;
  created_at: string;
  updated_at: string;
  tasks: { done: boolean }[] | null;
};

const EVENT_COLUMNS =
  "id, title, notes, starts_at, ends_at, all_day, rrule, reminder_minutes_before, folder_id, conversation_id, created_by_assistant, created_at, updated_at";
const LIST_COLUMNS =
  "id, title, kind, due_at, due_all_day, ends_at, rrule, reminder_minutes_before, done_at, notes, event_id, conversation_id, folder_id, created_by_assistant, created_at, updated_at";

/**
 * Comme le planificateur de rappels, ce Repository utilise `admin` : il n'y a pas
 * d'utilisateur derrière. Aucune route d'utilisateur ne l'appelle.
 */
export const morningBriefRepository: IMorningBriefRepository = {
  async findRecipients(kind) {
    const { data, error } = await admin
      .from("profiles")
      .select(
        "id, assistant_scope, remind_in_channel, day_part_afternoon_from, day_part_evening_from, morning_brief_hour, city",
      )
      .eq("remind_in_channel", true);
    if (error) throw new Error(error.message);

    const rows = data as unknown as {
      id: string;
      assistant_scope: Partial<Record<ScopeKey, boolean>> | null;
      day_part_afternoon_from: number;
      day_part_evening_from: number;
      morning_brief_hour: number;
      city: string | null;
    }[];
    // Le matin est activé d'office, absent du jsonb ; l'après-midi et le soir
    // n'arrivent que chez qui les a demandés — on n'écrit pas d'office de deux
    // messages de plus par jour à tout le monde (Yann, 27 novembre).
    const key = SCOPE_KEY[kind];
    const wanted = rows.filter((row) =>
      kind === "morning"
        ? row.assistant_scope?.[key] !== false
        : row.assistant_scope?.[key] === true,
    );
    const bounds = new Map(
      wanted.map((row) => [
        row.id,
        { afternoonFrom: row.day_part_afternoon_from, eveningFrom: row.day_part_evening_from },
      ]),
    );
    const morningHours = new Map(wanted.map((row) => [row.id, row.morning_brief_hour]));
    const cities = new Map(wanted.map((row) => [row.id, row.city]));
    const ids = wanted.map((row) => row.id);
    if (ids.length === 0) return [];

    const recipients = await reminderRepository.findRecipients(ids);
    return recipients.map((recipient): BriefRecipient => ({
      userId: recipient.userId,
      timezone: recipient.timezone,
      displayName: recipient.displayName,
      assistantName: recipient.assistantName,
      memory: recipient.memory,
      bounds: bounds.get(recipient.userId) ?? DEFAULT_DAY_PART_BOUNDS,
      morningHour: morningHours.get(recipient.userId) ?? DEFAULT_MORNING_BRIEF_HOUR,
      city: cities.get(recipient.userId) ?? null,
    }));
  },

  async claim(userId, day, kind) {
    const { error } = await admin
      .from("morning_briefs_sent")
      .insert({ user_id: userId, day, kind });

    if (!error) return true;
    if (error.code === UNIQUE_VIOLATION) return false;
    throw new Error(error.message);
  },

  async release(userId, day, kind) {
    const { error } = await admin
      .from("morning_briefs_sent")
      .delete()
      .eq("user_id", userId)
      .eq("day", day)
      .eq("kind", kind);
    if (error) throw new Error(error.message);
  },

  async agendaOf(userId, from, to, timeZone) {
    const range = { from: from.toISOString(), to: to.toISOString() };

    const { data: events, error: eventsError } = await admin
      .from("calendar_events")
      .select(EVENT_COLUMNS)
      .eq("user_id", userId)
      .lte("starts_at", range.to)
      .or(`rrule.not.is.null,starts_at.gte."${range.from}"`);
    if (eventsError) throw new Error(eventsError.message);

    const { data: lists, error: listsError } = await admin
      .from("task_lists")
      // Les tâches ne servent qu'à compter : seul `done` est lu.
      .select(`${LIST_COLUMNS}, tasks(done)`)
      .eq("user_id", userId)
      .not("due_at", "is", null)
      .lte("due_at", range.to)
      .or(`rrule.not.is.null,due_at.gte."${range.from}"`);
    if (listsError) throw new Error(listsError.message);

    const listRows = lists as unknown as ListRow[];
    const overrides = await overridesOf(listRows.filter((row) => row.rrule !== null));
    // Une liste qui projette un rendez-vous apparaît déjà par lui : une seule ligne.
    const projected = new Set(listRows.flatMap((row) => (row.event_id ? [row.event_id] : [])));

    const items: BriefItem[] = [];
    for (const row of events as unknown as EventRow[]) {
      if (projected.has(row.id)) continue;
      for (const occurrence of occurrencesInRange(toEvent(row), range, timeZone)) {
        // Une occurrence commencée la veille et qui se prolonge n'est pas « aujourd'hui ».
        if (occurrence.startsAt < range.from || occurrence.startsAt >= range.to) continue;
        items.push({
          startsAt: occurrence.startsAt,
          allDay: occurrence.allDay,
          title: row.title,
          list: false,
          done: false,
        });
      }
    }
    for (const row of listRows) {
      const tasks = row.tasks ?? [];
      const count = { open: tasks.filter((task) => !task.done).length, total: tasks.length };
      for (const occurrence of listOccurrencesInRange(
        toList(row),
        overrides.get(row.id) ?? [],
        range,
        timeZone,
      )) {
        if (occurrence.startsAt < range.from || occurrence.startsAt >= range.to) continue;
        items.push({
          startsAt: occurrence.startsAt,
          allDay: occurrence.allDay,
          title: row.title,
          list: true,
          // Le fait compte dans le bilan du soir ; le matin et l'après-midi l'écartent.
          done: occurrence.doneAt !== null,
          tasks: count,
        });
      }
    }
    return items;
  },

  postInChannel: (userId, content) => reminderRepository.postInChannel(userId, content),

  async hasUnreadBefore(userId, before) {
    const { data: channel, error } = await admin
      .from("conversations")
      .select("id, unread_count")
      .eq("user_id", userId)
      .eq("kind", "assistant")
      .maybeSingle();
    if (error) throw new Error(error.message);

    const row = channel as { id: string; unread_count: number } | null;
    if (!row || row.unread_count === 0) return false;

    // Les non-lus sont les derniers messages de l'assistant : le plus ancien
    // d'entre eux dit depuis quand la personne n'a pas lu.
    const { data: unread, error: unreadError } = await admin
      .from("messages")
      .select("created_at")
      .eq("conversation_id", row.id)
      .eq("role", "assistant")
      .order("created_at", { ascending: false })
      .limit(row.unread_count);
    if (unreadError) throw new Error(unreadError.message);

    return (unread as unknown as { created_at: string }[]).some(
      (message) => new Date(message.created_at).getTime() < before.getTime(),
    );
  },
};

async function overridesOf(series: ListRow[]): Promise<Map<string, OccurrenceOverride[]>> {
  const byList = new Map<string, OccurrenceOverride[]>();
  if (series.length === 0) return byList;

  const { data, error } = await admin
    .from("task_list_occurrences")
    .select("list_id, occurrence_at, done_at, moved_to, cancelled")
    .in(
      "list_id",
      series.map((row) => row.id),
    );
  if (error) {
    // Sans exceptions, une date déplacée ou annulée s'afficherait à sa place d'origine.
    logger.warn("morning-brief.repository", `Exceptions de séries illisibles : ${error.message}`);
    return byList;
  }

  for (const row of data as unknown as {
    list_id: string;
    occurrence_at: string;
    done_at: string | null;
    moved_to: string | null;
    cancelled: boolean;
  }[]) {
    byList.set(row.list_id, [
      ...(byList.get(row.list_id) ?? []),
      {
        occurrenceAt: row.occurrence_at,
        doneAt: row.done_at,
        movedTo: row.moved_to,
        cancelled: row.cancelled,
      },
    ]);
  }
  return byList;
}

function toEvent(row: EventRow): CalendarEvent {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    allDay: row.all_day,
    rrule: row.rrule,
    reminderMinutesBefore: row.reminder_minutes_before,
    folderId: row.folder_id,
    conversationId: row.conversation_id,
    createdByAssistant: row.created_by_assistant,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toList(row: ListRow): TaskList {
  return {
    id: row.id,
    title: row.title,
    kind: row.kind,
    dueAt: row.due_at,
    dueAllDay: row.due_all_day,
    endsAt: row.ends_at,
    rrule: row.rrule,
    reminderMinutesBefore: row.reminder_minutes_before,
    doneAt: row.done_at,
    notes: row.notes,
    eventId: row.event_id,
    conversationId: row.conversation_id,
    folderId: row.folder_id,
    createdByAssistant: row.created_by_assistant,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
