import { buildPalette, type ColorScheme } from "@jc/design";

/**
 * L'aplat d'une liste ou d'un rendez-vous coloré par l'utilisateur, pour le thème
 * courant ; `undefined` quand il n'a pas choisi (« Par défaut ») : l'appelant garde
 * alors l'apparence habituelle de la liste.
 *
 * Calculé comme l'aplat de l'accent d'assistant (bulle, bandeau du jour), donc
 * le texte du thème reste lisible dessus, quelle que soit la couleur.
 */
export function listTint(
  color: string | null | undefined,
  scheme: ColorScheme,
): string | undefined {
  return color ? buildPalette(scheme, color).accentSoft : undefined;
}
