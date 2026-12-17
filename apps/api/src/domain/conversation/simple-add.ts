import { fromWall, toWall } from "../../core/timezone.js";

/**
 * Un ordre d'ajout simple, lu par le serveur sans passer par le modèle.
 *
 * Yann (17 décembre) : « pose-moi une tâche demain à 10h : test » est refusé, ou pris pour une
 * question, selon l'humeur du modèle, et chaque correction de consigne en casse une autre. Une phrase
 * aussi courante se comprend à la machine : le serveur bâtit la carte lui-même, tout de suite, et le
 * modèle ne garde que les demandes floues. C'est toujours une proposition en attente (§12.1).
 */
export type SimpleAdd = {
  /** Titre de la tâche, tel que l'utilisateur l'a écrit. */
  title: string;
  /** Début de la tâche, en instant UTC. */
  dueAt: string;
  /** Heure murale de la tâche, « HH:mm » : la consigne de l'outil la veut à part de `dueAt`. */
  dueTime: string;
  /** La phrase courte qui accompagne la carte. */
  message: string;
};

const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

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
const MOMENT_HOURS = { matin: 10, "après-midi": 16, soir: 20 } as const;
const DEFAULT_HOUR = 10;

/**
 * Tout ce que l'analyseur ne sait pas traiter : il rend alors la main au modèle. Mieux vaut un
 * refus de comprendre qu'une carte fausse.
 */
const NOT_SIMPLE =
  /(?:tous les|toutes les|chaque|chaques|supprim|efface|enl[èe]ve|retire|coche|d[ée]coche|d[ée]cale|d[ée]place|reporte|annule|modifie|renomme|rendez-vous|rdv|r[ée]union|courses?|achats?)/i;

const VERB =
  /^(?:peux-tu |pouvez-vous |tu peux |vous pouvez |s'il te pla[iî]t )*(?:pose|pause|poses|poser|ajoute|rajoute|ajouter|mets|mettre|note|noter|cr[ée]e|cr[ée]er|programme)/i;
const OBJECT = /\b(?:t[âa]ches?|todo|todoliste)\b/i;

/** Heure dite dans le texte : « 10h », « 10h30 », « 10 h 00 », « dix heures ». Rend l'heure, les minutes et le texte retiré. */
function findTime(text: string): { hour: number; minute: number; match: string } | null {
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
function findDay(text: string, todayWeekday: number): Day | null {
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
function findMoment(text: string): { moment: keyof typeof MOMENT_HOURS; match: string } | null {
  const found = /\b(?:le |l')?(matin|apr[èe]s-midi|soir)\b/i.exec(text);
  if (!found?.[1]) return null;
  const word = found[1].toLowerCase().replace("è", "è");
  const moment = word.startsWith("apr") ? "après-midi" : (word as "matin" | "soir");
  return { moment, match: found[0] };
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** « 10h00 », « 18h30 » : l'heure comme Yann l'écrit. */
function clock(hour: number, minute: number): string {
  return `${hour}h${pad(minute)}`;
}

/**
 * Le titre : ce qui suit « : », sinon le texte entre guillemets, sinon ce qui reste de la phrase
 * une fois retirés le verbe, l'objet et la date.
 */
function findTitle(original: string, removed: string[]): string {
  const colon = original.indexOf(":");
  if (colon >= 0) return clean(original.slice(colon + 1));

  const quoted = /["«“]\s*([^"»”]+?)\s*["»”]/.exec(original);
  if (quoted?.[1]) return clean(quoted[1]);

  let rest = original;
  for (const part of removed) rest = rest.replace(part, " ");
  // Seul le début de la phrase est retiré — verbe, « moi », article, « tâche » — : un « la » ou un
  // « de » plus loin fait partie du titre (« appeler la banque »).
  rest = rest
    .replace(VERB, " ")
    .replace(
      /^\s*(?:[- ]?moi\b|me\b)?\s*(?:(?:une|un)\s+(?:autre\s+)?|la\s+|le\s+)?(?:todoliste|liste de t[âa]ches|t[âa]ches?|todo)\b/i,
      " ",
    )
    .replace(/\b(?:s'il te pla[iî]t|stp|svp)\b/gi, " ")
    .replace(/^\s*(?:intitul[ée]e?|nomm[ée]e?|qui s'appelle|pour|de)\b/i, " ");
  return clean(rest);
}

function clean(value: string): string {
  return value
    .replace(/[?!.]+\s*$/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s,;:"«“'-]+|[\s,;:"»”'-]+$/g, "")
    .trim();
}

/**
 * Lit un ordre d'ajout de tâche : un verbe (« pose-moi », « ajoute », « mets »…), le mot « tâche »,
 * un jour et/ou une heure, un titre. Rend `null` pour tout ce qui n'est pas aussi net — liste
 * d'achats, rendez-vous, répétition, plusieurs lignes, suppression… — et c'est alors le modèle qui
 * répond.
 */
export function parseSimpleAdd(text: string, now: Date, timezone: string): SimpleAdd | null {
  const original = text.trim();
  if (original.length === 0 || original.length > 200 || original.includes("\n")) return null;

  const instruction = original.split(":")[0] ?? original;
  if (!VERB.test(instruction.trim()) || !OBJECT.test(instruction)) return null;
  if (NOT_SIMPLE.test(instruction)) return null;

  const wall = toWall(now, timezone);
  const todayWeekday = wall.getUTCDay();
  // Seule la partie avant « : » dit quand ; après, c'est le titre, mot pour mot.
  const time = findTime(instruction);
  const day = findDay(instruction, todayWeekday);
  const moment = findMoment(instruction);

  const title = findTitle(original, [
    ...(time ? [time.match] : []),
    ...(day ? [day.match] : []),
    ...(moment ? [moment.match] : []),
  ]);
  if (title.length === 0 || title.length > 120) return null;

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
    hour = MOMENT_HOURS[moment?.moment ?? day?.moment ?? "matin"] ?? DEFAULT_HOUR;
  } else {
    // Rien de précisé : maintenant, et la phrase demande de confirmer l'heure.
    hour = wall.getUTCHours();
    minute = wall.getUTCMinutes();
  }

  const targetWall = Date.UTC(
    wall.getUTCFullYear(),
    wall.getUTCMonth(),
    wall.getUTCDate() + offset,
    hour,
    minute,
  );
  const dueAt = fromWall(targetWall, timezone).toISOString();

  const weekday = WEEKDAYS[new Date(targetWall).getUTCDay()] ?? "";
  const dayLabel =
    offset === 0
      ? "aujourd'hui"
      : offset === 1
        ? "demain"
        : `${weekday} ${new Date(targetWall).getUTCDate()}`;
  const announced =
    !time && !day && !moment
      ? `Je te la pose maintenant, à ${clock(hour, minute)}. Je la laisse à cette heure-ci ?`
      : `Je te la pose ${dayLabel} à ${clock(hour, minute)}.`;

  return { title, dueAt, dueTime: `${pad(hour)}:${pad(minute)}`, message: announced };
}
