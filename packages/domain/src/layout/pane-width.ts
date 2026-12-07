/**
 * Largeur maximale du volet de droite quand on le tire (Yann, 7 décembre) : la moitié de la place
 * disponible, pas davantage. Au-delà, le volet couvrait presque toute la fenêtre et cachait ce sur
 * quoi on travaille ; l'agrandir franchement reste le rôle du bouton « Agrandir le détail ».
 *
 * `available` est la largeur à droite de la barre latérale, volet compris. Le volet garde toujours
 * `min` : en deçà, l'en-tête d'une liste se tronque, et sur une fenêtre très étroite ce plancher
 * l'emporte sur la moitié.
 */
export function paneMaxWidth(available: number, min: number): number {
  return Math.max(min, Math.floor(available / 2));
}
