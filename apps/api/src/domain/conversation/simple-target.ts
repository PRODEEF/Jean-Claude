import {
  DEFAULT_DAY_PART_BOUNDS,
  dayPartOfHour,
  type DayPart,
  type DayPartBounds,
} from "@jc/domain";
import { fromWall, toWall } from "../../core/timezone.js";
import { clock, pad, readWhen, type When } from "./simple-when.js";

/**
 * Les ordres qui visent quelque chose qui existe déjà (supprimer, déplacer, cocher), lus par le
 * serveur sans le modèle. Le serveur trouve la cible dans l'agenda et fait l'arithmétique des
 * dates ; le modèle ne sert qu'au flou. Le résultat est une proposition en attente (§12.1).
 */
export type Target = {
  type: "list" | "event";
  id: string;
  title: string;
  /** Début de l'occurrence visée (instant UTC), `null` pour une liste sans date. */
  startsAt: string | null;
  endsAt: string | null;
  /** Une série ne se déplace ni ne se supprime ici : l'effet vaudrait pour toute la série. */
  series: boolean;
  /** La case de la liste (ou de l'occurrence) est cochée. */
  done: boolean;
  tasks: { id: string; title: string; done: boolean }[];
};

export type TargetOrder =
  | { type: "delete"; target: Target; message: string }
  | {
      type: "move";
      target: Target;
      startsAt: string;
      endsAt: string | null;
      hour: number;
      minute: number;
      hasTime: boolean;
      message: string;
    }
  | { type: "check"; lists: CheckedList[]; message: string };

/** Ce qui se coche dans une liste : ses lignes à faire, ou la liste elle-même quand elle n'en a pas. */
export type CheckedList = { listId: string; title: string; taskIds: string[]; wholeList: boolean };

