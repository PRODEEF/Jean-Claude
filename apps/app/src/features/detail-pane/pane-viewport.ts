import { createContext, useContext } from "react";

/**
 * Hauteur visible du corps du volet de droite, en points.
 *
 * La vue Todo du volet défile elle-même (elle remonte le temps comme celle du
 * calendrier) : elle a besoin d'une hauteur bornée, que le défilement extérieur du volet
 * ne lui donnerait pas.
 */
export const PaneViewportContext = createContext(0);

export function usePaneViewportHeight(): number {
  return useContext(PaneViewportContext);
}
