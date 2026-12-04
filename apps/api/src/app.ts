import { Hono } from "hono";
import { cors } from "hono/cors";
import { isAllowedOrigin } from "./core/allowed-origin.js";
import { config } from "./core/config.js";
import { onError } from "./core/http.js";
import { serverTiming } from "./core/server-timing.js";
import { attachmentRoutes } from "./domain/attachment/attachment.routes.js";
import { calendarRoutes } from "./domain/calendar/calendar.routes.js";
import { conversationRoutes } from "./domain/conversation/conversation.routes.js";
import { feedbackRoutes } from "./domain/feedback/feedback.routes.js";
import { folderRoutes } from "./domain/folder/folder.routes.js";
import { groupRoutes } from "./domain/group/group.routes.js";
import { memoryRoutes } from "./domain/memory/memory.routes.js";
import { mailRoutes } from "./domain/mail/mail.routes.js";
import { taskRoutes } from "./domain/task/task.routes.js";
import { workspaceRoutes } from "./domain/workspace/workspace.routes.js";
import { workspaceEventRoutes } from "./domain/workspace-event/workspace-event.routes.js";
import { workspaceListRoutes } from "./domain/workspace-list/workspace-list.routes.js";
import { assistantRoutes } from "./feature/assistant/assistant.routes.js";
import { userRoutes } from "./domain/user/user.routes.js";
import { healthRoutes } from "./feature/health/health.routes.js";
import { reminderRoutes } from "./feature/reminders/reminder.routes.js";
import { searchRoutes } from "./feature/search/search.routes.js";

const allowedOrigins = config.corsOrigin.split(",");

/**
 * Application HTTP.
 *
 * Le préfixe `/api` est posé ici une fois pour toutes — `@jc/api-client`
 * construit ses URL avec. Aucun état de démarrage : l'objet exporté est
 * directement servable par Node comme par un runtime serverless.
 */
export const app = new Hono()
  .use(
    "*",
    cors({
      // On renvoie l'origine appelante plutôt que `*`, sans quoi le navigateur
      // refuse les requêtes authentifiées.
      origin: (origin) =>
        config.corsOrigin === "*" || isAllowedOrigin(origin, allowedOrigins) ? origin : null,
      credentials: true,
      // Sans cela le navigateur cache ces deux en-têtes à l'app : la page « Diagnostic de
      // vitesse » ne verrait ni les durées du serveur ni la région de la fonction.
      exposeHeaders: ["Server-Timing", "X-Vercel-Id"],
    }),
  )
  .use("*", serverTiming)
  .route("/api/attachments", attachmentRoutes)
  .route("/api/folders", folderRoutes)
  .route("/api/conversations", conversationRoutes)
  .route("/api/calendar", calendarRoutes)
  .route("/api/tasks", taskRoutes)
  .route("/api/assistant", assistantRoutes)
  .route("/api/feedback", feedbackRoutes)
  .route("/api/mail", mailRoutes)
  .route("/api/memories", memoryRoutes)
  .route("/api/workspaces", workspaceRoutes)
  .route("/api/groups", groupRoutes)
  .route("/api/workspace-lists", workspaceListRoutes)
  .route("/api/workspace-events", workspaceEventRoutes)
  .route("/api/me", userRoutes)
  .route("/api/search", searchRoutes)
  .route("/api/cron/reminders", reminderRoutes)
  .route("/api/health", healthRoutes)
  .onError(onError);
