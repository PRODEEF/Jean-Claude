import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Conversation, FolderTreeNode, TaskList } from "@jc/domain";
import { useTaskLists } from "@/shared/hooks/use-task-lists";
import { api } from "@/shared/lib/api";
import { useSectionConversations } from "@/features/meeting/use-section-conversations";

/**
 * Canal permanent Jean-Claude (A.10).
 *
 * Une seule clé, partagée par la barre, l'écran `/assistant` et le préchargement
 * au boot : deux clés distinctes laissaient la pastille de non-lu d'un côté
 * alors que l'autre venait de créer le canal (ou de le marquer lu).
 *
 * Préfixe `conversations` : `invalidateQueries(["conversations"])` — déjà
 * appelé par `markRead` — rafraîchit aussi ce cache.
 */
export const ASSISTANT_CHANNEL_KEY = ["conversations", "assistant"] as const;

/** Crée le canal à la volée s'il n'existe pas, et en porte le non-lu. */
export function useAssistantChannel() {
  return useQuery({
    queryKey: ASSISTANT_CHANNEL_KEY,
    queryFn: () => api.conversations.assistantChannel(),
  });
}

export type SidebarGroup = {
  folder: FolderTreeNode;
  /** Rattachées à ce dossier précisément, pas à l'un de ses descendants. */
  conversations: Conversation[];
  /** Todolistes rangées dans ce dossier — la liste y reste visible (A.2). */
  taskLists: TaskList[];
  children: SidebarGroup[];
};

export type SidebarData = {
  groups: SidebarGroup[];
  /**
   * Toutes les conversations de la barre, à plat.
   *
   * Un dépôt ne transporte qu'un identifiant : c'est ici qu'on retrouve la
   * conversation, et notamment les dossiers où elle est déjà rangée.
   */
  all: Conversation[];
  /** Canal permanent Jean-Claude (A.10) — pour sa pastille de non-lu. */
  channel: Conversation | null;
  isLoading: boolean;
  error: Error | null;
};

/**
 * Arborescence affichée par la barre latérale.
 *
 * Le regroupement est fait ici et non côté serveur parce qu'il ne porte
 * aucune règle : une conversation appartenant à plusieurs dossiers (§5.2, A.1)
 * apparaît simplement sous chacun d'eux. Ce n'est pas une duplication, c'est
 * la même donnée vue depuis deux endroits.
 *
 * La descente est récursive et suit celle du serveur, bornée par
 * `MAX_FOLDER_DEPTH`.
 */
export function useSidebarData(): SidebarData {
  const folders = useQuery({
    queryKey: ["folders"],
    queryFn: () => api.folders.tree(),
  });

  const conversations = useQuery({
    queryKey: ["conversations"],
    queryFn: () => api.conversations.list({ limit: 100 }),
  });

  // Une réunion ou une visio est une conversation (Yann, 15 décembre) : elle se range dans ses
  // dossiers et figure dans « Récents » comme les autres. Leurs listes sont déjà lues par la marge
  // des sections, sous les mêmes clés.
  const meetings = useSectionConversations("meeting");
  const visios = useSectionConversations("visio");

  const taskLists = useTaskLists();

  // Sa pastille de non-lu se lit comme celle de n'importe quelle conversation
  // (A.10) : un rappel proactif du canal mérite le même signal que les autres.
  // Hors de `isLoading`/`error` du reste de la barre, comme les todolistes —
  // une panne ici ne doit pas effacer l'arborescence des dossiers.
  const channel = useAssistantChannel();

  return useMemo(() => {
    // Le canal permanent a son entrée dédiée en haut de la barre (A.10) : le
    // laisser aussi dans la liste le ferait apparaître deux fois.
    const known = new Set((conversations.data?.items ?? []).map((item) => item.id));
    const items = [
      ...(conversations.data?.items ?? []),
      ...(meetings.data?.items ?? []).filter((item) => !known.has(item.id)),
      ...(visios.data?.items ?? []).filter((item) => !known.has(item.id)),
    ].filter((item) => item.kind !== "assistant");

    // Les todolistes ne pèsent ni sur `isLoading` ni sur `error` : une panne
    // de leur côté ne doit pas effacer l'arborescence des conversations, qui
    // est la raison d'être de la barre.
    const lists = taskLists.data ?? [];

    const build = (node: FolderTreeNode): SidebarGroup => ({
      folder: node,
      conversations: items.filter((item) => item.folderIds.includes(node.id)),
      taskLists: lists.filter((list) => list.folderId === node.id),
      children: node.children.map(build),
    });

    return {
      groups: (folders.data ?? []).filter((node) => node.parentId === null).map(build),
      all: items,
      channel: channel.data ?? null,
      isLoading: folders.isLoading || conversations.isLoading,
      error: (folders.error ?? conversations.error) as Error | null,
    };
  }, [
    folders.data,
    folders.isLoading,
    folders.error,
    conversations.data,
    conversations.isLoading,
    conversations.error,
    meetings.data,
    visios.data,
    taskLists.data,
    channel.data,
  ]);
}
