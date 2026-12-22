import { useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";
import { Sparkles } from "lucide-react-native";
import { formatTime } from "@/shared/lib/dates";
import { Icon } from "@/shared/ui/icon";
import { Text } from "@/shared/ui/text";

/** Une liste que Jean-Claude propose, pas encore créée : elle s'écrit à sa place dans la Todo. */
export type ProposedList = {
  title: string;
  dueAt: string;
  items: string[];
  /**
   * Des lignes à ajouter à une liste qui existe déjà : elles s'écrivent juste sous ses tâches,
   * encadrées, sans titre à elles (Yann, 22 décembre : « Dessert encadré sous Légume »).
   */
  appendToExisting?: boolean;
};

/** Ce que la Todo reçoit d'une proposition : ses listes, et la carte pour la valider. */
export type TodoProposal = { lists: ProposedList[]; card: ReactNode };

/** À minuit pile, heure locale : la liste n'a pas d'heure, elle vaut pour la journée (« Dans la journée »). */
export function isWholeDay(dueAt: string): boolean {
  const date = new Date(dueAt);
  return date.getHours() === 0 && date.getMinutes() === 0;
}

/** Délai entre deux lignes qui apparaissent : assez pour voir écrire, assez court pour ne pas attendre. */
const LINE_DELAY_MS = 140;

/**
 * Les listes proposées, posées dans le jour et le moment où elles tomberont, en
 * pointillés tant qu'elles ne sont pas validées (§12.1). Leurs lignes apparaissent
 * une à une, comme si quelqu'un les notait (Yann, 1er décembre : « je dois voir
 * l'assistant bouger la todo »). La carte de validation suit, juste dessous.
 */
export function ProposedLists({ lists, card }: { lists: ProposedList[]; card: ReactNode }) {
  const total = lists.reduce((sum, list) => sum + 1 + list.items.length, 0);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    setShown(0);
    const timer = setInterval(() => {
      setShown((current) => {
        if (current >= total) clearInterval(timer);
        return Math.min(total, current + 1);
      });
    }, LINE_DELAY_MS);
    return () => clearInterval(timer);
  }, [total, lists]);

  let line = 0;
  return (
    <View className="gap-2">
      {lists.map((list, index) => {
        const titleLine = line++;
        const items = list.items.map((item) => ({ item, at: line++ }));
        if (shown <= titleLine) return null;
        if (list.appendToExisting) {
          const added = items.filter(({ at }) => at < shown);
          return (
            <View
              key={`${list.title}-${index}`}
              className="border-primary bg-primary/5 -mt-4 ml-6 gap-1 rounded-lg border border-dashed px-3 py-2"
              accessibilityLabel={`Lignes proposées par Jean-Claude pour ${list.title}`}
            >
              {added.map(({ item, at }, row) => (
                <View key={at} className="flex-row items-center gap-2">
                  <View className="border-primary/60 size-4 rounded border" />
                  <Text className="flex-1 text-sm">{item}</Text>
                  {row === 0 ? <Text className="text-primary text-xs">Proposé</Text> : null}
                </View>
              ))}
            </View>
          );
        }
        return (
          <View
            key={`${list.title}-${index}`}
            className="border-primary bg-primary/5 gap-1 rounded-lg border border-dashed px-3 py-2"
            accessibilityLabel={`Liste proposée par Jean-Claude : ${list.title}`}
          >
            <View className="flex-row items-center gap-2">
              <Icon as={Sparkles} size={14} className="text-primary" />
              <Text className="flex-1 text-sm font-semibold" numberOfLines={2}>
                {isWholeDay(list.dueAt) ? list.title : `${formatTime(list.dueAt)} ${list.title}`}
              </Text>
              <Text className="text-primary text-xs">Proposé</Text>
            </View>
            {items
              .filter(({ at }) => at < shown)
              .map(({ item, at }) => (
                <View key={at} className="flex-row items-center gap-2 pl-5">
                  <View className="border-primary/60 size-4 rounded border" />
                  <Text className="flex-1 text-sm">{item}</Text>
                </View>
              ))}
          </View>
        );
      })}
      {shown >= total ? card : null}
    </View>
  );
}
