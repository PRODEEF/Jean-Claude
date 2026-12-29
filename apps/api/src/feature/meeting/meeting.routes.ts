import { Hono } from "hono";
import { z } from "zod";
import {
  meetingDocumentKindSchema,
  meetingDocumentUpdateSchema,
  meetingDocumentsRequestSchema,
  userPreferencesSchema,
  uuidSchema,
} from "@jc/domain";
import { auth, type AuthEnv } from "../../core/auth/auth.middleware.js";
import { httpError, validate } from "../../core/http.js";
import { llm } from "../../core/llm/providers/gateway.provider.js";
import { transcribeAudio } from "../../core/llm/providers/gateway-transcription.js";
import { conversationRepository } from "../../domain/conversation/conversation.repository.js";
import { suggestionRepository } from "../../domain/suggestion/suggestion.repository.js";
import { SuggestionService } from "../../domain/suggestion/suggestion.service.js";
import { userRepository } from "../../domain/user/user.repository.js";
import { meetingDocumentRepository } from "./meeting-document.repository.js";
import { MeetingService } from "./meeting.service.js";

const service = new MeetingService(
  (request) => transcribeAudio(request),
  llm,
  conversationRepository,
  new SuggestionService(suggestionRepository),
  meetingDocumentRepository,
);

const DEFAULT_TIMEZONE = userPreferencesSchema.shape.timezone.parse(undefined);

const idParam = validate("param", z.object({ id: uuidSchema }));

const documentParams = validate(
  "param",
  z.object({ id: uuidSchema, kind: meetingDocumentKindSchema }),
);

export const meetingRoutes = new Hono<AuthEnv>()
  .use(auth)

  /** Les réunions qui ont leurs documents (avant les routes à `:id`). */
  .get("/documents", async (c) => {
    return c.json({
      conversationIds: await service.documentConversationIds(c.get("user").accessToken),
    });
  })

  /** Les documents d'une réunion. */
  .get("/:id/documents", idParam, async (c) => {
    return c.json(await service.listDocuments(c.req.valid("param").id, c.get("user").accessToken));
  })

  /** L'utilisateur a corrigé un document. */
  .put(
    "/:id/documents/:kind",
    documentParams,
    validate("json", meetingDocumentUpdateSchema),
    async (c) => {
      const { id, kind } = c.req.valid("param");
      return c.json(
        await service.updateDocument(
          id,
          kind,
          c.req.valid("json").content,
          c.get("user").accessToken,
        ),
      );
    },
  )

  /** Le texte d'un morceau d'enregistrement (fichier audio dans le champ `audio`). */
  .post("/:id/transcribe", idParam, async (c) => {
    const body = await c.req.parseBody();
    const file = body["audio"];
    if (!(file instanceof File)) throw httpError(400, "Enregistrement manquant.");
    const text = await service.transcribeSegment(
      c.req.valid("param").id,
      new Uint8Array(await file.arrayBuffer()),
      c.get("user").accessToken,
      file.type,
    );
    return c.json({ text });
  })

  /** Écrit les quatre documents de la réunion (résumés, actions, transcript) dans sa conversation. */
  .post("/:id/documents", idParam, validate("json", meetingDocumentsRequestSchema), async (c) => {
    const user = c.get("user");
    const accessToken = user.accessToken;
    const profile = await userRepository.findById(user.id, accessToken);
    await service.produceDocuments(
      user.id,
      c.req.valid("param").id,
      c.req.valid("json").transcript,
      profile?.preferences.timezone ?? DEFAULT_TIMEZONE,
      accessToken,
    );
    return c.body(null, 204);
  });
