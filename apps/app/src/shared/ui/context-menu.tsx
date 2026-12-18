import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { fontSize, MIN_TOUCH_TARGET, radius, spacing } from "@jc/design";
import { useBreakpoint } from "@/shared/hooks/use-breakpoint";
import { FONT_FAMILY } from "@/shared/lib/fonts";
import { useTheme } from "@/shared/providers/theme-provider";
import { toPageSpace, viewportInPageSpace } from "@/shared/lib/page-zoom";

/** Une entrée du menu. */
export type ContextMenuItem = {
  label: string;
  onPress: () => void;
  /** Rouge, et séparée de ce qui précède : une suppression ne se rattrape pas. */
  destructive?: boolean;
  /** À gauche du libellé. Couleur du texte : le menu est hors des variables CSS. */
  icon?: LucideIcon;
};

export type ContextMenuProps = {
  /** Point d'ouverture, en coordonnées écran. */
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
};

const MENU_WIDTH = 260;
/** Marge minimale au bord de la fenêtre, pour que le menu ne soit jamais coupé. */
const EDGE = spacing.sm;
/**
 * Hauteur d'une entrée. Au doigt, la cible tactile minimale ; au curseur, celle
 * des rangées de la barre latérale d'où le menu s'ouvre — plus haut, il en
 * ferait une liste à part.
 */
const TOUCH_ITEM_HEIGHT = MIN_TOUCH_TARGET;
const POINTER_ITEM_HEIGHT = 32;
const SEPARATOR_HEIGHT = 1 + spacing.xs * 2;

/**
 * Menu contextuel, ouvert au curseur ou au doigt.
 *
 * Écrit ici plutôt qu'emprunté : le `context-menu` de react-native-reusables
 * tient à `@rn-primitives/context-menu`, une dépendance de plus pour quelques
 * rangées et un fond cliquable. Les couleurs viennent de `useTheme` et non de
 * classes utilitaires : `Modal` s'affiche hors de l'arbre où `ThemeProvider`
 * pose ses variables CSS, qui n'y parviendraient donc pas sur web.
 */
export function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  const { palette } = useTheme();
  const window = useWindowDimensions();
  const itemHeight = useBreakpoint() === "compact" ? TOUCH_ITEM_HEIGHT : POINTER_ITEM_HEIGHT;

  // Le menu s'ouvre au curseur, sauf s'il devait déborder : il se replie alors
  // vers l'intérieur plutôt que de sortir de l'écran.
  const height =
    items.length * itemHeight +
    items.filter(startsDestructiveGroup).length * SEPARATOR_HEIGHT +
    spacing.xs * 2;
  // Position et fenêtre ramenées à l'espace de la page : la taille de texte du compte agrandit
  // la page par `zoom`, et le menu s'éloignait du bouton qui l'ouvre.
  const point = toPageSpace({ x, y });
  const area = viewportInPageSpace(window);
  const left = Math.max(EDGE, Math.min(point.x, area.width - MENU_WIDTH - EDGE));
  const top = Math.max(EDGE, Math.min(point.y, area.height - height - EDGE));

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      {/* Le fond couvre l'écran : un clic n'importe où referme, comme tout menu
          contextuel — et il intercepte le second clic droit, qui rouvrirait
          sinon le menu du navigateur par-dessus. */}
      <Pressable
        style={[StyleSheet.absoluteFill, CLICKABLE]}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Fermer le menu"
      />

      <View
        style={[
          styles.menu,
          CLICKABLE,
          { left, top, backgroundColor: palette.surfaceElevated, borderColor: palette.border },
        ]}
      >
        {items.map((item, index) => (
          <View key={item.label}>
            {startsDestructiveGroup(item, index, items) ? (
              <View style={[styles.separator, { backgroundColor: palette.border }]} />
            ) : null}
            <MenuItem item={item} height={itemHeight} />
          </View>
        ))}
      </View>
    </Modal>
  );
}

/** Une seule barre devant le groupe d'actions destructives, pas une par entrée. */
function startsDestructiveGroup(item: ContextMenuItem, index: number, items: ContextMenuItem[]) {
  return Boolean(item.destructive) && !items[index - 1]?.destructive;
}

function MenuItem({ item, height }: { item: ContextMenuItem; height: number }) {
  const { palette } = useTheme();
  const Glyph = item.icon;

  return (
    <Pressable
      onPress={item.onPress}
      accessibilityRole="menuitem"
      style={({ pressed }) => [
        styles.item,
        { minHeight: height },
        pressed ? { backgroundColor: palette.surface } : null,
      ]}
    >
      {Glyph ? (
        <Glyph size={16} color={item.destructive ? palette.danger : palette.textMuted} />
      ) : null}
      <Text
        numberOfLines={1}
        style={[
          styles.label,
          { color: item.destructive ? palette.danger : palette.text },
          item.icon ? styles.labelWithIcon : null,
        ]}
      >
        {item.label}
      </Text>
    </Pressable>
  );
}

// Une fenêtre (Radix) coupe les clics hors d'elle (`pointer-events: none` sur le corps de la page),
// et cette liste, rendue à part, en héritait : « Tous les jours » restait inclicable dans
// « Nouveau » (Yann, 10 décembre). On la rend de nouveau cliquable.
const CLICKABLE = { pointerEvents: "auto" } as const;

const styles = StyleSheet.create({
  menu: {
    position: "absolute",
    width: MENU_WIDTH,
    padding: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.md,
    // Ombre portée : le menu flotte au-dessus de la barre latérale, dont il
    // reprendrait sinon le fond à un ton près.
    // `boxShadow` plutôt que les `shadow*` + `elevation` d'autrefois : ces
    // derniers sont dépréciés par react-native-web, et la nouvelle
    // architecture rend `boxShadow` sur les trois plateformes.
    boxShadow: "0px 4px 16px rgba(0, 0, 0, 0.18)",
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
  },
  label: { fontFamily: FONT_FAMILY, fontSize: fontSize.sm },
  labelWithIcon: { flex: 1 },
  separator: { height: 1, marginVertical: spacing.xs },
});
