import { useRef, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { Check } from "lucide-react-native";
import { SPEECH_PREVIEW_SENTENCE, SPEECH_VOICE_CHOICES } from "@jc/domain";
import { MIN_TOUCH_TARGET } from "@jc/design";
import { api } from "@/shared/lib/api";
import { currentSpeechRate } from "@/shared/lib/speech-speed-setting";
import { useSpeechVoiceSetting } from "@/shared/lib/speech-voice-setting";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon";
import { Separator } from "@/shared/ui/separator";
import { Text } from "@/shared/ui/text";

/**
 * Choix de l'unique voix de Jean-Claude (Yann, 18 décembre) : chaque voix lit la phrase d'essai, un
 * appui la retient. Réglage de l'appareil ; la même voix sert partout où Jean-Claude parle.
 *
 * L'écoute passe par la voix du serveur, donc le web seulement pour l'instant : le mobile n'a pas
 * encore de lecteur audio embarqué.
 */
export function SpeechVoicePicker() {
  const [selected, select] = useSpeechVoiceSetting();
  const [playing, setPlaying] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const canPlay = Platform.OS === "web" && typeof Audio !== "undefined";

  const listen = async (voice: string) => {
    audio.current?.pause();
    setFailed(null);
    setPlaying(voice);
    try {
      const blob = await api.speech.synthesize(SPEECH_PREVIEW_SENTENCE, undefined, voice);
      const player = new Audio(URL.createObjectURL(blob));
      player.playbackRate = currentSpeechRate();
      player.preservesPitch = true;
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
    <View>
      {SPEECH_VOICE_CHOICES.map((choice, index) => {
        const active = choice.id === selected;
        return (
          <View key={choice.id}>
            {index > 0 ? <Separator /> : null}
            <View
              className="flex-row items-center gap-3 px-4 py-2"
              style={{ minHeight: MIN_TOUCH_TARGET }}
            >
              <Pressable
                onPress={() => {
                  select(choice.id);
                  if (canPlay) void listen(choice.id);
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`Voix ${choice.label}`}
                className="min-w-0 flex-1 flex-row items-center gap-3"
              >
                <View className="size-5 items-center justify-center">
                  {active ? <Icon as={Check} size={18} className="text-primary" /> : null}
                </View>
                <View className="min-w-0 flex-1">
                  <Text className="text-sm font-semibold">{choice.label}</Text>
                  {failed === choice.id ? (
                    <Text className="text-xs text-muted-foreground">
                      Cette voix n&apos;a pas répondu.
                    </Text>
                  ) : null}
                </View>
              </Pressable>
              {canPlay ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={playing !== null}
                  onPress={() => void listen(choice.id)}
                  accessibilityLabel={`Écouter la voix ${choice.label}`}
                >
                  <Text>{playing === choice.id ? "Lecture…" : "Écouter"}</Text>
                </Button>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}
