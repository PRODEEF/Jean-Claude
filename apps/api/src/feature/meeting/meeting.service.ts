import {
  MEETING_AUDIO_MAX_BYTES,
  MEETING_DOCUMENT_TITLES,
  MEETING_TRANSCRIPT_MAX_CHARS,
} from "@jc/domain";
import type { MeetingDocument, MeetingDocumentKind, Message } from "@jc/domain";
import { httpError } from "../../core/http.js";
import { toHttpException, upstreamStatus } from "../../core/llm/llm-error.js";
import { logger } from "../../core/logger.js";
import type { LlmProvider, LlmToolCall } from "../../core/llm/llm.port.js";
import { SUGGEST_TASK_LIST } from "../../core/llm/llm.tools.js";
import type { IConversationRepository } from "../../domain/conversation/conversation.repository.interface.js";
import type { SuggestionService } from "../../domain/suggestion/suggestion.service.js";
import type { IMeetingDocumentRepository } from "./meeting-document.repository.interface.js";

const SCOPE = "meeting.service";

/** Voxtral (Mistral), hébergé en Europe : le choix de Yann, 29 décembre. */
export const TRANSCRIPTION_MODEL = "mistral/voxtral-mini-transcribe-3.1";

export type Transcriber = (request: {
  model: string;
  audio: Uint8Array;
  mediaType: string;
}) => Promise<string>;

/** Format supposé quand le navigateur n'en déclare aucun : ce que produit MediaRecorder sous Chrome. */
const DEFAULT_AUDIO_TYPE = "audio/webm";

/** Les quatre documents d'une réunion, dans l'ordre où ils s'écrivent dans la conversation. */
export type MeetingDocuments = {
  shortSummary: string;
  detailedSummary: string;
  actions: string;
  /** La proposition de todoliste datée, quand le modèle en a appelé l'outil. */
  todoCall: LlmToolCall | null;
};

/** « audio/webm;codecs=opus » → « audio/webm » : les paramètres de codec ne servent pas au fournisseur. */
function baseMediaType(declared: string | undefined): string {
  const base = declared?.split(";")[0]?.trim();
  return base?.startsWith("audio/") || base === "video/webm" ? base : DEFAULT_AUDIO_TYPE;
}

/** Message et règle d'un refus 403 du Gateway, quand l'erreur (ou sa cause) est un `GatewayForbiddenError`. */
function forbiddenDetails(error: unknown): { message?: string; ruleId?: string } {
  const candidates = [error, error instanceof Error ? error.cause : undefined];
  for (const candidate of candidates) {
    if (candidate instanceof Error && candidate.name === "GatewayForbiddenError") {
      const ruleId = (candidate as { ruleId?: unknown }).ruleId;
      return {
        message: candidate.message.slice(0, 200),
        ...(typeof ruleId === "string" ? { ruleId } : {}),
      };
    }
  }
  return {};
}

const BASE_RULES = [
  "Tu rédiges un document à partir de la transcription d'une réunion, et d'elle seule : n'invente rien",
  "qui n'y figure pas, ne parle ni d'agenda ni de listes de l'utilisateur. Écris en français, sans",
  "emoji ni formule d'introduction, directement le contenu.",
];

function systemFor(kind: "short" | "detailed" | "actions", now: Date, timezone: string): string {
  const today = new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: timezone,
  }).format(now);
  const common = [...BASE_RULES, `Nous sommes le ${today} (fuseau ${timezone}).`];
  if (kind === "short") {
    return [...common, "Fais un résumé très court : trois à cinq lignes au plus."].join("\n");
  }
  if (kind === "detailed") {
    return [
      ...common,
      "Fais un résumé détaillé, organisé par sujets avec un titre court pour chacun, qui garde les",
      "décisions, les chiffres, les noms et les dates dits pendant la réunion.",
    ].join("\n");
  }
  return [
    ...common,
    "Liste les actions à mener décidées ou évoquées : une ligne par action, avec la personne",
    "concernée et l'échéance quand elles sont dites. Si la réunion donne des échéances, appelle",
    "ensuite `suggest_task_list` pour proposer une todoliste de ces actions, chaque liste datée",
    "(`dueAt`) quand une date est dite, avec des phrases courtes. N'écris jamais que la liste est",
    "créée : c'est une proposition que l'utilisateur valide.",
  ].join("\n");
}

