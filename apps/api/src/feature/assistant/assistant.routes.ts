import { Hono } from "hono";
import { z } from "zod";
import { resolveSuggestionSchema, uuidSchema } from "@jc/domain";
import { auth, type AuthEnv } from "../../core/auth/auth.middleware.js";
import { validate } from "../../core/http.js";
import { llm } from "../../core/llm/providers/gateway.provider.js";
import { attachmentRepository } from "../../domain/attachment/attachment.repository.js";
import { calendarRepository } from "../../domain/calendar/calendar.repository.js";
import { CalendarService } from "../../domain/calendar/calendar.service.js";
import { agreementBridge } from "../../domain/conversation/agreement-bridge.js";
import { conversationRepository } from "../../domain/conversation/conversation.repository.js";
import { ConversationService } from "../../domain/conversation/conversation.service.js";
import { feedbackRepository } from "../../domain/feedback/feedback.repository.js";
import { FeedbackService } from "../../domain/feedback/feedback.service.js";
import { folderRepository } from "../../domain/folder/folder.repository.js";
import { FolderService } from "../../domain/folder/folder.service.js";
import { suggestionRepository } from "../../domain/suggestion/suggestion.repository.js";
import { SuggestionService } from "../../domain/suggestion/suggestion.service.js";
import { taskRepository } from "../../domain/task/task.repository.js";
import { TaskService } from "../../domain/task/task.service.js";
import { memoryRepository } from "../../domain/memory/memory.repository.js";
import { MemoryService } from "../../domain/memory/memory.service.js";
import { userRepository } from "../../domain/user/user.repository.js";
import { AssistantService } from "./assistant.service.js";
import { workspaceEventRepository } from "../../domain/workspace-event/workspace-event.repository.js";
import { WorkspaceEventService } from "../../domain/workspace-event/workspace-event.service.js";

const suggestions = new SuggestionService(suggestionRepository);
const folders = new FolderService(folderRepository);
const calendar = new CalendarService(
  calendarRepository,
  taskRepository,
  new WorkspaceEventService(workspaceEventRepository),
  userRepository,
);
const tasks = new TaskService(taskRepository, calendarRepository, userRepository);
const feedback = new FeedbackService(feedbackRepository, llm);
const memoryService = new MemoryService(memoryRepository);

const service = new AssistantService(
  suggestions,
  folders,
  new ConversationService(
    conversationRepository,
    llm,
    suggestions,
    folders,
    userRepository,
    calendar,
    tasks,
    attachmentRepository,
    memoryRepository,
  ),
  tasks,
  calendar,
  userRepository,
  feedback,
  memoryService,
);

// Un « ok » tapé dans le fil valide la carte comme le bouton : l'application d'une proposition
// vit ici, le domaine n'en reçoit que ce rappel.
agreementBridge.accept = async (suggestionId, userId, accessToken) => {
  await service.resolve(userId, suggestionId, { action: "accept" }, accessToken);
  return true;
};

export const assistantRoutes = new Hono<AuthEnv>()
  .use(auth)

  /** Propositions de l'assistant sur le fil d'une conversation, tranchées comprises. */
  .get("/suggestions", validate("query", z.object({ conversationId: uuidSchema })), async (c) =>
    c.json(
      await service.listForConversation(
        c.req.valid("query").conversationId,
        c.get("user").accessToken,
      ),
    ),
  )

  .post(
    "/suggestions/:id/resolve",
    validate("param", z.object({ id: uuidSchema })),
    validate("json", resolveSuggestionSchema),
    async (c) => {
      const user = c.get("user");
      return c.json(
        await service.resolve(
          user.id,
          c.req.valid("param").id,
          c.req.valid("json"),
          user.accessToken,
        ),
      );
    },
  );
