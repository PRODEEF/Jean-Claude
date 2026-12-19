import { useState } from "react";
import { ScrollView, View } from "react-native";
import { Check, ChevronDown } from "lucide-react-native";
import type { ListPeriod } from "@jc/domain";
import { Button } from "@/shared/ui/button";
import { ContextMenu, type ContextMenuItem } from "@/shared/ui/context-menu";
import { Icon } from "@/shared/ui/icon";
import { Text } from "@/shared/ui/text";
import type { FolderChoice } from "@/shared/hooks/use-folder-choices";

export type FolderFilterBarProps = {
  /** Dossiers proposés — déjà réduits à ceux qui portent une liste. */
  folders: FolderChoice[];
  /** Vrai s'il existe au moins une liste rangée nulle part. */
  hasUnfiled: boolean;
  /** `undefined` = tous les dossiers, `null` = celles rangées nulle part. */
  value: string | null | undefined;
  onChange: (value: string | null | undefined) => void;
  /** Période retenue : `undefined` = toutes les dates. */
  period: ListPeriod | undefined;
  onPeriodChange: (period: ListPeriod | undefined) => void;
};

const PERIODS: { value: ListPeriod; label: string }[] = [
  { value: "past", label: "Passé" },
  { value: "undated", label: "Sans date" },
];

/**
 * Filtre par dossier de l'onglet Mes listes.
 *
 * Les dossiers tiennent dans un menu déroulant : des boutons alignés, un par
 * dossier, prenaient la place des tâches dès que les dossiers se multipliaient.
 * Passé et Sans date restent des boutons, ce sont des périodes.
 *
 * Rien à filtrer, rien à afficher : la barre disparaît tant que les listes
 * tiennent toutes au même endroit.
 */
export function FolderFilterBar({
  folders,
  hasUnfiled,
  value,
  onChange,
  period,
  onPeriodChange,
}: FolderFilterBarProps) {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  const choose = (next: string | null | undefined) => {
    setMenu(null);
    onChange(next);
  };
  const entry = (
    label: string,
    chosen: boolean,
    next: string | null | undefined,
  ): ContextMenuItem => ({
    label,
    onPress: () => choose(next),
    ...(chosen ? { icon: Check } : {}),
  });
  const items: ContextMenuItem[] = [
    entry("Tous les dossiers", value === undefined, undefined),
    ...folders.map((folder) => entry(folder.name, value === folder.id, folder.id)),
    ...(hasUnfiled ? [entry("Sans dossier", value === null, null)] : []),
  ];
  const currentLabel =
    value === undefined
      ? "Tous les dossiers"
      : value === null
        ? "Sans dossier"
        : (folders.find((folder) => folder.id === value)?.name ?? "Dossier");

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerClassName="items-center gap-1"
    >
      {/* Passé et Sans date se cumulent avec le dossier : « le passé de Santé ».
          Un second appui relâche la période. */}
      {PERIODS.map((item) => (
        <Button
          key={item.value}
          size="sm"
          variant={period === item.value ? "secondary" : "outline"}
          onPress={() => onPeriodChange(period === item.value ? undefined : item.value)}
          accessibilityRole="button"
          accessibilityState={{ selected: period === item.value }}
        >
          <Text>{item.label}</Text>
        </Button>
      ))}

      {folders.length > 0 ? <View className="bg-border mx-1 h-5 w-px" /> : null}

      {/* Un seul bouton, quel que soit le nombre de dossiers : une rangée de boutons mangeait
          la place des tâches (Yann, 19 décembre : « je n'arrive plus à lire les tâches »). */}
      {folders.length > 0 ? (
        <Button
          size="sm"
          variant={value === undefined ? "outline" : "secondary"}
          onPress={(event) => setMenu({ x: event.nativeEvent.pageX, y: event.nativeEvent.pageY })}
          accessibilityRole="button"
          accessibilityLabel={`Dossier : ${currentLabel}`}
          className="gap-1.5"
        >
          <Text>{currentLabel}</Text>
          <Icon as={ChevronDown} size={14} className="text-muted-foreground" />
        </Button>
      ) : null}

      {menu ? (
        <ContextMenu x={menu.x} y={menu.y} items={items} onClose={() => setMenu(null)} />
      ) : null}
    </ScrollView>
  );
}
