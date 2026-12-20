import { describePrompt, describeTurn } from "./turn-timing.js";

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
      "Tour complet : avant le modèle 3.0 s, premier appel 0.8 s, second appel —, après 1.2 s, total 5.0 s, outils : aucun, modèle demandé par défaut, répondu —.",
    );
  });

  it("compte le second appel à part et ne le range pas dans « après »", () => {
    const line = describeTurn({ ...base, secondCallMs: 1_500, endedAt: 7_500, tools: ["name_x"] });

    expect(line).toContain("second appel 1.5 s");
    expect(line).toContain("après 1.2 s");
    expect(line).toContain("outils : name_x");
  });

  it("nomme tous les outils appelés", () => {
    expect(describeTurn({ ...base, tools: ["a", "b"] })).toContain("outils : a, b,");
  });

  it("dit le modèle demandé et celui qui a répondu, pour repérer un repli", () => {
    const line = describeTurn({
      ...base,
      requestedModel: "mistral/mistral-5-flash",
      usedModel: "mistral/ministral-14b",
    });

    expect(line).toContain(
      "modèle demandé mistral/mistral-5-flash, répondu mistral/ministral-14b.",
    );
  });

  it("ne rend jamais une durée négative", () => {
    expect(describeTurn({ ...base, endedAt: 4_000 })).toContain("après 0.0 s");
  });
});

describe("describePrompt", () => {
  it("donne la taille du système, des outils et du fil", () => {
    const line = describePrompt({
      system: "abcd",
      messages: [{ content: "bonjour" }, { content: "salut" }],
      tools: [{ name: "suggest_task_list" }],
    });

    expect(line).toContain("système 4 car.");
    expect(line).toContain("(1 : suggest_task_list)");
    expect(line).toContain("fil 12 car. (2 messages)");
  });

  it("dit « aucun » quand le tour n'expose pas d'outil", () => {
    const line = describePrompt({ messages: [{ content: "x" }], tools: [] });

    expect(line).toContain("(0 : aucun)");
    expect(line).toContain("système 0 car.");
    expect(line).toContain("(1 message)");
  });

  it("compte un message à contenu multiple sans planter", () => {
    const line = describePrompt({
      messages: [{ content: [{ type: "text", text: "a" }] }],
    });

    expect(line).toContain("fil ");
  });
});
