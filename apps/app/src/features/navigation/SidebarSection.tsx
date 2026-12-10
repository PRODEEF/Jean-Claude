import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  ChevronDown,
  ChevronRight,
  Folder as FolderIcon,
  MoreHorizontal,
  Plus,
  type LucideIcon,
} from "lucide-react-native";
import type { StatusTone } from "@jc/domain";
import { STATUS_COLORS } from "@jc/design";
import { useTheme } from "@/shared/providers/theme-provider";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { ContextMenu } from "@/shared/ui/context-menu";
import { Icon } from "@/shared/ui/icon";
import { Text } from "@/shared/ui/text";

/**
 * Éléments de rangée partagés par la barre de l'espace personnel et celle d'un
 * espace collaboratif : les deux doivent avoir exactement la même structure,
 * donc le même rendu.
 */

/**
 * Surligne la rangée de la route courante : toute la ligne en bleu, celui que l'utilisateur a choisi
 * dans les réglages, texte et pictogramme en blanc (Yann, 7 décembre, thème sombre comme clair).
 *
 * `bg-primary` et non le `bg-accent` de shadcn : celui-ci est le gris du survol, et la rangée
 * ouverte se confondrait avec celle que le curseur ne fait que traverser. Le texte et l'icône
 * suivent par `rowLabel` et `rowIcon`.
 */
export function selected(base: string, active: boolean): string {
  return active ? `${base} bg-primary` : base;
}

/** Couleur du pictogramme d'une rangée : blanc sur le fond bleu de la rangée sélectionnée. */
export function rowIcon(active: boolean): string {
  return active ? "text-primary-foreground" : "text-muted-foreground";
}

/**
 * Libellé d'une rangée de la barre — dossier, conversation ou liste.
 *
 * Couleur de texte pleine, sélectionné ou non : en gris, les noms se lisaient
 * mal, surtout en thème sombre (signalé en usage réel). La rangée ouverte se
 * distingue par sa graisse et, pour une conversation, par son fond.
 *
 * `font-normal` est explicite et non omis : `Button` publie `font-medium` par
 * son `TextClassContext`, dont toute rangée hériterait sinon — l'arborescence
 * entière paraissait alors sélectionnée. Un non-lu passe en gras, en plus de
 * la pastille : la graisse se lit même quand la pastille est hors champ.
 */
export function rowLabel(active: boolean, unread = false): string {
  let weight = "font-normal";
  if (active) weight = "font-medium";
  if (unread) weight = "font-bold";
  return `flex-1 text-sm ${weight} ${active ? "text-primary-foreground" : "text-foreground"}`;
}

export type SectionMenuItem = { label: string; onPress: () => void };

