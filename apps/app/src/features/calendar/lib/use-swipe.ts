import { useEffect, useMemo, useRef } from "react";
import { PanResponder, Platform, type View } from "react-native";

/** Distance, en points, au-delà de laquelle un glissé change de période. */
const SWIPE_DISTANCE = 60;
/**
 * Un trackpad envoie une rafale de défilements, puis une traîne d'inertie qui peut durer plus
 * d'une seconde : tout ce qui se suit à moins de ce délai appartient au même geste.
 */
const WHEEL_GESTURE_GAP_MS = 250;
const WHEEL_DISTANCE = 25;

/**
 * Mémoire du geste en cours, hors du composant : la grille se démonte et se remonte à chaque
 * changement de période (le temps de relire les rendez-vous), et l'inertie du trackpad
 * continuerait alors de compter comme un nouveau geste — la semaine 51 passait à la 53.
 */
const wheelGesture = { x: 0, lastAt: 0, spent: false };

/**
 * Glisser de côté pour changer de période (vues Jour et Semaine).
 *
 * - mobile : un glissé horizontal du doigt sur la grille ;
 * - web : le défilement horizontal du trackpad (deux doigts) et le glissé tactile.
 *   La souris n'est volontairement pas écoutée : un glissé à la souris saisit une
 *   liste pour la déplacer.
 *
 * Seuls les gestes nettement plus horizontaux que verticaux comptent : le défilement
 * des heures reste libre.
 */
export function useSwipe(onPrevious: () => void, onNext: () => void) {
  const zone = useRef<View | null>(null);
  // Les rappels les plus récents, sans ré-attacher les écouteurs à chaque rendu.
  const latest = useRef({ onPrevious, onNext });
  latest.current = { onPrevious, onNext };

  const panHandlers = useMemo(
    () =>
      Platform.OS === "web"
        ? {}
        : PanResponder.create({
            onMoveShouldSetPanResponder: (_event, gesture) =>
              Math.abs(gesture.dx) > 20 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 2,
            onPanResponderRelease: (_event, gesture) => {
              if (gesture.dx > SWIPE_DISTANCE) latest.current.onPrevious();
              else if (gesture.dx < -SWIPE_DISTANCE) latest.current.onNext();
            },
          }).panHandlers,
    [],
  );

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const node: unknown = zone.current;
    if (!(node instanceof HTMLElement)) return;

    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      // Le navigateur y verrait « page précédente ».
      event.preventDefault();
      const now = Date.now();
      // Un silence referme le geste : le suivant repart de zéro.
      if (now - wheelGesture.lastAt > WHEEL_GESTURE_GAP_MS) {
        wheelGesture.x = 0;
        wheelGesture.spent = false;
      }
      wheelGesture.lastAt = now;
      // Le geste a déjà changé de période : sa traîne d'inertie ne doit pas en changer une autre.
      if (wheelGesture.spent) return;
      wheelGesture.x += event.deltaX;
      if (Math.abs(wheelGesture.x) < WHEEL_DISTANCE) return;
      if (wheelGesture.x > 0) latest.current.onNext();
      else latest.current.onPrevious();
      wheelGesture.x = 0;
      wheelGesture.spent = true;
    };

    let startX = 0;
    let startY = 0;
    const onTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch) return;
      startX = touch.clientX;
      startY = touch.clientY;
    };
    const onTouchEnd = (event: TouchEvent) => {
      const touch = event.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      if (Math.abs(dx) < SWIPE_DISTANCE || Math.abs(dx) < Math.abs(dy) * 2) return;
      if (dx > 0) latest.current.onPrevious();
      else latest.current.onNext();
    };

    node.addEventListener("wheel", onWheel, { passive: false });
    node.addEventListener("touchstart", onTouchStart, { passive: true });
    node.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      node.removeEventListener("wheel", onWheel);
      node.removeEventListener("touchstart", onTouchStart);
      node.removeEventListener("touchend", onTouchEnd);
    };
  }, []);

  return { zone, panHandlers };
}
