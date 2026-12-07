import { SPEECH_CHUNK_MAX_CHARS, speechRequestSchema, splitForSpeech } from "./speech";

describe("splitForSpeech", () => {
  it("ne rend rien pour un texte vide ou fait d'espaces", () => {
    expect(splitForSpeech("")).toEqual([]);
    expect(splitForSpeech("  \n ")).toEqual([]);
  });

  it("garde un texte court en un seul morceau", () => {
    expect(splitForSpeech("Bonjour Camille. Tout va bien !")).toEqual([
      "Bonjour Camille. Tout va bien !",
    ]);
  });

  it("coupe entre deux phrases quand le texte dépasse la taille d'un morceau", () => {
    const chunks = splitForSpeech("Première phrase ici. Deuxième phrase là. Troisième.", 25);
    expect(chunks).toEqual(["Première phrase ici.", "Deuxième phrase là.", "Troisième."]);
  });

  it("regroupe les phrases courtes dans un même morceau", () => {
    expect(splitForSpeech("Un. Deux. Trois. Quatre.", 16)).toEqual(["Un. Deux. Trois.", "Quatre."]);
  });

  it("coupe entre deux mots une phrase plus longue qu'un morceau", () => {
    const chunks = splitForSpeech("un deux trois quatre cinq six sept huit", 15);
    expect(chunks.every((chunk) => chunk.length <= 15)).toBe(true);
    expect(chunks.join(" ")).toBe("un deux trois quatre cinq six sept huit");
  });

  it("coupe net un mot plus long qu'un morceau", () => {
    expect(splitForSpeech("abcdefghij", 4)).toEqual(["abcd", "efgh", "ij"]);
  });

  it("ne lit pas au-delà du total, en s'arrêtant à une fin de phrase", () => {
    const chunks = splitForSpeech("Une phrase. Une autre phrase. Encore une.", 100, 25);
    expect(chunks).toEqual(["Une phrase."]);
  });

  it("garde chaque morceau sous la limite par défaut", () => {
    const long = Array.from({ length: 80 }, (_, i) => `Phrase numéro ${i}.`).join(" ");
    const chunks = splitForSpeech(long);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= SPEECH_CHUNK_MAX_CHARS)).toBe(true);
  });
});

describe("speechRequestSchema", () => {
  it("refuse un texte vide", () => {
    expect(speechRequestSchema.safeParse({ text: "  " }).success).toBe(false);
  });

  it("refuse un texte plus long qu'un morceau", () => {
    expect(speechRequestSchema.safeParse({ text: "a".repeat(501) }).success).toBe(false);
  });

  it("accepte un morceau à la limite", () => {
    expect(speechRequestSchema.safeParse({ text: "a".repeat(500) }).success).toBe(true);
  });
});
