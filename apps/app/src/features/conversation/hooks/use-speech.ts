import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import * as Speech from "expo-speech";
import { splitForSpeech, type Language } from "@jc/domain";
import { api } from "@/shared/lib/api";
import { markdownToSpeech } from "@/shared/lib/markdown";
import { useProfile } from "@/shared/hooks/use-profile";

/**
 * Meilleure voix disponible sur l'appareil pour chaque langue, résolue une fois
 * que le système a répondu puis partagée entre tous les appels : la liste des
 * voix ne change pas en cours de session.
 *
 * Une voix « Enhanced » — quand le système en propose une, surtout sur iOS —
 * sonne nettement moins robotique que la voix « Default » prise sans
 * précision. `null` laisse le système choisir lui-même, en dernier recours.
 */
const voices = new Map<Language, Promise<string | null>>();

/**
 * Consigne un échec de synthèse.
 *
 * Aucun de ces échecs ne vaut d'interrompre l'utilisateur par un message : il
 * n'a rien demandé d'autre que d'écouter une réponse, et la lecture s'arrête
 * d'elle-même. Ils ne doivent pas pour autant disparaître sans trace.
 */
function warnSpeechFailure(context: string, error: unknown): void {
  console.warn(`${context} :`, error instanceof Error ? error.message : "raison inconnue");
}

/**
 * Lecture en cours avec la voix du serveur, sur le web : un seul lecteur à la fois, comme pour la
 * voix du système. `cancel` coupe le son et la récupération du morceau suivant.
 */
let serverPlayback: { cancel: () => void } | null = null;

/** Coupe la lecture en cours, quelle que soit la voix. */
function stopSpeech(): void {
  serverPlayback?.cancel();
  serverPlayback = null;
  Speech.stop().catch((error: unknown) =>
    warnSpeechFailure("Arrêt de la lecture impossible", error),
  );
}

/** La voix du serveur ne sert que sur le web : le mobile n'a pas encore de lecteur audio embarqué. */
const SERVER_VOICE_AVAILABLE = Platform.OS === "web" && typeof Audio !== "undefined";

/**
 * Lit un texte morceau par morceau avec la voix du serveur : le premier part sans attendre la
 * synthèse du reste, et le suivant est demandé pendant qu'on écoute le précédent.
 *
 * Rend `false` si le tout premier morceau n'a pas pu être obtenu — l'appelant retombe alors sur la
 * voix du système plutôt que de rester muet. Un échec plus tard arrête la lecture sans bruit.
 */
async function playWithServerVoice(text: string, onEnd: () => void): Promise<boolean> {
  const chunks = splitForSpeech(text);
  if (chunks.length === 0) return false;

  const controller = new AbortController();
  let current: HTMLAudioElement | null = null;
  let cancelled = false;
  const playback = {
    cancel: () => {
      cancelled = true;
      controller.abort();
      current?.pause();
    },
  };

  const fetchChunk = (index: number): Promise<string> =>
    api.speech
      .synthesize(chunks[index] ?? "", controller.signal)
      .then((blob) => URL.createObjectURL(blob));

  let next: Promise<string>;
  try {
    next = fetchChunk(0);
    await next;
  } catch (error) {
    if (!cancelled) warnSpeechFailure("Voix du serveur indisponible", error);
    return false;
  }
  if (cancelled) return true;
  serverPlayback = playback;

  void (async () => {
    try {
      for (let index = 0; index < chunks.length && !cancelled; index += 1) {
        const url = await next;
        // Le suivant se prépare pendant la lecture de celui-ci.
        if (index + 1 < chunks.length) next = fetchChunk(index + 1);
        // Un échec du morceau suivant ne doit pas rester une promesse rejetée non lue.
        next.catch(() => undefined);
        await new Promise<void>((resolve, reject) => {
          const audio = new Audio(url);
          current = audio;
          audio.onended = () => resolve();
          audio.onpause = () => resolve();
          audio.onerror = () => reject(new Error("Lecture audio impossible."));
          audio.play().catch(reject);
        }).finally(() => URL.revokeObjectURL(url));
      }
    } catch (error) {
      if (!cancelled) warnSpeechFailure("Lecture de la voix du serveur interrompue", error);
    } finally {
      if (serverPlayback === playback) serverPlayback = null;
      if (!cancelled) onEnd();
    }
  })();

  return true;
}

/** Code de langue du système de synthèse pour chaque langue de l'assistant. */
const SPEECH_LOCALES: Record<Language, string> = {
  fr: "fr-FR",
  en: "en-US",
  es: "es-ES",
  de: "de-DE",
  it: "it-IT",
  pt: "pt-PT",
};