export function SectionLabel({
  children,
  icon,
  action,
  menu,
  collapse,
  unread = 0,
  tone,
}: {
  children: string;
  /** Silhouette, horloge, etc. — à gauche du titre, avant le chevron. */
  icon?: LucideIcon;
  /** « + » toujours visible — « Mes dossiers » crée un dossier en dessous. */
  action?: { label: string; onPress: () => void };
  /**
   * « … » au survol, et le même menu au clic droit sur le titre.
   * Absent pour « Récents », qui n'a pas ces actions.
   */
  menu?: { label: string; items: SectionMenuItem[] };
  /** Rend le titre repliable — nouvelle navigation uniquement. */
  collapse?: { open: boolean; onToggle: () => void };
  /** Pastille de non-lu, à côté du titre. Absente à zéro. */
  unread?: number;
  /** Pastille d'état déjà calculée : l'emporte sur `unread`. */
  tone?: StatusTone | null;
}) {
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  const openMenu = (x: number, y: number) => setMenuAt({ x, y });

  return (
    <View className="group flex-row items-center justify-between pb-1 pt-3">
      {collapse ? (
        // Le titre entier replie la section, comme les « Starred » et
        // « Recents » de Claude (§4.2). Le chevron reste visible : au doigt,
        // rien d'autre ne dirait que le titre se touche. L'appui long et le
        // clic droit ouvrent le menu, sans replier.
        <Button
          variant="ghost"
          size="sm"
          onPress={collapse.onToggle}
          onLongPress={
            menu ? (event) => openMenu(event.nativeEvent.pageX, event.nativeEvent.pageY) : undefined
          }
          {...(menu ? contextMenuProps(openMenu) : {})}
          hitSlop={4}
          accessibilityLabel={collapse.open ? `Replier ${children}` : `Déplier ${children}`}
          accessibilityState={{ expanded: collapse.open }}
          className="h-auto min-w-0 flex-1 justify-start gap-1.5 px-2 py-1"
        >
          {icon ? <Icon as={icon} size={14} className="shrink-0 text-muted-foreground" /> : null}
          <Text
            className="min-w-0 shrink text-xs font-medium text-muted-foreground"
            numberOfLines={1}
          >
            {children}
          </Text>
          <Icon
            as={collapse.open ? ChevronDown : ChevronRight}
            size={12}
            className="shrink-0 text-muted-foreground"
          />
        </Button>
      ) : (
        // Plus grand que le nom des dossiers (`text-sm`) : c'est le titre de ce
        // qui suit, il doit se lire au-dessus d'eux et non à côté.
        <Text className="px-2 text-base font-medium text-muted-foreground">{children}</Text>
      )}
      {/* Même colonne que la pastille d'une conversation : à droite du titre,
          juste avant le « + » ou le « … ». Masquée section ouverte — les
          rangées portent alors la leur. */}
      {collapse && !collapse.open ? (
        <UnreadBadge count={unread} {...(tone !== undefined ? { tone } : {})} />
      ) : null}
      {action ? (
        <Button
          variant="ghost"
          size="icon"
          onPress={action.onPress}
          hitSlop={8}
          accessibilityLabel={action.label}
          className="size-8"
        >
          <Icon as={Plus} size={16} className="text-muted-foreground" />
        </Button>
      ) : null}
      {menu ? <RowMenuButton label={menu.label} onOpen={openMenu} /> : null}
      {/* « Récents » n'a ni « + » ni « … ». Ce vide garde la pastille dans la
          même colonne que celles des conversations, qui précèdent leur menu. */}
      {collapse && !action && !menu && Platform.OS === "web" ? <View className="size-8" /> : null}
      {menu && menuAt ? (
        <ContextMenu
          x={menuAt.x}
          y={menuAt.y}
          onClose={() => setMenuAt(null)}
          items={menu.items.map((item) => ({
            ...item,
            onPress: () => {
              setMenuAt(null);
              item.onPress();
            },
          }))}
        />
      ) : null}
    </View>
  );
}

/**
 * Conversations affichées d'emblée dans « Récents », puis à chaque « Afficher
 * plus » — nouvelle navigation uniquement. Au-delà d'une vingtaine, la section
 * repousse le pied de barre sans rien apporter : on y cherche une conversation
 * récente, les autres se retrouvent par la recherche.
 */
export const RECENT_PAGE_SIZE = 20;

/** Dévoile la tranche suivante de « Récents ». */
export function ShowMoreRow({ onPress }: { onPress: () => void }) {
  return (
    <Button variant="ghost" size="sm" onPress={onPress} className="justify-start gap-2 px-2">
      <Icon as={Plus} size={14} className="text-muted-foreground" />
      <Text className="text-xs font-normal text-muted-foreground">Afficher plus</Text>
    </Button>
  );
}

const SECTION_STORAGE_PREFIX = "jc.sidebar-section.";

/**
 * Section repliable de la barre, dépliée tant que l'utilisateur ne l'a pas
 * repliée. Mémorisé sur l'appareil, comme le choix de navigation : c'est une
 * préférence d'affichage, sans valeur d'un appareil à l'autre.
 */
