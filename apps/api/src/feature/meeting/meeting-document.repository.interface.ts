import type { MeetingDocument, MeetingDocumentKind } from "@jc/domain";

export interface IMeetingDocumentRepository {
  /** Les documents d'une réunion, dans l'ordre d'affichage. */
  findByConversation(conversationId: string, accessToken: string): Promise<MeetingDocument[]>;
  /** Les réunions qui ont des documents : la barre latérale n'ouvre un chevron que pour celles-là. */
  findConversationIds(accessToken: string): Promise<string[]>;
  /** Crée ou remplace les textes d'une réunion, par type. */
  upsertMany(
    userId: string,
    conversationId: string,
    documents: { kind: MeetingDocumentKind; content: string }[],
    accessToken: string,
  ): Promise<void>;
  /** `null` si le document n'existe pas, ou n'est pas à l'utilisateur (RLS). */
  update(
    conversationId: string,
    kind: MeetingDocumentKind,
    content: string,
    accessToken: string,
  ): Promise<MeetingDocument | null>;
}
