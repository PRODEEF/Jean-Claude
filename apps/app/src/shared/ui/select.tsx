import { useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Check, ChevronDown } from "lucide-react-native";
import { fontSize, fontWeight, MIN_TOUCH_TARGET, radius, spacing } from "@jc/design";
import { FONT_FAMILY } from "@/shared/lib/fonts";
import { useTheme } from "@/shared/providers/theme-provider";
import { toPageSpace, viewportInPageSpace } from "@/shared/lib/page-zoom";

export type SelectOption<T extends string> = {
  value: T;
  label: string;
  /** Seconde ligne, sous le libellé — le bénéfice d'un modèle, par exemple. */
  description?: string;
  /** Mot en gras à côté du libellé : vert pour `good`, rouge pour `bad` (gratuit / payant). */
  badge?: { text: string; tone: "good" | "bad" };
};

export type SelectProps<T extends string> = {
  /**
   * `string` et non `T` : la valeur active peut, avant tout choix de
   * l'utilisateur, venir d'ailleurs que ce catalogue d'options — ici, du
   * modèle par défaut que sert le serveur.
   */
  value: string | null;
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
  /** Affiché tant qu'aucune valeur n'est choisie. */
  placeholder: string;
  disabled?: boolean;
  accessibilityLabel: string;
};

/** Vert pour le bon côté, rouge pour l'autre : toujours les couleurs du thème, jamais une valeur en dur. */
function badgeColor(tone: "good" | "bad", palette: { success: string; danger: string }): string {
  return tone === "good" ? palette.success : palette.danger;
}

/** Espace entre le déclencheur et la liste, et marge minimale au bord de l'écran. */
const GAP = spacing.xs;
const EDGE = spacing.sm;
/** Assez pour un libellé et sa description sur une ligne chacun. */
const ROW_HEIGHT = 56;
/**
 * Largeur minimale de la liste : un déclencheur court (« Petit ») donnait une
 * liste de 140 pt où « Très serré » et « Très grand » étaient rognés en
 * « Trè… » (Yann, 2 décembre).
 */
const MENU_MIN_WIDTH = 200;

// Une fenêtre (Radix) coupe les clics hors d'elle (`pointer-events: none` sur le corps de la page),
// et cette liste, rendue à part, en héritait : « Tous les jours » restait inclicable dans
// « Nouveau » (Yann, 10 décembre). On la rend de nouveau cliquable.
const CLICKABLE = { pointerEvents: "auto" } as const;

type Anchor = { x: number; y: number; width: number; height: number };

/**
 * Liste déroulante ancrée sous son déclencheur.
 *
 * Écrite ici plutôt qu'empruntée à react-native-reusables : son `select` tient
 * à `@rn-primitives/select`, une dépendance de plus pour un déclencheur, un
 * fond cliquable et une liste d'options — le même calcul que celui déjà fait
 * pour le menu contextuel de la barre latérale (`context-menu.tsx`), dont ce
 * composant reprend la structure.
 */
