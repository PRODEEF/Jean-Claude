import {
  APP_PASSWORD_PROVIDERS,
  connectMailAccountSchema,
  MAIL_PROVIDERS,
  mailFoldersQuerySchema,
  mailHostSchema,
  mailPreviewsQuerySchema,
  MAIL_MAX_ATTACHMENTS,
  MAIL_MAX_ATTACHMENTS_BYTES,
  sendMailSchema,
} from "./mail.schema";

describe("mailHostSchema", () => {
  it("accepte les serveurs des fournisseurs proposés", () => {
    for (const provider of MAIL_PROVIDERS) {
      expect(mailHostSchema.safeParse(provider.host).success).toBe(true);
    }
  });

  it("accepte le serveur Hotmail / Outlook", () => {
    expect(mailHostSchema.safeParse("outlook.office365.com").success).toBe(true);
    expect(mailHostSchema.safeParse(" Outlook.Office365.com ").success).toBe(true);
  });

  it("refuse une machine qui n'est pas un fournisseur connu : le serveur ne s'y connecterait pas", () => {
    expect(mailHostSchema.safeParse("imap.exemple.fr").success).toBe(false);
    expect(mailHostSchema.safeParse("localhost").success).toBe(false);
    // Un nom qui ressemble au bon sans en être : le suffixe ne suffit pas.
    expect(mailHostSchema.safeParse("outlook.office365.com.pirate.net").success).toBe(false);
    expect(mailHostSchema.safeParse("evil-outlook.office365.com").success).toBe(false);
  });
});

describe("fournisseurs", () => {
  it("dit que Hotmail / Outlook demande un mot de passe d'application", () => {
    expect(APP_PASSWORD_PROVIDERS).toContain("outlook");
    expect(APP_PASSWORD_PROVIDERS).not.toContain("ovh");
  });
});

describe("connexion d'une boîte", () => {
  const base = { address: "camille@ikmail.com", host: "mail.infomaniak.com" };

  it("retire l'espace ou le retour à la ligne collé au bout d'un mot de passe", () => {
    const parsed = connectMailAccountSchema.safeParse({
      ...base,
      password: "  abcd1234efgh5678\n",
    });

    expect(parsed.success && parsed.data.password).toBe("abcd1234efgh5678");
  });

  it("garde un espace placé au milieu du mot de passe", () => {
    const parsed = connectMailAccountSchema.safeParse({ ...base, password: "abcd efgh" });

    expect(parsed.success && parsed.data.password).toBe("abcd efgh");
  });

  it("refuse un mot de passe fait seulement d'espaces", () => {
    expect(connectMailAccountSchema.safeParse({ ...base, password: "   " }).success).toBe(false);
  });
});

describe("mailPreviewsQuerySchema", () => {
  it("lit la liste des numéros et le dossier", () => {
    expect(mailPreviewsQuerySchema.parse({ folder: "INBOX.Sent", uids: "12,15,18" })).toEqual({
      folder: "INBOX.Sent",
      uids: [12, 15, 18],
    });
  });

  it("prend la boîte de réception par défaut", () => {
    expect(mailPreviewsQuerySchema.parse({ uids: "1" }).folder).toBe("INBOX");
  });

  it("refuse une liste mal formée ou vide", () => {
    expect(mailPreviewsQuerySchema.safeParse({ uids: "1,,2" }).success).toBe(false);
    expect(mailPreviewsQuerySchema.safeParse({ uids: "abc" }).success).toBe(false);
    expect(mailPreviewsQuerySchema.safeParse({}).success).toBe(false);
  });

  it("refuse plus de mails que le plafond d'un appel", () => {
    const tooMany = Array.from({ length: 51 }, (_, index) => index + 1).join(",");

    expect(mailPreviewsQuerySchema.safeParse({ uids: tooMany }).success).toBe(false);
  });
});

describe("mailFoldersQuerySchema", () => {
  it("inclut les compteurs par défaut", () => {
    expect(mailFoldersQuerySchema.parse({}).counts).toBe(true);
  });

  it("les retire quand on le demande", () => {
    expect(mailFoldersQuerySchema.parse({ counts: "false" }).counts).toBe(false);
  });
});

describe("sendMailSchema — pièces jointes", () => {
  const base = { to: ["a@b.fr"], subject: "Salut", text: "Bonjour" };
  const file = (content: string) => ({ filename: "a.txt", contentType: "text/plain", content });

  it("n'en demande aucune par défaut", () => {
    expect(sendMailSchema.parse(base).attachments).toEqual([]);
  });

  it("accepte un fichier en base64", () => {
    expect(sendMailSchema.safeParse({ ...base, attachments: [file("SGVsbG8=")] }).success).toBe(
      true,
    );
  });

  it("refuse un contenu qui n'est pas du base64", () => {
    expect(
      sendMailSchema.safeParse({ ...base, attachments: [file("pas du base64!")] }).success,
    ).toBe(false);
  });

  it("refuse plus de 3 Mo en tout", () => {
    const half = "A".repeat(Math.ceil((MAIL_MAX_ATTACHMENTS_BYTES * 4) / 3 / 2) + 10);
    expect(
      sendMailSchema.safeParse({ ...base, attachments: [file(half), file(half)] }).success,
    ).toBe(false);
  });

  it("refuse plus de fichiers que le maximum", () => {
    const many = Array.from({ length: MAIL_MAX_ATTACHMENTS + 1 }, () => file("SGk="));
    expect(sendMailSchema.safeParse({ ...base, attachments: many }).success).toBe(false);
  });
});
