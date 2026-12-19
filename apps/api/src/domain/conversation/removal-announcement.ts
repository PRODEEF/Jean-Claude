import { logger } from "../../core/logger.js";
import type { ChannelAnnouncer } from "./invitation-announcement.js";
import type { IConversationRepository } from "./conversation.repository.interface.js";
import type { IRemovalAnnouncementRepository } from "./removal-announcement.repository.interface.js";

const SCOPE = "removal-announcement";

/** Le message de Jean-Claude pour une personne retirée d'un ou plusieurs espaces. */
export function removalAnnouncement(
  displayName: string | null,
  workspaceNames: readonly string[],
): string {
  const first = displayName?.trim().split(/\s+/)[0];
  const greeting = first ? `Bonjour ${first}` : "Bonjour";
  const names = workspaceNames.map((name) => `« ${name} »`);

  if (names.length === 1) {
    return `${greeting}, vous avez été retiré de l'espace collaboratif ${names[0]} : vous n'y avez plus accès.`;
  }
  return `${greeting}, vous avez été retiré de ces espaces collaboratifs : ${names.join(", ")}. Vous n'y avez plus accès.`;
}

/**
 * Dit à l'utilisateur, dans son canal permanent, qu'un admin l'a retiré d'un espace.
 *
 * Même geste que l'annonce d'une invitation : un message, rien d'exécuté (§12.1).
 */
export class RemovalAnnouncer implements ChannelAnnouncer {
  constructor(
    private readonly removals: IRemovalAnnouncementRepository,
    private readonly conversations: Pick<IConversationRepository, "appendMessage">,
  ) {}

  /** Vrai quand un message vient d'être posé. Une panne ici ne doit jamais empêcher d'ouvrir le canal. */
  async announce(input: {
    userId: string;
    displayName: string | null;
    channelId: string;
    accessToken: string;
  }): Promise<boolean> {
    try {
      const fresh = await this.removals.claimPending(input.userId, input.accessToken);
      if (fresh.length === 0) return false;

      await this.conversations.appendMessage(
        input.channelId,
        input.userId,
        {
          content: removalAnnouncement(
            input.displayName,
            fresh.map((removal) => removal.workspaceName),
          ),
          inputMode: "text",
          role: "assistant",
          attachmentIds: [],
        },
        input.accessToken,
      );
      return true;
    } catch (error) {
      logger.warn(
        SCOPE,
        "Annonce de retrait en échec.",
        error instanceof Error ? error.message : error,
      );
      return false;
    }
  }
}
