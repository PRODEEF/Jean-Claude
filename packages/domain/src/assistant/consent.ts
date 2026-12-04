/**
 * Mots d'accord : un message qui n'en contient que ceux-ci, plus des mots de
 * politesse, valide la carte en attente sans repasser par le modèle. Yann, 2 décembre :
 * « Oui » puis « Parfait merci vous pouvez valider » étaient renvoyés au modèle, qui
 * refaisait la proposition au lieu de la valider.
 */
const CONSENT_WORDS = new Set(
  [
    "oui",
    "ouais",
    "ok",
    "okay",
    "dac",
    "accord",
    "go",
    "valide",
    "valider",
    "validez",
    "validé",
    "bon",
    "parfait",
    "top",
    "nickel",
    "yes",
    "super",
    "impeccable",
    "genial",
    "banco",
    "ajoute",
    "ajouter",
    "ajoutez",
    "enregistre",
    "enregistrer",
    "enregistrez",
    "vas",
    "allez",
    "allons",
  ].map(normalize),
);

/** Mots qui accompagnent un accord sans rien y ajouter. */
const FILLER_WORDS = new Set(
  [
    "merci",
    "beaucoup",
    "vous",
    "tu",
    "pouvez",
    "peux",
    "pourriez",
    "pourrais",
    "je",
    "j",
    "te",
    "la",
    "le",
    "les",
    "l",
    "c",
    "est",
    "s",
    "il",
    "plait",
    "stp",
    "svp",
    "bien",
    "tout",
    "carte",
    "liste",
    "proposition",
    "ca",
    "cela",
    "alors",
    "donc",
    "y",
    "d",
    "moi",
    "en",
    "effet",
    "ah",
    "eh",
    "bah",
    "ben",
    "tres",
    "oh",
    "cool",
  ].map(normalize),
);

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/**
 * Vrai si le message ne fait que dire oui : « Oui », « Parfait merci vous pouvez
 * valider », « Ok vas-y ». Faux dès qu'il porte autre chose — « Oui mais à 11h »,
 * « ok pour jeudi » — qui doit aller au modèle.
 */
export function isPlainConsent(text: string): boolean {
  const words = normalize(text)
    .split(/[^a-z]+/)
    .filter((word) => word.length > 0);
  if (!words.some((word) => CONSENT_WORDS.has(word))) return false;
  return words.every((word) => CONSENT_WORDS.has(word) || FILLER_WORDS.has(word));
}
