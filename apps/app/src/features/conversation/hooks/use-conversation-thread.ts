import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import type {
  AppScreen,
  Conversation,
  Message,
  MessageInputMode,
  MessageStreamEvent,
  Paginated,
} from "@jc/domain";
import { api } from "@/shared/lib/api";
import { applyDeviceSettings } from "@/shared/lib/apply-device-settings";
import { PROFILE_KEY } from "@/shared/hooks/use-profile";
import { ASSISTANT_CHANNEL_KEY } from "@/features/navigation/use-sidebar-data";

/**
 * Nombre de messages chargés à l'ouverture du fil.
 *
 * Exportée : le fil s'en sert aussi pour forcer `FlatList` à tout rendre dès
 * le montage, sans quoi le défilement initial n'atteindrait que la fin de ce
 * qu'elle a rendu en premier — les plus anciens messages, pas les plus récents.
 */
export const THREAD_PAGE_SIZE = 50;

/**
 * Ce qui déclenche un tour de dialogue.
 *
 * Les trois produisent la même suite d'événements et ne diffèrent que par ce
 * qu'ils demandent au serveur de faire du fil avant d'appeler le modèle : une
 * seule mutation les porte donc toutes.
 */
type Turn =
  | { kind: "send"; content: string; inputMode: MessageInputMode; attachmentIds: string[] }
  | { kind: "edit"; messageId: string; content: string }
  | { kind: "retry"; messageId: string };

/**
 * Fil d'une conversation : lecture de l'historique et envoi d'un message.
 *
 * Le message de l'utilisateur s'affiche en deux temps. D'abord tel qu'il a été
 * tapé, hors du cache, dès l'appui sur « Envoyer » : rien ne justifie de lui
 * faire attendre un aller-retour réseau pour relire son propre texte. Puis le
 * serveur, qui l'écrit en base *avant* d'interroger le modèle, le renvoie comme
 * premier événement du flux : la version persistée entre alors dans le cache et
 * la provisoire disparaît, dans le même rendu — jamais les deux à la fois.
 */
/** Ce que le fil dit à la voix pendant un tour (lecture à voix haute des réponses). */
export type TurnSpeech = {
  onStart: () => void;
  /** Le texte reçu jusqu'ici, en entier. */
  onText: (textSoFar: string) => void;
  /** La réponse enregistrée : fin normale du tour. */
  onDone: (message: Message) => void;
  /** Le tour s'est arrêté sans réponse complète. */
  onFail: () => void;
};

