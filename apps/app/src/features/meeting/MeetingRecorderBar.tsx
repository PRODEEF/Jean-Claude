import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Rect } from "react-native-svg";
import { fontSize, fontWeight, radius, spacing } from "@jc/design";
import { FONT_FAMILY } from "@/shared/lib/fonts";
import { useTheme } from "@/shared/providers/theme-provider";
import { stopMeetingRecording, useMeetingRecorder } from "./meeting-recorder";

const BAR = 3;
const GAP = 3;
const HEIGHT = 44;

/** « 12:34 » : le temps écoulé depuis le début de l'enregistrement. */
function clock(ms: number): string {
  const total = Math.floor(ms / 1000);
  const minutes = Math.floor(total / 60);
  return `${String(minutes).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/**
 * Le bandeau de la réunion enregistrée : un point rouge, le temps écoulé, une ligne audio qui défile
 * avec le niveau réel du micro, et le bouton pour arrêter (Yann, 15 décembre). N'apparaît que sur la
 * conversation de la réunion enregistrée.
 */
export function MeetingRecorderBar({ conversationId }: { conversationId: string }) {
  const { palette } = useTheme();
  const recorder = useMeetingRecorder();
  const [width, setWidth] = useState(0);

  if (recorder.status === "idle" || recorder.conversationId !== conversationId) return null;

  if (recorder.status === "starting") {
    return (
      <View style={[styles.band, { borderColor: palette.border }]}>
        <Text style={[styles.message, { color: palette.textMuted }]}>
          Démarrage du micro… autorisez-le si votre navigateur le demande.
        </Text>
      </View>
    );
  }

  if (recorder.status === "error") {
    return (
      <View style={[styles.band, { borderColor: palette.border }]}>
        <Text style={[styles.message, { color: palette.danger }]}>{recorder.error}</Text>
      </View>
    );
  }

  const recording = recorder.status === "recording";
  const count = Math.max(1, Math.floor(width / (BAR + GAP)));
  // La ligne se remplit de droite à gauche : le niveau le plus récent est au bord droit.
  const shown = recorder.levels.slice(-count);
  const offset = count - shown.length;

  return (
    <View style={[styles.band, { borderColor: palette.border, backgroundColor: palette.surface }]}>
      <View style={styles.head}>
        <View style={styles.status}>
          <View
            style={[styles.dot, { backgroundColor: recording ? "#EF4444" : palette.textMuted }]}
          />
          <Text style={[styles.label, { color: palette.text }]}>
            {recording ? "Enregistrement en cours" : "Enregistrement terminé"}
          </Text>
          <Text style={[styles.clock, { color: palette.textMuted }]}>
            {clock(recorder.elapsedMs)}
          </Text>
        </View>

        {recording ? (
          <Pressable
            onPress={stopMeetingRecording}
            accessibilityRole="button"
            accessibilityLabel="Arrêter l'enregistrement"
            style={[styles.stop, { backgroundColor: palette.accent }]}
          >
            <View style={styles.stopSquare} />
            <Text style={styles.stopLabel}>Arrêter l'enregistrement</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.line} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {width > 0 ? (
          <Svg width={width} height={HEIGHT}>
            {Array.from({ length: count }, (_unused, slot) => {
              const level = slot >= offset ? (shown[slot - offset] ?? 0) : 0;
              const bar = Math.max(2, level * HEIGHT);
              return (
                <Rect
                  key={slot}
                  x={slot * (BAR + GAP)}
                  y={(HEIGHT - bar) / 2}
                  width={BAR}
                  height={bar}
                  rx={1.5}
                  fill={recording ? palette.accent : palette.textMuted}
                  opacity={slot >= offset ? 1 : 0.25}
                />
              );
            })}
          </Svg>
        ) : null}
      </View>

      {!recording ? (
        <Text
          style={[
            styles.note,
            { color: recorder.processing === "error" ? palette.danger : palette.textMuted },
          ]}
        >
          {recorder.processing === "transcribing"
            ? "Transcription en cours… Les résumés, les actions et le transcript arrivent dans cette conversation."
            : recorder.processing === "writing"
              ? "Rédaction du résumé, des actions et du transcript…"
              : recorder.processing === "done"
                ? "C'est prêt : résumés, actions à mener et transcript sont dans la conversation."
                : (recorder.error ?? "")}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  band: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  status: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  label: { fontFamily: FONT_FAMILY, fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  clock: { fontFamily: FONT_FAMILY, fontSize: fontSize.md },
  stop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    minHeight: 40,
    borderRadius: radius.md,
  },
  stopSquare: { width: 12, height: 12, borderRadius: 2, backgroundColor: "#FFFFFF" },
  stopLabel: {
    fontFamily: FONT_FAMILY,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
    color: "#FFFFFF",
  },
  link: { fontFamily: FONT_FAMILY, fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
  line: { height: HEIGHT, width: "100%" },
  message: { fontFamily: FONT_FAMILY, fontSize: fontSize.sm },
  note: { fontFamily: FONT_FAMILY, fontSize: fontSize.sm },
});
