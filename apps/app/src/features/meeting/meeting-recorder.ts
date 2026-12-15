import { useSyncExternalStore } from "react";
import { Platform } from "react-native";

/**
 * L'enregistrement d'une réunion : le micro de l'appareil, capté tant que l'utilisateur ne l'arrête
 * pas (Yann, 15 décembre : « je veux que ça enregistre tout de suite, avec une ligne audio qui
 * défile »). Ce premier jalon capte l'audio et montre son niveau ; l'envoi au serveur et la
 * transcription viennent ensuite. Web seulement pour l'instant.
 *
 * Un seul enregistrement à la fois, porté par ce module plutôt que par l'écran : il continue quand on
 * change d'écran, et l'écran de la réunion n'a qu'à l'afficher.
 */
export type RecorderStatus = "idle" | "starting" | "recording" | "stopped" | "error";

export type RecorderState = {
  status: RecorderStatus;
  /** La conversation de la réunion ; `null` entre l'appui et sa création. */
  conversationId: string | null;
  elapsedMs: number;
  /** Niveaux récents du micro, entre 0 et 1, le plus récent en dernier : la ligne qui défile. */
  levels: number[];
  /** Adresse locale du fichier audio une fois arrêté, pour le garder ou le réécouter. */
  audioUrl: string | null;
  error: string | null;
};

const IDLE: RecorderState = {
  status: "idle",
  conversationId: null,
  elapsedMs: 0,
  levels: [],
  audioUrl: null,
  error: null,
};

/** Niveaux gardés : de quoi remplir la ligne sur un grand écran. */
const MAX_LEVELS = 240;
/** Un niveau toutes les 60 ms : la ligne glisse sans surcharger l'écran. */
const SAMPLE_MS = 60;

let state: RecorderState = IDLE;
const listeners = new Set<() => void>();

function publish(next: Partial<RecorderState>): void {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

type Session = {
  stream: MediaStream;
  recorder: MediaRecorder;
  context: AudioContext;
  chunks: Blob[];
  timer: ReturnType<typeof setInterval>;
  startedAt: number;
};

let session: Session | null = null;

const PERMISSION_DENIED =
  "Autorisez le microphone pour ce site dans les réglages de votre navigateur.";
const UNAVAILABLE = "L'enregistrement n'est pas encore disponible sur cet appareil.";

/** Démarre l'enregistrement. À appeler depuis le geste de l'utilisateur (le navigateur l'exige). */
export async function startMeetingRecording(): Promise<void> {
  if (state.status === "recording" || state.status === "starting") return;
  if (Platform.OS !== "web" || typeof navigator === "undefined" || !navigator.mediaDevices) {
    publish({ ...IDLE, status: "error", error: UNAVAILABLE });
    return;
  }

  // « starting » dès l'appui : le navigateur peut demander l'autorisation du micro, et l'écran de la
  // réunion le dit au lieu de rester muet.
  publish({ ...IDLE, status: "starting" });

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    const recorder = new MediaRecorder(stream);
    const context = new AudioContext();
    await context.resume();
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);
    const buffer = new Uint8Array(analyser.fftSize);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onstop = () => {
      const audioUrl = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType }));
      publish({ status: "stopped", audioUrl });
    };

    const startedAt = Date.now();
    const timer = setInterval(() => {
      analyser.getByteTimeDomainData(buffer);
      // Écart quadratique moyen autour du silence (128), gonflé : la parole normale remplit la ligne.
      let sum = 0;
      for (const value of buffer) sum += ((value - 128) / 128) ** 2;
      const level = Math.min(1, Math.sqrt(sum / buffer.length) * 4);
      publish({
        elapsedMs: Date.now() - startedAt,
        levels: [...state.levels, level].slice(-MAX_LEVELS),
      });
    }, SAMPLE_MS);

    recorder.start(1000);
    session = { stream, recorder, context, chunks, timer, startedAt };
    publish({ ...IDLE, status: "recording", conversationId: state.conversationId });
  } catch (error) {
    const denied = error instanceof DOMException && error.name === "NotAllowedError";
    publish({
      ...IDLE,
      status: "error",
      conversationId: state.conversationId,
      error: denied
        ? PERMISSION_DENIED
        : "Le micro n'a pas pu démarrer. Réessayez dans un instant.",
    });
  }
}

/** Rattache l'enregistrement en cours à la conversation de la réunion, une fois créée. */
export function attachMeetingRecording(conversationId: string): void {
  publish({ conversationId });
}

/** Arrête l'enregistrement : le fichier audio est prêt un instant après. */
export function stopMeetingRecording(): void {
  const current = session;
  if (!current) return;
  session = null;
  clearInterval(current.timer);
  current.recorder.stop();
  current.stream.getTracks().forEach((track) => track.stop());
  void current.context.close();
  publish({ elapsedMs: Date.now() - current.startedAt });
}

export function useMeetingRecorder(): RecorderState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => state,
    () => state,
  );
}
