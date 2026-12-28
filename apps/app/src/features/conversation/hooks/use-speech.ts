import { useCallback, useRef, useState } from "react";
import { currentSpeechRate } from "@/shared/lib/speech-speed-setting";
import { Platform } from "react-native";
import * as Speech from "expo-speech";
import {
  forSpeech,
  SPEECH_FIRST_MIN_CHARS,
  SPEECH_NEXT_MIN_CHARS,
  SPEECH_TOTAL_MAX_CHARS,
  speakablePrefixLength,
  splitForSpeech,
  voiceGenderRank,
  type Language,
} from "@jc/domain";
import { api } from "@/shared/lib/api";
import { markdownToSpeech } from "@/shared/lib/markdown";
import { useProfile } from "@/shared/hooks/use-profile";
import { currentSpeechVoice } from "@/shared/lib/speech-voice-setting";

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
let serverPlayback: { cancel: () => void; progress: () => number | null } | null = null;

/**
 * Où en est la voix du serveur, de 0 à 1 : la part du texte déjà dite, mesurée sur le son
 * lui-même. `null` tant qu'aucun son ne joue (synthèse en cours, ou voix du système).
 *
 * C'est ce qui cale les sous-titres sur la voix : un rythme estimé depuis le clic partait avant le
 * son (il faut compter la synthèse) puis prenait de l'avance à chaque phrase (Yann, 10 décembre :
 * trois secondes de décalage).
 */
export function speechProgress(): number | null {
  return serverPlayback?.progress() ?? null;
}

/** La voix du serveur est à l'œuvre (son déjà en route ou synthèse en cours), par opposition à celle du système. */
export function serverSpeechActive(): boolean {
  return serverPlayback !== null;
}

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
 * Premier morceau d'un message, déjà demandé au serveur de voix : survoler le bouton de lecture
 * prend de l'avance sur le clic, et la voix part sans attendre la fabrication du son (Yann,
 * 13 décembre : « presque 3 secondes de décalage »). Gardé une minute, par texte de morceau.
 */
const prefetched = new Map<string, Promise<string>>();

/** Un son préparé n'est valable que pour la voix qui l'a produit. */
function prefetchKey(chunk: string): string {
  return `${currentSpeechVoice()}|${chunk}`;
}
const PREFETCH_MAX = 4;
const PREFETCH_TTL_MS = 60_000;

/**
 * Au plus deux fabrications de son à la fois. Un long message part en autant de morceaux, tous
 * demandés d'un coup : six requêtes en 0,2 s (journaux du 20 décembre) dépassaient la limite du
 * fournisseur de voix, et chaque échec en relançait une autre. Les morceaux suivants attendent
 * leur tour ; le premier, qui décide du délai avant la voix, passe aussitôt.
 */
const MAX_SYNTHESES = 2;
let running = 0;
const waiting: (() => void)[] = [];

