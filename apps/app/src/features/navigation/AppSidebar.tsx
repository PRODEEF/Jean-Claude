import { useEffect, useRef, useState, type ReactNode } from "react";
import { PanResponder, ScrollView, View } from "react-native";
import { useMutation, useQueries, useQueryClient } from "@tanstack/react-query";
import { useGlobalSearchParams, usePathname, useRouter } from "expo-router";
import { vars } from "nativewind";
import {
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  FileText,
  Folder as FolderIcon,
  Gauge,
  Inbox,
  CalendarDays,
  ListChecks,
  CalendarCheck,
  LogOut,
  MessageCircle,
  MessageSquareWarning,
  MessagesSquare,
  Mail,
  Mic,
  PanelLeft,
  ChevronsLeft,
  ChevronsRight,
  Plus,
  Search,
  Settings,
  Users,
  Video,
  type LucideIcon,
} from "lucide-react-native";
import { ApiError } from "@jc/api-client";
import { MEETING_DOCUMENT_KINDS, MEETING_DOCUMENT_TITLES } from "@jc/domain";
import type {
  Conversation,
  Folder,
  FolderTreeNode,
  Group,
  StatusTone,
  TaskList,
  TaskListWithTasks,
} from "@jc/domain";
import { conversationTone, strongestTone } from "@jc/domain";
import { useTaskLists } from "@/shared/hooks/use-task-lists";
import { api } from "@/shared/lib/api";
import {
  ConversationContextMenu,
  type ConversationMenuTarget,
} from "@/features/conversation/ConversationContextMenu";
import { ConversationDeleteDialog } from "@/features/conversation/ConversationDeleteDialog";
import { ConversationDialog } from "@/features/conversation/ConversationDialog";
import {
  ConversationDropDialog,
  type ConversationDrop,
} from "@/features/conversation/ConversationDropDialog";
import { ConversationNameRow } from "@/features/conversation/ConversationNameRow";
import { FeedbackDialog } from "@/features/feedback/FeedbackDialog";
import { FolderContextMenu, type FolderMenuTarget } from "@/features/folder/FolderContextMenu";
import { FolderDeleteDialog } from "@/features/folder/FolderDeleteDialog";
import { moveErrorMessage, useFolderActions } from "@/features/folder/hooks/use-folder-actions";
import { FolderNameRow, type FolderNameTarget } from "@/features/folder/FolderNameRow";
import { TaskListDialog, type TaskListTarget } from "@/features/todo/TaskListDialog";
import { useExtractGroupList } from "@/features/group/hooks/use-groups";
import { GroupFoldersDialog } from "@/features/group/GroupFoldersDialog";
import { WorkspaceSidebarBody } from "@/features/workspace/WorkspaceSidebarBody";
import { InvitationsDialog } from "@/features/workspace/InvitationsDialog";
import { useReceivedInvitations, useWorkspaces } from "@/features/workspace/hooks/use-workspaces";
import { WorkspaceNameDialog } from "@/features/workspace/WorkspaceNameDialog";
import {
  useConversationDragSource,
  useFolderDragSource,
  useFolderDropTarget,
} from "./sidebar-drag";
import { Avatar, AvatarFallback } from "@/shared/ui/avatar";
import { Button } from "@/shared/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/shared/ui/collapsible";
import { Icon } from "@/shared/ui/icon";
import { Separator } from "@/shared/ui/separator";
import { ContextMenu } from "@/shared/ui/context-menu";
import { Text } from "@/shared/ui/text";
import { useShortcuts } from "@/shared/providers/shortcuts";
import { useRailWideSetting } from "@/shared/lib/rail-wide-setting";
import { RAIL_MAX_WIDTH, RAIL_MIN_WIDTH, useRailWidth } from "@/shared/lib/rail-width-setting";
import { useCurrentUser } from "@/shared/hooks/use-current-user";
import { cn } from "@/shared/lib/utils";
import { HEADER_HEIGHT } from "@/shared/ui/screen-shell";
import { useAssistantName, useProfile } from "@/shared/hooks/use-profile";
import { useAuth } from "@/shared/providers/auth-provider";
import { useTheme } from "@/shared/providers/theme-provider";
import { useSidebarData, type SidebarGroup } from "./use-sidebar-data";
import {
  contextMenuProps,
  FolderToggleIcon,
  NewConversationRow,
  RECENT_PAGE_SIZE,
  RowMenuButton,
  rowIcon,
  rowLabel,
  SectionLabel,
  selected,
  ShowMoreRow,
  UnreadBadge,
  useSectionOpen,
} from "./SidebarSection";
import { UTILITY_LINKS } from "./utility-links";
import { panelOfPath, setSidebarPanel, useSidebarPanel, type SidebarPanel } from "./sidebar-panel";
import { setSidebarSlotHosted, useSidebarSlot } from "./sidebar-slot";
import { setFocusedFolder, useFocusedFolder } from "./sidebar-folder-focus";
import { useMailUnseen } from "@/features/mail/use-mail";
import { NotificationBell } from "@/features/notifications/NotificationBell";
import {
  meetingDocumentHref,
  meetingIdOfDocumentPath,
  useMeetingDocumentIds,
} from "@/features/meeting/use-meeting-documents";
import { SECTIONS, type SectionKind } from "@/features/meeting/sections";
import {
  useCreateSectionConversation,
  useSectionConversations,
} from "@/features/meeting/use-section-conversations";

/** Largeur de la barre latérale avant tout ajustement (Yann, 14 décembre : 200 pt). */
export const SIDEBAR_DEFAULT_WIDTH = 200;

/**
 * Bornes du redimensionnement.
 *
 * Sous 200 pt, les titres de conversation se tronquent au 2e mot et
 * l'arborescence devient illisible ; au-delà de 420 pt, la barre mange la
 * colonne de lecture du fil sur un écran d'ordinateur portable.
 */
export const SIDEBAR_MIN_WIDTH = 200;
export const SIDEBAR_MAX_WIDTH = 420;

/** Largeur de la bande d'icônes qui reste quand la barre est repliée (ordinateur). */
export const SIDEBAR_RAIL_WIDTH = 56;

export type AppSidebarProps = {
  /** Referme le tiroir après navigation — sans effet quand la barre est fixe. */
  onNavigate?: () => void;
  /** Largeur courante ; le parent la détient pour qu'elle survive au repli. */
  width?: number;
  /** Fourni uniquement quand la barre est fixe : le tiroir ne se redimensionne pas. */
  onResize?: (width: number) => void;
  /** Masque la barre depuis son propre en-tête. */
  onCollapse?: () => void;
  /**
   * Barre repliée en bande d'icônes : chaque section devient son symbole et
   * rouvre la barre d'un appui. Les fenêtres (recherche, invitations, nouvel
   * espace, menu du compte) restent celles de la barre ouverte.
   */
  rail?: boolean;
  /** Rouvre la barre depuis la bande. */
  onExpand?: () => void;
  /** La barre complète est ouverte à côté de la bande : le premier bouton la referme. */
  railExpanded?: boolean;
  /**
   * Barre complète posée à côté de la bande d'icônes : elle ne redit pas ce que
   * la bande porte déjà (masquer, chercher, invitations, compte) et ses
   * raccourcis perdent leur icône (Yann, 1er décembre : « des doublons »).
   */
  besideRail?: boolean;
};

/** La bande de gauche : mails, calendrier (semaine), Todo (vue Todo du calendrier), puis les listes. */
const RAIL_LINKS = [
  { key: "mail", href: "/mail", go: "/mail", label: "Mails", icon: Mail },
  {
    key: "calendar",
    href: "/calendar",
    go: "/calendar?view=week",
    label: "Calendrier",
    icon: CalendarDays,
  },
  {
    key: "calendar-todo",
    href: "/calendar",
    go: "/calendar?view=todo",
    label: "Todo",
    icon: CalendarCheck,
  },
  { key: "todo", href: "/todo", go: "/todo", label: "Mes listes", icon: ListChecks },
] as const;

/** Mails, calendrier puis listes : l'ordre de l'en-tête de la barre. */
const HEADER_SHORTCUTS = ["/mail", "/calendar", "/todo"].flatMap((href) =>
  UTILITY_LINKS.filter((link) => link.href === href),
);

/**
 * Barre latérale de navigation.
 *
 * Reprend la structure du bloc `sidebar` de shadcn : en-tête, sections
 * libellées, groupes repliables, pied de barre. Le bloc lui-même n'existe pas
 * dans react-native-reusables — il tient à Radix, donc au DOM — il est ici
 * recomposé depuis les primitives portées (`Collapsible`, `Button`,
 * `Separator`), ce qui le rend utilisable aussi sur iOS et Android.
 */
