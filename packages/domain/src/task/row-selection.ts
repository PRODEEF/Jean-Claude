/** Ce que la sélection de lignes d'une liste connaît d'une ligne. */
export type SelectableRow = { key: string; title: string; depth: 0 | 1 };

/**
 * Les clés des lignes entre `from` et `to`, bornes comprises, quel que soit le
 * sens du geste : glisser de bas en haut sélectionne les mêmes lignes.
 */
export function rangeKeys(rows: readonly SelectableRow[], from: string, to: string): string[] {
  const a = rows.findIndex((row) => row.key === from);
  const b = rows.findIndex((row) => row.key === to);
  if (a < 0 || b < 0) return [];
  return rows.slice(Math.min(a, b), Math.max(a, b) + 1).map((row) => row.key);
}

/**
 * La liste sans les lignes choisies.
 *
 * Une sous-tâche dont le parent a disparu sans elle remonterait sous la tâche
 * d'avant, ce qui change son sens ; elle devient tâche principale à la place.
 * Le tableau d'origine n'est pas modifié.
 */
export function removeRows<T extends SelectableRow>(
  rows: readonly T[],
  keys: ReadonlySet<string>,
): T[] {
  const result: T[] = [];
  let parentKept = true;
  for (const row of rows) {
    if (row.depth === 0) parentKept = !keys.has(row.key);
    if (keys.has(row.key)) continue;
    result.push(row.depth === 1 && !parentKept ? { ...row, depth: 0 } : row);
  }
  return result;
}

/**
 * Le texte à mettre dans le presse-papiers : une ligne par tâche, les
 * sous-tâches décalées de deux espaces. Collé dans une autre liste, il redonne
 * une tâche par ligne (`splitTaskLines`).
 */
export function rowsAsText(rows: readonly SelectableRow[], keys: ReadonlySet<string>): string {
  return rows
    .filter((row) => keys.has(row.key))
    .map((row) => `${row.depth === 1 ? "  " : ""}${row.title}`)
    .join("\n");
}
