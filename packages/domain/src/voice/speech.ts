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

/**
 * Taille maximale du tout premier morceau : une phrase ou deux. La voix attend la synthèse de ce
 * morceau avant de démarrer ; à 500 caractères, la fenêtre vocale restait muette plusieurs
 * secondes (Yann, 13 décembre : « un très grand écart entre l'ouverture et la parole »).
 */
export const SPEECH_FIRST_CHUNK_MAX_CHARS = 150;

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
  // Le premier morceau est court pour que la voix démarre vite ; les suivants ont le temps d'être
  // synthétisés pendant qu'il se dit.
  const first = Math.min(SPEECH_FIRST_CHUNK_MAX_CHARS, max);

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

    for (const piece of cutLongSentence(sentence, chunks.length === 0 ? first : max)) {
      const limit = chunks.length === 0 ? first : max;
      if (current.length > 0 && current.length + 1 + piece.length > limit) flush();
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

/** Premier morceau d'une réponse lue en direct : court, pour que la voix démarre vite. */
export const SPEECH_FIRST_MIN_CHARS = 40;

/** Morceaux suivants : plus longs, pour éviter une voix hachée et des appels trop nombreux. */
export const SPEECH_NEXT_MIN_CHARS = 150;

/**
 * Jusqu'où lire d'une réponse qui arrive encore (demande de Yann, 7 décembre : « la voix se lance
 * seulement à la fin du texte, c'est trop long »).
 *
 * Rend la position, dans `text`, de la dernière fin de phrase atteinte, à condition qu'elle laisse
 * au moins `min` caractères à lire depuis `spoken` — sinon `spoken`, c'est-à-dire « pas encore ».
 * Une fin de phrase est un `. ! ? …` suivi d'un blanc, ou un saut de ligne : « 3.5 » ou « Dr.Dupont »
 * ne coupent pas. Le dernier signe d'un texte qui arrive encore n'est pas suivi d'un blanc, il
 * n'est donc pas pris : la phrase peut encore continuer (« 3. » avant « 5 »).
 */
export function speakablePrefixLength(text: string, spoken: number, min: number): number {
  let end = spoken;
  for (let index = spoken; index < text.length - 1; index += 1) {
    const char = text[index];
    const next = text[index + 1];
    const sentenceEnd =
      char !== undefined && ".!?…".includes(char) && next !== undefined && /\s/.test(next);
    const lineEnd = char === "\n";
    if ((sentenceEnd || lineEnd) && index + 1 - spoken >= min) end = index + 1;
  }
  return end;
}

/**
 * Prénoms des voix du système, par genre. Ni iOS, ni Android, ni les navigateurs ne disent le genre
 * d'une voix : seul son nom (« Amélie », « Thomas ») le laisse deviner.
 */
const FEMALE_VOICE_NAMES = [
  "amelie",
  "audrey",
  "aurelie",
  "celine",
  "denise",
  "eloise",
  "hortense",
  "julie",
  "lea",
  "marie",
  "sandy",
  "shelley",
  "sylvie",
  "virginie",
  "paulina",
  "flo",
  "female",
  "femme",
  "woman",
];
const MALE_VOICE_NAMES = [
  "thomas",
  "daniel",
  "henri",
  "paul",
  "antoine",
  "nicolas",
  "mathieu",
  "eddy",
  "reed",
  "rocko",
  "grandpa",
  "fred",
  "claude",
  "male",
  "homme",
  "man",
];

/**
 * Rang d'une voix du système selon son nom : +1 pour une voix de femme, −1 pour une voix d'homme,
 * 0 quand le nom ne dit rien. Jean-Claude parle toujours d'une voix de femme (Yann, 17 décembre) :
 * la voix du système, filet de la voix du serveur et voix du mobile, était parfois une voix d'homme.
 */
export function voiceGenderRank(name: string): -1 | 0 | 1 {
  const words = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z]+/);
  if (words.some((word) => MALE_VOICE_NAMES.includes(word))) return -1;
  if (words.some((word) => FEMALE_VOICE_NAMES.includes(word))) return 1;
  return 0;
}

/** Voix en service pour toute la lecture à voix haute : une seule, partout (Yann, 18 décembre). */
export const DEFAULT_SPEECH_VOICE = "fr_marie_neutral";

/** Phrase d'essai du banc d'écoute des voix. */
export const SPEECH_PREVIEW_SENTENCE =
  "Bonjour, je suis ton assistant, qui puis-je faire pour toi ?";

/**
 * Voix françaises Voxtral proposées à l'écoute dans l'espace équipe. Les noms sont ceux des voix
 * prédéfinies du fournisseur, non vérifiés un à un : une voix absente rend une erreur à l'écoute,
 * sans conséquence. La voix en service reste `DEFAULT_SPEECH_VOICE`.
 */
export const SPEECH_VOICE_CHOICES = [
  { id: "fr_marie_neutral", label: "Marie, neutre" },
  { id: "fr_marie_happy", label: "Marie, joyeuse" },
  { id: "fr_marie_curious", label: "Marie, curieuse" },
  { id: "fr_marie_excited", label: "Marie, enthousiaste" },
  { id: "fr_marie_sad", label: "Marie, posée" },
] as const;

export const speechPreviewRequestSchema = z.object({
  text: z.string().trim().min(1, "Rien à lire.").max(SPEECH_CHUNK_MAX_CHARS, "Texte trop long."),
  voice: z.enum(SPEECH_VOICE_CHOICES.map((choice) => choice.id) as [string, ...string[]]),
});

export type SpeechPreviewRequest = z.infer<typeof speechPreviewRequestSchema>;