export function AppSidebar({
  onNavigate,
  width = SIDEBAR_DEFAULT_WIDTH,
  onResize,
  onCollapse,
  rail = false,
  onExpand,
  railExpanded = false,
  besideRail = false,
}: AppSidebarProps) {
  const { displayName, initials } = useCurrentUser();
  const { signOut } = useAuth();
  const { openSearch } = useShortcuts();
  /** Bande d'icônes agrandie, avec le nom de chaque onglet à côté de son icône. */
  const [railWide, setRailWide] = useRailWideSetting();
  const wide = rail && railWide;
  const [railWidth, setRailWidth] = useRailWidth();
  /** Point d'ouverture du menu du profil, `null` quand il est fermé. */
  const [profileMenu, setProfileMenu] = useState<{ x: number; y: number } | null>(null);
  const [foldersOpen, toggleFolders] = useSectionOpen("folders");
  const [collaborationsOpen, toggleCollaborations] = useSectionOpen("collaborations");
  const [conversationsOpen, toggleConversations] = useSectionOpen("recents");
  const [recentLimit, setRecentLimit] = useState(RECENT_PAGE_SIZE);
  const router = useRouter();
  const pathname = usePathname();
  // La vue du calendrier : « Calendrier » et « Todo » sont deux entrées de la bande vers le même écran.
  const { view: calendarView } = useGlobalSearchParams<{ view?: string }>();
  const onCalendarTodo = pathname === "/calendar" && calendarView === "todo";
  const queryClient = useQueryClient();
  const assistantName = useAssistantName();
  const storedPanel = useSidebarPanel();
  // Les rubriques des réglages n'ont de sens que sur l'écran des réglages.
  const panel: SidebarPanel =
    storedPanel === "settings" && pathname !== "/settings" ? "conversations" : storedPanel;
  // L'écran ouvert désigne son icône : la marge 2 la suit, que l'on arrive par la bande, un lien
  // d'un rappel ou le bouton précédent.
  // Une réunion ou une visio ouverte garde sa marge : sans cela, créer une réunion ouvrait la
  // conversation et la marge repassait sur « Conversations », avec toutes les autres (Yann, 15 décembre).
  const meetings = useSectionConversations("meeting").data?.items;
  const visios = useSectionConversations("visio").data?.items;
  // Un document de réunion garde, comme la réunion elle-même, la marge « Réunion ».
  const openId = pathname.startsWith("/chat/")
    ? pathname.slice("/chat/".length)
    : meetingIdOfDocumentPath(pathname);
  const sectionOfOpen: SidebarPanel | null =
    openId === null
      ? null
      : meetings?.some((conversation) => conversation.id === openId)
        ? "meeting"
        : visios?.some((conversation) => conversation.id === openId)
          ? "visio"
          : null;
  // Ouvrir une conversation ou un écran efface le dossier mis en avant.
  const shownPath = useRef(pathname);
  useEffect(() => {
    // Pas au montage : la barre peut s'ouvrir justement pour montrer ce dossier.
    if (shownPath.current === pathname) return;
    shownPath.current = pathname;
    setFocusedFolder(null);
  }, [pathname]);
  const pathPanel = sectionOfOpen ?? panelOfPath(pathname);
  useEffect(() => {
    // Récents et Mes dossiers ouvrent une conversation : la bande garde leur entrée allumée au
    // lieu de repasser sur « Conversations ».
    if (pathPanel === "conversations" && (panel === "recents" || panel === "folders")) return;
    if (pathPanel) setSidebarPanel(pathPanel);
    // `panel` n'est lu qu'au changement d'écran : un clic sur la bande ne doit pas être défait.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathPanel]);
  // Conversations, Récents et Mes dossiers montrent la même barre (Nouvelle conversation, dossiers,
  // récents) ; seul l'écran du milieu change (Yann, 28 décembre).
  const conversationsView = panel === "conversations" || panel === "recents" || panel === "folders";
  /** Ce que la marge 2 montre : seulement dans la barre posée à côté de la bande. */
  const showPanel = (key: SidebarPanel) => !besideRail || panel === key;
  // Dossiers et Récents ont leur propre icône, et se retrouvent aussi dans la marge « Conversations ».
  const showConversationPart = () => !besideRail || conversationsView;
  // Mails pose son arborescence dans la marge 2 : elle la montre tant que l'écran la fournit.
  const slot = useSidebarSlot();
  const hostsSlot = besideRail && (panel === "mail" || panel === "settings") && slot !== null;
  useEffect(() => {
    if (!besideRail) return;
    setSidebarSlotHosted(hostsSlot);
    return () => setSidebarSlotHosted(false);
  }, [besideRail, hostsSlot]);
  const isAdmin = useProfile().data?.isAdmin === true;
  const { palette } = useTheme();
  const { groups, all, channel, isLoading, error } = useSidebarData();
  const [deleting, setDeleting] = useState<Folder | null>(null);
  const [menuTarget, setMenuTarget] = useState<FolderMenuTarget | null>(null);
  /** Dossier en cours de nommage — création ou renommage, `null` si aucun. */
  const [naming, setNaming] = useState<FolderNameTarget | null>(null);
  /** Todoliste en cours de création depuis un dossier, `null` si aucune. */
  const [listTarget, setListTarget] = useState<TaskListTarget | null>(null);
  /** Conversation dont le menu contextuel est ouvert, `null` si aucun. */
  const [conversationMenu, setConversationMenu] = useState<ConversationMenuTarget | null>(null);
  /** Conversation dont le titre s'édite en ligne, `null` si aucune. */
  const [renaming, setRenaming] = useState<Conversation | null>(null);
  /** Conversation dont la fenêtre de rangement est ouverte, `null` si aucune. */
  const [filing, setFiling] = useState<Conversation | null>(null);
  /** Conversation en attente de confirmation de suppression, `null` si aucune. */
  const [deletingConversation, setDeletingConversation] = useState<Conversation | null>(null);
  /** Conversation lâchée sur un dossier, en attente du choix de rangement. */
  const [drop, setDrop] = useState<ConversationDrop | null>(null);
  /** Ce qu'a répondu le serveur au dernier déplacement raté, `null` sinon. */
  const [moveError, setMoveError] = useState<string | null>(null);
  /** Ce qu'a répondu le serveur à la dernière conversion en todoliste ratée. */
  const [extractError, setExtractError] = useState<string | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const { move } = useFolderActions();
  const [creatingWorkspace, setCreatingWorkspace] = useState(false);
  const [invitationsOpen, setInvitationsOpen] = useState(false);
  const receivedInvitations = useReceivedInvitations();
  const pendingInvitations = (receivedInvitations.data ?? []).filter(
    (invitation) => invitation.status === "pending",
  ).length;
  /** Conversation de groupe dont le menu est ouvert depuis « Récents ». */
  const [groupMenu, setGroupMenu] = useState<ConversationMenuTarget<Group> | null>(null);
  const [filingGroup, setFilingGroup] = useState<Group | null>(null);
  const workspaces = useWorkspaces();
  const workspaceItems = workspaces.data ?? [];
  // Même clé que `useGroups` : le cache est partagé avec la section de l'espace.
  const groupQueries = useQueries({
    queries: workspaceItems.map((workspace) => ({
      queryKey: ["workspace", workspace.id, "groups"] as const,
      queryFn: () => api.groups.list(workspace.id),
    })),
  });
  const extractGroupList = useExtractGroupList();
  const mailUnseen = useMailUnseen();

  const go = (href: string) => {
    router.push(href as never);
    onNavigate?.();
  };

  /**
   * Conversion à la demande (A.2, #17) : la carte de proposition se lit dans
   * le fil de la conversation visée, comme n'importe quelle autre suggestion
   * — l'assistant propose, il n'exécute pas (§12.1).
   */
  const extractTaskList = useMutation({
    mutationFn: (id: string) => api.conversations.extractTaskList(id),
    onSuccess: async (_suggestion, id) => {
      setExtractError(null);
      await queryClient.invalidateQueries({ queryKey: ["conversation", id, "suggestions"] });
      go(`/chat/${id}`);
    },
    onError: (cause: Error) => setExtractError(extractErrorMessage(cause)),
  });

  const createRootFolder = () => setNaming({ kind: "create", parentId: null });

  /**
   * Conversation lâchée sur un dossier.
   *
   * Rien à faire quand elle n'est déjà rangée que là : la fenêtre poserait une
   * question dont les deux réponses donnent le même résultat.
   */
  const dropOnFolder = (folder: FolderTreeNode, conversationId: string) => {
    const conversation = all.find((item) => item.id === conversationId);
    if (!conversation) return;
    if (conversation.folderIds.length === 1 && conversation.folderIds[0] === folder.id) return;

    setDrop({ conversation, folder });
  };

  /**
   * Dossier lâché sur un autre, ou sur l'en-tête de section pour le remonter à
   * la racine. Sa branche entière le suit — sous-dossiers, conversations et
   * todolistes gardent leur rangement relatif.
   *
   * Les trois refus se lisent depuis l'arborescence déjà chargée. Le serveur
   * les refuse aussi, mais un aller-retour pour un geste sans effet afficherait
   * une erreur là où il ne s'est rien passé. La profondeur et les homonymes,
   * eux, restent à sa charge : la barre n'a pas de quoi les trancher.
   */
  const moveFolder = (targetId: string | null, movedId: string) => {
    if (movedId === targetId) return;

    const moved = findGroup(groups, movedId);
    if (!moved) return;
    if (moved.folder.parentId === targetId) return;
    if (targetId !== null && findGroup(moved.children, targetId)) return;

    setMoveError(null);
    move.mutate(
      { id: movedId, parentId: targetId },
      { onError: (cause) => setMoveError(moveErrorMessage(cause)) },
    );
  };

  const { ref: rootDropRef, isOver: isOverRoot } = useFolderDropTarget({
    onFolder: (folderId) => moveFolder(null, folderId),
  });

  // « Récents » mêle les deux listes déjà chargées. Le tri n'est pas une règle
  // métier : chaque source arrive déjà ordonnée, et seule l'interface a besoin
  // de les entrelacer par date du dernier message.
  const recent = [
    ...all.map((conversation) => ({
      kind: "personal" as const,
      id: conversation.id,
      at: activityTime(conversation.lastMessageAt, conversation.createdAt),
      conversation,
    })),
    ...groupQueries.flatMap((query) =>
      (query.data ?? []).map((group) => ({
        kind: "group" as const,
        id: group.id,
        at: activityTime(group.lastMessageAt, group.createdAt),
        group,
      })),
    ),
  ].sort((left, right) => right.at - left.at);
  const groupsUnavailable = groupQueries.some((query) => query.error);
  // Pastille d'état de chaque conversation : la conversation ouverte n'en porte pas, on la lit déjà.
  const lists = useTaskLists().data ?? [];
  const toneOfConversation = (conversation: Conversation): StatusTone | null =>
    pathname === `/chat/${conversation.id}` ? null : conversationTone(conversation, lists);
  const toneOfGroup = (group: Group): StatusTone | null =>
    pathname === `/workspace/${group.workspaceId}/group/${group.id}` || group.unreadCount === 0
      ? null
      : "action";
  const recentTone = strongestTone(
    recent.map((entry) =>
      entry.kind === "personal" ? toneOfConversation(entry.conversation) : toneOfGroup(entry.group),
    ),
  );
  const foldersTone = strongestTone(
    all.map((conversation) =>
      conversation.folderIds.length === 0 ? null : toneOfConversation(conversation),
    ),
  );
  const collaborationsTone = strongestTone(
    groupQueries.flatMap((query) => (query.data ?? []).map(toneOfGroup)),
  );

  // Mails porte sa navigation au centre tant que sa marge n'accueille pas son arborescence.
  if (besideRail && panel === "mail" && slot === null) {
    return null;
  }

  return (
    <View
      className={`h-full border-r border-border ${rail ? "bg-rail" : "bg-sidebar"}`}
      // Le fond de survol et de sélection de shadcn (`accent`) est le gris de
      // `surface` — celui de la barre elle-même. La rangée active s'y fondait :
      // rien ne montrait que le calendrier était ouvert. Il est foncé ici, pour
      // la barre seulement ; ailleurs, il se pose sur le fond blanc de l'écran.
      style={[
        { width: rail ? (wide ? railWidth : SIDEBAR_RAIL_WIDTH) : width },
        vars({ "--accent": palette.border }),
      ]}
    >
      {rail ? (
        <View className={`flex-1 gap-1 py-3 ${wide ? "items-stretch" : "items-center"}`}>
          {/* L'en-tête de la bande : agrandir ou réduire la bande, masquer la barre, chercher. Trois
              pictogrammes de même taille qui ne s'étendent jamais avec la bande : alignés sur une
              ligne quand elle est agrandie, l'un sous l'autre quand elle est réduite (Yann, 28 décembre). */}
          <View
            className={wide ? "flex-row items-center justify-between px-2" : "items-center gap-1"}
          >
            <RailButton
              icon={wide ? ChevronsLeft : ChevronsRight}
              label={
                wide ? "Réduire la bande aux icônes" : "Agrandir la bande avec le nom des onglets"
              }
              onPress={() => setRailWide(!railWide)}
            />
            <RailButton
              icon={PanelLeft}
              label={railExpanded ? "Masquer la navigation" : "Afficher la navigation"}
              onPress={() => (railExpanded ? onCollapse?.() : onExpand?.())}
            />
            <RailButton
              icon={Search}
              label="Rechercher une conversation"
              onPress={() => openSearch()}
            />
          </View>
          <RailButton
            label={`Ouvrir le fil permanent avec ${assistantName}`}
            text={assistantName}
            wide={wide}
            active={pathname === "/assistant"}
            badge={pathname === "/assistant" ? 0 : (channel?.unreadCount ?? 0)}
            onPress={() => {
              setSidebarPanel("assistant");
              go("/assistant");
            }}
            symbol={<AssistantInitials name={assistantName} />}
          />
          <RailButton
            label="Démarrer une nouvelle conversation"
            text="Nouvelle conversation"
            wide={wide}
            onPress={() => go("/chat")}
            symbol={
              <View className="size-6 items-center justify-center rounded-full bg-primary">
                <Icon as={Plus} size={16} className="text-primary-foreground" />
              </View>
            }
          />
          {/* Conversations : « Nouvelle conversation », les dossiers puis les récentes (Yann, 14 décembre). */}
          <RailButton
            icon={MessageCircle}
            label="Conversations"
            text="Conversations"
            wide={wide}
            active={railExpanded && panel === "conversations"}
            onPress={() => {
              setSidebarPanel("conversations");
              onExpand?.();
              // Arrive sur « Nouvelle conversation ».
              go("/chat");
            }}
          />
          <RailButton
            icon={MessagesSquare}
            label="Récents"
            text="Récents"
            wide={wide}
            tone={recentTone}
            active={railExpanded && panel === "recents"}
            onPress={() => {
              setSidebarPanel("recents");
              if (!conversationsOpen) toggleConversations();
              onExpand?.();
              // Arrive sur la dernière conversation récente. Une réunion ou une visio n'en est pas
              // une ici : elle ferait basculer la barre sur « Réunion » (Yann, 28 décembre).
              const latest = recent.find(
                (entry) => entry.kind === "group" || entry.conversation.kind === "chat",
              );
              if (latest?.kind === "personal") go(`/chat/${latest.id}`);
              else if (latest?.kind === "group")
                go(`/workspace/${latest.group.workspaceId}/group/${latest.group.id}`);
            }}
          />
          <RailButton
            icon={FolderIcon}
            label="Mes dossiers"
            text="Mes dossiers"
            wide={wide}
            tone={foldersTone}
            active={railExpanded && panel === "folders"}
            onPress={() => {
              setSidebarPanel("folders");
              if (!foldersOpen) toggleFolders();
              onExpand?.();
              // Met en avant le dernier dossier traité (celui de la conversation rangée la plus
              // récente) : il se sélectionne et se déplie dans la barre, sans ouvrir de conversation.
              const filed = all
                .filter(
                  (conversation) =>
                    conversation.kind === "chat" && conversation.folderIds.length > 0,
                )
                .sort(
                  (left, right) =>
                    activityTime(right.lastMessageAt, right.createdAt) -
                    activityTime(left.lastMessageAt, left.createdAt),
                )[0];
              setFocusedFolder(filed?.folderIds[0] ?? null);
            }}
          />
          <RailButton
            label="Espace collaboratif"
            text="Espace collaboratif"
            wide={wide}
            badge={pendingInvitations}
            active={pathname === "/collaboration"}
            onPress={() => {
              setSidebarPanel("collaborations");
              go("/collaboration");
            }}
            symbol={<CollaborationAddIcon size={20} className="text-primary" />}
          />
          <RailButton
            icon={Users}
            label="Mes collaborations"
            text="Mes collaborations"
            wide={wide}
            tone={collaborationsTone}
            active={railExpanded && panel === "collaborations"}
            onPress={() => {
              setSidebarPanel("collaborations");
              onExpand?.();
            }}
          />
          {/* Calendrier arrive sur la Semaine, « Todo » sur la vue Todo du même écran (Yann, 28 décembre). */}
          {RAIL_LINKS.map((link) => {
            const calendarEntry = link.href === "/calendar";
            const active =
              link.key === "calendar-todo"
                ? onCalendarTodo
                : calendarEntry
                  ? pathname === "/calendar" && !onCalendarTodo
                  : pathname === link.href;
            return (
              <RailButton
                key={link.key}
                icon={link.icon}
                label={link.label}
                wide={wide}
                active={active}
                badge={link.href === "/mail" ? mailUnseen : 0}
                onPress={() => {
                  setSidebarPanel(
                    link.href === "/mail" ? "mail" : link.href === "/todo" ? "todo" : "calendar",
                  );
                  go(link.go);
                }}
              />
            );
          })}
          {SECTION_LIST.map((section) => (
            <RailButton
              key={section.kind}
              icon={section.icon}
              label={section.label}
              wide={wide}
              active={pathname === section.href}
              onPress={() => {
                setSidebarPanel(section.kind);
                go(section.href);
              }}
            />
          ))}

          <View className="flex-1" />

          <NotificationBell rail {...(wide ? { label: "Notifications" } : {})} />
          <Button
            variant="ghost"
            size="icon"
            onPress={(event) =>
              setProfileMenu({ x: event.nativeEvent.pageX, y: event.nativeEvent.pageY })
            }
            accessibilityLabel={`Menu du compte de ${displayName}`}
            className={cn(
              selected("", pathname === "/settings"),
              wide ? "mx-2 w-auto justify-start gap-3 px-2" : "",
            )}
          >
            <Avatar alt={`Avatar de ${displayName}`} className="size-7">
              <AvatarFallback className="bg-primary">
                <Text className="text-xs font-semibold text-primary-foreground">{initials}</Text>
              </AvatarFallback>
            </Avatar>
            {wide ? (
              <Text numberOfLines={1} className="flex-1 text-sm">
                {displayName}
              </Text>
            ) : null}
          </Button>
        </View>
      ) : (
        <>
          {besideRail ? (
            <PanelTitle
              title={
                panel === "assistant"
                  ? `${assistantName} - Canal permanent`
                  : ((conversationsView ? PANEL_TITLES.conversations : PANEL_TITLES[panel]) ?? "")
              }
            />
          ) : null}
          {besideRail ? null : (
            <View className="gap-2 p-3">
              {/* Replier et chercher à gauche, courrier à droite. */}
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-1">
                  {onCollapse ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      onPress={onCollapse}
                      accessibilityLabel="Masquer la navigation"
                    >
                      <Icon as={PanelLeft} size={18} className="text-muted-foreground" />
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="icon"
                    onPress={() => openSearch()}
                    accessibilityLabel="Rechercher une conversation"
                  >
                    <Icon as={Search} size={18} className="text-muted-foreground" />
                  </Button>
                </View>
                <View className="relative">
                  <Button
                    variant="ghost"
                    size="icon"
                    onPress={() => setInvitationsOpen(true)}
                    accessibilityLabel={
                      pendingInvitations > 0
                        ? `Invitations, ${pendingInvitations} en attente`
                        : "Invitations"
                    }
                  >
                    <Icon as={Mail} size={18} className="text-muted-foreground" />
                  </Button>
                  {pendingInvitations > 0 ? (
                    <View className="pointer-events-none absolute -right-0.5 -top-0.5">
                      <UnreadBadge count={pendingInvitations} tone="action" />
                    </View>
                  ) : null}
                </View>
              </View>

              {/* Même pas que la bande d'icônes (rangées de 40 pt, 4 pt d'écart, 12 pt en haut) : chaque
                rangée de ce bloc est sur la même ligne que son icône à gauche (Yann, 7 décembre). */}
              <View className="gap-1">
                {/* Ordre voulu par Yann (7 décembre) : canal permanent, nouvelle conversation,
                nouvelle collaboration, puis les raccourcis. La pastille « + » est la même
                taille que les icônes des autres rangées, pour garder les libellés alignés. */}
                <NavRow
                  icon={MessageCircle}
                  label={
                    <>
                      {/* Sélectionnée, la rangée est pleine : le nom y prend le blanc de la rangée, pas
                        le noir du semi-gras (il restait sombre sur le fond de la couleur). */}
                      <Text
                        className={
                          pathname === "/assistant"
                            ? "font-semibold text-primary-foreground"
                            : "font-semibold text-foreground"
                        }
                      >
                        {assistantName}
                      </Text>
                      {" - Canal permanent"}
                    </>
                  }
                  accessibilityLabel={`Ouvrir le fil permanent avec ${assistantName}`}
                  active={pathname === "/assistant"}
                  onPress={() => go("/assistant")}
                  trailing={
                    <UnreadBadge
                      count={pathname === "/assistant" ? 0 : (channel?.unreadCount ?? 0)}
                      pendingQuestion={
                        pathname === "/assistant" ? false : (channel?.hasPendingQuestion ?? false)
                      }
                    />
                  }
                />
                <Button
                  variant="ghost"
                  onPress={() => go("/chat")}
                  accessibilityLabel="Démarrer une nouvelle conversation"
                  // 12 pt comme les autres rangées : leur bouton les prend de lui-même quand
                  // l'icône est son enfant direct, celle-ci est dans une pastille.
                  className="justify-start gap-3 px-3"
                >
                  <View className="size-4 items-center justify-center rounded-full bg-primary">
                    <Icon as={Plus} size={12} className="text-primary-foreground" />
                  </View>
                  <Text className="flex-1 text-sm font-medium text-foreground" numberOfLines={1}>
                    Nouvelle conversation
                  </Text>
                </Button>
                <NavRow
                  leading={<CollaborationAddIcon size={16} className="text-foreground" />}
                  label="Espace collaboratif"
                  active={pathname === "/collaboration"}
                  onPress={() => go("/collaboration")}
                />
                {HEADER_SHORTCUTS.map((link) => (
                  <NavRow
                    key={link.href}
                    icon={link.icon}
                    label={link.label}
                    active={pathname === link.href}
                    onPress={() => go(link.href)}
                    {...(link.href === "/mail"
                      ? {
                          trailing: <UnreadBadge count={mailUnseen} />,
                          accessibilityLabel:
                            mailUnseen > 0 ? `Mails, ${mailUnseen} non lus` : "Mails",
                        }
                      : {})}
                  />
                ))}
                {SECTION_LIST.map((section) => (
                  <NavRow
                    key={section.kind}
                    icon={section.icon}
                    label={section.label}
                    active={pathname === section.href}
                    onPress={() => go(section.href)}
                  />
                ))}
              </View>
            </View>
          )}

          {hostsSlot ? (
            <View className="flex-1">{slot}</View>
          ) : (
            <ScrollView className="flex-1" contentContainerClassName="px-3 pb-4">
              {/* L'en-tête fait office de zone racine : y déposer un dossier le sort
            de son parent. Sans elle, le geste serait à sens unique — on saurait
            ranger un dossier, jamais l'en ressortir. */}
              {/* Canal permanent : la conversation avec l'assistant, rien d'autre. */}
              {besideRail && panel === "assistant" ? (
                <View className="gap-1 pb-2 pt-1">
                  <NavRow
                    icon={MessageCircle}
                    label={assistantName}
                    accessibilityLabel={`Ouvrir le fil permanent avec ${assistantName}`}
                    active={pathname === "/assistant"}
                    onPress={() => go("/assistant")}
                    trailing={
                      <UnreadBadge
                        count={pathname === "/assistant" ? 0 : (channel?.unreadCount ?? 0)}
                        pendingQuestion={
                          pathname === "/assistant" ? false : (channel?.hasPendingQuestion ?? false)
                        }
                      />
                    }
                  />
                </View>
              ) : null}

              {besideRail && conversationsView ? (
                <View className="pb-1 pt-1">
                  <Button
                    variant="ghost"
                    onPress={() => go("/chat")}
                    accessibilityLabel="Démarrer une nouvelle conversation"
                    className="justify-start gap-3 px-3"
                  >
                    <View className="size-4 items-center justify-center rounded-full bg-primary">
                      <Icon as={Plus} size={12} className="text-primary-foreground" />
                    </View>
                    <Text className="flex-1 text-sm font-medium text-foreground" numberOfLines={1}>
                      Nouvelle conversation
                    </Text>
                  </Button>
                </View>
              ) : null}

              {SECTION_LIST.filter((section) => showPanel(section.kind)).map((section) => (
                <SectionConversations
                  key={section.kind}
                  kind={section.kind}
                  pathname={pathname}
                  onOpen={go}
                  onMenu={setConversationMenu}
                />
              ))}

              {showConversationPart() ? (
                <>
                  <View ref={rootDropRef} className={cx("rounded-md", isOverRoot)}>
                    <SectionLabel
                      action={{ label: "Créer un dossier", onPress: createRootFolder }}
                      collapse={{ open: foldersOpen, onToggle: toggleFolders }}
                      unread={0}
                      tone={foldersTone}
                    >
                      Mes dossiers
                    </SectionLabel>
                  </View>

                  {moveError ? (
                    <Text className="text-destructive px-2 py-1 text-xs">{moveError}</Text>
                  ) : null}

                  {extractError ? (
                    <Text className="text-destructive px-2 py-1 text-xs">{extractError}</Text>
                  ) : null}

                  {/* Message fixe, et non `error.message` : une erreur brute de fetch ou
            du serveur peut porter des fragments de requête, donc des données
            de l'utilisateur. */}
                  {error ? (
                    <Text className="px-2 py-1 text-xs text-destructive">
                      Dossiers indisponibles pour le moment.
                    </Text>
                  ) : null}

                  {!error && !isLoading && groups.length === 0 && naming === null ? (
                    <Button
                      variant="ghost"
                      onPress={createRootFolder}
                      className="justify-start gap-2 px-2"
                    >
                      <Icon as={Plus} size={14} className="text-muted-foreground" />
                      <Text className="text-xs font-normal text-muted-foreground">
                        Créer un premier dossier
                      </Text>
                    </Button>
                  ) : null}

                  {foldersOpen
                    ? groups.map((group) => (
                        <FolderGroup
                          key={group.folder.id}
                          group={group}
                          depth={1}
                          pathname={pathname}
                          naming={naming}
                          renamedConversation={renaming}
                          onOpen={go}
                          onMenu={setMenuTarget}
                          onCloseNaming={() => setNaming(null)}
                          onNewConversation={(folderId) => go(`/chat?folderId=${folderId}`)}
                          onConversationMenu={setConversationMenu}
                          onCloseRenaming={() => setRenaming(null)}
                          onDropConversation={dropOnFolder}
                          onDropFolder={moveFolder}
                        />
                      ))
                    : null}

                  {naming?.kind === "create" && naming.parentId === null ? (
                    <FolderNameRow target={naming} onDone={() => setNaming(null)} />
                  ) : null}
                </>
              ) : null}

              {showPanel("collaborations") ? (
                <>
                  {besideRail ? (
                    // Le bandeau bleu dit déjà « Collaborations » : une rangée d'action à la place du titre.
                    <Button
                      variant="ghost"
                      onPress={() => setCreatingWorkspace(true)}
                      accessibilityLabel="Créer un espace collaboratif"
                      className="justify-start gap-3 px-3"
                    >
                      <View className="size-4 items-center justify-center rounded-full bg-primary">
                        <Icon as={Plus} size={12} className="text-primary-foreground" />
                      </View>
                      <Text
                        className="flex-1 text-sm font-medium text-foreground"
                        numberOfLines={1}
                      >
                        Nouvel espace de collaboration
                      </Text>
                    </Button>
                  ) : (
                    <SectionLabel
                      action={{
                        label: "Créer un espace collaboratif",
                        onPress: () => setCreatingWorkspace(true),
                      }}
                      collapse={{ open: collaborationsOpen, onToggle: toggleCollaborations }}
                      unread={0}
                      tone={collaborationsTone}
                    >
                      Mes collaborations
                    </SectionLabel>
                  )}

                  {besideRail || collaborationsOpen ? (
                    <>
                      {workspaces.error ? (
                        <Text className="px-2 py-1 text-xs text-destructive">
                          Espaces indisponibles pour le moment.
                        </Text>
                      ) : null}

                      {workspaceItems.map((workspace) => (
                        <WorkspaceSidebarBody
                          key={workspace.id}
                          workspaceId={workspace.id}
                          workspaceName={workspace.name}
                          pathname={pathname}
                          onNavigate={go}
                        />
                      ))}
                    </>
                  ) : null}
                </>
              ) : null}

              {showConversationPart() ? (
                <>
                  {/* Toutes les conversations, personnelles et de groupe, à plat — y
            compris celles déjà rangées dans un dossier. Ce n'est pas une
            duplication : la même conversation reste visible depuis son dossier
            et depuis cette vue chronologique (§5.2, A.1). */}
                  <SectionLabel
                    collapse={{ open: conversationsOpen, onToggle: toggleConversations }}
                    unread={0}
                    tone={recentTone}
                  >
                    Récents
                  </SectionLabel>

                  {/* Tranche prise dans ce qui est déjà chargé : les dossiers ont besoin
              de toutes les conversations pour se remplir, un chargement paginé
              ne ferait donc qu'un second appel pour les mêmes données. */}
                  {groupsUnavailable ? (
                    <Text className="px-2 py-1 text-xs text-destructive">
                      Conversations de groupe indisponibles pour le moment.
                    </Text>
                  ) : null}

                  {extractGroupList.error ? (
                    <Text className="px-2 py-1 text-xs text-destructive">
                      {extractGroupList.error instanceof ApiError &&
                      extractGroupList.error.status < 500
                        ? extractGroupList.error.message
                        : "La conversion en todoliste a échoué. Réessayez dans un instant."}
                    </Text>
                  ) : null}

                  {conversationsOpen
                    ? recent
                        .slice(0, recentLimit)
                        .map((entry) =>
                          entry.kind === "personal" ? (
                            renaming?.id === entry.conversation.id ? (
                              <ConversationNameRow
                                key={`personal-${entry.id}`}
                                conversation={entry.conversation}
                                onDone={() => setRenaming(null)}
                              />
                            ) : (
                              <ConversationRow
                                key={`personal-${entry.id}`}
                                conversation={entry.conversation}
                                pathname={pathname}
                                onOpen={go}
                                onMenu={setConversationMenu}
                                draggable={false}
                              />
                            )
                          ) : (
                            <RecentGroupRow
                              key={`group-${entry.id}`}
                              group={entry.group}
                              pathname={pathname}
                              onOpen={go}
                              onMenu={setGroupMenu}
                            />
                          ),
                        )
                    : null}

                  {conversationsOpen && recent.length > recentLimit ? (
                    <ShowMoreRow
                      onPress={() => setRecentLimit((limit) => limit + RECENT_PAGE_SIZE)}
                    />
                  ) : null}
                </>
              ) : null}
            </ScrollView>
          )}

          {besideRail ? null : <Separator />}

          {besideRail ? null : (
            <View className="gap-0.5 p-3">
              {/* Le profil en pied de barre ouvre le menu du compte : Claude,
              ChatGPT et Slack le placent tous là (§4.2). Les actions rares —
              signalement, revue des retours — y sont rangées plutôt qu'en
              tête de barre. */}
              <Button
                variant="ghost"
                onPress={(event) =>
                  setProfileMenu({ x: event.nativeEvent.pageX, y: event.nativeEvent.pageY })
                }
                accessibilityLabel={`Menu du compte de ${displayName}`}
                className={selected(
                  "h-auto min-w-0 justify-start gap-3 px-2 py-2",
                  pathname === "/settings",
                )}
              >
                <Avatar alt={`Avatar de ${displayName}`} className="size-8">
                  <AvatarFallback className="bg-primary">
                    <Text className="text-xs font-semibold text-primary-foreground">
                      {initials}
                    </Text>
                  </AvatarFallback>
                </Avatar>
                <Text
                  className={cn(
                    "flex-1 text-sm font-medium",
                    pathname === "/settings" ? "text-primary-foreground" : "text-foreground",
                  )}
                  numberOfLines={1}
                >
                  {displayName}
                </Text>
                <Icon as={ChevronsUpDown} size={14} className={rowIcon(pathname === "/settings")} />
              </Button>
            </View>
          )}
        </>
      )}

      {/* Le menu ne fait que choisir : renommage et suppression passent par la
          fenêtre de dossier, la création par une rangée de saisie. */}
      <FolderContextMenu
        target={menuTarget}
        onClose={() => setMenuTarget(null)}
        onNewConversation={({ folder }) => {
          setMenuTarget(null);
          go(`/chat?folderId=${folder.id}`);
        }}
        onRename={({ folder }) => {
          setMenuTarget(null);
          setNaming({ kind: "rename", folder });
        }}
        onAddChild={({ folder }) => {
          setMenuTarget(null);
          setNaming({ kind: "create", parentId: folder.id });
        }}
        onAddTaskList={({ folder }) => {
          setMenuTarget(null);
          setListTarget({ mode: "create", folderId: folder.id });
        }}
        onDelete={({ folder }) => {
          setMenuTarget(null);
          setDeleting(folder);
        }}
      />

      <FolderDeleteDialog folder={deleting} onClose={() => setDeleting(null)} />

      {/* Clic droit sur une conversation : le renommage se fait en ligne, le
          rangement et la suppression dans leur fenêtre. */}
      <ConversationContextMenu
        target={conversationMenu}
        onClose={() => setConversationMenu(null)}
        onRename={({ conversation }) => {
          setConversationMenu(null);
          setRenaming(conversation);
        }}
        onFile={({ conversation }) => {
          setConversationMenu(null);
          setFiling(conversation);
        }}
        onConvertToTaskList={({ conversation }) => {
          setConversationMenu(null);
          extractTaskList.mutate(conversation.id);
        }}
        onDelete={({ conversation }) => {
          setConversationMenu(null);
          setDeletingConversation(conversation);
        }}
      />

      {/* La fenêtre de la conversation porte déjà l'arborescence cochable :
          une conversation appartient à plusieurs dossiers (§5.2, A.1). */}
      <ConversationDialog
        conversation={filing}
        onClose={() => setFiling(null)}
        onDeleted={() => setFiling(null)}
      />

      <ConversationDeleteDialog
        conversation={deletingConversation}
        onClose={() => setDeletingConversation(null)}
        onDeleted={(conversation) => {
          setDeletingConversation(null);
          // La conversation supprimée ne doit pas rester à l'écran, ni dans
          // l'historique de navigation.
          // Une réunion ou une visio supprimée ramène à sa section, pas à « Conversations » : la barre
          // ne doit pas changer d'onglet (Yann, 29 décembre).
          if (pathname === `/chat/${conversation.id}`) {
            router.replace(
              conversation.kind === "meeting"
                ? "/meeting"
                : conversation.kind === "visio"
                  ? "/visio"
                  : "/chat",
            );
          }
        }}
      />

      <ConversationDropDialog drop={drop} onClose={() => setDrop(null)} />

      {/* Créer depuis un dossier est le seul moment où le rangement précède la
          capture (§13.4.1) : l'utilisateur l'a déjà exprimé en partant de là. */}
      <TaskListDialog target={listTarget} onClose={() => setListTarget(null)} />
      <ConversationContextMenu<Group>
        target={groupMenu}
        onClose={() => setGroupMenu(null)}
        onFile={({ conversation }) => {
          setGroupMenu(null);
          setFilingGroup(conversation);
        }}
        onConvertToTaskList={({ conversation }) => {
          setGroupMenu(null);
          extractGroupList.mutate(conversation.id, {
            onSuccess: () => go(`/workspace/${conversation.workspaceId}/group/${conversation.id}`),
          });
        }}
      />
      <GroupFoldersDialog group={filingGroup} onClose={() => setFilingGroup(null)} />
      <InvitationsDialog open={invitationsOpen} onClose={() => setInvitationsOpen(false)} />
      <WorkspaceNameDialog
        target={creatingWorkspace ? { kind: "create" } : null}
        onClose={() => setCreatingWorkspace(false)}
        onDone={(workspace) => {
          setCreatingWorkspace(false);
          go(`/workspace/${workspace.id}`);
        }}
      />
      <FeedbackDialog open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
      {profileMenu ? (
        <ContextMenu
          x={profileMenu.x}
          y={profileMenu.y}
          onClose={() => setProfileMenu(null)}
          items={[
            { label: "Réglages", icon: Settings, onPress: () => go("/settings") },
            // Signalement direct, distinct des suggestions du modèle (§12.1) :
            // un geste utilisateur, jamais une proposition (A.10).
            {
              label: "Signaler un problème",
              icon: MessageSquareWarning,
              onPress: () => setFeedbackOpen(true),
            },
            // La revue des signalements n'existe que pour l'équipe.
            ...(isAdmin
              ? [
                  { label: "Retours des testeurs", icon: Inbox, onPress: () => go("/feedback") },
                  { label: "Diagnostic de vitesse", icon: Gauge, onPress: () => go("/diagnostic") },
                ]
              : []),
            { label: "Se déconnecter", icon: LogOut, onPress: () => void signOut() },
          ].map((item) => ({
            ...item,
            onPress: () => {
              setProfileMenu(null);
              item.onPress();
            },
          }))}
        />
      ) : null}

      {onResize ? <ResizeHandle width={width} onResize={onResize} /> : null}
      {/* La bande agrandie se tire aussi par sa bordure droite, comme la barre (Yann, 28 décembre). */}
      {wide ? (
        <ResizeHandle
          width={railWidth}
          onResize={setRailWidth}
          min={RAIL_MIN_WIDTH}
          max={RAIL_MAX_WIDTH}
        />
      ) : null}
    </View>
  );
}

/**
 * Poignée de redimensionnement, posée à cheval sur la bordure droite.
 *
 * `PanResponder` plutôt qu'un gestionnaire de souris : le même code sert le web
 * et le tactile, et la barre est destinée à devenir redimensionnable sur
 * tablette. Le geste part de la largeur au moment de la prise, et non de la
 * largeur courante, sinon chaque image de l'animation cumulerait le
 * déplacement déjà appliqué.
 */
function ResizeHandle({
  width,
  onResize,
  min = SIDEBAR_MIN_WIDTH,
  max = SIDEBAR_MAX_WIDTH,
}: {
  width: number;
  onResize: (width: number) => void;
  min?: number;
  max?: number;
}) {
  // Les callbacks du `PanResponder` sont figés à sa création : ces références
  // sont ce qui leur donne accès aux valeurs du rendu courant.
  const latest = useRef({ width, onResize, min, max });
  latest.current = { width, onResize, min, max };
  const startWidth = useRef(width);

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        startWidth.current = latest.current.width;
      },
      onPanResponderMove: (_event, gesture) => {
        const next = Math.min(
          latest.current.max,
          Math.max(latest.current.min, startWidth.current + gesture.dx),
        );
        latest.current.onResize(next);
      },
      // Sans ce refus, un mouvement rapide qui passe par-dessus la liste des
      // conversations ou le contenu du fil peut céder le geste à leur propre
      // responder (défilement, glisser-déposer) : la poignée n'a que 12 pt de
      // large, le curseur en sort facilement pendant un glissement rapide.
      onPanResponderTerminationRequest: () => false,
    }),
  ).current;

  return (
    <View
      {...responder.panHandlers}
      accessibilityRole="adjustable"
      accessibilityLabel="Ajuster la largeur de la navigation"
      // 12 pt de large centrés sur la bordure : assez pour être attrapé à la
      // souris sans viser, trop peu pour manger le contenu de la barre.
      className="absolute inset-y-0 -right-1.5 w-3 web:cursor-col-resize"
    />
  );
}

