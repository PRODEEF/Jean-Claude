import { Platform } from "react-native";
import type { Point } from "./popover-placement";

/**
 * Zoom appliqué à la page par la taille de texte du compte (web seulement ; 1 ailleurs).
 *
 * Sur le web, l'application est agrandie par `zoom` sur la racine : tout ce qui est posé
 * à une position « écran » (menu, panneau, fenêtre à côté du clic) doit être ramené à
 * l'espace de la page, sinon il s'éloigne du clic à mesure que le zoom s'écarte de 1
 * (Yann, 30 novembre : « décalage » à l'ouverture d'une fenêtre sur le calendrier).
 */
export function pageZoom(): number {
  if (Platform.OS !== "web" || typeof document === "undefined") return 1;
  const zoom = Number.parseFloat(document.documentElement.style.zoom);
  return Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
}

/** Position écran (clic, mesure du navigateur) ramenée à l'espace de la page. */
export function toPageSpace(point: Point): Point {
  const zoom = pageZoom();
  return { x: point.x / zoom, y: point.y / zoom };
}

/** Taille de la fenêtre ramenée à l'espace de la page. */
export function viewportInPageSpace(viewport: { width: number; height: number }) {
  const zoom = pageZoom();
  return { width: viewport.width / zoom, height: viewport.height / zoom };
}
