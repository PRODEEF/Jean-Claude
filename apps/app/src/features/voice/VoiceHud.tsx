import { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from "react-native-svg";
import { buildPalette, lightenAccent } from "@jc/design";
import { simulatedLevel, waveformSamples, type VoiceState } from "@jc/domain";
import { useTheme } from "@/shared/providers/theme-provider";

/** Largeur du dessin : la sphère, l'onde et les sous-titres tiennent dans un carré de cette taille. */
const SIZE = 340;
const CENTER = SIZE / 2;
const SPHERE_RADIUS = 78;
/** Points de la sphère : assez pour qu'elle se lise en volume, peu pour rester fluide sur un téléphone. */
const DOT_COUNT = 150;
const WAVE_POINTS = 72;
const WAVE_HEIGHT = 46;
/** Images par seconde : le dessin se refait à chaque image, 30 suffisent à l'œil et ménagent l'appareil. */
const FRAME_MS = 33;

/** Répartition régulière de points sur une sphère (spirale de Fibonacci). */
function fibonacciSphere(count: number): { x: number; y: number; z: number }[] {
  const golden = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: count }, (_, i) => {
    const y = 1 - (i / (count - 1)) * 2;
    const radius = Math.sqrt(1 - y * y);
    const theta = golden * i;
    return { x: Math.cos(theta) * radius, y, z: Math.sin(theta) * radius };
  });
}