const POLITE = "(?:(?:peux-tu|pouvez-vous|tu peux|vous pouvez|s'il te pla[iî]t|stp)\\s+)*";
const DELETE = new RegExp(
  `^${POLITE}(?:(?:la|le|l'|l’)\\s*)?(?:sup+rim(?:er?)?|efface|effacer|enl[èe]ve|enlever|retire|retirer|annule|annuler)(?![\\p{L}])(.*)$`,
  "iu",
);
const MOVE = new RegExp(
  `^${POLITE}(?:d[ée]cale|d[ée]caler|d[ée]place|d[ée]placer|reporte|reporter|avance|avancer)(?![\\p{L}])(.*)$`,
  "iu",
);
const OBJECT_WORD =
  /^\s*(?:(?:la|le|l'|l’|ma|mon|cette|ce|une|un)\s*)?(?:t[âa]che|todo|todoliste|liste|rendez[- ]?vous|rdv|rv)(?![\p{L}])/iu;
/** Plusieurs cibles, ou une série : c'est au modèle de s'en occuper. */
const PLURAL = /(?:tous|toutes|chaque|les\s+t[âa]ches|mes\s+t[âa]ches|\bet\b)/i;
const PRONOUN =
  /^\s*(?:[- ]?(?:la|le|les|moi)\b|l'|l’|[çc]a|[çc]a|celle-ci|celui-ci|cette t[âa]che|ce rendez-vous)?\s*$/i;

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanName(value: string): string {
  return value
    .replace(/[?!.]+\s*$/g, "")
    .replace(/^[\s,;:"«“'-]+|[\s,;:"»”'-]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Le nom visé : ce qui reste après le verbe, l'objet (« la tâche ») et les mots de date. */
function nameFrom(rest: string, removed: string[]): string {
  let text = rest;
  for (const part of removed) text = text.replace(part, " ");
  text = text.replace(/^\s*-?(?:la|le|moi)(?![\p{L}])/iu, " ").replace(OBJECT_WORD, " ");
  const quoted = /["«“]\s*([^"»”]+?)\s*["»”]/.exec(text);
  if (quoted?.[1]) return cleanName(quoted[1]);
  const colon = text.indexOf(":");
  if (colon >= 0) text = text.slice(colon + 1);
  text = text
    .replace(/\b(?:de|du|d'|pour|[àa]|au|vers)\s*$/i, " ")
    .replace(/^\s*(?:de|du|d')\s+/i, " ")
    .replace(/\b(?:s'il te pla[iî]t|stp|svp)\b/gi, " ");
  return cleanName(text);
}

/**
 * Cherche la cible par son titre. Égalité d'abord, puis « commence par », puis « contient » ; à
 * rang égal on garde la plus proche dans le futur, sinon la plus récente passée — une seule cible
 * est toujours désignée, et la carte la nomme avec son jour pour que l'utilisateur la reconnaisse.
 */
export function findTarget(
  name: string,
  candidates: Target[],
  now: Date,
  wanted?: "list" | "event",
): Target | null {
  const key = normalize(name);
  if (key.length === 0) return null;
  const pool = candidates.filter((c) => !c.series && (wanted === undefined || c.type === wanted));
  const tiers = [
    pool.filter((c) => normalize(c.title) === key),
    pool.filter((c) => normalize(c.title).startsWith(key)),
    pool.filter((c) => normalize(c.title).includes(key)),
  ];
  const best = tiers.find((tier) => tier.length > 0);
  if (!best) return null;
  const nowMs = now.getTime();
  const at = (c: Target) =>
    c.startsAt ? new Date(c.startsAt).getTime() : Number.POSITIVE_INFINITY;
  const upcoming = best.filter((c) => at(c) >= nowMs).sort((a, b) => at(a) - at(b));
  if (upcoming[0]) return upcoming[0];
  return [...best].sort((a, b) => at(b) - at(a))[0] ?? null;
}

/**
 * Pour cocher, l'occurrence du jour d'abord : « j'ai fini le sport » ne vise pas celui de demain.
 * `findTarget` préfère la plus proche dans le futur, ce qui convient pour décaler ou supprimer mais
 * coche la mauvaise liste quand la même se répète chaque jour (Yann, 30 décembre : « le sport de ce
 * matin » a coché une autre journée, celle d'aujourd'hui restait vide).
 */
function findTargetToCheck(
  name: string,
  candidates: Target[],
  now: Date,
  timezone: string,
): Target | null {
  const today = toWall(now, timezone);
  const dayKey = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const ofToday = candidates.filter((c) => {
    if (c.startsAt === null) return false;
    const wall = toWall(new Date(c.startsAt), timezone);
    return Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate()) === dayKey;
  });
  return (
    (ofToday.length > 0 ? findTarget(name, ofToday, now, "list") : null) ??
    findTarget(name, candidates, now, "list")
  );
}

/** « demain à 10h00 », « jeudi 24 à 15h00 » : le moment d'une cible, pour la nommer dans la carte. */
export function describeMoment(iso: string | null, now: Date, timezone: string): string {
  if (iso === null) return "";
  const wall = toWall(new Date(iso), timezone);
  const today = toWall(now, timezone);
  const days = Math.round(
    (Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate()) -
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())) /
      86_400_000,
  );
  const weekday =
    ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"][wall.getUTCDay()] ??
    "";
  const day =
    days === 0
      ? "aujourd'hui"
      : days === 1
        ? "demain"
        : days === -1
          ? "hier"
          : `${weekday} ${wall.getUTCDate()}`;
  return `${day} à ${clock(wall.getUTCHours(), wall.getUTCMinutes())}`;
}

/**
 * Lit un ordre de suppression ou de déplacement. `recent` est le titre de la dernière chose dont
 * on a parlé dans le fil : c'est ce que désigne « supprime-la », « décale-la ».
 */
export function parseTargetOrder(
  text: string,
  now: Date,
  timezone: string,
  candidates: Target[],
  recent: string | null,
): TargetOrder | null {
  const original = text.trim();
  if (original.length === 0 || original.length > 200 || original.includes("\n")) return null;

  const move = MOVE.exec(original);
  if (move) return parseMove(move[1] ?? "", now, timezone, candidates, recent);

  const del = DELETE.exec(original);
  if (del) {
    const rest = del[1] ?? "";
    if (PLURAL.test(rest)) return null;
    const when = readWhen(rest, now, timezone);
    const asked = nameFrom(rest, when.matches);
    const name = PRONOUN.test(asked) || asked.length === 0 ? recent : asked;
    if (!name) return null;
    const wanted = /rendez[- ]?vous|rdv|rv/i.test(rest) ? "event" : undefined;
    const target = findTarget(name, candidates, now, wanted);
    if (!target) return null;
    const moment = describeMoment(target.startsAt, now, timezone);
    return {
      type: "delete",
      target,
      message: `Je supprime « ${target.title} »${moment ? ` de ${moment}` : ""}.`,
    };
  }
  return null;
}

function parseMove(
  rest: string,
  now: Date,
  timezone: string,
  candidates: Target[],
  recent: string | null,
): TargetOrder | null {
  if (PLURAL.test(rest)) return null;
  // Le « quand » suit la dernière préposition : « décale la tâche test à demain 11h ».
  const split = /\s(?:[àa]|pour|vers|au|sur)\s(?!.*\s(?:[àa]|pour|vers|au|sur)\s)/i.exec(rest);
  const head = split ? rest.slice(0, split.index) : rest;
  const tail = split ? rest.slice(split.index) : "";
  const when = readWhen(tail || rest, now, timezone);
  if (when.implicit) return null;

  const asked = nameFrom(head, when.matches);
  const name = PRONOUN.test(asked) || asked.length === 0 ? recent : asked;
  if (!name) return null;
  const wanted = /rendez[- ]?vous|rdv|rv/i.test(head) ? "event" : undefined;
  const target = findTarget(name, candidates, now, wanted);
  if (!target) return null;

  const placed = placeMove(target, when, now, timezone);
  const label = `${when.dayLabel} à ${clock(placed.hour, placed.minute)}`;
  return {
    type: "move",
    target,
    startsAt: placed.startsAt,
    endsAt: placed.endsAt,
    hour: placed.hour,
    minute: placed.minute,
    hasTime: placed.hasTime,
    message: `Je décale « ${target.title} » à ${label}.`,
  };
}

/**
 * Le nouveau début. Un jour sans heure (« décale-la à demain ») garde l'heure qu'avait la cible :
 * la machine n'invente pas une heure que l'utilisateur n'a pas dite.
 */
function placeMove(target: Target, when: When, now: Date, timezone: string) {
  let hour = when.hour;
  let minute = when.minute;
  let startsAt = when.at;
  let hasTime = true;
  if (!when.timeExplicit && target.startsAt) {
    const old = toWall(new Date(target.startsAt), timezone);
    hour = old.getUTCHours();
    minute = old.getUTCMinutes();
    const day = toWall(new Date(when.at), timezone);
    startsAt = fromWall(
      Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hour, minute),
      timezone,
    ).toISOString();
  } else if (!when.timeExplicit) {
    hasTime = false;
  }
  void now;
  const length =
    target.startsAt && target.endsAt
      ? new Date(target.endsAt).getTime() - new Date(target.startsAt).getTime()
      : null;
  const endsAt =
    length === null ? null : new Date(new Date(startsAt).getTime() + length).toISOString();
  return { hour, minute, startsAt, endsAt, hasTime };
}

/** `HH:mm` d'une heure et d'une minute. */
export function hhmm(hour: number, minute: number): string {
  return `${pad(hour)}:${pad(minute)}`;
}

const CHECK_ALL =
  /^(?:(?:peux-tu|tu peux|s'il te pla[iî]t)\s+)*(?:coche|cocher|valide|termine)\s+(?:tout|toutes? les t[âa]ches?|tout ce qui (?:[ée]tait|est|reste)(?: [àa] faire)?(?: avant maintenant| en retard| pass[ée]e?s?| d[ée]pass[ée]e?s?)?|ce qui est en retard)\s*[.!]?$/i;
/**
 * Cocher un moment ou un jour, dit librement (« coche tout ce qui était à faire ce matin »,
 * « j'ai fait tout ce matin, tu peux le cocher ? »). Trois indices à la fois : un moment, « tout »,
 * un mot de cochage ; et aucun mot d'un autre ordre ni du futur — sinon le modèle reprend.
 */
const PERIOD_WORD =
  /(?:^|[^\p{L}])(ce\s+matin|cet\s+apr[èe]s-?midi|ce\s+soir|aujourd['’]hui|hier)(?![\p{L}])/iu;
const CHECK_VERB =
  /(?:^|[^\p{L}])(?:coch\p{L}*|valid\p{L}*|termin\p{L}*|fini\p{L}*|(?:j['’]ai|c['’]est)\s+(?:tout\s+)?fait)(?![\p{L}])/iu;
// « toute les tâches » (faute fréquente) vaut « toutes » ; « mes tâches de ce matin » dit déjà « toutes ».
const ALL_WORD =
  /(?:^|[^\p{L}])(?:tout|toute|tous|toutes|ce\s+qui|(?:mes|les|ces)\s+(?:t[âa]ches?|todos?|listes?|choses|trucs))(?![\p{L}])/iu;
const OTHER_ORDER =
  /(?:^|[^\p{L}])(?:ajout\p{L}*|pose\p{L}*|note\p{L}*|cr[ée]\p{L}*|supprim\p{L}*|efface\p{L}*|d[ée]cal\p{L}*|d[ée]plac\p{L}*|annul\p{L}*|rappel\p{L}*|rendez-vous|rdv|dossier|courses?|demain|prochain\p{L}*|semaine|mois|retard)(?![\p{L}])/iu;
/** « Coche toutes les tâches de PRODEEF », « du bloc PRODEEF », « de la liste PRODEEF ». */
const CHECK_BLOCK =
  /^(?:(?:peux-tu|tu peux|s'il te pla[iî]t)\s+)*(?:coche|cocher|valide|termine)\s+(?:tout|toutes? les t[âa]ches?|tout ce qui (?:est|reste))\s+(?:(?:de|du)\s+(?:la\s+)?(?:liste|todo|bloc|bloque)\s+|(?:de|du|d['’])\s*)(.+?)\s*[.!]?$/i;
const PART_OF_WORD: Record<string, DayPart> = {
  matin: "morning",
  "apres-midi": "afternoon",
  apresmidi: "afternoon",
  soir: "evening",
};
const DONE_ONE =
  /^(?:(?:j'ai|j’ai)\s+(?:fait|termin[ée]|fini)|c'est\s+fait\s+pour|c’est\s+fait\s+pour|coche|cocher)\s+(?:(?:la|le|l'|l’|ma|mon)\s*)?(?:t[âa]che\s+)?(.+?)\s*[.!]?$/i;

/**
 * Cocher. « Coche tout ce qui était à faire avant maintenant » : le serveur calcule la liste
 * (tout ce qui est daté avant maintenant et pas fait) et la rend en UNE carte. « J'ai fait X » :
 * la liste, ou la ligne, qui porte ce nom.
 */
export function parseCheckOrder(
  text: string,
  now: Date,
  timezone: string,
  candidates: Target[],
  bounds: DayPartBounds = DEFAULT_DAY_PART_BOUNDS,
): TargetOrder | null {
  const original = text.trim();
  if (original.length === 0 || original.length > 200 || original.includes("\n")) return null;
  void timezone;

  const period = PERIOD_WORD.exec(original);
  if (
    period?.[1] &&
    ALL_WORD.test(original) &&
    CHECK_VERB.test(original) &&
    !OTHER_ORDER.test(original)
  ) {
    return checkPeriod(period[1], now, timezone, candidates, bounds);
  }

  if (CHECK_ALL.test(original)) {
    const lists = candidates
      .filter(
        (c) =>
          c.type === "list" &&
          !c.series &&
          !c.done &&
          c.startsAt !== null &&
          new Date(c.startsAt).getTime() < now.getTime(),
      )
      .map(toChecked)
      .filter((entry): entry is CheckedList => entry !== null);
    if (lists.length === 0) return null;
    const count = lists.length;
    return {
      type: "check",
      lists,
      message: `Je coche ${count === 1 ? "ce qui était à faire" : `les ${count} choses qui étaient à faire`} avant maintenant.`,
    };
  }

  const block = CHECK_BLOCK.exec(original);
  if (block?.[1]) {
    const list = findTargetToCheck(
      cleanName(block[1]),
      candidates.filter((c) => c.type === "list" && !c.done),
      now,
      timezone,
    );
    const checked = list ? toChecked(list) : null;
    if (list && checked) {
      return {
        type: "check",
        lists: [checked],
        message: `Je coche ce qui reste dans « ${list.title} ».`,
      };
    }
    return null;
  }

  const one = DONE_ONE.exec(original);
  const name = one?.[1] ? cleanName(one[1]) : "";
  if (name.length === 0 || PLURAL.test(name)) return null;
  const list = findTargetToCheck(
    name,
    candidates.filter((c) => c.type === "list" && !c.done),
    now,
    timezone,
  );
  if (list) {
    const checked = toChecked(list);
    if (checked) return { type: "check", lists: [checked], message: `Je coche « ${list.title} ».` };
  }
  // À défaut d'une liste de ce nom : une ligne d'une liste.
  const key = normalize(name);
  for (const candidate of candidates) {
    const line = candidate.tasks.find((task) => !task.done && normalize(task.title) === key);
    if (candidate.type === "list" && !candidate.series && line) {
      return {
        type: "check",
        lists: [
          { listId: candidate.id, title: candidate.title, taskIds: [line.id], wholeList: false },
        ],
        message: `Je coche « ${line.title} ».`,
      };
    }
  }
  return null;
}

/** Ce que le modèle demande de cocher quand il appelle `check_tasks` : le serveur retrouve les tâches. */
export type CheckRequest = {
  period?: "morning" | "afternoon" | "evening" | "today" | "yesterday" | "before_now";
  list?: string;
  task?: string;
};

const PERIOD_PHRASE: Record<NonNullable<CheckRequest["period"]>, string> = {
  morning: "ce matin",
  afternoon: "cet après-midi",
  evening: "ce soir",
  today: "aujourd'hui",
  yesterday: "hier",
  before_now: "",
};

/**
 * Cocher ce que le modèle a compris de la demande (« j'ai fait mon sport », « coche le bloc PRODEEF »,
 * « tout ce matin ») : il dit quoi, le serveur retrouve les tâches et leurs identifiants dans l'agenda,
 * comme pour un ordre qu'il lit lui-même. `null` quand rien ne correspond ou n'est à cocher.
 */
export function resolveCheckRequest(
  request: CheckRequest,
  now: Date,
  timezone: string,
  candidates: Target[],
  bounds: DayPartBounds = DEFAULT_DAY_PART_BOUNDS,
): TargetOrder | null {
  // « Le sport de ce matin » : le moment dit restreint d'abord les candidats, puis le nom les départage.
  if ((request.list || request.task) && request.period && request.period !== "before_now") {
    const inPeriod = checkPeriod(PERIOD_PHRASE[request.period], now, timezone, candidates, bounds);
    const ids = new Set(inPeriod?.type === "check" ? inPeriod.lists.map((l) => l.listId) : []);
    const narrowed = candidates.filter((c) => ids.has(c.id));
    if (narrowed.length > 0) {
      const named = resolveCheckRequest(
        { ...(request.list ? { list: request.list } : { task: request.task as string }) },
        now,
        timezone,
        narrowed,
        bounds,
      );
      if (named) return named;
    }
  }

  if (request.list) {
    const list = findTargetToCheck(
      cleanName(request.list),
      candidates.filter((c) => c.type === "list" && !c.done),
      now,
      timezone,
    );
    const checked = list ? toChecked(list) : null;
    if (list && checked) {
      return {
        type: "check",
        lists: [checked],
        message: `Je coche ce qui reste dans « ${list.title} ».`,
      };
    }
    return null;
  }

  if (request.task) {
    const name = cleanName(request.task);
    const key = normalize(name);
    const lists = candidates.filter((c) => c.type === "list" && !c.series && !c.done);
    // La ligne d'aujourd'hui avant celle d'un autre jour qui porte le même nom.
    const today = toWall(now, timezone);
    const todayKey = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
    const isToday = (c: Target): boolean => {
      if (c.startsAt === null) return false;
      const wall = toWall(new Date(c.startsAt), timezone);
      return Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate()) === todayKey;
    };
    const ordered = [...lists.filter(isToday), ...lists.filter((c) => !isToday(c))];
    for (const candidate of ordered) {
      const line = candidate.tasks.find((task) => !task.done && normalize(task.title) === key);
      if (line) {
        return {
          type: "check",
          lists: [
            { listId: candidate.id, title: candidate.title, taskIds: [line.id], wholeList: false },
          ],
          message: `Je coche « ${line.title} ».`,
        };
      }
    }
    const whole = findTargetToCheck(name, lists, now, timezone);
    const checked = whole ? toChecked(whole) : null;
    if (whole && checked) {
      return { type: "check", lists: [checked], message: `Je coche « ${whole.title} ».` };
    }
    return null;
  }

  if (request.period === "before_now") {
    const lists = candidates
      .filter(
        (c) =>
          c.type === "list" &&
          !c.series &&
          !c.done &&
          c.startsAt !== null &&
          new Date(c.startsAt).getTime() < now.getTime(),
      )
      .map(toChecked)
      .filter((entry): entry is CheckedList => entry !== null);
    if (lists.length === 0) return null;
    return {
      type: "check",
      lists,
      message: `Je coche les ${lists.length} choses qui étaient à faire avant maintenant.`,
    };
  }

  if (request.period) {
    return checkPeriod(PERIOD_PHRASE[request.period], now, timezone, candidates, bounds);
  }
  return null;
}

/**
 * Les choses à faire d'un moment (« ce matin ») ou d'un jour (« aujourd'hui », « hier »), lues sur
 * l'heure du lieu de l'utilisateur. Une liste « Dans la journée » (minuit) n'appartient à aucun
 * moment : seul le jour entier la prend. Rien à cocher : le modèle reprend.
 */
function checkPeriod(
  word: string,
  now: Date,
  timezone: string,
  candidates: Target[],
  bounds: DayPartBounds,
): TargetOrder | null {
  const key = normalize(word)
    .replace(/^(?:ce|cet)\s+/, "")
    .replace(/\s+/g, "-");
  const part = PART_OF_WORD[key] ?? null;
  const yesterday = key === "hier";
  const today = toWall(now, timezone);
  const dayStart = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const wantedDay = yesterday ? dayStart - 86_400_000 : dayStart;

  const lists = candidates
    .filter((c) => c.type === "list" && !c.series && !c.done && c.startsAt !== null)
    .filter((c) => {
      const wall = toWall(new Date(c.startsAt ?? 0), timezone);
      const day = Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate());
      if (day !== wantedDay) return false;
      if (part === null) return true;
      const allDay = wall.getUTCHours() === 0 && wall.getUTCMinutes() === 0;
      return !allDay && dayPartOfHour(wall.getUTCHours(), bounds) === part;
    })
    .map(toChecked)
    .filter((entry): entry is CheckedList => entry !== null);
  if (lists.length === 0) return null;

  const label = part
    ? word
        .replace(/\s+/g, " ")
        .toLowerCase()
        .replace(/^(ce|cet)/, "de $1")
    : yesterday
      ? "d'hier"
      : "d'aujourd'hui";
  const count = lists.length;
  return {
    type: "check",
    lists,
    message: `Je coche ${count === 1 ? "la chose" : `les ${count} choses`} ${label}.`,
  };
}

function toChecked(list: Target): CheckedList | null {
  const open = list.tasks.filter((task) => !task.done);
  if (list.tasks.length === 0)
    return { listId: list.id, title: list.title, taskIds: [], wholeList: true };
  if (open.length === 0) return null;
  return {
    listId: list.id,
    title: list.title,
    taskIds: open.map((task) => task.id),
    wholeList: false,
  };
}
