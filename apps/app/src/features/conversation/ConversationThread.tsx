import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import type { AppScreen, Conversation, Message, MessageInputMode, Suggestion } from "@jc/domain";
import { fontSize, fontWeight, lineHeight, MIN_TOUCH_TARGET, radius, spacing } from "@jc/design";
import { FONT_FAMILY } from "@/shared/lib/fonts";
import { useBreakpoint } from "@/shared/hooks/use-breakpoint";
import { useDetailPane } from "@/shared/providers/detail-pane";
import { useTheme } from "@/shared/providers/theme-provider";
import { Markdown } from "@/shared/ui/Markdown";
import { contentColumn, READING_MAX_WIDTH } from "@/shared/ui/screen-shell";
import { Composer } from "./Composer";
import { useAttachmentPicker } from "./hooks/use-attachment-picker";
import { useComposerAttachments } from "./hooks/use-composer-attachments";
import {
  THREAD_PAGE_SIZE,
  type TurnSpeech,
  useConversationThread,
} from "./hooks/use-conversation-thread";
import { VoiceWindow } from "@/features/voice/VoiceWindow";
import { useSpeech, type LiveSpeech } from "./hooks/use-speech";
import { useVoiceReplySetting } from "@/shared/lib/voice-reply-setting";
import { useSuggestions } from "./hooks/use-suggestions";
import { MessageRow } from "./MessageRow";
import { QuestionCard } from "./QuestionCard";
import { ResolvedSuggestionNote, SuggestionCard } from "./SuggestionCard";
import { SuggestionPointer } from "./SuggestionPaneBody";
import { SwitchAsideCard } from "./SwitchAsideCard";
import { ThinkingIndicator } from "./ThinkingIndicator";

/** Distance au bas du fil en deçà de laquelle on reste collé pendant le stream. */
const STICK_THRESHOLD = 64;

/**
 * Durée laissée à un défilement animé pour arriver en bas — un peu plus que
 * ce que prennent les navigateurs pour quelques centaines de points.
 */
const GLIDE_MS = 700;

export type ConversationThreadProps = {
  conversationId: string;
  /**
   * Message à envoyer dès l'ouverture. Renseigné quand le canal permanent a
   * basculé la demande ici (A.10) : l'utilisateur n'a pas à la retaper.
   */
  initialDraft?: string | undefined;
  /**
   * Pièces jointes déjà uploadées depuis l'écran d'accueil, à lier au premier
   * message. Même mécanisme que `initialDraft` : l'upload a eu lieu avant
   * qu'une conversation n'existe, il ne reste qu'à l'y rattacher.
   */
  initialAttachmentIds?: string[] | undefined;
  /**
   * Phrase posée en tête du fil. Le canal permanent y dit à quoi il sert :
   * sans elle, rien ne le distinguait d'une nouvelle conversation (A.10).
   */
  intro?: string;
};

/** Chaque écran que le serveur peut ouvrir sur un ordre dit dans le fil, et sa route. */
const SCREEN_ROUTES: Record<AppScreen, string> = {
  mail: "/mail",
  settings: "/settings",
  collaboration: "/collaboration",
};

const DEFAULT_INTRO = "Écrivez ce que vous avez en tête. Le rangement viendra ensuite.";

/**
 * Fil de conversation : historique et saisie.
 *
 * Sert aussi bien une conversation classique que le canal permanent Jean-Claude
 * (A.10) — c'est la même donnée et la même interaction ; seul le périmètre des
 * réponses change, et il est borné côté serveur.
 *
 * N'utilise pas `ScreenScaffold` : celui-ci enveloppe son contenu dans un
 * `ScrollView`, et une `FlatList` imbriquée dans un `ScrollView` perd la
 * virtualisation.
 */