/**
 * Les deux silhouettes et leur « + » : « Nouvel espace collaboratif », identique dans la bande
 * d'icônes et dans le volet (Yann, 7 décembre : « le même picto, il n'y a pas le + » dans le volet).
 */
function CollaborationAddIcon({ size, className }: { size: number; className: string }) {
  const badge = Math.round(size * 0.7);
  return (
    <View>
      <Icon as={Users} size={size} className={className} />
      <View
        className="absolute -bottom-1 -right-1.5 items-center justify-center rounded-full bg-secondary"
        style={{ width: badge, height: badge }}
      >
        <Icon as={Plus} size={Math.round(badge * 0.78)} className={className} />
      </View>
    </View>
  );
}

/** Une icône de la bande repliée, avec sa pastille de non-lus ; agrandie, son nom la suit. */
function RailButton({
  icon,
  label,
  text,
  wide = false,
  onPress,
  active = false,
  badge = 0,
  tone,
  symbol,
}: {
  icon?: LucideIcon;
  label: string;
  /** Le nom montré quand la bande est agrandie ; à défaut, le libellé d'accessibilité. */
  text?: string;
  wide?: boolean;
  onPress: () => void;
  active?: boolean;
  badge?: number;
  /** Pastille d'état déjà calculée : l'emporte sur `badge`. */
  tone?: StatusTone | null;
  /** Symbole composé (icône + pastille), quand une icône seule ne suffit pas. */
  symbol?: ReactNode;
}) {
  const { palette } = useTheme();
  const glyph =
    symbol ??
    (icon ? (
      // La rangée ouverte n'a plus de carré : son pictogramme se remplit de la couleur du
      // thème (Yann, 8 décembre). Trait de la couleur du thème, aplat de sa teinte claire :
      // un trait de la couleur du fond de la bande faisait disparaître les pictogrammes
      // faits de lignes (liste, calendrier), le trait étant leur seule matière.
      active ? (
        // Aplat translucide : opaque, le fond de l'enveloppe (dessiné après son rabat) recouvrait
        // le rabat, et les pictogrammes de simples traits n'avaient plus rien pour se lire.
        // Aucune classe « size-… » ici : elle se recopie sur chaque trait du pictogramme et en
        // déforme les formes (le rectangle de l'enveloppe). Le bouton impose déjà 16 pt.
        <Icon
          as={icon}
          size={16}
          color={palette.accent}
          fill={palette.accent}
          fillOpacity={0.3}
          strokeWidth={2.4}
        />
      ) : (
        <Icon as={icon} size={20} className="text-primary" />
      )
    ) : null);
  const showsBadge = tone !== undefined ? tone !== null : badge > 0;

  return (
    <View className={wide ? "relative px-2" : "relative"}>
      <Button
        variant="ghost"
        size="icon"
        onPress={onPress}
        accessibilityLabel={label}
        accessibilityState={{ selected: active }}
        className={wide ? "w-full justify-start gap-3 px-2" : undefined}
      >
        {glyph}
        {wide ? (
          <Text numberOfLines={1} className={cn("flex-1 text-sm", active ? "font-semibold" : "")}>
            {text ?? label}
          </Text>
        ) : null}
      </Button>
      {showsBadge ? (
        <View className={`pointer-events-none absolute top-0 ${wide ? "left-7" : "right-0"}`}>
          <UnreadBadge count={badge} {...(tone !== undefined ? { tone } : {})} />
        </View>
      ) : null}
    </View>
  );
}

