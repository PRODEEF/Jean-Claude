import { UNDO_LIMIT, emptyUndo, pushUndo, takeRedo, takeUndo, type UndoState } from "./undo-stack";

const entry = (label: string) => ({ label, action: label });

describe("pile d'annulation", () => {
  it("annule le geste le plus récent d'abord", () => {
    const state = pushUndo(pushUndo(emptyUndo<string>(), entry("a")), entry("b"));

    expect(takeUndo(state)?.entry.label).toBe("b");
  });

  it("ne rend rien quand il n'y a rien à annuler ni à rétablir", () => {
    expect(takeUndo(emptyUndo())).toBeNull();
    expect(takeRedo(emptyUndo())).toBeNull();
  });

  it("garde le geste annulé pour le rétablir, puis le remet dans « Annuler »", () => {
    const pushed = pushUndo(emptyUndo<string>(), entry("a"));

    const undone = takeUndo(pushed);
    expect(undone?.state.undo).toHaveLength(0);
    expect(undone?.state.redo.map((item) => item.label)).toEqual(["a"]);

    const redone = undone ? takeRedo(undone.state) : null;
    expect(redone?.entry.label).toBe("a");
    expect(redone?.state.undo.map((item) => item.label)).toEqual(["a"]);
    expect(redone?.state.redo).toHaveLength(0);
  });

  it("vide « Rétablir » dès qu'un nouveau geste est fait", () => {
    const undone = takeUndo(pushUndo(emptyUndo<string>(), entry("a")));
    const state = undone ? pushUndo(undone.state, entry("b")) : emptyUndo<string>();

    expect(state.redo).toHaveLength(0);
    expect(state.undo.map((item) => item.label)).toEqual(["b"]);
  });

  it("oublie les gestes les plus anciens au-delà de la limite", () => {
    let state: UndoState<string> = emptyUndo();
    for (let i = 0; i < UNDO_LIMIT + 5; i += 1) state = pushUndo(state, entry(`g${i}`));

    expect(state.undo).toHaveLength(UNDO_LIMIT);
    expect(state.undo[0]?.label).toBe("g5");
  });

  it("ne modifie pas l'état d'origine", () => {
    const state = pushUndo(emptyUndo<string>(), entry("a"));
    takeUndo(state);

    expect(state.undo).toHaveLength(1);
  });
});
