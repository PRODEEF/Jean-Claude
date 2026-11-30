import { SPACING_FACTORS } from "@jc/domain";
import { useProfile } from "@/shared/hooks/use-profile";

/**
 * Facteur d'espacement choisi pour une zone d'échange (Réglages › Apparence).
 *
 * « Normal » vaut 1 : sans profil chargé, l'espacement d'origine s'applique.
 */
export function useSpacingFactor(zone: "conversation" | "todo"): number {
  const preferences = useProfile().data?.preferences;
  const level =
    zone === "conversation" ? preferences?.conversationSpacing : preferences?.todoSpacing;
  return SPACING_FACTORS[level ?? "normal"];
}
