import { applyMailKey, type MailSelection } from "./mail-selection";

const ORDER = ["a:1", "a:2", "a:3", "a:4", "a:5"];
const NONE: MailSelection = { keys: [], anchor: null, cursor: null };

describe("applyMailKey", () => {
  it("ouvre le premier mail à la première flèche bas quand rien n'est ouvert", () => {
    expect(applyMailKey(ORDER, NONE, null, "down")).toEqual({
      keys: [],
      anchor: "a:1",
      cursor: "a:1",
      open: "a:1",
    });
  });

  it("passe au mail suivant, ou au précédent, depuis le mail ouvert", () => {
    expect(applyMailKey(ORDER, NONE, "a:2", "down")?.open).toBe("a:3");
    expect(applyMailKey(ORDER, NONE, "a:2", "up")?.open).toBe("a:1");
  });

  it("s'arrête aux bouts de la liste au lieu de boucler", () => {
    expect(applyMailKey(ORDER, NONE, "a:5", "down")?.open).toBe("a:5");
    expect(applyMailKey(ORDER, NONE, "a:1", "up")?.open).toBe("a:1");
  });

  it("étend la plage depuis le mail ouvert avec Maj + flèche bas", () => {
    const first = applyMailKey(ORDER, NONE, "a:2", "extend-down");

    expect(first).toEqual({ keys: ["a:2", "a:3"], anchor: "a:2", cursor: "a:3", open: null });

    const second = applyMailKey(ORDER, first as MailSelection, "a:2", "extend-down");
    expect(second?.keys).toEqual(["a:2", "a:3", "a:4"]);
  });

  it("rétrécit la plage quand on revient en arrière, et la défait sur son point de départ", () => {
    const wide: MailSelection = { keys: ["a:2", "a:3", "a:4"], anchor: "a:2", cursor: "a:4" };

    const narrower = applyMailKey(ORDER, wide, "a:2", "extend-up");
    expect(narrower?.keys).toEqual(["a:2", "a:3"]);

    const single = applyMailKey(ORDER, narrower as MailSelection, "a:2", "extend-up");
    expect(single?.keys).toEqual([]);
    expect(single?.cursor).toBe("a:2");
  });

  it("étend vers le haut au-delà du point de départ", () => {
    const result = applyMailKey(ORDER, NONE, "a:3", "extend-up");

    expect(result?.keys).toEqual(["a:2", "a:3"]);
    expect(result?.anchor).toBe("a:3");
  });

  it("garde le point de départ d'une plage faite à la souris", () => {
    const byMouse: MailSelection = { keys: ["a:2", "a:3", "a:4"], anchor: "a:2", cursor: "a:4" };

    expect(applyMailKey(ORDER, byMouse, "a:2", "extend-down")?.keys).toEqual([
      "a:2",
      "a:3",
      "a:4",
      "a:5",
    ]);
  });

  it("sélectionne tout avec Ctrl + A, sauf quand il n'y a qu'un mail", () => {
    expect(applyMailKey(ORDER, NONE, null, "all")?.keys).toEqual(ORDER);
    expect(applyMailKey(["a:1"], NONE, null, "all")?.keys).toEqual([]);
  });

  it("annule la sélection avec Échap sans fermer le mail ouvert", () => {
    const picked: MailSelection = { keys: ["a:1", "a:2"], anchor: "a:1", cursor: "a:2" };

    expect(applyMailKey(ORDER, picked, "a:1", "clear")).toEqual({
      keys: [],
      anchor: "a:2",
      cursor: "a:2",
      open: null,
    });
  });

  it("ne fait rien sur une liste vide", () => {
    expect(applyMailKey([], NONE, null, "down")).toBeNull();
    expect(applyMailKey([], NONE, null, "all")).toBeNull();
  });
});
