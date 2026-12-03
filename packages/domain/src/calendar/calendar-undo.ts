import type { CalendarEvent, UpdateCalendarEvent } from "./calendar.schema";

/** Les champs que `UpdateCalendarEvent` peut changer, dans l'ordre du schéma. */
const PATCH_KEYS = [
  "title",
  "notes",
  "startsAt",
  "endsAt",
  "allDay",
  "rrule",
  "reminderMinutesBefore",
  "folderId",
] as const satisfies readonly (keyof UpdateCalendarEvent & keyof CalendarEvent)[];

/**
 * Ce qu'il faut écrire pour remettre un rendez-vous comme il était avant `patch`.
 *
 * Seuls les champs réellement changés y figurent : le formulaire renvoie toute la
 * fiche, et réécrire des champs intacts fausserait le libellé du geste (« déplacé »
 * pour un simple changement de titre).
 *
 * `null` quand il n'y a rien à défaire (rien n'a changé) ou que le geste ne
 * s'annule pas proprement : une série récurrente. Une occurrence affiche ses
 * propres dates, qui ne sont pas celles de la série ; les réécrire déplacerait
 * toute la série.
 */
export function inverseEventPatch(
  before: Pick<CalendarEvent, (typeof PATCH_KEYS)[number]>,
  patch: UpdateCalendarEvent,
): UpdateCalendarEvent | null {
  if (before.rrule !== null || patch.rrule != null) return null;

  const inverse: Record<string, unknown> = {};
  for (const key of PATCH_KEYS) {
    if (patch[key] !== undefined && patch[key] !== before[key]) inverse[key] = before[key];
  }
  return Object.keys(inverse).length > 0 ? (inverse as UpdateCalendarEvent) : null;
}

/** Les champs qui font d'un changement un déplacement dans le temps. */
export function movesEvent(inverse: UpdateCalendarEvent): boolean {
  return (
    inverse.startsAt !== undefined || inverse.endsAt !== undefined || inverse.allDay !== undefined
  );
}
