import { useEffect, useMemo, useState, type ReactNode, type RefObject } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type ViewStyle,
} from "react-native";
import { ChevronLeft, Search, X } from "lucide-react-native";
import { fontSize, fontWeight, MIN_TOUCH_TARGET, spacing } from "@jc/design";
import { FONT_FAMILY } from "@/shared/lib/fonts";
import { NotificationBell } from "@/features/notifications/NotificationBell";
import { APP_VERSION } from "@/shared/lib/version";
import { useBreakpoint } from "@/shared/hooks/use-breakpoint";
import { useShortcuts } from "@/shared/providers/shortcuts";
import { usePathname } from "expo-router";
import { panelOfPath } from "@/features/navigation/sidebar-panel";
import { useSidebarSlotHosted } from "@/features/navigation/sidebar-slot";
import { useSidebarCollapsed, useSidebarMarginShown } from "@/shared/providers/sidebar-chrome";
import { useTheme } from "@/shared/providers/theme-provider";
import { HeaderSearchBar, type HeaderSearch } from "@/shared/ui/header-search";
import { setHeaderSlotHosted, useHeaderSlot } from "@/shared/ui/header-slot";

/**
 * Plafond de la colonne de contenu, selon ce qu'elle porte.
 *
 * Du texte au-delà de 900 pt se lit mal — l'œil perd sa ligne au retour. Une
 * grille, elle, gagne à respirer : le calendrier et la todoliste montent à
 * 1100 pt. C'est le seul paramètre qui distingue les écrans entre eux.
 */
export const READING_MAX_WIDTH = 900;
export const GRID_MAX_WIDTH = 1100;
/**
 * Un formulaire se tient plus court encore : un champ de 900 pt oblige l'œil à
 * balayer la ligne entre son libellé et sa saisie. C'est la largeur des
 * réglages.
 */
export const FORM_MAX_WIDTH = 640;

/** Hauteur du bandeau, alignée sur celle de la bannière de l'application. */
export const HEADER_HEIGHT = 56;

/** Part de la largeur disponible qu'occupe le contenu au-delà du point de rupture. */
const CONTENT_WIDTH_RATIO = "80%";

/**
 * Colonne de contenu : centrée, bornée, et pleine largeur sur téléphone.
 *
 * Exportée plutôt que gardée interne : le fil de conversation porte son propre
 * défilement — une `FlatList` imbriquée dans un `ScrollView` perdrait sa
 * virtualisation — et doit pourtant s'aligner sur la même colonne que les
 * écrans qui passent par `ScreenShell`.
 */
export function contentColumn(compact: boolean, maxWidth: number): ViewStyle {
  return compact
    ? { width: "100%", paddingHorizontal: spacing.lg }
    : { width: CONTENT_WIDTH_RATIO, maxWidth, alignSelf: "center" };
}

export type ScreenHeaderProps = {
  title: string;
  /** Barre de recherche du bandeau, pour les écrans qui en ont une. */
  search?: HeaderSearch | undefined;
  /** Commande de droite : le « … » d'un fil, le bouton d'ajout d'un écran. */
  action?: ReactNode;
  /** Retour vers la liste — n'a de sens que lorsque la barre latérale est escamotée. */
  onBack?: (() => void) | undefined;
};

/**
 * Largeur de bandeau en deçà de laquelle la barre de recherche se replie en loupe :
 * titre, barre (240 pt au moins), deux commandes et version n'y tiennent plus.
 */
const SEARCH_BAR_MIN_HEADER_WIDTH = 680;

/**
 * Bandeau de tête, commun à tous les écrans.
 *
 * Pleine largeur et non borné comme le contenu : c'est un bandeau d'écran, le
 * titre se cale au bord gauche et la commande au bord droit. Le suivre sur la
 * largeur du contenu les ramènerait tous deux vers le centre sur grand écran,
 * sans rien y gagner.
 *
 * Hauteur fixe et contenu centré verticalement : les écrans n'ont ni la même
 * commande ni le même retour, et une hauteur laissée au contenu ferait sauter
 * le bandeau d'un écran à l'autre.
 */