/** Une destination de la barre hors arborescence : raccourci, lien d'espace, action. */
function NavRow({
  icon,
  leading,
  label,
  accessibilityLabel,
  iconClassName = "text-foreground",
  active,
  onPress,
  trailing,
}: {
  /** Pictogramme de la rangée. */
  icon?: LucideIcon | undefined;
  /** Pictogramme composé (icône + pastille), quand une icône seule ne suffit pas. */
  leading?: ReactNode;
  /** Un libellé composé (partie en gras) doit fournir `accessibilityLabel`. */
  label: ReactNode;
  accessibilityLabel?: string;
  iconClassName?: string;
  active: boolean;
  onPress: () => void;
  trailing?: ReactNode;
}) {
  return (
    <Button
      variant="ghost"
      onPress={onPress}
      accessibilityLabel={accessibilityLabel ?? (typeof label === "string" ? label : undefined)}
      accessibilityState={{ selected: active }}
      // 12 pt pour toutes les rangées : le bouton ne les prend de lui-même que pour une icône nue.
      className={selected("justify-start gap-3 px-3", active)}
    >
      {leading ??
        (icon ? (
          <Icon
            as={icon}
            size={16}
            className={active ? "text-primary-foreground" : iconClassName}
          />
        ) : null)}
      <Text
        className={cn(
          "flex-1 text-sm",
          active ? "font-medium text-primary-foreground" : "font-normal text-foreground",
        )}
        numberOfLines={1}
      >
        {label}
      </Text>
      {trailing}
    </Button>
  );
}

