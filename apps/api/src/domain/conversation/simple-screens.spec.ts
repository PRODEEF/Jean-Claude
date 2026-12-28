import { parseScreenOrder } from "./simple-screens.js";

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
