import { pasteIntoTitle, splitTaskLines, TASK_TITLE_MAX } from "./paste-lines";

describe("splitTaskLines", () => {
  it("fait une tâche par ligne et saute les lignes vides", () => {
    expect(splitTaskLines("Acheter du pain\n\nAppeler Paul\n")).toEqual([
      "Acheter du pain",
      "Appeler Paul",
    ]);
  });

  it("retire les puces saisies à la main", () => {
    expect(splitTaskLines("- Pain\n• Lait\n* Café")).toEqual(["Pain", "Lait", "Café"]);
  });

  it("lit un texte venu de Windows, retours chariot compris", () => {
    expect(splitTaskLines("Pain\r\nLait\r\n")).toEqual(["Pain", "Lait"]);
  });

  it("garde les étoiles de fin de ligne, qui sont de la mise en forme", () => {
    expect(splitTaskLines("Relire le contrat *****\nAppeler")).toEqual([
      "Relire le contrat *****",
      "Appeler",
    ]);
  });

  it("coupe un titre trop long au lieu de faire refuser toute la liste", () => {
    const [title] = splitTaskLines("a".repeat(300));

    expect(title).toHaveLength(TASK_TITLE_MAX);
    expect(title?.endsWith("…")).toBe(true);
  });

  it("ne rend rien pour un texte vide", () => {
    expect(splitTaskLines("  \n \n")).toEqual([]);
  });
});

describe("pasteIntoTitle", () => {
  it("dans une ligne vide, chaque ligne collée devient un titre", () => {
    expect(pasteIntoTitle("", 0, 0, ["Pain", "Lait", "Café"])).toEqual(["Pain", "Lait", "Café"]);
  });

  it("joint la première ligne à ce qui précède le curseur et la dernière à ce qui le suit", () => {
    expect(pasteIntoTitle("Courses : x", 10, 10, ["Pain", "Lait"])).toEqual([
      "Courses : Pain",
      "Laitx",
    ]);
  });

  it("remplace le texte sélectionné", () => {
    expect(pasteIntoTitle("Avant MILIEU après", 6, 12, ["Un", "Deux"])).toEqual([
      "Avant Un",
      "Deux après",
    ]);
  });

  it("garde la sélection inversée (fin avant début) comme une sélection normale", () => {
    expect(pasteIntoTitle("abcdef", 4, 2, ["X", "Y"])).toEqual(["abX", "Yef"]);
  });
});
