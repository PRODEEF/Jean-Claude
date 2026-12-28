import { Hono, type Context } from "hono";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import {
  assignFoldersSchema,
  createConversationSchema,
  cursorPaginationSchema,
  editMessageSchema,
  listConversationsQuerySchema,
  sendMessageSchema,
  updateConversationSchema,
  uuidSchema,
  type MessageStreamEvent,
} from "@jc/domain";
import { auth, type AuthEnv } from "../../core/auth/auth.middleware.js";
import { validate } from "../../core/http.js";
import { llm } from "../../core/llm/providers/gateway.provider.js";
import { rateLimit } from "../../core/rate-limit/rate-limit.middleware.js";
import { attachmentRepository } from "../attachment/attachment.repository.js";
import { calendarRepository } from "../calendar/calendar.repository.js";
import { CalendarService } from "../calendar/calendar.service.js";
import { folderRepository } from "../folder/folder.repository.js";
import { FolderService } from "../folder/folder.service.js";
import { suggestionRepository } from "../suggestion/suggestion.repository.js";
import { SuggestionService } from "../suggestion/suggestion.service.js";
import { taskRepository } from "../task/task.repository.js";
import { TaskService } from "../task/task.service.js";
import { memoryRepository } from "../memory/memory.repository.js";
import { userRepository } from "../user/user.repository.js";
import { conversationRepository } from "./conversation.repository.js";
import { agreementBridge } from "./agreement-bridge.js";
import { ConversationService } from "./conversation.service.js";
import { combineAnnouncers, InvitationAnnouncer } from "./invitation-announcement.js";
import { RemovalAnnouncer } from "./removal-announcement.js";
import { removalAnnouncementRepository } from "./removal-announcement.repository.js";
import { invitationAnnouncementRepository } from "./invitation-announcement.repository.js";
import { mailRepository } from "../mail/mail.repository.js";
import { workspaceRepository } from "../workspace/workspace.repository.js";
import { workspaceEventRepository } from "../workspace-event/workspace-event.repository.js";
import { WorkspaceEventService } from "../workspace-event/workspace-event.service.js";

const service = new ConversationService(
  conversationRepository,
  llm,
  new SuggestionService(suggestionRepository),
  new FolderService(folderRepository),
  userRepository,
  new CalendarService(
    calendarRepository,
    taskRepository,
    new WorkspaceEventService(workspaceEventRepository),
    userRepository,
  ),
  new TaskService(taskRepository, calendarRepository, userRepository),
  attachmentRepository,
  memoryRepository,
  undefined,
  combineAnnouncers(
    new InvitationAnnouncer(
      workspaceRepository,
      invitationAnnouncementRepository,
      conversationRepository,
    ),
    new RemovalAnnouncer(removalAnnouncementRepository, conversationRepository),
  ),
  (suggestionId, userId, accessToken) =>
    agreementBridge.accept?.(suggestionId, userId, accessToken) ?? Promise.resolve(false),
  async (userId, accessToken) =>
    (await mailRepository.list(userId, accessToken)).map(({ id, address, host }) => ({
      id,
      address,
      host,
    })),
);

const idParam = validate("param", z.object({ id: uuidSchema }));
const messageParam = validate("param", z.object({ id: uuidSchema, messageId: uuidSchema }));
const pagination = validate("query", cursorPaginationSchema);
const listQuery = validate("query", listConversationsQuerySchema);

/**
 * Écarte les discussions de groupe de toutes les routes `/:id`.
 *
 * Un membre lit un groupe par la RLS, et certaines routes agissent par
 * identifiant sans relire la conversation. Sans ce filtre, un membre pourrait
 * écrire dans un groupe par le tour personnel, qui remet au modèle son
 * contexte privé (docs/COLLABORATION.md). `getById` rend un 404 pour un
 * groupe ; un identifiant malformé est laissé à la validation de la route.
 */
const personalOnly = createMiddleware<AuthEnv>(async (c, next) => {
  const id = c.req.param("id");
  if (id && uuidSchema.safeParse(id).success) {
    await service.getById(id, c.get("user").accessToken);
  }
  await next();
});

