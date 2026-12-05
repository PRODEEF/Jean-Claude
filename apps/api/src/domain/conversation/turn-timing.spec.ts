import { describeTurn } from "./turn-timing.js";

describe("describeTurn", () => {
  const base = {
    startedAt: 1_000,
    modelStartedAt: 4_000,
    firstCallEndedAt: 4_800,
    secondCallMs: 0,
    endedAt: 6_000,
    tools: [],
  };

  it("découpe le tour : avant le modèle, premier appel, après, total", () => {
    expect(describeTurn(base)).toBe(
      "Tour complet : avant le modèle 3.0 s, premier appel 0.8 s, second appel —, après 1.2 s, total 5.0 s, outils : aucun.",
    );
  });

  it("compte le second appel à part et ne le range pas dans « après »", () => {
    const line = describeTurn({ ...base, secondCallMs: 1_500, endedAt: 7_500, tools: ["name_x"] });

    expect(line).toContain("second appel 1.5 s");
    expect(line).toContain("après 1.2 s");
    expect(line).toContain("outils : name_x");
  });

  it("nomme tous les outils appelés", () => {
    expect(describeTurn({ ...base, tools: ["a", "b"] })).toContain("outils : a, b.");
  });

  it("ne rend jamais une durée négative", () => {
    expect(describeTurn({ ...base, endedAt: 4_000 })).toContain("après 0.0 s");
  });
});
