import { useQuery } from "@tanstack/react-query";
import { api } from "@/shared/lib/api";

/** Les réunions qui ont leurs documents : la barre latérale n'ouvre un chevron que pour celles-là. */
export function useMeetingDocumentIds() {
  return useQuery({
    queryKey: ["meeting-documents"],
    queryFn: async () => new Set((await api.meetings.documentConversationIds()).conversationIds),
  });
}

/** Les quatre documents d'une réunion. */
export function useMeetingDocuments(conversationId: string) {
  return useQuery({
    queryKey: ["meeting-documents", conversationId],
    queryFn: () => api.meetings.documents(conversationId),
  });
}

/** Adresse de l'écran d'un document. */
export function meetingDocumentHref(conversationId: string, kind: string): string {
  return `/meeting-document/${conversationId}/${kind}`;
}

/** L'identifiant de la réunion dont un document est ouvert, `null` ailleurs. */
export function meetingIdOfDocumentPath(pathname: string): string | null {
  const match = /^\/meeting-document\/([^/]+)\//.exec(pathname);
  return match?.[1] ?? null;
}
