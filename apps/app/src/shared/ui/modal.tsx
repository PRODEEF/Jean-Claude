import { Fragment, type ReactNode } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as DialogPrimitive from "@rn-primitives/dialog";
import { X } from "lucide-react-native";
import { spacing } from "@jc/design";
import { FadeIn, FadeOut, ReduceMotion } from "react-native-reanimated";
import { FullWindowOverlay as RNFullWindowOverlay } from "react-native-screens";
import { useBreakpoint } from "@/shared/hooks/use-breakpoint";
import { useTheme } from "@/shared/providers/theme-provider";
import { cn } from "@/shared/lib/utils";
import { placeBeside, type Point } from "@/shared/lib/popover-placement";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon";
import { NativeOnlyAnimatedView } from "@/shared/ui/native-only-animated-view";
import { Text } from "@/shared/ui/text";
import { toPageSpace, viewportInPageSpace } from "@/shared/lib/page-zoom";

/** Sur iOS, la fenêtre doit sortir de la hiérarchie de l'écran pour couvrir la barre d'état. */
const FullWindowOverlay = Platform.OS === "ios" ? RNFullWindowOverlay : Fragment;

/**
 * Hauteur maximale du dialogue, en pourcentage de l'écran — sauf sur le web,
 * où `vh` remplace `%`.
 *
 * `@rn-primitives/dialog` insère sur le web un `<div>` intermédiaire (le
 * `Dialog.Content` de Radix) sans hauteur explicitement posée : un `max-h-%`
 * n'a alors plus de bloc englobant défini pour se résoudre, et Chromium le
 * calcule contre la hauteur intrinsèque du dialogue lui-même — un pied de
 * modale plus haut que prévu se voyait alors amputé de sa fin, `overflow-
 * hidden` masquant la coupe sans jamais faire défiler. `vh` se résout contre
 * la fenêtre, sans dépendre de cette chaîne.
 */
const MAX_HEIGHT_COMPACT = Platform.select({ web: "max-h-[88vh]", default: "max-h-[88%]" });
const MAX_HEIGHT_EXPANDED = Platform.select({ web: "max-h-[85vh]", default: "max-h-[85%]" });

/** Un bouton du pied. Le dernier de la liste porte l'action principale. */
export type ModalAction = {
  label: string;
  onPress: () => void;
  /** Défaut `outline` ; `default` pour l'action principale. */
  variant?: "default" | "outline" | "destructive" | "ghost";
  disabled?: boolean;
};

/** Une icône du bandeau de titre, avant le bouton de fermeture. */
export type ModalHeaderAction = {
  icon: typeof X;
  label: string;
  onPress: () => void;
  /** Rouge, pour une action de suppression — même traitement que `destructiveAction` du pied. */
  destructive?: boolean;
};

export type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Phrase sous le titre : elle porte la question en `confirm`, précise en `form`. */
  description?: string;
  /**
   * `form` — une saisie : le titre est posé sur un bandeau, le corps défile
   * sous lui, le pied reste visible.
   * `confirm` — une question fermée et ses réponses : ni corps ni défilement,
   * et une colonne plus étroite, la lecture tenant en deux lignes.
   */
  variant?: "form" | "confirm";
  /** Corps du formulaire. Sans objet en `confirm`. */
  children?: ReactNode;
  /**
   * Message écrit pour l'utilisateur, affiché au-dessus des boutons. Jamais
   * celui d'un fournisseur externe : il peut porter des fragments de requête.
   */
  error?: string | null;
  actions: ModalAction[];
  /** Suppression : isolée à l'opposé des actions de validation. */
  destructiveAction?: ModalAction;
  /**
   * Icônes supplémentaires dans le bandeau de titre, avant la fermeture — la
   * modale de détail d'un événement ou d'une todoliste y pose la suppression et
   * la modification, à la manière de Google Calendar (§4.2).
   */
  headerActions?: ModalHeaderAction[];
  /**
   * Point de l'écran sur lequel on vient d'appuyer (web, grand écran) : la
   * fenêtre s'ouvre à côté de lui, sans fond assombri, pour que la case
   * cliquée reste visible. Sans place d'un côté ni de l'autre, elle reste centrée.
   */
  anchor?: Point | undefined;
};