export function ScreenHeader({ title, search: ownSearch, action, onBack }: ScreenHeaderProps) {
  const { palette } = useTheme();
  const { openSearch } = useShortcuts();
  // Tous les écrans ont une barre de recherche, sauf « Nouvelle conversation » qui n'a pas de
  // bandeau (Yann, 7 décembre). Celui qui n'a pas la sienne (mails, calendrier, listes) reçoit la
  // recherche de conversations : la première lettre tapée ouvre la fenêtre de recherche, qui la
  // reprend. Le champ du bandeau reste vide, c'est la fenêtre qui porte la saisie.
  const search = useMemo<HeaderSearch>(
    () =>
      ownSearch ?? {
        value: "",
        onChange: (text) => {
          if (text.length > 0) openSearch(text);
        },
        placeholder: "Rechercher une conversation",
        accessibilityLabel: "Rechercher une conversation",
      },
    [ownSearch, openSearch],
  );
  const collapsed = useSidebarCollapsed();
  // Le bandeau bleu de la marge 2 porte déjà le titre : le redire en noir ici en ferait un double
  // (Yann, 14 décembre). Mails garde le sien tant que sa marge n'accueille pas son arborescence.
  const pathname = usePathname();
  const mailHosted = useSidebarSlotHosted();
  const titleInMargin =
    useSidebarMarginShown() &&
    panelOfPath(pathname) !== null &&
    (pathname !== "/mail" || mailHosted);
  // Le bandeau se mesure lui-même : le volet de droite lui retire de la place sans que la
  // fenêtre change, et la barre de recherche venait alors recouvrir les boutons
  // (Yann, 4 décembre : calendrier poussé par le volet, bandeau écrasé).
  const [headerWidth, setHeaderWidth] = useState(0);
  const tooNarrow = headerWidth > 0 && headerWidth < SEARCH_BAR_MIN_HEADER_WIDTH;
  const compact = useBreakpoint() === "compact" || tooNarrow;
  const measure = (event: LayoutChangeEvent) => setHeaderWidth(event.nativeEvent.layout.width);
  // Les boutons de l'écran (Mails, vues du Calendrier) montent dans le bandeau quand il a la place.
  const slot = useHeaderSlot();
  const hostsSlot = !compact && slot !== null;
  useEffect(() => {
    setHeaderSlotHosted(hostsSlot);
    return () => setHeaderSlotHosted(false);
  }, [hostsSlot]);
  // Sur téléphone la barre n'a pas la place de côtoyer le titre : une loupe
  // l'ouvre à la place du titre, et la croix la referme.
  const [searchOpen, setSearchOpen] = useState(false);

  if (ownSearch && compact && searchOpen) {
    return (
      <View
        onLayout={measure}
        style={[
          styles.header,
          styles.withSearch,
          { borderBottomColor: palette.border },
          collapsed ? { paddingLeft: spacing.md + 40 + spacing.sm } : null,
        ]}
      >
        {/* Prend la place qui reste : à pleine largeur, la barre repoussait la croix hors de l'écran. */}
        <View style={styles.searchOpen}>
          <HeaderSearchBar {...search} autoFocus />
        </View>
        <Pressable
          onPress={() => {
            search.onChange("");
            setSearchOpen(false);
          }}
          accessibilityRole="button"
          accessibilityLabel="Fermer la recherche"
          hitSlop={8}
          style={styles.back}
        >
          <X size={20} color={palette.textMuted} />
        </Pressable>
      </View>
    );
  }

  return (
    <View
      onLayout={measure}
      style={[
        styles.header,
        search ? styles.withSearch : null,
        { borderBottomColor: palette.border },
        // Le bouton qui rouvre la barre occupe le coin gauche : le titre
        // commence à sa droite. 12 pt de marge, 40 pt de bouton, 8 pt d'air.
        collapsed ? { paddingLeft: spacing.md + 40 + spacing.sm } : null,
      ]}
    >
      {/* Dans la rangée et non au-dessus : une seconde ligne rendrait la
          hauteur du bandeau dépendante de l'écran affiché. */}
      {onBack ? (
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Revenir à la liste des conversations"
          hitSlop={8}
          style={styles.back}
        >
          <ChevronLeft size={20} color={palette.accent} />
        </Pressable>
      ) : null}

      {titleInMargin ? (
        // Sans titre, un espace pousse la commande de droite au bord (sauf quand les boutons de
        // l'écran occupent la place).
        hostsSlot ? null : (
          <View style={{ flex: 1 }} />
        )
      ) : (
        <Text numberOfLines={1} style={[styles.title, { color: palette.text }]}>
          {title}
        </Text>
      )}

      {/* Sur ordinateur, plus de barre permanente : la loupe de la bande ouvre la fenêtre de recherche
          (Yann, 28 décembre). En loupe seulement quand la place manque ou sur téléphone. */}
      {hostsSlot ? (
        // Défile de côté en secours : un texte agrandi ou le volet de droite rétrécissent la place.
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.slot}
          contentContainerStyle={styles.slotContent}
        >
          {slot}
        </ScrollView>
      ) : null}
      {search && compact ? (
        <Pressable
          onPress={() => (ownSearch ? setSearchOpen(true) : openSearch())}
          accessibilityRole="button"
          accessibilityLabel={search.accessibilityLabel}
          hitSlop={8}
          style={styles.back}
        >
          <Search size={20} color={palette.textMuted} />
        </Pressable>
      ) : null}

      {action}

      {/* À l'extrême droite, après la commande : le même repère sur tous les
          écrans pour dire quelle version on regarde. */}
      <NotificationBell />
      <VersionLabel />
    </View>
  );
}

