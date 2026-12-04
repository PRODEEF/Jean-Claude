import { isPlainConsent } from "./consent";

describe("isPlainConsent", () => {
  it("reconnaît un « oui » et ses variantes, ponctuation et accents compris", () => {
    for (const text of [
      "Oui",
      "oui !",
      "OK",
      "Ok merci",
      "vas-y",
      "C'est bon.",
      "D'accord",
      "Nickel 👍",
      "Parfait merci vous pouvez valider",
      "Tu peux valider stp",
      "Oui vas-y, enregistre",
    ]) {
      expect(isPlainConsent(text)).toBe(true);
    }
  });

  it("laisse au modèle un « oui » qui demande autre chose", () => {
    for (const text of [
      "Oui mais à 11h",
      "oui, et ajoute le pain",
      "non",
      "",
      "ok pour jeudi",
      "Ne validez pas",
      "Merci",
    ]) {
      expect(isPlainConsent(text)).toBe(false);
    }
  });
});
