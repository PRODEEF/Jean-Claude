/**
 * Sélection de mails au clavier, comme dans Outlook et Hotmail : ↑ et ↓ passent
 * d'un mail à l'autre, Maj + ↑ et Maj + ↓ étendent une plage, Ctrl ou Cmd + A
 * prend tout, Échap annule. La règle est ici et non dans l'écran, pour valoir
 * identiquement sur toutes les plateformes qui auront un clavier.
 *
 * Les mails sont désignés par leur clé (`compte:numéro`), dans l'ordre où la
 * liste les montre.
 */

export type MailKeyAction = "up" | "down" | "extend-up" | "extend-down" | "all" | "clear";

export type MailSelection = {
  /** Mails sélectionnés. Vide : aucun ne l'est, seul le mail ouvert compte. */
  keys: string[];
  /** Début de la plage. */
  anchor: string | null;
  /** Bout mobile de la plage : celui que Maj + flèche déplace. */
  cursor: string | null;
};

export type MailKeyResult = MailSelection & {
  /** Le mail à ouvrir, quand la flèche seule change de mail ; `null` sinon. */
  open: string | null;
};

/**
 * Applique une touche à la sélection. Renvoie `null` quand elle ne change rien
 * (liste vide) : l'appelant laisse alors la touche au navigateur.
 */
export function applyMailKey(
  order: readonly string[],
  state: MailSelection,
  opened: string | null,
  action: MailKeyAction,
): MailKeyResult | null {
  const last = order.length - 1;
  if (last < 0) return null;

  const indexOf = (key: string | null): number => (key === null ? -1 : order.indexOf(key));
  const clamp = (index: number): number => Math.min(last, Math.max(0, index));
  const at = (index: number): string => order[clamp(index)] ?? order[0] ?? "";

  if (action === "clear") {
    const rest = state.cursor ?? opened;
    return { keys: [], anchor: rest, cursor: rest, open: null };
  }

  if (action === "all") {
    return {
      keys: order.length > 1 ? [...order] : [],
      anchor: at(0),
      cursor: at(last),
      open: null,
    };
  }

  const base = state.anchor ?? opened ?? at(0);
  const known = state.cursor ?? opened;
  const step = action === "down" || action === "extend-down" ? 1 : -1;

  // Sans mail de départ, la première flèche tombe sur le premier mail.
  const from = indexOf(known);
  const target = at(from < 0 ? 0 : from + step);

  if (action === "up" || action === "down") {
    return { keys: [], anchor: target, cursor: target, open: target };
  }

  const start = indexOf(base);
  const end = indexOf(target);
  const [low, high] = start <= end ? [start, end] : [end, start];
  const range = low < 0 ? [] : order.slice(low, high + 1);

  return {
    // Revenue sur son point de départ, la plage n'est plus une sélection.
    keys: range.length > 1 ? range : [],
    anchor: base,
    cursor: target,
    open: null,
  };
}

/**
 * Le mail à sélectionner une fois `removed` jetés : celui qui prend leur place dans la liste.
 *
 * Comme Outlook : le premier qui suit le dernier mail jeté, ou à défaut le plus proche avant le
 * premier, pour qu'on puisse enchaîner (Suppr, Suppr…) sans retoucher la souris (Yann,
 * 6 décembre). `null` quand il n'en reste aucun, ou que rien de ce qui est jeté n'est dans la liste.
 */
export function nextAfterRemoval(
  order: readonly string[],
  removed: readonly string[],
): string | null {
  const gone = new Set(removed);
  const positions = order.flatMap((key, index) => (gone.has(key) ? [index] : []));
  const first = positions[0];
  const last = positions[positions.length - 1];
  if (first === undefined || last === undefined) return null;

  const after = order.slice(last + 1).find((key) => !gone.has(key));
  if (after !== undefined) return after;

  return (
    order
      .slice(0, first)
      .reverse()
      .find((key) => !gone.has(key)) ?? null
  );
}

/** Un mail à déplacer : sa boîte, son dossier d'origine et son numéro dans ce dossier. */
export type MailMoveTarget = { accountId: string; folder: string; uid: number };

/**
 * Parmi les mails glissés, ceux qu'un dossier peut recevoir (Yann, 6 décembre : « glisser les mails
 * dans un dossier »).
 *
 * Un mail ne change pas de boîte : seuls ceux de la boîte du dossier partent. Et déposer sur le
 * dossier où ils sont déjà ne déplace rien — la cible ne s'allume pas, plutôt que d'envoyer une
 * demande au serveur pour rien.
 */
export function movableTo(
  targets: readonly MailMoveTarget[],
  accountId: string,
  folder: string,
): MailMoveTarget[] {
  return targets.filter((target) => target.accountId === accountId && target.folder !== folder);
}
