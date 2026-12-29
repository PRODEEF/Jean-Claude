import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import type { Conversation, Paginated } from "@jc/domain";
import { api } from "@/shared/lib/api";
import { attachMeetingRecording, startMeetingRecording } from "./meeting-recorder";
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
    mutationFn: () => {
      // Une réunion s'enregistre tout de suite, depuis le geste de l'utilisateur : le navigateur
      // n'accorde le micro qu'à un appui, et attendre la création ferait perdre les premiers mots.
      if (kind === "meeting") {
        void startMeetingRecording({
          // Les documents arrivent dans la conversation, où que l'utilisateur soit alors.
          onDocumentsReady: () => {
            void queryClient.invalidateQueries({ queryKey: ["conversation"] });
            void queryClient.invalidateQueries({ queryKey: ["conversations"] });
            // Le chevron de la réunion apparaît avec ses quatre sous-pages.
            void queryClient.invalidateQueries({ queryKey: ["meeting-documents"] });
          },
        });
      }
      return api.conversations.create({ kind, folderIds: [] });
    },
    onSuccess: (conversation) => {
      if (kind === "meeting") attachMeetingRecording(conversation.id);
      // La conversation est ajoutée à la liste avant l'ouverture : la marge la reconnaît tout de
      // suite comme une réunion (ou une visio) et ne repasse pas un instant sur « Conversations ».
      queryClient.setQueryData<Paginated<Conversation>>(
        ["conversations", "section", kind],
        (previous) =>
          previous ? { ...previous, items: [conversation, ...previous.items] } : previous,
      );
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      router.push({ pathname: "/chat/[id]", params: { id: conversation.id } });
    },
  });
}
