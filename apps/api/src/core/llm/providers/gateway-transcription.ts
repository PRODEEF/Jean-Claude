import { createGateway } from "ai";
import { config } from "../../config.js";

const gateway = createGateway({ apiKey: config.aiGatewayApiKey });

/** Au-delà, un segment est perdu : la route répond avant la limite de la fonction. */
const TRANSCRIPTION_TIMEOUT_MS = 50_000;

/**
 * Transcrit un fichier audio avec un modèle de transcription du Gateway.
 *
 * Dans `providers/` parce que c'est le seul endroit autorisé à importer le SDK (§5.1). L'audio n'est
 * ni gardé ni journalisé : il passe de la requête au fournisseur et s'arrête là.
 *
 * Le modèle est appelé directement plutôt que par `transcribe()` : celui-ci devine le format d'après
 * les premiers octets, ne reconnaît pas le WebM d'un navigateur comme audio, et l'étiquette alors
 * « audio/wav ». Mistral rejette ce faux WAV en 0,2 s, sans rien facturer (journaux du Gateway,
 * 29 décembre). Le format réel est donc transmis tel que le navigateur l'a déclaré.
 */
export async function transcribeAudio(request: {
  model: string;
  audio: Uint8Array;
  mediaType: string;
}): Promise<string> {
  const result = await gateway.transcriptionModel(request.model).doGenerate({
    audio: request.audio,
    mediaType: request.mediaType,
    abortSignal: AbortSignal.timeout(TRANSCRIPTION_TIMEOUT_MS),
  });
  return result.text;
}