export function Select<T extends string>({
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
  accessibilityLabel,
}: SelectProps<T>) {
  const { palette } = useTheme();
  const window = viewportInPageSpace(useWindowDimensions());
  const triggerRef = useRef<View>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);

  const selected = options.find((option) => option.value === value) ?? null;

  // Mesure et fenêtre ramenées à l'espace de la page : la taille de texte du compte (« Petit »,
  // « Grand »…) agrandit la page par `zoom`, et la liste s'ouvrait à côté de son déclencheur,
  // ses options hors de portée du clic (Yann, 10 décembre : « Tous les jours » inclicable).
  const openMenu = () => {
    triggerRef.current?.measureInWindow((x, y, width, height) => {
      const corner = toPageSpace({ x, y });
      const size = toPageSpace({ x: width, y: height });
      setAnchor({ x: corner.x, y: corner.y, width: size.x, height: size.y });
    });
  };

  const closeMenu = () => setAnchor(null);

  const height = options.length * ROW_HEIGHT + spacing.xs * 2;
  // Sous le déclencheur, sauf si la liste devait déborder en bas de l'écran :
  // elle remonte alors au-dessus plutôt que de sortir de l'écran.
  const top = anchor
    ? anchor.y + anchor.height + GAP + height > window.height - EDGE
      ? Math.max(EDGE, anchor.y - height - GAP)
      : anchor.y + anchor.height + GAP
    : 0;

  const menuWidth = anchor
    ? Math.min(Math.max(anchor.width, MENU_MIN_WIDTH), window.width - EDGE * 2)
    : 0;
  // Dans le prolongement du déclencheur ; s'il est collé au bord droit, la
  // liste s'aligne sur son bord droit plutôt que de sortir de l'écran.
  const left = anchor
    ? anchor.x + menuWidth > window.width - EDGE
      ? Math.max(EDGE, anchor.x + anchor.width - menuWidth)
      : anchor.x
    : 0;

  return (
    <>
      <Pressable
        ref={triggerRef}
        onPress={openMenu}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={[styles.trigger, { borderColor: palette.border, opacity: disabled ? 0.5 : 1 }]}
      >
        <Text
          numberOfLines={1}
          style={[styles.triggerText, { color: selected ? palette.text : palette.textMuted }]}
        >
          {selected?.label ?? placeholder}
          {selected?.badge ? (
            <Text style={{ color: badgeColor(selected.badge.tone, palette), fontWeight: "700" }}>
              {` ${selected.badge.text}`}
            </Text>
          ) : null}
        </Text>
        <ChevronDown size={16} color={palette.textMuted} />
      </Pressable>

      {anchor ? (
        <Modal transparent visible animationType="none" onRequestClose={closeMenu}>
          {/* Le fond couvre l'écran : un appui n'importe où referme, comme le
              menu contextuel de la barre latérale. */}
          <Pressable
            style={[StyleSheet.absoluteFill, CLICKABLE]}
            onPress={closeMenu}
            accessibilityRole="button"
            accessibilityLabel="Fermer"
          />

          <View
            style={[
              styles.menu,
              CLICKABLE,
              {
                left,
                top,
                width: menuWidth,
                backgroundColor: palette.surfaceElevated,
                borderColor: palette.border,
              },
            ]}
            accessibilityRole="radiogroup"
          >
            {options.map((option) => {
              const isSelected = option.value === value;

              return (
                <Pressable
                  key={option.value}
                  onPress={() => {
                    onChange(option.value);
                    closeMenu();
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={option.label}
                  style={({ pressed }) => [
                    styles.item,
                    pressed ? { backgroundColor: palette.surface } : null,
                  ]}
                >
                  <View style={styles.itemText}>
                    <Text numberOfLines={1} style={[styles.label, { color: palette.text }]}>
                      {option.label}
                      {option.badge ? (
                        <Text
                          style={{
                            color: badgeColor(option.badge.tone, palette),
                            fontWeight: "700",
                          }}
                        >
                          {` ${option.badge.text}`}
                        </Text>
                      ) : null}
                    </Text>
                    {option.description ? (
                      <Text
                        numberOfLines={1}
                        style={[styles.description, { color: palette.textMuted }]}
                      >
                        {option.description}
                      </Text>
                    ) : null}
                  </View>
                  {isSelected ? <Check size={16} color={palette.accent} /> : null}
                </Pressable>
              );
            })}
          </View>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    // Même rayon et même corps que `Input` : dans les réglages, le menu se
    // range dans la même colonne que les champs et doit leur ressembler.
    borderRadius: radius.sm,
  },
  triggerText: { fontFamily: FONT_FAMILY, fontSize: fontSize.sm, flexShrink: 1 },
  menu: {
    position: "absolute",
    padding: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.md,
    boxShadow: "0px 4px 16px rgba(0, 0, 0, 0.18)",
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: ROW_HEIGHT,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
  },
  itemText: { flex: 1, gap: 2 },
  label: { fontFamily: FONT_FAMILY, fontSize: fontSize.sm, fontWeight: fontWeight.medium },
  description: { fontFamily: FONT_FAMILY, fontSize: fontSize.xs },
});
