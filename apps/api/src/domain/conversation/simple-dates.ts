import { clock, readWhen } from "./simple-when.js";
import type { ManyEntry, SimpleMany } from "./simple-many.js";

/**
 * Un même titre posé à plusieurs dates, en journée entière (« pose-moi “SARAH OFF” en journée
 * entière, sans heure ni sous-tâches, les 23, 26, 27, 30 et 31 décembre 2026 »), lu par le serveur :
 * UNE carte, une liste vide par date, à minuit (c'est ce qui dit « sans heure »). Le modèle n'en
 * posait qu'une, à 10h00 (Yann, 22 décembre). Toujours une proposition en attente (§12.1).
 */
const MONTHS = String.raw`(janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[ée]cembre)`;
/** « les 23, 26, 27, 30 et 31 décembre (2026) » : au moins deux jours du même mois. */
const DAYS = new RegExp(
  String.raw`(?:\b(?:les|aux|le)\s+)?((?:\d{1,2}(?:er)?\s*(?:,\s*|\s+et\s+|\s*,\s*et\s+))+\d{1,2}(?:er)?)\s+${MONTHS}(?:\s+(\d{4}))?`,
  "iu",
);
const VERB =
  /^(?:peux-tu |peux tu |pouvez-vous |tu peux |vous pouvez |s'il te pla[iî]t )*(?:pose|pause|poser|ajoute|rajoute|ajouter|mets|mettre|note|noter|cr[ée]e|cr[ée]er|programme|planifie)(?:[- ]moi)?\b/i;
/** Ce qui sort du cas net : une heure, un rythme, un rendez-vous, une suppression. */
const NOT_SIMPLE =
  /(?:tous les|toutes les|chaque|supprim|efface|enl[èe]ve|retire|annule|d[ée]cale|d[ée]place|reporte|coche|rappelle|rappel|rendez-vous|rdv|courses?|achats?|\d\s*h\b|\d\s*:\s*\d)/i;
/** Les précisions qui disent « une journée entière, rien dedans » : elles ne font pas partie du titre. */
const NOISE = [
  /\ben\s+journ[ée]e\s+enti[èe]re\b/gi,
  /\btoute\s+la\s+journ[ée]e\b/gi,
  /\b(?:sans|ni)\s+(?:les\s+)?(?:heures?|(?:sous[- ]?)?t[âa]ches?|rien)\b/gi,
];
const MAX_DATES = 10;

function clean(value: string): string {
  return value
    .replace(/[?!.]+\s*$/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s,;:"«“”'’-]+|[\s,;:"»”“'’-]+$/g, "")
    .trim();
}

export function parseSimpleDates(text: string, now: Date, timezone: string): SimpleMany | null {
  const original = text.trim();
  if (original.length === 0 || original.length > 300 || original.includes("\n")) return null;
  if (!VERB.test(original) || NOT_SIMPLE.test(original)) return null;

  const found = DAYS.exec(original);
  if (!found?.[1] || !found[2]) return null;
  const days = found[1].match(/\d{1,2}/g)?.map(Number) ?? [];
  if (days.length < 2 || days.length > MAX_DATES) return null;
  const month = found[2];

  // Un titre est ce qui reste une fois ôtés le verbe, les dates et les précisions de journée entière.
  let rest = original.replace(VERB, " ").replace(found[0], " ");
  for (const noise of NOISE) rest = rest.replace(noise, " ");
  rest = rest.replace(/[“”«»"]/g, " ").replace(/\s*,\s*(?=,|$)/g, " ");
  const title = clean(rest.replace(/^\s*(?:une?\s+|des\s+|la\s+|le\s+)/i, ""));
  if (title.length === 0 || title.length > 80 || title.split(" ").length > 8) return null;

  const entries: ManyEntry[] = [];
  const seen = new Set<string>();
  for (const day of days) {
    const when = readWhen(`le ${day} ${month} à 0h00`, now, timezone);
    // « 31 avril » n'existe pas, un jour cité deux fois n'est posé qu'une fois : au moindre doute, le modèle.
    if (when.conflict || when.implicit || seen.has(when.local)) return null;
    const month2 = Number(when.local.slice(5, 7));
    const spokenDay = Number(when.local.slice(8, 10));
    if (spokenDay !== day || !Number.isFinite(month2)) return null;
    seen.add(when.local);
    entries.push({
      title: title.charAt(0).toUpperCase() + title.slice(1),
      startsAt: when.local,
      dueAt: when.at,
      dueTime: "00:00",
      dayLabel: when.dayLabel,
      clock: clock(0, 0),
    });
  }
  // L'année dite doit être celle que les dates retombent : « 2026 » dit, les dates en 2027 : doute.
  if (found[3] && !entries.every((entry) => entry.startsAt.startsWith(found[3] ?? ""))) return null;

  const spoken = `${days.slice(0, -1).join(", ")} et ${days[days.length - 1]} ${month.toLowerCase()}`;
  return {
    kind: "tasks",
    entries,
    message: `Je te pose « ${entries[0]?.title ?? title} » les ${spoken}, en journée entière.`,
  };
}
