import {
  binDay,
  binDayPath,
  binFolderDay,
  binParentPath,
  isExpiredBinFolder,
  MAIL_BIN_DAYS,
} from "./bin";

const NOW = new Date("2026-12-08T10:00:00Z");

describe("binParentPath", () => {
  it("se place à côté de la Corbeille, sous le même préfixe", () => {
    expect(binParentPath("INBOX.Trash", ".")).toBe("INBOX.Corbeille 30 jours");
    expect(binParentPath("[Gmail]/Trash", "/")).toBe("[Gmail]/Corbeille 30 jours");
  });

  it("n'ajoute aucun préfixe quand la Corbeille est à la racine", () => {
    expect(binParentPath("Trash", "/")).toBe("Corbeille 30 jours");
  });
});

describe("binDayPath", () => {
  it("nomme le sous-dossier du jour", () => {
    expect(binDay(NOW)).toBe("2026-12-08");
    expect(binDayPath("INBOX.Corbeille 30 jours", ".", NOW)).toBe(
      "INBOX.Corbeille 30 jours.2026-12-08",
    );
  });
});

describe("binFolderDay", () => {
  it("reconnaît un sous-dossier de la seconde Corbeille", () => {
    expect(binFolderDay("INBOX.Corbeille 30 jours.2026-11-01", ".")).toBe("2026-11-01");
    expect(binFolderDay("Corbeille 30 jours/2026-11-01", "/")).toBe("2026-11-01");
  });

  it("ne prend jamais un dossier de l'utilisateur pour l'un des nôtres", () => {
    expect(binFolderDay("INBOX.Factures.2026-11-01", ".")).toBeNull();
    expect(binFolderDay("INBOX.Corbeille 30 jours", ".")).toBeNull();
    expect(binFolderDay("INBOX.Ma Corbeille 30 jours.2026-11-01", ".")).toBeNull();
    expect(binFolderDay("INBOX.Corbeille 30 jours.2026-11-01.archives", ".")).toBeNull();
    expect(binFolderDay("INBOX.Corbeille 30 jours.hier", ".")).toBeNull();
  });

  it("refuse une date qui n'existe pas", () => {
    expect(binFolderDay("Corbeille 30 jours/2026-02-31", "/")).toBeNull();
  });

  it("ne reconnaît rien sans séparateur", () => {
    expect(binFolderDay("Corbeille 30 jours2026-11-01", "")).toBeNull();
  });
});

describe("isExpiredBinFolder", () => {
  const path = (day: string) => `INBOX.Corbeille 30 jours.${day}`;

  it("garde un dossier de moins de 30 jours", () => {
    expect(isExpiredBinFolder(path("2026-11-09"), ".", NOW)).toBe(false);
  });

  it("efface un dossier qui a atteint 30 jours", () => {
    expect(isExpiredBinFolder(path("2026-11-08"), ".", NOW)).toBe(true);
    expect(isExpiredBinFolder(path("2026-01-01"), ".", NOW)).toBe(true);
  });

  it("garde le dossier du jour", () => {
    expect(isExpiredBinFolder(path("2026-12-08"), ".", NOW)).toBe(false);
  });

  it("n'efface jamais un dossier qui n'est pas des nôtres", () => {
    expect(isExpiredBinFolder("INBOX.Factures.2020-01-01", ".", NOW)).toBe(false);
  });

  it("compte 30 jours", () => {
    expect(MAIL_BIN_DAYS).toBe(30);
  });
});
