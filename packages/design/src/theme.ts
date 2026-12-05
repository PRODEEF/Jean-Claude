import { darkPalette, lightPalette, type Palette } from "./tokens";

export type ColorScheme = "light" | "dark";

/**
 * Construit la palette effective.
 *
 * La couleur choisie par l'utilisateur pour l'assistant (panneau de paramètres)
 * remplace l'accent par défaut. Elle n'est appliquée qu'à `accent` : laisser
 * une couleur arbitraire se propager aux fonds ou aux textes casserait les
 * contrastes, et donc l'accessibilité.
 */
export function buildPalette(scheme: ColorScheme, accent?: string): Palette {
  const base = scheme === "dark" ? darkPalette : lightPalette;
  if (!accent && scheme === "dark") return base;
  const chosen = accent ?? base.accent;

  // En thème clair, l'accent sert à la fois de fond sous un texte blanc
  // (boutons, bandeau du jour) et de couleur de lien sur fond blanc : on
  // l'assombrit juste assez pour atteindre 4,5:1 (WCAG AA). L'azur par défaut
  // perd 7 % de luminosité, l'ambre 18 % ; le bleu et le rose sont déjà
  // conformes. En thème sombre, l'assombrir réduirait au contraire son
  // contraste sur le fond noir : il reste tel quel (validé par Yann, 2 décembre).
  const shown = scheme === "light" ? darkenUntilReadable(chosen, WHITE) : chosen;

  return {
    ...base,
    accent: shown,
    // Le texte posé sur l'accent est recalculé pour rester lisible quelle que
    // soit la couleur retenue.
    accentText: readableTextOn(shown),
    // L'aplat garde la teinte choisie, non assombrie : c'est elle que
    // l'utilisateur a cochée dans les réglages.
    accentSoft: softenAccent(chosen, scheme),
    accentSoftText: base.text,
  };
}

const WHITE = "#FFFFFF";
/** Seuil WCAG 2.1 AA pour le texte courant. */
export const MIN_TEXT_CONTRAST = 4.5;

/**
 * Assombrit `hex` par pas de 1 % jusqu'à ce que `against` s'y lise à 4,5:1.
 * La teinte ne bouge pas : seuls les trois canaux baissent ensemble.
 */
export function darkenUntilReadable(hex: string, against: string): string {
  const rgb = channels(hex);
  if (!rgb) return hex;
  for (let step = 0; step <= 60; step += 1) {
    const factor = 1 - step / 100;
    const candidate = toHex(rgb.map((value) => value * factor));
    if (contrastRatio(candidate, against) >= MIN_TEXT_CONTRAST) return candidate;
  }
  return toHex(rgb.map((value) => value * 0.4));
}

/** Rapport de contraste WCAG 2.1 entre deux couleurs, de 1 à 21. */
export function contrastRatio(a: string, b: string): number {
  const first = relativeLuminance(a);
  const second = relativeLuminance(b);
  const [light, dark] = first > second ? [first, second] : [second, first];
  return (light + 0.05) / (dark + 0.05);
}

function relativeLuminance(hex: string): number {
  const rgb = channels(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((value) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function toHex(values: number[]): string {
  return `#${values.map((value) => Math.round(value).toString(16).padStart(2, "0").toUpperCase()).join("")}`;
}

/**
 * Atténue l'accent pour les larges aplats.
 *
 * En thème clair on tire vers le blanc, en thème sombre vers le noir : dans les
 * deux cas la couleur perd assez de force pour que le texte du thème s'y pose
 * sans être renversé, tout en restant reconnaissable comme la couleur choisie.
 */
export function softenAccent(hex: string, scheme: ColorScheme): string {
  return scheme === "dark" ? mix(hex, "#000000", 0.72) : mix(hex, "#FFFFFF", 0.82);
}

/**
 * L'accent tiré vers le blanc : le cœur chaud d'une lueur, la ligne vive d'une onde.
 *
 * Sur fond sombre, la couleur pleine d'un accent bleu se lit mal quand elle doit briller ; sa
 * version éclaircie, posée au centre de la lueur, donne l'effet de lumière de l'écran de voix.
 */
export function lightenAccent(hex: string, ratio = 0.5): string {
  return mix(hex, "#FFFFFF", ratio);
}

/** Mélange deux couleurs, `ratio` étant la part de `target`. */
function mix(hex: string, target: string, ratio: number): string {
  const from = channels(hex);
  const to = channels(target);
  if (!from || !to) return hex;

  const blended = from.map((value, index) =>
    Math.round(value * (1 - ratio) + (to[index] ?? 0) * ratio),
  );
  return toHex(blended);
}

function channels(hex: string): [number, number, number] | null {
  const normalized = hex.replace("#", "");
  if (normalized.length !== 6) return null;

  return [
    parseInt(normalized.slice(0, 2), 16),
    parseInt(normalized.slice(2, 4), 16),
    parseInt(normalized.slice(4, 6), 16),
  ];
}

/**
 * Noir ou blanc selon la luminance relative du fond (WCAG 2.1).
 *
 * Le seuil 0,5 est une approximation volontairement simple : elle suffit à
 * garantir un contraste confortable sur les couleurs d'accent usuelles, sans
 * embarquer une bibliothèque de colorimétrie dans le bundle mobile.
 */
export function readableTextOn(hex: string): string {
  if (!channels(hex)) return "#FFFFFF";
  return relativeLuminance(hex) > 0.5 ? "#18181B" : "#FFFFFF";
}
