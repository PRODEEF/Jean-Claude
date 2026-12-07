import { createGateway, generateSpeech } from "ai";
import { config } from "../../config.js";

const gateway = createGateway({ apiKey: config.aiGatewayApiKey });

/** Au-delà, la voix est perdue : un banc d'écoute ne doit pas rester pendu sur un modèle muet. */
const SPEECH_TIMEOUT_MS = 60_000;

/**
 * Lit un texte à voix haute avec un modèle de synthèse du Gateway (mp3).
 *
 * Réservé au banc d'écoute des voix pour l'instant : ce fichier est dans `providers/` parce que
 * c'est le seul endroit autorisé à importer le SDK (§5.1).
 */
export async function synthesizeSpeech(request: {
  model: string;
  text: string;
  voice?: string | undefined;
  language?: string | undefined;
}): Promise<Uint8Array> {
  const result = await generateSpeech({
    model: gateway.speechModel(request.model),
    text: request.text,
    outputFormat: "mp3",
    ...(request.voice ? { voice: request.voice } : {}),
    ...(request.language ? { language: request.language } : {}),
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(SPEECH_TIMEOUT_MS),
  });
  return result.audio.uint8Array;
}
