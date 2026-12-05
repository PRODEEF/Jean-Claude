/**
 * Calculs du banc d'essai des modèles (`scripts/bench-models.ts`) : médiane, p95, tableau.
 *
 * Isolés du script pour être testés : un banc d'essai qui se trompe de médiane ferait
 * choisir le mauvais modèle.
 */

/** Un appel mesuré. `null` quand la mesure n'existe pas (appel échoué avant le premier mot). */
export type BenchRun = {
  model: string;
  /** Du départ de l'appel au premier mot ou au début d'un appel d'outil. */
  firstMs: number | null;
  /** Du départ de l'appel à sa fin. */
  totalMs: number | null;
  inputTokens: number;
  /** Le message devait déclencher cet outil ; `null` quand il ne devait en déclencher aucun. */
  expectedTool: string | null;
  toolNames: string[];
  error: string | null;
};

export type BenchSummary = {
  model: string;
  runs: number;
  failures: number;
  firstMedianMs: number | null;
  firstP95Ms: number | null;
  totalMedianMs: number | null;
  inputTokens: number;
  /** Part des appels « qui devaient proposer » où l'outil attendu a bien été appelé ; `null` sans cas. */
  toolRate: number | null;
};

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const low = sorted[middle - 1] ?? 0;
  const high = sorted[middle] ?? 0;
  return sorted.length % 2 === 0 ? Math.round((low + high) / 2) : high;
}

/** Rang le plus proche : sur peu de mesures, le p95 est la plus lente, sans lissage trompeur. */
export function percentile(values: readonly number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.min(sorted.length, Math.max(1, Math.ceil((p / 100) * sorted.length)));
  return sorted[rank - 1] ?? null;
}

const present = (values: (number | null)[]): number[] =>
  values.filter((value): value is number => value !== null);

export function summarize(runs: readonly BenchRun[]): BenchSummary[] {
  const models = [...new Set(runs.map((run) => run.model))];

  return models.map((model) => {
    const mine = runs.filter((run) => run.model === model);
    const ok = mine.filter((run) => run.error === null);
    const expecting = ok.filter((run) => run.expectedTool !== null);
    const called = expecting.filter((run) => run.toolNames.includes(run.expectedTool ?? ""));
    const tokens = ok.map((run) => run.inputTokens).filter((n) => n > 0);

    return {
      model,
      runs: mine.length,
      failures: mine.length - ok.length,
      firstMedianMs: median(present(ok.map((run) => run.firstMs))),
      firstP95Ms: percentile(present(ok.map((run) => run.firstMs)), 95),
      totalMedianMs: median(present(ok.map((run) => run.totalMs))),
      inputTokens: median(tokens) ?? 0,
      toolRate: expecting.length === 0 ? null : called.length / expecting.length,
    };
  });
}

const ms = (value: number | null) => (value === null ? "—" : `${value} ms`);

/** Le tableau, du plus rapide au premier mot au plus lent ; les modèles sans mesure en dernier. */
export function formatTable(summaries: readonly BenchSummary[]): string {
  const rows = [...summaries].sort(
    (a, b) => (a.firstMedianMs ?? Infinity) - (b.firstMedianMs ?? Infinity),
  );
  const header = [
    "modèle",
    "1er mot (méd.)",
    "1er mot (p95)",
    "total (méd.)",
    "jetons",
    "outil appelé",
    "échecs",
  ];
  const lines = rows.map((row) => [
    row.model,
    ms(row.firstMedianMs),
    ms(row.firstP95Ms),
    ms(row.totalMedianMs),
    String(row.inputTokens),
    row.toolRate === null ? "—" : `${Math.round(row.toolRate * 100)} %`,
    `${row.failures}/${row.runs}`,
  ]);
  const widths = header.map((title, i) =>
    Math.max(title.length, ...lines.map((l) => (l[i] ?? "").length)),
  );
  const render = (cells: string[]) =>
    cells.map((cell, i) => cell.padEnd(widths[i] ?? 0)).join("  ");

  return [render(header), render(widths.map((w) => "-".repeat(w))), ...lines.map(render)].join(
    "\n",
  );
}