export const conversationRoutes = new Hono<AuthEnv>()
  .use(auth)
  // `/:id/*` couvre aussi `/:id` : un second montage ferait deux lectures.
  .use("/:id/*", personalOnly)

  .get("/", listQuery, async (c) => {
    const query = c.req.valid("query");
    return c.json(
      await service.list(c.get("user").accessToken, query, query.includeArchived, query.kind),
    );
  })

  /** Déclaré avant `/:id`, qui capterait sinon `assistant` comme identifiant. */
  .get("/assistant", async (c) => {
    const user = c.get("user");
    return c.json(await service.getOrCreateAssistantChannel(user.id, user.accessToken, user.email));
  })

  .get("/:id", idParam, async (c) =>
    c.json(await service.getById(c.req.valid("param").id, c.get("user").accessToken)),
  )

  .post("/", validate("json", createConversationSchema), async (c) => {
    const user = c.get("user");
    return c.json(await service.create(user.id, c.req.valid("json"), user.accessToken), 201);
  })

  .patch("/:id", idParam, validate("json", updateConversationSchema), async (c) =>
    c.json(
      await service.update(c.req.valid("param").id, c.req.valid("json"), c.get("user").accessToken),
    ),
  )

  .delete("/:id", idParam, async (c) => {
    await service.delete(c.req.valid("param").id, c.get("user").accessToken);
    return c.body(null, 204);
  })

  /** Marque la conversation comme lue, à l'ouverture du fil (pastille de la barre latérale). */
  .post("/:id/read", idParam, async (c) =>
    c.json(await service.markRead(c.req.valid("param").id, c.get("user").accessToken)),
  )

  /**
   * Remplace l'ensemble des rattachements. Une conversation peut appartenir à
   * plusieurs dossiers simultanément sans être dupliquée (§5.2, A.1).
   */
  .put("/:id/folders", idParam, validate("json", assignFoldersSchema), async (c) =>
    c.json(
      await service.assignFolders(
        c.req.valid("param").id,
        c.req.valid("json"),
        c.get("user").accessToken,
      ),
    ),
  )

  .get("/:id/messages", idParam, pagination, async (c) =>
    c.json(
      await service.listMessages(
        c.req.valid("param").id,
        c.get("user").accessToken,
        c.req.valid("query"),
      ),
    ),
  )

  .post("/:id/messages", idParam, validate("json", sendMessageSchema), rateLimit, (c) => {
    const user = c.get("user");
    return streamTurn(
      c,
      service.streamMessage(
        c.req.valid("param").id,
        user.id,
        c.req.valid("json"),
        user.accessToken,
      ),
    );
  })

  /**
   * Corrige un message envoyé, et rejoue le tour à partir de là.
   *
   * `PUT` et non `PATCH` : le texte est remplacé en entier, et la suite du fil
   * — qui répondait à l'ancien — disparaît avec lui.
   */
  .put(
    "/:id/messages/:messageId",
    messageParam,
    validate("json", editMessageSchema),
    rateLimit,
    (c) => {
      const user = c.get("user");
      const { id, messageId } = c.req.valid("param");
      return streamTurn(
        c,
        service.editMessage(id, user.id, messageId, c.req.valid("json"), user.accessToken),
      );
    },
  )

  /** Redemande une réponse au modèle sur ce point du fil. */
  .post("/:id/messages/:messageId/retry", messageParam, rateLimit, (c) => {
    const user = c.get("user");
    const { id, messageId } = c.req.valid("param");
    return streamTurn(c, service.retryMessage(id, user.id, messageId, user.accessToken));
  })

  /**
   * Convertit la conversation en todoliste à la demande de l'utilisateur,
   * plutôt que d'attendre une suggestion spontanée (A.2, #17).
   *
   * `201` comme toute création : le résultat est une suggestion en attente,
   * jamais les todolistes elles-mêmes — l'assistant propose, il n'exécute
   * pas (§12.1).
   */
  .post("/:id/extract-task-list", idParam, rateLimit, async (c) => {
    const user = c.get("user");
    return c.json(
      await service.extractTaskList(c.req.valid("param").id, user.id, user.accessToken),
      201,
    );
  })

  /**
   * Ouvre la conversation dédiée que le canal permanent a proposée (A.10).
   *
   * `201` : la validation de l'utilisateur crée bien une conversation, et c'est
   * elle que le client ouvre ensuite avec la question restée sans réponse.
   */
  .post("/:id/messages/:messageId/switch", messageParam, async (c) => {
    const user = c.get("user");
    const { id, messageId } = c.req.valid("param");
    return c.json(
      await service.switchToDedicatedConversation(id, user.id, messageId, user.accessToken),
      201,
    );
  });

/**
 * Rend un tour de dialogue en Server-Sent Events.
 *
 * Partagé par l'envoi, la correction et la reprise : les trois produisent la
 * même suite d'événements, seule diffère la façon dont le fil y arrive.
 */
async function streamTurn(
  c: Context<AuthEnv>,
  events: AsyncGenerator<MessageStreamEvent>,
): Promise<Response> {
  // Le premier événement est tiré avant d'ouvrir le flux : tant que rien n'a
  // été écrit, un échec reste une erreur HTTP classique, traitée comme les
  // autres. Une fois les en-têtes partis, il est trop tard pour un statut.
  const first = await events.next();
  if (first.done) return c.body(null, 204);

  // Empêche un proxy de tamponner le flux, ce qui annulerait tout son
  // intérêt : le texte arriverait d'un bloc à la fin.
  c.header("X-Accel-Buffering", "no");

  return streamSSE(
    c,
    async (sse) => {
      await sse.writeSSE({ data: JSON.stringify(first.value) });
      for await (const event of events) {
        await sse.writeSSE({ data: JSON.stringify(event) });
      }
    },
    async (error, sse) => {
      const event: MessageStreamEvent = {
        type: "error",
        message:
          error instanceof HTTPException
            ? error.message
            : "La génération de la réponse a été interrompue.",
      };
      await sse.writeSSE({ data: JSON.stringify(event) });
    },
  );
}