/** Ajoute le fond de survol shadcn quand la rangée est survolée par un glisser. */
function cx(base: string, active: boolean): string {
  return active ? `${base} bg-accent` : base;
}

/**
 * Un dossier, ses sous-dossiers et leurs conversations, repliables d'un geste.
 *
 * Récursif, et repliable à chaque niveau : avec 5 niveaux possibles, un cran
 * de repli réservé à la racine laisserait des branches entières impossibles à
 * escamoter. `depth` (1 pour un dossier racine) sert à savoir si le dossier
 * peut encore accueillir un sous-dossier.
 */
/** La pastille la plus pressante du dossier et de ses sous-dossiers, sans compter deux fois la même conversation. */
function toneInFolder(
  group: SidebarGroup,
  pathname: string,
  lists: readonly TaskListWithTasks[],
): StatusTone | null {
  const seen = new Set<string>();
  const tones: (StatusTone | null)[] = [];

  const walk = (current: SidebarGroup) => {
    for (const conversation of current.conversations) {
      if (seen.has(conversation.id)) continue;
      seen.add(conversation.id);
      if (pathname === `/chat/${conversation.id}`) continue;
      tones.push(conversationTone(conversation, lists));
    }
    for (const child of current.children) walk(child);
  };

  walk(group);
  return strongestTone(tones);
}

