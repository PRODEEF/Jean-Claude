/** Longueur maximale du titre d'une tâche, celle de `labelSchema`. */
export const TASK_TITLE_MAX = 120;

/**
 * Une tâche par ligne d'un texte collé : les puces saisies à la main (« - »,
 * « • », « * ») ne font pas partie du titre, les lignes vides sautent.
 *
 * Un titre trop long est coupé avec « … » : le serveur refuserait toute la liste
 * pour une seule ligne de plus de 120 caractères.
 */
export function splitTaskLines(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim().replace(/^[-•*]\s*/, ""))
    .filter((line) => line.length > 0)
    .map((line) => (line.length > TASK_TITLE_MAX ? `${line.slice(0, TASK_TITLE_MAX - 1)}…` : line));
}

/**
 * Les titres que prend une ligne quand on y colle `pasted` à la place du texte
 * sélectionné `[start, end[` : la première ligne se joint à ce qui précède le
 * curseur, la dernière à ce qui le suit, celles du milieu deviennent des
 * lignes à part (comme Notion et Apple Notes).
 */
export function pasteIntoTitle(
  title: string,
  start: number,
  end: number,
  pasted: readonly string[],
): string[] {
  const before = title.slice(0, Math.min(start, end));
  const after = title.slice(Math.max(start, end));
  const titles = [...pasted];
  titles[0] = `${before}${titles[0] ?? ""}`;
  const last = titles.length - 1;
  titles[last] = `${titles[last] ?? ""}${after}`;
  return titles;
}
