import { clock, pad, readWhen } from "./simple-when.js";

/**
 * Plusieurs rendez-vous ou tâches dans une phrase (« dentiste jeudi 15h et coiffeur vendredi 10h »),
 * lus par le serveur : UNE carte, une entrée par élément. Le modèle n'en posait parfois qu'un
 * (y-suggest-events-bug) ; compter les éléments n'a pas à dépendre de son humeur. Toujours une
 * proposition en attente (§12.1).
 */
export type SimpleMany = {
  kind: "events" | "tasks";
  entries: ManyEntry[];
  message: string;
};

export type ManyEntry = {
  title: string;
  /** Début en heure locale sans fuseau, « 2026-12-17T15:00 » (rendez-vous). */
  startsAt: string;
  /** Instant UTC (tâche) et heure murale « HH:mm ». */
  dueAt: string;
  dueTime: string;
  dayLabel: string;
  clock: string;
};

const MAX_ENTRIES = 5;
/** Durée par défaut d'un rendez-vous ordinaire : l'utilisateur la règle dans la carte s'il veut. */
export const MANY_DURATION_MINUTES = 60;

const VERB =
  /^(?:peux-tu |pouvez-vous |tu peux |vous pouvez |s'il te pla[iî]t )*(?:pose|pause|poses|poser|ajoute|rajoute|ajouter|mets|mettre|note|noter|cr[ée]e|cr[ée]er|programme|planifie|prends|prendre|cale|caler|r[ée]serve)/i;
const NOT_SIMPLE =
  /(?:tous les|toutes les|chaque|chaques|supprim|efface|enl[èe]ve|retire|annule|d[ée]cale|d[ée]place|reporte|modifie|renomme|coche|rappelle|rappel|courses?|achats?)/i;
/** Une phrase qui raconte plutôt qu'elle n'ordonne. */
const STATEMENT =
  /(?:^|\s)(?:je|j'|tu|il|elle|on|nous|vous|ils|elles|c'est|est|sont|suis|ai|as|avons|avez|ont)\b/i;
const TASK_WORD = /\bt[âa]ches?\b/i;
/** Entre deux éléments : « et », « puis », « ensuite », une virgule ou un point-virgule. */
const SEPARATOR = /\s*(?:,|;|\bet\b|\bpuis\b|\bensuite\b)\s*/i;

function clean(value: string): string {
  return value
    .replace(/[?!.]+\s*$/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s,;:"«“'-]+|[\s,;:"»”'-]+$/g, "")
    .trim();
}

/** Ce qui reste d'un morceau une fois retirés le verbe, « un autre », l'article et le quand : le titre. */
function titleOf(segment: string, removed: string[], first: boolean): string {
  let rest = segment;
  for (const part of removed) rest = rest.replace(part, " ");
  if (first) rest = rest.replace(VERB, " ");
  rest = rest
    .replace(/^\s*(?:[- ]?moi\b|me\b)?\s*/i, "")
    .replace(
      /^(?:(?:une|un)\s+(?:autre\s+)?|encore\s+)?(?:rendez[- ]?vous|rdv|rv|t[âa]che)\b/i,
      " ",
    )
    .replace(/^\s*(?:un autre|une autre|le|la|l'|un|une|ce)\s+/i, "")
    .replace(/\b(?:s'il te pla[iî]t|stp|svp)\b/gi, " ")
    .replace(/^\s*(?:chez (?:le |la |l')?|avec (?:le |la |l')?|pour (?:le |la |l')?|de |d')/i, " ");
  const title = clean(rest);
  return title.length === 0 ? "" : title.charAt(0).toUpperCase() + title.slice(1);
}

/**
 * Lit « A jeudi 15h et B vendredi 10h » : au moins deux morceaux, chacun avec son jour ou son heure
 * et son titre. Un morceau sans jour reprend celui du précédent (« dentiste jeudi 15h et coiffeur
 * 16h »). Tout doute — un morceau sans quand, sans titre, un jour et une date qui se contredisent —
 * rend `null` : c'est le modèle qui répond.
 */
export function parseSimpleMany(text: string, now: Date, timezone: string): SimpleMany | null {
  const original = text.trim();
  if (original.length === 0 || original.length > 200 || original.includes("\n")) return null;
  if (NOT_SIMPLE.test(original)) return null;
  // Sans verbe (« dentiste jeudi 15h et coiffeur vendredi 10h »), seule une énumération sèche vaut
  // ordre : une question ou une phrase qui raconte (« j'ai… », « c'est… ») n'est pas à poser.
  const bare = !VERB.test(original);
  if (bare && (original.includes("?") || original.includes(":") || STATEMENT.test(original))) {
    return null;
  }

  // « pose-moi un rendez-vous jeudi à 15h : dentiste et un autre vendredi à 10h : coiffeur » : le
  // quand est avant le « : » de chaque morceau, le titre après.
  const segments = original.split(SEPARATOR).filter((part) => part.trim().length > 0);
  if (segments.length < 2 || segments.length > MAX_ENTRIES) return null;
  const kind = TASK_WORD.test(original) ? "tasks" : "events";
  if (original.includes(":")) return readColonForm(segments, kind, now, timezone);

  const entries: ManyEntry[] = [];
  let inheritedDay = "";
  for (const [index, segment] of segments.entries()) {
    const read = readSegment(segment, index === 0, bare ? "" : inheritedDay, now, timezone);
    if (!read) return null;
    entries.push(read.entry);
    inheritedDay = read.dayWord || inheritedDay;
  }
  return finish(kind, entries);
}

function readColonForm(
  segments: string[],
  kind: "events" | "tasks",
  now: Date,
  timezone: string,
): SimpleMany | null {
  const entries: ManyEntry[] = [];
  for (const segment of segments) {
    const colon = segment.indexOf(":");
    if (colon < 0) return null;
    const when = readWhen(segment.slice(0, colon), now, timezone);
    const title = clean(segment.slice(colon + 1));
    if (when.implicit || when.conflict || title.length === 0 || title.length > 120) return null;
    if (!readWhen(title, now, timezone).implicit) return null;
    entries.push(entryOf(title.charAt(0).toUpperCase() + title.slice(1), when));
  }
  return finish(kind, entries);
}

function readSegment(
  segment: string,
  first: boolean,
  inheritedDay: string,
  now: Date,
  timezone: string,
): { entry: ManyEntry; dayWord: string } | null {
  const alone = readWhen(segment, now, timezone);
  if (alone.conflict) return null;
  // Un morceau qui ne dit que l'heure reprend le jour du précédent ; sans rien, il n'est pas lisible.
  const hasDay = alone.matches.some((match) => !/\d\s*h|heures?/i.test(match));
  const when =
    !hasDay && inheritedDay && alone.timeExplicit
      ? readWhen(`${segment} ${inheritedDay}`, now, timezone)
      : alone;
  if (when.implicit || !when.timeExplicit) return null;
  // Sans verbe, chaque morceau dit son jour lui-même : rien n'est repris du précédent.
  if (!hasDay && !inheritedDay) return null;
  const title = titleOf(segment, alone.matches, first);
  if (title.length === 0 || title.length > 120) return null;
  const dayWord =
    alone.matches.find((match) => !/\d\s*h|heures?|matin|soir|midi/i.test(match)) ?? "";
  return { entry: entryOf(title, when), dayWord };
}

function entryOf(title: string, when: ReturnType<typeof readWhen>): ManyEntry {
  return {
    title,
    startsAt: when.local,
    dueAt: when.at,
    dueTime: `${pad(when.hour)}:${pad(when.minute)}`,
    dayLabel: when.dayLabel,
    clock: clock(when.hour, when.minute),
  };
}

function finish(kind: "events" | "tasks", entries: ManyEntry[]): SimpleMany {
  const said = entries.map(
    (entry) => `${entry.title.toLowerCase()} ${entry.dayLabel} à ${entry.clock}`,
  );
  const last = said[said.length - 1];
  const list = said.length === 1 ? (last ?? "") : `${said.slice(0, -1).join(", ")} et ${last}`;
  return { kind, entries, message: `Je te pose ${list}.` };
}
