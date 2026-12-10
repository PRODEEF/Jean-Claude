import { buildPalette, type ColorScheme, type Palette } from "@jc/design";

/**
 * Le fond et le texte de la pastille d'une liste ou d'un rendez-vous dans le calendrier.
 *
 * La couleur choisie par l'utilisateur, ou — sans choix, « Par défaut » — la couleur d'assistant
 * des Réglages, en aplat plein (Yann, 10 décembre : « je veux mon bleu », pas un bleu nuit). Le
 * texte est celui qui reste lisible sur cette couleur, calculé comme pour le bandeau et les
 * boutons de l'accent.
 */
export function listPill(
  color: string | null | undefined,
  scheme: ColorScheme,
  palette: Palette,
): { background: string; foreground: string } {
  const chosen = color ? buildPalette(scheme, color) : palette;
  return { background: chosen.accent, foreground: chosen.accentText };
}
