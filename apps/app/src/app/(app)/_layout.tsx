import { useState, type ReactNode } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import { Slot } from "expo-router";
import { PanelLeft } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppSidebar, SIDEBAR_MAX_WIDTH, SIDEBAR_MIN_WIDTH } from "@/features/navigation/AppSidebar";
import { useAssistantChannel } from "@/features/navigation/use-sidebar-data";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon";
import { useGroupMessageFeed } from "@/features/group/hooks/use-group-realtime";
import { useBreakpoint } from "@/shared/hooks/use-breakpoint";
import { useApplyFontScale } from "@/shared/hooks/use-font-scale";
import { useSyncDeviceTimezone } from "@/shared/hooks/use-profile";
import { DetailPane } from "@/features/detail-pane/DetailPane";
import { VoiceGreeting } from "@/features/voice/VoiceGreeting";
import { DetailPaneProvider, useDetailPane } from "@/shared/providers/detail-pane";
import { SeriesChoiceProvider } from "@/shared/providers/series-choice";
import { ShortcutsProvider } from "@/shared/providers/shortcuts";
import { SidebarChromeProvider } from "@/shared/providers/sidebar-chrome";

/**
 * Coquille de l'application authentifiée.
 *
 * Navigation par la gauche, contenu à droite. La même barre latérale sert les
 * deux tailles d'écran : fixe au-delà de 768 pt, tiroir escamotable en deçà.
 * C'est ce qui évite d'entretenir deux navigations — un navigateur en fenêtre
 * étroite se comporte alors comme un téléphone, sans qu'on ait à tester la
 * plateforme.
 */
/** En deçà, la barre latérale complète reste repliée par défaut (A2). */
const SIDEBAR_OPEN_MIN_WIDTH = 1024;

