/**
 * Titre d'une réunion ou d'une visio créée d'un appui : « Réunion du 15/12/2026 14:30 » (Yann,
 * 15 décembre : plutôt que « Nouvelle réunion »). La date et l'heure sont celles de l'utilisateur,
 * dans son fuseau : deux réunions du même jour se distinguent à l'heure près.
 */
export function sectionTitle(
  kind: "meeting" | "visio",
  now: Date,
  timezone: string,
  fallbackTimezone: string,
): string {
  const parts = (zone: string) =>
    new Intl.DateTimeFormat("fr-FR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: zone,
    }).formatToParts(now);

  let formatted: Intl.DateTimeFormatPart[];
  try {
    formatted = parts(timezone);
  } catch {
    // Fuseau illisible : le défaut du schéma, plutôt qu'un titre perdu.
    formatted = parts(fallbackTimezone);
  }
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    formatted.find((entry) => entry.type === type)?.value ?? "";

  const label = kind === "meeting" ? "Réunion" : "Visio";
  return `${label} du ${part("day")}/${part("month")}/${part("year")} ${part("hour")}:${part("minute")}`;
}
