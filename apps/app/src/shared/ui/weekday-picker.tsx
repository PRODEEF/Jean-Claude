import { Pressable, StyleSheet, Text, View } from "react-native";
import { WEEKDAY_CODES, type WeekdayCode } from "@jc/domain";
import { fontSize, fontWeight, MIN_TOUCH_TARGET, radius, spacing } from "@jc/design";
import { FONT_FAMILY } from "@/shared/lib/fonts";
import { useTheme } from "@/shared/providers/theme-provider";

const INITIALS: Record<WeekdayCode, string> = {
  MO: "L",
  TU: "M",
  WE: "M",
  TH: "J",
  FR: "V",
  SA: "S",
  SU: "D",
};

const NAMES: Record<WeekdayCode, string> = {
  MO: "lundi",
  TU: "mardi",
  WE: "mercredi",
  TH: "jeudi",
  FR: "vendredi",
  SA: "samedi",
  SU: "dimanche",
};

/**
 * Les jours d'une répétition hebdomadaire : sept pastilles, une par jour, qu'on allume ou
 * éteint (« le mardi et le jeudi »). Au moins un jour reste allumé : une série sans jour
 * n'a pas de sens.
 */
export function WeekdayPicker({
  value,
  onChange,
}: {
  value: readonly WeekdayCode[];
  onChange: (days: WeekdayCode[]) => void;
}) {
  const { palette } = useTheme();

  const toggle = (code: WeekdayCode) => {
    const next = value.includes(code) ? value.filter((day) => day !== code) : [...value, code];
    if (next.length === 0) return;
    onChange(WEEKDAY_CODES.filter((day) => next.includes(day)));
  };

  return (
    <View
      style={styles.row}
      accessibilityRole="radiogroup"
      accessibilityLabel="Jours de la semaine"
    >
      {WEEKDAY_CODES.map((code) => {
        const on = value.includes(code);
        return (
          <Pressable
            key={code}
            onPress={() => toggle(code)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={NAMES[code]}
            style={[
              styles.pill,
              {
                backgroundColor: on ? palette.accent : "transparent",
                borderColor: on ? palette.accent : palette.border,
              },
            ]}
          >
            <Text
              style={[styles.initial, { color: on ? palette.accentText : palette.text }]}
              selectable={false}
            >
              {INITIALS[code]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  pill: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: radius.pill,
  },
  initial: { fontFamily: FONT_FAMILY, fontSize: fontSize.sm, fontWeight: fontWeight.medium },
});
