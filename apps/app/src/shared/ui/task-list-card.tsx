import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import { Platform, Pressable, View, type GestureResponderEvent } from "react-native";
import {
  Check,
  Folder,
  GripVertical,
  ListChecks,
  MapPin,
  MoreHorizontal,
  Repeat,
  ShoppingBasket,
} from "lucide-react-native";
import { cn } from "@/shared/lib/utils";
import {
  TASK_AXIS_OFFSET,
  TASK_CHECKBOX_SIZE,
  TASK_INDENT,
  TASK_ROW_HEIGHT,
} from "@/shared/lib/tasks";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon";
import { Text } from "@/shared/ui/text";

/**
 * Carte d'une liste, telle que « Mes listes » et les espaces la montrent.
 *
 * Les deux écrans enregistrent différemment — « Mes listes » réécrit la liste
 * entière, un espace n'écrit que la tâche touchée pour ne pas écraser la saisie
 * d'un autre membre — mais ils doivent se ressembler au pixel près. Leur
 * apparence vit donc ici, une seule fois : modifier un espacement ou une icône
 * vaut pour les deux.
 */

/** Cadre de la carte. Resserré sur grand écran seulement : au doigt, l'espace laisse de la marge à l'erreur. */
/**
 * Le pointeur sait-il survoler ? Faux sur téléphone et tablette, web compris :
 * sans survol, ce qui ne se montre qu'au survol ne se montrerait jamais.
 */
const CAN_HOVER =
  Platform.OS === "web" &&
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(hover: hover)").matches;

export function TaskListCardFrame({
  children,
  desktop,
  highlighted = false,
  flat = false,
  cardRef,
  accentColor,
}: {
  children: ReactNode;
  desktop: boolean;
  /** Carte visée depuis la barre latérale. */
  highlighted?: boolean;
  /** Sans contour ni marge : la carte s'inscrit dans une journée du calendrier. */
  flat?: boolean;
  /** Pour amener la carte à l'écran. */
  cardRef?: Ref<View>;
  /** Couleur choisie par l'utilisateur : un liseré à gauche. Sans elle, rien de plus. */
  accentColor?: string | null | undefined;
}) {
  return (
    <View
      ref={cardRef}
      style={accentColor ? { borderLeftColor: accentColor, borderLeftWidth: 4 } : undefined}
      className={cn(
        flat
          ? "py-0.5"
          : cn(
              "rounded-xl border",
              desktop ? "p-2" : "p-3",
              highlighted ? "border-primary" : "border-border",
            ),
      )}
    >
      {children}
    </View>
  );
}

/**
 * En-tête : le titre, puis le type, le dossier et l'échéance, et le menu.
 *
 * `leading` précède le type — le repli et le titre dans « Mes listes » ; un
 * espace n'en met pas, son titre est déjà celui de la page.
 *
 * Tout est sur une seule ligne qui passe à la ligne : le titre d'abord, puis
 * chaque élément se range à la suite tant qu'il y a la place, et descend seul
 * quand elle manque (volet de droite réduit, téléphone). Sur une ligne
 * unique, c'était le titre qui s'écrasait, alors que c'est lui qu'on lit.
 * Le menu reste posé en haut à droite, hors du flux, pour ne jamais descendre.
 */
