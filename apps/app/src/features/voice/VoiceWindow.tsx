import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, useWindowDimensions, View } from "react-native";
import { X } from "lucide-react-native";
import { buildPalette } from "@jc/design";
import { speakingDurationMs, stripSpeechSymbols, subtitleAt } from "@jc/domain";
import {
  serverSpeechActive,
  speechProgress,
  useSpeech,
} from "@/features/conversation/hooks/use-speech";
import { useProfile } from "@/shared/hooks/use-profile";
import { useTheme } from "@/shared/providers/theme-provider";
import { markdownToSpeech } from "@/shared/lib/markdown";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon";
import { Text } from "@/shared/ui/text";
import { VoiceHud } from "./VoiceHud";

/** Marge après la fin de la voix avant que la fenêtre se referme d'elle-même. */
const CLOSE_AFTER_MS = 2_500;
/** Si la voix ne dit jamais « fini » (aucune voix sur l'appareil), on conclut après ce délai en plus. */
const SPEECH_GRACE_MS = 4_000;

type Phase = "waiting" | "speaking" | "done";

/**
 * Fenêtre d'assistant vocal : la sphère, l'onde et les sous-titres par-dessus l'écran, pendant que
 * Jean-Claude lit un message. Commune à la parole d'ouverture et au bouton « Assistant vocal » d'un
 * message : la règle A.12 veut une porte d'entrée vocale, pas un écran ou un fil à part.
 */
export function VoiceWindow({
  message,
  startAlone,
  onListened,
  onClose,
}: {
  message: { id: string; content: string };
  /** La voix démarre seule (mobile, ou navigateur qui a eu un geste) ; sinon un bouton « Écouter ». */
  startAlone: boolean;
  /** Le message a été écouté, en partie ou en entier. */
  onListened?: (() => void) | undefined;
  onClose: () => void;
}) {
  const name = useProfile().data?.preferences.assistantName ?? "Jean-Claude";
  const { palette } = useTheme();
  // Même fond que l'écran de voix (toujours sombre) : les boutons ne forment pas une bande à part.
  const darkBackground = buildPalette("dark", palette.accent).background;
  const { width } = useWindowDimensions();
  const { speakingId, toggle } = useSpeech();

  // Sous-titres sans signes décoratifs ; les capitales restent comme écrites (seule la voix les change).
  const text = stripSpeechSymbols(markdownToSpeech(message.content));
  const [phase, setPhase] = useState<Phase>("waiting");
  const [progress, setProgress] = useState(0);
  const startedAt = useRef(0);
  const heard = useRef(false);
  /** Le son du serveur a joué : les sous-titres le suivent. */
  const heardAudio = useRef(false);

  const start = () => {
    if (phase === "speaking") return;
    heard.current = true;
    startedAt.current = Date.now();
    setProgress(0);
    setPhase("speaking");
    toggle(message.id, message.content);
  };

  // Là où le navigateur le permet, la voix démarre seule.
  const alone = useRef(startAlone);
  useEffect(() => {
    if (alone.current) start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Les sous-titres suivent le son quand la voix du serveur joue (`speechProgress`) ; avec la voix du
  // système, qui ne dit pas où elle en est, ils suivent un rythme estimé. La fin réelle vient de
  // la voix elle-même.
  useEffect(() => {
    if (phase !== "speaking") return;
    const estimated = speakingDurationMs(text);
    const timer = setInterval(() => {
      const elapsed = Date.now() - startedAt.current;
      const voiceStopped = speakingId !== message.id && elapsed > 400;
      const real = speechProgress();
      // Le son joue : le délai estimé ne compte plus, seule la voix dit quand c'est fini.
      const waitingForServer = serverSpeechActive();
      if (
        voiceStopped ||
        (real === null && !waitingForServer && elapsed > estimated + SPEECH_GRACE_MS)
      ) {
        setProgress(1);
        setPhase("done");
        return;
      }
      if (real !== null) {
        heardAudio.current = true;
        setProgress(Math.min(0.98, real));
      } else if (serverSpeechActive() && !heardAudio.current) {
        // Voix du serveur, pas encore de son (synthèse en cours) : les sous-titres attendent.
        setProgress(0);
      } else {
        setProgress(Math.min(0.98, elapsed / estimated));
      }
    }, 50);
    return () => clearInterval(timer);
  }, [phase, speakingId, message.id, text]);

  // Fini : le message est lu, puis la fenêtre se referme d'elle-même.
  useEffect(() => {
    if (phase !== "done") return;
    onListened?.();
    const timer = setTimeout(onClose, CLOSE_AFTER_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const close = () => {
    if (speakingId === message.id) toggle(message.id, message.content);
    // Écouté en partie : c'est lu. Fermé avant le début : il reste à lire dans le canal.
    if (heard.current) onListened?.();
    onClose();
  };

  const state = phase === "speaking" ? "speaking" : "idle";
  const subtitle =
    phase === "speaking"
      ? subtitleAt(text, progress)
      : phase === "waiting"
        ? `${name} a un message pour vous`
        : "";
  const side = Math.min(400, width - 32);

  return (
    <Modal transparent animationType="fade" visible onRequestClose={close}>
      <View className="flex-1 items-center justify-center bg-black/70">
        <View
          className="overflow-hidden rounded-3xl border border-border"
          style={{ width: side }}
          accessibilityViewIsModal
        >
          <VoiceHud state={state} subtitle={subtitle} title={name} />

          <View className="absolute right-2 top-2">
            <Button
              variant="ghost"
              size="icon"
              onPress={close}
              accessibilityLabel="Fermer"
              className="bg-transparent"
            >
              <Icon as={X} size={18} className="text-muted-foreground" />
            </Button>
          </View>

          {phase === "waiting" ? (
            <View className="items-center gap-2 pb-6" style={{ backgroundColor: darkBackground }}>
              <Button onPress={start} accessibilityLabel="Écouter le message de Jean-Claude">
                <Text>Écouter</Text>
              </Button>
              <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Plus tard">
                <Text className="text-sm text-muted-foreground">Plus tard</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}
