import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { buildPalette, lightenAccent } from "@jc/design";
import { type VoiceState } from "@jc/domain";
import { useVoiceWaveSettings } from "@/shared/lib/voice-wave-settings";
import { useTheme } from "@/shared/providers/theme-provider";
import { WaveView } from "./WaveView";

export type VoiceHudProps = {
  state: VoiceState;
  /** Sous-titre à afficher, déjà découpé (`subtitleAt`). */
  subtitle: string;
  /** Nom de l'assistant, écrit en capitales espacées au-dessus de l'onde. */
  title: string;
  /**
   * Niveau sonore réel, entre 0 et 1, quand une source audio le donne. Sans lui, un niveau
   * simulé suit l'état.
   */
  level?: number;
};

/**
 * Écran de voix : l'onde sur une bonne partie de l'écran, les sous-titres mot à mot dessous.
 *
 * Sans fond propre : la fenêtre pose un filtre sombre sur l'interface, et l'onde s'y détache en
 * transparence (demande de Yann, 14 décembre). Le dessin — type, couleurs, dégradé, épaisseur —
 * est celui que l'utilisateur règle dans « Voix ». Le niveau est simulé tant qu'aucune source
 * audio ne le donne.
 */
export function VoiceHud({ state, subtitle, title, level }: VoiceHudProps) {
  const { palette } = useTheme();
  const [settings] = useVoiceWaveSettings();
  const { height: windowHeight } = useWindowDimensions();
  const dark = buildPalette("dark", palette.accent);
  const bright = lightenAccent(dark.accent, 0.55);
  // Une bonne partie de l'écran, bornée : trop haute, l'onde mange les sous-titres sur un téléphone.
  const waveHeight = Math.max(180, Math.min(420, Math.round(windowHeight * 0.4)));

  return (
    <View style={styles.root}>
      <Text style={[styles.title, { color: bright }]} accessibilityRole="header">
        {title.toUpperCase().split("").join(" ")}
      </Text>

      <WaveView
        settings={settings}
        state={state}
        accent={dark.accent}
        height={waveHeight}
        level={level}
      />

      <View style={styles.subtitleBox} accessibilityLiveRegion="polite">
        <Text style={[styles.subtitle, { color: "#FFFFFF" }]}>{subtitle}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: "100%", alignItems: "center", justifyContent: "center", gap: 16 },
  title: { fontSize: 12, letterSpacing: 4, fontWeight: "600", opacity: 0.85 },
  subtitleBox: {
    minHeight: 72,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    maxWidth: 900,
  },
  subtitle: { fontSize: 26, fontWeight: "700", textAlign: "center" },
});
