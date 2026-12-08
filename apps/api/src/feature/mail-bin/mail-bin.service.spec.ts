import type { IMailbox } from "../../core/mail/mailbox.js";
import { encryptSecret } from "../../core/mail/secret-box.js";
import type { BinAccount, IMailBinAccounts } from "./mail-bin.repository.interface.js";
import { MailBinService } from "./mail-bin.service.js";

const KEY = Buffer.alloc(32, 7).toString("base64");
const NOW = new Date("2026-12-08T03:17:00Z");

function account(id: string): BinAccount {
  return {
    id,
    host: "ssl0.ovh.net",
    address: `${id}@exemple.fr`,
    passwordEncrypted: encryptSecret("secret-" + id, KEY),
  };
}

function makeAccounts(list: BinAccount[]): IMailBinAccounts {
  return { listAll: jest.fn().mockResolvedValue(list) };
}

function makeMailbox(purgeBin: IMailbox["purgeBin"]): IMailbox {
  // Seule la purge compte ici : le reste de l'interface n'est jamais appelé.
  return { purgeBin } as unknown as IMailbox;
}

describe("MailBinService", () => {
  it("à blanc, compte ce qui serait effacé sans rien effacer", async () => {
    const purgeBin = jest.fn().mockResolvedValue({ expired: 3, deleted: 0 });
    const service = new MailBinService(makeAccounts([account("a")]), makeMailbox(purgeBin), KEY);

    const run = await service.run(NOW, false);

    expect(run).toEqual({ live: false, accounts: 1, expired: 3, deleted: 0, failed: 0 });
    expect(purgeBin).toHaveBeenCalledWith(
      expect.objectContaining({ address: "a@exemple.fr", password: "secret-a" }),
      NOW,
      false,
    );
  });

  it("en direct, rend ce qui a été effacé", async () => {
    const purgeBin = jest.fn().mockResolvedValue({ expired: 2, deleted: 2 });
    const service = new MailBinService(makeAccounts([account("a")]), makeMailbox(purgeBin), KEY);

    const run = await service.run(NOW, true);

    expect(run).toMatchObject({ live: true, expired: 2, deleted: 2 });
    expect(purgeBin).toHaveBeenCalledWith(expect.anything(), NOW, true);
  });

  it("passe aux boîtes suivantes quand l'une ne répond pas", async () => {
    const purgeBin = jest
      .fn()
      .mockRejectedValueOnce(new Error("ETIMEDOUT"))
      .mockResolvedValueOnce({ expired: 1, deleted: 1 });
    const service = new MailBinService(
      makeAccounts([account("a"), account("b")]),
      makeMailbox(purgeBin),
      KEY,
    );

    const run = await service.run(NOW, true);

    expect(run).toEqual({ live: true, accounts: 2, expired: 1, deleted: 1, failed: 1 });
  });

  it("ne fait rien sans clé de chiffrement", async () => {
    const purgeBin = jest.fn();
    const accounts = makeAccounts([account("a")]);
    const service = new MailBinService(accounts, makeMailbox(purgeBin), "");

    const run = await service.run(NOW, true);

    expect(run).toEqual({ live: true, accounts: 0, expired: 0, deleted: 0, failed: 0 });
    expect(accounts.listAll).not.toHaveBeenCalled();
    expect(purgeBin).not.toHaveBeenCalled();
  });

  it("n'écrit ni adresse ni texte du fournisseur dans les journaux", async () => {
    const purgeBin = jest.fn().mockRejectedValue(new Error("535 mot de passe secret-a"));
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    const service = new MailBinService(makeAccounts([account("a")]), makeMailbox(purgeBin), KEY);

    await service.run(NOW, true);

    const written = warn.mock.calls.flat().join(" ");
    expect(written).not.toContain("a@exemple.fr");
    expect(written).not.toContain("secret-a");
    warn.mockRestore();
  });
});
