import {
  simulatedLevel,
  speakingDurationMs,
  subtitleAt,
  subtitleChunks,
  waveformSamples,
} from "./hud";

describe("subtitleChunks", () => {
  it("coupe à la ponctuation, comme les sous-titres de la vidéo de référence", () => {
    expect(subtitleChunks("Monsieur, je constate que nous avons de la compagnie.")).toEqual([
      ["Monsieur,"],
      ["je", "constate", "que", "nous", "avons"],
      ["de", "la", "compagnie."],
    ]);
  });

  it("ne dépasse jamais le nombre de mots demandé", () => {
    const chunks = subtitleChunks("un deux trois quatre cinq six sept huit", 3);

    expect(Math.max(...chunks.map((chunk) => chunk.length))).toBe(3);
  });

  it("ne rend rien pour un texte vide", () => {
    expect(subtitleChunks("   ")).toEqual([]);
  });
});

describe("subtitleAt", () => {
  const text = "Monsieur, je constate que nous avons de la compagnie.";

  it("ne montre rien avant le premier mot", () => {
    expect(subtitleAt(text, 0)).toBe("");
  });

  it("montre le premier mot dès que la voix démarre", () => {
    expect(subtitleAt(text, 0.01)).toBe("Monsieur,");
  });

  it("révèle les mots du bloc en cours, un à un", () => {
    // 9 mots : « Monsieur, » puis « je constate que nous avons » puis « de la compagnie. ».
    expect(subtitleAt(text, 3 / 9)).toBe("je constate");
    expect(subtitleAt(text, 6 / 9)).toBe("je constate que nous avons");
  });

  it("repart sur un bloc neuf au changement de phrase", () => {
    expect(subtitleAt(text, 7 / 9)).toBe("de");
  });

  it("garde le dernier bloc entier quand la voix a fini", () => {
    expect(subtitleAt(text, 1)).toBe("de la compagnie.");
    expect(subtitleAt(text, 5)).toBe("de la compagnie.");
  });

  it("ne rend rien pour un texte vide", () => {
    expect(subtitleAt("", 0.5)).toBe("");
  });
});

describe("speakingDurationMs", () => {
  it("croît avec la longueur du texte", () => {
    expect(speakingDurationMs("x".repeat(150))).toBe(10_000);
  });

  it("garde un minimum pour un mot seul", () => {
    expect(speakingDurationMs("Oui")).toBe(900);
  });
});

describe("simulatedLevel", () => {
  it("reste entre 0 et 1, dans tous les états et à tout instant", () => {
    for (const state of ["idle", "listening", "thinking", "speaking"] as const) {
      for (let t = 0; t < 20; t += 0.137) {
        const level = simulatedLevel(t, state);
        expect(level).toBeGreaterThanOrEqual(0);
        expect(level).toBeLessThanOrEqual(1);
      }
    }
  });

  it("est plus fort quand la voix parle que quand elle attend", () => {
    const mean = (state: "idle" | "speaking") => {
      let sum = 0;
      for (let t = 0; t < 10; t += 0.05) sum += simulatedLevel(t, state);
      return sum / 200;
    };

    expect(mean("speaking")).toBeGreaterThan(mean("idle") * 4);
  });

  it("varie dans le temps quand la voix parle (sinon l'onde serait figée)", () => {
    const values = new Set(
      [0, 0.11, 0.23, 0.37, 0.5].map((t) => simulatedLevel(t, "speaking").toFixed(3)),
    );

    expect(values.size).toBeGreaterThan(3);
  });
});

describe("waveformSamples", () => {
  it("rend le nombre d'échantillons demandé", () => {
    expect(waveformSamples(1, 0.5, 64)).toHaveLength(64);
  });

  it("s'efface aux deux extrémités", () => {
    const samples = waveformSamples(2.3, 1, 64);

    expect(Math.abs(samples[0] ?? 1)).toBeLessThan(0.001);
    expect(Math.abs(samples[63] ?? 1)).toBeLessThan(0.001);
  });

  it("reste entre -1 et 1", () => {
    for (const sample of waveformSamples(5, 1, 128)) {
      expect(Math.abs(sample)).toBeLessThanOrEqual(1);
    }
  });

  it("est plate quand le niveau est nul", () => {
    expect(waveformSamples(3, 0, 32).every((sample) => sample === 0)).toBe(true);
  });
});
