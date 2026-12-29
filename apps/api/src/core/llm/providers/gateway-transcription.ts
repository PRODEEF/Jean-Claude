import { createGateway, transcribe } from "ai";
import { config } from "../../config.js";

const gateway = createGateway({ apiKey: config.aiGatewayApiKey });

/** Au-delà, un segment est perdu : la route répond avant la limite de la fonction. */
const TRANSCRIPTION_TIMEOUT_MS = 50_000;

/**
 * Transcrit un fichier audio avec un modèle de transcription du Gateway.
 *
 * Dans `providers/` parce que c'est le seul endroit autorisé à importer le SDK (§5.1). L'audio n'est
 * ni gardé ni journalisé : il passe de la requête au fournisseur et s'arrête là.
 */
export async function transcribeAudio(request: {
  model: string;
  audio: Uint8Array;
}): Promise<string> {
  const result = await transcribe({
    model: gateway.transcriptionModel(request.model),
    audio: request.audio,
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(TRANSCRIPTION_TIMEOUT_MS),
  });
  return result.text;
}