/**
 * Fenêtre modale de l'application — la seule.
 *
 * Trois zones franches et non un empilement de blocs à écart constant : un
 * bandeau de titre, un corps, un pied. C'est ce découpage qui permet au corps
 * de défiler seul, donc au titre de rester lisible et aux boutons d'être
 * toujours atteignables — sur un formulaire d'événement comme sur une liste de
 * dossiers à cocher.
 *
 * Feuille remontant du bas sous le point de rupture, dialogue centré au-delà :
 * c'est ce que font Things 3, Todoist et TickTick (§4.2), et cela règle le cas
 * du clavier logiciel, qui recouvre un dialogue centré sans jamais recouvrir un
 * pied déjà collé au bas de l'écran.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  variant = "form",
  children,
  error = null,
  actions,
  destructiveAction,
  headerActions,
  anchor,
}: ModalProps) {
  const compact = useBreakpoint() === "compact";
  const viewport = useWindowDimensions();
  // Sur le web seulement : une feuille de téléphone n'a pas de « côté ».
  // Appui et fenêtre ramenés à l'espace de la page (taille de texte du compte : voir `page-zoom.ts`).
  const beside =
    Platform.OS === "web" && !compact && anchor
      ? placeBeside(toPageSpace(anchor), viewportInPageSpace(viewport))
      : null;
  const insets = useSafeAreaInsets();
  const { cssVariables } = useTheme();

  // Sur web, le fond ne ferme pas de lui-même : la primitive ne pose le geste
  // que sur les plateformes natives.
  const onOverlayPress = (event: GestureResponderEvent) => {
    if (event.target === event.currentTarget && !event.isDefaultPrevented()) onClose();
  };

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogPrimitive.Portal>
        <FullWindowOverlay>
          <DialogPrimitive.Overlay
            className={cn(
              "absolute bottom-0 left-0 right-0 top-0 flex",
              beside ? "bg-transparent" : "bg-black/60",
              compact ? "justify-end" : beside ? "" : "items-center justify-center p-4",
              Platform.select({ web: "fixed cursor-default [&>*]:cursor-auto" }),
            )}
            onPress={Platform.select({ web: onOverlayPress })}
            asChild={Platform.OS !== "web"}
          >
            <NativeOnlyAnimatedView
              entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)}
              exiting={FadeOut.duration(120).reduceMotion(ReduceMotion.System)}
              as="Pressable"
            >
              {/* Les variables du thème sont reposées ici : sur web, la fenêtre
                  s'affiche dans `document.body`, hors de la vue où
                  `ThemeProvider` les pose — `bg-background` y retombait sur le
                  blanc par défaut, même en thème sombre. */}
              <DialogPrimitive.Content
                style={
                  beside
                    ? { ...cssVariables, position: "absolute", left: beside.left, top: beside.top }
                    : cssVariables
                }
                className={cn(
                  "bg-background border-border w-full flex-col overflow-hidden border shadow-lg shadow-black/20",
                  compact
                    ? cn(MAX_HEIGHT_COMPACT, "rounded-t-2xl border-b-0")
                    : cn(
                        MAX_HEIGHT_EXPANDED,
                        "rounded-xl",
                        variant === "confirm" ? "max-w-md" : "min-w-[440px] max-w-lg",
                      ),
                )}
              >
                {/* Poignée : elle dit qu'on est devant une feuille et non
                    devant un écran, et rend la fermeture prévisible. */}
                {compact ? <View className="bg-border mx-auto mt-3 h-1 w-10 rounded-full" /> : null}

                <View
                  className={cn(
                    "flex-row items-start gap-3 px-4 pb-2 pt-3",
                    variant === "form" && "border-border border-b",
                  )}
                >
                  <View className="flex-1 gap-1">
                    <DialogPrimitive.Title className="text-foreground text-base font-semibold leading-5">
                      {title}
                    </DialogPrimitive.Title>
                    {description ? (
                      <DialogPrimitive.Description className="text-muted-foreground text-[13px] leading-[18px]">
                        {description}
                      </DialogPrimitive.Description>
                    ) : null}
                  </View>

                  {headerActions && headerActions.length > 0 ? (
                    <View className="-mt-1 flex-row items-center gap-1">
                      {headerActions.map((action) => (
                        <Pressable
                          key={action.label}
                          onPress={action.onPress}
                          hitSlop={8}
                          accessibilityRole="button"
                          accessibilityLabel={action.label}
                          className={cn(
                            "size-8 items-center justify-center rounded-full",
                            "active:bg-muted",
                            Platform.select({ web: "hover:bg-muted transition-colors" }),
                          )}
                        >
                          <Icon
                            as={action.icon}
                            size={16}
                            className={
                              action.destructive ? "text-destructive" : "text-muted-foreground"
                            }
                          />
                        </Pressable>
                      ))}
                    </View>
                  ) : null}

                  {/* Dans le flux et non en position absolue : posé par-dessus,
                      il chevauchait le titre dès que celui-ci passait à la ligne. */}
                  <DialogPrimitive.Close
                    className={cn(
                      "-mr-2 -mt-1 size-8 items-center justify-center rounded-full",
                      "active:bg-muted",
                      Platform.select({ web: "hover:bg-muted transition-colors" }),
                    )}
                    hitSlop={8}
                    accessibilityLabel="Fermer"
                  >
                    <Icon as={X} size={16} className="text-muted-foreground" />
                  </DialogPrimitive.Close>
                </View>

                {variant === "form" ? (
                  // `min-h-0` : sans lui, un enfant flex garde pour minimum la
                  // hauteur de son contenu (`min-height: auto`) et refuse de se
                  // réduire sous ce point — un formulaire long repousse alors le
                  // pied hors de `max-h-[85vh]` au lieu de faire défiler ce corps.
                  <ScrollView
                    className="min-h-0 shrink"
                    contentContainerClassName="gap-2.5 px-4 py-3"
                    keyboardShouldPersistTaps="handled"
                  >
                    {children}
                  </ScrollView>
                ) : null}

                {/* Pied absent et non vide : une modale sans action (croix de
                    fermeture suffisante) n'a pas à porter une barre qui ne
                    montre plus qu'un filet et du vide. */}
                {actions.length > 0 || destructiveAction || error ? (
                  <View
                    className="border-border gap-3 border-t px-4 pt-3"
                    // Le dialogue centré n'a pas de zone système à éviter, mais
                    // mérite le même retrait que la feuille mobile pour ne pas
                    // coller ses boutons au bord. En compact, la feuille touche
                    // elle le bord bas de l'écran : sans l'ajout de l'inset, le
                    // bouton principal passerait sous l'indicateur d'accueil.
                    style={{ paddingBottom: compact ? insets.bottom + spacing.lg : spacing.lg }}
                  >
                    {error ? <Text className="text-destructive text-sm">{error}</Text> : null}

                    {/* En colonne inversée sous le point de rupture : l'action
                        principale, dernière de la liste, remonte alors en tête —
                        c'est elle que le pouce atteint. */}
                    <View
                      className={cn(
                        "gap-2",
                        compact
                          ? "flex-col-reverse"
                          : "flex-row flex-wrap items-center justify-end",
                      )}
                    >
                      {destructiveAction ? (
                        <FooterButton
                          action={destructiveAction}
                          compact={compact}
                          className={compact ? undefined : "mr-auto"}
                          destructive
                        />
                      ) : null}

                      {actions.map((action) => (
                        <FooterButton key={action.label} action={action} compact={compact} />
                      ))}
                    </View>
                  </View>
                ) : null}
              </DialogPrimitive.Content>
            </NativeOnlyAnimatedView>
          </DialogPrimitive.Overlay>
        </FullWindowOverlay>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/**
 * Bouton du pied.
 *
 * Pleine largeur et plus haut sous le point de rupture : un pied en colonne n'a
 * pas de raison de laisser des boutons étroits au milieu, et 44 pt est la cible
 * tactile minimale.
 */
