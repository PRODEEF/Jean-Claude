import { parseNavigation } from "./simple-navigation.js";

describe("parseNavigation", () => {
  it("ouvre le volet calendrier todo", () => {
    for (const phrase of [
      "ouvre-moi le volet calendrier todo",
      "ouvre le volet calendrier todo",
      "Ouvre le calendrier",
      "ouvre la todo",
      "affiche le calendrier",
      "peux-tu ouvrir le volet calendrier todo ?",
      "rouvre-le volet",
      "montre-moi l'agenda",
      "ouvre le volet de droite",
      "ouvre-moi le volet à droite",
      "pas ouvert , je veux le volet ouvert à droite",
      "le volet n'est pas ouvert",
      "ouvre-le",
      "Ok merci ouvre moi le calendrier svp",
      "ouvre le volet calendrier merci",
      "ouvrir liste merci",
      "ouvre la liste de courses",
      "fait voir la todo stp ?",
      "fais voir le calendrier",
      "fais-moi voir l'agenda",
      "je veux voir la todo",
      "laisse-moi voir le calendrier",
      "voir la todo",
      "ouvre le calnedrier",
      "ouvre moi le calandrier svp",
      "super, ouvre le volet calendrier s'il te plaît",
    ]) {
      expect(parseNavigation(phrase)).toEqual({
        action: "open",
        message: "Voilà. [Voir le calendrier](/calendar?view=todo)",
        rest: null,
      });
    }
  });

  it("ferme le volet", () => {
    for (const phrase of [
      "ferme le volet",
      "ferme-le",
      "ferme le calendrier",
      "cache le volet",
      "Ferme la todo.",
    ]) {
      expect(parseNavigation(phrase)).toEqual({
        action: "close",
        message: "C'est fermé.",
        rest: null,
      });
    }
  });

  it("garde la suite d'un ordre composé pour la lire à part", () => {
    expect(parseNavigation("ouvre le calendrier et note-moi un rdv demain à 10h00")).toEqual({
      action: "open",
      message: "Voilà. [Voir le calendrier](/calendar?view=todo)",
      rest: "note-moi un rdv demain à 10h00",
    });
    expect(
      parseNavigation("ouvre le volet calendrier todo, puis pose-moi une tâche demain : test")
        ?.rest,
    ).toBe("pose-moi une tâche demain : test");
  });

  it("laisse passer ce qui ne parle pas du volet", () => {
    for (const phrase of [
      "ouvre la porte",
      "ouvre le dossier calendes",
      "ferme la fenêtre",
      "pose-moi une tâche demain à 10h : ouvrir le calendrier",
      "Salut",
      "",
    ]) {
      expect(parseNavigation(phrase)).toBeNull();
    }
  });

  it("ne prend pas pour un ordre de l'app un « voir » qui ne parle pas du calendrier", () => {
    expect(parseNavigation("fais voir ton plus beau sourire")).toBeNull();
    expect(parseNavigation("je veux voir un médecin demain")).toBeNull();
    expect(parseNavigation("voir si j'ai des courses à faire")).toBeNull();
  });
});
