import { StyleSheet, Text, View } from "react-native";
import { fontSize, fontWeight, radius, spacing } from "@jc/design";
import { FONT_FAMILY } from "@/shared/lib/fonts";
import { useTheme } from "@/shared/providers/theme-provider";
import { Button } from "@/shared/ui/button";
import { Text as UiText } from "@/shared/ui/text";
import { ScreenShell } from "@/shared/ui/screen-shell";
import { SECTIONS, type SectionKind } from "./sections";
import { useCreateSectionConversation } from "./use-section-conversations";

/**
 * Écran d'accueil d'une section (Réunion, Visio) : une illustration, une phrase et un bouton qui
 * crée la conversation. Le même écran servira à l'espace collaboratif (Yann, 13 décembre).
 */
export function SectionHome({ kind }: { kind: SectionKind }) {
  const { palette } = useTheme();
  const section = SECTIONS[kind];
  const create = useCreateSectionConversation(kind);

  return (
    <ScreenShell title={section.label} scrolls={false}>
      <View style={styles.center}>
        <View style={[styles.illustration, { borderColor: palette.border }]}>
          <section.icon size={40} color={palette.accent} strokeWidth={1.5} />
        </View>
        <Text style={[styles.heading, { color: palette.text }]}>{section.heading}</Text>
        <Text style={[styles.text, { color: palette.textMuted }]}>{section.text}</Text>
        <Button
          onPress={() => create.mutate()}
          disabled={create.isPending}
          accessibilityRole="button"
          accessibilityLabel={section.cta}
        >
          <UiText>{section.cta}</UiText>
        </Button>
        {create.isError ? (
          <Text style={[styles.error, { color: palette.danger }]}>
            La création a échoué. Réessayez dans un instant.
          </Text>
        ) : null}
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    paddingVertical: spacing.xl * 2,
    paddingHorizontal: spacing.lg,
  },
  illustration: {
    width: 96,
    height: 96,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.sm,
  },
  heading: { fontFamily: FONT_FAMILY, fontSize: fontSize.lg, fontWeight: fontWeight.semibold },
  text: {
    fontFamily: FONT_FAMILY,
    fontSize: fontSize.md,
    textAlign: "center",
    maxWidth: 420,
    marginBottom: spacing.sm,
  },
  error: { fontFamily: FONT_FAMILY, fontSize: fontSize.sm },
});
