import type { ReceivedInvitation } from "@jc/domain";
import type { IConversationRepository } from "./conversation.repository.interface.js";
import { InvitationAnnouncer, invitationAnnouncement } from "./invitation-announcement.js";
import type { IInvitationAnnouncementRepository } from "./invitation-announcement.repository.interface.js";

const TOKEN = "token";

function invitation(overrides: Partial<ReceivedInvitation> = {}): ReceivedInvitation {
  return {
    id: "inv-1",
    workspaceId: "ws-1",
    workspaceName: "Association des parents",
    createdAt: "2026-12-13T10:00:00.000Z",
    status: "pending",
    answeredAt: null,
    ...overrides,
  };
}

function makeAnnouncer(
  received: ReceivedInvitation[],
  claim: (ids: string[]) => string[] = (ids) => ids,
) {
  const appendMessage = jest.fn().mockResolvedValue(undefined);
  const announcements: IInvitationAnnouncementRepository = {
    claim: jest.fn((ids: string[]) => Promise.resolve(claim(ids))),
  };
  const announcer = new InvitationAnnouncer(
    { findReceivedInvitations: jest.fn().mockResolvedValue(received) },
    announcements,
    { appendMessage } as unknown as Pick<IConversationRepository, "appendMessage">,
  );
  const announce = () =>
    announcer.announce({
      userId: "user-1",
      email: "camille@exemple.fr",
      displayName: "Camille Dupont",
      channelId: "channel-1",
      accessToken: TOKEN,
    });
  return { announce, appendMessage, announcements };
}

describe("invitationAnnouncement", () => {
  it("salue par le prénom et nomme l'espace", () => {
    expect(invitationAnnouncement("Camille Dupont", [invitation()])).toContain(
      "Bonjour Camille, vous avez une invitation dans un nouvel espace collaboratif : « Association des parents ».",
    );
  });

  it("dit « Bonjour » sans nom", () => {
    expect(invitationAnnouncement(null, [invitation()])).toMatch(/^Bonjour, vous avez/);
  });

  it("compte plusieurs invitations", () => {
    const text = invitationAnnouncement("Camille", [
      invitation(),
      invitation({ id: "inv-2", workspaceName: "Club de voile" }),
    ]);
    expect(text).toContain("2 invitations");
    expect(text).toContain("« Club de voile »");
  });

  it("renvoie vers l'écran Collaboration", () => {
    expect(invitationAnnouncement("Camille", [invitation()])).toContain("(/collaboration)");
  });
});

describe("InvitationAnnouncer", () => {
  it("écrit dans le canal pour une invitation en attente", async () => {
    const { announce, appendMessage } = makeAnnouncer([invitation()]);

    expect(await announce()).toBe(true);
    expect(appendMessage).toHaveBeenCalledWith(
      "channel-1",
      "user-1",
      expect.objectContaining({ role: "assistant", inputMode: "text" }),
      TOKEN,
    );
  });

  it("ne dit rien quand aucune invitation n'attend", async () => {
    const { announce, appendMessage, announcements } = makeAnnouncer([
      invitation({ status: "accepted" }),
      invitation({ id: "inv-2", status: "declined" }),
    ]);

    expect(await announce()).toBe(false);
    expect(appendMessage).not.toHaveBeenCalled();
    expect(announcements.claim).not.toHaveBeenCalled();
  });

  it("ne répète pas une invitation déjà annoncée", async () => {
    const { announce, appendMessage } = makeAnnouncer([invitation()], () => []);

    expect(await announce()).toBe(false);
    expect(appendMessage).not.toHaveBeenCalled();
  });

  it("n'annonce que les invitations nouvelles", async () => {
    const { announce, appendMessage } = makeAnnouncer(
      [invitation(), invitation({ id: "inv-2", workspaceName: "Club de voile" })],
      () => ["inv-2"],
    );

    await announce();

    const message = appendMessage.mock.calls[0]?.[2] as { content: string };
    expect(message.content).toContain("Club de voile");
    expect(message.content).not.toContain("Association des parents");
  });

  it("n'empêche pas d'ouvrir le canal quand l'annonce échoue", async () => {
    const { announce, appendMessage } = makeAnnouncer([invitation()]);
    appendMessage.mockRejectedValue(new Error("panne"));

    expect(await announce()).toBe(false);
  });
});
