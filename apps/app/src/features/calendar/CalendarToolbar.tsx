import { useState } from "react";
import { ScrollView, View, type LayoutChangeEvent } from "react-native";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { controlHeight, MIN_TOUCH_TARGET } from "@jc/design";
import { useBreakpoint } from "@/shared/hooks/use-breakpoint";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon";
import { SegmentedControl, type SegmentedOption } from "@/shared/ui/segmented-control";
import { Text } from "@/shared/ui/text";

/**
 * Cinq segments : les quatre vues calendaires, plus « Todo » — une lecture des
 * todolistes du mois, sans grille d'événements. Elle partage la navigation
 * par mois de la vue Mois : avancer d'une période y a le même sens.
 */
export type CalendarView = "day" | "week" | "month" | "year" | "todo";

export type CalendarToolbarProps = {
  /** Période affichée — son contenu dépend de la vue (jour, mois et année, ou année seule). */
  label: string;
  view: CalendarView;
  onViewChange: (view: CalendarView) => void;
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
  /** La bascule des vues est déjà dans le bandeau de tête : la barre ne la répète pas. */
  hideSwitcher?: boolean;
};

const VIEWS: SegmentedOption<CalendarView>[] = [
  { value: "day", label: "Jour" },
  { value: "week", label: "Semaine" },
  { value: "month", label: "Mois" },
  { value: "year", label: "Année" },
  { value: "todo", label: "Todo" },
];

/** La bascule des cinq vues, seule : posée dans le bandeau de tête de l'écran. */
export function CalendarViewSwitch({
  view,
  onViewChange,
}: Pick<CalendarToolbarProps, "view" | "onViewChange">) {
  return <SegmentedControl options={VIEWS} value={view} onChange={onViewChange} />;
}

/** En deçà de cette largeur, la barre passe sur deux lignes comme sur téléphone. */
const ONE_LINE_MIN_WIDTH = 660;

/**
 * En-tête du calendrier : choix de la vue, navigation, période affichée.
 *
 * Bascule de vue à gauche, bloc navigation à droite — écartés au maximum
 * (`justify-between`). À l'intérieur de ce bloc : « Aujourd'hui », la flèche
 * précédente, la période, la flèche suivante — Google Agenda et le Calendrier
 * iOS placent le retour à aujourd'hui à gauche des flèches, et le mois entre
 * elles (§4.2).
 *
 * Sous le point de rupture, la période passe sur sa propre ligne : la bascule
 * et les commandes de navigation ne tiennent pas à côté d'elle sur la largeur
 * d'un téléphone.
 */
export function CalendarToolbar({
  label,
  view,
  onViewChange,
  onPrevious,
  onNext,
  onToday,
  hideSwitcher = false,
}: CalendarToolbarProps) {
  // La barre se mesure elle-même : le volet de droite retrécit le calendrier sans que la
  // fenêtre change, et la bascule des vues, « Aujourd'hui » et le mois ne tenaient plus
  // sur une ligne (Yann, 4 décembre).
  const [width, setWidth] = useState(0);
  const compact = useBreakpoint() === "compact" || (width > 0 && width < ONE_LINE_MIN_WIDTH);

  // Sur téléphone, flèches compactes (32 pt) dont la zone tactile déborde jusqu'aux 44 :
  // à 44 pleins, le mois en titre était tronqué en « Décembre 2… ».
  const arrowSize = compact ? controlHeight.compact : MIN_TOUCH_TARGET;
  const arrowStyle = {
    minWidth: arrowSize,
    minHeight: arrowSize,
    width: arrowSize,
    height: arrowSize,
  };
  const measure = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  const arrowSlop = (MIN_TOUCH_TARGET - arrowSize) / 2;

  const switcher = hideSwitcher ? null : (
    <SegmentedControl options={VIEWS} value={view} onChange={onViewChange} />
  );

  const todayButton = (
    <Button variant="outline" size="sm" onPress={onToday} accessibilityRole="button">
      <Text>Aujourd'hui</Text>
    </Button>
  );

  const prevArrow = (
    <Button
      variant="ghost"
      size="icon"
      style={arrowStyle}
      hitSlop={arrowSlop}
      onPress={onPrevious}
      accessibilityRole="button"
      accessibilityLabel="Période précédente"
    >
      <Icon as={ChevronLeft} className="size-4" />
    </Button>
  );

  const nextArrow = (
    <Button
      variant="ghost"
      size="icon"
      style={arrowStyle}
      hitSlop={arrowSlop}
      onPress={onNext}
      accessibilityRole="button"
      accessibilityLabel="Période suivante"
    >
      <Icon as={ChevronRight} className="size-4" />
    </Button>
  );

  if (compact) {
    return (
      <View className="gap-3" onLayout={measure}>
        {/* Titre et navigation sur une ligne, la bascule seule sur la suivante :
            serrée à côté des flèches, elle ne montrait que « Jour » et
            « Semaine », les trois autres vues cachées par le défilement
            (audit du 2 décembre). Seule, ses cinq segments tiennent. */}
        <View className="flex-row items-center justify-between gap-2">
          <Text className="min-w-0 flex-shrink text-xl font-semibold" numberOfLines={1}>
            {label}
          </Text>
          <View className="flex-row items-center gap-1">
            {todayButton}
            {prevArrow}
            {nextArrow}
          </View>
        </View>
        {/* Le défilement reste en secours, pour un texte agrandi dans les réglages. */}
        {switcher ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {switcher}
          </ScrollView>
        ) : null}
      </View>
    );
  }

  return (
    <View
      className={`flex-row items-center gap-3 ${hideSwitcher ? "justify-end" : "justify-between"}`}
      onLayout={measure}
    >
      {switcher}
      {/* `min-w-0` sur ce groupe et sur le texte qu'il porte : sans eux,
          react-native-web (vraie CSS flexbox) refuse de rétrécir sous leur
          largeur intrinsèque, et une période longue (vue Jour) ferait déborder
          le bandeau au lieu de tronquer. */}
      <View className="min-w-0 flex-row items-center gap-2">
        {todayButton}
        {prevArrow}
        <Text className="min-w-0 flex-shrink text-sm font-semibold" numberOfLines={1}>
          {label}
        </Text>
        {nextArrow}
      </View>
    </View>
  );
}
