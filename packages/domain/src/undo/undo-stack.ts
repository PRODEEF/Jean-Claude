/**
 * Pile d'annulation (Cmd/Ctrl + Z, Rétablir) — la règle, sans aucune interface.
 *
 * L'app y dépose, après chaque geste annulable, de quoi le défaire et le refaire ;
 * cette pile ne connaît que le libellé et une charge `action` qu'elle ne lit pas.
 * La règle vit ici et non dans un écran pour valoir à l'identique sur les
 * quatre plateformes.
 */

export type UndoEntry<A> = {
  /** Ce qui sera défait, dit à l'utilisateur : « Rendez-vous déplacé ». */
  label: string;
  action: A;
};

export type UndoState<A> = {
  /** Du plus ancien au plus récent : le dernier geste est en fin de tableau. */
  undo: readonly UndoEntry<A>[];
  redo: readonly UndoEntry<A>[];
};

/** Au-delà, les gestes les plus anciens sont oubliés : personne ne remonte si loin. */
export const UNDO_LIMIT = 20;

export function emptyUndo<A>(): UndoState<A> {
  return { undo: [], redo: [] };
}

/**
 * Un nouveau geste vide « Rétablir » : refaire un geste d'avant par-dessus un
 * geste d'après ne mène nulle part de cohérent.
 */
export function pushUndo<A>(state: UndoState<A>, entry: UndoEntry<A>): UndoState<A> {
  return { undo: [...state.undo, entry].slice(-UNDO_LIMIT), redo: [] };
}

export type UndoStep<A> = { state: UndoState<A>; entry: UndoEntry<A> };

/** Le dernier geste, retiré de « Annuler » et gardé pour « Rétablir ». `null` si rien. */
export function takeUndo<A>(state: UndoState<A>): UndoStep<A> | null {
  const entry = state.undo[state.undo.length - 1];
  if (!entry) return null;
  return { entry, state: { undo: state.undo.slice(0, -1), redo: [...state.redo, entry] } };
}

/** Le dernier geste annulé, remis dans « Annuler ». `null` si rien. */
export function takeRedo<A>(state: UndoState<A>): UndoStep<A> | null {
  const entry = state.redo[state.redo.length - 1];
  if (!entry) return null;
  return { entry, state: { undo: [...state.undo, entry], redo: state.redo.slice(0, -1) } };
}
