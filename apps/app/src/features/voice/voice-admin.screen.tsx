import { useRef, useState } from "react";
import { Platform, View } from "react-native";
import { Redirect } from "expo-router";
import { DEFAULT_SPEECH_VOICE, SPEECH_PREVIEW_SENTENCE, SPEECH_VOICE_CHOICES } from "@jc/domain";
import { api } from "@/shared/lib/api";
import { useProfile } from "@/shared/hooks/use-profile";
import { Button } from "@/shared/ui/button";
import { READING_MAX_WIDTH, ScreenShell } from "@/shared/ui/screen-shell";
import { Separator } from "@/shared/ui/separator";
import { Text } from "@/shared/ui/text";

/**
 * Banc d'écoute des voix, réservé à l'équipe : chaque voix lit la phrase d'essai, pour choisir
 * l'unique voix de Jean-Claude (Yann, 18 décembre : « une seule voix possible pour tout »).
 *
 * Écouter ne change rien : la voix en service est fixée côté serveur. Une fois la voix retenue, on
 * la dit à l'équipe technique, qui la fixe.
 */
export function VoiceAdminScreen() {
  const { data: profile } = useProfile();
  const [playing, setPlaying] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);

  if (profile && profile.isAdmin !== true) return <Redirect href="/(app)/chat" />;

  const canPlay = Platform.OS === "web" && typeof Audio !== "undefined";

  const listen = async (voice: string) => {
    audio.current?.pause();
    setFailed(null);
    setPlaying(voice);
    try {
      const blob = await api.speech.preview(SPEECH_PREVIEW_SENTENCE, voice);
      const player = new Audio(URL.createObjectURL(blob));
      audio.current = player;
      player.onended = () => setPlaying(null);
      await player.play();
    } catch (error) {
      console.warn("Écoute impossible", error instanceof Error ? error.message : "raison inconnue");
      setFailed(voice);
      setPlaying(null);
    }
  };

  return (
    <ScreenShell title="Voix" maxWidth={READING_MAX_WIDTH}>
      <View className="gap-4 pb-8">
        <Text className="text-sm text-muted-foreground">
          Chaque voix lit la même phrase : « {SPEECH_PREVIEW_SENTENCE} ». La voix en service est la
          même partout (réponses lues, fenêtre vocale). Dis laquelle tu retiens et elle est fixée
          pour tout le monde.
        </Text>

        {canPlay ? null : (
          <Text className="text-sm text-muted-foreground">
            L&apos;écoute n&apos;est disponible que sur le web pour l&apos;instant.
          </Text>
        )}

        <View className="overflow-hidden rounded-xl border border-border bg-card">
          {SPEECH_VOICE_CHOICES.map((choice, index) => (
            <View key={choice.id}>
              {index > 0 ? <Separator /> : null}
              <View className="flex-row items-center justify-between gap-3 px-4 py-3">
                <View className="min-w-0 flex-1">
                  <Text className="text-sm font-semibold">{choice.label}</Text>
                  <Text className="text-xs text-muted-foreground">
                    {choice.id === DEFAULT_SPEECH_VOICE ? "Voix en service. " : ""}
                    {failed === choice.id ? "Cette voix n'a pas répondu." : choice.id}
                  </Text>
                </View>
                <Button
                  variant="outline"
                  disabled={!canPlay || playing !== null}
                  onPress={() => void listen(choice.id)}
                  accessibilityLabel={`Écouter la voix ${choice.label}`}
                >
                  <Text>{playing === choice.id ? "Lecture…" : "Écouter"}</Text>
                </Button>
              </View>
            </View>
          ))}
        </View>
      </View>
    </ScreenShell>
  );
}