function FooterButton({
  action,
  compact,
  className,
  destructive = false,
}: {
  action: ModalAction;
  compact: boolean;
  className?: string | undefined;
  destructive?: boolean;
}) {
  const { palette } = useTheme();
  const variant = action.variant ?? (destructive ? "ghost" : "outline");

  // L'action principale porte la couleur d'assistant choisie par l'utilisateur
  // (§5.1). Peinte depuis la palette et non par le jeton `primary` : la classe
  // passe par une variable CSS, qu'une fenêtre sortie de l'arbre — le portail
  // sur web, l'overlay plein écran sur iOS — n'hérite pas toujours. La palette,
  // elle, vient du contexte React et suit la fenêtre partout.
  const filled = variant === "default";

  return (
    <Button
      variant={variant}
      size={compact ? "lg" : "default"}
      onPress={action.onPress}
      disabled={action.disabled ?? false}
      accessibilityRole="button"
      className={cn(compact ? "w-full" : "max-w-full shrink whitespace-normal", className)}
      {...(filled ? { style: { backgroundColor: palette.accent } } : {})}
    >
      {/* Sans fond, c'est au libellé de porter la mise en garde ; sur un fond
          rouge, il la porterait deux fois et ne se lirait plus. */}
      <Text
        className={cn("text-center", destructive && variant === "ghost" && "text-destructive")}
        {...(filled ? { style: { color: palette.accentText } } : {})}
      >
        {action.label}
      </Text>
    </Button>
  );
}
