import {
  SPEECH_CHUNK_MAX_CHARS,
  speakablePrefixLength,
  speechRequestSchema,
  SPEECH_PREVIEW_SENTENCE,
  SPEECH_VOICE_CHOICES,
  DEFAULT_SPEECH_VOICE,
  splitForSpeech,
  voiceGenderRank,
} from "./speech";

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

  it("garde le premier morceau court pour que la voix démarre vite, les suivants sont plus longs", () => {
    const sentence = (n: number) => `Phrase numéro ${n} un peu longue pour remplir la place. `;
    const chunks = splitForSpeech(Array.from({ length: 30 }, (_, n) => sentence(n)).join(""));
    expect(chunks[0]?.length).toBeLessThanOrEqual(150);
    expect(chunks[1]?.length).toBeGreaterThan(300);
    expect(chunks.every((chunk) => chunk.length <= 500)).toBe(true);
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

describe("speakablePrefixLength", () => {
  it("n'a rien à lire tant qu'aucune phrase n'est finie", () => {
    expect(speakablePrefixLength("Bonjour Camille, voici ta journée", 0, 10)).toBe(0);
  });

  it("lit la première phrase dès qu'elle est finie et suivie d'un blanc", () => {
    const text = "Bonjour Camille, voici ta journée. Tu as";
    expect(speakablePrefixLength(text, 0, 10)).toBe("Bonjour Camille, voici ta journée.".length);
  });

  it("ne prend pas un point final qui n'est pas encore suivi de rien : la phrase peut continuer", () => {
    expect(speakablePrefixLength("Bonjour Camille, voici ta journée.", 0, 10)).toBe(0);
  });

  it("ne coupe pas un nombre décimal ni une abréviation collée", () => {
    expect(
      speakablePrefixLength("Il fait 3.5 degrés ce matin et c'est le Dr.Dupont qui", 0, 10),
    ).toBe(0);
  });

  it("coupe à un saut de ligne, comme entre deux éléments d'une liste", () => {
    expect(speakablePrefixLength("- acheter du pain\n- appeler Martin", 0, 10)).toBe(
      "- acheter du pain\n".length,
    );
  });

  it("attend d'avoir assez à lire avant de rendre un court morceau", () => {
    expect(speakablePrefixLength("Oui. Bien sûr. Je m'en occupe.  ", 0, 40)).toBe(0);
  });

  it("prend la dernière fin de phrase atteinte, pas la première", () => {
    const text = "Une phrase assez longue pour passer. Une autre phrase assez longue. Et la fin";
    expect(speakablePrefixLength(text, 0, 20)).toBe(
      "Une phrase assez longue pour passer. Une autre phrase assez longue.".length,
    );
  });

  it("compte la longueur depuis ce qui a déjà été lu", () => {
    const text = "Première phrase terminée. Seconde phrase longue assez. Reste";
    const spoken = "Première phrase terminée.".length;
    expect(speakablePrefixLength(text, spoken, 20)).toBe(
      "Première phrase terminée. Seconde phrase longue assez.".length,
    );
    expect(speakablePrefixLength(text, spoken, 80)).toBe(spoken);
  });
});

describe("voiceGenderRank", () => {
  it("reconnaît des voix de femme, accents et casse compris", () => {
    expect(voiceGenderRank("Amélie")).toBe(1);
    expect(voiceGenderRank("Microsoft Hortense - French (France)")).toBe(1);
    expect(voiceGenderRank("AUDREY")).toBe(1);
  });

  it("reconnaît des voix d'homme", () => {
    expect(voiceGenderRank("Thomas")).toBe(-1);
    expect(voiceGenderRank("Microsoft Paul - French (France)")).toBe(-1);
  });

  it("ne tranche pas quand le nom ne dit rien", () => {
    expect(voiceGenderRank("Google français")).toBe(0);
    expect(voiceGenderRank("")).toBe(0);
  });

  it("ne confond pas un nom d'homme avec un nom de femme qui le contient", () => {
    // « Paulina » est une voix de femme, pas « Paul ».
    expect(voiceGenderRank("Paulina")).toBe(1);
  });
});

describe("voix à l'écoute", () => {
  it("la voix en service figure parmi les voix proposées à l'écoute", () => {
    expect(SPEECH_VOICE_CHOICES.some((choice) => choice.id === DEFAULT_SPEECH_VOICE)).toBe(true);
  });

  it("refuse une voix qui n'est pas proposée, accepte les autres et l'absence de voix", () => {
    expect(speechRequestSchema.safeParse({ text: "Bonjour", voice: "inconnue" }).success).toBe(
      false,
    );
    expect(
      speechRequestSchema.safeParse({ text: "Bonjour", voice: "fr_marie_neutral" }).success,
    ).toBe(true);
    expect(speechRequestSchema.safeParse({ text: "Bonjour" }).success).toBe(true);
  });

  it("la phrase d'essai est celle de Yann", () => {
    expect(SPEECH_PREVIEW_SENTENCE).toBe(
      "Bonjour, Je suis ton assistant, que puis je faire pour toi ?",
    );
  });
});
