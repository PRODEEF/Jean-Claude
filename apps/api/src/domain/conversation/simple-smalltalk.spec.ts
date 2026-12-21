import { parseSmallTalk } from "./simple-smalltalk.js";

describe("parseSmallTalk", () => {
  it("accuse un essai en une ligne", () => {
    for (const text of ["Test", "test !", "Test test", "essai", "1 2 3"]) {
      expect(parseSmallTalk(text)).toBe("Je suis là.");
    }
  });

  it("répond à un merci", () => {
    for (const text of ["Merci", "merci beaucoup !", "Super merci", "ok merci", "Merci bien."]) {
      expect(parseSmallTalk(text)).toBe("Avec plaisir.");
    }
  });

  it("laisse passer au modèle un merci qui continue vers une demande", () => {
    expect(parseSmallTalk("merci, et ajoute du lait à la liste de courses")).toBeNull();
    expect(parseSmallTalk("merci, peux-tu ouvrir le calendrier ?")).toBeNull();
    // Un bonjour reste au modèle : il peut y répondre par le prénom et enchaîner.
    expect(parseSmallTalk("Bonjour")).toBeNull();
  });

  it("ne confond pas un vrai message avec un essai", () => {
    expect(parseSmallTalk("test de la liste de courses")).toBeNull();
    expect(parseSmallTalk("Pose-moi un test demain à 10h")).toBeNull();
  });

  it("ignore un message vide ou très long", () => {
    expect(parseSmallTalk("   ")).toBeNull();
    expect(parseSmallTalk("merci ".repeat(20))).toBeNull();
  });
});