export function TaskListCardHeader({
  title,
  shopping,
  folderName,
  due,
  leading,
  onFolderPress,
  onDuePress,
  onTypePress,
  dueSlot,
  timeSlot,
  onMenuPress,
  menuLabel,
  location,
  repeat,
  compact = false,
  revealOnHover = false,
  quietDefaults = false,
  singleLine = false,
  onBlankPress,
  onGutterPress,
}: {
  /**
   * Un appui dans le blanc à droite du titre : l'espace vide de la ligne est une zone où l'on
   * écrit, curseur en fin de titre (Yann, 16 décembre).
   */
  onBlankPress?: () => void;
  /**
   * Un appui dans la marge à gauche de la ligne (web, grand écran) : curseur devant le titre, pour
   * qu'Entrée ouvre une ligne au-dessus.
   */
  onGutterPress?: () => void;
  /**
   * Tout sur une seule ligne, rognée par la droite quand la place manque : dans le volet
   * de droite, l'échéance ne descend plus sous le titre (Yann, 30 novembre). Le menu reste
   * posé à droite, hors du rognage.
   */
  singleLine?: boolean;
  /**
   * Type, dossier, heure et date n'apparaissent qu'au survol de l'en-tête (demande de
   * Yann, 27 novembre : épurer la Todo du calendrier). Ils restent là, invisibles :
   * la mise en page ne bouge pas quand ils se montrent, et un appui les atteint.
   * Au doigt il n'y a pas de survol : sur téléphone ils restent affichés.
   */
  revealOnHover?: boolean;
  /**
   * Sur le web, tait « Liste de tâches » et « Dossier » tant qu'ils ne disent que
   * la valeur par défaut ; ils reviennent au survol et au focus. Une liste
   * d'achats ou un vrai nom de dossier restent toujours affichés (décision A4,
   * Yann, 2 décembre). Sur téléphone rien ne change : pas de survol, et
   * « Modifier la liste » les porte aussi.
   */
  quietDefaults?: boolean;
  /** Réduit les boutons et les marges : la ligne repliée prend moins de hauteur. */
  compact?: boolean;
  /** Pour les libellés d'accessibilité. */
  title: string;
  shopping: boolean;
  folderName: string | undefined;
  due: string | undefined;
  leading?: ReactNode;
  onFolderPress: (event: GestureResponderEvent) => void;
  onDuePress: (event: GestureResponderEvent) => void;
  /** Remplace le bouton d'échéance : la carte y pose un sélecteur de date direct. */
  dueSlot?: ReactNode;
  /** Après le dossier : l'invite « Heure » d'une liste qui n'en a pas encore. */
  timeSlot?: ReactNode;
  /** Absent, le type n'est qu'une indication ; présent, un appui propose de le changer. */
  onTypePress?: (event: GestureResponderEvent) => void;
  onMenuPress: (event: GestureResponderEvent) => void;
  menuLabel: string;
  /** Lieu du rendez-vous, sous l'en-tête quand il y en a un. */
  location?: string | undefined;
  /** Libellé de la répétition (« Toutes les semaines »), quand la liste se répète. */
  repeat?: string | undefined;
}) {
  const root = useRef<View>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if ((!revealOnHover && !quietDefaults) || !CAN_HOVER) return;
    // Sur le web, le ref d'une View est le nœud DOM.
    const node = root.current as unknown as HTMLElement | null;
    if (!node) return;
    const show = () => setShown(true);
    const hideAgain = () => setShown(false);
    node.addEventListener("mouseenter", show);
    node.addEventListener("mouseleave", hideAgain);
    node.addEventListener("focusin", show);
    node.addEventListener("focusout", hideAgain);
    return () => {
      node.removeEventListener("mouseenter", show);
      node.removeEventListener("mouseleave", hideAgain);
      node.removeEventListener("focusin", show);
      node.removeEventListener("focusout", hideAgain);
    };
  }, [revealOnHover, quietDefaults]);

  // Le type, le dossier et la répétition ne se disent plus qu'en pictos (Yann,
  // 4 décembre) : la ligne tient sur un seul rang, la date au bout. Les libellés
  // restent là pour les lecteurs d'écran.
  const typeContent = (
    <Icon as={shopping ? ShoppingBasket : ListChecks} size={16} className="text-muted-foreground" />
  );
  const type = onTypePress ? (
    <Pressable
      onPress={onTypePress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`Type de ${title} : ${shopping ? "liste d'achats" : "liste de tâches"}`}
      className={cn(
        "min-w-0 shrink flex-row items-center gap-1.5 rounded-md px-1.5",
        compact ? "py-0.5" : "py-1",
      )}
    >
      {typeContent}
    </Pressable>
  ) : (
    <View
      accessible
      accessibilityLabel={shopping ? "Liste d'achats" : "Liste de tâches"}
      className="flex-row items-center gap-2"
    >
      {typeContent}
    </View>
  );

  const folder = (
    <Pressable
      onPress={onFolderPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`Dossier de ${title} : ${folderName ?? "aucun"}`}
      className={cn(
        "min-w-0 shrink flex-row items-center gap-1 rounded-md px-1.5",
        compact ? "py-0.5" : "py-1",
      )}
    >
      <Icon as={Folder} size={14} className="text-muted-foreground" />
    </Pressable>
  );

  // L'échéance porte sur la liste entière : elle se lit en tête, et se change
  // d'un appui. Sans date, l'invite reste visible : c'est elle qui la rend
  // atteignable.
  const dueButton = (
    <Pressable
      onPress={onDuePress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`Échéance de ${title} : ${due ?? "aucune"}`}
      className={cn(
        "shrink-0 flex-row items-center gap-1 rounded-md px-1.5",
        compact ? "py-0.5" : "py-1",
      )}
    >
      <Text className="text-muted-foreground text-xs" numberOfLines={1}>
        {due ?? "Date"}
      </Text>
    </Pressable>
  );

  const menu = (
    <Button
      variant="ghost"
      size="icon"
      hitSlop={8}
      onPress={onMenuPress}
      accessibilityLabel={menuLabel}
      className={compact ? "size-7" : "size-8"}
    >
      <Icon as={MoreHorizontal} size={16} className="text-muted-foreground" />
    </Button>
  );

  const hide = revealOnHover && CAN_HOVER && !shown;
  const quiet = quietDefaults && CAN_HOVER && !shown;
  const quietType = quiet && !shopping;
  const quietFolder = quiet && folderName === undefined;
  // Même traitement que `hidden` ci-dessous : sur une ligne qui passe à la ligne,
  // une mention seulement transparente laisserait un trou sous le titre.
  const quietClass = singleLine ? "opacity-0" : "hidden";
  // `group-hover` ne passe pas par react-native-web : le survol est écouté sur le nœud DOM.
  // Sur une seule ligne, les éléments cachés ne réservent pas leur place : sans cela ils
  // écraseraient le titre dans un volet étroit, qui s'afficherait vide.
  // Sur plusieurs lignes, ces éléments passent à la ligne sous le titre : seulement
  // transparents, ils y laissaient un trou de 60 pt dans la Todo de l'agenda sur
  // écran étroit (audit du 2 décembre). Ils sont alors retirés de la mise en page.
  const hidden = hide ? (singleLine ? "w-0 overflow-hidden opacity-0" : "hidden") : undefined;

  return (
    <View ref={root} className="relative">
      {/* La marge à gauche de la ligne : posée dans le vide hors de la carte, elle ne recouvre
          rien, et le survol de la ligne s'y prolonge. */}
      {onGutterPress ? (
        <Pressable
          onPress={onGutterPress}
          accessibilityRole="button"
          accessibilityLabel={`Écrire devant ${title}`}
          style={{ position: "absolute", left: -64, width: 60, top: 0, bottom: 0 }}
          className={Platform.select({ web: "cursor-text" })}
        />
      ) : null}
      {/* Réserve à droite la place du menu, qui est posé par-dessus. */}
      <View
        className={cn(
          "flex-row items-center gap-x-2 gap-y-0.5",
          singleLine ? "flex-nowrap overflow-hidden" : "flex-wrap",
          // Sur une seule ligne, la place du menu est une marge et non un remplissage : le
          // rognage s'arrête avant le menu « ··· », que le texte ne recouvre plus.
          singleLine ? (compact ? "mr-8" : "mr-10") : compact ? "pr-8" : "pr-10",
        )}
      >
        <View
          className={cn(
            "min-w-0 max-w-full shrink flex-row items-center gap-1",
            // Sur une seule ligne, le repli, la case et l'heure gardent leur place : sans ce
            // plancher, type et dossier (affichés au survol) recouvraient l'heure d'une liste
            // dans un volet étroit (Yann, 30 novembre). C'est la droite qui est rognée.
            singleLine && "min-w-[120px]",
          )}
        >
          {leading}
        </View>
        <View
          className={cn(
            "flex-row items-center gap-x-2",
            singleLine ? "shrink-0" : "min-w-0 shrink",
            hidden,
          )}
        >
          {quietType ? <View className={quietClass}>{type}</View> : type}
          {quietFolder ? <View className={quietClass}>{folder}</View> : folder}
          {timeSlot}
        </View>
        {/* La répétition reste visible au repos : c'est elle qui dit que la tâche revient. */}
        {repeat ? (
          <View
            accessible
            accessibilityLabel={repeat}
            className={cn("shrink-0 px-1.5", compact ? "py-0.5" : "py-1")}
          >
            <Icon as={Repeat} size={14} className="text-muted-foreground" />
          </View>
        ) : null}
        {/* Pousse l'échéance à droite quand tout tient sur la ligne ; elle
            descend à gauche quand elle n'y tient plus. */}
        {onBlankPress ? (
          <Pressable
            onPress={onBlankPress}
            accessibilityRole="button"
            accessibilityLabel={`Écrire à la suite de ${title}`}
            style={{ flexGrow: 1, flexBasis: 8, alignSelf: "stretch", minHeight: 24 }}
            className={Platform.select({ web: "cursor-text" })}
          />
        ) : (
          <View style={{ flexGrow: 1, flexBasis: 8 }} />
        )}
        <View className={cn(hidden)}>{dueSlot ?? dueButton}</View>
      </View>
      <View className="absolute right-0 top-0">{menu}</View>
      {location ? (
        <View className="flex-row flex-wrap items-center gap-x-3 gap-y-0.5 pr-10 pt-0.5">
          {location ? (
            <View className="min-w-0 shrink flex-row items-center gap-1">
              <Icon as={MapPin} size={13} className="text-muted-foreground" />
              <Text
                className="text-muted-foreground shrink text-xs"
                numberOfLines={1}
                accessibilityLabel={`Lieu : ${location}`}
              >
                {location}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Zone des lignes, sous l'en-tête. */
export function TaskListCardBody({ children, desktop }: { children: ReactNode; desktop: boolean }) {
  return <View className={cn("gap-0.5", desktop ? "pt-1.5" : "pt-2")}>{children}</View>;
}

/**
 * Hauteur d'une ligne de tâche. Réglable par zone (Réglages › Apparence › espacement des
 * lignes de la Todo du calendrier) : la zone pose sa valeur, les autres gardent
 * `TASK_ROW_HEIGHT`.
 */
const TaskRowHeightContext = createContext(TASK_ROW_HEIGHT);
export const TaskRowHeightProvider = TaskRowHeightContext.Provider;
export function useTaskRowHeight(): number {
  return useContext(TaskRowHeightContext);
}

/** Mesures d'une ligne : sa hauteur, et son retrait quand c'est une sous-tâche. */
export function taskRowStyle(depth: 0 | 1, height: number = TASK_ROW_HEIGHT) {
  return { paddingLeft: TASK_AXIS_OFFSET + depth * TASK_INDENT, minHeight: height };
}

/**
 * Poignée de déplacement, sur le web.
 *
 * Placée après le texte de la ligne : devant, il ne reste que la case à cocher.
 * Quand la ligne n'a rien à déplacer, une cale de même largeur garde le bord
 * droit aligné d'une ligne à l'autre.
 */
export function TaskRowGrip({
  draggable,
  gripRef,
  label,
}: {
  draggable: boolean;
  gripRef: Ref<View>;
  label: string;
}) {
  const rowHeight = useTaskRowHeight();
  if (Platform.OS !== "web") return null;

  return draggable ? (
    <View
      ref={gripRef}
      accessibilityLabel={label}
      style={{ minWidth: TASK_ROW_HEIGHT / 2, minHeight: rowHeight }}
      className="items-center justify-center"
    >
      <Icon as={GripVertical} size={14} className="text-muted-foreground" />
    </View>
  ) : (
    <View style={{ width: TASK_ROW_HEIGHT / 2 }} />
  );
}

/** Case à cocher d'une ligne. `pending` : la ligne n'est pas encore enregistrée. */
export function TaskRowCheckbox({
  done,
  pending = false,
  label,
  onPress,
}: {
  done: boolean;
  pending?: boolean;
  label: string;
  onPress: () => void;
}) {
  const rowHeight = useTaskRowHeight();
  return (
    <Pressable
      onPress={onPress}
      disabled={pending}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done, disabled: pending }}
      accessibilityLabel={label}
      hitSlop={8}
      style={{ minWidth: TASK_ROW_HEIGHT / 2, minHeight: rowHeight }}
      className="items-center justify-center"
    >
      <View
        style={{ width: TASK_CHECKBOX_SIZE, height: TASK_CHECKBOX_SIZE }}
        className={cn(
          // Trait de 1,5 pt dans le gris du texte secondaire : le gris de
          // bordure du thème disparaissait sur fond sombre comme sur fond clair
          // (retour de Yann, 26 novembre).
          "items-center justify-center rounded border-[1.5px]",
          done ? "border-primary bg-primary" : "border-muted-foreground bg-background",
          pending ? "opacity-60" : "",
        )}
      >
        {done ? <Icon as={Check} size={13} className="text-primary-foreground" /> : null}
      </View>
    </Pressable>
  );
}

/** Case pâle d'une ligne d'écriture (espaces partagés, cartes de proposition) : elle ne se coche pas. */
export function TaskRowBlankCheckbox() {
  const rowHeight = useTaskRowHeight();
  return (
    <View
      style={{ minWidth: TASK_ROW_HEIGHT / 2, minHeight: rowHeight }}
      className="items-center justify-center"
    >
      <View
        style={{ width: TASK_CHECKBOX_SIZE, height: TASK_CHECKBOX_SIZE }}
        className="rounded border-[1.5px] border-muted-foreground bg-background opacity-60"
      />
    </View>
  );
}

/**
 * La ligne vierge du bas, sans case ni texte : une zone sur laquelle on clique pour écrire une
 * nouvelle tâche (Yann, 15 décembre : « supprimer les « … » avec la case vide, mais où je peux
 * cliquer et faire sauter une ligne »). La case n'apparaît qu'avec le premier caractère.
 */
export function TaskRowBlankZone({ label, onPress }: { label: string; onPress: () => void }) {
  const rowHeight = useTaskRowHeight();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ minWidth: TASK_ROW_HEIGHT / 2, minHeight: rowHeight }}
      // Le curseur du texte : une zone où l'on écrit, comme dans un traitement de texte.
      className={Platform.select({ web: "cursor-text" })}
    />
  );
}