export function ConversationThread({
  conversationId,
  initialDraft,
  initialAttachmentIds,
  intro = DEFAULT_INTRO,
}: ConversationThreadProps) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  // Le fil porte son propre défilement, mais suit la colonne des autres
  // écrans : sans cela, le shell et le fil borneraient chacun à leur façon.
  const column = contentColumn(useBreakpoint() === "compact", READING_MAX_WIDTH);
  const router = useRouter();
  const [draft, setDraft] = useState("");
  const listRef = useRef<FlatList<ThreadItem>>(null);
  const inputRef = useRef<TextInput>(null);
  /**
   * Collé en bas tant que l'utilisateur n'a pas remonté le fil : un jeton
   * qui arrive, ou une carte qui s'ouvre, ne doit pas l'arracher à ce qu'il
   * relit. ChatGPT, Claude et Perplexity font de même (§4.2). Renvoyer un
   * message recolle — c'est le geste qui dit « je veux voir la suite ».
   */
  const stickToBottom = useRef(true);
  /**
   * Le fil défile en glissant plutôt qu'en sautant : vrai une fois un tour
   * terminé, faux pendant le suivant.
   *
   * Ce qui arrive en fin de tour — carte de proposition, carte de question —
   * arrive d'un bloc. Rejoindre le bas sans animation faisait alors sauter de
   * 300 points le texte qu'on était en train de lire, davantage que la moitié
   * d'un écran de téléphone : c'est la « remontée du texte » signalée en usage
   * réel. Pendant le flux au contraire le texte avance d'une ligne à la fois,
   * et une animation ne ferait que le mettre en retard sur le modèle.
   */
  const glide = useRef(false);
  const hadTurn = useRef(false);
  /**
   * Instant où le défilement animé en cours doit être arrivé. D'ici là, ses
   * positions intermédiaires, loin du bas, ne sont pas un utilisateur qui
   * remonte le fil — les lire ainsi cesserait de le suivre en plein trajet.
   */
  const glidingUntil = useRef(0);
  const attachments = useComposerAttachments();
  const picker = useAttachmentPicker(attachments.add, inputRef);
  // Question écartée d'un « Passer », retenue par identifiant de message : le
  // fil se recharge, la carte ne doit pas revenir pour autant.
  const [skippedQuestion, setSkippedQuestion] = useState<string | null>(null);

  // La question voyage jusqu'au nouveau fil, qui s'en charge à l'ouverture :
  // c'est ce qui permet de réutiliser le tour de dialogue ordinaire, réponse
  // en flux comprise, plutôt que d'inventer un second chemin.
  const goToDedicatedConversation = useCallback(
    (conversation: Conversation, content: string) => {
      router.push({ pathname: "/chat/[id]", params: { id: conversation.id, draft: content } });
    },
    [router],
  );

  // Le message n'a pas atteint le serveur : le rendre au champ plutôt que de
  // le laisser disparaître avec l'échec. Sans écraser ce que l'utilisateur a pu
  // retaper entre-temps.
  const restoreDraft = useCallback((content: string) => {
    setDraft((current) => (current.length > 0 ? current : content));
  }, []);

  // Réponse dite à voix haute, si l'utilisateur l'a demandé (Réglages › Voix). Pilotée par la boucle
  // de réception du tour, pas par un effet de cet écran : quand on quitte le fil pour ses mails, le
  // tour continue et la voix aussi, jusqu'à la fin de la réponse. Elle démarre dès la première
  // phrase finie ; sans voix du serveur (mobile, autre langue), elle lit à la fin.
  const [replyAloud] = useVoiceReplySetting();
  const voice = useRef<{
    aloud: boolean;
    startLive: () => LiveSpeech | null;
    read: (messageId: string, content: string) => void;
  }>({ aloud: false, startLive: () => null, read: () => undefined });
  const live = useRef<LiveSpeech | null>(null);
  const armed = useRef(false);
  const turnSpeech = useRef<TurnSpeech>({
    onStart: () => {
      armed.current = voice.current.aloud;
      live.current = armed.current ? voice.current.startLive() : null;
    },
    onText: (text) => live.current?.feed(text),
    onDone: (message) => {
      if (!armed.current) return;
      armed.current = false;
      const current = live.current;
      live.current = null;
      if (current) current.end(message.id, message.content);
      else voice.current.read(message.id, message.content);
    },
    onFail: () => {
      armed.current = false;
      live.current?.end(null, "");
      live.current = null;
    },
  }).current;

  // Rempli plus bas, une fois le volet connu : le flux l'appelle dès que Jean-Claude
  // commence une proposition (Yann, 1er décembre : « rien n'est instantané »).
  const proposing = useRef<() => void>(() => undefined);
  const navigating = useRef<(action: "open" | "close", page?: boolean) => void>(() => undefined);
  const {
    messages,
    loadOlder,
    send,
    submit,
    edit,
    retry,
    stop,
    switchAside,
    streamingText,
    pendingUserText,
  } = useConversationThread(
    conversationId,
    goToDedicatedConversation,
    restoreDraft,
    () => proposing.current(),
    (action, page) => navigating.current(action, page),
    turnSpeech,
    (screen, accountId) =>
      router.push(
        (screen === "mail" && accountId
          ? `/mail?account=${accountId}`
          : SCREEN_ROUTES[screen]) as never,
      ),
  );
  const olderCursor = messages.data?.nextCursor ?? null;
  const { pending, resolved, resolve, loaded: suggestionsLoaded } = useSuggestions(conversationId);
  const pane = useDetailPane();

  // Quand le volet existe, la proposition s'y ouvre toute seule dès qu'elle
  // arrive (décision de Yann, 12 novembre). Seules les propositions apparues
  // après l'ouverture du fil comptent : rouvrir une conversation ne doit pas
  // rouvrir d'office une proposition laissée de côté.
  const knownPending = useRef<Set<string> | null>(null);
  const { available: paneAvailable, open: openPane, close: closePane } = pane;
  proposing.current = () => {
    if (paneAvailable) openPane({ kind: "proposing", conversationId });
  };
  // Le serveur décide d'ouvrir ou de fermer le volet ; l'écran ne fait que le traduire.
  navigating.current = (action, page) => {
    // Le volet de droite d'abord (Yann, 22 décembre : « par défaut juste le volet, pas la page en
    // entier dans l'immédiat »). Là où il n'existe pas (téléphone), la page Calendrier en Todo.
    if (!paneAvailable) {
      if (action === "open" && page) router.push("/calendar?view=todo" as never);
      return;
    }
    if (action === "open") openPane({ kind: "todo" });
    else closePane();
  };
  // Le tour fini sans carte (proposition écartée), « Jean-Claude écrit… » ne doit pas
  // rester affiché : la carte, quand elle arrive, a remplacé ce volet entre-temps.
  useEffect(() => {
    if (send.isPending) return;
    if (pane.content?.kind !== "proposing" || pane.content.conversationId !== conversationId)
      return;
    const timer = setTimeout(closePane, PROPOSING_GRACE_MS);
    return () => clearTimeout(timer);
  }, [send.isPending, pane.content, conversationId, closePane]);

  // Le volet ne garde pas la proposition d'un fil que l'on quitte : elle
  // n'aurait plus de contexte à côté.
  const paneContent = useRef(pane.content);
  paneContent.current = pane.content;
  useEffect(
    () => () => {
      const shown = paneContent.current;
      if (
        (shown?.kind === "suggestion" || shown?.kind === "proposing") &&
        shown.conversationId === conversationId
      )
        closePane();
    },
    [conversationId, closePane],
  );
  useEffect(() => {
    if (!suggestionsLoaded) return;
    const known = knownPending.current;
    knownPending.current = new Set(pending.map((suggestion) => suggestion.id));
    if (known === null || !paneAvailable) return;
    const fresh = pending.find((suggestion) => !known.has(suggestion.id));
    if (fresh) openPane({ kind: "suggestion", conversationId, suggestionId: fresh.id });
  }, [pending, suggestionsLoaded, paneAvailable, openPane, conversationId]);
  const { speakingId, toggle: toggleSpeech, startLive, prefetch: prefetchSpeech } = useSpeech();
  // Réponse rejouée en mode assistant vocal (bouton du message) : fenêtre animée par-dessus le fil.
  const [voiceReplay, setVoiceReplay] = useState<{ id: string; content: string } | null>(null);
  const openVoiceAssistant = useCallback(
    (messageId: string, content: string) => {
      // Une lecture en cours du même message se coupe : la fenêtre repart du début.
      if (speakingId === messageId) toggleSpeech(messageId, content);
      setVoiceReplay({ id: messageId, content });
    },
    [speakingId, toggleSpeech],
  );
  voice.current = { aloud: replyAloud, startLive, read: toggleSpeech };

  const failure = messages.error ?? send.error ?? resolve.error ?? switchAside.error;

  // Messages et propositions tranchées sont refondus en une seule suite,
  // ordonnée par date : ce que l'assistant a fait se relit au moment où il l'a
  // fait, pas empilé au bas du fil. Ce qui attend encore un geste reste en
  // pied de liste, là où l'utilisateur écrit.
  //
  // `previous` est calculé ici, une fois pour toute la liste, plutôt que dans
  // `renderItem` à partir de l'index : sans quoi `renderItem` devrait fermer
  // sur `items` entier et changerait d'identité à chaque message, empêchant
  // `React.memo(MessageRow)` de sauter le rendu des lignes inchangées.
  // Ce que Jean-Claude a déjà écrit dans le fil : une carte qui reprend mot pour
  // mot la phrase juste au-dessus la tait (décision A3, Yann, 2 décembre).
  const spoken = useMemo(
    () =>
      new Set(
        (messages.data?.items ?? [])
          .filter((message) => message.role === "assistant")
          .map((message) => message.content.trim()),
      ),
    [messages.data],
  );

  const items = useMemo((): ThreadItem[] => {
    const sorted = [
      ...(messages.data?.items ?? []).map((message): ThreadItem => ({ id: message.id, message })),
      ...resolved.map((suggestion): ThreadItem => ({ id: suggestion.id, suggestion })),
    ].sort((a, b) => itemDate(a) - itemDate(b));

    return sorted.map((item, index) => ({ ...item, previous: sorted[index - 1]?.message }));
  }, [messages.data, resolved]);

  // Réponses proposées sous la dernière question de l'assistant, tant qu'elle
  // n'a pas reçu de réponse : un message plus récent, une réponse en cours de
  // frappe ou un « Passer » la referment.
  const question = useMemo(() => {
    const items = messages.data?.items ?? [];
    const last = items[items.length - 1];
    if (!last || last.role !== "assistant" || !last.choices || last.id === skippedQuestion) {
      return null;
    }
    // Le texte entier ne sert qu'aux messages antérieurs à l'enregistrement de
    // la question : la carte le tronque à deux lignes.
    return { id: last.id, text: last.question ?? last.content, choices: last.choices };
  }, [messages.data, skippedQuestion]);

  const askable = question !== null && streamingText === null && pendingUserText === null;

  // `useRef` et non l'état d'envoi : revenir sur ce fil ne doit pas renvoyer la
  // question une seconde fois, alors que le paramètre de route est toujours là.
  const autoSent = useRef(false);
  useEffect(() => {
    if ((!initialDraft && !initialAttachmentIds?.length) || autoSent.current) return;
    autoSent.current = true;
    // Les pièces jointes viennent de l'écran d'accueil, déjà uploadées : elles
    // ne transitent pas par l'état local `attachments` de ce fil.
    submit(initialDraft ?? "", "text", initialAttachmentIds ?? []);
  }, [initialDraft, initialAttachmentIds, submit]);

  // Le rendu Markdown se met en page après le commit qui déclenche cet
  // événement — sur web, react-native-web traduit en DOM réel, dont la mise
  // en page suit son propre cycle de peinture. Reporter d'une frame laisse
  // cette mise en page se terminer avant de recalculer la fin de liste ;
  // sans quoi le défilement atterrit sur la hauteur d'avant, et la fin du
  // dernier message reste masquée par la saisie — surtout sensible sur le
  // tout dernier jeton d'une réponse, celui qui referme souvent une liste.
  const scrollToEndSoon = useCallback(() => {
    if (!stickToBottom.current) return;
    const animated = glide.current;
    if (animated) glidingUntil.current = Date.now() + GLIDE_MS;
    const scroll = () => {
      const list = listRef.current;
      if (!list) return;
      // Web : `scrollToEnd` s'arrête 28 pt avant la fin (il ignore le `gap` et le `padding` de la
      // liste) : la carte de proposition, dernière du fil, restait coupée sous la saisie (Yann,
      // 12 décembre). On va donc jusqu'au bas réel du défilement.
      const node = Platform.OS === "web" ? list.getScrollableNode() : null;
      if (node instanceof HTMLElement) {
        // Pas `node.scrollTo(...)` : react-native-web pose sa propre version sur le nœud, qui lit
        // `{ x, y }` et ignore `top` — le fil sautait tout en haut. On appelle celle du navigateur.
        Reflect.apply(Element.prototype.scrollTo, node, [
          { top: node.scrollHeight, behavior: animated ? "smooth" : "auto" },
        ]);
        return;
      }
      list.scrollToEnd({ animated });
    };
    requestAnimationFrame(() => {
      scroll();
      // Web : le Markdown se met en page après la première frame. Sans une
      // seconde, le défilement atterrit sur la hauteur d'avant et le dernier
      // jeton reste masqué par la saisie.
      if (Platform.OS === "web") requestAnimationFrame(scroll);
    });
  }, []);

  const onThreadScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const atBottom =
      contentSize.height - layoutMeasurement.height - contentOffset.y <= STICK_THRESHOLD;
    if (!atBottom && Date.now() < glidingUntil.current) return;
    stickToBottom.current = atBottom;
  }, []);

  // Avant la peinture : la carte de question se monte dans le rendu même où
  // le tour se termine, et le défilement qu'elle déclenche doit déjà glisser.
  const turnInFlight = streamingText !== null || pendingUserText !== null;
  useLayoutEffect(() => {
    if (turnInFlight) hadTurn.current = true;
    glide.current = !turnInFlight && hadTurn.current;
  }, [turnInFlight]);

  // Suivre `streamingText` recale la liste à chaque arrivée de texte : le
  // pied de liste grandit d'un jeton à la fois, `onContentSizeChange` seul
  // accuserait un train de retard.
  useEffect(() => {
    if (streamingText === null && pendingUserText === null) return;
    scrollToEndSoon();
  }, [streamingText, pendingUserText, scrollToEndSoon]);

  const sendDraft = useCallback(
    (inputMode: MessageInputMode) => {
      const content = draft.trim();
      const attachmentIds = attachments.readyIds;
      if ((!content && attachmentIds.length === 0) || send.isPending || attachments.uploading)
        return;
      stickToBottom.current = true;
      setDraft("");
      attachments.reset();
      // Un « ok » qui valide la carte en attente se décide côté serveur : le message part comme
      // tout autre et laisse sa trace dans le fil.
      submit(content, inputMode, attachmentIds);
    },
    [draft, send.isPending, submit, attachments],
  );

  // Ne dépend ni de `items` (voir le calcul de `previous` ci-dessus) ni de
  // `switchAside`/`send` en entier : ces deux mutations sont de nouveaux
  // objets à chaque rendu, seules leurs propriétés `mutate` et `isPending`
  // comptent ici.
  const renderItem = useCallback(
    ({ item }: { item: ThreadItem }) => {
      if (!item.message) return <ResolvedSuggestionNote suggestion={item.suggestion} />;

      const message = item.message;

      return (
        <>
          <MessageRow
            message={message}
            answeredQuestion={answeredQuestion(message, item.previous)}
            onRetry={retry}
            onEdit={edit}
            busy={send.isPending}
            speaking={speakingId === message.id}
            onToggleSpeech={toggleSpeech}
            onPrefetchSpeech={prefetchSpeech}
            onVoiceAssistant={openVoiceAssistant}
          />

          {/* Le canal permanent propose, l'utilisateur valide (§12.1, A.10). La
              question restée sans réponse part avec lui : il n'a pas à la
              retaper dans le fil qui l'accueille. */}
          {message.redirectTitle !== null && message.redirectAcceptedAt === null ? (
            <SwitchAsideCard
              title={message.redirectTitle}
              isPending={switchAside.isPending}
              onSwitch={() =>
                switchAside.mutate({
                  messageId: message.id,
                  draft: item.previous?.role === "user" ? item.previous.content : "",
                })
              }
            />
          ) : null}
        </>
      );
    },
    [
      retry,
      edit,
      send.isPending,
      switchAside.mutate,
      switchAside.isPending,
      speakingId,
      toggleSpeech,
      prefetchSpeech,
      openVoiceAssistant,
    ],
  );

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: palette.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {messages.isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={palette.accent} />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={[styles.list, column]}
          onContentSizeChange={scrollToEndSoon}
          // La carte de question se pose entre le fil et la saisie : elle ne
          // change pas la hauteur du contenu, seulement celle de la fenêtre.
          onLayout={scrollToEndSoon}
          onScroll={onThreadScroll}
          scrollEventThrottle={16}
          // Par défaut, `FlatList` ne rend que 10 éléments au montage, en
          // partant du début — les plus anciens messages, la liste étant triée
          // par date croissante. Le premier `scrollToEnd` n'atteignait alors
          // que leur fin à eux, jamais le dernier échange. Rendre toute la
          // page chargée dès le montage fait atterrir ce premier défilement au
          // bon endroit.
          initialNumToRender={THREAD_PAGE_SIZE}
          keyboardShouldPersistTaps="handled"
          // En en-tête et non en état vide : la phrase reste au-dessus du fil
          // une fois les premiers messages échangés, au lieu de disparaître dès
          // le premier envoi — elle défile avec le reste, sans être fixée.
          ListHeaderComponent={
            <>
              <Text style={[styles.intro, { color: palette.textMuted }]}>{intro}</Text>
              {/* Un bouton plutôt qu'un chargement au défilement : les messages
                  arrivent au-dessus de ceux qu'on lit, et sur web la liste ne
                  sait pas garder sa position quand son contenu grandit par le
                  haut — le texte sauterait sous les yeux. */}
              {olderCursor ? (
                <Pressable
                  onPress={() => loadOlder.mutate(olderCursor)}
                  disabled={loadOlder.isPending}
                  accessibilityRole="button"
                  style={styles.older}
                >
                  {loadOlder.isPending ? (
                    <ActivityIndicator color={palette.accent} />
                  ) : (
                    <Text
                      style={[
                        styles.olderText,
                        { color: loadOlder.error ? palette.danger : palette.accent },
                      ]}
                    >
                      {loadOlder.error
                        ? "Le chargement a échoué. Réessayer"
                        : "Afficher les messages précédents"}
                    </Text>
                  )}
                </Pressable>
              ) : null}
            </>
          }
          // Rendu `null` quand il n'y a rien à montrer : un pied vide compterait
          // malgré tout dans l'espacement de la liste.
          ListFooterComponent={
            streamingText === null &&
            pending.length === 0 &&
            pendingUserText === null &&
            !send.isPending ? null : (
              <View style={styles.footer} onLayout={scrollToEndSoon}>
                {/* Le message tel qu'il vient d'être tapé, en attendant que le
                    serveur renvoie sa version enregistrée. Même apparence que
                    les autres : rien ne doit signaler à l'utilisateur qu'il
                    regarde un état transitoire. */}
                {pendingUserText === null ? null : (
                  <View
                    style={[
                      styles.bubble,
                      { alignSelf: "flex-end", backgroundColor: palette.accentSoft },
                    ]}
                  >
                    <Text style={[styles.bubbleText, { color: palette.accentSoftText }]}>
                      {pendingUserText}
                    </Text>
                  </View>
                )}

                {streamingText ? (
                  <View style={[styles.bubble, styles.plain]}>
                    <Markdown>{streamingText}</Markdown>
                  </View>
                ) : null}

                {/* L'assistant propose, il n'exécute pas : les dossiers ne sont
                    créés que si l'utilisateur touche « Créer » (§12.1). */}
                {pending.map((suggestion) =>
                  pane.available ? (
                    // Déjà ouverte à droite : le renvoi ne ferait que redire la même chose.
                    pane.content?.kind === "suggestion" &&
                    pane.content.suggestionId === suggestion.id ? null : (
                      <SuggestionPointer
                        key={suggestion.id}
                        suggestion={suggestion}
                        repeatsThread={spoken.has(suggestion.message.trim())}
                        onOpen={() =>
                          pane.open({
                            kind: "suggestion",
                            conversationId,
                            suggestionId: suggestion.id,
                          })
                        }
                        onDismiss={() => resolve.mutate({ id: suggestion.id, action: "dismiss" })}
                      />
                    )
                  ) : (
                    <SuggestionCard
                      key={suggestion.id}
                      suggestion={suggestion}
                      repeatsThread={spoken.has(suggestion.message.trim())}
                      pendingAction={
                        resolve.isPending && resolve.variables?.id === suggestion.id
                          ? resolve.variables.action
                          : null
                      }
                      onAccept={(input) =>
                        resolve.mutate({
                          id: suggestion.id,
                          action: "accept",
                          ...input,
                        })
                      }
                      onDismiss={() => resolve.mutate({ id: suggestion.id, action: "dismiss" })}
                    />
                  ),
                )}

                {/* Tout le tour, et pas seulement jusqu'au premier jeton : après
                    le texte, le serveur prépare encore la proposition et le fil
                    la relit — un temps mort signalé par Yann. Sous les cartes,
                    pour que celle qui arrive en fin de tour se pose au-dessus
                    de la roue au lieu de la pousser. Même emplacement d'un bout
                    à l'autre du tour : le compteur n'est jamais remis à zéro.
                    La marge de bulle n'est pas décorative : sur web,
                    `scrollToEnd` s'arrête 28 pt avant la fin (il ignore le
                    `gap` et le `padding` de la liste), et sans elle la ligne
                    passait à moitié sous la saisie dès que le fil défile. */}
                {send.isPending ? (
                  <View style={[styles.bubble, styles.plain, styles.thinking]}>
                    <ThinkingIndicator />
                  </View>
                ) : null}
              </View>
            )
          }
        />
      )}

      {failure ? (
        <View style={[styles.errorBar, { borderColor: palette.border }]}>
          <Text style={[styles.errorText, { color: palette.danger }]}>{errorMessage(failure)}</Text>
          {/* Un échec de chargement se rejoue ; un échec d'envoi, non — le
              message est le plus souvent déjà enregistré, et l'API n'offre pas
              de relancer le modèle seul. Proposer « Réessayer » ici le
              dupliquerait. Quand rien n'a été enregistré, le texte est rendu au
              champ de saisie et l'utilisateur le renvoie lui-même. Une
              proposition refusée par le serveur se rejoue depuis sa carte. */}
          <Pressable
            onPress={() => {
              if (messages.error) {
                void messages.refetch();
                return;
              }
              send.reset();
              resolve.reset();
              switchAside.reset();
            }}
            accessibilityRole="button"
            style={styles.retry}
          >
            <Text style={[styles.retryText, { color: palette.accent }]}>
              {messages.error ? "Réessayer" : "Fermer"}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {askable && question ? (
        <View style={[styles.question, column]}>
          <QuestionCard
            question={question.text}
            choices={question.choices}
            onChoose={(choice) => {
              setSkippedQuestion(question.id);
              submit(choice);
            }}
            onWrite={() => inputRef.current?.focus()}
            onSkip={() => setSkippedQuestion(question.id)}
          />
        </View>
      ) : null}

      <View style={[styles.composer, column, { paddingBottom: spacing.md + insets.bottom }]}>
        <Composer
          value={draft}
          onChangeText={setDraft}
          onSubmit={sendDraft}
          // Le libellé dit que la carte n'oblige à rien : on peut toujours
          // répondre à côté de ce qui est proposé.
          placeholder={askable ? "Ou répondre directement…" : "Votre message"}
          busy={send.isPending}
          onStop={stop}
          inputRef={inputRef}
          attachments={attachments.items}
          onRemoveAttachment={attachments.remove}
          picker={picker}
        />

        {/* Sous le champ et non dans le fil : la mention vaut pour toutes les
            réponses, elle ne commente pas la dernière. C'est là que ChatGPT,
            Claude et Perplexity la posent (§4.2). */}
        <Text style={[styles.disclaimer, { color: palette.textMuted }]}>
          Jean-Claude comme tout non-humain peut faire des erreurs. Veuillez vérifier les réponses.
        </Text>
      </View>

      {voiceReplay ? (
        <VoiceWindow message={voiceReplay} startAlone onClose={() => setVoiceReplay(null)} />
      ) : null}
    </KeyboardAvoidingView>
  );
}

