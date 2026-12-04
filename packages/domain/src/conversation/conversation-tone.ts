import { isListDone } from "../planning/planning";
import type { TaskListWithTasks } from "../task/task.schema";
import type { Conversation } from "./conversation.schema";

/**
 * Ce qu'une pastille de la barre latérale dit, en trois mots (demande de Yann,
 * 4 décembre) :
 *
 * - `action` (bleu) : la balle est chez l'utilisateur — l'assistant a posé une
 *   question restée sans réponse, ou une invitation attend sa réponse ;
 * - `new` (orange) : du nouveau à lire — messages de l'assistant, mails ou
 *   messages d'un groupe non lus ;
 * - `done` (vert) : c'est fait — toutes les listes nées de la conversation sont
 *   terminées.
 *
 * Le rouge n'est pas utilisé ici : il est gardé pour une vraie panne.
 */
export type StatusTone = "action" | "new" | "done";

/** Du plus pressant au moins pressant : ce qui attend une réponse l'emporte sur ce qui est nouveau. */
const PRECEDENCE: readonly StatusTone[] = ["action", "new", "done"];

/** La pastille la plus pressante d'un ensemble, `null` s'il n'y en a aucune. */
export function strongestTone(tones: readonly (StatusTone | null)[]): StatusTone | null {
  return PRECEDENCE.find((tone) => tones.includes(tone)) ?? null;
}

/**
 * La pastille d'une conversation. « Fait » demande au moins une liste née de la
 * conversation, et qu'elles soient toutes terminées : une conversation sans
 * liste n'a rien à avoir terminé.
 */
export function conversationTone(
  conversation: Pick<Conversation, "id" | "unreadCount" | "hasPendingQuestion">,
  lists: readonly TaskListWithTasks[],
): StatusTone | null {
  const own = lists.filter((list) => list.conversationId === conversation.id);
  return strongestTone([
    conversation.hasPendingQuestion ? "action" : null,
    conversation.unreadCount > 0 ? "new" : null,
    own.length > 0 && own.every(isListDone) ? "done" : null,
  ]);
}
