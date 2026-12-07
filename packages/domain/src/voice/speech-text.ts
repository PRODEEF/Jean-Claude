/**
 * Ce que la voix dit vraiment d'un texte (demande de Yann, 7 décembre) : pas les signes
 * décoratifs, et « PRO » se prononce « pro », pas « P-R-O ».
 *
 * Ces règles valent pour toutes les voix (serveur et système) : elles s'appliquent au texte envoyé
 * à la synthèse, jamais au texte affiché.
 */

/** Flèches et signes qui séparent deux idées : à l'oreille, une courte pause. */
const ARROWS = /(?:<?[=-]{1,3}>|<[=-]{1,3}|[→⇒➜➔➡⟶←⇐⟵↔⇔])/gu;

/** Pictogrammes, émojis, et ce qui les lie ou les nuance (jonction, sélecteur de variante, teinte). */
const PICTOGRAMS = /[\p{Extended_Pictographic}‍︎️\u{1f3fb}-\u{1f3ff}]/gu;

/** Puces, coches, étoiles et filets : des décors, que la voix épelle ou nomme (« puce », « coche »). */
const DECORATIONS = /[•▪▫◦●○■□▶▷◆◇✓✔✗✘✕✖★☆※‣⁃·]/gu;

/** Signes de mise en forme ou de code : rien à dire. */
const FORMATTING = /[*#_~^|\\<>{}[\]`]/gu;

/**
 * Retire de la voix les caractères spéciaux : ni « flèche », ni « dièse », ni « astérisque ».
 *
 * Ce qui a un sens à l'oreille reste : la ponctuation (. , ; : ! ? …), les guillemets, les
 * parenthèses, le tiret, le pourcentage, l'euro, l'arobase. « & » se dit « et », « + » se dit « plus »
 * entre deux mots. Une barre oblique entre deux chiffres (une date, une fraction) reste, entre
 * deux mots (« et/ou ») devient une espace.
 */
export function stripSpeechSymbols(text: string): string {
  return (
    text
      .replace(ARROWS, ", ")
      .replace(PICTOGRAMS, " ")
      .replace(DECORATIONS, " ")
      // « = » n'est pas dit : « A = B » se lit comme deux idées l'une après l'autre.
      .replace(/\s=\s|=/gu, ", ")
      .replace(/&/gu, " et ")
      .replace(/(?<=[\p{L}\p{N}])\s\+\s(?=[\p{L}\p{N}])/gu, " plus ")
      .replace(/(?<!\d)\/|\/(?!\d)/gu, " ")
      // Un filet « --- » est un décor ; un tiret seul, lui, reste (« porte-clés »).
      .replace(/-{2,}/gu, " ")
      .replace(FORMATTING, " ")
      // Ce que les retraits laissent derrière eux : espaces multiples, virgules en double.
      .replace(/\s+,/gu, ",")
      .replace(/([,;:])(?:\s*[,;:])+/gu, "$1")
      .replace(/^[\s,;:]+|[\s,;:]+$/gu, "")
      .replace(/[ \t]{2,}/gu, " ")
      .trim()
  );
}

/**
 * Sigles qui s'épellent : on dit « S-N-C-F », pas « snecf ». Tout autre mot en capitales est un mot,
 * dit comme tel (« PRO » se dit « pro »). Liste à compléter quand un sigle est mal dit.
 */
export const SPELLED_ACRONYMS: ReadonlySet<string> = new Set([
  "SNCF",
  "RATP",
  "TVA",
  "TTC",
  "HT",
  "RGPD",
  "PDF",
  "SMS",
  "URL",
  "API",
  "CV",
  "USB",
  "IA",
  "EDF",
  "RIB",
  "IBAN",
  "PEA",
  "HTML",
  "CSS",
  "SQL",
  "PC",
  "TV",
  "DVD",
  "GPS",
  "WC",
  "ADN",
  "UE",
  "USA",
  "UK",
  "FAQ",
  "CDI",
  "CDD",
  "SARL",
  "SAS",
  "OVH",
  "SAV",
]);

/** Sigles qui se disent en toutes lettres, pas en lettres épelées. */
const EXPANDED_ACRONYMS: ReadonlyMap<string, string> = new Map([["RDV", "rendez-vous"]]);

/**
 * Rend les mots en capitales lisibles comme des mots : « PRO » devient « pro », « PRODEEF »
 * « prodeef ». Les sigles de `SPELLED_ACRONYMS` gardent leurs capitales (la voix les épelle), et
 * « RDV » se dit « rendez-vous ». Une lettre seule, ou un mot qui porte un chiffre (« A4 », « V2 »),
 * n'est pas touché.
 */
export function pronounceAcronyms(text: string): string {
  return text.replace(/(?<![\p{L}\p{N}])\p{Lu}{2,}(?![\p{L}\p{N}])/gu, (word) => {
    const expanded = EXPANDED_ACRONYMS.get(word);
    if (expanded !== undefined) return expanded;
    return SPELLED_ACRONYMS.has(word) ? word : word.toLocaleLowerCase("fr-FR");
  });
}

/** Le texte tel que la voix doit le recevoir : sans signes décoratifs, avec les mots en capitales dits comme des mots. */
export function forSpeech(text: string): string {
  return pronounceAcronyms(stripSpeechSymbols(text));
}
