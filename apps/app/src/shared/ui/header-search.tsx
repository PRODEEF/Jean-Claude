import { useEffect, useRef, useState, type ReactNode } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Search, X } from "lucide-react-native";
import { controlHeight, elevation, fontSize, radius, spacing } from "@jc/design";
import { FONT_FAMILY } from "@/shared/lib/fonts";
import { useShortcuts } from "@/shared/providers/shortcuts";
import { useTheme } from "@/shared/providers/theme-provider";

export type HeaderSearch = {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  accessibilityLabel: string;
  /**
   * Résultats posés sous la barre, quand la recherche en a (le calendrier). Les
   * listes, elles, se filtrent d'elles-mêmes : rien à poser.
   */
  results?: ReactNode;
};

/** Largeur au-delà de laquelle la barre ne s'étire plus, comme celle d'Outlook. */
export const HEADER_SEARCH_MAX_WIDTH = 560;

/**
 * Barre de recherche du bandeau de tête (Yann, 3 décembre : « une search bar
 * dans le header », sur le modèle d'Outlook).
 *
 * Même place sur les écrans qui en ont une, pour qu'on la retrouve sans la
 * chercher. Échap la vide ; la croix aussi.
 */
export function HeaderSearchBar({
  value,
  onChange,
  placeholder,
  accessibilityLabel,
  results,
  autoFocus = false,
}: HeaderSearch & { autoFocus?: boolean }) {
  const { palette } = useTheme();
  const [focused, setFocused] = useState(false);
  const input = useRef<TextInput>(null);
  const { registerSearchField } = useShortcuts();

  // Cmd/Ctrl + F amène ici, texte sélectionné : on retape par-dessus sans effacer.
  useEffect(
    () =>
      registerSearchField(() => {
        input.current?.focus();
        if (Platform.OS === "web") (input.current as unknown as HTMLInputElement | null)?.select();
      }),
    [registerSearchField],
  );

  const hint = Platform.OS === "web" && !focused && value.length === 0 ? findShortcut() : null;

  return (
    <View style={styles.root}>
      <View
        style={[
          styles.field,
          {
            // La barre se détache du bandeau : fond teinté de l'accent et trait d'accent,
            // pour qu'on la voie avant tout le reste (Yann, 3 décembre).
            backgroundColor: palette.accentSoft,
            borderColor: palette.accent,
            boxShadow: focused ? `0 0 0 3px ${palette.accent}40` : "none",
          },
        ]}
      >
        <Search size={16} color={palette.accentSoftText} />
        <TextInput
          ref={input}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={placeholderColor(palette.accentSoftText)}
          accessibilityLabel={accessibilityLabel}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          autoFocus={autoFocus}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyPress={(event) => {
            if (event.nativeEvent.key === "Escape") onChange("");
          }}
          // Le cadre est porté par le champ englobant : celui du navigateur ferait double trait.
          className="web:outline-none"
          style={[styles.input, { color: palette.text }]}
        />
        {hint ? (
          <Text
            accessibilityElementsHidden
            importantForAccessibility="no"
            style={[styles.hint, { color: palette.accentSoftText, borderColor: palette.accent }]}
          >
            {hint}
          </Text>
        ) : null}
        {value.length > 0 ? (
          <Pressable
            onPress={() => onChange("")}
            accessibilityRole="button"
            accessibilityLabel="Effacer la recherche"
            hitSlop={8}
            style={styles.clear}
          >
            <X size={14} color={palette.accentSoftText} />
          </Pressable>
        ) : null}
      </View>

      {results ? (
        <View
          style={[
            styles.results,
            {
              backgroundColor: palette.surfaceElevated,
              borderColor: palette.border,
              boxShadow: elevation.floating.web,
            },
          ]}
        >
          {results}
        </View>
      ) : null}
    </View>
  );
}

/** Le raccourci à afficher : ⌘F sur Mac, Ctrl F ailleurs. */
function findShortcut(): string {
  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  return mac ? "⌘F" : "Ctrl F";
}

/** Le texte d'invite : l'encre de l'aplat à 70 %, pour rester lisible sur la teinte d'accent. */
function placeholderColor(ink: string): string {
  return `${ink}B3`;
}

const styles = StyleSheet.create({
  root: { width: "100%", maxWidth: HEADER_SEARCH_MAX_WIDTH, position: "relative" },
  field: {
    height: controlHeight.default,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  input: { flex: 1, fontFamily: FONT_FAMILY, fontSize: fontSize.md, minWidth: 0 },
  hint: {
    fontFamily: FONT_FAMILY,
    fontSize: fontSize.xs,
    paddingHorizontal: spacing.xs,
    paddingVertical: 1,
    borderWidth: 1,
    borderRadius: radius.sm,
    opacity: 0.8,
  },
  clear: { width: 24, height: 24, alignItems: "center", justifyContent: "center" },
  results: {
    position: "absolute",
    top: controlHeight.default + spacing.xs,
    left: 0,
    right: 0,
    maxHeight: 420,
    borderWidth: 1,
    borderRadius: radius.md,
    overflow: "hidden",
    zIndex: 20,
  },
});
