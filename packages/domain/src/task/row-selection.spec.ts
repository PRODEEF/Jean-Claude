import { rangeKeys, removeRows, rowsAsText, type SelectableRow } from "./row-selection";

const row = (key: string, depth: 0 | 1 = 0): SelectableRow => ({
  key,
  title: `Tâche ${key}`,
  depth,
});
const rows = [row("a"), row("b", 1), row("c"), row("d", 1), row("e")];

describe("rangeKeys", () => {
  it("prend les lignes entre deux bornes, bornes comprises", () => {
    expect(rangeKeys(rows, "b", "d")).toEqual(["b", "c", "d"]);
  });

  it("donne le même résultat en glissant de bas en haut", () => {
    expect(rangeKeys(rows, "d", "b")).toEqual(["b", "c", "d"]);
  });

  it("ne prend qu'une ligne quand les bornes sont les mêmes", () => {
    expect(rangeKeys(rows, "c", "c")).toEqual(["c"]);
  });

  it("ne rend rien quand une borne n'existe plus", () => {
    expect(rangeKeys(rows, "a", "zzz")).toEqual([]);
  });
});

describe("removeRows", () => {
  it("retire les lignes choisies", () => {
    expect(removeRows(rows, new Set(["c", "e"])).map((item) => item.key)).toEqual(["a", "b", "d"]);
  });

  it("garde une sous-tâche sous son parent quand seul un voisin est retiré", () => {
    const left = removeRows(rows, new Set(["b"]));

    expect(left.map((item) => item.key)).toEqual(["a", "c", "d", "e"]);
    expect(left.find((item) => item.key === "d")?.depth).toBe(1);
  });

  it("promeut en tâche principale une sous-tâche dont le parent est retiré sans elle", () => {
    const left = removeRows(rows, new Set(["c"]));

    expect(left.find((item) => item.key === "d")?.depth).toBe(0);
  });

  it("retire aussi les sous-tâches quand tout le bloc est choisi", () => {
    expect(removeRows(rows, new Set(["c", "d"])).map((item) => item.key)).toEqual(["a", "b", "e"]);
  });

  it("ne modifie pas le tableau d'origine", () => {
    removeRows(rows, new Set(["a"]));

    expect(rows).toHaveLength(5);
  });
});

describe("rowsAsText", () => {
  it("met une ligne par tâche et décale les sous-tâches", () => {
    expect(rowsAsText(rows, new Set(["a", "b", "c"]))).toBe("Tâche a\n  Tâche b\nTâche c");
  });

  it("rend un texte vide quand rien n'est choisi", () => {
    expect(rowsAsText(rows, new Set())).toBe("");
  });
});
