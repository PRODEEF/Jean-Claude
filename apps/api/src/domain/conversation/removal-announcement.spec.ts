import type { IConversationRepository } from "./conversation.repository.interface.js";
import { combineAnnouncers } from "./invitation-announcement.js";
import { RemovalAnnouncer, removalAnnouncement } from "./removal-announcement.js";
import type { IRemovalAnnouncementRepository } from "./removal-announcement.repository.interface.js";

const TOKEN = "token";

function makeAnnouncer(pending: { workspaceName: string }[]) {
  const appendMessage = jest.fn().mockResolvedValue(undefined);
  const removals: IRemovalAnnouncementRepository = {
    claimPending: jest.fn().mockResolvedValue(pending),
  };
  const announcer = new RemovalAnnouncer(removals, { appendMessage } as unknown as Pick<
    IConversationRepository,
    "appendMessage"
  >);
  const announce = () =>
    announcer.announce({
      userId: "user-1",
      displayName: "Camille Dupont",
      channelId: "channel-1",
      accessToken: TOKEN,
    });
  return { announce, appendMessage, removals };
}

describe("removalAnnouncement", () => {
  it("salue par le prénom et nomme l'espace", () => {
    expect(removalAnnouncement("Camille Dupont", ["Association des parents"])).toBe(
      "Bonjour Camille, vous avez été retiré de l'espace collaboratif « Association des parents » : vous n'y avez plus accès.",
    );
  });

  it("dit « Bonjour » sans nom", () => {
    expect(removalAnnouncement(null, ["Club"])).toMatch(/^Bonjour, vous avez été retiré/);
  });

  it("liste plusieurs espaces dans un seul message", () => {
    const text = removalAnnouncement("Camille", ["Club de voile", "Association"]);
    expect(text).toContain("« Club de voile », « Association »");
  });
});

describe("RemovalAnnouncer", () => {
  it("écrit un message dans le canal quand un retrait n'a pas été dit", async () => {
    const { announce, appendMessage } = makeAnnouncer([{ workspaceName: "Association" }]);

    await expect(announce()).resolves.toBe(true);

    expect(appendMessage).toHaveBeenCalledTimes(1);
    expect(appendMessage.mock.calls[0]?.[0]).toBe("channel-1");
    expect(appendMessage.mock.calls[0]?.[2]).toMatchObject({ role: "assistant" });
  });

  it("ne dit rien quand tous les retraits ont déjà été annoncés", async () => {
    const { announce, appendMessage } = makeAnnouncer([]);

    await expect(announce()).resolves.toBe(false);

    expect(appendMessage).not.toHaveBeenCalled();
  });

  it("ne bloque pas l'ouverture du canal quand la lecture échoue", async () => {
    const { announce, removals, appendMessage } = makeAnnouncer([]);
    (removals.claimPending as jest.Mock).mockRejectedValue(new Error("panne"));

    await expect(announce()).resolves.toBe(false);

    expect(appendMessage).not.toHaveBeenCalled();
  });
});

describe("combineAnnouncers", () => {
  const input = {
    userId: "u",
    email: "a@b.fr",
    displayName: null,
    channelId: "c",
    accessToken: TOKEN,
  };

  it("passe par tous les annonceurs, même quand le premier a écrit", async () => {
    const first = { announce: jest.fn().mockResolvedValue(true) };
    const second = { announce: jest.fn().mockResolvedValue(false) };

    await expect(combineAnnouncers(first, second).announce(input)).resolves.toBe(true);

    expect(second.announce).toHaveBeenCalledTimes(1);
  });

  it("rend faux quand personne n'a rien écrit", async () => {
    const none = { announce: jest.fn().mockResolvedValue(false) };

    await expect(combineAnnouncers(none, none).announce(input)).resolves.toBe(false);
  });
});
