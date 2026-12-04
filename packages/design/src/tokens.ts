/**
 * Jetons de design.
 *
 * Valeurs numériques et non des classes CSS : elles doivent être consommables
 * aussi bien par `StyleSheet` (iOS/Android) que par le rendu web de
 * react-native-web. C'est la condition pour que web, mobile et desktop
 * partagent réellement une identité visuelle plutôt que deux thèmes qui
 * divergent silencieusement.
 */

/** Échelle d'espacement en pas de 4 — alignée sur les grilles iOS et Material. */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radius = {
  sm: 6,
  md: 10,
  lg: 16,
  pill: 999,
} as const;

export const fontSize = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

/**
 * Interlignage associé à chaque taille, en pt. Une taille ne s'emploie
 * qu'avec le sien : c'est ce qui garde un rythme vertical régulier d'un écran
 * à l'autre (audit du 2 décembre : 24 à 56 px entre deux messages).
 */
export const lineHeight = {
  xs: 16,
  sm: 20,
  md: 24,
  lg: 28,
  xl: 32,
  xxl: 40,
} as const;

export const fontWeight = {
  regular: "400",
  medium: "500",
  semibold: "600",
  bold: "700",
} as const;

/**
 * Cible de taille tactile minimale : 44pt.
 *
 * Valeur des Human Interface Guidelines d'Apple, reprise par les critères
 * WCAG 2.1. Toute zone cliquable doit l'atteindre, y compris sur le web où
 * la souris tolérerait moins.
 */
export const MIN_TOUCH_TARGET = 44;

/**
 * Trois hauteurs de contrôle au lieu des cinq relevées à l'audit (28 à 44).
 * `compact` : dans une carte ou une ligne dense (Valider / Ignorer) ;
 * `default` : boutons et champs ; `touch` : action principale sur téléphone.
 */
export const controlHeight = {
  compact: 32,
  default: 40,
  touch: MIN_TOUCH_TARGET,
} as const;

/**
 * Deux niveaux de profondeur seulement. Une carte se détache par un trait, pas
 * par une ombre (« la règle du trait plutôt que l'ombre », DESIGN.md) ; seul ce
 * qui flotte au-dessus du contenu — menu, fenêtre, volet par-dessus — en porte une.
 */
export const elevation = {
  flat: {
    web: "none",
    shadowColor: "#000000",
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffsetY: 0,
    androidElevation: 0,
  },
  floating: {
    web: "0 8px 24px rgba(0, 0, 0, 0.12), 0 2px 6px rgba(0, 0, 0, 0.08)",
    shadowColor: "#000000",
    shadowOpacity: 0.12,
    shadowRadius: 24,
    shadowOffsetY: 8,
    androidElevation: 8,
  },
} as const;

/**
 * Durées d'animation, en ms. Au-delà de 300 ms une interface paraît lente ;
 * en deçà de 150 ms le mouvement ne se perçoit plus. Animer `transform` et
 * `opacity` seulement, et ne rien animer quand « réduire les animations » est
 * activé.
 */
export const duration = {
  fast: 150,
  base: 200,
  slow: 250,
} as const;

/** Sortie douce (« ease-out » marqué) : le mouvement part vite et se pose. */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const;

export type Palette = {
  background: string;
  surface: string;
  surfaceElevated: string;
  /** Barre latérale ouverte. Plus claire que `rail` en thème clair, plus claire que le fond en thème sombre. */
  sidebar: string;
  /** Bande d'icônes à gauche de la barre latérale. */
  rail: string;
  border: string;
  text: string;
  /**
   * Le texte noir en semi-gras : un cran moins dur que `text`, qui l'écrase
   * à cette graisse. Identique à `text` en thème sombre, où il n'y a pas de noir.
   */
  textStrong: string;
  textMuted: string;
  /** Couleur de l'assistant — surchargée par la préférence utilisateur. */
  accent: string;
  accentText: string;
  /**
   * Version atténuée de l'accent, pour les larges aplats — la bulle de
   * l'utilisateur au premier chef.
   *
   * L'accent plein sur une bulle entière fatigue à la lecture : il est éclairci
   * en thème clair et assombri en thème sombre, de sorte que le texte y reste
   * dans la couleur du thème plutôt que d'être renversé.
   */
  accentSoft: string;
  accentSoftText: string;
  /**
   * Teintes atténuées par type d'élément du calendrier : le rendez-vous reste
   * dans l'accent, la liste et l'événement d'espace ont la leur, pour qu'on les
   * reconnaisse d'un coup d'œil. Fixes : la couleur d'assistant ne les change pas.
   */
  listSoft: string;
  sharedSoft: string;
  danger: string;
  success: string;
  /**
   * Fond d'un interrupteur activé (vert) ou coupé (rouge) : deux aplats francs
   * pour qu'on lise « ON » ou « OFF » sans hésiter (Yann, 27 novembre). Fixes :
   * la couleur d'assistant ne les change pas.
   */
  switchOn: string;
  switchOff: string;
};

