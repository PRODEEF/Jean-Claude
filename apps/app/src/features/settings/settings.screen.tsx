import {
  Children,
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { publishSidebarSlot } from "@/features/navigation/sidebar-slot";
import { SettingsNav } from "./SettingsNav";
import { useQuery } from "@tanstack/react-query";
import {
  Brain,
  ChevronRight,
  LogOut,
  MessageSquareText,
  Palette,
  type LucideIcon,
} from "lucide-react-native";
import { ASSISTANT_ACCENTS, DEFAULT_ACCENT, MIN_TOUCH_TARGET, softenAccent } from "@jc/design";
import {
  AFTERNOON_FROM_CHOICES,
  MORNING_BRIEF_HOUR_CHOICES,
  ASSISTANT_MODELS,
  DEFAULT_DAY_PART_BOUNDS,
  DEFAULT_WAVE_SETTINGS,
  EVENING_FROM_CHOICES,
  LANGUAGE_NAMES,
  LANGUAGES,
  SPEECH_PREVIEW_SENTENCE,
  toCatalogueModel,
  type AssistantScope,
  type CalendarViewChoice,
  type FontScale,
  type Spacing,
  type Theme,
} from "@jc/domain";
import { FeedbackDialog } from "@/features/feedback/FeedbackDialog";
import { MemoryDialog } from "@/features/memory/MemoryDialog";
import { AccountDeleteDialog } from "@/features/settings/AccountDeleteDialog";
import { useBreakpoint } from "@/shared/hooks/use-breakpoint";
import { useCurrentUser } from "@/shared/hooks/use-current-user";
import { useProfile, useUpdateProfile } from "@/shared/hooks/use-profile";
import { useAuth } from "@/shared/providers/auth-provider";
import { useTheme } from "@/shared/providers/theme-provider";
import { api } from "@/shared/lib/api";
import { cn } from "@/shared/lib/utils";
import { Avatar, AvatarFallback } from "@/shared/ui/avatar";
import { Button } from "@/shared/ui/button";
import { ColorPicker } from "@/shared/ui/color-picker";
import { Icon } from "@/shared/ui/icon";
import { Input } from "@/shared/ui/input";
import { FORM_MAX_WIDTH, ScreenShell } from "@/shared/ui/screen-shell";
import { SegmentedControl } from "@/shared/ui/segmented-control";
import { Select } from "@/shared/ui/select";
import { useCalendarSettings } from "@/shared/lib/calendar-settings";
import { useVoiceWaveSettings } from "@/shared/lib/voice-wave-settings";
import { WavePalettePicker, WavePreview, WaveStylePicker } from "./VoiceWaveDesigner";
import { Separator } from "@/shared/ui/separator";
import { Switch } from "@/shared/ui/switch";
import { useVoiceGreetingSetting } from "@/shared/lib/voice-greeting-setting";
import {
  SPEECH_SPEEDS,
  useSpeechSpeedSetting,
  type SpeechSpeedId,
} from "@/shared/lib/speech-speed-setting";
import { useVoiceReplySetting } from "@/shared/lib/voice-reply-setting";
import { Text } from "@/shared/ui/text";
import { SpeechVoicePicker } from "./SpeechVoicePicker";

/** Heures proposées pour borner la grille horaire du calendrier. */
const GRID_START_CHOICES = [0, 5, 6, 7, 8, 9] as const;
const GRID_END_CHOICES = [18, 20, 21, 22, 23, 24] as const;

const CALENDAR_VIEWS: { value: CalendarViewChoice; label: string }[] = [
  { value: "todo", label: "Todo" },
  { value: "day", label: "Jour" },
  { value: "week", label: "Semaine" },
  { value: "month", label: "Mois" },
  { value: "year", label: "Année" },
];

const FONT_SCALE_OPTIONS: { value: FontScale; label: string }[] = [
  { value: "small", label: "Petit" },
  { value: "normal", label: "Normal" },
  { value: "large", label: "Grand" },
  { value: "xlarge", label: "Très grand" },
];

const SPACING_OPTIONS: { value: Spacing; label: string }[] = [
  { value: "tiny", label: "Très petit" },
  { value: "small", label: "Petit" },
  { value: "normal", label: "Normal" },
  { value: "large", label: "Grand" },
  { value: "xlarge", label: "Très grand" },
];

const THEMES: { value: Theme; label: string }[] = [
  { value: "light", label: "Clair" },
  { value: "dark", label: "Sombre" },
  { value: "system", label: "Système" },
];

/**
 * Capacités que l'utilisateur laisse à l'assistant (A.10).
 *
 * Les cinq du schéma, et pas seulement les trois de la maquette : le serveur
 * les applique déjà toutes, et en cacher deux laisserait l'assistant agir de
 * lui-même sans que rien dans l'interface ne permette de l'en empêcher.
 *
 * Libellés sans jargon (§13.4.4) : on décrit ce que l'assistant fait, pas le
 * nom technique de la capacité.
 */
const CAPABILITIES: {
  key: keyof AssistantScope;
  label: string;
  hint: string;
  /** Réglable, mais rien n'est encore envoyé : dit par une pastille plutôt que noyé dans la phrase. */
  soon?: boolean;
}[] = [
  {
    key: "morningReminders",
    label: "Point du matin",
    hint: "Chaque matin, Jean-Claude vous écrit dans son canal ce qui est prévu aujourd'hui. Rien s'il n'y a rien de prévu.",
  },
  {
    key: "afternoonBrief",
    label: "Point de l'après-midi",
    hint: "Quand votre après-midi commence, Jean-Claude vous écrit ce qu'il reste à faire aujourd'hui, ou vous dit que l'après-midi est calme. L'heure suit vos horaires, plus bas.",
  },
  {
    key: "eveningBrief",
    label: "Point du soir",
    hint: "Quand votre soir commence, un bilan de la journée : ce qui est fait, ce qui reste, le programme du soir et un aperçu de demain. L'heure suit vos horaires, plus bas.",
  },
  {
    key: "folderOrganization",
    label: "Aide au rangement",
    hint: "Proposer dans quels dossiers ranger une conversation.",
  },
  {
    key: "structureSuggestions",
    label: "Dossiers pour un projet",
    hint: "Proposer une structure de dossiers quand un projet se dessine.",
  },
  {
    key: "proactiveTaskDetection",
    label: "Listes repérées au fil de l'eau",
    hint: "Proposer une todoliste ou une liste d'achats née d'un échange.",
  },
  {
    key: "proactiveScheduling",
    label: "Échéances et rendez-vous",
    hint: "Proposer de poser une date sur ce qui en mérite une.",
  },
  {
    key: "readsAgenda",
    label: "Jean-Claude voit mon agenda et mes listes",
    hint: "Il s'appuie sur vos rendez-vous et vos listes pour répondre et proposer juste. Coupé, il ne les voit plus.",
  },
  {
    key: "adjustsSettings",
    label: "Régler l'outil à ma demande",
    hint: "Proposer de changer le thème, la couleur, les rappels… quand vous le demandez. Rien ne change sans votre accord.",
  },
  {
    key: "learnsPreferences",
    label: "Retenir mes goûts et mes habitudes",
    hint: "Proposer de retenir ce que vous laissez voir de vos routines, pour mieux vous aider.",
  },
];

/**
 * Réglages du compte — seule page de compte de l'application.
 *
 * Identité et préférences ont d'abord vécu sur deux écrans, en pariant qu'on
 * ne vient jamais y faire les deux choses en même temps. À l'usage c'est
 * faux : l'écran de profil ne portait qu'un nom, une adresse et un lien vers
 * ici. Les deux sont donc fusionnés, et la pastille de la bannière ouvre
 * directement cette page.
 *
 * Des groupes de lignes « libellé / contrôle » posés dans des cartes : c'est
 * la présentation des réglages d'iOS, de ChatGPT et de Claude (§4.2). Le titre
 * de chaque groupe prime sur ses lignes — l'œil trouve d'abord la section,
 * puis le réglage — et la carte dit sans ambiguïté ce qui va ensemble.
 *
 * La déconnexion vit dans la carte Compte, en haut de page : c'est là qu'on la
 * cherche, sans avoir à parcourir la page, et elle libère le bandeau d'un
 * bouton rouge qui n'annonçait rien de destructeur.
 */
export function SettingsScreen() {
  const { signOut } = useAuth();
  const { palette } = useTheme();
  const [voiceGreeting, setVoiceGreeting] = useVoiceGreetingSetting();
  const [voiceReply, setVoiceReply] = useVoiceReplySetting();
  const [speechSpeed, setSpeechSpeed] = useSpeechSpeedSetting();
  const [calendarSettings, updateCalendarSettings] = useCalendarSettings();
  const [waveSettings, updateWave] = useVoiceWaveSettings();
  const { displayName, initials } = useCurrentUser();
  const { data: profile } = useProfile();
  const updateProfile = useUpdateProfile();
  // Les rubriques de la page se rangent dans la marge 2 ; un appui y amène (Yann, 14 décembre).
  const scrollRef = useRef<ScrollView>(null);
  const [wrapperY, setWrapperY] = useState(0);
  const [positions, setPositions] = useState<Record<string, number>>({});
  const registerSection = useCallback(
    (title: string, y: number) =>
      setPositions((previous) => (previous[title] === y ? previous : { ...previous, [title]: y })),
    [],
  );
  const sectionTitles = Object.entries(positions)
    .sort((left, right) => left[1] - right[1])
    .map(([title]) => title);
  const sectionKey = sectionTitles.join("|");
  useEffect(() => {
    publishSidebarSlot(
      <SettingsNav
        titles={sectionTitles}
        onSelect={(title) =>
          scrollRef.current?.scrollTo({
            y: Math.max(0, wrapperY + (positions[title] ?? 0) - 8),
            animated: true,
          })
        }
      />,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seuls les titres et les positions comptent
  }, [sectionKey, wrapperY, positions]);
  useEffect(() => () => publishSidebarSlot(null), []);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);

  const health = useQuery({ queryKey: ["health"], queryFn: () => api.health.check() });

  const [draftPseudo, setDraftPseudo] = useState<string | null>(null);
  const savedPseudo = profile?.displayName ?? "";
  // Tant que le champ n'a pas été touché, il suit la valeur du serveur : sinon
  // il resterait vide le temps que le profil arrive.
  const pseudo = draftPseudo ?? savedPseudo;
  const trimmedPseudo = pseudo.trim();
  const canSavePseudo = trimmedPseudo.length > 0 && trimmedPseudo !== savedPseudo;

  const [draftName, setDraftName] = useState<string | null>(null);
  const savedName = profile?.preferences.assistantName ?? "";
  const assistantName = draftName ?? savedName;
  const trimmedName = assistantName.trim();
  const canSaveName = trimmedName.length > 0 && trimmedName !== savedName;

  const [draftCity, setDraftCity] = useState<string | null>(null);
  const savedCity = profile?.preferences.city ?? "";
  const city = draftCity ?? savedCity;
  const trimmedCity = city.trim();
  const canSaveCity = trimmedCity !== savedCity;

  const theme = profile?.preferences.theme ?? "system";
  const accent = profile?.preferences.assistantColor ?? DEFAULT_ACCENT;
  const scope = profile?.preferences.scope;
  const dayPartBounds = profile?.preferences.dayPartBounds ?? DEFAULT_DAY_PART_BOUNDS;

  // La pastille « Personnalisée » se rouvre d'elle-même si la couleur active
  // n'est déjà aucun des huit presets — sans quoi choisir une teinte brute
  // puis revenir sur cet écran ferait croire qu'elle a été perdue.
  const presetAccent = ASSISTANT_ACCENTS.find(
    (option) => option.value.toLowerCase() === accent.toLowerCase(),
  );
  const [customRequested, setCustomRequested] = useState(false);
  const showColorPicker = customRequested || !presetAccent;

  // Tant que rien n'a été choisi, c'est le modèle du serveur qui répond : on
  // coche l'entrée qui lui correspond plutôt que de n'en cocher aucune, sans
  // quoi la page laisserait croire qu'aucun modèle n'est actif.
  const chosenModel = profile?.preferences.llmModel ?? null;
  const servedModel = health.data ? toCatalogueModel(health.data.llm.model) : null;
  const activeModel = chosenModel ?? servedModel;
  const activeModelChoice = ASSISTANT_MODELS.find((model) => model.id === activeModel);

  return (
    <ScreenShell title="Réglages" maxWidth={FORM_MAX_WIDTH} scrollRef={scrollRef}>
      <SectionPositions.Provider value={registerSection}>
        <View className="gap-8 pb-8" onLayout={(event) => setWrapperY(event.nativeEvent.layout.y)}>
          <Section title="Compte">
            <View className="flex-row items-center gap-3 px-4 py-4">
              <Avatar alt={`Avatar de ${displayName}`} className="size-11">
                <AvatarFallback className="bg-primary">
                  <Text className="text-base font-semibold text-primary-foreground">
                    {initials}
                  </Text>
                </AvatarFallback>
              </Avatar>
              <View className="min-w-0 flex-1">
                <Text className="text-base font-semibold" numberOfLines={1}>
                  {displayName}
                </Text>
                <Text className="text-sm text-muted-foreground" numberOfLines={1}>
                  {profile?.email ?? ""}
                </Text>
              </View>
            </View>

            <SettingRow label="Pseudo" hint="Le nom affiché dans le bandeau." wide>
              <SaveableInput
                value={pseudo}
                onChangeText={setDraftPseudo}
                canSave={canSavePseudo}
                saving={updateProfile.isPending}
                onSave={() => updateProfile.mutate({ displayName: trimmedPseudo })}
                placeholder="Votre pseudo"
                maxLength={80}
                autoComplete="name"
                textContentType="nickname"
                accessibilityLabel="Pseudo"
              />
            </SettingRow>

            <ActionRow icon={LogOut} label="Se déconnecter" onPress={() => void signOut()} />
          </Section>

          <Section title="Assistant">
            <SettingRow label="Nom" hint="Comment il se présente dans vos conversations." wide>
              <SaveableInput
                value={assistantName}
                onChangeText={setDraftName}
                canSave={canSaveName}
                saving={updateProfile.isPending}
                onSave={() => updateProfile.mutate({ assistantName: trimmedName })}
                placeholder="Jean-Claude"
                maxLength={40}
                accessibilityLabel="Nom de l'assistant"
              />
            </SettingRow>

            <SettingRow
              label="Modèle"
              // Le bénéfice du modèle actif, sous le libellé : le menu fermé
              // n'en montre que le nom, qui ne dit rien à qui ne les connaît pas.
              hint={
                activeModelChoice
                  ? `${activeModelChoice.benefit}${activeModelChoice.sovereign ? " Hébergé en Europe." : ""}`
                  : "Aucun de ces modèles n'est actif pour l'instant : choisissez-en un."
              }
              wide
            >
              <Select
                value={activeModel}
                options={ASSISTANT_MODELS.map((model) => ({
                  value: model.id,
                  label: model.label,
                  badge: model.free
                    ? { text: "Gratuit", tone: "good" as const }
                    : { text: "Payant", tone: "bad" as const },
                  description: model.sovereign
                    ? `${model.benefit} Hébergé en Europe.`
                    : model.benefit,
                }))}
                onChange={(id) => updateProfile.mutate({ llmModel: id })}
                placeholder="Choisir un modèle"
                disabled={updateProfile.isPending}
                accessibilityLabel="Modèle"
              />
            </SettingRow>

            <SettingRow
              label="Langue"
              hint="La langue dans laquelle il vous répond et vous parle. L'application elle-même reste en français pour l'instant."
              wide
            >
              <Select
                value={profile?.preferences.language ?? "fr"}
                options={LANGUAGES.map((code) => ({ value: code, label: LANGUAGE_NAMES[code] }))}
                onChange={(code) => updateProfile.mutate({ language: code })}
                placeholder="Choisir une langue"
                disabled={updateProfile.isPending}
                accessibilityLabel="Langue de l'assistant"
              />
            </SettingRow>
          </Section>

          <Section title="Apparence">
            <SettingRow label="Thème" stackOnPhone>
              <SegmentedControl
                options={THEMES}
                value={theme}
                onChange={(value) => updateProfile.mutate({ theme: value })}
              />
            </SettingRow>

            <SettingRow
              label="Taille du texte"
              hint="Agrandit ou réduit tout le texte et les boutons de l'application. Sur téléphone, ce réglage arrive bientôt."
              stackOnPhone
            >
              <SegmentedControl
                options={FONT_SCALE_OPTIONS}
                value={profile?.preferences.fontScale ?? "normal"}
                onChange={(value) => updateProfile.mutate({ fontScale: value })}
              />
            </SettingRow>

            <SettingRow
              label="Espacement des lignes de la conversation"
              hint="L'écart entre les lignes du texte des réponses : paragraphes et puces. « Normal » est l'espacement d'origine."
            >
              <Select
                value={profile?.preferences.conversationSpacing ?? "normal"}
                options={SPACING_OPTIONS}
                onChange={(value) => updateProfile.mutate({ conversationSpacing: value })}
                placeholder="Choisir un espacement"
                disabled={updateProfile.isPending}
                accessibilityLabel="Espacement des lignes de la conversation"
              />
            </SettingRow>

            <SettingRow
              label="Espacement des lignes de la Todo du calendrier"
              hint="L'écart entre les lignes : titre, tâches et sous-tâches. « Normal » est l'espacement d'origine."
            >
              <Select
                value={profile?.preferences.todoSpacing ?? "normal"}
                options={SPACING_OPTIONS}
                onChange={(value) => updateProfile.mutate({ todoSpacing: value })}
                placeholder="Choisir un espacement"
                disabled={updateProfile.isPending}
                accessibilityLabel="Espacement des lignes de la Todo du calendrier"
              />
            </SettingRow>

            <View className="gap-3 px-4 py-3">
              <RowLabel
                label="Couleur"
                hint={
                  presetAccent && !showColorPicker
                    ? `${presetAccent.label} · bandeau, bulles et boutons.`
                    : "Personnalisée · bandeau, bulles et boutons."
                }
              />

              {/* Chaque pastille montre la couleur telle qu'elle apparaîtra en
                thème clair et en thème sombre : c'est sur ces deux aplats
                qu'elle se voit vraiment — bannière et bulles — et l'un des deux
                seul ne dit rien du rendu de l'autre. Le cercle plein au centre
                donne la teinte franche, celle des boutons. */}
              <View className="flex-row flex-wrap gap-3" accessibilityRole="radiogroup">
                {ASSISTANT_ACCENTS.map((option) => {
                  const color = option.value;
                  const selected = !showColorPicker && color.toLowerCase() === accent.toLowerCase();

                  return (
                    <Pressable
                      key={option.value}
                      onPress={() => {
                        setCustomRequested(false);
                        updateProfile.mutate({ assistantColor: color });
                      }}
                      disabled={updateProfile.isPending}
                      // Une rangée de pastilles de 44 pt paraîtrait grossière ;
                      // le `hitSlop` rétablit la cible tactile sans grossir le
                      // dessin, comme sur les boutons de la barre latérale.
                      hitSlop={(MIN_TOUCH_TARGET - SWATCH_SIZE) / 2}
                      style={[
                        styles.swatch,
                        { borderColor: selected ? color : palette.border },
                        selected && styles.swatchSelected,
                      ]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      accessibilityLabel={option.label}
                    >
                      <View style={styles.swatchHalves}>
                        <View
                          style={[
                            styles.swatchHalf,
                            { backgroundColor: softenAccent(color, "light") },
                          ]}
                        />
                        <View
                          style={[styles.swatchHalf, { backgroundColor: previewDarkHalf(color) }]}
                        />
                      </View>
                      <View style={[styles.swatchCore, { backgroundColor: color }]} />
                    </Pressable>
                  );
                })}

                {/* Neuvième pastille, hors du catalogue fermé : elle ouvre le
                  sélecteur libre plutôt que d'appliquer une teinte à elle
                  seule, et se coche d'elle-même quand la couleur active n'est
                  déjà aucun des huit presets. */}
                <Pressable
                  onPress={() => setCustomRequested(true)}
                  disabled={updateProfile.isPending}
                  hitSlop={(MIN_TOUCH_TARGET - SWATCH_SIZE) / 2}
                  style={[
                    styles.swatch,
                    {
                      backgroundColor: palette.surface,
                      borderColor: showColorPicker ? accent : palette.border,
                    },
                    showColorPicker && styles.swatchSelected,
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: showColorPicker }}
                  accessibilityLabel="Couleur personnalisée"
                >
                  <Icon as={Palette} size={18} className="text-muted-foreground" />
                </Pressable>
              </View>

              {showColorPicker ? (
                <ColorPicker
                  value={accent}
                  onChange={(hex) => updateProfile.mutate({ assistantColor: hex })}
                />
              ) : null}
            </View>
          </Section>

          <Section
            title="Ce qu'il peut vous proposer"
            description="Il propose toujours, il n'agit jamais seul : vous acceptez ou vous ignorez d'un geste. Ce qui est désactivé ici ne vous sera plus proposé."
          >
            {CAPABILITIES.map((capability) => (
              <SettingRow
                key={capability.key}
                label={capability.label}
                hint={capability.hint}
                soon={capability.soon}
              >
                <Switch
                  value={scope?.[capability.key] ?? true}
                  onValueChange={(value) =>
                    updateProfile.mutate({ scope: { [capability.key]: value } })
                  }
                  disabled={!scope || updateProfile.isPending}
                  accessibilityLabel={capability.label}
                />
              </SettingRow>
            ))}
          </Section>

          <Section title="Ma journée">
            <SettingRow
              label="Point du matin à"
              hint="L'heure où Jean-Claude vous écrit ce qui est prévu aujourd'hui. 8h par défaut."
              wide
            >
              <Select
                value={String(profile?.preferences.morningBriefHour ?? 8)}
                options={MORNING_BRIEF_HOUR_CHOICES.map((hour) => ({
                  value: String(hour),
                  label: `${hour}h`,
                }))}
                onChange={(hour) => updateProfile.mutate({ morningBriefHour: Number(hour) })}
                placeholder="Choisir une heure"
                disabled={updateProfile.isPending}
                accessibilityLabel="Heure du point du matin"
              />
            </SettingRow>

            <SettingRow
              label="Ville"
              hint="Pour la météo du point du matin : seul le nom de la ville est envoyé au service météo. Vous pouvez aussi la dire à Jean-Claude."
              wide
            >
              <SaveableInput
                value={city}
                onChangeText={setDraftCity}
                canSave={canSaveCity}
                saving={updateProfile.isPending}
                // Vider le champ efface la ville.
                onSave={() =>
                  updateProfile.mutate({ city: trimmedCity === "" ? null : trimmedCity })
                }
                placeholder="Lyon"
                maxLength={80}
                autoComplete="postal-address-locality"
                textContentType="addressCity"
                accessibilityLabel="Ville"
              />
            </SettingRow>

            <SettingRow
              label="L'après-midi commence à"
              hint="Avant, c'est le matin. Sert à ranger vos listes dans le calendrier."
              wide
            >
              <Select
                value={String(dayPartBounds.afternoonFrom)}
                options={AFTERNOON_FROM_CHOICES.map((hour) => ({
                  value: String(hour),
                  label: `${hour}h`,
                }))}
                onChange={(hour) =>
                  updateProfile.mutate({
                    dayPartBounds: { ...dayPartBounds, afternoonFrom: Number(hour) },
                  })
                }
                placeholder="Choisir une heure"
                disabled={updateProfile.isPending}
                accessibilityLabel="Heure de début de l'après-midi"
              />
            </SettingRow>

            <SettingRow label="Le soir commence à" hint="Midi et 19h par défaut." wide>
              <Select
                value={String(dayPartBounds.eveningFrom)}
                options={EVENING_FROM_CHOICES.map((hour) => ({
                  value: String(hour),
                  label: `${hour}h`,
                }))}
                onChange={(hour) =>
                  updateProfile.mutate({
                    dayPartBounds: { ...dayPartBounds, eveningFrom: Number(hour) },
                  })
                }
                placeholder="Choisir une heure"
                disabled={updateProfile.isPending}
                accessibilityLabel="Heure de début du soir"
              />
            </SettingRow>
          </Section>

          <Section title="Calendrier">
            <SettingRow
              label="Vue à l'ouverture"
              hint="La vue sur laquelle le calendrier s'ouvre chaque fois que vous y revenez."
              stackOnPhone
            >
              <SegmentedControl
                options={CALENDAR_VIEWS}
                value={profile?.preferences.calendarDefaultView ?? "todo"}
                onChange={(value) => updateProfile.mutate({ calendarDefaultView: value })}
              />
            </SettingRow>
          </Section>

          <Section
            title="Onde de la voix"
            description="Dessinez l'onde qui s'affiche quand Jean-Claude vous parle. Réglage de cet appareil seulement."
          >
            <View className="px-4 py-3">
              <WavePreview settings={waveSettings} />
            </View>
            <WaveStylePicker settings={waveSettings} onChange={(style) => updateWave({ style })} />
            <WavePalettePicker settings={waveSettings} onChange={updateWave} />
            <SettingRow label="Sens du dégradé" stackOnPhone>
              <SegmentedControl
                options={[
                  { value: "horizontal", label: "Horizontal" },
                  { value: "vertical", label: "Vertical" },
                ]}
                value={waveSettings.gradient}
                onChange={(gradient) => updateWave({ gradient })}
              />
            </SettingRow>
            <SettingRow label="Épaisseur du trait" stackOnPhone>
              <SegmentedControl
                options={[
                  { value: "fine", label: "Fin" },
                  { value: "medium", label: "Moyen" },
                  { value: "bold", label: "Épais" },
                ]}
                value={waveSettings.thickness}
                onChange={(thickness) => updateWave({ thickness })}
              />
            </SettingRow>
            <SettingRow label="Vitesse de vibration" stackOnPhone>
              <SegmentedControl
                options={[
                  { value: "slow", label: "Lente" },
                  { value: "normal", label: "Normale" },
                  { value: "fast", label: "Rapide" },
                ]}
                value={waveSettings.speed}
                onChange={(speed) => updateWave({ speed })}
              />
            </SettingRow>
            <SettingRow
              label="Suivre le rythme de la voix"
              hint="L'onde gonfle et retombe avec la voix. Décochée, elle ondule à amplitude constante."
            >
              <Switch
                value={waveSettings.followVoice}
                onValueChange={(followVoice) => updateWave({ followVoice })}
                accessibilityLabel="Suivre le rythme de la voix"
              />
            </SettingRow>
            <SettingRow label="Halo lumineux" hint="Une lueur douce autour du trait.">
              <Switch
                value={waveSettings.glow}
                onValueChange={(glow) => updateWave({ glow })}
                accessibilityLabel="Halo lumineux"
              />
            </SettingRow>
            <SettingRow
              label="Onde en miroir"
              hint="Symétrique de part et d'autre de l'axe central."
            >
              <Switch
                value={waveSettings.mirror}
                onValueChange={(mirror) => updateWave({ mirror })}
              />
            </SettingRow>
            <SettingRow
              label="Voile sur l'application"
              hint="Plus il est sombre, mieux l'onde se détache de ce qu'il y a derrière."
              stackOnPhone
            >
              <SegmentedControl
                options={[
                  { value: "light", label: "Léger" },
                  { value: "medium", label: "Moyen" },
                  { value: "deep", label: "Sombre" },
                ]}
                value={waveSettings.backdrop}
                onChange={(backdrop) => updateWave({ backdrop })}
              />
            </SettingRow>
            <SettingRow label="Revenir au dessin d'origine">
              <Pressable
                onPress={() => updateWave(DEFAULT_WAVE_SETTINGS)}
                accessibilityRole="button"
                accessibilityLabel="Revenir au dessin d'origine de l'onde"
              >
                <Text className="text-sm font-medium text-primary">Réinitialiser</Text>
              </Pressable>
            </SettingRow>
          </Section>

          <Section title="Gestion du calendrier">
            <SettingRow
              label="Premier jour de la semaine"
              hint="Réglage de cet appareil seulement."
              stackOnPhone
            >
              <SegmentedControl
                options={[
                  { value: "1", label: "Lundi" },
                  { value: "0", label: "Dimanche" },
                ]}
                value={String(calendarSettings.weekStart)}
                onChange={(value) => updateCalendarSettings({ weekStart: value === "0" ? 0 : 1 })}
              />
            </SettingRow>

            <SettingRow
              label="La grille commence à"
              hint="Première heure montrée dans les vues Jour et Semaine."
              wide
            >
              <Select
                value={String(calendarSettings.gridStart)}
                options={GRID_START_CHOICES.map((hour) => ({
                  value: String(hour),
                  label: `${hour}h`,
                }))}
                onChange={(hour) => updateCalendarSettings({ gridStart: Number(hour) })}
                placeholder="Choisir une heure"
                accessibilityLabel="Heure de début de la grille"
              />
            </SettingRow>

            <SettingRow label="La grille s'arrête à" hint="Minuit par défaut." wide>
              <Select
                value={String(calendarSettings.gridEnd)}
                options={GRID_END_CHOICES.map((hour) => ({
                  value: String(hour),
                  label: hour === 24 ? "Minuit" : `${hour}h`,
                }))}
                onChange={(hour) => updateCalendarSettings({ gridEnd: Number(hour) })}
                placeholder="Choisir une heure"
                accessibilityLabel="Heure de fin de la grille"
              />
            </SettingRow>

            <SettingRow
              label="Trait de l'heure actuelle"
              hint="Une ligne rouge qui avance dans la colonne d'aujourd'hui, en vues Jour et Semaine."
            >
              <Switch
                value={calendarSettings.nowLine}
                onValueChange={(value) => updateCalendarSettings({ nowLine: value })}
                accessibilityLabel="Trait de l'heure actuelle"
              />
            </SettingRow>
          </Section>

          <Section title="Rappels">
            <SettingRow
              label="Me rappeler dans le canal Jean-Claude"
              hint="À l'heure d'un rappel de rendez-vous, Jean-Claude vous écrit dans son canal permanent. Les notifications viendront ensuite."
            >
              <Switch
                value={profile?.preferences.remindInChannel ?? true}
                onValueChange={(value) => updateProfile.mutate({ remindInChannel: value })}
                disabled={!profile || updateProfile.isPending}
                accessibilityLabel="Me rappeler dans le canal Jean-Claude"
              />
            </SettingRow>
            <SettingRow
              label="Me rappeler par e-mail"
              hint="À l'heure d'un rappel de rendez-vous, vous recevez aussi un e-mail à l'adresse de votre compte."
            >
              <Switch
                value={profile?.preferences.remindByEmail ?? true}
                onValueChange={(value) => updateProfile.mutate({ remindByEmail: value })}
                disabled={!profile || updateProfile.isPending}
                accessibilityLabel="Me rappeler par e-mail"
              />
            </SettingRow>
          </Section>

          <Section title="Voix">
            <SettingRow
              label="Me parler à l'ouverture"
              hint="Quand Jean-Claude m'a écrit (le point du matin, un rappel), une fenêtre animée me lit le message quelques secondes après mon arrivée. Sur ordinateur, un premier appui lance le son. Réglage de cet appareil seulement."
            >
              <Switch
                value={voiceGreeting}
                onValueChange={setVoiceGreeting}
                accessibilityLabel="Me parler à l'ouverture"
              />
            </SettingRow>
            <SettingRow
              label="Lire les réponses à voix haute"
              hint="Je lui écris, Jean-Claude me répond à voix haute à la fin de chaque réponse, avec la voix choisie ci-dessous. Réglage de cet appareil seulement."
            >
              <Switch
                value={voiceReply}
                onValueChange={setVoiceReply}
                accessibilityLabel="Lire les réponses à voix haute"
              />
            </SettingRow>
            <SettingRow
              label="Vitesse de la voix"
              hint="Plus vite ou plus lentement, sans changer la hauteur de la voix. Réglage de cet appareil seulement."
              wide
            >
              <Select
                value={speechSpeed}
                options={SPEECH_SPEEDS.map((speed) => ({ value: speed.id, label: speed.label }))}
                onChange={(id: SpeechSpeedId) => setSpeechSpeed(id)}
                placeholder="Normale"
                accessibilityLabel="Vitesse de la voix"
              />
            </SettingRow>
            <Separator />
            <View className="px-4 pt-3">
              <Text className="text-sm font-semibold">Voix de Jean-Claude</Text>
              <Text className="text-xs text-muted-foreground">
                Une seule voix, partout où Jean-Claude parle. Un appui la choisit et la fait
                entendre : « {SPEECH_PREVIEW_SENTENCE} ». Réglage de cet appareil seulement.
              </Text>
            </View>
            <SpeechVoicePicker />
          </Section>

          <Section title="Jean-Claude et moi">
            <ActionRow
              icon={Brain}
              label="Ce que Jean-Claude sait de moi"
              hint="Ce qu'il retient de vos goûts et de vos habitudes : à relire, corriger ou supprimer."
              onPress={() => setMemoryOpen(true)}
              chevron
            />
          </Section>

          <Section title="Aide">
            <ActionRow
              icon={MessageSquareText}
              label="Donner votre avis"
              hint="Une idée, une gêne, un bug : tout nous intéresse."
              onPress={() => setFeedbackOpen(true)}
              chevron
            />
          </Section>

          {/* À part et en dernier : une action irréversible ne se range pas
            parmi les réglages qu'on bascule sans y penser. */}
          <Section>
            <SettingRow
              label="Supprimer mon compte"
              hint="Efface définitivement vos conversations, dossiers, listes et calendrier."
              destructive
            >
              <Button
                variant="outline"
                size="sm"
                onPress={() => setDeleteAccountOpen(true)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Supprimer mon compte"
              >
                <Text className="text-destructive">Supprimer</Text>
              </Button>
            </SettingRow>
          </Section>

          {updateProfile.isError ? (
            <Text className="text-sm text-destructive">
              Vos réglages n'ont pas pu être enregistrés. Réessayez.
            </Text>
          ) : null}
        </View>
      </SectionPositions.Provider>

      <FeedbackDialog open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
      {memoryOpen ? <MemoryDialog onClose={() => setMemoryOpen(false)} /> : null}
      <AccountDeleteDialog open={deleteAccountOpen} onClose={() => setDeleteAccountOpen(false)} />
    </ScreenShell>
  );
}

/**
 * Groupe de réglages : un titre, puis ses lignes dans une carte.
 *
 * Le filet entre deux lignes est posé ici plutôt que par chaque ligne : une
 * ligne conditionnelle qui disparaît n'y laisse ni trait orphelin ni double
 * trait.
 */
/** La page y apprend où commence chaque rubrique, pour que la marge puisse y amener. */
const SectionPositions = createContext<(title: string, y: number) => void>(() => undefined);

function Section({
  title,
  description,
  children,
}: {
  title?: string;
  description?: string;
  children: ReactNode;
}) {
  const rows = Children.toArray(children);
  const register = useContext(SectionPositions);

  return (
    <View
      className="gap-3"
      onLayout={(event) => {
        if (title) register(title, event.nativeEvent.layout.y);
      }}
    >
      {title ? (
        <View className="gap-1 px-1">
          <Text className="text-base font-semibold" role="heading">
            {title}
          </Text>
          {description ? (
            <Text className="text-sm text-muted-foreground">{description}</Text>
          ) : null}
        </View>
      ) : null}

      <View className="overflow-hidden rounded-xl border border-border bg-card">
        {rows.map((row, index) => (
          <Fragment key={index}>
            {index > 0 ? <Separator /> : null}
            {row}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

function RowLabel({
  label,
  hint,
  soon = false,
  destructive = false,
}: {
  label: string;
  hint?: string | undefined;
  soon?: boolean | undefined;
  destructive?: boolean;
}) {
  return (
    <View className="min-w-0 flex-1 gap-0.5">
      <View className="flex-row flex-wrap items-center gap-2">
        <Text className={cn("text-sm font-medium", destructive && "text-destructive")}>
          {label}
        </Text>
        {soon ? (
          <View className="rounded-full bg-muted px-2 py-0.5">
            <Text className="text-xs font-medium text-muted-foreground">Bientôt</Text>
          </View>
        ) : null}
      </View>
      {hint ? <Text className="text-sm text-muted-foreground">{hint}</Text> : null}
    </View>
  );
}

/**
 * Ligne « libellé / contrôle ».
 *
 * `wide` réserve au contrôle une largeur fixe — un champ ou un menu qui
 * prendrait sa largeur naturelle ferait onduler la colonne de droite d'une
 * ligne à l'autre. Sur téléphone, il passe sous le libellé : à côté, il ne
 * resterait de place ni à l'un ni à l'autre.
 */
function SettingRow({
  label,
  hint,
  soon,
  destructive,
  wide = false,
  stackOnPhone = false,
  children,
}: {
  label: string;
  hint?: string;
  soon?: boolean | undefined;
  destructive?: boolean;
  wide?: boolean;
  /**
   * Sur téléphone, le contrôle passe sous le libellé sans largeur imposée : un
   * sélecteur à plusieurs segments (Thème, Taille du texte) écrasait sinon la
   * description en une lettre par ligne et débordait de la carte (Yann, 2 décembre).
   */
  stackOnPhone?: boolean;
  children: ReactNode;
}) {
  const compact = useBreakpoint() === "compact";
  const stacked = (wide || stackOnPhone) && compact;

  return (
    <View
      className={cn("gap-3 px-4 py-3", stacked ? "flex-col" : "flex-row items-center gap-4")}
      style={{ minHeight: MIN_TOUCH_TARGET + 12 }}
    >
      <RowLabel
        label={label}
        hint={hint}
        soon={soon}
        {...(destructive !== undefined ? { destructive } : {})}
      />
      <View className={cn(wide && (stacked ? "w-full" : "w-64"), stacked && "self-start")}>
        {children}
      </View>
    </View>
  );
}

/** Ligne entière cliquable — ouvre une fenêtre ou déclenche une action. */
function ActionRow({
  icon,
  label,
  hint,
  onPress,
  chevron = false,
}: {
  icon: LucideIcon;
  label: string;
  hint?: string;
  onPress: () => void;
  chevron?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center gap-3 px-4 py-3 active:bg-accent web:hover:bg-accent"
      style={{ minHeight: MIN_TOUCH_TARGET + 12 }}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Icon as={icon} size={18} className="text-muted-foreground" />
      <RowLabel label={label} hint={hint} />
      {chevron ? <Icon as={ChevronRight} size={16} className="text-muted-foreground" /> : null}
    </Pressable>
  );
}

/**
 * Champ d'identité à enregistrement explicite.
 *
 * Explicite plutôt qu'à la perte de focus : sur un champ d'identité,
 * l'utilisateur doit voir qu'il a validé. Le bouton n'apparaît qu'une fois la
 * valeur modifiée — grisé en permanence, il ajoutait deux boutons inertes à la
 * page — et disparaît à l'enregistrement, ce qui vaut confirmation.
 */
function SaveableInput({
  canSave,
  saving,
  onSave,
  ...inputProps
}: ComponentProps<typeof Input> & {
  canSave: boolean;
  saving: boolean;
  onSave: () => void;
}) {
  return (
    <View className="flex-row gap-2">
      <Input
        {...inputProps}
        onSubmitEditing={() => {
          if (canSave && !saving) onSave();
        }}
        returnKeyType="done"
        // 44 pt, la hauteur du menu Modèle : les contrôles de la colonne de
        // droite s'alignent d'une ligne à l'autre.
        className="h-11 flex-1 sm:h-11"
      />
      {canSave ? (
        <Button
          disabled={saving}
          onPress={onSave}
          className="h-11 sm:h-11"
          accessibilityRole="button"
        >
          <Text>Enregistrer</Text>
        </Button>
      ) : null}
    </View>
  );
}

/**
 * Aperçu de la moitié sombre de la pastille — cet écran seulement.
 *
 * `softenAccent(color, "dark")` mélange à 72 % de noir : c'est le bon aplat
 * pour une grande surface (bulles, calendrier), mais sur un disque de 20 px il
 * écrase la teinte au point de rendre les huit pastilles indiscernables les
 * unes des autres. Un mélange plus léger, propre à cet aperçu : l'aplat réel
 * du reste de l'app garde `softenAccent`, inchangé.
 */
function previewDarkHalf(hex: string): string {
  const normalized = hex.replace("#", "");
  if (normalized.length !== 6) return hex;

  const kept = 0.55;
  const channel = (offset: number) =>
    Math.round(parseInt(normalized.slice(offset, offset + 2), 16) * kept);

  return `#${[0, 2, 4].map((offset) => channel(offset).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Pastille de couleur.
 *
 * En `StyleSheet` et non en classes utilitaires : les deux moitiés se
 * superposent en absolu et la teinte vient d'une donnée, pas d'un jeton — les
 * classes ne sauraient pas l'exprimer sans style en ligne de toute façon.
 */
const SWATCH_SIZE = 36;

const styles = StyleSheet.create({
  swatch: {
    width: SWATCH_SIZE,
    height: SWATCH_SIZE,
    borderRadius: SWATCH_SIZE / 2,
    borderWidth: 2,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  swatchSelected: { borderWidth: 3 },
  swatchHalves: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: "row",
  },
  swatchHalf: { flex: 1 },
  swatchCore: { width: SWATCH_SIZE / 2.5, height: SWATCH_SIZE / 2.5, borderRadius: SWATCH_SIZE },
});
