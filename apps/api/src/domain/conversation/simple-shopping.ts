/**
 * Un ordre d'ajout à une liste (« ajoute du lait et du pain à la liste de courses »), lu par le
 * serveur sans le modèle — même méthode que `simple-add.ts`. Le résultat est une proposition en
 * attente (§12.1) : le serveur décide seulement de ce qu'il propose (ajout à la liste qui existe
 * ou nouvelle liste), l'utilisateur dispose.
 */
export type SimpleShopping = {
  /** Articles, un par ligne, sans article défini (« du lait » → « Lait »). « et » sépare deux articles. */
  items: string[];
  /** Les mêmes lignes sans couper sur « et » : « appeler Paul et Marie » est une seule tâche. */
  looseItems: string[];
  /** Nom de la liste visée quand ce n'est pas la liste de courses (« à la liste Jardin »). */
  listName: string | null;
};

/**
 * Ce que le fil et le compte disent déjà des courses : sans lui, une phrase courte (« ajoute du
 * lait ») pourrait être n'importe quoi ; avec lui, elle ne peut viser que la liste de courses.
 */
export type ShoppingContext = {
  /** Une carte ou une liste d'achats est ouverte dans ce fil : « lait et pain » seul suffit. */
  thread: boolean;
  /** Une liste d'achats non faite existe dans le compte : « ajoute du lait » suffit. */
  exists: boolean;
};

const MAX_ITEMS = 15;

const VERB =
  /^(?:peux-tu |pouvez-vous |tu peux |vous pouvez |s'il te pla[iî]t )*(?:ajoute|rajoute|ajouter|mets|mettre|note|noter|inscris|pose|pause|poser|rentre)\b/i;
/** Les verbes assez sûrs pour valoir « courses » sans destination dite : « note » ou « pose » ne le sont pas. */
const BARE_VERB =
  /^(?:peux-tu |pouvez-vous |tu peux |vous pouvez |s'il te pla[iî]t )*(?:ajoute|rajoute|ajouter|mets|mettre)\b/i;
/** « à la liste de courses », « dans mes courses », « aux achats » : la destination de l'ajout. */
const TARGET =
  /(?<![\p{L}])(?:[àa]|au|aux|dans|sur)\s+(?:(?:la|ma|mes|les|ta|notre|nos)\s+)?(?:(?:petite |grande )?liste\s+(?:de |des |d')?)?(?:courses?|achats?)(?![\p{L}])/iu;
/** « à la liste Jardin » : une liste nommée, qui n'est pas celle des courses. */
const NAMED_TARGET =
  /(?<![\p{L}])(?:[àa]|dans|sur)\s+(?:la|ma|ta|notre)\s+liste\s+(?:de |du |des |d')?(.+?)\s*$/iu;
/** Ce qui sort du cas net : suppression, coche, plusieurs destinations, date. */
const NOT_SIMPLE =
  /(?:supprim|efface|enl[èe]ve|retire|coche|d[ée]coche|rendez-vous|rdv|t[âa]ches?)/i;
/** Politesse en fin de phrase : elle n'est pas un article. */
const POLITE_END =
  /[\s,]*(?:s'il te pla[iî]t|s'il vous pla[iî]t|stp|svp|merci(?: beaucoup)?)\s*[?!.]*\s*$/i;
/** Mots qui trahissent une phrase qui n'est pas une liste d'articles. */
const NOT_AN_ITEM =
  /(?:\d|\b(?:je|tu|il|elle|on|nous|vous|ils|que|qui|quoi|quand|pourquoi|comment|demain|aujourd'hui|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|oui|non|ok|okay|d'accord|parfait|super|bonjour|bonsoir|salut|merci|rappelle|rappel|annule|stop|rien|moi|me)\b)/i;

/** Casse, accents et espaces ignorés : « Café » et « cafe » sont le même article. */
export function foldText(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

function clean(value: string): string {
  return value
    .replace(/[?!.]+\s*$/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s,;:"«“'-]+|[\s,;:"»”'-]+$/g, "")
    .trim();
}

/** « du lait » → « Lait » : la liste écrit l'article, pas la quantité de politesse. */
function toItem(raw: string): string {
  const bare = clean(raw).replace(
    /^(?:(?:du|de la|des|un|une|le|la|les)\s+|(?:de l|d|l)['’])/i,
    "",
  );
  return bare.length === 0 ? "" : bare.charAt(0).toUpperCase() + bare.slice(1);
}

function splitItems(raw: string, splitOnAnd: boolean): string[] {
  const separator = splitOnAnd ? /\s*(?:,|;|\bet\b|\bainsi que\b|\bplus\b)\s*/i : /\s*[,;]\s*/;
  const items = raw
    .replace(/^[\s-]*(?:moi\b)?/i, " ")
    .split(separator)
    .map(toItem)
    .filter((item) => item.length > 0 && item.length <= 80);
  return [...new Set(items)];
}

function result(raw: string, listName: string | null): SimpleShopping | null {
  const items = splitItems(raw, true);
  if (items.length === 0 || items.length > MAX_ITEMS) return null;
  return { items, looseItems: splitItems(raw, false), listName };
}

/** Une forme courte n'est qu'une liste d'articles : deux mots au plus chacun, rien d'une phrase. */
function isPlainItems(raw: string): boolean {
  if (raw.length === 0 || raw.length > 60 || NOT_AN_ITEM.test(raw)) return false;
  const items = splitItems(raw, true);
  return (
    items.length > 0 && items.length <= 5 && items.every((item) => item.split(" ").length <= 2)
  );
}

/**
 * Lit un ordre d'ajout à une liste ; rend `null` pour tout ce qui n'est pas aussi net. Les formes
 * courtes (« ajoute lait », « lait et pain merci ») ne valent que si le contexte dit déjà qu'il
 * s'agit des courses : on ne devine jamais à partir d'une phrase floue.
 */
export function parseSimpleShopping(
  text: string,
  context: ShoppingContext = { thread: false, exists: false },
): SimpleShopping | null {
  const original = text.trim().replace(POLITE_END, "").trim();
  if (original.length === 0 || original.length > 300 || original.includes("\n")) return null;
  if (NOT_SIMPLE.test(original)) return null;

  const verb = VERB.exec(original);
  if (!verb) {
    // « laut et pain merci » : seulement quand les courses sont ouvertes dans ce fil.
    return context.thread && isPlainItems(original) ? result(original, null) : null;
  }

  const target = TARGET.exec(original);
  if (target) {
    // Les articles sont entre le verbe et la destination — ou après « : » quand la destination
    // vient d'abord (« ajoute à la liste de courses : lait, pain »).
    const afterVerb = original.slice(verb[0].length);
    const colon = original.indexOf(":");
    const raw =
      colon >= 0 && colon > target.index
        ? original.slice(colon + 1)
        : afterVerb.slice(0, Math.max(0, target.index - verb[0].length));
    return result(raw, null);
  }

  const named = NAMED_TARGET.exec(original);
  if (named?.[1]) {
    const raw = original.slice(verb[0].length, named.index);
    return result(raw, clean(named[1]));
  }

  // « ajoute lait » : sans destination, seulement si des courses existent déjà.
  if (!(context.thread || context.exists) || !BARE_VERB.test(original)) return null;
  const raw = original.slice(verb[0].length);
  return isPlainItems(clean(raw)) ? result(raw, null) : null;
}
