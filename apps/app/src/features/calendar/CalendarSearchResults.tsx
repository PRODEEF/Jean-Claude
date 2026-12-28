import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { CalendarDays, ListChecks } from "lucide-react-native";
import type { CalendarSearchResult } from "@jc/domain";
import { spacing } from "@jc/design";
import { formatFullDay, formatTime } from "@/shared/lib/dates";
import { useTheme } from "@/shared/providers/theme-provider";
import { Icon } from "@/shared/ui/icon";
import { Text } from "@/shared/ui/text";

/**
 * Ce que la recherche du bandeau a trouvé : rendez-vous et listes, du plus proche
 * d'aujourd'hui au plus éloigné. Un appui amène le calendrier sur la date du
 * résultat et l'ouvre.
 */
export function CalendarSearchResults({
  results,
  loading,
  onPick,
}: {
  results: CalendarSearchResult[];
  loading: boolean;
  onPick: (result: CalendarSearchResult) => void;
}) {
  const { palette } = useTheme();

  if (results.length === 0) {
    return (
      <View style={styles.empty}>
        <Text className="text-muted-foreground text-sm">
          {loading ? "Recherche…" : "Aucun rendez-vous ni liste ne correspond."}
        </Text>
      </View>
    );
  }

  return (
    <ScrollView keyboardShouldPersistTaps="handled">
      {results.map((result) => (
        <Pressable
          key={`${result.kind}:${result.id}`}
          onPress={() => onPick(result)}
          accessibilityRole="button"
          accessibilityLabel={`${result.kind === "list" ? "Liste" : "Rendez-vous"} ${result.title}${
            result.at ? `, ${when(result)}` : ""
          }`}
          style={({ pressed }) => [
            styles.row,
            { borderBottomColor: palette.border },
            pressed ? { backgroundColor: palette.surface } : null,
          ]}
        >
          <Icon
            as={result.kind === "list" ? ListChecks : CalendarDays}
            size={16}
            className="text-muted-foreground"
          />
          <View style={styles.text}>
            {/* Couleur du thème posée à la main : dans la fenêtre de recherche (une Modal), les
                variables de couleur de NativeWind n'arrivent pas et le titre sortait en gris foncé. */}
            <Text numberOfLines={1} className="text-sm font-medium" style={{ color: palette.text }}>
              {result.title}
            </Text>
            <Text numberOfLines={1} className="text-muted-foreground text-xs">
              {result.at ? when(result) : "Sans date"}
              {result.hint ? ` · ${result.hint}` : ""}
            </Text>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function when(result: CalendarSearchResult): string {
  if (!result.at) return "";
  const day = formatFullDay(new Date(result.at));
  return result.allDay ? day : `${day}, ${formatTime(result.at)}`;
}

const styles = StyleSheet.create({
  empty: { padding: spacing.lg },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
  },
  text: { flex: 1, minWidth: 0, gap: 2 },
});