export function useConversationThread(
  conversationId: string,
  /**
   * Appelé quand l'utilisateur a validé la bascule proposée par le canal
   * permanent (A.10) : la conversation dédiée vient d'être ouverte, il reste à
   * y emmener l'utilisateur avec sa question.
   */
  onSwitched?: (conversation: Conversation, content: string) => void,
  /**
   * Appelé quand le tour a échoué **avant** que le serveur n'enregistre le
   * message : il n'existe alors nulle part, et l'écran peut le rendre à
   * l'utilisateur. Après l'enregistrement, au contraire, le renvoyer le
   * dupliquerait.
   */
  onLostBeforeSending?: (content: string) => void,
  /** Jean-Claude commence à préparer une proposition : l'écran peut ouvrir la Todo. */
  onProposing?: () => void,
  /** Le serveur ordonne d'ouvrir ou de fermer le volet (« ouvre le volet », « ferme-le »). */
  onNavigate?: (action: "open" | "close", page?: boolean) => void,
  /**
   * Suit le tour pour le dire à voix haute. Appelé depuis la boucle de réception, pas depuis un
   * effet de l'écran : la voix doit continuer jusqu'au bout quand on quitte le fil pour les mails.
   */
  speech?: TurnSpeech,
  /** Le serveur ordonne d'ouvrir un écran (« ouvre mes mails »). */
  onGoto?: (screen: AppScreen, accountId?: string) => void,
) {
  const queryClient = useQueryClient();

  /**
   * Le fil est-il à l'écran ?
   *
   * Une réponse arrive souvent après qu'on a quitté le fil pour un autre : la
   * pile garde l'écran monté sous le suivant, ou le démonte, et dans les deux
   * cas le tour se termine quand même. Relu en fin de tour, ce drapeau évite de
   * marquer lue une réponse que personne n'a vue — la pastille ne s'allumait
   * alors jamais.
   */
  const focused = useIsFocused();
  const onScreen = useRef(focused);
  useEffect(() => {
    onScreen.current = focused;
    return () => {
      onScreen.current = false;
    };
  }, [focused]);

  /**
   * Génération en cours, pour pouvoir l'interrompre.
   *
   * Le serveur écrit dans son `finally` le texte déjà produit : couper le flux
   * ne perd donc pas la réponse partielle, elle revient à l'invalidation de fin
   * de tour.
   */
  const abort = useRef<AbortController | null>(null);

  /**
   * Réponse en cours de génération. Volontairement hors du cache React Query :
   * ce n'est pas encore une donnée serveur, et l'y écrire la ferait survivre à
   * une invalidation qui, elle, doit repartir de la base.
   */
  const [streamingText, setStreamingText] = useState<string | null>(null);

  /**
   * Message que l'utilisateur vient d'envoyer, affiché avant que le serveur ne
   * l'ait confirmé.
   *
   * Sans lui, la bulle n'apparaît qu'au retour de l'écriture en base : sur une
   * connexion ordinaire, on voit le champ se vider et rien s'afficher pendant
   * une seconde. Le texte n'est pas écrit dans le cache — il vit à côté, et
   * cède la place à la version persistée dès qu'elle arrive, ce qui interdit
   * le doublon.
   */
  const [pendingUserText, setPendingUserText] = useState<string | null>(null);

  /**
   * Pages plus anciennes que l'utilisateur a dévoilées, par conversation.
   *
   * Une référence et non un état : seule la relecture du fil en a besoin, et
   * elle ne doit pas changer la clé du cache, que six endroits écrivent
   * directement. Indexée par conversation, parce que le même écran peut passer
   * d'un fil à l'autre sans être démonté.
   */
  const olderPages = useRef(new Map<string, number>());

  const messages = useQuery({
    queryKey: ["conversation", conversationId, "messages"],
    queryFn: () => fetchThread(conversationId, olderPages.current.get(conversationId) ?? 0),
  });

  /**
   * Dévoile la page précédente du fil (50 messages), en tête de ce qui est
   * déjà affiché. Les messages déjà présents ne sont pas redemandés.
   */
  const loadOlder = useMutation({
    mutationFn: (cursor: string) =>
      api.conversations.messages(conversationId, { cursor, limit: THREAD_PAGE_SIZE }),
    onSuccess: (page) => {
      olderPages.current.set(conversationId, (olderPages.current.get(conversationId) ?? 0) + 1);
      queryClient.setQueryData<Paginated<Message>>(
        ["conversation", conversationId, "messages"],
        (current) => {
          if (!current) return current;
          const known = new Set(current.items.map((item) => item.id));
          return {
            items: [...page.items.filter((item) => !known.has(item.id)), ...current.items],
            nextCursor: page.nextCursor,
          };
        },
      );
    },
  });

  /**
   * Marque la conversation comme lue quand le fil passe à l'écran (pastille de
   * la barre latérale) : à l'ouverture, mais aussi au retour sur un fil resté
   * monté sous un autre. Sans bloquer l'affichage du fil si l'appel échoue.
   */
  const markRead = useMutation({
    mutationFn: () => api.conversations.markRead(conversationId),
    // La pastille disparaît tout de suite : le trigger SQL peut encore
    // remonter l'ancien compteur le temps que `invalidateQueries` revienne.
    onMutate: () => clearUnread(queryClient, conversationId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["conversations"] }),
  });
  useEffect(() => {
    if (focused) markRead.mutate();
  }, [focused, conversationId, markRead.mutate]);

  const send = useMutation({
    mutationFn: async (turn: Turn) => {
      // Seul l'envoi a un message à montrer avant le serveur : une correction
      // ou une reprise partent d'un texte qui est déjà à l'écran.
      if (turn.kind === "send") setPendingUserText(turn.content);
      setStreamingText("");

      // Le serveur efface la suite du fil avant de rejouer : sans ce raccord,
      // les messages qu'il vient de supprimer resteraient affichés pendant
      // toute la génération, sous la réponse qui les remplace.
      if (turn.kind !== "send") {
        queryClient.setQueryData<Paginated<Message>>(
          ["conversation", conversationId, "messages"],
          (current) => (current ? { ...current, items: truncated(current.items, turn) } : current),
        );
      }

      const controller = new AbortController();
      abort.current = controller;

      speech?.onStart();
      /** Texte reçu jusqu'ici, en entier : la voix le suit phrase par phrase. */
      let accumulated = "";
      /** Le serveur a-t-il confirmé avoir enregistré le message ? */
      let stored = false;
      /** Du texte est-il arrivé ? Le tour s'est-il conclu de lui-même ? */
      let streamed = false;
      let closed = false;

      try {
        for await (const event of turnEvents(conversationId, turn, controller.signal)) {
          if (event.type === "message") {
            // Le serveur vient de persister le message de l'utilisateur, avant
            // même d'interroger le modèle. L'écrire dans le cache le fait
            // apparaître aussitôt : sans cela, il n'arrivait qu'avec
            // l'invalidation de fin de tour, soit plusieurs secondes après avoir
            // été tapé — le temps d'écrire la réponse.
            queryClient.setQueryData<Paginated<Message>>(
              ["conversation", conversationId, "messages"],
              (current) => {
                if (!current) return current;
                if (current.items.some((item) => item.id === event.message.id)) return current;
                return { ...current, items: [...current.items, event.message] };
              },
            );
            // Dans le même rendu que l'insertion : la bulle provisoire disparaît
            // à l'instant où la persistée la remplace, sans clignotement.
            setPendingUserText(null);
            stored = true;
          } else if (event.type === "proposing") {
            onProposing?.();
          } else if (event.type === "navigate") {
            onNavigate?.(event.action, event.page);
          } else if (event.type === "goto") {
            onGoto?.(event.screen, event.accountId);
          } else if (event.type === "device_settings") {
            // « Accélère la voix » : un réglage de l'appareil, appliqué ici, sans carte ni volet.
            applyDeviceSettings(event.device);
          } else if (event.type === "text") {
            streamed = true;
            accumulated += event.text;
            setStreamingText((current) => (current ?? "") + event.text);
            speech?.onText(accumulated);
          } else if (event.type === "done") {
            closed = true;
            speech?.onDone(event.message);
          } else if (event.type === "error") {
            // L'échec survient après le premier octet : il ne peut plus prendre
            // la forme d'un code HTTP, il arrive donc dans le flux.
            throw new Error(event.message);
          }
        }
      } catch (error) {
        // Une génération que l'utilisateur a lui-même coupée n'est pas un
        // échec : le serveur a conservé le texte déjà produit, et
        // l'invalidation de fin de tour le ramènera à l'écran.
        speech?.onFail();
        if (!controller.signal.aborted) throw error;
        return;
      }
      // Un flux fini sans `done` (coupé en route) : la voix lit ce qui est arrivé, puis se ferme.
      if (!closed) speech?.onFail();

      // Rien n'a été enregistré : le message n'existe que dans cet appel, et le
      // rendre à l'utilisateur est la seule façon de ne pas le perdre. Après
      // l'enregistrement, au contraire, le renvoyer le dupliquerait. Une
      // reprise n'a rien à rendre — son texte est resté en base.
      if (!stored && turn.kind === "send") onLostBeforeSending?.(turn.content);

      // Le serveur clôt par `done` dès qu'il a produit du texte, et le fait
      // depuis un `finally` : du texte sans `done`, c'est un flux coupé en
      // route. Sans ce contrôle, une réponse tronquée se présentait exactement
      // comme une réponse complète.
      if (streamed && !closed) {
        throw new Error("La réponse a été interrompue : elle s'affiche telle qu'elle est arrivée.");
      }
    },
    // `onSettled` et non `onSuccess` : le serveur écrit le message de
    // l'utilisateur avant d'interroger le modèle. Si le moteur échoue, le
    // message existe malgré tout en base — ne pas rafraîchir le fil le ferait
    // disparaître de l'écran alors qu'il sera bien là au rechargement.
    onSettled: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["conversation", conversationId, "messages"],
      });
      // Dans le même rendu que l'insertion, et avant les autres invalidations
      // : plus tard, la bulle en cours resterait affichée à côté de sa version
      // persistée le temps de leurs allers-retours réseau, et le message
      // semblerait dupliqué le temps d'un battement.
      setStreamingText(null);
      // Filet : un tour interrompu avant l'événement `message` laisserait
      // sinon la bulle provisoire à l'écran indéfiniment.
      setPendingUserText(null);
      // Ce tour vient de répondre dans le fil ouvert : ça compte comme lu.
      // Sans ce geste, le trigger de `unread_count` remonterait la pastille de
      // cette même conversation dans la barre latérale alors qu'elle est sous
      // les yeux — `markRead` n'est sinon rejoué qu'au retour sur le fil, pas
      // après chacun de ses tours. Seulement s'il est toujours à l'écran : sa
      // pastille est justement ce qui signale une réponse arrivée ailleurs.
      if (onScreen.current) {
        await api.conversations.markRead(conversationId);
        clearUnread(queryClient, conversationId);
      }
      // Le tri de la liste des conversations dépend de `lastMessageAt`, que
      // ce tour vient de déplacer.
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      // Le titre a pu être posé par l'assistant pendant ce tour (§5.2).
      await queryClient.invalidateQueries({ queryKey: ["conversation", conversationId] });
      // Le tour a pu produire une proposition de l'assistant (§12.1) : elle
      // n'arrive pas dans le flux, elle se relit.
      await queryClient.invalidateQueries({
        queryKey: ["conversation", conversationId, "suggestions"],
      });
      // Un « ok » validé par le serveur crée des listes ou des rendez-vous : les vues les relisent.
      await queryClient.invalidateQueries({ queryKey: ["taskLists"] });
      await queryClient.invalidateQueries({ queryKey: ["calendar"] });
      // Le tour a pu clore la conversation d'accueil et écrire ce qu'elle a
      // appris (§6.3) : sans relecture, l'écran continuerait d'offrir de la
      // passer. Une requête de plus est négligeable à l'échelle d'un appel au
      // modèle.
      await queryClient.invalidateQueries({ queryKey: PROFILE_KEY });
      abort.current = null;
    },
  });

  /**
   * Ouvre la conversation dédiée que le canal permanent a proposée (A.10).
   *
   * L'échange bascule alors hors du contexte du canal, côté serveur : le fil
   * est relu pour que la carte de validation disparaisse.
   */
  const switchAside = useMutation({
    mutationFn: (input: { messageId: string; draft: string }) =>
      api.conversations.switchAside(conversationId, input.messageId),
    onSuccess: async (conversation, input) => {
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      await queryClient.invalidateQueries({
        queryKey: ["conversation", conversationId, "messages"],
      });
      onSwitched?.(conversation, input.draft);
    },
  });

  const submit = useCallback(
    (content: string, inputMode: MessageInputMode = "text", attachmentIds: string[] = []) =>
      send.mutate({ kind: "send", content, inputMode, attachmentIds }),
    [send.mutate],
  );

  // Dépend de `send.mutate` et non de `send` : TanStack Query rend un nouvel
  // objet à chaque rendu, mais `mutate` lui-même est stable. Dépendre de
  // l'objet entier recréerait ces fonctions à chaque jeton reçu en flux, ce
  // qui priverait `React.memo(MessageRow)` de tout effet au moment où il
  // compte le plus.
  /** Corrige un message envoyé : la suite du fil part avec l'ancien texte. */
  const edit = useCallback(
    (messageId: string, content: string) => send.mutate({ kind: "edit", messageId, content }),
    [send.mutate],
  );

  /** Redemande une réponse au modèle à partir de ce point du fil. */
  const retry = useCallback(
    (messageId: string) => send.mutate({ kind: "retry", messageId }),
    [send.mutate],
  );

  /**
   * Interrompt la génération en cours.
   *
   * Ce que font les trois références du §4.2 : le bouton d'envoi devient un
   * bouton d'arrêt pendant que le modèle écrit. Rien n'est perdu — le serveur
   * conserve le texte déjà produit.
   */
  const stop = useCallback(() => abort.current?.abort(), []);

  return {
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
  };
}

