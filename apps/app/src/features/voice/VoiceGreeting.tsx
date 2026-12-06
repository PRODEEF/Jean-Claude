import { useEffect, useRef, useState } from "react";
import { Modal, Platform, Pressable, useWindowDimensions, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react-native";
import { buildPalette } from "@jc/design";
import {
  pickGreetingMessage,
  speakingDurationMs,
  subtitleAt,
  VOICE_GREETING_DELAY_MS,
  type GreetingMessage,
} from "@jc/domain";
import { useAssistantChannel } from "@/features/navigation/use-sidebar-data";
import { useSpeech } from "@/features/conversation/hooks/use-speech";
import { useProfile } from "@/shared/hooks/use-profile";
import { useTheme } from "@/shared/providers/theme-provider";
import { api } from "@/shared/lib/api";
import { markdownToSpeech } from "@/shared/lib/markdown";
import { useVoiceGreetingSetting } from "@/shared/lib/voice-greeting-setting";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon";
import { Text } from "@/shared/ui/text";
import { VoiceHud } from "./VoiceHud";

/** Une seule fenêtre par session, même si l'écran qui la porte se remonte. */
let shownThisSession = false;

/** Marge après la fin de la voix avant que la fenêtre se referme d'elle-même. */
const CLOSE_AFTER_MS = 2_500;
/** Si la voix ne dit jamais « fini » (aucune voix sur l'appareil), on conclut après ce délai en plus. */
const SPEECH_GRACE_MS = 4_000;

/**
 * La parole à l'ouverture de l'app : quelques secondes après l'arrivée, si Jean-Claude a écrit
 * un message qu'on n'a pas lu (le point du matin, un rappel), une fenêtre animée le lit à voix
 * haute (demande de Yann, 6 décembre). Désactivée d'office : réglage « Me parler à l'ouverture ».
 *
 * Monté une fois, dans la coquille de l'application authentifiée.
 */
export function VoiceGreeting() {
  const [enabled] = useVoiceGreetingSetting();
  const channel = useAssistantChannel().data;
  const [armed, setArmed] = useState(false);
  const [active, setActive] = useState<(GreetingMessage & { id: string }) | null>(null);

  useEffect(() => {
    if (!enabled || shownThisSession) return;
    const timer = setTimeout(() => setArmed(true), VOICE_GREETING_DELAY_MS);
    return () => clearTimeout(timer);
  }, [enabled]);

  const unread = channel?.unreadCount ?? 0;
  const channelId = channel?.id;
  const recent = useQuery({
    queryKey: ["voice-greeting", channelId],
    queryFn: () => api.conversations.messages(channelId as string, { limit: 3 }),
    enabled: armed && enabled && channelId !== undefined && unread > 0 && !shownThisSession,
  });

  const picked = pickGreetingMessage({
    enabled: armed && enabled,
    unreadCount: unread,
    alreadyShown: shownThisSession,
    now: new Date(),
    messages: recent.data?.items ?? [],
  });
  const pickedId =
    picked && recent.data?.items.find((item) => item.createdAt === picked.createdAt)?.id;

  // Le message est retenu au moment où la fenêtre s'ouvre : lu, le non-lu retombe à zéro et la
  // règle ne le désignerait plus, alors que la voix parle encore.
  useEffect(() => {
    if (!picked || !pickedId || active) return;
    shownThisSession = true;
    setActive({ ...picked, id: pickedId });
  }, [picked, pickedId, active]);

  if (!active || !channelId) return null;
  return <GreetingWindow message={active} channelId={channelId} onClose={() => setActive(null)} />;
}

/** Faut-il un geste pour que le navigateur laisse parler ? Pas sur mobile, ni après un premier appui. */
function mayStartAlone(): boolean {
  if (Platform.OS !== "web") return true;
  const activation = (navigator as { userActivation?: { hasBeenActive?: boolean } }).userActivation;
  return activation?.hasBeenActive === true;
}

type Phase = "waiting" | "speaking" | "done";

function GreetingWindow({
  message,
  channelId,
  onClose,
}: {
  message: GreetingMessage & { id: string };
  channelId: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const name = useProfile().data?.preferences.assistantName ?? "Jean-Claude";
  const { palette } = useTheme();
  // Même fond que l'écran de voix (toujours sombre) : les boutons ne forment pas une bande à part.
  const darkBackground = buildPalette("dark", palette.accent).background;
  const { width } = useWindowDimensions();
  const { speakingId, toggle } = useSpeech();

  const text = markdownToSpeech(message.content);
  const [phase, setPhase] = useState<Phase>("waiting");
  const [progress, setProgress] = useState(0);
  const startedAt = useRef(0);
  const heard = useRef(false);

  const markRead = () => {
    api.conversations
      .markRead(channelId)
      .then(() => queryClient.invalidateQueries({ queryKey: ["conversations"] }))
      .catch(() => undefined);
  };

  const start = () => {
    if (phase === "speaking") return;
    heard.current = true;
    startedAt.current = Date.now();
    setProgress(0);
    setPhase("speaking");
    toggle(message.id, message.content);
  };

  // Là où le navigateur le permet, la voix démarre seule.
  const alone = useRef(mayStartAlone());
  useEffect(() => {
    if (alone.current) start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Les sous-titres suivent un rythme estimé ; la fin réelle vient de la voix elle-même.
  useEffect(() => {
    if (phase !== "speaking") return;
    const estimated = speakingDurationMs(text);
    const timer = setInterval(() => {
      const elapsed = Date.now() - startedAt.current;
      const voiceStopped = speakingId !== message.id && elapsed > 400;
      if (voiceStopped || elapsed > estimated + SPEECH_GRACE_MS) {
        setProgress(1);
        setPhase("done");
        return;
      }
      setProgress(Math.min(0.98, elapsed / estimated));
    }, 50);
    return () => clearInterval(timer);
  }, [phase, speakingId, message.id, text]);

  // Fini : le message est lu, puis la fenêtre se referme d'elle-même.
  useEffect(() => {
    if (phase !== "done") return;
    markRead();
    const timer = setTimeout(onClose, CLOSE_AFTER_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const close = () => {
    if (speakingId === message.id) toggle(message.id, message.content);
    // Écouté en partie : c'est lu. Fermé avant le début : il reste à lire dans le canal.
    if (heard.current) markRead();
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
