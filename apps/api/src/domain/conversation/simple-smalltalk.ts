/**
 * Un mot de politesse ou un essai, que le serveur accuse en une ligne, sans appeler le modèle.
 *
 * Yann (13 décembre) : « un message de test déclenche de longs échanges, des questions et des
 * explications ; il faut être beaucoup plus concis et réactif », comme une messagerie. « Test »,
 * « bonjour », « merci » n'appellent rien : la réponse est immédiate et ne coûte ni les ~13 500
 * jetons de la consigne ni l'attente d'un modèle.
 *
 * Seul le message entier compte : « merci, et ajoute du lait à la liste » n'est pas un simple
 * merci, il continue vers le modèle.
 */
const THANKS =
  /^(?:(?:ok|super|top|parfait|genial|nickel|d accord)[ ,]+)?(?:merci|mille mercis|merci beaucoup|merci bien|merci infiniment)(?: (?:beaucoup|bien|a toi|jean claude))?$/;
const TEST = /^(?:test|essai|test test|test ok|tester|1 2 3|un deux trois|ping)$/;

/** Sans accents ni majuscules ni ponctuation de fin : « Test ! » et « test » sont le même message. */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’]/g, " ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** La réponse d'une ligne, ou `null` quand le message demande autre chose qu'un accusé. */
export function parseSmallTalk(text: string): string | null {
  if (text.length > 60) return null;
  const message = normalize(text);
  if (message === "") return null;
  if (TEST.test(message)) return "Je suis là.";
  if (THANKS.test(message)) return "Avec plaisir.";
  return null;
}