export default function AppLayout() {
  const breakpoint = useBreakpoint();
  const insets = useSafeAreaInsets();
  const expanded = breakpoint === "expanded";
  const { width: windowWidth } = useWindowDimensions();

  // Le canal se crée ici, pas seulement quand la barre est montée : en
  // `compact` le tiroir est démonté tant qu'il est fermé, et sans cet appel
  // la pastille d'accueil restait éteinte à la première connexion.
  useAssistantChannel();

  // Posé ici plutôt que dans un écran : le fuseau sert à dater côté serveur,
  // bien avant qu'on ouvre les réglages ou le calendrier.
  useSyncDeviceTimezone();

  // La taille du texte suit le compte, sur tous les écrans de l'application.
  useApplyFontScale();

  // Ici et non dans la barre latérale : sur téléphone, le tiroir fermé est
  // démonté, et les non-lus des groupes cesseraient d'avancer.
  useGroupMessageFeed();

  const docked = expanded;

  // `null` = l'utilisateur n'a pas encore tranché : la barre suit alors la
  // taille d'écran, ouverte sur desktop et fermée sur téléphone. Sur tablette
  // (768 à 1024 pt), seule la bande d'icônes reste : ouverte d'office, la barre
  // laissait ~420 pt au contenu (décision A2, Yann, 2 décembre). Un appui sur
  // la bande l'ouvre, comme sur ordinateur.
  const [preference, setPreference] = useState<boolean | null>(null);
  const visible = preference ?? (docked && windowWidth >= SIDEBAR_OPEN_MIN_WIDTH);

  // La largeur vit ici et non dans la barre : celle-ci est démontée à chaque
  // repli, et l'ajustement de l'utilisateur serait perdu au passage. 20 % de
  // la fenêtre au chargement, borné aux mêmes limites que la poignée — sans
  // ça, un écran étroit ouvrait la barre sous 200 pt et le geste de resize
  // rentrait en conflit avec l'état initial.
  const [sidebarWidth, setSidebarWidth] = useState(() =>
    Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, Math.round(windowWidth * 0.2))),
  );

  return (
    <SeriesChoiceProvider>
      <ShortcutsProvider onSearchNavigate={() => !docked && setPreference(false)}>
        <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
          <View className="flex-1 flex-row">
            {/* Le tiroir ne reçoit pas `onResize` : superposé au contenu et refermé
            à la première navigation, il n'a pas de largeur à négocier. */}
            {/* Sur ordinateur, la bande d'icônes reste toujours à gauche ; un appui
            ouvre à côté d'elle la barre complète (Yann, 1er décembre). */}
            {docked ? (
              <AppSidebar
                rail
                railExpanded={visible}
                onExpand={() => setPreference(true)}
                onCollapse={() => setPreference(false)}
              />
            ) : null}
            {docked && visible ? (
              <AppSidebar
                besideRail
                width={sidebarWidth}
                onResize={setSidebarWidth}
                onCollapse={() => setPreference(false)}
              />
            ) : null}
            <SidebarChromeProvider collapsed={!visible && !docked} marginShown={docked && visible}>
              {/* Le volet de droite n'existe que sur grand écran : sur téléphone, il
             deviendra une page à part, et en attendant l'écran garde son geste. */}
              <DetailPaneProvider available={expanded}>
                <PaneRegion>
                  <CenterColumn>
                    <Slot />
                    {/* Même coin que dans la barre ouverte (`p-3`). Le titre du
                bandeau commence à droite de ce bouton, pas en dessous. */}
                    {!visible && !docked ? (
                      <View className="absolute left-3 top-3 z-10">
                        <Button
                          variant="ghost"
                          size="icon"
                          onPress={() => setPreference(true)}
                          accessibilityLabel="Afficher la navigation"
                          className="bg-background"
                        >
                          <Icon as={PanelLeft} size={18} className="text-muted-foreground" />
                        </Button>
                      </View>
                    ) : null}
                  </CenterColumn>
                </PaneRegion>
              </DetailPaneProvider>
            </SidebarChromeProvider>
          </View>

          {/* En deçà du point de rupture, la barre passe au-dessus du contenu
          plutôt que de le comprimer : à cette largeur, la partager laisserait
          les deux illisibles. */}
          {!docked && visible ? (
            <View
              className="absolute inset-0 flex-row"
              style={{ paddingTop: insets.top }}
              // `box-none` en prop et non mêlé à `style` : react-native-web ne sait
              // traduire `pointerEvents` en CSS que si tout l'objet `style` est
              // statique — `paddingTop` étant calculé à l'exécution, il basculait
              // l'ensemble en style inline brut, où « box-none » finit écrit tel
              // quel dans l'attribut HTML, une valeur invalide que le navigateur
              // ignore.
              pointerEvents="box-none"
            >
              <AppSidebar
                onNavigate={() => setPreference(false)}
                onCollapse={() => setPreference(false)}
              />
              {/* Noir littéral et non un jeton de la palette : le modificateur
              d'opacité de Tailwind ne sait pas calculer d'alpha sur une
              variable CSS, et un voile clair en thème sombre n'assombrirait
              rien. C'est aussi ce qu'utilise le Sheet de shadcn. */}
              <Pressable
                className="flex-1 bg-black/50"
                onPress={() => setPreference(false)}
                accessibilityRole="button"
                accessibilityLabel="Fermer la navigation"
              />
            </View>
          ) : null}
        </View>
        {/* Quelques secondes après l'arrivée, lit à voix haute le message non lu de Jean-Claude. */}
        <VoiceGreeting />
      </ShortcutsProvider>
    </SeriesChoiceProvider>
  );
}

/**
 * Colonne du milieu. Elle s'efface quand le volet de droite est agrandi, mais
 * reste montée : l'écran dessous garde son état (défilement, saisie en cours).
 */
/**
 * Le centre et le volet de droite, mesurés ensemble : le volet sait ainsi s'il
 * peut pousser le centre ou s'il doit le recouvrir.
 */
function PaneRegion({ children }: { children: ReactNode }) {
  const [regionWidth, setRegionWidth] = useState(0);
  return (
    <View
      className="min-h-0 flex-1 flex-row"
      onLayout={(event) => setRegionWidth(event.nativeEvent.layout.width)}
    >
      {children}
      <DetailPane regionWidth={regionWidth} />
    </View>
  );
}

function CenterColumn({ children }: { children: ReactNode }) {
  const { expanded } = useDetailPane();
  return (
    <View className="min-h-0 flex-1" style={expanded ? { display: "none" } : undefined}>
      {children}
    </View>
  );
}
