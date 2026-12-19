import type { ReceivedInvitation } from "@jc/domain";
import { logger } from "../../core/logger.js";
import type { IConversationRepository } from "./conversation.repository.interface.js";
import type { IInvitationAnnouncementRepository } from "./invitation-announcement.repository.interface.js";

const SCOPE = "invitation-announcement";

/** Ce que l'annonceur lit des invitations de l'utilisateur : le dépôt des espaces, réduit à cette lecture. */
export interface IReceivedInvitations {
  findReceivedInvitations(email: string, accessToken: string): Promise<ReceivedInvitation[]>;
}

/**
 * Le message de Jean-Claude pour des invitations qu'il n'a pas encore annoncées.
 *
 * Le prénom vient du nom affiché ; sans nom, un simple « Bonjour ». Le lien ouvre l'écran
 * « Collaboration », où l'invitation se lit et se répond.
 */
export function invitationAnnouncement(
  displayName: string | null,
  invitations: readonly ReceivedInvitation[],
): string {
  const first = displayName?.trim().split(/\s+/)[0];
  const greeting = first ? `Bonjour ${first}` : "Bonjour";
  const names = invitations.map((invitation) => `« ${invitation.workspaceName} »`);

  if (invitations.length === 1) {
    return `${greeting}, vous avez une invitation dans un nouvel espace collaboratif : ${names[0]}.\n\n[Voir l'invitation](/collaboration)`;
  }
  return `${greeting}, vous avez ${invitations.length} invitations dans de nouveaux espaces collaboratifs : ${names.join(", ")}.\n\n[Voir les invitations](/collaboration)`;
}

/** Ce que le service du canal attend d'un annonceur : un message posé, ou non. */
export interface ChannelAnnouncer {
  announce(input: {
    userId: string;
    email: string;
    displayName: string | null;
    channelId: string;
    accessToken: string;
  }): Promise<boolean>;
}

/**
 * Dit à l'utilisateur, dans son canal permanent, qu'une invitation l'attend.
 *
 * L'assistant n'exécute rien ici : il écrit un message, l'utilisateur répond ou non (§12.1).
 */
export class InvitationAnnouncer implements ChannelAnnouncer {
  constructor(
    private readonly invitations: IReceivedInvitations,
    private readonly announcements: IInvitationAnnouncementRepository,
    private readonly conversations: Pick<IConversationRepository, "appendMessage">,
  ) {}

  /** Vrai quand un message vient d'être posé. Une panne ici ne doit jamais empêcher d'ouvrir le canal. */
  async announce(input: {
    userId: string;
    email: string;
    displayName: string | null;
    channelId: string;
    accessToken: string;
  }): Promise<boolean> {
    try {
      const received = await this.invitations.findReceivedInvitations(
        input.email,
        input.accessToken,
      );
      const pending = received.filter((invitation) => invitation.status === "pending");
      if (pending.length === 0) return false;

      // Réservées avant d'écrire : deux ouvertures du canal en même temps n'annoncent pas deux fois.
      const claimedIds = new Set(
        await this.announcements.claim(
          pending.map((invitation) => invitation.id),
          input.userId,
          input.accessToken,
        ),
      );
      const fresh = pending.filter((invitation) => claimedIds.has(invitation.id));
      if (fresh.length === 0) return false;

      await this.conversations.appendMessage(
        input.channelId,
        input.userId,
        {
          content: invitationAnnouncement(input.displayName, fresh),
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
        "Annonce d'invitation en échec.",
        error instanceof Error ? error.message : error,
      );
      return false;
    }
  }
}

/**
 * Plusieurs annonceurs, un seul appel : tous passent, même si l'un a déjà posé son message.
 * Vrai dès que l'un d'eux a écrit, pour que le canal relise son compteur de non lus.
 */
export function combineAnnouncers(...announcers: ChannelAnnouncer[]): ChannelAnnouncer {
  return {
    async announce(input) {
      let posted = false;
      for (const announcer of announcers) {
        if (await announcer.announce(input)) posted = true;
      }
      return posted;
    },
  };
}
