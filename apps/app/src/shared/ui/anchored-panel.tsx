import type { ReactNode } from "react";
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { radius, spacing } from "@jc/design";
import { useTheme } from "@/shared/providers/theme-provider";
import { toPageSpace, viewportInPageSpace } from "@/shared/lib/page-zoom";

export type AnchoredPanelProps = {
  /** Point d'ouverture, en coordonnées écran. */
  x: number;
  y: number;
  width?: number;
  /** Hauteur à réserver pour ne pas sortir de l'écran ; le panneau remonte sinon. */
  height?: number;
  children: ReactNode;
  onClose: () => void;
};

const EDGE = spacing.sm;

/**
 * Petit panneau posé à l'endroit de l'appui, sans titre ni boutons : ce qu'on y
 * règle s'enregistre aussitôt, comme une liste déroulante (demande de Yann,
 * 23 novembre).
 *
 * Même structure que `ContextMenu`, mais le contenu est libre. Les variables du
 * thème sont reposées : la fenêtre s'affiche hors de l'arbre où
 * `ThemeProvider` les pose, et les classes utilitaires des champs qu'elle
 * porte retomberaient sur le thème clair.
 */
export function AnchoredPanel({
  x,
  y,
  width = 280,
  height = 240,
  children,
  onClose,
}: AnchoredPanelProps) {
  const { palette, cssVariables } = useTheme();
  const window = useWindowDimensions();
  // Voir `context-menu.tsx` : position et fenêtre ramenées à l'espace de la page.
  const point = toPageSpace({ x, y });
  const area = viewportInPageSpace(window);
  const left = Math.max(EDGE, Math.min(point.x, area.width - width - EDGE));
  const top = Math.max(EDGE, Math.min(point.y, area.height - height - EDGE));

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <Pressable
        style={[StyleSheet.absoluteFill, CLICKABLE]}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Fermer"
      />
      <View
        style={[
          styles.panel,
          CLICKABLE,
          cssVariables,
          {
            left,
            top,
            width,
            backgroundColor: palette.surfaceElevated,
            borderColor: palette.border,
          },
        ]}
      >
        {children}
      </View>
    </Modal>
  );
}

// Une fenêtre (Radix) coupe les clics hors d'elle (`pointer-events: none` sur le corps de la page),
// et cette liste, rendue à part, en héritait : « Tous les jours » restait inclicable dans
// « Nouveau » (Yann, 10 décembre). On la rend de nouveau cliquable.
const CLICKABLE = { pointerEvents: "auto" } as const;

const styles = StyleSheet.create({
  panel: {
    position: "absolute",
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    boxShadow: "0px 4px 16px rgba(0, 0, 0, 0.18)",
  },
});
