import { Pressable, StyleSheet, Text, View } from "react-native";
import type { LucideIcon } from "lucide-react-native";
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
  const section = SECTIONS[kind];
  const create = useCreateSectionConversation(kind);

  return (
    <ScreenShell title={section.label} scrolls={false}>
      <HomeEmptyState
        icon={section.icon}
        heading={section.heading}
        text={section.text}
        cta={section.cta}
        onCreate={() => create.mutate()}
        pending={create.isPending}
        failed={create.isError}
        bigButton
      />
    </ScreenShell>
  );
}

/** Le corps de l'écran : une illustration, une phrase, un bouton. Commun aux sections et à l'espace collaboratif. */
export function HomeEmptyState({
  icon: SectionIcon,
  heading,
  text,
  cta,
  onCreate,
  pending = false,
  failed = false,
  bigButton = false,
}: {
  icon: LucideIcon;
  heading: string;
  text: string;
  cta: string;
  onCreate: () => void;
  pending?: boolean;
  failed?: boolean;
  /**
   * Le grand carré lui-même est le bouton : bleu, symbole blanc (Yann, 15 décembre), avec le
   * libellé de l'action dessous. Sans cela, le carré en pointillés est une simple illustration.
   */
  bigButton?: boolean;
}) {
  const { palette } = useTheme();

  if (bigButton) {
    return (
      <View style={styles.center}>
        {/* Au survol le carré grossit et s'éclaircit : on comprend que c'est un bouton, pas une
            illustration (Yann, 15 décembre). Du CSS pur, porté par l'enveloppe : la classe posée sur
            le Pressable lui faisait perdre son style. */}
        <View className="transition-transform duration-150 hover:scale-105 hover:brightness-110">
          <Pressable
            onPress={onCreate}
            disabled={pending}
            accessibilityRole="button"
            accessibilityLabel={cta}
            style={({ pressed }) => [
              styles.bigButton,
              { backgroundColor: palette.accent, opacity: pending ? 0.6 : pressed ? 0.85 : 1 },
            ]}
          >
            <SectionIcon size={52} color="#FFFFFF" strokeWidth={1.75} />
            <Text style={styles.launch}>Lancer</Text>
          </Pressable>
        </View>
        {/* Le libellé de l'action fait office de titre : deux lignes semi-grasses se doubleraient. */}
        <Text accessibilityRole="header" style={[styles.cta, { color: palette.text }]}>
          {cta}
        </Text>
        <Text style={[styles.text, { color: palette.textMuted }]}>{text}</Text>
        {failed ? (
          <Text style={[styles.error, { color: palette.danger }]}>
            La création a échoué. Réessayez dans un instant.
          </Text>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.center}>
      <View style={[styles.illustration, { borderColor: palette.border }]}>
        <SectionIcon size={40} color={palette.accent} strokeWidth={1.5} />
      </View>
      <Text style={[styles.heading, { color: palette.text }]}>{heading}</Text>
      <Text style={[styles.text, { color: palette.textMuted }]}>{text}</Text>
      <Button
        onPress={onCreate}
        disabled={pending}
        accessibilityRole="button"
        accessibilityLabel={cta}
      >
        <UiText>{cta}</UiText>
      </Button>
      {failed ? (
        <Text style={[styles.error, { color: palette.danger }]}>
          La création a échoué. Réessayez dans un instant.
        </Text>
      ) : null}
    </View>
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
  bigButton: {
    width: 128,
    height: 128,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.sm,
  },
  launch: {
    fontFamily: FONT_FAMILY,
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
    color: "#FFFFFF",
    marginTop: spacing.xs,
  },
  cta: { fontFamily: FONT_FAMILY, fontSize: fontSize.lg, fontWeight: fontWeight.semibold },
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