/**
 * Les derniers messages du fil, plus les pages anciennes déjà dévoilées.
 *
 * Tout est relu depuis le plus récent à chaque invalidation, plutôt que de
 * garder les anciennes pages de côté : un tour ajoute des messages en bas, la
 * première page glisse d'autant, et une page gardée telle quelle laisserait un
 * trou entre les deux — les messages sortis de l'une sans être entrés dans
 * l'autre.
 */
async function fetchThread(
  conversationId: string,
  olderPages: number,
): Promise<Paginated<Message>> {
  let page = await api.conversations.messages(conversationId, { limit: THREAD_PAGE_SIZE });
  let items = page.items;

  for (let loaded = 0; loaded < olderPages && page.nextCursor; loaded += 1) {
    page = await api.conversations.messages(conversationId, {
      cursor: page.nextCursor,
      limit: THREAD_PAGE_SIZE,
    });
    items = [...page.items, ...items];
  }

  return { items, nextCursor: page.nextCursor };
}

/**
 * Le fil tel qu'il sera après que le serveur ait rejoué ce tour.
 *
 * Une correction remplace le texte et emporte ce qui suivait ; une réponse
 * rejouée disparaît, une demande rejouée reste en tête.
 */
function truncated(items: Message[], turn: Turn): Message[] {
  if (turn.kind === "send") return items;

  const index = items.findIndex((item) => item.id === turn.messageId);
  const target = items[index];
  if (!target) return items;

  if (turn.kind === "retry") {
    return target.role === "assistant" ? items.slice(0, index) : items.slice(0, index + 1);
  }

  return [...items.slice(0, index), { ...target, content: turn.content }];
}