function FolderGroup({
  group,
  depth,
  pathname,
  naming,
  renamedConversation,
  onOpen,
  onMenu,
  onCloseNaming,
  onNewConversation,
  onConversationMenu,
  onCloseRenaming,
  onDropConversation,
  onDropFolder,
}: {
  group: SidebarGroup;
  depth: number;
  pathname: string;
  /** Dossier en cours de nommage, où qu'il soit dans l'arborescence. */
  naming: FolderNameTarget | null;
  /** Conversation en cours de renommage, où qu'elle soit rangée. */
  renamedConversation: Conversation | null;
  onOpen: (href: string) => void;
  onMenu: (target: FolderMenuTarget) => void;
  onCloseNaming: () => void;
  onNewConversation: (folderId: string) => void;
  onConversationMenu: (target: ConversationMenuTarget) => void;
  onCloseRenaming: () => void;
  onDropConversation: (folder: FolderTreeNode, conversationId: string) => void;
  /** Dossier lâché sur celui-ci : `(cible, déplacé)`. */
  onDropFolder: (targetId: string, movedId: string) => void;
}) {
  const lists = useTaskLists().data ?? [];
  // Un dossier est « courant » quand la conversation ouverte est chez lui ou
  // chez l'un de ses descendants : c'est la seule sélection qu'un dossier
  // puisse avoir, n'étant pas lui-même une destination.
  const active = containsPath(group, pathname);
  // Replié par défaut : la liste des dossiers se lit d'un coup d'œil et se
  // déplie à la demande, au lieu d'allonger la barre de tout ce qu'ils
  // contiennent.
  const [open, setOpen] = useState(false);
  // « Mes dossiers » met un dossier en avant : sélectionné, et déplié pour montrer ce qu'il contient.
  const focused = useFocusedFolder() === group.folder.id;
  useEffect(() => {
    if (focused) setOpen(true);
  }, [focused]);
  const dragRef = useFolderDragSource(group.folder.id);
  const { ref: dropRef, isOver } = useFolderDropTarget({
    onConversation: (conversationId) => onDropConversation(group.folder, conversationId),
    onFolder: (folderId) => onDropFolder(group.folder.id, folderId),
  });
  // Le dossier se déplie de force le temps de la saisie : le sous-dossier
  // qu'on est en train de nommer doit être visible pendant qu'on le nomme.
  const drafting = naming?.kind === "create" && naming.parentId === group.folder.id;
  const renaming = naming?.kind === "rename" && naming.folder.id === group.folder.id;

  // Le renommage se substitue à la rangée du dossier, il ne s'y ajoute pas :
  // le nom s'édite là où il se lit, comme dans un explorateur de fichiers. Le
  // contenu du dossier, lui, reste affiché en dessous.
  if (renaming && naming) {
    return (
      <Collapsible open={open} onOpenChange={setOpen}>
        <FolderNameRow target={naming} onDone={onCloseNaming} />
        <CollapsibleContent>
          <FolderChildren
            group={group}
            depth={depth}
            pathname={pathname}
            naming={naming}
            renamedConversation={renamedConversation}
            onOpen={onOpen}
            onMenu={onMenu}
            onCloseNaming={onCloseNaming}
            onNewConversation={onNewConversation}
            onConversationMenu={onConversationMenu}
            onCloseRenaming={onCloseRenaming}
            onDropConversation={onDropConversation}
            onDropFolder={onDropFolder}
          />
        </CollapsibleContent>
      </Collapsible>
    );
  }

  return (
    <Collapsible open={open || drafting} onOpenChange={setOpen}>
      {/* Deux vues imbriquées parce qu'une seule ne porte qu'une référence, et
          que la rangée est à la fois ce qu'on saisit et ce sur quoi on lâche.
          C'est la rangée entière et pas seulement son libellé : viser un mot de
          trois lettres à la souris serait intenable. Le contenu du dossier, lui,
          reste hors de la zone — sinon glisser une conversation déplacerait son
          dossier. */}
      <View ref={dragRef}>
        <View
          ref={dropRef}
          className={cx("group flex-row items-center rounded-md", isOver || focused)}
        >
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              // Même hauteur que les conversations (`sm`), pour que les dossiers soient aussi serrés
              // (Yann, 28 décembre).
              size="sm"
              className="flex-1 justify-start gap-2 px-2"
              // L'appui long est l'équivalent tactile du clic droit : sans lui,
              // renommer un dossier serait impossible sur téléphone.
              onLongPress={(event) =>
                onMenu({
                  folder: group.folder,
                  depth,
                  x: event.nativeEvent.pageX,
                  y: event.nativeEvent.pageY,
                })
              }
              {...contextMenuProps((x, y) => onMenu({ folder: group.folder, depth, x, y }))}
            >
              <FolderToggleIcon open={open || drafting} />
              <Text className={rowLabel(active)} numberOfLines={1}>
                {group.folder.name}
              </Text>
            </Button>
          </CollapsibleTrigger>

          {open || drafting ? null : (
            <UnreadBadge count={0} tone={toneInFolder(group, pathname, lists)} />
          )}
          <RowMenuButton
            label={`Actions pour ${group.folder.name}`}
            onOpen={(x, y) => onMenu({ folder: group.folder, depth, x, y })}
          />
        </View>
      </View>

      <CollapsibleContent>
        <FolderChildren
          group={group}
          depth={depth}
          pathname={pathname}
          naming={naming}
          renamedConversation={renamedConversation}
          onOpen={onOpen}
          onMenu={onMenu}
          onCloseNaming={onCloseNaming}
          onNewConversation={onNewConversation}
          onConversationMenu={onConversationMenu}
          onCloseRenaming={onCloseRenaming}
          onDropConversation={onDropConversation}
          onDropFolder={onDropFolder}
        />
      </CollapsibleContent>
    </Collapsible>
  );
}