/**
 * Une entrée du fil : un message, ou la trace d'une proposition tranchée. La
 * seconde forme n'a pas de `message`, ce qui suffit à les distinguer.
 *
 * `previous` porte le message de l'entrée précédente dans le fil trié, quand
 * il y en a un — calculé une fois avec le tri plutôt que relu par index.
 */
type ThreadItem = (
  | { id: string; message: Message; suggestion?: undefined }
  | { id: string; message?: undefined; suggestion: Suggestion }
) & { previous?: Message };

/**
 * La question à laquelle ce message répond, quand la réponse a été choisie
 * d'un appui sous une carte de questions.
 *
 * Reconstituée à l'affichage et non enregistrée : c'est bien la réponse seule
 * que l'utilisateur a envoyée, et la dupliquer en base ferait deux textes à
 * tenir cohérents. Relue plus haut dans le fil, « Oui » ne dirait plus à quoi
 * il répondait.
 *
 * La question seule, jamais le texte entier du message : recopié après « Q : »,
 * celui-ci plaçait toute la réponse de l'assistant dans la bulle de
 * l'utilisateur, comme s'il l'avait écrite. Sans question enregistrée — les
 * messages plus anciens —, la réponse se lit seule.
 */
function answeredQuestion(message: Message, previous: Message | undefined): string | null {
  if (message.role !== "user" || !previous || previous.role !== "assistant") return null;
  return previous.choices?.includes(message.content) ? previous.question : null;
}

