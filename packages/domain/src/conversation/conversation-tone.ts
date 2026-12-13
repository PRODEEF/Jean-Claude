import { isListDone } from "../planning/planning";
import type { TaskListWithTasks } from "../task/task.schema";
import type { Conversation } from "./conversation.schema";

/**
 * Ce qu'une pastille de la barre latérale dit, en deux couleurs (demande de Yann, 13 décembre,
 * qui trouvait l'orange peu net et le rouge inquiétant) :
 *
 * - `action` (bleu) : il y a quelque chose à faire pour l'utilisateur — une question de
 *   l'assistant restée sans réponse, une invitation en attente, du nouveau à lire (messages,
 *   mails, messages de groupe non lus) ;
 * - `progress` (vert) : quelque chose est en cours — une liste née de la conversation a encore
 *   des tâches à faire.
 *
 * Pas de pastille quand tout est terminé ou qu'il n'y a rien à signaler. Le rouge n'est pas
 * utilisé ici : il est gardé pour une vraie panne.
 */
export type StatusTone = "action" | "progress";

/** Du plus pressant au moins pressant : ce qui attend l'utilisateur l'emporte sur ce qui avance. */
const PRECEDENCE: readonly StatusTone[] = ["action", "progress"];

/** La pastille la plus pressante d'un ensemble, `null` s'il n'y en a aucune. */
export function strongestTone(tones: readonly (StatusTone | null)[]): StatusTone | null {
  return PRECEDENCE.find((tone) => tones.includes(tone)) ?? null;
}

/**
 * La pastille d'une conversation. « En cours » demande au moins une liste née de la
 * conversation, dont une au moins n'est pas terminée : une conversation sans liste n'a rien en
 * cours, et des listes toutes terminées non plus.
 */
export function conversationTone(
  conversation: Pick<Conversation, "id" | "unreadCount" | "hasPendingQuestion">,
  lists: readonly TaskListWithTasks[],
): StatusTone | null {
  const own = lists.filter((list) => list.conversationId === conversation.id);
  return strongestTone([
    conversation.hasPendingQuestion || conversation.unreadCount > 0 ? "action" : null,
    own.some((list) => !isListDone(list)) ? "progress" : null,
  ]);
}
