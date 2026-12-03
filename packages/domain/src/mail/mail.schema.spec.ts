import {
  APP_PASSWORD_PROVIDERS,
  connectMailAccountSchema,
  MAIL_PROVIDERS,
  mailHostSchema,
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