/**
 * Contenu d'un dossier : ses conversations, ses sous-dossiers, et la rangée de
 * saisie quand un sous-dossier s'y crée.
 *
 * Extrait de `FolderGroup` parce qu'il s'affiche aussi pendant le renommage du
 * dossier, où la rangée d'en-tête est remplacée par un champ de saisie.
 */
function FolderChildren({
  group,
  depth,
  pathname,
  naming,
  renamedConversation,
  onOpen,
  onMenu,
  onCloseNaming,
  onNewConversation,
  onConversationMenu,
  onCloseRenaming,
  onDropConversation,
  onDropFolder,
}: {
  group: SidebarGroup;
  depth: number;
  pathname: string;
  naming: FolderNameTarget | null;
  renamedConversation: Conversation | null;
  onOpen: (href: string) => void;
  onMenu: (target: FolderMenuTarget) => void;
  onCloseNaming: () => void;
  onNewConversation: (folderId: string) => void;
  onConversationMenu: (target: ConversationMenuTarget) => void;
  onCloseRenaming: () => void;
  onDropConversation: (folder: FolderTreeNode, conversationId: string) => void;
  /** Dossier lâché sur celui-ci : `(cible, déplacé)`. */
  onDropFolder: (targetId: string, movedId: string) => void;
}) {
  const isEmpty = isFolderEmpty(group);
  const drafting = naming?.kind === "create" && naming.parentId === group.folder.id;

  return (
    // Le filet vertical est ce qui rattache visuellement les conversations à
    // leur dossier, comme dans le bloc shadcn. Il se répète à chaque niveau :
    // au 5e, la barre est très entamée à gauche et les libellés se tronquent —
    // le retrait reste plus lisible qu'un aplatissement qui perdrait la
    // filiation.
    <View className="ml-4 border-l border-border pl-2">
      {group.conversations.map((conversation) =>
        renamedConversation?.id === conversation.id ? (
          <ConversationNameRow
            key={conversation.id}
            conversation={conversation}
            onDone={onCloseRenaming}
          />
        ) : (
          <ConversationRow
            key={conversation.id}
            conversation={conversation}
            pathname={pathname}
            onOpen={onOpen}
            onMenu={onConversationMenu}
          />
        ),
      )}

      {/* Une todoliste se lit dans son dossier thématique autant que dans
          l'onglet Mes listes : c'est la même liste, vue d'un autre endroit (A.2). */}
      {group.taskLists.map((list) => (
        <TaskListRow key={list.id} list={list} onOpen={onOpen} />
      ))}

      {group.children.map((child) => (
        <FolderGroup
          key={child.folder.id}
          group={child}
          depth={depth + 1}
          pathname={pathname}
          naming={naming}
          renamedConversation={renamedConversation}
          onOpen={onOpen}
          onMenu={onMenu}
          onCloseNaming={onCloseNaming}
          onNewConversation={onNewConversation}
          onConversationMenu={onConversationMenu}
          onCloseRenaming={onCloseRenaming}
          onDropConversation={onDropConversation}
          onDropFolder={onDropFolder}
        />
      ))}

      {drafting && naming ? <FolderNameRow target={naming} onDone={onCloseNaming} /> : null}

      {isEmpty && !drafting ? (
        <NewConversationRow onPress={() => onNewConversation(group.folder.id)} />
      ) : null}
    </View>
  );
}

/** Le sous-arbre du dossier visé, où qu'il se trouve dans l'arborescence. */
function findGroup(groups: SidebarGroup[], id: string): SidebarGroup | null {
  for (const group of groups) {
    if (group.folder.id === id) return group;
    const found = findGroup(group.children, id);
    if (found) return found;
  }
  return null;
}

/**
 * Un 4xx dit pourquoi la conversion en todoliste a été refusée — rien
 * d'exploitable dans le fil, ou capacité désactivée dans les réglages
 * (A.10) : le message du serveur est déjà écrit pour l'utilisateur.
 */
function extractErrorMessage(cause: Error): string {
  if (cause instanceof ApiError && cause.status >= 400 && cause.status < 500) return cause.message;
  return "La conversion en todoliste a échoué. Réessayez dans un instant.";
}

/** Le dossier, ou l'un de ses descendants, porte-t-il la conversation ouverte ? */
function containsPath(group: SidebarGroup, pathname: string): boolean {
  return (
    group.conversations.some((conversation) => pathname === `/chat/${conversation.id}`) ||
    group.children.some((child) => containsPath(child, pathname))
  );
}

/** Vide au sens de la barre : ni conversation, ni todoliste, ni sous-dossier. */
function isFolderEmpty(group: SidebarGroup): boolean {
  return (
    group.conversations.length === 0 && group.taskLists.length === 0 && group.children.length === 0
  );
}

/**
 * Une todoliste rangée dans ce dossier.
 *
 * Elle ouvre l'onglet Mes listes sur la liste visée plutôt qu'un écran à part :
 * la vue centralisée reste le seul endroit où une liste se lit et se coche,
 * quel que soit le chemin par lequel on y arrive.
 */
function TaskListRow({ list, onOpen }: { list: TaskList; onOpen: (href: string) => void }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      onPress={() => onOpen(`/todo?list=${list.id}`)}
      className="w-full justify-start gap-2 px-2"
    >
      <Icon as={ListChecks} size={14} className="text-muted-foreground" />
      <Text className={rowLabel(false)} numberOfLines={1}>
        {list.title}
      </Text>
    </Button>
  );
}

const SECTION_LIST = [SECTIONS.meeting, SECTIONS.visio];

