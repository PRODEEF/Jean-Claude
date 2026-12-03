import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { Search, X } from "lucide-react-native";
import { controlHeight, elevation, fontSize, radius, spacing } from "@jc/design";
import { FONT_FAMILY } from "@/shared/lib/fonts";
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

  return (
    <View style={styles.root}>
      <View
        style={[
          styles.field,
          {
            backgroundColor: palette.surface,
            borderColor: focused ? palette.accent : palette.border,
          },
        ]}
      >
        <Search size={16} color={palette.textMuted} />
        <TextInput
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={palette.textMuted}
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
        {value.length > 0 ? (
          <Pressable
            onPress={() => onChange("")}
            accessibilityRole="button"
            accessibilityLabel="Effacer la recherche"
            hitSlop={8}
            style={styles.clear}
          >
            <X size={14} color={palette.textMuted} />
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
