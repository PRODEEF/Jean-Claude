import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { speakingDurationMs, subtitleAt, type VoiceState } from "@jc/domain";
import { useProfile } from "@/shared/hooks/use-profile";
import { Button } from "@/shared/ui/button";
import { ScreenShell } from "@/shared/ui/screen-shell";
import { SegmentedControl, type SegmentedOption } from "@/shared/ui/segmented-control";
import { Text } from "@/shared/ui/text";
import { VoiceHud } from "./VoiceHud";

/** Phrase de démonstration : deux phrases, pour voir le sous-titre repartir à zéro entre elles. */
const SAMPLE =
  "Bonjour. Voici ce que j'ai préparé pour demain : trois tâches, dont la préparation du poulet à midi.";

const STATES: SegmentedOption<VoiceState>[] = [
  { value: "idle", label: "Repos" },
  { value: "listening", label: "Écoute" },
  { value: "thinking", label: "Réflexion" },
  { value: "speaking", label: "Parole" },
];

/**
 * Démonstration de l'écran de voix, dans le style de la vidéo de référence de Yann (5 décembre).
 *
 * Page interne, absente de la navigation : on y arrive par l'adresse `/voix`. Rien n'est branché
 * à la voix ni au micro : le niveau sonore et le rythme des mots sont simulés, pour valider le
 * dessin avant de le relier à de l'audio.
 */
export function VoiceDemoScreen() {
  const name = useProfile().data?.preferences.assistantName ?? "Jean-Claude";
  const [state, setState] = useState<VoiceState>("idle");
  const [progress, setProgress] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);

  /** Fait « parler » la phrase de démonstration : les mots arrivent au rythme d'une voix normale. */
  const speak = () => {
    stop();
    setState("speaking");
    setProgress(0);
    const started = Date.now();
    const total = speakingDurationMs(SAMPLE);
    timer.current = setInterval(() => {
      const next = Math.min(1, (Date.now() - started) / total);
      setProgress(next);
      if (next >= 1) {
        stop();
        setState("idle");
      }
    }, 50);
  };

  const choose = (next: VoiceState) => {
    stop();
    setState(next);
    setProgress(next === "speaking" ? 1 : 0);
  };

  const subtitle = state === "speaking" ? subtitleAt(SAMPLE, progress) : STATE_CAPTION[state];

  return (
    <ScreenShell title="Voix (démonstration)" maxWidth={480}>
      <View className="gap-4 pb-8">
        <Text className="text-sm text-muted-foreground">
          Prototype du style demandé : sphère de points, onde lumineuse, sous-titres mot à mot. Le
          niveau sonore est simulé ; rien n&apos;est encore relié à la voix ni au micro.
        </Text>

        <View className="overflow-hidden rounded-2xl border border-border">
          <VoiceHud state={state} subtitle={subtitle} title={name} />
        </View>

        <SegmentedControl options={STATES} value={state} onChange={choose} />

        <Button onPress={speak} accessibilityLabel="Faire parler la phrase de démonstration">
          <Text>Faire parler</Text>
        </Button>
      </View>
    </ScreenShell>
  );
}

/** Ce que dit l'écran quand la voix ne parle pas : un mot, pas une phrase. */
const STATE_CAPTION: Record<Exclude<VoiceState, "speaking">, string> = {
  idle: "",
  listening: "Je vous écoute…",
  thinking: "Je réfléchis…",
};
