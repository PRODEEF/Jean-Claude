import { clock, readWhen } from "./simple-when.js";

/**
 * Un ordre de rendez-vous net (« pose-moi un rendez-vous jeudi à 15h : dentiste »), lu par le
 * serveur sans le modèle — même méthode que `simple-add.ts` : le serveur décide, le modèle ne sert
 * qu'au flou. Le résultat est une proposition en attente (§12.1), jamais un rendez-vous posé.
 */
export type SimpleEvent = {
  title: string;
  /** Début en heure locale sans fuseau, « 2026-12-17T15:00 » : la forme que l'outil d'agenda demande. */
  startsAt: string;
  durationMinutes: number;
  /** L'adresse dite dans la phrase (« 12 rue Victor Hugo »), jamais devinée ; absente sinon. */
  location?: string;
  message: string;
};

/** Durée par défaut d'un rendez-vous ordinaire : l'utilisateur la règle dans la carte s'il veut. */
const DEFAULT_DURATION_MINUTES = 60;

/** Ce qui sort du cas net : séries, suppression ou déplacement, plusieurs rendez-vous d'un coup. */
const NOT_SIMPLE =
  /(?:tous les|toutes les|chaque|chaques|supprim|efface|enl[èe]ve|retire|annule|d[ée]cale|d[ée]place|reporte|modifie|renomme|coche|rappelle|rappel|courses?|achats?)/i;

const VERB =
  /^(?:peux-tu |pouvez-vous |tu peux |vous pouvez |s'il te pla[iî]t )*(?:pose|pause|poses|poser|ajoute|rajoute|ajouter|mets|mettre|note|noter|cr[ée]e|cr[ée]er|programme|planifie|prends|prendre|cale|caler|r[ée]serve)/i;
const OBJECT = /\b(?:rendez[- ]?vous|rdv|rv)\b/i;

function clean(value: string): string {
  return value
    .replace(/[?!.]+\s*$/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s,;:"«“'-]+|[\s,;:"»”'-]+$/g, "")
    .trim();
}

/** « chez le dentiste » → « Dentiste » : le titre d'un rendez-vous dit avec qui ou pour quoi. */
function capitalize(value: string): string {
  return value.length === 0 ? value : value.charAt(0).toUpperCase() + value.slice(1);
}

function findTitle(original: string, removed: string[]): string {
  const colon = original.indexOf(":");
  if (colon >= 0) return clean(original.slice(colon + 1));

  const quoted = /["«“]\s*([^"»”]+?)\s*["»”]/.exec(original);
  if (quoted?.[1]) return clean(quoted[1]);

  let rest = original;
  for (const part of removed) rest = rest.replace(part, " ");
  rest = rest
    .replace(VERB, " ")
    .replace(
      /^\s*(?:[- ]?moi\b|me\b)?\s*(?:(?:une|un)\s+(?:autre\s+)?|le\s+|ce\s+)?(?:rendez[- ]?vous|rdv|rv)\b/i,
      " ",
    )
    .replace(/\b(?:s'il te pla[iî]t|stp|svp)\b/gi, " ")
    .replace(/^\s*(?:chez (?:le |la |l')?|avec (?:le |la |l')?|pour (?:le |la |l')?|de |d')/i, " ");
  return capitalize(clean(rest));
}

/**
 * Une adresse postale dite dans le titre : un numéro, puis un type de voie. Le numéro est exigé :
 * « rue » seul ou « place du marché » pourraient faire partie du nom d'un rendez-vous.
 */
const ADDRESS =
  /(?:[,;]\s*|\s+(?:au|à|aux|situé(?:e)? au)\s+|\s+)(\d{1,4}(?:\s*(?:bis|ter))?,?\s+(?:rue|avenue|av\.?|boulevard|bd|place|chemin|impasse|all[ée]e|quai|cours|route|passage|square|rond-point)\b.*)$/i;

/** Sépare « Dentiste, 12 rue Victor Hugo » en un titre et un lieu ; sans adresse, rien ne change. */
function splitLocation(title: string): { title: string; location?: string } {
  const match = ADDRESS.exec(title);
  const location = match?.[1] ? clean(match[1]) : "";
  if (!match || location.length === 0 || location.length > 200) return { title };
  const head = clean(title.slice(0, match.index));
  // Une adresse seule n'est pas un titre : elle reste le titre, comme avant.
  return head.length === 0 ? { title } : { title: head, location };
}

/**
 * Lit un ordre de rendez-vous : un verbe, « rendez-vous » (ou « rdv »), un jour et/ou une heure, un
 * titre après « : » ou le reste de la phrase. Rend `null` dès que la phrase sort du cas net.
 */
export function parseSimpleEvent(text: string, now: Date, timezone: string): SimpleEvent | null {
  const original = text.trim();
  if (original.length === 0 || original.length > 200 || original.includes("\n")) return null;

  const instruction = original.split(":")[0] ?? original;
  if (!VERB.test(instruction.trim()) || !OBJECT.test(instruction)) return null;
  if (NOT_SIMPLE.test(instruction)) return null;

  const when = readWhen(instruction, now, timezone);
  // Jour et date qui se contredisent : pas de carte hasardeuse, `simple-date-check.ts` pose la question.
  if (when.conflict) return null;
  const { title, location } = splitLocation(findTitle(original, when.matches) || "Rendez-vous");
  if (title.length > 120) return null;
  // Un jour ou une heure dans le titre : deux rendez-vous dans la phrase, c'est au modèle de les séparer.
  if (!readWhen(title, now, timezone).implicit) return null;

  const announced = when.implicit
    ? `Je te le pose maintenant, à ${clock(when.hour, when.minute)}.`
    : `Je te le pose ${when.dayLabel} à ${clock(when.hour, when.minute)}.`;

  return {
    title,
    startsAt: when.local,
    durationMinutes: DEFAULT_DURATION_MINUTES,
    ...(location ? { location } : {}),
    message: announced,
  };
}