/**
 * La bande d'icônes et la barre complète sont montées ensemble : une section
 * dépliée depuis l'une doit l'être aussi dans l'autre.
 */
const sectionListeners = new Map<string, Set<(open: boolean) => void>>();

export function useSectionOpen(section: string): [boolean, () => void] {
  const [open, setOpen] = useState(true);
  const key = `${SECTION_STORAGE_PREFIX}${section}`;

  useEffect(() => {
    const listeners = sectionListeners.get(key) ?? new Set<(open: boolean) => void>();
    sectionListeners.set(key, listeners);
    listeners.add(setOpen);
    return () => {
      listeners.delete(setOpen);
    };
  }, [key]);

  useEffect(() => {
    AsyncStorage.getItem(key)
      .then((stored) => {
        if (stored === "closed") setOpen(false);
      })
      // Stockage indisponible (navigation privée) : la section reste dépliée.
      .catch(() => undefined);
  }, [key]);

  const toggle = () => {
    const next = !open;
    for (const listener of sectionListeners.get(key) ?? [setOpen]) listener(next);
    AsyncStorage.setItem(key, next ? "open" : "closed").catch(() => undefined);
  };

  return [open, toggle];
}

/**
 * Le pointeur peut-il survoler ? Faux au doigt, y compris dans un navigateur
 * de téléphone — `Platform.OS` ne suffit pas à le dire.
 */
function canHover(): boolean {
  if (Platform.OS !== "web" || typeof window === "undefined") return false;
  return window.matchMedia?.("(hover: hover)").matches ?? false;
}

/**
 * Icône d'une rangée de dossier.
 *
 * L'icône de dossier seule, que le chevron remplace au survol — la rangée
 * gagne la largeur du chevron. Sans survol possible, le chevron seul, en
 * permanence : c'est lui qui dit qu'un dossier se déplie, le problème déjà
 * signalé en usage réel quand il n'apparaissait qu'au survol.
 */
export function FolderToggleIcon({ open }: { open: boolean }) {
  const chevron = open ? ChevronDown : ChevronRight;
  // Le dossier prend la couleur choisie pour l'assistant (Yann, 10 décembre) ; le chevron,
  // lui, reste discret. La couleur passe en propriété et non en classe : une classe serait
  // recopiée sur chaque tracé de l'icône.
  const { palette } = useTheme();

  if (!canHover()) {
    return (
      <View className="size-4 items-center justify-center">
        <Icon as={chevron} size={14} className="text-muted-foreground" />
      </View>
    );
  }

  // Les deux icônes superposées, basculées par opacité : la rangée garde la
  // même largeur, et le libellé ne saute pas au passage du curseur.
  return (
    <View className="size-4 items-center justify-center">
      <View className="group-hover:opacity-0">
        <Icon as={FolderIcon} size={16} color={palette.accent} />
      </View>
      <View className="absolute inset-0 items-center justify-center opacity-0 group-hover:opacity-100">
        <Icon as={chevron} size={14} className="text-muted-foreground" />
      </View>
    </View>
  );
}

/** Diamètre d'une pastille : 6 pt le 4 décembre (le tiers de l'ancienne), agrandi de moitié le 7 décembre à la demande de Yann pour mieux la voir. */
const STATUS_DOT_SIZE = 9;

const TONE_LABELS: Record<StatusTone, string> = {
  action: "À vous de répondre",
  new: "Nouveau",
  done: "Terminé",
};

/**
 * Pastille d'état : un point de couleur, sans chiffre. Bleu, la balle est chez
 * l'utilisateur ; orange, du nouveau ; vert, c'est fait (`StatusTone`). Le nombre
 * exact reste dans le libellé d'accessibilité de la rangée.
 */
