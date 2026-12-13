import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { api } from "@/shared/lib/api";
import type { SectionKind } from "./sections";

/**
 * Les conversations d'une section (réunions ou visios). La clé commence par `["conversations"]` :
 * toute invalidation de la barre latérale les relit aussi.
 */
export function useSectionConversations(kind: SectionKind) {
  return useQuery({
    queryKey: ["conversations", "section", kind],
    queryFn: () => api.conversations.list({ kind, limit: 100 }),
  });
}

/** Crée une conversation de la section, vide, et l'ouvre : rien à nommer ni à ranger d'abord (§13.4.1). */
export function useCreateSectionConversation(kind: SectionKind) {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: () => api.conversations.create({ kind, folderIds: [] }),
    onSuccess: (conversation) => {
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      router.push({ pathname: "/chat/[id]", params: { id: conversation.id } });
    },
  });
}
