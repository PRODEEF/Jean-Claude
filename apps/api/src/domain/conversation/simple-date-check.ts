import { readWhen } from "./simple-when.js";

/**
 * Jour et date qui ne concordent pas (« samedi 18 décembre » alors que le 18 est un vendredi) : le
 * serveur ne bâtit aucune carte d'après une date hasardeuse. Il pose une question courte, avec deux
 * réponses d'un appui — la phrase de l'utilisateur déjà corrigée, pour que la réponse soit un ordre
 * complet que les analyseurs savent relire.
 */
export type DateQuestion = {
  question: string;
  /** La phrase de l'utilisateur, une fois avec chacune des deux dates. */
  choices: [string, string];
};

const ORDER_VERB =
  /^(?:peux-tu |pouvez-vous |tu peux |vous pouvez |s'il te pla[iî]t )*(?:pose|pause|poser|ajoute|rajoute|ajouter|mets|mettre|note|noter|cr[ée]e|cr[ée]er|programme|planifie|prends|prendre|cale|caler|r[ée]serve)/i;
/** Le libellé de choix tient dans un bouton : au-delà, mieux vaut laisser le modèle poser la question. */
const MAX_CHOICE = 80;

export function parseDateConflict(text: string, now: Date, timezone: string): DateQuestion | null {
  const original = text.trim();
  if (original.length === 0 || original.length > 200 || original.includes("\n")) return null;
  if (!ORDER_VERB.test(original)) return null;

  // Seule la partie avant « : » dit quand ; après, c'est le titre, mot pour mot.
  const instruction = original.split(":")[0] ?? original;
  const conflict = readWhen(instruction, now, timezone).conflict;
  if (!conflict) return null;

  const [first, second] = conflict.choices;
  const choices: [string, string] = [
    original.replace(conflict.spoken, first),
    original.replace(conflict.spoken, second),
  ];
  if (choices.some((choice) => choice.length > MAX_CHOICE)) return null;

  // « vendredi 18 ou samedi 19 ? » : le mois n'est dit qu'une fois, il est celui de l'utilisateur.
  const sameMonth = first.split(" ")[2] === second.split(" ")[2];
  const short = (label: string) => (sameMonth ? label.split(" ").slice(0, 2).join(" ") : label);
  const question = `${short(first).charAt(0).toUpperCase()}${short(first).slice(1)} ou ${short(second)} ?`;
  return { question, choices };
}
