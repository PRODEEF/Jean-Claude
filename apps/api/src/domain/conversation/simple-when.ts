import { fromWall, toWall } from "../../core/timezone.js";

/**
 * Lecture du « quand » d'une phrase (jour, heure, moment), commune aux analyseurs d'ordres simples :
 * une seule arithmétique de dates côté serveur, jamais celle du modèle.
 */
export const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

const HOUR_WORDS: Record<string, number> = {
  une: 1,
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  sept: 7,
  huit: 8,
  neuf: 9,
  dix: 10,
  onze: 11,
  douze: 12,
  treize: 13,
  quatorze: 14,
  quinze: 15,
  seize: 16,
  "dix-sept": 17,
  "dix-huit": 18,
  "dix-neuf": 19,
  vingt: 20,
  "vingt et une": 21,
  "vingt-deux": 22,
  "vingt-trois": 23,
};

/** Heure retenue pour un moment de la journée dit sans heure (règle d'ajout simple). */
export const MOMENT_HOURS = { matin: 10, "après-midi": 16, soir: 20 } as const;
const DEFAULT_HOUR = 10;

/** Heure dite dans le texte : « 10h », « 10h30 », « 10 h 00 », « dix heures ». Rend l'heure, les minutes et le texte retiré. */
export function findTime(text: string): { hour: number; minute: number; match: string } | null {
  const digits = /(?<![\p{L}])(?:[àa]\s+)?(\d{1,2})\s*h\s*(\d{2})?\b/iu.exec(text);
  if (digits) {
    const hour = Number(digits[1]);
    const minute = Number(digits[2] ?? "0");
    if (hour <= 23 && minute <= 59) return { hour, minute, match: digits[0] };
  }
  const words =
    /(?<![\p{L}])(?:[àa]\s+)?(vingt et une|dix-sept|dix-huit|dix-neuf|vingt-deux|vingt-trois|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt)\s+heures?\b/iu.exec(
      text,
    );
  if (words?.[1]) {
    const hour = HOUR_WORDS[words[1].toLowerCase()];
    if (hour !== undefined) return { hour, minute: 0, match: words[0] };
  }
  return null;
}

type Day = { offset: number; match: string; moment?: keyof typeof MOMENT_HOURS };

/** Jour dit dans le texte, en nombre de jours depuis aujourd'hui (heure murale). */
export function findDay(text: string, todayWeekday: number): Day | null {
  const relative =
    /\b(apr[èe]s-demain|demain|aujourd'hui|aujourd’hui|ce soir|ce matin|cet apr[èe]s-midi)\b/i.exec(
      text,
    );
  if (relative?.[1]) {
    const word = relative[1].toLowerCase();
    if (word.startsWith("apr") && word.includes("demain")) return { offset: 2, match: relative[0] };
    if (word === "demain") return { offset: 1, match: relative[0] };
    if (word === "ce soir") return { offset: 0, match: relative[0], moment: "soir" };
    if (word === "ce matin") return { offset: 0, match: relative[0], moment: "matin" };
    if (word.startsWith("cet")) return { offset: 0, match: relative[0], moment: "après-midi" };
    return { offset: 0, match: relative[0] };
  }
  const named = /\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)(?: prochain)?\b/i.exec(
    text,
  );
  if (named?.[1]) {
    const target = WEEKDAYS.indexOf(named[1].toLowerCase());
    const offset = (target - todayWeekday + 7) % 7 || 7;
    return { offset, match: named[0] };
  }
  return null;
}

const MONTHS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

function monthIndex(word: string): number {
  const plain = word.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  return MONTHS.findIndex((month) => month.normalize("NFD").replace(/\p{M}/gu, "") === plain);
}

/** Une date dite en toutes lettres (« samedi 18 décembre », « le 3 mars »), avec son jour de semaine s'il est cité. */
export type SpokenDate = { weekday: number | null; day: number; month: number; match: string };