async function withSlot<T>(task: () => Promise<T>): Promise<T> {
  if (running >= MAX_SYNTHESES) await new Promise<void>((resolve) => waiting.push(resolve));
  running += 1;
  try {
    return await task();
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
}

function synthesizeChunk(chunk: string, signal?: AbortSignal): Promise<string> {
  return withSlot(() => api.speech.synthesize(chunk, signal, currentSpeechVoice())).then(
    URL.createObjectURL,
  );
}

/** Le son d'un morceau : celui déjà préparé s'il y en a un, sinon une demande au serveur. */
function chunkAudio(chunk: string, signal: AbortSignal): Promise<string> {
  const key = prefetchKey(chunk);
  const ready = prefetched.get(key);
  // Une seule reprise : un à-coup du fournisseur ne doit pas changer de voix en cours de phrase.
  if (!ready) return synthesizeChunk(chunk, signal).catch(() => synthesizeChunk(chunk, signal));
  prefetched.delete(key);
  // La préparation a pu échouer à l'écart : on redemande, comme si elle n'avait pas eu lieu.
  return ready.catch(() => synthesizeChunk(chunk, signal));
}

function prefetchChunk(chunk: string): void {
  const key = prefetchKey(chunk);
  if (prefetched.has(key)) return;
  if (prefetched.size >= PREFETCH_MAX) {
    const oldest = prefetched.keys().next().value;
    if (oldest !== undefined) prefetched.delete(oldest);
  }
  const audio = synthesizeChunk(chunk);
  prefetched.set(key, audio);
  audio.catch(() => prefetched.delete(key));
  setTimeout(() => {
    // Jamais lu : le son est libéré, il ne servirait plus.
    if (prefetched.get(key) === audio) {
      prefetched.delete(key);
      audio.then(URL.revokeObjectURL).catch(() => undefined);
    }
  }, PREFETCH_TTL_MS);
}

/** Lecteur de la voix du serveur : on lui donne du texte au fil de l'eau, il le dit dans l'ordre. */
type ServerPlayer = {
  /** Ajoute du texte à dire ; la synthèse part tout de suite, la lecture suit l'ordre d'arrivée. */
  push: (text: string) => void;
  /** Plus rien à ajouter : la fin de la lecture déclenchera `onEnd`. */
  close: () => void;
  cancel: () => void;
  /** Part du texte déjà dite, d'après le son ; `null` tant qu'aucun son ne joue. */
  progress: () => number | null;
};

/**
 * Crée un lecteur qui dit le texte morceau par morceau (`splitForSpeech`) : le premier part sans
 * attendre la synthèse du reste, et les suivants sont demandés pendant qu'on écoute les précédents.
 *
 * `onUnavailable` est appelé si le tout premier morceau n'a pas pu être obtenu — l'appelant retombe
 * alors sur la voix du système plutôt que de rester muet. Un échec plus tard arrête la lecture sans
 * bruit.
 */
function createServerPlayer(callbacks: {
  onEnd: () => void;
  onUnavailable: () => void;
}): ServerPlayer {
  const controller = new AbortController();
  const queue: Promise<string>[] = [];
  /** Nombre de caractères de chaque morceau, dans l'ordre : de quoi mesurer l'avancement. */
  const lengths: number[] = [];
  let playing = -1;
  let current: HTMLAudioElement | null = null;
  let closed = false;
  let cancelled = false;
  let total = 0;
  let wake: (() => void) | null = null;

  const player: ServerPlayer = {
    push: (text) => {
      if (cancelled || closed) return;
      for (const chunk of splitForSpeech(text)) {
        // Borne de coût : le reste de la réponse n'est pas lu.
        if (total + chunk.length > SPEECH_TOTAL_MAX_CHARS) break;
        total += chunk.length;
        lengths.push(chunk.length);
        const url = chunkAudio(chunk, controller.signal);
        // Un échec est lu par la boucle de lecture, à son tour : pas de rejet non traité avant.
        url.catch(() => undefined);
        queue.push(url);
      }
      wake?.();
    },
    close: () => {
      closed = true;
      wake?.();
    },
    cancel: () => {
      cancelled = true;
      controller.abort();
      current?.pause();
      wake?.();
    },
    progress: () => {
      if (playing < 0 || total === 0) return null;
      const before = lengths.slice(0, playing).reduce((sum, length) => sum + length, 0);
      const audio = current;
      const duration = audio?.duration;
      const inside =
        audio && duration && Number.isFinite(duration) && duration > 0
          ? Math.min(1, audio.currentTime / duration)
          : 0;
      return Math.min(1, (before + (lengths[playing] ?? 0) * inside) / total);
    },
  };

  void (async () => {
    let unavailable = false;
    try {
      for (let index = 0; !cancelled;) {
        const pending = queue[index];
        if (pending === undefined) {
          if (closed) break;
          await new Promise<void>((resolve) => {
            wake = resolve;
          });
          wake = null;
          continue;
        }
        let url: string;
        try {
          url = await pending;
        } catch (error) {
          if (index === 0 && !cancelled) {
            warnSpeechFailure("Voix du serveur indisponible", error);
            unavailable = true;
          }
          throw error;
        }
        index += 1;
        if (cancelled) break;
        await new Promise<void>((resolve, reject) => {
          const audio = new Audio(url);
          // Plus vite ou plus lentement sans changer la hauteur de la voix (réglage de l'appareil).
          audio.playbackRate = currentSpeechRate();
          audio.preservesPitch = true;
          current = audio;
          // Le morceau en cours : à partir du moment où le son joue vraiment, pas de la demande.
          audio.onplaying = () => {
            playing = index - 1;
          };
          audio.onended = () => resolve();
          audio.onpause = () => resolve();
          audio.onerror = () => reject(new Error("Lecture audio impossible."));
          audio.play().catch(reject);
        }).finally(() => URL.revokeObjectURL(url));
      }
    } catch (error) {
      if (!cancelled && !unavailable) {
        warnSpeechFailure("Lecture de la voix du serveur interrompue", error);
      }
    } finally {
      if (serverPlayback === player) serverPlayback = null;
      if (!cancelled) {
        if (unavailable) callbacks.onUnavailable();
        else callbacks.onEnd();
      }
    }
  })();

  serverPlayback = player;
  return player;
}

/**
 * Lecture d'une réponse qui arrive encore (§12.3) : la voix démarre dès la première phrase finie,
 * sans attendre la fin du texte.
 */
export type LiveSpeech = {
  /** Le texte reçu jusqu'ici, en entier (pas seulement ce qui vient d'arriver). */
  feed: (textSoFar: string) => void;
  /**
   * La réponse est complète : lit le reste. `messageId` est celui du message enregistré, `null`
   * quand le tour s'est arrêté sans (ce qui est arrivé est lu, puis la voix se ferme).
   */
  end: (messageId: string | null, content: string) => void;
};

/**
 * Le texte d'une réponse tel que la voix doit le recevoir : sans Markdown, sans signes décoratifs
 * (flèches, émojis, dièses), et « PRO » dit comme un mot (Yann, 7 décembre).
 */
function speechText(markdown: string): string {
  return forSpeech(markdownToSpeech(markdown));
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

      // Le genre passe avant tout : Jean-Claude parle toujours d'une voix de femme (Yann, 17 décembre).
      const score = (voice: Speech.Voice) =>
        voiceGenderRank(voice.name) * 10 +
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

  // Pas d'arrêt au démontage : on quitte le fil pour lire ses mails, et Jean-Claude doit finir sa
  // phrase (Yann, 7 décembre : « si je vais voir mes mails je souhaite continuer à entendre »). Une
  // autre lecture, ou le bouton du message, coupe celle-ci.
  const language = useProfile().data?.preferences.language ?? "fr";

  /** Fin d'une lecture : ne touche à l'état que si c'est encore celle-là qui parle. */
  const finish = useCallback((finishedId: string) => {
    if (speakingIdRef.current !== finishedId) return;
    speakingIdRef.current = null;
    setSpeakingId(null);
  }, []);

  /** Voix du système : le filet de la voix du serveur, et la voix du mobile. */
  const speakSystem = useCallback(
    (messageId: string, text: string) => {
      void bestVoice(language).then((voice) => {
        // Un stop ou un autre message a pu passer devant pendant la résolution.
        if (speakingIdRef.current !== messageId) return;
        Speech.speak(text, {
          language: SPEECH_LOCALES[language],
          voice: voice ?? undefined,
          rate: currentSpeechRate(),
          onDone: () => finish(messageId),
          onStopped: () => finish(messageId),
          onError: (error) => {
            warnSpeechFailure("Lecture impossible", error);
            finish(messageId);
          },
        });
      });
    },
    [language, finish],
  );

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
      stopSpeech();
      speakingIdRef.current = messageId;
      setSpeakingId(messageId);

      const text = speechText(content);

      // La voix du serveur est la voix de Jean-Claude (choix de Yann, 7 décembre) ; celle du
      // système reste le filet quand le serveur ne répond pas, et la voix du mobile.
      if (!SERVER_VOICE_AVAILABLE || language !== "fr") {
        speakSystem(messageId, text);
        return;
      }
      // Une seule voix sur le web : si le serveur ne répond pas, la lecture s'arrête au lieu de
      // basculer sur une voix du système, que l'utilisateur prenait pour « plusieurs voix » (Yann,
      // 18 décembre).
      const player = createServerPlayer({
        onEnd: () => finish(messageId),
        onUnavailable: () => finish(messageId),
      });
      player.push(text);
      player.close();
    },
    [language, finish, speakSystem],
  );

  /**
   * Lit une réponse pendant qu'elle s'écrit : la voix démarre à la première phrase finie plutôt qu'à
   * la fin du texte (Yann, 7 décembre : « trop long à avoir une voix »). `null` quand la voix du
   * serveur n'est pas disponible (mobile, autre langue) : l'appelant lit alors à la fin, avec
   * `toggle`.
   */
  const startLive = useCallback((): LiveSpeech | null => {
    if (!SERVER_VOICE_AVAILABLE || language !== "fr") return null;

    stopSpeech();
    const LIVE_ID = "live";
    let label = LIVE_ID;
    speakingIdRef.current = label;
    setSpeakingId(label);

    let spoken = 0;
    let lastText = "";
    // Pas de voix du système en repli (voir `toggle`) : si le serveur ne répond pas, la lecture s'arrête.
    const player = createServerPlayer({
      onEnd: () => finish(label),
      onUnavailable: () => finish(label),
    });

    return {
      feed: (text) => {
        lastText = text;
        const min = spoken === 0 ? SPEECH_FIRST_MIN_CHARS : SPEECH_NEXT_MIN_CHARS;
        const end = speakablePrefixLength(text, spoken, min);
        if (end <= spoken) return;
        player.push(speechText(text.slice(spoken, end)));
        spoken = end;
      },
      end: (messageId, content) => {
        // Le bouton du message prend le relais de l'étiquette provisoire : on peut le couper.
        if (messageId !== null && speakingIdRef.current === label) {
          label = messageId;
          speakingIdRef.current = messageId;
          setSpeakingId(messageId);
        }
        // Le texte vu à l'écran fait foi pour ne pas relire ni sauter une phrase ; le texte
        // enregistré ne sert que s'il n'est rien arrivé en flux.
        const source = lastText.length >= spoken && lastText.length > 0 ? lastText : content;
        player.push(speechText(source.slice(spoken)));
        player.close();
      },
    };
  }, [language, finish, speakSystem]);

  /** Prépare le début de la lecture d'un message : appelé au survol de ses boutons de voix. */
  const prefetch = useCallback(
    (content: string) => {
      if (!SERVER_VOICE_AVAILABLE || language !== "fr") return;
      const [first] = splitForSpeech(speechText(content));
      if (first) prefetchChunk(first);
    },
    [language],
  );

  return { speakingId, toggle, startLive, prefetch };
}