/**
 * Ce que Jean-Claude fait d'une réunion enregistrée (Yann, 29 décembre) : l'audio est transcrit,
 * puis quatre documents s'écrivent dans la conversation de la réunion — résumé court, résumé
 * détaillé, actions à mener avec leur todoliste proposée, transcript complet. L'audio n'est jamais
 * gardé sur le serveur.
 */
export class MeetingService {
  constructor(
    private readonly transcriber: Transcriber,
    private readonly llm: LlmProvider,
    private readonly conversations: Pick<IConversationRepository, "findById" | "appendMessage">,
    private readonly suggestions: Pick<SuggestionService, "capture">,
    private readonly documents: IMeetingDocumentRepository,
  ) {}

  /** Les documents d'une réunion ; la RLS ne laisse voir que ceux de l'utilisateur. */
  listDocuments(conversationId: string, accessToken: string): Promise<MeetingDocument[]> {
    return this.documents.findByConversation(conversationId, accessToken);
  }

  /** Les réunions qui ont leurs documents, pour les sous-pages de la barre latérale. */
  documentConversationIds(accessToken: string): Promise<string[]> {
    return this.documents.findConversationIds(accessToken);
  }

  /** Remplace le texte d'un document : l'utilisateur l'a corrigé. */
  async updateDocument(
    conversationId: string,
    kind: MeetingDocumentKind,
    content: string,
    accessToken: string,
  ): Promise<MeetingDocument> {
    const updated = await this.documents.update(conversationId, kind, content, accessToken);
    if (!updated) throw httpError(404, "Document introuvable.");
    return updated;
  }

  /** Une réunion ou une visio de l'utilisateur, sinon 404 : on n'écrit pas dans les autres fils. */
  private async requireMeeting(conversationId: string, accessToken: string): Promise<void> {
    const conversation = await this.conversations.findById(conversationId, accessToken);
    if (!conversation || (conversation.kind !== "meeting" && conversation.kind !== "visio")) {
      throw httpError(404, "Réunion introuvable.");
    }
  }

  /** Le texte d'un morceau d'enregistrement. Rien n'est écrit dans la conversation à ce stade. */
  async transcribeSegment(
    conversationId: string,
    audio: Uint8Array,
    accessToken: string,
    mediaType?: string,
  ): Promise<string> {
    await this.requireMeeting(conversationId, accessToken);
    if (audio.byteLength === 0) throw httpError(400, "Enregistrement vide.");
    if (audio.byteLength > MEETING_AUDIO_MAX_BYTES) {
      throw httpError(413, "Ce morceau d'enregistrement est trop gros.");
    }
    try {
      return (
        await this.transcriber({
          model: TRANSCRIPTION_MODEL,
          audio,
          mediaType: baseMediaType(mediaType),
        })
      ).trim();
    } catch (error) {
      // Le message brut d'un fournisseur peut citer l'audio ou le texte : il ne franchit pas la
      // frontière. Seul son statut est lu, pour dire la cause : crédit épuisé, quota, délai.
      logger.warn(SCOPE, "Transcription en échec", error instanceof Error ? error.message : error);
      // 403 : le Gateway refuse la requête avant de la router. Son message et l'identifiant de la
      // règle sont ceux du Gateway, pas du fournisseur : ils ne citent ni l'audio ni le texte, et ils
      // disent à Yann quelle règle l'arrête (crédit acheté le 29 décembre, le refus a persisté).
      if (upstreamStatus(error) === 403) {
        const { message, ruleId } = forbiddenDetails(error);
        throw httpError(
          502,
          `Le AI Gateway refuse la transcription${ruleId ? ` (règle ${ruleId})` : ""}${message ? ` : ${message}` : ""}.`,
        );
      }
      const cause = toHttpException(error);
      if (cause.status !== 503) throw cause;
      // Le nom de la classe d'erreur et le statut ne citent aucune donnée : ils suffisent à Yann pour
      // distinguer un refus, un modèle inconnu ou une réponse vide, sans ouvrir les journaux.
      const status = upstreamStatus(error);
      const name = error instanceof Error ? error.name : "inconnue";
      throw httpError(
        502,
        `La transcription est indisponible pour le moment (${name}${status ? `, code ${status}` : ""}).`,
      );
    }
  }

