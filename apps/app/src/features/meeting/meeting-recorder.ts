import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import { ApiError } from "@jc/api-client";
import { api } from "@/shared/lib/api";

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
  /**
   * Ce que devient l'enregistrement après l'arrêt : les morceaux se transcrivent pendant la réunion,
   * puis les quatre documents s'écrivent dans la conversation.
   */
  processing: "idle" | "transcribing" | "writing" | "done" | "error";
  error: string | null;
};

const IDLE: RecorderState = {
  status: "idle",
  conversationId: null,
  elapsedMs: 0,
  levels: [],
  processing: "idle",
  error: null,
};

/**
 * Durée d'un morceau d'enregistrement : chacun part au serveur dans une requête de moins de 4 Mo, et
 * se transcrit pendant que la réunion continue.
 */
const SEGMENT_MS = 3 * 60 * 1000;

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
  timer: ReturnType<typeof setInterval>;
  rotation: ReturnType<typeof setInterval>;
  startedAt: number;
};

let session: Session | null = null;

// Transcription par morceaux, à la suite les uns des autres : leur texte se recolle dans l'ordre.
let transcripts: string[] = [];
let queue: Promise<void> = Promise.resolve();
let segmentCount = 0;
let finishing = false;
let finished = false;
/** La dernière raison d'un échec de transcription, dite à l'utilisateur. */
let lastFailure: string | null = null;
let onDocumentsReady: (() => void) | null = null;

const PERMISSION_DENIED =
  "Autorisez le microphone pour ce site dans les réglages de votre navigateur.";
const UNAVAILABLE = "L'enregistrement n'est pas encore disponible sur cet appareil.";

/** Un enregistreur sur le micro déjà ouvert ; son fichier est complet, il se transcrit seul. */
function recordSegment(stream: MediaStream): MediaRecorder {
  const recorder = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  recorder.onstop = () => {
    enqueueSegment(new Blob(chunks, { type: recorder.mimeType }));
  };
  recorder.start(1000);
  return recorder;
}

/** Démarre l'enregistrement. À appeler depuis le geste de l'utilisateur (le navigateur l'exige). */
export async function startMeetingRecording(
  options: { onDocumentsReady?: () => void } = {},
): Promise<void> {
  if (state.status === "recording" || state.status === "starting") return;
  if (Platform.OS !== "web" || typeof navigator === "undefined" || !navigator.mediaDevices) {
    publish({ ...IDLE, status: "error", error: UNAVAILABLE });
    return;
  }

  // « starting » dès l'appui : le navigateur peut demander l'autorisation du micro, et l'écran de la
  // réunion le dit au lieu de rester muet.
  publish({ ...IDLE, status: "starting" });
  transcripts = [];
  queue = Promise.resolve();
  segmentCount = 0;
  finishing = false;
  finished = false;
  lastFailure = null;
  onDocumentsReady = options.onDocumentsReady ?? null;

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    const context = new AudioContext();
    await context.resume();
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);
    const buffer = new Uint8Array(analyser.fftSize);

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

    // Un nouveau fichier toutes les trois minutes : l'arrêt de l'ancien l'envoie à transcrire.
    const rotation = setInterval(() => {
      const current = session;
      if (!current) return;
      current.recorder.stop();
      current.recorder = recordSegment(stream);
    }, SEGMENT_MS);

    session = { stream, recorder: recordSegment(stream), context, timer, rotation, startedAt };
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

/** Arrête l'enregistrement : le dernier morceau part à transcrire, puis les documents s'écrivent. */
export function stopMeetingRecording(): void {
  const current = session;
  if (!current) return;
  session = null;
  clearInterval(current.timer);
  clearInterval(current.rotation);
  finishing = true;
  publish({
    status: "stopped",
    processing: "transcribing",
    elapsedMs: Date.now() - current.startedAt,
  });
  current.recorder.stop();
  current.stream.getTracks().forEach((track) => track.stop());
  void current.context.close();
}

/** L'identifiant de la conversation, attendu jusqu'à 30 s : sa création peut finir après l'arrêt. */
async function conversationIdWhenKnown(): Promise<string | null> {
  for (let attempt = 0; attempt < 60 && state.conversationId === null; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return state.conversationId;
}

function enqueueSegment(blob: Blob): void {
  const index = segmentCount;
  segmentCount += 1;
  queue = queue.then(() => transcribeSegment(blob, index));
  // Le dernier morceau est celui de l'arrêt : une fois la file vidée, les documents s'écrivent.
  if (finishing) void queue.then(finishMeeting);
}

async function transcribeSegment(blob: Blob, index: number): Promise<void> {
  const conversationId = await conversationIdWhenKnown();
  if (conversationId === null) return;
  // Un seul nouvel essai : un morceau perdu laisse un trou signalé dans le texte, pas une réunion perdue.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const form = new FormData();
      form.append("audio", new File([blob], "segment.webm", { type: blob.type || "audio/webm" }));
      const { text } = await api.meetings.transcribe(conversationId, form);
      transcripts[index] = text;
      return;
    } catch (error) {
      // Le second essai part tout de suite ; l'échec définitif est consigné dans le texte.
      lastFailure =
        error instanceof ApiError
          ? error.message
          : "la connexion a été coupée pendant l'envoi de l'enregistrement.";
    }
  }
  transcripts[index] = MISSING;
}

const MISSING = "[passage non transcrit]";

async function finishMeeting(): Promise<void> {
  // Un morceau d'arrêt tardif peut rappeler cette fin : les documents ne s'écrivent qu'une fois.
  if (finished) return;
  finished = true;
  const conversationId = state.conversationId;
  const usable = transcripts.some((part) => part && part !== MISSING);
  const text = usable ? transcripts.filter(Boolean).join("\n\n") : "";
  if (conversationId === null || text.length === 0) {
    publish({
      processing: "error",
      error: `Aucune parole n'a pu être transcrite${lastFailure ? ` : ${lastFailure}` : "."} Réessayez avec une nouvelle réunion.`,
    });
    return;
  }
  publish({ processing: "writing" });
  try {
    await api.meetings.writeDocuments(conversationId, text);
    publish({ processing: "done" });
    onDocumentsReady?.();
  } catch {
    publish({
      processing: "error",
      error: "Les documents de la réunion n'ont pas pu être écrits. Réessayez dans un instant.",
    });
  }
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