function itemDate(item: ThreadItem): number {
  return new Date(item.message ? item.message.createdAt : item.suggestion.createdAt).getTime();
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Une erreur est survenue.";
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },
  list: { padding: spacing.lg, gap: spacing.md },
  bubble: {
    maxWidth: "85%",
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
  },
  footer: { gap: spacing.md },
  /**
   * Réponse de l'assistant : sans fond, elle n'a plus de raison d'être bornée
   * à 85 % ni d'être rentrée de son propre padding — elle se lit sur toute la
   * colonne, alignée sur les autres textes de l'écran.
   */
  // Sans fond, le remplissage vertical ne servait qu'à creuser l'écart avec le
  // message suivant : 52 à 60 pt entre deux messages, contre 40 entre une réponse
  // et sa carte (audit du 2 décembre). Retiré, le rythme devient régulier.
  plain: { alignSelf: "flex-start", maxWidth: "100%", paddingHorizontal: 0, paddingVertical: 0 },
  bubbleText: { fontFamily: FONT_FAMILY, fontSize: fontSize.md, lineHeight: lineHeight.md },
  thinking: { paddingVertical: spacing.md },
  intro: {
    fontFamily: FONT_FAMILY,
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
    // Une mention de cinq lignes pleine largeur se lisait comme un mur gris :
    // bornée, elle se pose en note au-dessus du fil.
    maxWidth: 520,
    alignSelf: "center",
    textAlign: "center",
    marginBottom: spacing.md,
  },
  older: {
    minHeight: MIN_TOUCH_TARGET,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.md,
  },
  olderText: { fontFamily: FONT_FAMILY, fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
  errorBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
  },
  errorText: { fontFamily: FONT_FAMILY, fontSize: fontSize.sm, flexShrink: 1 },
  retry: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
  },
  retryText: { fontFamily: FONT_FAMILY, fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
  question: { paddingHorizontal: spacing.md, paddingTop: spacing.md },
  composer: { padding: spacing.md },
  disclaimer: {
    fontFamily: FONT_FAMILY,
    fontSize: fontSize.xs,
    textAlign: "center",
    marginTop: spacing.sm,
  },
});

/** Temps laissé à la carte pour arriver après la fin du tour, avant de refermer le volet. */
const PROPOSING_GRACE_MS = 2_500;
