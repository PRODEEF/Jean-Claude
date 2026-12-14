/**
 * @jc/domain — contrat métier partagé.
 *
 * Ce package est le seul endroit où sont définis les types et les règles de
 * validation du produit. Il est importé tel quel par l'API et par
 * l'application Expo (web / iOS / Android / desktop), ce qui garantit qu'un
 * changement de contrat casse la compilation des deux côtés plutôt que de
 * produire une divergence silencieuse.
 *
 * Règle : aucune dépendance à Hono, à React, à Supabase ou à une API de
 * plateforme ici. Uniquement du TypeScript et Zod.
 */

export * from "./shared/primitives";
export * from "./shared/search.schema";
export * from "./auth/auth.schema";
export * from "./folder/folder.schema";
export * from "./folder/folder-tree";
export * from "./conversation/conversation.schema";
export * from "./message/message.schema";
export * from "./task/task.schema";
export * from "./task/day-part";
export * from "./memory/memory.schema";
export * from "./task/duplicate";
export * from "./calendar/calendar.schema";
export * from "./calendar/calendar-search";
export * from "./calendar/list-slot";
export * from "./planning/planning";
export * from "./planning/recurrence";
export * from "./planning/time-of-day";
export * from "./assistant/list-schedule";
export * from "./assistant/assistant.schema";
export * from "./assistant/consent";
export * from "./user/preferences.schema";
export * from "./feedback/feedback.schema";
export * from "./mail/bin";
export * from "./mail/compose";
export * from "./mail/format";
export * from "./mail/mail";
export * from "./mail/mail-selection";
export * from "./mail/mail.schema";
export * from "./command/command.schema";
export * from "./workspace/workspace.schema";
export * from "./group/group.schema";
export * from "./workspace-list/workspace-list.schema";
export * from "./workspace-event/workspace-event.schema";
export * from "./undo/undo-stack";
export * from "./calendar/calendar-undo";
export * from "./mail/my-ksuite";
export * from "./task/paste-lines";
export * from "./task/row-selection";
export * from "./conversation/conversation-tone";
export * from "./task/list-cache";
export * from "./task/series";
export * from "./diagnostic/call-log";
export * from "./user/remembered-theme";
export * from "./voice/hud";
export * from "./voice/wave-style";
export * from "./voice/wave-geometry";
export * from "./voice/greeting";
export * from "./voice/speech";
export * from "./voice/speech-text";
export * from "./layout/pane-width";
