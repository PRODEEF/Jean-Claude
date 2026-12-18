import { DEFAULT_SPEECH_VOICE } from "@jc/domain";
import { httpError } from "../../core/http.js";
import { logger } from "../../core/logger.js";

const SCOPE = "speech.service";

/**
 * Voix choisie par Yann le 7 décembre, à l'écoute du banc d'essai (`npm run bench:voices`) :
 * Mistral Voxtral, voix française « Marie ». Microsoft MAI Voice avait servi « en attendant mieux ».
 * Changer de voix revient à changer ces deux lignes.
 */
export const SPEECH_MODEL = "mistral/voxtral-mini-tts-3";
export const SPEECH_VOICE = DEFAULT_SPEECH_VOICE;

/** Ce que le service attend d'un moteur de synthèse : le fournisseur reste hors d'ici (§5.1). */
export interface SpeechSynthesizer {
  synthesize(request: { model: string; voice: string; text: string }): Promise<Uint8Array>;
}

export class SpeechService {
  constructor(private readonly synthesizer: SpeechSynthesizer) {}

  /** Le mp3 d'un texte. Le texte est déjà validé par la route (non vide, un seul morceau). */
  async speak(text: string, voice: string = SPEECH_VOICE): Promise<Uint8Array> {
    try {
      return await this.synthesizer.synthesize({ model: SPEECH_MODEL, voice, text });
    } catch (error) {
      // Le message brut d'un fournisseur peut citer le texte lu, donc une conversation : il ne
      // franchit pas la frontière. L'app retombe sur la voix du système.
      logger.warn(
        SCOPE,
        "Synthèse vocale en échec",
        error instanceof Error ? error.message : error,
      );
      throw httpError(502, "La voix est indisponible pour le moment.");
    }
  }
}
