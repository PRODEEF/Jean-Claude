import { useEffect, useMemo, useRef } from "react";
import { PanResponder, Platform, type View } from "react-native";

/** Distance, en points, au-delà de laquelle un glissé change de période. */
const SWIPE_DISTANCE = 60;
/** Un trackpad envoie une rafale de petits défilements : on n'en retient qu'un geste. */
const WHEEL_COOLDOWN_MS = 500;
const WHEEL_DISTANCE = 70;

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

    let wheelX = 0;
    let lockedUntil = 0;
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      // Le navigateur y verrait « page précédente ».
      event.preventDefault();
      const now = Date.now();
      if (now < lockedUntil) return;
      wheelX += event.deltaX;
      if (Math.abs(wheelX) < WHEEL_DISTANCE) return;
      if (wheelX > 0) latest.current.onNext();
      else latest.current.onPrevious();
      wheelX = 0;
      lockedUntil = now + WHEEL_COOLDOWN_MS;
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
