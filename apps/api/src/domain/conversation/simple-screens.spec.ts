import { matchMailboxes, parseMailboxOrder, parseScreenOrder } from "./simple-screens.js";

describe("parseScreenOrder", () => {
  it.each([
    ["ouvre mes mails", "mail"],
    ["Ouvre-moi la messagerie stp", "mail"],
    ["montre-moi les mails", "mail"],
    ["va dans les réglages", "settings"],
    ["ouvre les paramètres", "settings"],
    ["Ok merci ouvre moi mes réglages svp", "settings"],
    ["je veux voir mes espaces collaboratifs", "collaboration"],
    ["emmène-moi sur la page des réglages", "settings"],
  ])("« %s » ouvre l'écran %s", (text, screen) => {
    expect(parseScreenOrder(text)?.screen).toBe(screen);
  });

  it("rend la main au modèle quand la phrase en dit plus qu'un écran", () => {
    for (const text of [
      "ouvre le mail de Pierre",
      "ouvre mes mails non lus",
      "ouvre la porte",
      "ajoute une tâche dans les mails",
      "ouvre le calendrier",
      "quels sont mes réglages actuels ?",
      "",
    ]) {
      expect(parseScreenOrder(text)).toBeNull();
    }
  });
});

describe("parseMailboxOrder et matchMailboxes", () => {
  const accounts = [
    { id: "a1", address: "yann@prodeef.com", host: "ssl0.ovh.net" },
    { id: "a2", address: "yann@exemple.ch", host: "mail.infomaniak.com" },
    { id: "a3", address: "yann@gmail.com", host: "imap.gmail.com" },
  ];

  it("lit le nom de la boîte dans la phrase de Yann", () => {
    expect(parseMailboxOrder("tu peux m'ouvrir mes mails sur ma boite Ikmail stp ?")?.mailbox).toBe(
      "Ikmail",
    );
    expect(parseMailboxOrder("ouvre ma boîte infomaniak")?.mailbox).toBe("infomaniak");
    expect(parseMailboxOrder("ouvre mes mails gmail")).toBeNull();
    expect(parseMailboxOrder("ouvre mes mails")).toBeNull();
  });

  it("retrouve la boîte par son fournisseur, son raccourci ou son adresse", () => {
    expect(matchMailboxes("Ikmail", accounts).map((a) => a.id)).toEqual(["a2"]);
    expect(matchMailboxes("lkmail", accounts).map((a) => a.id)).toEqual(["a2"]);
    expect(matchMailboxes("gmail", accounts).map((a) => a.id)).toEqual(["a3"]);
    expect(matchMailboxes("prodeef", accounts).map((a) => a.id)).toEqual(["a1"]);
    expect(matchMailboxes("ovh", accounts).map((a) => a.id)).toEqual(["a1"]);
  });

  it("ne devine pas : un nom inconnu ne rend rien, un nom commun rend plusieurs boîtes", () => {
    expect(matchMailboxes("zzz", accounts)).toEqual([]);
    expect(matchMailboxes("yann", accounts)).toHaveLength(3);
  });
});
