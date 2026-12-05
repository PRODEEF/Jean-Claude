/**
 * Mouvement de l'écran de voix : sous-titres mot à mot, niveau sonore simulé, onde.
 *
 * Fonctions pures, partagées par les quatre plateformes et testables sans écran. Le niveau est
 * simulé tant qu'aucune source audio ne le fournit (la lecture par la voix du système n'en donne
 * pas) ; quand elle existera, seule la source change, pas le dessin.
 */

/** Ce que fait la voix : rien, écoute l'utilisateur, réfléchit, parle. */
export type VoiceState = "idle" | "listening" | "thinking" | "speaking";

/** Au plus ce nombre de mots à la fois à l'écran : au-delà, le sous-titre se lit mal en parlant. */
export const SUBTITLE_MAX_WORDS = 5;

/** Un mot qui finit une phrase ou un membre de phrase : on y passe au sous-titre suivant. */
const BREAKS_AFTER = /[.,;:!?…]$/;

/** Découpe un texte en sous-titres courts, en coupant de préférence à la ponctuation. */
export function subtitleChunks(text: string, maxWords: number = SUBTITLE_MAX_WORDS): string[][] {
  const words = text.split(/\s+/).filter((word) => word.length > 0);
  const chunks: string[][] = [];
  let current: string[] = [];

  for (const word of words) {
    current.push(word);
    if (current.length >= maxWords || BREAKS_AFTER.test(word)) {
      chunks.push(current);
      current = [];
    }
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

/**
 * Le sous-titre à afficher quand la voix a dit `progress` (0 à 1) du texte : les mots du bloc
 * en cours, déjà prononcés, comme dans les sous-titres d'une vidéo. Vide avant le premier mot.
 */
export function subtitleAt(
  text: string,
  progress: number,
  maxWords: number = SUBTITLE_MAX_WORDS,
): string {
  const chunks = subtitleChunks(text, maxWords);
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  if (total === 0 || progress <= 0) return "";

  const spoken = Math.min(total, Math.max(1, Math.ceil(Math.min(1, progress) * total)));
  let seen = 0;
  for (const chunk of chunks) {
    if (spoken <= seen + chunk.length) return chunk.slice(0, spoken - seen).join(" ");
    seen += chunk.length;
  }
  return "";
}

/** Durée à laisser à la voix pour dire un texte, quand aucune horloge audio ne la donne. */
export function speakingDurationMs(text: string): number {
  // Environ 15 caractères par seconde en français parlé, avec un minimum pour un mot seul.
  return Math.max(900, Math.round((text.length / 15) * 1000));
}

/**
 * Niveau sonore simulé, entre 0 et 1, à l'instant `seconds`.
 *
 * Somme de sinus de fréquences sans rapport entre elles : l'œil y voit de la parole, pas un
 * rythme régulier. `speaking` module comme des syllabes, `listening` plus doucement, `thinking`
 * respire lentement, `idle` ne bouge presque pas.
 */
export function simulatedLevel(seconds: number, state: VoiceState): number {
  const wobble = (a: number, b: number, c: number) =>
    (Math.sin(seconds * a) + Math.sin(seconds * b + 1.3) + Math.sin(seconds * c + 2.1)) / 3;

  switch (state) {
    case "speaking":
      // |sin| pour les syllabes (jamais négatif), une enveloppe plus lente pour les mots.
      return clamp01(
        0.3 + 0.55 * Math.abs(wobble(9.1, 13.7, 5.3)) + 0.15 * Math.abs(Math.sin(seconds * 2.3)),
      );
    case "listening":
      return clamp01(0.2 + 0.4 * Math.abs(wobble(6.3, 9.9, 3.7)));
    case "thinking":
      return clamp01(0.18 + 0.12 * Math.sin(seconds * 2.4));
    case "idle":
      return 0.06;
  }
}

/**
 * Les ordonnées de l'onde, entre -1 et 1, de gauche à droite.
 *
 * Nulle aux deux extrémités (fenêtre en cloche) : l'onde s'efface sur les bords au lieu d'être
 * coupée net. L'amplitude suit `level`.
 */
export function waveformSamples(seconds: number, level: number, count: number): number[] {
  const n = Math.max(2, Math.floor(count));
  return Array.from({ length: n }, (_, i) => {
    const x = i / (n - 1);
    const window = Math.sin(Math.PI * x) ** 2;
    const carrier =
      Math.sin(x * 38 + seconds * 11) * 0.55 +
      Math.sin(x * 71 - seconds * 17 + 0.8) * 0.3 +
      Math.sin(x * 13 + seconds * 5 + 2.2) * 0.15;
    return clamp1(carrier * window * clamp01(level) * 1.6);
  });
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function clamp1(value: number): number {
  return Math.min(1, Math.max(-1, value));
}