/** Un petit cercle plein écrit en tracé : des centaines de points tiennent ainsi en trois éléments. */
function dot(x: number, y: number, r: number): string {
  return `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
}

/** Arc de cercle, de `from` à `to` radians. */
function arc(radius: number, from: number, to: number): string {
  const x1 = CENTER + radius * Math.cos(from);
  const y1 = CENTER + radius * Math.sin(from);
  const x2 = CENTER + radius * Math.cos(to);
  const y2 = CENTER + radius * Math.sin(to);
  const large = to - from > Math.PI ? 1 : 0;
  return `M${x1.toFixed(1)} ${y1.toFixed(1)}A${radius} ${radius} 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

export type VoiceHudProps = {
  state: VoiceState;
  /** Sous-titre à afficher, déjà découpé (`subtitleAt`). */
  subtitle: string;
  /** Nom de l'assistant, écrit en capitales espacées au-dessus de la sphère. */
  title: string;
  /**
   * Niveau sonore réel, entre 0 et 1, quand une source audio le donne. Sans lui, un niveau
   * simulé suit l'état.
   */
  level?: number;
};

/**
 * Écran de voix : une sphère de points qui tourne, une onde lumineuse, des sous-titres mot à mot.
 *
 * Style demandé par Yann (5 décembre, vidéo de référence « Jarvis »). Toujours sombre, quel que
 * soit le thème : la lumière d'une onde ne se lit pas sur fond blanc. La couleur suit celle de
 * l'assistant choisie dans les réglages, pas un cyan fixe.
 *
 * Prototype : le niveau est simulé, la sphère se redessine à 30 images par seconde. Pas encore
 * branché à la voix ni au micro.
 */
export function VoiceHud({ state, subtitle, title, level }: VoiceHudProps) {
  const { palette } = useTheme();
  // Sur un petit téléphone, le dessin se réduit plutôt que de déborder (la fenêtre garde 16 pt de chaque côté).
  const side = Math.min(SIZE, useWindowDimensions().width - 64);
  // Le fond et la lumière viennent de la palette sombre de l'accent choisi, jamais de valeurs en dur.
  const dark = useMemo(() => buildPalette("dark", palette.accent), [palette.accent]);
  const glow = dark.accent;
  // Le cœur chaud : la lueur est dans la couleur choisie, ce qui brille en est la version éclaircie.
  const bright = useMemo(() => lightenAccent(glow, 0.55), [glow]);
  const dots = useMemo(() => fibonacciSphere(DOT_COUNT), []);

  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setSeconds((Date.now() - started) / 1000), FRAME_MS);
    return () => clearInterval(timer);
  }, []);

  const current = level ?? simulatedLevel(seconds, state);

  // Sphère : rotation autour de l'axe vertical, points de devant plus lumineux que ceux de derrière.
  const angle = seconds * (state === "thinking" ? 1.1 : 0.45);
  const front: string[] = [];
  const middle: string[] = [];
  const back: string[] = [];
  const spread = SPHERE_RADIUS * (1 + current * 0.1);
  for (const point of dots) {
    const x = point.x * Math.cos(angle) + point.z * Math.sin(angle);
    const z = -point.x * Math.sin(angle) + point.z * Math.cos(angle);
    const px = CENTER + x * spread;
    const py = CENTER + point.y * spread;
    const depth = (z + 1) / 2;
    if (depth > 0.66) front.push(dot(px, py, 1.9));
    else if (depth > 0.33) middle.push(dot(px, py, 1.5));
    else back.push(dot(px, py, 1.1));
  }

  // Anneaux : arcs fins qui tournent à des vitesses différentes, en sens opposés.
  const ringA = angle * 0.8;
  const ringB = -angle * 0.55;

  // Onde : ligne continue qui part des deux bords, plate quand la voix se tait.
  const samples = waveformSamples(seconds, state === "idle" ? 0 : current, WAVE_POINTS);
  const waveY = SIZE - 70;
  const wave = samples
    .map((sample, i) => {
      const x = (i / (WAVE_POINTS - 1)) * SIZE;
      const y = waveY - sample * WAVE_HEIGHT;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join("");

  return (
    <View style={[styles.root, { backgroundColor: dark.background }]}>
      <Text style={[styles.title, { color: bright }]} accessibilityRole="header">
        {title.toUpperCase().split("").join(" ")}
      </Text>

      <Svg width={side} height={side} viewBox={`0 0 ${SIZE} ${SIZE}`} style={styles.drawing}>
        <Defs>
          <RadialGradient id="core" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={bright} stopOpacity="1" />
            <Stop offset="0.3" stopColor={glow} stopOpacity="0.55" />
            <Stop offset="1" stopColor={glow} stopOpacity="0" />
          </RadialGradient>
        </Defs>

        <Circle
          cx={CENTER}
          cy={CENTER}
          r={SPHERE_RADIUS * (0.5 + current * 0.9)}
          fill="url(#core)"
        />

        <Path d={back.join("")} fill={glow} opacity={0.28} />
        <Path d={middle.join("")} fill={glow} opacity={0.55} />
        <Path d={front.join("")} fill={bright} opacity={0.95} />

        <Path
          d={arc(112, ringA, ringA + Math.PI * 1.15)}
          stroke={glow}
          strokeOpacity={0.55}
          strokeWidth={1}
          fill="none"
          strokeLinecap="round"
        />
        <Path
          d={arc(128, ringB, ringB + Math.PI * 0.8)}
          stroke={glow}
          strokeOpacity={0.35}
          strokeWidth={1}
          fill="none"
          strokeLinecap="round"
        />

        {/* L'onde est dessinée deux fois : un trait large et pâle pour la lueur, un fin et vif pour la ligne. */}
        <Path
          d={wave}
          stroke={glow}
          strokeOpacity={0.25}
          strokeWidth={7}
          fill="none"
          strokeLinejoin="round"
        />
        <Path
          d={wave}
          stroke={bright}
          strokeOpacity={0.95}
          strokeWidth={1.6}
          fill="none"
          strokeLinejoin="round"
        />
      </Svg>

      <View style={styles.subtitleBox} accessibilityLiveRegion="polite">
        <Text style={[styles.subtitle, { color: bright }]}>{subtitle}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 28,
    gap: 6,
    overflow: "hidden",
  },
  title: { fontSize: 12, letterSpacing: 4, fontWeight: "600", opacity: 0.85 },
  drawing: { marginTop: 4 },
  subtitleBox: {
    minHeight: 56,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  subtitle: { fontSize: 20, fontWeight: "700", textAlign: "center" },
});
