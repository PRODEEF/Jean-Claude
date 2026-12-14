import { useId, useState } from "react";
import { Pressable, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { buildPalette } from "@jc/design";
import {
  WAVE_PALETTE_KEYS,
  WAVE_PALETTES,
  WAVE_STYLE_LABELS,
  WAVE_STYLES,
  waveColors,
  type WaveColors,
  type WavePalette,
  type WaveSettings,
} from "@jc/domain";
import { WaveView } from "@/features/voice/WaveView";
import { useTheme } from "@/shared/providers/theme-provider";
import { ColorPicker } from "@/shared/ui/color-picker";
import { Text } from "@/shared/ui/text";

/** Le fond de l'aperçu : toujours sombre, comme le voile de la voix, quel que soit le thème. */
const PREVIEW_BACKGROUND = "#07070C";

/** L'onde telle qu'elle se verra pendant que Jean-Claude parle, avec les réglages en cours. */
export function WavePreview({ settings }: { settings: WaveSettings }) {
  const { palette } = useTheme();
  const accent = buildPalette("dark", palette.accent).accent;
  return (
    <View
      className="overflow-hidden rounded-xl"
      style={{ backgroundColor: PREVIEW_BACKGROUND, padding: 12 }}
    >
      <WaveView settings={settings} state="speaking" accent={accent} height={150} />
    </View>
  );
}

/** Le choix du type d'onde : une vignette par famille, dessinée avec les couleurs en cours. */
export function WaveStylePicker({
  settings,
  onChange,
}: {
  settings: WaveSettings;
  onChange: (style: WaveSettings["style"]) => void;
}) {
  const { palette } = useTheme();
  const accent = buildPalette("dark", palette.accent).accent;
  return (
    <View className="flex-row flex-wrap gap-3 px-4 py-3">
      {WAVE_STYLES.map((style) => {
        const selected = settings.style === style;
        return (
          <Pressable
            key={style}
            onPress={() => onChange(style)}
            accessibilityRole="button"
            accessibilityLabel={`Onde ${WAVE_STYLE_LABELS[style]}`}
            accessibilityState={{ selected }}
            className="gap-1"
            style={{ width: 96 }}
          >
            <View
              className="overflow-hidden rounded-lg"
              style={{
                backgroundColor: PREVIEW_BACKGROUND,
                borderWidth: 2,
                borderColor: selected ? palette.accent : "transparent",
                paddingHorizontal: 4,
              }}
            >
              <WaveView
                settings={{ ...settings, style }}
                state="speaking"
                accent={accent}
                height={48}
                still
              />
            </View>
            <Text className={selected ? "text-xs font-semibold" : "text-xs text-muted-foreground"}>
              {WAVE_STYLE_LABELS[style]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Swatch({ colors, width = 64 }: { colors: WaveColors; width?: number }) {
  const id = `swatch-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <Svg width={width} height={24}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={colors[0]} />
          <Stop offset="0.5" stopColor={colors[1]} />
          <Stop offset="1" stopColor={colors[2]} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width={width} height={24} rx={12} fill={`url(#${id})`} />
    </Svg>
  );
}

const EXTRA_CHOICES: { key: WavePalette; label: string }[] = [
  { key: "accent", label: "Ma couleur" },
  { key: "custom", label: "Sur mesure" },
];

/** Les couleurs : des dégradés prêts, la couleur d'assistant, ou trois couleurs au choix. */
export function WavePalettePicker({
  settings,
  onChange,
}: {
  settings: WaveSettings;
  onChange: (patch: Partial<WaveSettings>) => void;
}) {
  const { palette } = useTheme();
  const accent = buildPalette("dark", palette.accent).accent;
  const [editing, setEditing] = useState(0);

  const choices: { key: WavePalette; label: string; colors: WaveColors }[] = [
    ...WAVE_PALETTE_KEYS.map((key) => ({
      key: key as WavePalette,
      label: WAVE_PALETTES[key].label,
      colors: WAVE_PALETTES[key].colors,
    })),
    ...EXTRA_CHOICES.map(({ key, label }) => ({
      key,
      label,
      colors: waveColors({ ...settings, palette: key }, accent),
    })),
  ];

  return (
    <View className="gap-3 px-4 py-3">
      <View className="flex-row flex-wrap gap-3">
        {choices.map(({ key, label, colors }) => {
          const selected = settings.palette === key;
          return (
            <Pressable
              key={key}
              onPress={() => onChange({ palette: key })}
              accessibilityRole="button"
              accessibilityLabel={`Couleurs ${label}`}
              accessibilityState={{ selected }}
              className="items-center gap-1 rounded-lg p-1"
              style={{
                borderWidth: 2,
                borderColor: selected ? palette.accent : "transparent",
              }}
            >
              <Swatch colors={colors} />
              <Text
                className={selected ? "text-xs font-semibold" : "text-xs text-muted-foreground"}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {settings.palette === "custom" ? (
        <View className="gap-3">
          <View className="flex-row gap-3">
            {settings.custom.map((color, index) => (
              <Pressable
                key={index}
                onPress={() => setEditing(index)}
                accessibilityRole="button"
                accessibilityLabel={`Couleur ${index + 1} du dégradé`}
                accessibilityState={{ selected: editing === index }}
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: color,
                  borderWidth: 3,
                  borderColor: editing === index ? palette.text : palette.border,
                }}
              />
            ))}
          </View>
          <ColorPicker
            key={editing}
            value={settings.custom[editing] ?? settings.custom[0]}
            onChange={(hex) => {
              const next: [string, string, string] = [...settings.custom];
              next[editing] = hex;
              onChange({ custom: next });
            }}
          />
        </View>
      ) : null}
    </View>
  );
}
