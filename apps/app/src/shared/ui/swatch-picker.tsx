import { Pressable, View } from "react-native";
import { Check } from "lucide-react-native";
import { LIST_COLORS, MIN_TOUCH_TARGET } from "@jc/design";
import { useTheme } from "@/shared/providers/theme-provider";
import { Text } from "@/shared/ui/text";

/**
 * Choix d'une couleur dans la palette fixe, « Par défaut » en tête.
 *
 * « Par défaut » est la valeur `null` : l'apparence habituelle, qui suit la couleur
 * d'assistant plutôt que d'en figer une copie.
 */
export function SwatchPicker({
  value,
  onChange,
  label = "Couleur",
}: {
  value: string | null;
  onChange: (hex: string | null) => void;
  label?: string;
}) {
  const { palette } = useTheme();
  const options: { hex: string | null; name: string }[] = [
    { hex: null, name: "Par défaut" },
    ...LIST_COLORS,
  ];

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      className="flex-row flex-wrap gap-1"
    >
      {options.map((option) => {
        const selected = (value ?? null) === option.hex;
        return (
          <Pressable
            key={option.name}
            onPress={() => onChange(option.hex)}
            accessibilityRole="radio"
            accessibilityLabel={option.name}
            accessibilityState={{ selected }}
            // Une pastille de 28 pt dans une zone d'appui de 44 pt.
            style={{ minWidth: MIN_TOUCH_TARGET, minHeight: MIN_TOUCH_TARGET }}
            className="items-center justify-center"
          >
            {option.hex === null ? (
              // « Par défaut » se lit en toutes lettres : une pastille de la couleur
              // d'assistant seule ne dirait pas qu'on n'a rien choisi.
              <View
                style={{
                  borderColor: selected ? palette.text : palette.border,
                  borderWidth: selected ? 2 : 1,
                }}
                className="h-7 justify-center rounded-full px-3"
              >
                <Text className="text-xs">Par défaut</Text>
              </View>
            ) : (
              <View
                style={{
                  backgroundColor: option.hex,
                  borderColor: selected ? palette.text : palette.border,
                  borderWidth: selected ? 2 : 1,
                }}
                className="size-7 items-center justify-center rounded-full"
              >
                {selected ? <Check size={14} color="#FFFFFF" /> : null}
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}
