import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { pickGreetingMessage, VOICE_GREETING_DELAY_MS, type GreetingMessage } from "@jc/domain";
import { useAssistantChannel } from "@/features/navigation/use-sidebar-data";
import { api } from "@/shared/lib/api";
import { useVoiceGreetingSetting } from "@/shared/lib/voice-greeting-setting";
import { VoiceWindow } from "./VoiceWindow";

/** Une seule fenêtre par session, même si l'écran qui la porte se remonte. */
let shownThisSession = false;

/**
 * La parole à l'ouverture de l'app : quelques secondes après l'arrivée, si Jean-Claude a écrit
 * un message qu'on n'a pas lu (le point du matin, un rappel), une fenêtre animée le lit à voix
 * haute (demande de Yann, 6 décembre). Désactivée d'office : réglage « Me parler à l'ouverture ».
 *
 * Monté une fois, dans la coquille de l'application authentifiée.
 */
export function VoiceGreeting() {
  const queryClient = useQueryClient();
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
  return (
    <VoiceWindow
      message={active}
      startAlone={mayStartAlone()}
      onListened={() => {
        api.conversations
          .markRead(channelId)
          .then(() => queryClient.invalidateQueries({ queryKey: ["conversations"] }))
          .catch(() => undefined);
      }}
      onClose={() => setActive(null)}
    />
  );
}

/** Faut-il un geste pour que le navigateur laisse parler ? Pas sur mobile, ni après un premier appui. */
function mayStartAlone(): boolean {
  if (Platform.OS !== "web") return true;
  const activation = (navigator as { userActivation?: { hasBeenActive?: boolean } }).userActivation;
  return activation?.hasBeenActive === true;
}
