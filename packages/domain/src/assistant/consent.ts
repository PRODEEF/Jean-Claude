/**
 * Réponses qui valent « oui » à une proposition en attente (Yann, 2 décembre : « si je
 * dis oui, cela doit faire office de validation »). Un « oui » tapé ou dicté valide la
 * carte comme le bouton Valider, sans repasser par le modèle — qui, relancé, refaisait
 * la proposition et réécrivait les lignes.
 *
 * Liste fermée et courte : seule une réponse qui ne dit rien d'autre que l'accord est
 * reconnue. « Oui mais à 11h » n'en est pas une, elle part au modèle.
 */
const CONSENTS = new Set([
  "oui",
  "ouais",
  "ok",
  "okay",
  "dac",
  "d accord",
  "go",
  "vas y",
  "valide",
  "je valide",
  "c est bon",
  "parfait",
  "top",
  "nickel",
  "yes",
  "oui vas y",
  "oui go",
  "oui c est bon",
  "oui parfait",
  "oui merci",
  "ok merci",
  "parfait merci",
  "oui valide",
  "ok valide",
]);

/** Vrai quand le message ne dit que « oui » (ou l'une de ses variantes). */
export function isPlainConsent(text: string): boolean {
  const normalized = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z]+/g, " ")
    .trim();
  return normalized.length > 0 && CONSENTS.has(normalized);
}