export function findDate(text: string): SpokenDate | null {
  const found =
    /(?<![\p{L}\d])(?:(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\s+)?(?:le\s+)?(\d{1,2})(?:er)?\s+(janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[ée]cembre)(?![\p{L}])/iu.exec(
      text,
    );
  if (!found?.[2] || !found[3]) return null;
  const month = monthIndex(found[3]);
  const day = Number(found[2]);
  if (month < 0 || day < 1 || day > 31) return null;
  return {
    weekday: found[1] ? WEEKDAYS.indexOf(found[1].toLowerCase()) : null,
    day,
    month,
    match: found[0],
  };
}

/** « vendredi 18 décembre » : un jour de semaine et sa date, comme on les écrit. */
export function describeDate(date: Date): string {
  return `${WEEKDAYS[date.getUTCDay()] ?? ""} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()] ?? ""}`;
}

/** Le jour de semaine et le quantième cités ne concordent pas : les deux dates possibles, dans l'ordre du calendrier. */
export type DateConflict = { spoken: string; choices: [string, string] };

/** Moment de la journée dit sans heure (« demain matin »). */
export function findMoment(
  text: string,
): { moment: keyof typeof MOMENT_HOURS; match: string } | null {
  const found = /\b(?:le |l')?(matin|apr[èe]s-midi|soir)\b/i.exec(text);
  if (!found?.[1]) return null;
  const word = found[1].toLowerCase().replace("è", "è");
  const moment = word.startsWith("apr") ? "après-midi" : (word as "matin" | "soir");
  return { moment, match: found[0] };
}

export function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** « 10h00 », « 18h30 » : l'heure comme Yann l'écrit. */
export function clock(hour: number, minute: number): string {
  return `${hour}h${pad(minute)}`;
}

export type When = {
  /** Heure et minute murales retenues. */
  hour: number;
  minute: number;
  /** Instant UTC correspondant. */
  at: string;
  /** Début au format local sans fuseau, « 2026-12-18T10:00 » : celui que l'outil d'agenda demande. */
  local: string;
  /** Jour dit en clair : « aujourd'hui », « demain », « jeudi 18 ». */
  dayLabel: string;
  /** Vrai quand l'utilisateur n'a donné ni jour, ni heure, ni moment. */
  implicit: boolean;
  /** Vrai quand une heure ou un moment est dit : sinon l'heure est celle d'un défaut, à ne pas imposer. */
  timeExplicit: boolean;
  /** Les morceaux de phrase qui disaient le quand, pour les retirer du titre. */
  matches: string[];
  /** Non nul quand le jour et la date cités se contredisent : aucune carte ne doit en être bâtie. */
  conflict: DateConflict | null;
};

const DAY_MS = 86_400_000;

/** Lit le jour, l'heure et le moment dans `instruction`. Sans rien de dit : maintenant. */
export function readWhen(instruction: string, now: Date, timezone: string): When {
  const wall = toWall(now, timezone);
  const time = findTime(instruction);
  const spoken = findDate(instruction);
  const day: Day | null = spoken
    ? { offset: offsetOf(spoken, wall), match: spoken.match }
    : findDay(instruction, wall.getUTCDay());
  const moment = findMoment(instruction);

  let offset = day?.offset ?? 0;
  let hour: number;
  let minute = 0;
  if (time) {
    hour = time.hour;
    minute = time.minute;
    // Une heure déjà passée aujourd'hui, dite sans jour : c'est demain.
    if (day === null && hour * 60 + minute <= wall.getUTCHours() * 60 + wall.getUTCMinutes()) {
      offset = 1;
    }
  } else if (day || moment) {
    hour = MOMENT_HOURS[moment?.moment ?? day?.moment ?? "matin"] ?? 10;
  } else {
    hour = wall.getUTCHours();
    minute = wall.getUTCMinutes();
  }

  const target = Date.UTC(
    wall.getUTCFullYear(),
    wall.getUTCMonth(),
    wall.getUTCDate() + offset,
    hour,
    minute,
  );
  const date = new Date(target);
  const weekday = WEEKDAYS[date.getUTCDay()] ?? "";
  return {
    hour,
    minute,
    at: fromWall(target, timezone).toISOString(),
    local: `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}T${pad(hour)}:${pad(minute)}`,
    dayLabel:
      offset === 0 ? "aujourd'hui" : offset === 1 ? "demain" : `${weekday} ${date.getUTCDate()}`,
    implicit: !time && !day && !moment,
    timeExplicit: Boolean(time || moment || day?.moment),
    matches: [
      ...(time ? [time.match] : []),
      ...(day ? [day.match] : []),
      ...(moment ? [moment.match] : []),
    ],
    conflict: spoken ? conflictOf(spoken, date) : null,
  };
}

/** Jours entre aujourd'hui (heure murale) et la prochaine occurrence de cette date : l'an prochain si elle est passée. */
function offsetOf(spoken: SpokenDate, wall: Date): number {
  const today = Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate());
  let target = Date.UTC(wall.getUTCFullYear(), spoken.month, spoken.day);
  if (target < today) target = Date.UTC(wall.getUTCFullYear() + 1, spoken.month, spoken.day);
  return Math.round((target - today) / DAY_MS);
}

/**
 * « samedi 18 décembre » alors que le 18 est un vendredi : le serveur ne choisit pas, il propose les
 * deux dates les plus proches de ce qui a été dit (le jour de semaine cité, la date citée).
 */
function conflictOf(spoken: SpokenDate, date: Date): DateConflict | null {
  if (spoken.weekday === null || spoken.weekday === date.getUTCDay()) return null;
  // Le quantième cité retombe-t-il bien ce mois-là ? « 31 avril » n'existe pas, ce n'est pas un jour à corriger.
  if (date.getUTCMonth() !== spoken.month || date.getUTCDate() !== spoken.day) return null;
  const gap = (spoken.weekday - date.getUTCDay() + 7) % 7;
  const shift = gap <= 3 ? gap : gap - 7;
  const other = new Date(date.getTime() + shift * DAY_MS);
  const choices = [describeDate(date), describeDate(other)];
  if (shift < 0) choices.reverse();
  return {
    spoken: spoken.match,
    choices: [choices[0] ?? "", choices[1] ?? ""],
  };
}
