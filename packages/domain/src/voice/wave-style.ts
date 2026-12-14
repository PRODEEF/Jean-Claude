/**
 * Le dessin de l'onde de la voix de Jean-Claude : ce que l'utilisateur règle (demande de Yann,
 * 14 décembre : « mon designer d'onde » — type, couleurs, dégradé, épaisseur).
 *
 * Réglages propres à l'appareil, relus champ par champ : une valeur abîmée retombe sur son défaut
 * sans casser les autres.
 */

/** Les familles d'onde : de la plus douce à la plus technique. */
export const WAVE_STYLES = [
  "ribbons",
  "silk",
  "energy",
  "relief",
  "spectrum",
  "wave",
  "bars",
  "ecg",
  "vintage",
  "dots",
] as const;
export type WaveStyle = (typeof WAVE_STYLES)[number];

export const WAVE_STYLE_LABELS: Record<WaveStyle, string> = {
  ribbons: "Rubans",
  silk: "Soie",
  energy: "Énergie",
  relief: "Relief",
  spectrum: "Spectre",
  wave: "Vague",
  bars: "Barres",
  ecg: "Cardio",
  vintage: "Oscillo",
  dots: "Points",
};

/** Trois couleurs, de gauche à droite (ou de haut en bas) : le dégradé de l'onde. */
export type WaveColors = readonly [string, string, string];

export const WAVE_PALETTE_KEYS = [
  "aurore",
  "ocean",
  "neon",
  "braise",
  "arcenciel",
  "blanc",
] as const;
export type WavePaletteKey = (typeof WAVE_PALETTE_KEYS)[number];

export const WAVE_PALETTES: Record<WavePaletteKey, { label: string; colors: WaveColors }> = {
  aurore: { label: "Aurore", colors: ["#C026D3", "#7C3AED", "#38BDF8"] },
  ocean: { label: "Océan", colors: ["#2DD4BF", "#38BDF8", "#6366F1"] },
  neon: { label: "Néon", colors: ["#F472B6", "#A78BFA", "#60A5FA"] },
  braise: { label: "Braise", colors: ["#FACC15", "#FB923C", "#EF4444"] },
  arcenciel: { label: "Arc-en-ciel", colors: ["#4ADE80", "#F472B6", "#FACC15"] },
  blanc: { label: "Blanc", colors: ["#F5F5F5", "#FFFFFF", "#E5E5E5"] },
};

/** `custom` : les trois couleurs choisies à la main ; `accent` : la couleur d'assistant du compte. */
export type WavePalette = WavePaletteKey | "custom" | "accent";

export const WAVE_GRADIENT_DIRECTIONS = ["horizontal", "vertical"] as const;
export type WaveGradientDirection = (typeof WAVE_GRADIENT_DIRECTIONS)[number];

export const WAVE_THICKNESSES = ["fine", "medium", "bold"] as const;
export type WaveThickness = (typeof WAVE_THICKNESSES)[number];

/** Vitesse de vibration : le temps de l'onde s'écoule plus ou moins vite que l'horloge. */
export const WAVE_SPEEDS = ["slow", "normal", "fast"] as const;
export type WaveSpeed = (typeof WAVE_SPEEDS)[number];
export const WAVE_SPEED_FACTOR: Record<WaveSpeed, number> = { slow: 0.45, normal: 1, fast: 1.9 };

/** Opacité du filtre sombre posé sur l'interface pendant que la voix parle. */
export const WAVE_BACKDROPS = ["light", "medium", "deep"] as const;
export type WaveBackdrop = (typeof WAVE_BACKDROPS)[number];
export const WAVE_BACKDROP_OPACITY: Record<WaveBackdrop, number> = {
  light: 0.55,
  medium: 0.75,
  deep: 0.9,
};

export type WaveSettings = {
  style: WaveStyle;
  palette: WavePalette;
  custom: WaveColors;
  gradient: WaveGradientDirection;
  thickness: WaveThickness;
  /** Halo lumineux autour du trait. */
  glow: boolean;
  /** Onde symétrique par rapport à l'axe central. */
  mirror: boolean;
  backdrop: WaveBackdrop;
  speed: WaveSpeed;
  /** L'onde gonfle et retombe avec la voix ; sinon elle ondule à amplitude constante. */
  followVoice: boolean;
};

export const DEFAULT_WAVE_SETTINGS: WaveSettings = {
  style: "bars",
  palette: "aurore",
  custom: WAVE_PALETTES.aurore.colors,
  gradient: "horizontal",
  thickness: "medium",
  glow: true,
  mirror: true,
  backdrop: "medium",
  speed: "normal",
  followVoice: true,
};

const HEX = /^#[0-9a-fA-F]{6}$/;

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

/** Relit des réglages stockés (texte JSON ou valeur déjà lue), en rattrapant champ par champ. */
export function parseWaveSettings(raw: unknown): WaveSettings {
  let value: unknown = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      return DEFAULT_WAVE_SETTINGS;
    }
  }
  if (typeof value !== "object" || value === null) return DEFAULT_WAVE_SETTINGS;
  const read = (field: string): unknown => Reflect.get(value as object, field);

  const custom = read("custom");
  const colors =
    Array.isArray(custom) && custom.length === 3 && custom.every((c) => HEX.test(String(c)))
      ? ([String(custom[0]), String(custom[1]), String(custom[2])] as const)
      : DEFAULT_WAVE_SETTINGS.custom;

  return {
    style: oneOf(read("style"), WAVE_STYLES, DEFAULT_WAVE_SETTINGS.style),
    palette: oneOf(
      read("palette"),
      [...WAVE_PALETTE_KEYS, "custom", "accent"] as const,
      DEFAULT_WAVE_SETTINGS.palette,
    ),
    custom: colors,
    gradient: oneOf(read("gradient"), WAVE_GRADIENT_DIRECTIONS, DEFAULT_WAVE_SETTINGS.gradient),
    thickness: oneOf(read("thickness"), WAVE_THICKNESSES, DEFAULT_WAVE_SETTINGS.thickness),
    glow: read("glow") !== false,
    mirror: read("mirror") !== false,
    backdrop: oneOf(read("backdrop"), WAVE_BACKDROPS, DEFAULT_WAVE_SETTINGS.backdrop),
    speed: oneOf(read("speed"), WAVE_SPEEDS, DEFAULT_WAVE_SETTINGS.speed),
    followVoice: read("followVoice") !== false,
  };
}

/** Les trois couleurs du dégradé d'après les réglages ; `accent` est la couleur d'assistant, éclaircie en bout. */
export function waveColors(settings: WaveSettings, accent: string): WaveColors {
  if (settings.palette === "custom") return settings.custom;
  if (settings.palette === "accent") return [accent, accent, accent];
  return WAVE_PALETTES[settings.palette].colors;
}
