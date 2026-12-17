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
};

/** Lit le jour, l'heure et le moment dans `instruction`. Sans rien de dit : maintenant. */
export function readWhen(instruction: string, now: Date, timezone: string): When {
  const wall = toWall(now, timezone);
  const time = findTime(instruction);
  const day = findDay(instruction, wall.getUTCDay());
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
  };
}