/** Le flux d'événements correspondant à la forme du tour demandé. */
function turnEvents(
  conversationId: string,
  turn: Turn,
  signal: AbortSignal,
): AsyncIterable<MessageStreamEvent> {
  if (turn.kind === "edit") {
    return api.conversations.editMessage(
      conversationId,
      turn.messageId,
      { content: turn.content },
      signal,
    );
  }
  if (turn.kind === "retry") {
    return api.conversations.retryMessage(conversationId, turn.messageId, signal);
  }
  return api.conversations.send(
    conversationId,
    { content: turn.content, inputMode: turn.inputMode, attachmentIds: turn.attachmentIds },
    signal,
  );
}

/**
 * Éteint la pastille dans les caches déjà tenus, sans attendre le serveur.
 *
 * Couvre la liste de la barre et le canal permanent, qui partagent le même
 * compteur mais pas le même objet.
 */
function clearUnread(queryClient: QueryClient, conversationId: string): void {
  queryClient.setQueryData<Paginated<Conversation>>(["conversations"], (current) => {
    if (!current) return current;
    return {
      ...current,
      items: current.items.map((item) =>
        item.id === conversationId ? { ...item, unreadCount: 0 } : item,
      ),
    };
  });
  queryClient.setQueryData<Conversation>(ASSISTANT_CHANNEL_KEY, (current) =>
    current?.id === conversationId ? { ...current, unreadCount: 0 } : current,
  );
}
