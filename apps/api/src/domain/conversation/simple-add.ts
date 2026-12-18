import { clock, pad, readWhen } from "./simple-when.js";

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

/**
 * Tout ce que l'analyseur ne sait pas traiter : il rend alors la main au modèle. Mieux vaut un
 * refus de comprendre qu'une carte fausse.
 */
const NOT_SIMPLE =
  /(?:tous les|toutes les|chaque|chaques|supprim|efface|enl[èe]ve|retire|coche|d[ée]coche|d[ée]cale|d[ée]place|reporte|annule|modifie|renomme|rendez-vous|rdv|r[ée]union|courses?|achats?)/i;

const VERB =
  /^(?:peux-tu |pouvez-vous |tu peux |vous pouvez |s'il te pla[iî]t )*(?:pose|pause|poses|poser|ajoute|rajoute|ajouter|mets|mettre|note|noter|cr[ée]e|cr[ée]er|programme)/i;
const OBJECT = /\b(?:t[âa]ches?|todo|todoliste)\b/i;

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

  // Seule la partie avant « : » dit quand ; après, c'est le titre, mot pour mot.
  const when = readWhen(instruction, now, timezone);
  // Jour et date qui se contredisent : pas de carte hasardeuse, `simple-date-check.ts` pose la question.
  if (when.conflict) return null;
  const title = findTitle(original, when.matches);
  if (title.length === 0 || title.length > 120) return null;

  const announced = when.implicit
    ? `Je te la pose maintenant, à ${clock(when.hour, when.minute)}. Je la laisse à cette heure-ci ?`
    : `Je te la pose ${when.dayLabel} à ${clock(when.hour, when.minute)}.`;

  return {
    title,
    dueAt: when.at,
    dueTime: `${pad(when.hour)}:${pad(when.minute)}`,
    message: announced,
  };
}
