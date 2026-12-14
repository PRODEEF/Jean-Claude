import { useEffect, useId, useState } from "react";
import { View, type LayoutChangeEvent } from "react-native";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";
import {
  simulatedLevel,
  WAVE_SPEED_FACTOR,
  waveColors,
  waveformSamples,
  waveShapes,
  type VoiceState,
  type WaveSettings,
  type WaveThickness,
} from "@jc/domain";

/** Épaisseur du trait de base, en points, selon le réglage. */
const THICKNESS: Record<WaveThickness, number> = { fine: 1.5, medium: 3, bold: 5 };
/** Échantillons de l'onde : assez pour une courbe lisse, peu pour rester fluide sur un téléphone. */
const SAMPLES = 96;
/** Images par seconde : le dessin se refait à chaque image, 30 suffisent à l'œil. */
const FRAME_MS = 33;
/** Niveau de l'onde quand elle ne suit pas la voix : assez haut pour bien remplir l'écran. */
const STEADY_LEVEL = 0.38;

/**
 * L'onde de la voix, dessinée d'après les réglages de l'utilisateur (type, couleurs, dégradé,
 * épaisseur, halo, miroir).
 *
 * `still` fige l'onde sur un instant : les petites vignettes du choix de dessin n'ont pas besoin
 * de bouger, et vingt ondes animées d'un coup coûteraient cher sur un téléphone.
 */
export function WaveView({
  settings,
  state,
  accent,
  height,
  level,
  still = false,
}: {
  settings: WaveSettings;
  state: VoiceState;
  /** Couleur d'assistant du compte, pour la palette « accent ». */
  accent: string;
  height: number;
  /** Niveau sonore réel, quand une source le donne ; sinon un niveau simulé suit l'état. */
  level?: number | undefined;
  still?: boolean;
}) {
  // Un identifiant par onde : plusieurs ondes dans une même page (l'aperçu et les vignettes) se
  // partageraient sinon le dégradé de la première.
  const gradientId = `wave-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [width, setWidth] = useState(0);
  const [seconds, setSeconds] = useState(1.2);

  useEffect(() => {
    if (still) return;
    const started = Date.now();
    const timer = setInterval(() => setSeconds((Date.now() - started) / 1000), FRAME_MS);
    return () => clearInterval(timer);
  }, [still]);

  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);

  const colors = waveColors(settings, accent);
  // La vitesse de vibration étire ou resserre le temps de l'onde, rythme des syllabes compris.
  const time = still ? seconds : seconds * WAVE_SPEED_FACTOR[settings.speed];
  // Gonflé : une onde au niveau brut occupait un tiers de sa hauteur, loin de « une bonne partie de
  // l'écran » (Yann, 14 décembre).
  // Sans « suivre la voix », l'amplitude reste constante : l'onde ondule sans gonfler ni retomber.
  const followed = level ?? simulatedLevel(time, state);
  const raw = still ? 0.75 : settings.followVoice || state === "idle" ? followed : STEADY_LEVEL;
  const current = Math.min(1, raw * 1.7);
  // Un filet de repos quand la voix se tait : l'onde ne disparaît pas, elle respire.
  const samples = waveformSamples(time, state === "idle" && !still ? 0.06 : current, SAMPLES);
  const thickness = THICKNESS[settings.thickness];
  const shapes =
    width > 0
      ? waveShapes(settings.style, {
          samples,
          width,
          height,
          thickness,
          mirror: settings.mirror,
          seconds: time,
        })
      : [];
  const horizontal = settings.gradient === "horizontal";

  return (
    <View style={{ width: "100%", height }} onLayout={onLayout} accessibilityElementsHidden>
      {width > 0 ? (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient
              id={gradientId}
              gradientUnits="userSpaceOnUse"
              x1="0"
              y1="0"
              x2={horizontal ? String(width) : "0"}
              y2={horizontal ? "0" : String(height)}
            >
              <Stop offset="0" stopColor={colors[0]} />
              <Stop offset="0.5" stopColor={colors[1]} />
              <Stop offset="1" stopColor={colors[2]} />
            </LinearGradient>
          </Defs>
          {shapes.flatMap((shape, index) => {
            const common = {
              d: shape.d,
              strokeLinecap: "round" as const,
              strokeLinejoin: "round" as const,
            };
            const parts = [];
            if (settings.glow && shape.halo !== false) {
              parts.push(
                shape.stroke ? (
                  <Path
                    key={`g-${index}`}
                    {...common}
                    fill="none"
                    stroke={`url(#${gradientId})`}
                    strokeWidth={thickness * shape.weight * 4}
                    strokeOpacity={shape.opacity * 0.16}
                  />
                ) : (
                  <Path
                    key={`g-${index}`}
                    d={shape.d}
                    fill={`url(#${gradientId})`}
                    fillOpacity={shape.opacity * 0.2}
                  />
                ),
              );
            }
            parts.push(
              shape.stroke ? (
                <Path
                  key={`l-${index}`}
                  {...common}
                  fill="none"
                  stroke={`url(#${gradientId})`}
                  strokeWidth={Math.max(0.6, thickness * shape.weight)}
                  strokeOpacity={shape.opacity}
                />
              ) : (
                <Path
                  key={`l-${index}`}
                  d={shape.d}
                  fill={`url(#${gradientId})`}
                  fillOpacity={shape.opacity}
                />
              ),
            );
            return parts;
          })}
        </Svg>
      ) : null}
    </View>
  );
}
