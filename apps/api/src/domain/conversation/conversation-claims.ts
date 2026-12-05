/**
 * Le texte dit-il qu'une tâche, un rendez-vous ou une liste vient d'être ajouté, noté ou posé ?
 *
 * Retour de Yann, 5 décembre : après « oui » tapé dans le fil, le modèle répondait « Voici la
 * tâche ajoutée à ton agenda… » alors que la carte attendait encore son geste, et que rien
 * n'était créé. L'assistant propose, il n'exécute pas (§12.1) : une phrase qui dit le contraire
 * est fausse, et c'est elle qui faisait croire à l'utilisateur que c'était fait.
 *
 * Seules les formulations d'une chose faite comptent : « je l'ajouterai dès que tu valides » ou
 * « tu veux que je la note ? » sont des promesses ou des questions légitimes.
 */
// `\b` ne voit pas « é » comme une lettre : « noté » n'aurait jamais fini sur une limite de mot.
const START = String.raw`(?<![\p{L}])`;
const END = String.raw`(?![\p{L}])`;
const DONE_VERB = String.raw`(?:ajout|not|pos|cré|enregistr|planifi|programm|inscrit|mis)[ée]e?s?`;
const THING = String.raw`(?:t[âa]ches?|rendez-vous|rdv|listes?|événements?|evenements?|todo)`;

const CLAIMS_DONE = [
  // « la tâche ajoutée », « le rendez-vous est noté », « liste créée »
  new RegExp(String.raw`${START}${THING}${END}[^.!?\n]{0,50}${START}${DONE_VERB}${END}`, "iu"),
  // « ajoutée à ton agenda », « noté dans ton calendrier »
  new RegExp(
    String.raw`${START}${DONE_VERB}${END}[^.!?\n]{0,40}${START}(?:agenda|calendrier)${END}`,
    "iu",
  ),
  // « je l'ai ajoutée », « j'ai noté », « je viens de poser », « c'est fait »
  new RegExp(
    String.raw`${START}(?:je (?:l'ai|te l'ai|viens de)|j'ai)\s+(?:ajout|not|pos|cré|enregistr)|${START}c'est (?:fait|ajouté|noté|posé|enregistré)`,
    "iu",
  ),
];

/** Une question n'affirme rien : « Je te pose la tâche demain à 12h ? » reste une proposition. */
function isQuestion(text: string): boolean {
  return text.trim().endsWith("?");
}

export function claimsCreated(text: string): boolean {
  if (isQuestion(text)) return false;
  return CLAIMS_DONE.some((pattern) => pattern.test(text));
}

/**
 * Ce que le serveur dit à la place quand le modèle affirme avoir créé ce qui attend encore un
 * geste : vrai, court, et qui dit quoi faire.
 */
export const PENDING_REMINDER =
  "Ce n'est pas encore enregistré : la proposition attend ton geste. Touche le bouton de la carte pour l'enregistrer, ou dis-moi ce qu'il faut changer.";
