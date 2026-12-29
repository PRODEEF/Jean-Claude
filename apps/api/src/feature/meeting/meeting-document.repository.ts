import {
  MEETING_DOCUMENT_KINDS,
  meetingDocumentKindSchema,
  type MeetingDocument,
} from "@jc/domain";
import { forUser } from "../../core/supabase/supabase.js";
import type { IMeetingDocumentRepository } from "./meeting-document.repository.interface.js";

/** Ligne Postgres — snake_case, telle que renvoyée par Supabase. */
type MeetingDocumentRow = {
  conversation_id: string;
  kind: string;
  content: string;
  updated_at: string;
};

const COLUMNS = "conversation_id, kind, content, updated_at";

function toEntity(row: MeetingDocumentRow): MeetingDocument | null {
  const kind = meetingDocumentKindSchema.safeParse(row.kind);
  if (!kind.success) return null;
  return {
    conversationId: row.conversation_id,
    kind: kind.data,
    content: row.content,
    updatedAt: row.updated_at,
  };
}

export const meetingDocumentRepository: IMeetingDocumentRepository = {
  async findByConversation(conversationId, accessToken) {
    const { data, error } = await forUser(accessToken)
      .from("meeting_documents")
      .select(COLUMNS)
      .eq("conversation_id", conversationId);

    if (error) throw new Error(error.message);
    const documents = (data as unknown as MeetingDocumentRow[])
      .map(toEntity)
      .filter((document): document is MeetingDocument => document !== null);
    return documents.sort(
      (a, b) => MEETING_DOCUMENT_KINDS.indexOf(a.kind) - MEETING_DOCUMENT_KINDS.indexOf(b.kind),
    );
  },

  async findConversationIds(accessToken) {
    const { data, error } = await forUser(accessToken)
      .from("meeting_documents")
      .select("conversation_id");

    if (error) throw new Error(error.message);
    const rows = data as unknown as { conversation_id: string }[];
    return [...new Set(rows.map((row) => row.conversation_id))];
  },

  async upsertMany(userId, conversationId, documents, accessToken) {
    const now = new Date().toISOString();
    const { error } = await forUser(accessToken)
      .from("meeting_documents")
      .upsert(
        documents.map((document) => ({
          conversation_id: conversationId,
          kind: document.kind,
          user_id: userId,
          content: document.content,
          updated_at: now,
        })),
        { onConflict: "conversation_id,kind" },
      );

    if (error) throw new Error(error.message);
  },

  async update(conversationId, kind, content, accessToken) {
    const { data, error } = await forUser(accessToken)
      .from("meeting_documents")
      .update({ content, updated_at: new Date().toISOString() })
      .eq("conversation_id", conversationId)
      .eq("kind", kind)
      .select(COLUMNS)
      .maybeSingle();

    if (error) throw new Error(error.message);
    return data ? toEntity(data as unknown as MeetingDocumentRow) : null;
  },
};