export const lightPalette: Palette = {
  background: "#FFFFFF",
  surface: "#F2F3F7",
  surfaceElevated: "#FFFFFF",
  sidebar: "#F8F9FC",
  rail: "#F2F3FA",
  border: "#E5E8F0",
  text: "#18181B",
  textStrong: "#2C2C2B",
  textMuted: "#646874",
  accent: "#107FEA",
  accentText: "#FFFFFF",
  accentSoft: "#E3E4FC",
  accentSoftText: "#18181B",
  listSoft: "#DDF3E4",
  sharedSoft: "#FCEBD0",
  danger: "#DC2626",
  success: "#16A34A",
  switchOn: "#00FF88",
  switchOff: "#FF0033",
};

export const darkPalette: Palette = {
  background: "#191919",
  surface: "#252525",
  surfaceElevated: "#2B2B2B",
  sidebar: "#262626",
  rail: "#262626",
  border: "#3B3B3B",
  text: "#FAFAFA",
  textStrong: "#FAFAFA",
  textMuted: "#A1A1AA",
  accent: "#818CF8",
  accentText: "#0B0B0F",
  accentSoft: "#242745",
  accentSoftText: "#FAFAFA",
  listSoft: "#1B3A2A",
  sharedSoft: "#47381A",
  danger: "#F87171",
  success: "#4ADE80",
  switchOn: "#00FF88",
  switchOff: "#FF0033",
};

/** Couleur d'assistant par défaut, avant tout choix de l'utilisateur. */
export const DEFAULT_ACCENT = "#107FEA";

/**
 * Couleurs d'assistant proposées dans les réglages (§4.5).
 *
 * Une liste fermée et non un sélecteur libre : `buildPalette` pose la couleur
 * choisie sur des fonds clairs *et* sombres, et une teinte prise au hasard y
 * perd son contraste. Ces huit-là ont été retenues pour rester lisibles dans
 * les deux thèmes.
 */
export const ASSISTANT_ACCENTS: readonly { value: string; label: string }[] = [
  { value: DEFAULT_ACCENT, label: "Azur" },
  { value: "#8B5CF6", label: "Violet" },
  { value: "#2563EB", label: "Bleu" },
  { value: "#0D9488", label: "Turquoise" },
  { value: "#16A34A", label: "Vert" },
  { value: "#D97706", label: "Ambre" },
  { value: "#EA580C", label: "Orange" },
  { value: "#DB2777", label: "Rose" },
];

/**
 * Couleurs proposées pour un rendez-vous ou une liste (demande de Yann, 3 décembre :
 * « comme Google Agenda »). Une palette fixe : chacune reste lisible en thème clair
 * comme sombre, car l'aplat qu'on en tire est recalculé par thème (`buildPalette`).
 * La base accepte n'importe quel `#RRGGBB` : la palette peut évoluer sans migration.
 */
export const LIST_COLORS = [
  { hex: "#D93025", name: "Tomate" },
  { hex: "#E8710A", name: "Mandarine" },
  { hex: "#B8860B", name: "Moutarde" },
  { hex: "#188038", name: "Basilic" },
  { hex: "#0D9488", name: "Sarcelle" },
  { hex: "#1A73E8", name: "Paon" },
  { hex: "#3F51B5", name: "Myrtille" },
  { hex: "#8E24AA", name: "Raisin" },
  { hex: "#D81B60", name: "Flamant" },
  { hex: "#795548", name: "Cacao" },
  { hex: "#616161", name: "Graphite" },
] as const;

/**
 * Couleurs des pastilles de la barre latérale (demande de Yann, 4 décembre).
 * Littérales, jamais dérivées de la couleur d'assistant : un signal doit
 * se lire de la même façon quelle que soit la couleur choisie. Le rouge est
 * gardé pour une vraie panne. Chacune tient 3:1 sur les fonds de la barre
 * (contraste d'un élément graphique, testé).
 */
export const STATUS_COLORS = {
  light: { action: "#2563EB", new: "#E5560A", done: "#12903C" },
  dark: { action: "#60A5FA", new: "#FB923C", done: "#4ADE80" },
} as const;