export function StatusDot({ tone }: { tone: StatusTone | null }) {
  const { scheme } = useTheme();
  if (tone === null) return null;

  return (
    <View
      accessible
      accessibilityLabel={TONE_LABELS[tone]}
      style={{
        width: STATUS_DOT_SIZE,
        height: STATUS_DOT_SIZE,
        borderRadius: STATUS_DOT_SIZE / 2,
        marginHorizontal: 3,
        backgroundColor: STATUS_COLORS[scheme][tone],
      }}
    />
  );
}

/**
 * Pastille à partir d'un compte : des messages, des mails ou des messages de
 * groupe non lus sont du nouveau (orange) ; une question restée sans réponse
 * est à l'utilisateur de répondre (bleu). `tone` impose l'état quand l'appelant
 * l'a déjà calculé.
 */
export function UnreadBadge({
  count,
  pendingQuestion = false,
  tone,
}: {
  count: number;
  pendingQuestion?: boolean;
  tone?: StatusTone | null;
}) {
  const resolved =
    tone !== undefined ? tone : pendingQuestion ? "action" : count > 0 ? "new" : null;
  return <StatusDot tone={resolved} />;
}

/**
 * Le menu d'une rangée, atteignable à la souris.
 *
 * Le clic droit reste le geste principal, mais il ne s'apprend pas : rien
 * n'indique qu'une rangée en porte un. Ce bouton le montre au survol, et ouvre
 * exactement le même menu — c'est ce que font Notion et Apple Notes (§4.2).
 *
 * Web seulement, et l'opacité plutôt que le montage : un bouton qui
 * n'existerait qu'au survol de la rangée disparaîtrait à l'instant où le
 * curseur le vise. Au doigt, où il n'y a pas de survol, il volerait 32 pt au
 * nom de la conversation — l'appui long y tient déjà ce rôle.
 */
export function RowMenuButton({
  label,
  onOpen,
}: {
  label: string;
  onOpen: (x: number, y: number) => void;
}) {
  if (Platform.OS !== "web") return null;

  return (
    <Button
      variant="ghost"
      size="icon"
      hitSlop={8}
      onPress={(event) => onOpen(event.nativeEvent.pageX, event.nativeEvent.pageY)}
      {...contextMenuProps(onOpen)}
      accessibilityLabel={label}
      className={cn("size-8 opacity-0", Platform.select({ web: "group-hover:opacity-100" }))}
    >
      <Icon as={MoreHorizontal} size={16} className="text-muted-foreground" />
    </Button>
  );
}

/**
 * Ouverture au clic droit.
 *
 * `onContextMenu` est transmis par react-native-web mais absent des types
 * React Native, qui ne décrivent que le tactile : il est donc déclaré ici, et
 * n'est posé que sur web — ailleurs il n'existe pas d'événement à recevoir.
 * `preventDefault` évite que le menu du navigateur se superpose au nôtre.
 */
type WebContextMenuProps = {
  onContextMenu?: (event: { preventDefault: () => void; clientX: number; clientY: number }) => void;
};

export function contextMenuProps(open: (x: number, y: number) => void): WebContextMenuProps {
  if (Platform.OS !== "web") return {};
  return {
    onContextMenu: (event) => {
      event.preventDefault();
      open(event.clientX, event.clientY);
    },
  };
}

/**
 * Ce que montre un dossier vide.
 *
 * « Vide » constatait sans rien proposer. L'invitation à écrire, elle, range la
 * conversation dans ce dossier d'entrée de jeu : c'est le seul endroit où le
 * choix du rangement précède la capture (§13.4.1), et il ne demande rien —
 * l'utilisateur l'a déjà exprimé en partant de ce dossier.
 */
export function NewConversationRow({ onPress }: { onPress: () => void }) {
  return (
    <Button variant="ghost" size="sm" onPress={onPress} className="justify-start gap-2 px-2">
      <Icon as={Plus} size={14} className="text-muted-foreground" />
      <Text className="text-xs font-normal text-muted-foreground">Nouvelle conversation</Text>
    </Button>
  );
}
