/**
 * Répétition d'un rendez-vous, telle que l'utilisateur la choisit.
 *
 * Quatre choix simples, ceux de Google Agenda et du Calendrier iOS (§4.2) ; le
 * reste — « sauf en février », « dix fois », « jusqu'à fin juin » — vient de
 * l'assistant et s'écrit directement dans la règle (RRULE). Une règle qui n'est
 * pas l'un des quatre choix est `custom` : le formulaire la montre telle quelle
 * et ne la touche pas tant que l'utilisateur n'en choisit pas une autre.
 */
export type RecurrencePreset = "none" | "daily" | "weekly" | "monthly" | "yearly" | "custom";

/** Les choix proposés, dans l'ordre où on les montre. `custom` n'en est pas un. */
export const RECURRENCE_CHOICES: { preset: Exclude<RecurrencePreset, "custom">; label: string }[] =
  [
    { preset: "none", label: "Une seule fois" },
    { preset: "daily", label: "Tous les jours" },
    { preset: "weekly", label: "Toutes les semaines" },
    { preset: "monthly", label: "Tous les mois" },
    { preset: "yearly", label: "Tous les ans" },
  ];

/** Jours au format RRULE, indexés comme `Date#getDay` (dimanche = 0). */
const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;

/** Un jour de la semaine au format RRULE. */
export type WeekdayCode = (typeof WEEKDAYS)[number];

/** Les sept jours dans l'ordre où on les montre, lundi en tête. */
export const WEEKDAY_CODES: readonly WeekdayCode[] = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];

/** Le jour de la semaine d'une date, au format RRULE. */
export function weekdayCodeOf(date: Date): WeekdayCode {
  return WEEKDAYS[date.getDay()] ?? "MO";
}

function isWeekdayCode(value: string): value is WeekdayCode {
  return WEEKDAY_CODES.some((code) => code === value);
}

/**
 * Règle d'un choix. `null` pour « une seule fois » : une liste ponctuelle n'a pas de
 * règle. Le jour de la semaine, du mois ou de l'année vient du début de la liste,
 * que la série reprend comme point de départ — sauf `weekdays` : « toutes les semaines »
 * peut viser plusieurs jours (« le mardi et le jeudi »), dans l'ordre de la semaine.
 */
export function rruleForPreset(
  preset: Exclude<RecurrencePreset, "custom">,
  start: Date,
  weekdays?: readonly WeekdayCode[],
): string | null {
  switch (preset) {
    case "none":
      return null;
    case "daily":
      return "FREQ=DAILY";
    case "weekly": {
      const chosen = WEEKDAY_CODES.filter((code) => weekdays?.includes(code));
      return `FREQ=WEEKLY;BYDAY=${chosen.length > 0 ? chosen.join(",") : weekdayCodeOf(start)}`;
    }
    case "monthly":
      return "FREQ=MONTHLY";
    case "yearly":
      return "FREQ=YEARLY";
  }
}

/**
 * Le choix que représente une règle, ou `custom` quand elle dit autre chose.
 *
 * Une règle hebdomadaire qui ne porte que des jours (un ou plusieurs, le début ou non)
 * est « toutes les semaines » : le formulaire en montre les jours (`weekdaysOfRrule`) et
 * les réécrit tels quels. Tout ce qui s'y ajoute (intervalle, fin, mois) reste `custom`.
 */
export function presetOfRrule(rrule: string | null, start: Date): RecurrencePreset {
  if (rrule === null || rrule.trim().length === 0) return "none";

  const parts = new Map<string, string>();
  for (const part of rrule
    .trim()
    .replace(/^RRULE:/i, "")
    .split(";")) {
    const [key, value] = part.split("=");
    if (key === undefined || value === undefined) return "custom";
    parts.set(key.toUpperCase(), value.toUpperCase());
  }

  const freq = parts.get("FREQ");
  const onlyFreq = parts.size === 1;

  if (freq === "DAILY" && onlyFreq) return "daily";
  if (freq === "MONTHLY" && onlyFreq) return "monthly";
  if (freq === "YEARLY" && onlyFreq) return "yearly";
  if (freq === "WEEKLY") {
    if (onlyFreq) return "weekly";
    if (parts.size === 2 && weekdaysOfRrule(rrule).length > 0) return "weekly";
  }
  return "custom";
}

/**
 * Les jours d'une règle hebdomadaire qui ne porte que `FREQ` et `BYDAY`, dans l'ordre de la
 * semaine ; vide pour toute autre règle (ou une règle sans `BYDAY`).
 */
export function weekdaysOfRrule(rrule: string | null): WeekdayCode[] {
  if (rrule === null) return [];
  const parts = new Map<string, string>();
  for (const part of rrule
    .trim()
    .replace(/^RRULE:/i, "")
    .split(";")) {
    const [key, value] = part.split("=");
    if (key === undefined || value === undefined) return [];
    parts.set(key.toUpperCase(), value.toUpperCase());
  }
  const byday = parts.get("BYDAY");
  if (parts.size !== 2 || parts.get("FREQ") !== "WEEKLY" || byday === undefined) return [];

  const codes = byday.split(",");
  if (!codes.every(isWeekdayCode)) return [];
  return WEEKDAY_CODES.filter((code) => codes.includes(code));
}

const WEEKDAY_NAMES: Record<string, string> = {
  MO: "lundi",
  TU: "mardi",
  WE: "mercredi",
  TH: "jeudi",
  FR: "vendredi",
  SA: "samedi",
  SU: "dimanche",
};

const WORKING_WEEK = ["MO", "TU", "WE", "TH", "FR"];

/**
 * Une règle dite en français — « du lundi au vendredi » plutôt que le mot
 * générique « Répétition » ou `FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR`.
 *
 * Ne lit que `FREQ` et `BYDAY` : une règle qui porte autre chose (« sauf en
 * février », « dix fois ») rend `undefined` plutôt qu'une phrase qui en
 * omettrait la moitié.
 */
export function describeRrule(rrule: string): string | undefined {
  const parts = new Map<string, string>();
  for (const part of rrule
    .trim()
    .replace(/^RRULE:/i, "")
    .split(";")) {
    const [key, value] = part.split("=");
    if (key === undefined || value === undefined) return undefined;
    parts.set(key.toUpperCase(), value.toUpperCase());
  }

  const freq = parts.get("FREQ");
  const byday = parts.get("BYDAY");
  const known = parts.size === (byday === undefined ? 1 : 2);
  if (!known) return undefined;

  if (byday === undefined) {
    if (freq === "DAILY") return "tous les jours";
    if (freq === "MONTHLY") return "tous les mois";
    if (freq === "YEARLY") return "tous les ans";
    return undefined;
  }
  if (freq !== "WEEKLY") return undefined;

  const days = byday.split(",");
  if (days.some((code) => WEEKDAY_NAMES[code] === undefined)) return undefined;

  const same = (expected: string[]) =>
    days.length === expected.length && expected.every((code) => days.includes(code));
  if (same(WORKING_WEEK)) return "du lundi au vendredi";
  if (same(["SA", "SU"])) return "le week-end";
  if (days.length === 7) return "tous les jours";

  const names = days.map((code) => WEEKDAY_NAMES[code]);
  return days.length === 1 ? `tous les ${names[0]}s` : `chaque ${names.join(", ")}`;
}
