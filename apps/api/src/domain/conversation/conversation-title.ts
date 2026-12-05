/**
 * Consigne de l'appel qui nomme une conversation neuve.
 *
 * C'est un appel à part, lancé en même temps que la réponse : demander le titre au modèle
 * principal l'amenait à n'appeler que l'outil de titre, sans un mot, ce qui obligeait le
 * serveur à le rappeler pour obtenir la réponse (deux appels, 11 000 jetons chacun, avant
 * le moindre mot — Yann, 5 décembre). Ici l'appel ne voit que le premier message.
 */
export const TITLE_INSTRUCTION = [
  "Donne un titre court (2 à 6 mots), en français, à une conversation qui commence par",
  "le message de l'utilisateur ci-dessous. Réponds par le titre seul : sans guillemets,",
  "sans point final, sans phrase d'introduction.",
].join(" ");

/** Au-delà, un titre ne tient plus dans la barre latérale. */
const MAX_TITLE_LENGTH = 60;

/** Ce qu'on garde du premier message pour le nommer : le début suffit, et l'appel reste bref. */
export const MAX_TITLE_SOURCE_LENGTH = 500;

/**
 * Le titre tel que le modèle l'a écrit, ramené à un libellé propre : première ligne,
 * sans guillemets ni préfixe « Titre : », sans ponctuation finale, borné.
 *
 * Vide ou inutilisable (`null`), le fil garde son titre par défaut : un mauvais titre est
 * pire que pas de titre, il se retrouve dans la barre latérale.
 */
export function cleanConversationTitle(raw: string): string | null {
  const firstLine = raw.trim().split(/\r?\n/)[0] ?? "";
  const cleaned = firstLine
    .replace(/^(titre|title)\s*:\s*/i, "")
    .replace(/^[\s"'«»“”*#`-]+|[\s"'«»“”*`.!?:;,]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length === 0) return null;
  if (cleaned.length <= MAX_TITLE_LENGTH) return cleaned;

  // Coupé sur un mot entier : « Organiser le jardin au print » se lit comme une erreur.
  const cut = cleaned.slice(0, MAX_TITLE_LENGTH);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 20 ? cut.slice(0, lastSpace) : cut).trim();
}
