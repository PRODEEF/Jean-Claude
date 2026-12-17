/**
 * Un ordre d'ajout à la liste de courses (« ajoute du lait et du pain à la liste de courses »), lu
 * par le serveur sans le modèle — même méthode que `simple-add.ts`. Le résultat est une proposition
 * en attente (§12.1) : le serveur décide seulement de ce qu'il propose (ajout à la liste qui existe
 * ou nouvelle liste), l'utilisateur dispose.
 */
export type SimpleShopping = {
  /** Articles, un par ligne, sans article défini (« du lait » → « Lait »). */
  items: string[];
};

const MAX_ITEMS = 15;

const VERB =
  /^(?:peux-tu |pouvez-vous |tu peux |vous pouvez |s'il te pla[iî]t )*(?:ajoute|rajoute|ajouter|mets|mettre|note|noter|inscris|pose|pause|poser|rentre)\b/i;
/** « à la liste de courses », « dans mes courses », « aux achats » : la destination de l'ajout. */
const TARGET =
  /(?<![\p{L}])(?:[àa]|au|aux|dans|sur)\s+(?:(?:la|ma|mes|les|ta|notre|nos)\s+)?(?:(?:petite |grande )?liste\s+(?:de |des |d')?)?(?:courses?|achats?)(?![\p{L}])/iu;
/** Ce qui sort du cas net : suppression, coche, plusieurs destinations, date. */
const NOT_SIMPLE =
  /(?:supprim|efface|enl[èe]ve|retire|coche|d[ée]coche|rendez-vous|rdv|t[âa]ches?)/i;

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

/** Lit un ordre d'ajout de courses ; rend `null` pour tout ce qui n'est pas aussi net. */
export function parseSimpleShopping(text: string): SimpleShopping | null {
  const original = text.trim();
  if (original.length === 0 || original.length > 300 || original.includes("\n")) return null;
  if (NOT_SIMPLE.test(original)) return null;
  if (!VERB.test(original)) return null;

  const target = TARGET.exec(original);
  if (!target) return null;

  // Les articles sont entre le verbe et la destination — ou après « : » quand la destination
  // vient d'abord (« ajoute à la liste de courses : lait, pain »).
  const verb = VERB.exec(original);
  const afterVerb = original.slice(verb?.[0].length ?? 0);
  const colon = original.indexOf(":");
  const raw =
    colon >= 0 && colon > target.index
      ? original.slice(colon + 1)
      : afterVerb.slice(0, Math.max(0, target.index - (verb?.[0].length ?? 0)));

  const items = raw
    .replace(/^[\s-]*(?:moi\b)?/i, " ")
    .split(/\s*(?:,|;|\bet\b|\bainsi que\b|\bplus\b)\s*/i)
    .map(toItem)
    .filter((item) => item.length > 0 && item.length <= 80);
  if (items.length === 0 || items.length > MAX_ITEMS) return null;

  return { items: [...new Set(items)] };
}