/** Le titre bleu qui ouvre la marge 2, d'après l'icône choisie dans la marge 1 (Yann, 13 décembre). */
const PANEL_TITLES: Partial<Record<SidebarPanel, string>> = {
  conversations: "Conversations",
  folders: "Dossiers",
  recents: "Récents",
  collaborations: "Collaborations",
  meeting: "Réunion",
  visio: "Visio",
  mail: "Mails",
  calendar: "Calendrier",
  todo: "Mes listes",
  settings: "Réglages",
};

function PanelTitle({ title }: { title: string }) {
  const { palette } = useTheme();
  return (
    // Même hauteur et même filet que le bandeau des écrans : les deux se lisent sur une seule ligne.
    <View
      style={{
        height: HEADER_HEIGHT,
        justifyContent: "center",
        paddingHorizontal: 12,
        borderBottomWidth: 1,
        borderBottomColor: palette.border,
      }}
    >
      {/* Bloc plein à coins arrondis, texte blanc, comme un gros bouton qui ne se clique pas (Yann, 14 décembre). */}
      <View className="h-10 justify-center rounded-lg bg-primary px-3">
        <Text
          className="text-[11px] font-semibold uppercase text-primary-foreground"
          accessibilityRole="header"
          numberOfLines={1}
        >
          {title}
        </Text>
      </View>
    </View>
  );
}

/** Pastille aux initiales de l'assistant (« JC ») : le raccourci du canal permanent dans la bande d'icônes. */
function AssistantInitials({ name }: { name: string }) {
  const initials = name
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
  // Le même rond plein que « + », ouvert ou non (Yann, 14 décembre : pas d'anneau autour).
  return (
    <View className="size-6 items-center justify-center rounded-full bg-primary">
      <Text className="text-[10px] font-bold text-primary-foreground">{initials}</Text>
    </View>
  );
}

/** La sous-section d'une section (Réunion, Visio) : ses conversations, rangées sous leur titre. */
function SectionConversations({
  kind,
  pathname,
  onOpen,
  onMenu,
}: {
  kind: SectionKind;
  pathname: string;
  onOpen: (href: string) => void;
  onMenu: (target: ConversationMenuTarget) => void;
}) {
  const section = SECTIONS[kind];
  const [open, toggle] = useSectionOpen(`section-${kind}`);
  const items = useSectionConversations(kind).data?.items ?? [];
  const create = useCreateSectionConversation(kind);
  // Les réunions dont les quatre documents existent se déplient en sous-pages.
  const withDocuments = useMeetingDocumentIds().data ?? new Set<string>();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const toggleDocuments = (id: string) =>
    setExpanded((previous) => {
      const next = new Set(previous);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <View>
      {/* Même format que « Conversations » : « Nouvelle … » en haut, puis « Récents » (Yann, 28 décembre). */}
      <View className="pb-1 pt-1">
        <Button
          variant="ghost"
          onPress={() => create.mutate()}
          disabled={create.isPending}
          accessibilityLabel={section.cta}
          className="justify-start gap-3 px-3"
        >
          <View className="size-4 items-center justify-center rounded-full bg-primary">
            <Icon as={Plus} size={12} className="text-primary-foreground" />
          </View>
          <Text className="flex-1 text-sm font-medium text-foreground" numberOfLines={1}>
            {section.newLabel}
          </Text>
        </Button>
      </View>
      <SectionLabel collapse={{ open, onToggle: toggle }} unread={0}>
        Récents
      </SectionLabel>
      {open
        ? items.map((conversation) => (
            <ConversationRow
              key={conversation.id}
              conversation={conversation}
              pathname={pathname}
              onOpen={onOpen}
              onMenu={onMenu}
              draggable={false}
              documents={
                conversation.kind === "meeting" && withDocuments.has(conversation.id)
                  ? {
                      expanded: expanded.has(conversation.id),
                      onToggle: () => toggleDocuments(conversation.id),
                    }
                  : undefined
              }
            />
          ))
        : null}
    </View>
  );
}

function ConversationRow({
  conversation,
  pathname,
  onOpen,
  onMenu,
  draggable = true,
  documents,
}: {
  conversation: Conversation;
  pathname: string;
  onOpen: (href: string) => void;
  onMenu: (target: ConversationMenuTarget) => void;
  /** Faux dans « Récents » : le glisser-déposer n'y range rien. */
  draggable?: boolean;
  /** Une réunion dont les documents existent : son chevron, et l'état de ses sous-pages. */
  documents?: { expanded: boolean; onToggle: () => void };
}) {
  const active = pathname === `/chat/${conversation.id}`;
  // La conversation ouverte est marquée lue : ni pastille, ni gras, le temps
  // que l'écran s'en charge.
  const unread = active ? 0 : conversation.unreadCount;
  const lists = useTaskLists().data ?? [];
  const tone = active ? null : conversationTone(conversation, lists);
  const dragRef = useConversationDragSource(draggable ? conversation.id : null);

  const row = (
    // La poignée de déplacement est portée par une vue et non par le bouton :
    // c'est elle qui reçoit la référence DOM, et le bouton garde la sienne pour
    // l'appui.
    <View ref={dragRef} className={selected("group flex-row items-center rounded-md", active)}>
      {documents ? (
        <Button
          variant="ghost"
          size="icon"
          onPress={documents.onToggle}
          accessibilityLabel={`${documents.expanded ? "Replier" : "Déplier"} les documents de ${conversation.title}`}
          className="size-7"
        >
          <Icon
            as={documents.expanded ? ChevronDown : ChevronRight}
            size={14}
            className={rowIcon(active)}
          />
        </Button>
      ) : null}
      <Button
        variant="ghost"
        size="sm"
        onPress={() => onOpen(`/chat/${conversation.id}`)}
        // L'appui long est l'équivalent tactile du clic droit : sans lui,
        // renommer une conversation serait impossible sur téléphone — le
        // glisser-déposer, lui, n'y existe pas.
        onLongPress={(event) =>
          onMenu({
            conversation,
            x: event.nativeEvent.pageX,
            y: event.nativeEvent.pageY,
          })
        }
        {...contextMenuProps((x, y) => onMenu({ conversation, x, y }))}
        className="min-w-0 flex-1 justify-start gap-2 px-2"
      >
        {/* Une réunion porte son micro, une visio sa caméra : la même conversation, un autre symbole. */}
        <Icon
          as={
            conversation.kind === "meeting"
              ? Mic
              : conversation.kind === "visio"
                ? Video
                : MessageCircle
          }
          size={14}
          className={rowIcon(active)}
        />
        <Text className={rowLabel(active, unread > 0)} numberOfLines={1}>
          {conversation.title}
        </Text>
      </Button>

      <UnreadBadge count={0} tone={tone} />

      <RowMenuButton
        label={`Actions pour ${conversation.title}`}
        onOpen={(x, y) => onMenu({ conversation, x, y })}
      />
    </View>
  );

  if (!documents?.expanded) return row;
  return (
    <View>
      {row}
      {MEETING_DOCUMENT_KINDS.map((kind) => {
        const href = meetingDocumentHref(conversation.id, kind);
        const open = pathname === href;
        return (
          <View key={kind} className={selected("ml-6 flex-row items-center rounded-md", open)}>
            <Button
              variant="ghost"
              size="sm"
              onPress={() => onOpen(href)}
              accessibilityLabel={`${MEETING_DOCUMENT_TITLES[kind]}, ${conversation.title}`}
              className="min-w-0 flex-1 justify-start gap-2 px-2"
            >
              <Icon as={FileText} size={14} className={rowIcon(open)} />
              <Text className={rowLabel(open)} numberOfLines={1}>
                {MEETING_DOCUMENT_TITLES[kind]}
              </Text>
            </Button>
          </View>
        );
      })}
    </View>
  );
}

/**
 * Conversation de groupe dans « Récents ».
 *
 * Deux bulles, pour la distinguer d'une conversation personnelle. Même menu
 * que dans le dossier de l'espace : ranger, convertir en todoliste.
 */
function RecentGroupRow({
  group,
  pathname,
  onOpen,
  onMenu,
}: {
  group: Group;
  pathname: string;
  onOpen: (href: string) => void;
  onMenu: (target: ConversationMenuTarget<Group>) => void;
}) {
  const href = `/workspace/${group.workspaceId}/group/${group.id}`;
  const active = pathname === href;
  const unread = active ? 0 : group.unreadCount;

  return (
    <View className={selected("group flex-row items-center rounded-md", active)}>
      <Button
        variant="ghost"
        size="sm"
        onPress={() => onOpen(href)}
        onLongPress={(event) =>
          onMenu({ conversation: group, x: event.nativeEvent.pageX, y: event.nativeEvent.pageY })
        }
        {...contextMenuProps((x, y) => onMenu({ conversation: group, x, y }))}
        accessibilityLabel={
          unread > 0
            ? `${group.title}, conversation partagée, ${unread} non lu(s)`
            : `${group.title}, conversation partagée`
        }
        className="min-w-0 flex-1 justify-start gap-2 px-2"
      >
        <Icon as={MessagesSquare} size={14} className={rowIcon(active)} />
        <Text className={rowLabel(active, unread > 0)} numberOfLines={1}>
          {group.title}
        </Text>
      </Button>
      <UnreadBadge count={unread} />
      <RowMenuButton
        label={`Actions pour ${group.title}`}
        onOpen={(x, y) => onMenu({ conversation: group, x, y })}
      />
    </View>
  );
}

/** Date du dernier message, ou de la création s'il n'y en a pas encore. */
function activityTime(lastMessageAt: string | null, createdAt: string): number {
  const parsed = Date.parse(lastMessageAt ?? createdAt);
  return Number.isNaN(parsed) ? 0 : parsed;
}
