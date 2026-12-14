import { ScrollView } from "react-native";
import { Button } from "@/shared/ui/button";
import { Text } from "@/shared/ui/text";

/**
 * Les rubriques des réglages, rangées dans la marge 2 : un appui amène à la rubrique (Yann,
 * 14 décembre : « trop de réglages », le bandeau porte les titres).
 */
export function SettingsNav({
  titles,
  onSelect,
}: {
  titles: string[];
  onSelect: (title: string) => void;
}) {
  return (
    <ScrollView className="flex-1" contentContainerClassName="gap-1 px-3 pb-4 pt-1">
      {titles.map((title) => (
        <Button
          key={title}
          variant="ghost"
          onPress={() => onSelect(title)}
          accessibilityLabel={`Aller à ${title}`}
          className="justify-start px-3"
        >
          <Text className="flex-1 text-sm font-medium text-foreground" numberOfLines={1}>
            {title}
          </Text>
        </Button>
      ))}
    </ScrollView>
  );
}
