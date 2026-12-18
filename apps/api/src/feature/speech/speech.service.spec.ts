import {
  SPEECH_MODEL,
  SPEECH_VOICE,
  SpeechService,
  type SpeechSynthesizer,
} from "./speech.service.js";

function makeSynthesizer(overrides: Partial<SpeechSynthesizer> = {}): SpeechSynthesizer {
  return {
    synthesize: jest.fn().mockResolvedValue(new Uint8Array([1, 2, 3])),
    ...overrides,
  };
}

describe("SpeechService", () => {
  beforeEach(() => {
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  it("lit le texte avec la voix choisie", async () => {
    const synthesizer = makeSynthesizer();

    const audio = await new SpeechService(synthesizer).speak("Bonjour Camille.");

    expect(audio).toEqual(new Uint8Array([1, 2, 3]));
    expect(synthesizer.synthesize).toHaveBeenCalledWith({
      model: SPEECH_MODEL,
      voice: SPEECH_VOICE,
      text: "Bonjour Camille.",
    });
  });

  it("lit avec la voix demandée quand l'écoute d'une voix précise est réclamée", async () => {
    const synthesizer = makeSynthesizer();

    await new SpeechService(synthesizer).speak("Bonjour.", "fr_marie_happy");

    expect(synthesizer.synthesize).toHaveBeenCalledWith({
      model: SPEECH_MODEL,
      voice: "fr_marie_happy",
      text: "Bonjour.",
    });
  });

  it("rend une erreur lisible quand le fournisseur échoue, sans citer le texte lu", async () => {
    const synthesizer = makeSynthesizer({
      synthesize: jest
        .fn()
        .mockRejectedValue(new Error("quota dépassé pour « mon secret médical »")),
    });

    const failure = await new SpeechService(synthesizer)
      .speak("mon secret médical")
      .catch((e) => e);

    expect(failure.status).toBe(502);
    expect(failure.message).toBe("La voix est indisponible pour le moment.");
    expect(failure.message).not.toContain("secret");
  });
});
