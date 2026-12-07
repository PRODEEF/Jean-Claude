import { z } from "zod";

/**
 * Lecture à voix haute avec une voix du serveur (Microsoft MAI Voice, choisie par Yann le 7 décembre
 * à l'écoute du banc d'essai, « en attendant mieux »).
 *
 * Une réponse est lue par morceaux : le premier part vite au lieu d'attendre la synthèse de toute la
 * réponse, et chaque appel au fournisseur reste borné.
 */

/** Taille maximale d'un morceau : environ quinze secondes de voix, une à deux secondes de synthèse. */
export const SPEECH_CHUNK_MAX_CHARS = 500;

/** Au-delà, le reste n'est pas lu : une longue réponse coûterait plusieurs centimes à chaque écoute. */
export const SPEECH_TOTAL_MAX_CHARS = 3_000;

export const speechRequestSchema = z.object({
  text: z.string().trim().min(1, "Rien à lire.").max(SPEECH_CHUNK_MAX_CHARS, "Texte trop long."),
});

export type SpeechRequest = z.infer<typeof speechRequestSchema>;

/** Une phrase, ponctuation finale et guillemets fermants compris. */
const SENTENCE = /[^.!?…]+[.!?…]+["»)]*\s*|[^.!?…]+$/g;

/**
 * Découpe un texte en morceaux à lire, coupés entre deux phrases quand c'est possible.
 *
 * Le texte est tronqué à `total` caractères, à la fin d'une phrase si une phrase tient dans la
 * limite. Une phrase plus longue qu'un morceau est coupée entre deux mots.
 */
export function splitForSpeech(
  source: string,
  max: number = SPEECH_CHUNK_MAX_CHARS,
  total: number = SPEECH_TOTAL_MAX_CHARS,
): string[] {
  const text = source.replace(/\s+/g, " ").trim();
  if (text.length === 0) return [];

  const sentences = (text.match(SENTENCE) ?? [text]).map((sentence) => sentence.trim());

  const chunks: string[] = [];
  let current = "";
  let used = 0;

  const flush = (): void => {
    if (current.length > 0) chunks.push(current);
    current = "";
  };

  for (const sentence of sentences) {
    if (sentence.length === 0) continue;
    if (used + sentence.length > total) break;
    used += sentence.length + 1;

    for (const piece of cutLongSentence(sentence, max)) {
      if (current.length > 0 && current.length + 1 + piece.length > max) flush();
      current = current.length > 0 ? `${current} ${piece}` : piece;
    }
  }
  flush();

  return chunks;
}

function cutLongSentence(sentence: string, max: number): string[] {
  if (sentence.length <= max) return [sentence];

  const pieces: string[] = [];
  let rest = sentence;
  while (rest.length > max) {
    const space = rest.lastIndexOf(" ", max);
    // Un mot plus long que le morceau : coupé net, mieux que de ne rien lire.
    const cut = space > 0 ? space : max;
    pieces.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest.length > 0) pieces.push(rest);
  return pieces;
}