/**
 * Meilleure voix du système pour la langue choisie. Une voix par langue est
 * retenue : changer de langue dans les réglages change la voix à la lecture
 * suivante, sans rechargement.
 */
function bestVoice(language: Language): Promise<string | null> {
  const cached = voices.get(language);
  if (cached) return cached;

  const resolving = Speech.getAvailableVoicesAsync()
    .then((available) => {
      // Sur web, `speechSynthesis.getVoices()` rend une liste vide tant que le
      // navigateur n'a pas fini de charger ses voix — un état transitoire, pas
      // une réponse. La retenir condamnerait toute la session à la voix par
      // défaut du navigateur, souvent anglaise ; on laisse donc le prochain
      // appel réinterroger le système.
      if (available.length === 0) {
        voices.delete(language);
        return null;
      }

      const matching = available.filter((voice) =>
        voice.language.toLowerCase().startsWith(language),
      );
      if (matching.length === 0) return null;

      const score = (voice: Speech.Voice) =>
        (voice.language.toLowerCase() === SPEECH_LOCALES[language].toLowerCase() ? 2 : 0) +
        (voice.quality === Speech.VoiceQuality.Enhanced ? 1 : 0);

      return [...matching].sort((a, b) => score(b) - score(a))[0]?.identifier ?? null;
    })
    .catch((error: unknown) => {
      warnSpeechFailure("Voix du système illisibles", error);
      voices.delete(language);
      return null;
    });

  voices.set(language, resolving);
  return resolving;
}

/**
 * Lecture à voix haute d'une réponse de l'assistant (§12.3, A.12).
 *
 * Un seul message se lit à la fois : démarrer une lecture coupe la précédente,
 * comme le ferait n'importe quel lecteur audio, plutôt que de les empiler en
 * file d'attente — ce que fait `Speech.speak()` par défaut.
 */
export function useSpeech() {
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  // Lu depuis les callbacks de `expo-speech`, qui ferment sur sa valeur au
  // moment de l'appel à `speak` — l'état React, lui, y serait périmé.
  const speakingIdRef = useRef<string | null>(null);

  useEffect(() => {
    // Le fil peut être démonté en cours de lecture (changement de
    // conversation, navigation) : la voix continuerait sinon seule.
    return () => {
      stopSpeech();
    };
  }, []);

  const language = useProfile().data?.preferences.language ?? "fr";
  const toggle = useCallback(
    (messageId: string, content: string) => {
      if (speakingIdRef.current === messageId) {
        // Peut couper une lecture qui n'a pas encore démarré : `bestFrenchVoice`
        // résout de façon asynchrone, et un stop dans cette fenêtre ne doit pas
        // laisser la lecture partir malgré tout une fois la voix connue.
        speakingIdRef.current = null;
        setSpeakingId(null);
        stopSpeech();
        return;
      }

      // Interrompt la lecture en cours plutôt que de mettre celle-ci en file :
      // son callback `onStopped` arrive après coup, une fois l'id courant déjà
      // celui de la nouvelle lecture — `finish` l'ignore pour cette raison.
      const finish = (finishedId: string) => {
        if (speakingIdRef.current !== finishedId) return;
        speakingIdRef.current = null;
        setSpeakingId(null);
      };

      stopSpeech();
      speakingIdRef.current = messageId;
      setSpeakingId(messageId);

      const text = markdownToSpeech(content);
      const speakWithSystemVoice = () =>
        bestVoice(language).then((voice) => {
          // Un stop ou un autre message a pu passer devant pendant la résolution.
          if (speakingIdRef.current !== messageId) return;
          Speech.speak(text, {
            language: SPEECH_LOCALES[language],
            voice: voice ?? undefined,
            onDone: () => finish(messageId),
            onStopped: () => finish(messageId),
            onError: (error) => {
              warnSpeechFailure("Lecture impossible", error);
              finish(messageId);
            },
          });
        });

      // La voix du serveur est la voix de Jean-Claude (choix de Yann, 7 décembre) ; celle du
      // système reste le filet quand le serveur ne répond pas, et la voix du mobile.
      if (!SERVER_VOICE_AVAILABLE || language !== "fr") {
        void speakWithSystemVoice();
        return;
      }
      void playWithServerVoice(text, () => finish(messageId)).then((played) => {
        if (!played && speakingIdRef.current === messageId) void speakWithSystemVoice();
      });
    },
    [language],
  );

  return { speakingId, toggle };
}