  /** Écrit les quatre documents dans la conversation, dans l'ordre. */
  async produceDocuments(
    userId: string,
    conversationId: string,
    transcript: string,
    timezone: string,
    accessToken: string,
    now: Date = new Date(),
  ): Promise<void> {
    await this.requireMeeting(conversationId, accessToken);
    const text = transcript.trim();
    if (text.length === 0) throw httpError(400, "La transcription est vide.");
    if (text.length > MEETING_TRANSCRIPT_MAX_CHARS) {
      throw httpError(413, "Cette transcription est trop longue.");
    }

    const [short, detailed, actions] = await Promise.all([
      this.write("short", text, now, timezone),
      this.write("detailed", text, now, timezone),
      this.write("actions", text, now, timezone),
    ]);

    const documents: { kind: MeetingDocumentKind; body: string }[] = [
      { kind: "short", body: short.text },
      { kind: "detailed", body: detailed.text },
      { kind: "actions", body: actions.text },
      { kind: "transcript", body: text },
    ];

    // Les textes modifiables, sous la réunion. Une panne ne doit pas priver l'utilisateur de la
    // conversation, qui porte les mêmes textes et sert de contexte aux questions sur la réunion.
    try {
      await this.documents.upsertMany(
        userId,
        conversationId,
        documents.map(({ kind, body }) => ({ kind, content: body })),
        accessToken,
      );
    } catch (error) {
      logger.warn(
        SCOPE,
        "Documents de réunion non enregistrés",
        error instanceof Error ? error.message : error,
      );
    }

    for (const document of documents) {
      await this.append(
        userId,
        conversationId,
        `## ${MEETING_DOCUMENT_TITLES[document.kind]}\n\n${document.body}`,
        accessToken,
      );
    }

    // La todoliste des actions arrive comme n'importe quelle proposition : une carte à valider.
    if (actions.toolCall) {
      try {
        await this.suggestions.capture(userId, conversationId, actions.toolCall, accessToken);
      } catch (error) {
        logger.warn(
          SCOPE,
          "Proposition de todoliste de réunion perdue",
          error instanceof Error ? error.message : error,
        );
      }
    }
  }

  private async write(
    kind: "short" | "detailed" | "actions",
    transcript: string,
    now: Date,
    timezone: string,
  ): Promise<{ text: string; toolCall: LlmToolCall | null }> {
    let text = "";
    let toolCall: LlmToolCall | null = null;
    try {
      for await (const chunk of this.llm.stream({
        system: systemFor(kind, now, timezone),
        messages: [{ role: "user", content: transcript }],
        ...(kind === "actions" ? { tools: [SUGGEST_TASK_LIST] } : {}),
      })) {
        if (chunk.type === "text") text += chunk.text;
        else if (chunk.type === "tool_call" && chunk.toolCall.name === SUGGEST_TASK_LIST.name) {
          toolCall = chunk.toolCall;
        }
      }
    } catch (error) {
      logger.warn(
        SCOPE,
        `Rédaction « ${kind} » en échec`,
        error instanceof Error ? error.message : error,
      );
    }
    // Un document qui n'a pas pu s'écrire le dit : mieux qu'une section vide ou absente.
    return {
      text:
        text.trim().length > 0
          ? text.trim()
          : "Ce document n'a pas pu être rédigé. Redemande-le dans la conversation.",
      toolCall,
    };
  }

  private append(
    userId: string,
    conversationId: string,
    content: string,
    accessToken: string,
  ): Promise<Message> {
    return this.conversations.appendMessage(
      conversationId,
      userId,
      {
        content,
        inputMode: "text",
        role: "assistant",
        attachmentIds: [],
        provider: this.llm.name,
        model: this.llm.model,
      },
      accessToken,
    );
  }
}