/**
 * Version de l'app. Exportée pour l'écran d'accueil, qui n'a pas de bandeau :
 * sans elle, le repère disparaîtrait de la première page qu'on voit.
 */
export function VersionLabel() {
  const { palette } = useTheme();

  return (
    <Text
      numberOfLines={1}
      accessibilityLabel={`Version ${APP_VERSION.slice(1)}`}
      style={[styles.version, { color: palette.textMuted }]}
    >
      {APP_VERSION}
    </Text>
  );
}

export type ScreenShellProps = ScreenHeaderProps & {
  children: ReactNode;
  /** Plafond de la colonne — `GRID_MAX_WIDTH` pour une grille, `READING_MAX_WIDTH` sinon. */
  maxWidth?: number;
  /**
   * Le contenu porte lui-même son défilement : le shell ne pose alors que le
   * bandeau et laisse la place restante à l'enfant. C'est le cas du fil de
   * conversation, dont la `FlatList` ne peut pas vivre dans un `ScrollView`.
   */
  scrolls?: boolean;
  /** Donne la main sur le défilement de la page — cadrage d'une grille horaire. */
  scrollRef?: RefObject<ScrollView | null>;
  /**
   * Partie figée sous le bandeau : elle ne défile pas avec la page. Les filtres de
   * « Mes listes » y restent à portée pendant qu'on parcourt les listes (Yann,
   * 3 décembre : « figer la partie Mes dossiers de todo »).
   */
  pinned?: ReactNode;
};

/**
 * Ossature commune des écrans : bandeau fixe, puis colonne centrée qui défile.
 *
 * Le défilement est celui de la colonne et non de la page entière : le bandeau
 * reste en place, et l'utilisateur garde sous les yeux le titre de ce qu'il
 * parcourt.
 */
export function ScreenShell({
  title,
  action,
  onBack,
  children,
  maxWidth = READING_MAX_WIDTH,
  scrolls = true,
  scrollRef,
  search,
  pinned,
}: ScreenShellProps) {
  const { palette } = useTheme();
  const compact = useBreakpoint() === "compact";

  return (
    <View style={[styles.root, { backgroundColor: palette.background }]}>
      <ScreenHeader title={title} search={search} action={action} onBack={onBack} />

      {pinned ? (
        <View
          style={[
            styles.pinned,
            { backgroundColor: palette.background, borderBottomColor: palette.border },
          ]}
        >
          <View style={contentColumn(compact, maxWidth)}>{pinned}</View>
        </View>
      ) : null}

      {scrolls ? (
        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={[styles.content, contentColumn(compact, maxWidth)]}
        >
          {children}
        </ScrollView>
      ) : (
        children
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    height: HEADER_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 1,
    width: "100%",
  },
  back: {
    width: MIN_TOUCH_TARGET - spacing.md,
    height: MIN_TOUCH_TARGET - spacing.md,
    marginLeft: -spacing.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  // Au-dessus de ce qui suit le bandeau : les résultats de la recherche le recouvrent.
  withSearch: { zIndex: 20, overflow: "visible" },
  searchOpen: { flex: 1, minWidth: 0 },
  titleFixed: { flex: 0, flexShrink: 0, minWidth: 80, maxWidth: 220 },
  slot: { flex: 1, minWidth: 0 },
  slotContent: { alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.sm },
  title: {
    fontFamily: FONT_FAMILY,
    flex: 1,
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
  },
  version: {
    fontFamily: FONT_FAMILY,
    fontSize: fontSize.xs,
  },
  scroll: { flex: 1 },
  pinned: { paddingVertical: spacing.sm, borderBottomWidth: 1 },
  content: { paddingVertical: spacing.lg, gap: spacing.lg },
});
