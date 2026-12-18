/**
 * Un ordre d'ouvrir ou de fermer le volet « Calendrier – Todo », lu par le serveur.
 *
 * Yann (17 décembre) : « ouvre-moi le volet calendrier todo », « ferme-le », « ouvre le calendrier
 * et note-moi un rdv demain à 10h ». Ouvrir ou fermer un volet ne change aucune donnée : l'ordre
 * s'exécute tout de suite, sans carte à valider (le §12.1 vise les actions sur les données).
 */
export type Navigation = {
  action: "open" | "close";
  /** La phrase courte qui répond. */
  message: string;
  /** Ce qui suit l'ordre d'ouvrir (« et note-moi un rdv… ») ; `null` quand l'ordre est seul. */
  rest: string | null;
};

const POLITE = String.raw`(?:(?:peux-tu|peux tu|pouvez-vous|tu peux|vous pouvez|s'il te pla[iî]t|stp|svp|merci)[ ,]+)*`;
const PRONOUN = String.raw`(?:[- ]moi|[- ]le|[- ]la|[- ]l')?`;
const TARGET = String.raw`(?:(?:le |la |l'|mon |ma |les |ce |cette |un )?(?:volet|panneau)?(?: de| du| d')?\s*(?:(?:le |la |l')?(?:calendrier|agenda|todo|to-do|todoliste)\b[ -]*)*(?:(?:à|a|de|sur la) droite\b)?)`;

const OPEN = new RegExp(
  String.raw`^${POLITE}(?:ouvre|ouvrir|rouvre|rouvrir|affiche|afficher|montre|montrer)${PRONOUN}\s*${TARGET}\s*(.*)$`,
  "i",
);
const CLOSE = new RegExp(
  String.raw`^${POLITE}(?:ferme|fermer|cache|cacher|masque|masquer)${PRONOUN}\s*${TARGET}\s*[.!]*$`,
  "i",
);

/** Mots qui disent « le volet » : sans eux, « ouvre la porte » n'est pas un ordre pour l'app. */
const MENTIONS_PANE =
  /\b(?:volet|panneau|calendrier|agenda|todo|to-do|todoliste)\b|^\s*(?:rouvre|ouvre|ferme)[- ]le\s*[.!]*\s*$/i;

/** « Je veux le volet ouvert à droite », « le volet n'est pas ouvert » : un ordre dit en souhait. */
const OPEN_WISH =
  /(?:je veux|je voudrais|il faut|mets|garde|laisse)[^.?!]{0,40}\bvolet\b[^.?!]{0,30}\bouvert|\bvolet\b[^.?!]{0,20}(?:n'est|est)\s+pas\s+ouvert/i;

/** Le début de la suite d'un ordre composé : « et note-moi… », « puis pose… », « , ajoute… ». */
const CONTINUATION = /^(?:[,;]\s*|\s+)?(?:et|puis|ensuite|et puis)?\s*[,;]?\s*/i;

/**
 * Réponse à un ordre d'ouvrir le volet, avec un lien de secours : si l'ouverture automatique n'a pas
 * lieu (page pas rechargée, événement perdu), « Voir le calendrier » ouvre le volet d'un appui.
 */
const OPENED = "Voilà. [Voir le calendrier](/calendar?view=todo)";

/** « Ok merci », « alors », « super » devant un ordre : de la politesse, pas du contenu. */
const FILLER_LEAD =
  /^(?:(?:ok|okay|oui|bon|alors|super|parfait|d'accord|merci|et|maintenant|euh)[\s,.!:;-]+)+/i;
/** « svp », « merci », « s'il te plaît » derrière un ordre. */
const FILLER_TAIL = /[\s,.!?]*(?:(?:merci|svp|stp|s'il (?:te|vous) pla[iî]t|please)[\s,.!?]*)+$/i;

export function parseNavigation(text: string): Navigation | null {
  // Yann, 18 décembre : « Ok merci ouvre moi le calendrier svp » et « ouvre le volet calendrier merci »
  // n'étaient pas reconnus, et le modèle répondait « je ne peux pas ».
  const original = text.trim().replace(FILLER_LEAD, "").replace(FILLER_TAIL, "").trim();
  if (original.length === 0 || original.length > 200 || original.includes("\n")) return null;
  if (!MENTIONS_PANE.test(original)) return null;

  if (CLOSE.test(original)) {
    return { action: "close", message: "C'est fermé.", rest: null };
  }

  if (OPEN_WISH.test(original)) return { action: "open", message: OPENED, rest: null };

  const open = OPEN.exec(original);
  if (!open) return null;

  const tail = (open[1] ?? "")
    .replace(/^\s*(?:(?:à|a|de|sur la) )?droite\b/i, "")
    .replace(CONTINUATION, "")
    .replace(/[?.!\s]+$/g, "")
    .trim();
  return { action: "open", message: OPENED, rest: tail.length > 0 ? tail : null };
}
