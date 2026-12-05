import { formatTable, median, percentile, summarize, type BenchRun } from "./latency-stats.js";

function run(overrides: Partial<BenchRun> = {}): BenchRun {
  return {
    model: "a/modele",
    firstMs: 500,
    totalMs: 1500,
    inputTokens: 10_000,
    expectedTool: null,
    toolNames: [],
    error: null,
    ...overrides,
  };
}

describe("median", () => {
  it("rend la valeur du milieu", () => {
    expect(median([300, 100, 200])).toBe(200);
  });

  it("fait la moyenne des deux du milieu quand le nombre est pair", () => {
    expect(median([100, 300])).toBe(200);
  });

  it("ne rend rien sans mesure", () => {
    expect(median([])).toBeNull();
  });
});

describe("percentile", () => {
  it("rend la plus lente sur peu de mesures, sans lissage trompeur", () => {
    expect(percentile([400, 450, 480, 2_200], 95)).toBe(2_200);
  });

  it("rend la seule mesure quand il n'y en a qu'une", () => {
    expect(percentile([500], 95)).toBe(500);
  });

  it("ne rend rien sans mesure", () => {
    expect(percentile([], 95)).toBeNull();
  });
});

describe("summarize", () => {
  it("sépare les modèles et compte leurs échecs", () => {
    const summaries = summarize([
      run({ model: "a/rapide", firstMs: 300 }),
      run({ model: "a/rapide", firstMs: 500 }),
      run({ model: "b/lent", error: "Free tier" }),
    ]);

    const rapide = summaries.find((s) => s.model === "a/rapide");
    const lent = summaries.find((s) => s.model === "b/lent");
    expect(rapide).toMatchObject({ runs: 2, failures: 0, firstMedianMs: 400 });
    expect(lent).toMatchObject({ runs: 1, failures: 1, firstMedianMs: null });
  });

  it("mesure la part des fois où l'outil attendu a bien été appelé", () => {
    const summaries = summarize([
      run({ expectedTool: "suggest_task_list", toolNames: ["suggest_task_list"] }),
      run({ expectedTool: "suggest_task_list", toolNames: [] }),
      run({ expectedTool: null }),
    ]);

    expect(summaries[0]?.toolRate).toBe(0.5);
  });

  it("ne note pas l'outil quand aucun message n'en attendait", () => {
    expect(summarize([run()])[0]?.toolRate).toBeNull();
  });

  it("ne compte pas les appels échoués dans les durées", () => {
    const summaries = summarize([run({ firstMs: 400 }), run({ firstMs: null, error: "délai" })]);

    expect(summaries[0]).toMatchObject({ firstMedianMs: 400, failures: 1 });
  });
});

describe("formatTable", () => {
  it("classe du plus rapide au plus lent au premier mot", () => {
    const table = formatTable(
      summarize([
        run({ model: "a/lent", firstMs: 1_200 }),
        run({ model: "b/rapide", firstMs: 300 }),
      ]),
    );

    const lines = table.split("\n");
    expect(lines[2]).toContain("b/rapide");
    expect(lines[3]).toContain("a/lent");
  });

  it("met en dernier un modèle sans aucune mesure", () => {
    const table = formatTable(
      summarize([run({ model: "a/mort", firstMs: null, error: "refusé" }), run({ model: "b/ok" })]),
    );

    expect(table.split("\n")[3]).toContain("a/mort");
  });
});
