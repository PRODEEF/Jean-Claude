import {
  assistantScopeSchema,
  calendarDateSchema,
  createEventsPayloadSchema,
  createTaskListsPayloadSchema,
  isPlainConsent,
  DEFAULT_ASSISTANT_NAME,
  DEFAULT_CONVERSATION_TITLE,
  askedQuestionSchema,
  labelSchema,
  modelReadingImages,
  parseSlashCommand,
  updateSettingsPayloadSchema,
  userMemorySchema,
  userPreferencesSchema,
} from "@jc/domain";
import type {
  AskedQuestion,
  AssignFolders,
  AssistantModel,
  AssistantScope,
  CalendarEntry,
  CalendarEvent,
  CalendarRange,
  Conversation,
  CreateConversation,
  UserConversationKind,
  CursorPagination,
  DayPartBounds,
  EditMessage,
  FolderTreeNode,
  Message,
  MessageAttachment,
  MessageStreamEvent,
  Paginated,
  SendMessage,
  UserPreferences,
  SlashCommandName,
  Suggestion,
  TaskListWithTasks,
  UpdateConversation,
} from "@jc/domain";
import { httpError } from "../../core/http.js";
import type {
  LlmCompletionRequest,
  LlmContentPart,
  LlmMessage,
  LlmProvider,
  LlmStreamChunk,
  LlmTool,
  LlmToolCall,
} from "../../core/llm/llm.port.js";
import { logger } from "../../core/logger.js";
import {
  cleanConversationTitle,
  MAX_TITLE_SOURCE_LENGTH,
  TITLE_INSTRUCTION,
} from "./conversation-title.js";
import { claimsCreated, PENDING_REMINDER } from "./conversation-claims.js";
import { forgetAgendaRecitals } from "./agenda-recital.js";
import { parseDateConflict } from "./simple-date-check.js";
import { MANY_DURATION_MINUTES } from "./simple-many.js";
import { readSimpleOrder } from "./simple-orders.js";
import { foldText, type ShoppingContext, type SimpleShopping } from "./simple-shopping.js";
import { parseSmallTalk } from "./simple-smalltalk.js";
import { OPENED, parseNavigation } from "./simple-navigation.js";
import {
  matchMailboxes,
  parseMailboxOrder,
  parseScreenOrder,
  type MailboxRef,
} from "./simple-screens.js";
import {
  hhmm,
  parseCheckOrder,
  parseTargetOrder,
  resolveCheckRequest,
  type CheckRequest,
  type Target,
  type TargetOrder,
} from "./simple-target.js";
import { sectionTitle } from "./section-title.js";
import { describeDelay } from "./agenda-time.js";
import { describePrompt, describeTurn } from "./turn-timing.js";
import { parseRelativeDateFr } from "../../core/relative-date.js";
import {
  calendarDateIn,
  formatInstant,
  fromWall,
  instantFromModel,
  shiftDays,
  toWall,
} from "../../core/timezone.js";
import type { IAttachmentRepository } from "../attachment/attachment.repository.interface.js";
import {
  ASK_QUESTION,
  ASSISTANT_TOOLS,
  CHAT_TOOLS,
  FINISH_ONBOARDING,
  isAllowedByScope,
  NAME_CONVERSATION,
  OPEN_CALENDAR,
  OPEN_NEW_CONVERSATION,
  REPORT_BUG,
  SUGGEST_MEMORY,
  SUGGEST_UPDATE_EVENT,
  SUGGEST_DELETE_ITEM,
  SUGGEST_UPDATE_SETTINGS,
  SUGGEST_EVENTS,
  CHECK_TASKS,
  SUGGEST_FOLDERS,
  SUGGEST_PROJECT_FOLDERS,
  SUGGEST_RECURRING_EVENT,
  SUGGEST_TASK_LIST,
  SUGGEST_TASK_LIST_DUE_DATE,
  SUGGEST_TASK_LIST_ITEMS,
  SUGGEST_UPDATE_TASK_ITEMS,
} from "../../core/llm/llm.tools.js";
import type { CalendarService } from "../calendar/calendar.service.js";
import type { FolderService } from "../folder/folder.service.js";
import type { SuggestionService } from "../suggestion/suggestion.service.js";
import type { DueOccurrence, TaskService } from "../task/task.service.js";
import type { IMemoryRepository } from "../memory/memory.repository.interface.js";
import type { IUserRepository } from "../user/user.repository.interface.js";
import type { IConversationRepository } from "./conversation.repository.interface.js";
import type { ChannelAnnouncer } from "./invitation-announcement.js";

/** Dossiers où se rangent d'office les réunions et les visios. */
const SECTION_FOLDER_NAMES = { meeting: "Réunion", visio: "Visio" } as const;

/** Nombre de messages de contexte envoyés au modèle à chaque tour. */
const CONTEXT_WINDOW_MESSAGES = 40;

/**
 * Profondeur de l'agenda remis au canal permanent.
 *
 * Sept jours parce que le canal couvre « ce qui est important aujourd'hui ou
 * cette semaine » (A.10) : plus loin, la liste devient du bruit dans la consigne.
 */
const AGENDA_WINDOW_DAYS = 7;

/** Propositions rappelées au modèle, des plus récentes aux plus anciennes. */
const RECENT_DECISIONS = 5;

/** Fuseau retenu quand le profil est illisible — celui du schéma partagé. */
const DEFAULT_TIMEZONE = userPreferencesSchema.shape.timezone.parse(undefined);

const SCOPE = "conversation.service";

/**
 * Cadre de rédaction commun aux deux registres.
 *
 * La même réponse s'affiche sur un téléphone et sur un écran large : un modèle
 * laissé libre y déroule des titres et des tableaux là où deux phrases
 * suffisaient. Le Markdown est bien rendu par l'application — c'est son usage
 * systématique qu'on borne, pas sa disponibilité.
 */
const FORMAT_RULES = [
  "",
  "## Style — vaut pour tout ce qui suit",
  // Lot 1 du Cerveau (16 décembre) : réponses trop longues, emojis, formules
  // d'encouragement et « Cela te convient ? » écrits alors que la carte porte déjà la question.
  "Réponds court : une ou deux phrases, sans introduction ni récapitulatif de ce que la",
  "carte montre déjà. Pas d'emoji, pas de formule d'encouragement (« Allez, on y va ! »,",
  "« Prêt à enchaîner ? »), pas de relance gratuite en fin de message.",
  "Ne pose une question que si la réponse change ce que tu fais ; sinon agis, la carte se",
  "corrige d'un geste. N'écris jamais « Cela te convient ? » ni « Ça te va ? » : la carte,",
  "avec son bouton, est déjà la question.",
  "Ne recopie jamais un identifiant technique (uuid, `list-…`, nom d'outil) dans ta réponse.",
  // Yann, 18 décembre : le volet s'ouvrait et la réponse disait « Je ne peux pas ouvrir de volet ».
  "Pour ouvrir ou montrer le calendrier, l'agenda ou la todo, appelle `open_calendar` sans écrire de",
  "texte : l'application l'ouvre. Ne dis jamais que tu ne peux pas ouvrir le calendrier.",
  "Le Markdown est rendu — titres, listes, tableaux — mais réserve-le à ce qui en a",
  "réellement besoin, la même réponse se lit sur un téléphone.",
];

/**
 * Qui l'emporte quand deux consignes se contredisent. Sans cet ordre écrit, une
 * règle de prudence (« demande d'abord ») neutralisait la règle d'ajout simple.
 */
const PRIORITY_RULES = [
  "",
  "Si deux consignes se contredisent, l'ordre est : 1. ce que l'utilisateur vient de demander,",
  "2. ne jamais présenter comme fait ce qui n'est qu'une carte en attente, 3. le style court.",
];

/**
 * Un appel d'outil ne dispense jamais de répondre (§12.1).
 *
 * Laissé libre, le modèle s'en tient souvent à l'appel : la carte s'affiche et
 * la question posée reste sans réponse. Le service sait rattraper ce cas au
 * prix d'un second appel — cette consigne évite d'en arriver là.
 */
const TOOL_ANSWER_RULE = [
  "",
  "Appeler un outil ne remplace jamais ta réponse : l'outil ne fait qu'afficher",
  "une carte sous le fil. Réponds toujours à l'utilisateur dans le même tour, et",
  "laisse la carte porter la proposition plutôt que de la répéter.",
];

/**
 * Outils que le serveur applique lui-même, sans passer par une proposition en
 * attente dans `assistant_suggestions`.
 *
 * `OPEN_NEW_CONVERSATION` et `ASK_QUESTION` ne touchent à aucune donnée de
 * l'utilisateur : l'un choisit où la réponse sera donnée, l'autre n'est qu'une
 * question posée dans le tour courant.
 *
 * **Exception documentée et isolée** à la règle produit §12.1 (« l'assistant
 * propose, il n'exécute pas ») pour `FINISH_ONBOARDING` : il écrit directement en
 * base — mémoire du profil — sans passer par une suggestion. Justifié dans
 * `applyOnboardingMemory` ci-dessous : ce n'est pas une donnée que l'utilisateur
 * aurait créée ou qu'il devrait valider une seconde fois. Le titre d'une conversation
 * s'applique de la même façon, mais par un appel à part (`titleFor`), plus par un outil.
 */
/**
 * Tous les outils qu'un tour peut exposer, quel que soit le registre.
 *
 * Le filtre de fin de réponse les reconnaît tous, et pas seulement ceux du
 * tour : un modèle recopie volontiers en texte un outil qu'il a vu plus tôt
 * dans le fil, même retiré depuis du jeu.
 */
/** Au-delà, la réponse n'attend plus le titre : il reste « Nouvelle conversation ». */
const TITLE_WAIT_MS = 4_000;

const KNOWN_TOOL_NAMES = [
  ...new Set(
    [...CHAT_TOOLS, ...ASSISTANT_TOOLS, NAME_CONVERSATION, FINISH_ONBOARDING].map(
      (tool) => tool.name,
    ),
  ),
];

/**
 * Outils par lesquels le canal permanent propose ce qu'on lui demande de
 * noter. Retirés pendant l'accueil : la consigne d'accueil n'en dit rien, et
 * l'échange doit y rester une conversation plutôt qu'une suite de cartes.
 */
/** Déplacer ou supprimer ce que l'agenda de la consigne désigne. */
const ORGANIZATION_TOOLS = [SUGGEST_UPDATE_EVENT, SUGGEST_DELETE_ITEM];

/** Rien ne correspond à ce que le modèle voulait cocher : on le dit plutôt que de se taire. */
const NOTHING_TO_CHECK = "Je ne trouve rien à cocher qui corresponde à ta demande.";

const CHANNEL_REMINDER_TOOLS = [SUGGEST_TASK_LIST, SUGGEST_EVENTS, SUGGEST_RECURRING_EVENT];

/**
 * Message rendu à la place d'une promesse que ni le modèle ni la relance n'ont
 * tenue : mieux vaut dire qu'il n'y a pas de carte que laisser croire à un
 * rendez-vous noté (§12.1).
 */
/** La proposition a été écartée par le serveur : mieux vaut le dire que laisser croire qu'elle est faite. */
const DISCARDED_PROPOSAL =
  "Je n'ai pas pu préparer la carte. Redis-moi ce qu'il faut ajouter, en plus court si possible.";
const BROKEN_PROMISE = "Je n'ai pas pu préparer la carte. Redis-moi le jour et l'heure.";

/**
 * Le texte annonce-t-il une carte ou une chose déjà notée ?
 *
 * Retour de Yann, 17 novembre : le modèle écrivait « la proposition apparaît
 * ci-dessous » puis « rendez-vous noté » sans avoir appelé l'outil — ni carte,
 * ni événement. Seules les formulations d'une chose faite ou affichée comptent :
 * « je note dès que tu me donnes l'heure » est une promesse légitime, et un
 * « c'est noté » seul se dit aussi d'un titre ou d'une préférence.
 */
function claimsProposal(text: string): boolean {
  return (
    /proposition\s+(?:appara|ci-dessous|pos[ée]e)|carte\s+ci-(?:dessous|dessus)|(?:rendez-vous|liste)\s+(?:not|pos|cr[ée])[ée]|je viens de (?:noter|poser|créer)/i.test(
      text,
    ) || asksToConfirmInText(text)
  );
}

/**
 * Le texte demande-t-il en clair de confirmer un rendez-vous ou une liste ?
 *
 * Retour de Yann, 17 novembre (V0.00.73) : « Je te propose de noter ce
 * rendez-vous… Est-ce que cela te convient ? », puis « yes », puis encore « Je
 * te pose ce rendez-vous… Cela te convient ? », sans jamais de carte. La carte
 * est la demande de confirmation : une question de ce genre veut dire que le
 * modèle a décrit au lieu d'appeler l'outil. Une question sur l'heure
 * (« 10h te convient ? ») n'en est pas une : le jour et l'heure ne sont pas
 * encore arrêtés.
 */
function asksToConfirmInText(text: string): boolean {
  if (/heure/i.test(text)) return false;
  // « Je te la pose demain, mardi 16 décembre à 10h ? » : la chose est désignée par un pronom, sans
  // le mot « liste » ni « rendez-vous » (Yann, 15 décembre : « pose-moi une liste … : test » a eu
  // cette question à la place de la carte, et le « oui » n'a rien validé).
  // Le point final compte comme le point d'interrogation : depuis que la consigne n'écrit plus de
  // question, le modèle dit « Je te la pose demain à 10h00. » et n'appelle toujours pas l'outil
  // (Yann, 17 décembre, V0.00.83 : phrase seule, ni carte ni volet).
  if (
    /^\W*je (?:te )?(?:la|le|les) (?:pose|mets|note|crée|programme|ajoute|rajoute|inscris)\b[^?!]{0,160}[?.!]?\s*$/i.test(
      text.trim(),
    )
  ) {
    return true;
  }
  if (!/rendez-vous|rdv|liste|todo/i.test(text)) return false;

  return /(?:te|vous) convien[st]\s*\?|c'est correct\s*\?|est-ce correct\s*\?|je te (?:propose de (?:noter|poser|créer)|pose (?:ce|cette)) /i.test(
    text,
  );
}

const APPLIED_DIRECTLY = new Set([
  NAME_CONVERSATION.name,
  OPEN_CALENDAR.name,
  OPEN_NEW_CONVERSATION.name,
  FINISH_ONBOARDING.name,
  ASK_QUESTION.name,
]);

/**
 * L'assistant propose-t-il de ranger les conversations dans des dossiers ?
 *
 * **Mis de côté le 4 décembre (Yann).** Une demande de tâche récurrente avait reçu
 * une proposition de dossier à la place de la tâche ; refusée, elle laissait la
 * conversation sans carte à valider alors que l'assistant en annonçait une.
 * Le rangement revient à la décision de l'utilisateur, hors du fil : une
 * conversation, une tâche ou une liste reste « Sans dossier » tant qu'il ne l'a pas
 * rangée lui-même (§13.4.1 : on ne demande pas « dans quel dossier ? » à la saisie).
 * Remettre à `true` rétablit l'outil `suggest_folders` et sa consigne, intacts.
 */
const FOLDER_SUGGESTIONS_ENABLED = false;

/** Réponse fixe de /ranger tant que le rangement par l'assistant est mis de côté. */
/**
 * Valide la proposition `suggestionId` pour l'utilisateur, comme le bouton « Valider » de la carte.
 * Rend `false` quand rien n'est branché : le message part alors au modèle, comme avant.
 */
export type AgreementHandler = (
  suggestionId: string,
  userId: string,
  accessToken: string,
) => Promise<boolean>;

const AGREED_MESSAGE = "C'est fait.";
const AGREEMENT_FAILED_MESSAGE =
  "Je n'ai pas pu valider cette proposition. Touche « Valider » sur la carte.";
/** Un retour sur l'appli se relit avant d'être envoyé : un « ok » tapé ne le valide jamais. */
const AGREEMENT_NEEDS_GESTURE_MESSAGE =
  "Relis le texte du retour, puis touche « Valider » sur la carte.";

const RANGER_PAUSED_MESSAGE =
  "Je ne range plus les conversations dans des dossiers pour l'instant : elles restent « Sans dossier », " +
  "et tu peux les ranger toi-même depuis la barre latérale. Pour une tâche ou un rendez-vous, " +
  "dis-le-moi simplement : il apparaîtra dans ton calendrier.";

/**
 * Réponse fixe de la commande /aide : un texte figé plutôt qu'un tour de
 * modèle, pour qu'elle ne varie jamais ni n'invente une fonctionnalité
 * absente — la fiabilité prime ici sur la personnalisation (Cible 2, §0.2).
 */
const AIDE_MESSAGE = [
  "Voici comment m'utiliser :",
  "",
  "- Dis-moi ce qui est important cette semaine, je te le rappelle.",
  "- Décris une liste dans une conversation, je te propose de la créer — ou tape /todo <titre> [échéance] pour aller plus vite.",
  "- Décris-moi un problème technique depuis ce canal, je transmets un rapport — ou tape /bug <description> pour aller plus vite.",
  "- Demande-moi d'ouvrir un écran : « ouvre le calendrier », « ouvre la todo », « ouvre mes mails », « ouvre les réglages ».",
  "- Demande-moi de cocher : « coche mes tâches de ce matin ». C'est la seule chose que je fais sans te demander.",
  "- Tout le reste — tâche, rendez-vous, liste de courses, rangement — je te le propose sur une carte, que tu valides ou annules d'un geste.",
  "",
  "Commandes : /todo, /planifier, /bug, /aide.",
].join("\n");

/**
 * Ce que le tour peut encore faire du fil. `filing` à `null` signifie qu'aucun
 * rangement n'est à proposer — un tableau de dossiers vide, lui, resterait
 * ambigu : l'utilisateur peut n'avoir aucun dossier et attendre le premier.
 */
type Housekeeping = {
  tools: LlmTool[];
  filing: { folders: FolderTreeNode[]; currentFolderIds: string[] } | null;
  /**
   * Ce que le canal permanent doit savoir de l'utilisateur pour proposer juste :
   * ses dossiers, et son agenda proche. `null` partout ailleurs — une
   * conversation classique n'a pas à connaître les rendez-vous de son auteur.
   */
  channel: { folders: FolderTreeNode[] } | null;
  /**
   * Ce que le modèle voit de l'organisation de l'utilisateur : agenda et listes
   * des jours qui viennent. `null` quand l'utilisateur a coupé « Jean-Claude voit
   * mon agenda et mes listes », ou pendant l'accueil.
   */
  organization: Organization | null;
  /**
   * Todolistes nées de ce fil, avec leur contenu.
   *
   * Sans elles, « complète la liste » n'a rien à désigner : le modèle rappelle
   * l'outil de création et propose une seconde liste homonyme.
   */
  lists: TaskListWithTasks[];
  /** Propositions déjà faites sur ce fil, tranchées ou non (§12.1). */
  decided: Suggestion[];
};

/**
 * Ce que le profil de l'utilisateur dicte au tour de dialogue.
 *
 * Résolu en une lecture : le nom de l'assistant, le périmètre qu'on lui laisse
 * et ce qu'il sait déjà de l'utilisateur décident tous les trois de la consigne
 * système, et les relire séparément multiplierait les allers-retours.
 */
type AssistantContext = {
  /** Nom choisi dans les réglages — « Jean-Claude » n'en est que le défaut. */
  name: string;
  /** Prénom ou pseudo de l'utilisateur, quand il en a choisi un. */
  displayName: string | null;
  /** Fuseau IANA du profil — sans lui, aucune date ne peut être annoncée. */
  timezone: string;
  scope: AssistantScope;
  /** Contexte stable appris à l'accueil puis enrichi (§13.4.2). */
  memory: string | null;
  /** L'accueil n'a pas encore été mené à son terme (§6.3, A.13). */
  onboarding: boolean;
  /** Modèle choisi dans les réglages, ou `null` pour celui du serveur (§5.1). */
  model: AssistantModel | null;
  /** Réglages actuels, remis au modèle pour qu'il ne propose pas ce qui est déjà ainsi. */
  preferences: UserPreferences | null;
};

/**
 * Annonce d'une bascule vers une conversation dédiée (A.10).
 *
 * Écrite par le serveur et non par le modèle : c'est elle qui porte la
 * validation, et une formulation qui change d'un tour à l'autre ferait douter
 * qu'il s'agisse du même geste. Le modèle, lui, n'écrit rien dans ce cas.
 */
const SWITCH_ANNOUNCEMENT = "Ce sujet mérite une conversation dédiée. On y bascule ?";

/**
 * Premier message du canal permanent, quand l'accueil reste à faire (§6.3).
 *
 * Écrit par le serveur et non improvisé par le modèle : l'utilisateur qui vient
 * de s'inscrire doit trouver une question, pas un fil vide, et cette question
 * ne doit pas dépendre de la disponibilité du moteur. Elle dit aussi que
 * l'étape est facultative — le §6.3 demande un accueil sautable.
 */
function welcomeMessage(assistantName: string): string {
  return (
    `Bonjour, moi c'est ${assistantName}. Avant qu'on se mette au travail, ` +
    "j'aimerais faire connaissance : raconte-moi en quelques mots qui tu es et ce " +
    "qui t'occupe en ce moment, côté pro comme côté perso. Si tu as un projet ou " +
    "une idée en tête, c'est le bon moment pour m'en parler.\n\n" +
    "Rien d'obligatoire : tu peux passer cette étape et y revenir plus tard."
  );
}

export class ConversationService {
  constructor(
    private readonly conversations: IConversationRepository,
    private readonly llm: LlmProvider,
    private readonly suggestions: SuggestionService,
    private readonly folders: FolderService,
    private readonly users: IUserRepository,
    private readonly calendar: CalendarService,
    private readonly tasks: TaskService,
    private readonly attachments: IAttachmentRepository,
    /** Absent (tests), la mémoire détaillée n'entre pas dans la consigne. */
    private readonly memories?: IMemoryRepository,
    /** Les tests du rangement le rétablissent ; en production, c'est `FOLDER_SUGGESTIONS_ENABLED`. */
    private readonly proposeFolders: boolean = FOLDER_SUGGESTIONS_ENABLED,
    /** Absent (tests) : le canal ne dit rien des invitations. */
    private readonly invitations?: ChannelAnnouncer,
    /**
     * Valide une proposition en attente. Injecté plutôt qu'importé : appliquer une suggestion relève de
     * `feature/assistant`, et `domain/` ne dépend jamais de `feature/`. Absent (tests), un « ok » va au modèle.
     */
    private readonly agree?: AgreementHandler,
    /** Les boîtes mail de l'utilisateur, pour « ouvre mes mails sur ma boîte Infomaniak ». Absent (tests) : l'ordre reste au modèle. */
    private readonly mailAccounts?: (userId: string, accessToken: string) => Promise<MailboxRef[]>,
  ) {}

  list(
    accessToken: string,
    pagination: CursorPagination,
    includeArchived = false,
    kind: UserConversationKind = "chat",
  ): Promise<Paginated<Conversation>> {
    return this.conversations.findAll(accessToken, {
      ...(pagination.cursor ? { cursor: pagination.cursor } : {}),
      limit: pagination.limit,
      includeArchived,
      kind,
    });
  }

  async getById(id: string, accessToken: string): Promise<Conversation> {
    const conversation = await this.conversations.findById(id, accessToken);
    if (!conversation) throw httpError(404, "Conversation introuvable.");
    return conversation;
  }

  async create(
    userId: string,
    input: CreateConversation,
    accessToken: string,
  ): Promise<Conversation> {
    const kind = input.kind ?? "chat";
    if (kind !== "meeting" && kind !== "visio") {
      return this.conversations.create(userId, input, kind, accessToken);
    }

    const filed = await this.withSectionFolder(userId, kind, input, accessToken);
    // Sans titre donné, « Réunion du 15/12/2026 14:30 » : un titre qui dit déjà laquelle c'est.
    const titled = filed.title
      ? filed
      : { ...filed, title: await this.sectionTitleFor(userId, kind, accessToken) };
    return this.conversations.create(userId, titled, kind, accessToken);
  }

  private async sectionTitleFor(
    userId: string,
    kind: "meeting" | "visio",
    accessToken: string,
  ): Promise<string> {
    let timezone = DEFAULT_TIMEZONE;
    try {
      timezone = (await this.users.findById(userId, accessToken))?.preferences.timezone ?? timezone;
    } catch (error) {
      logger.warn(
        SCOPE,
        "Profil illisible pour titrer la conversation, fuseau par défaut :",
        error instanceof Error ? error.message : error,
      );
    }
    return sectionTitle(kind, new Date(), timezone, DEFAULT_TIMEZONE);
  }

  /**
   * Une réunion ou une visio se range d'office dans le dossier « Réunion » ou « Visio » (Yann,
   * 15 décembre) : un vrai dossier, créé à la première fois, visible dans « Mes dossiers ». La
   * conversation y est rattachée comme à n'importe quel dossier (§5.2, A.1) et reste aussi dans
   * « Conversations ». Si le dossier ne peut pas être lu ou créé, la conversation se crée quand
   * même : un rangement raté ne doit pas coûter une réunion.
   */
  private async withSectionFolder(
    userId: string,
    kind: "meeting" | "visio",
    input: CreateConversation,
    accessToken: string,
  ): Promise<CreateConversation> {
    const name = SECTION_FOLDER_NAMES[kind];
    try {
      const tree = await this.folders.getTree(accessToken);
      const existing = tree.find(
        (node) => node.parentId === null && node.name.trim().toLowerCase() === name.toLowerCase(),
      );
      const id = existing?.id ?? (await this.folders.create(userId, { name }, accessToken)).id;
      return { ...input, folderIds: [...new Set([...input.folderIds, id])] };
    } catch (error) {
      logger.warn(
        SCOPE,
        `Dossier « ${name} » indisponible, la conversation se crée sans lui :`,
        error instanceof Error ? error.message : error,
      );
      return input;
    }
  }

  /**
   * Canal permanent Jean-Claude (A.10), créé à la volée s'il n'existe pas.
   *
   * L'unicité est garantie par un index partiel en base : deux requêtes
   * concurrentes ne peuvent pas créer deux canaux pour le même utilisateur.
   */
  async getOrCreateAssistantChannel(
    userId: string,
    accessToken: string,
    /** Adresse de l'utilisateur : sans elle, le canal ne parle pas des invitations. */
    email?: string,
  ): Promise<Conversation> {
    const existing = await this.conversations.findAssistantChannel(accessToken);
    const context = await this.contextFor(userId, accessToken);

    const channel =
      existing ??
      (await this.conversations.create(
        userId,
        { title: context.name, folderIds: [] },
        "assistant",
        accessToken,
      ));

    // L'accueil conversationnel démarre ici (§6.3) : le canal est le premier
    // écran de l'utilisateur qui vient de s'inscrire, et il doit y trouver une
    // question plutôt qu'un fil vide.
    //
    // Le fil est vérifié vide plutôt que fraîchement créé : un canal ouvert
    // avant que l'accueil n'existe reste sinon muet pour toujours, alors que
    // l'écran, lui, continue d'annoncer des questions.
    if (context.onboarding && (await this.isEmpty(channel.id, accessToken))) {
      await this.conversations.appendMessage(
        channel.id,
        userId,
        {
          content: welcomeMessage(context.name),
          inputMode: "text",
          role: "assistant",
          attachmentIds: [],
        },
        accessToken,
      );
      // `channel` a été capturé avant ce message : il porte encore le
      // `unreadCount` d'un fil vide. Le relire fait remonter celui que le
      // trigger vient de poser, sans quoi la pastille resterait éteinte à la
      // toute première connexion malgré la question qui attend une réponse.
      return this.getById(channel.id, accessToken);
    }

    // Une invitation en attente est dite tout de suite, mais après l'accueil : la première
    // connexion commence par se présenter (Yann, 13 décembre).
    if (!context.onboarding && this.invitations && email) {
      const posted = await this.invitations.announce({
        userId,
        email,
        displayName: context.displayName,
        channelId: channel.id,
        accessToken,
      });
      // Relu : le message posé a fait monter le compteur de non lus.
      if (posted) return this.getById(channel.id, accessToken);
    }

    return channel;
  }

  /** Aucun message dans le fil — une page d'un seul élément suffit à le dire. */
  private async isEmpty(conversationId: string, accessToken: string): Promise<boolean> {
    const firstPage = await this.conversations.listMessages(conversationId, accessToken, {
      limit: 1,
    });
    return firstPage.items.length === 0;
  }

  update(id: string, patch: UpdateConversation, accessToken: string): Promise<Conversation> {
    return this.conversations.update(id, patch, accessToken);
  }

  async delete(id: string, accessToken: string): Promise<void> {
    await this.getById(id, accessToken);
    await this.conversations.delete(id, accessToken);
  }

  /** Remet le compteur de messages non lus à zéro (pastille de la barre latérale). */
  markRead(id: string, accessToken: string): Promise<Conversation> {
    return this.conversations.markRead(id, accessToken);
  }

  /**
   * Rattache la conversation à un ensemble de dossiers (§5.2, A.1).
   *
   * L'appel est idempotent et remplace l'ensemble : c'est la sémantique
   * attendue par une UI où l'utilisateur coche et décoche des dossiers.
   */
  async assignFolders(
    id: string,
    input: AssignFolders,
    accessToken: string,
  ): Promise<Conversation> {
    await this.getById(id, accessToken);
    await this.conversations.setFolders(id, input.folderIds, input.source, accessToken);
    return this.getById(id, accessToken);
  }

  listMessages(
    conversationId: string,
    accessToken: string,
    pagination: CursorPagination,
  ): Promise<Paginated<Message>> {
    return this.conversations.listMessages(conversationId, accessToken, {
      ...(pagination.cursor ? { cursor: pagination.cursor } : {}),
      limit: pagination.limit,
    });
  }

  /**
   * Déroule un tour de dialogue en flux : le message de l'utilisateur, puis la
   * réponse du modèle au fil de sa génération, puis la réponse persistée.
   *
   * Il n'existe pas de variante bloquante. En maintenir une en parallèle ferait
   * deux implémentations du même tour, à tenir cohérentes ; un appelant qui
   * veut la réponse entière consomme le flux jusqu'au bout.
   *
   * Les appels d'outils renvoyés par le modèle ne sont jamais exécutés : ils
   * deviennent des suggestions en attente, que l'utilisateur accepte ou ignore
   * (§12.1 — « l'assistant propose, l'utilisateur valide »).
   */
  async *streamMessage(
    conversationId: string,
    userId: string,
    input: SendMessage,
    accessToken: string,
  ): AsyncGenerator<MessageStreamEvent> {
    // Pris avant toute lecture : le tour se mesure de la réception du message à sa dernière écriture.
    const startedAt = Date.now();

    // Sans pièce jointe à vérifier, l'écriture du message part en même temps que la lecture de
    // la conversation : l'une n'attend pas l'autre, et les enchaîner ajoutait un aller-retour à la
    // base avant le premier mot. Une conversation inconnue ou d'un autre compte refuse l'écriture
    // aussi (les RLS), et c'est la lecture qui répond alors 404. Avec des pièces jointes, l'ordre
    // d'avant est gardé : elles doivent être vérifiées avant toute écriture.
    const early =
      input.attachmentIds.length === 0
        ? this.conversations.appendMessage(
            conversationId,
            userId,
            { ...input, role: "user" },
            accessToken,
          )
        : null;
    // Marqué comme traité : si la lecture échoue d'abord, l'erreur de l'écriture n'est pas perdue
    // pour autant, elle est relue à l'attente plus bas, mais elle ne doit pas planter le serveur.
    early?.catch(() => undefined);

    const conversation = await this.getById(conversationId, accessToken);

    // Résolues avant toute écriture : une pièce jointe refusée ne doit pas
    // laisser derrière elle un message envoyé sans elle.
    let attachments: MessageAttachment[] = [];
    if (input.attachmentIds.length > 0) {
      const resolved = await this.attachments.findByIds(input.attachmentIds, accessToken);
      if (resolved.length !== input.attachmentIds.length) {
        throw httpError(404, "Une pièce jointe est introuvable.");
      }
      if (resolved.some((a) => a.messageId !== null)) {
        throw httpError(409, "Une pièce jointe a déjà été envoyée dans un autre message.");
      }
      // Un fichier d'espace n'entre pas dans le fil personnel : la base le
      // refuserait aussi, mais après l'envoi du message.
      if (resolved.some((a) => a.workspaceId !== null)) {
        throw httpError(400, "Ce fichier a été déposé dans un espace d'équipe.");
      }
      attachments = resolved;
    }

    const userMessage =
      (await early) ??
      (await this.conversations.appendMessage(
        conversationId,
        userId,
        { ...input, role: "user" },
        accessToken,
      ));

    // Les pièces jointes ne sont pas encore liées en base à cet instant — la
    // liaison ne peut se faire qu'une fois `messageId` connu, juste après.
    // Sans cette fusion manuelle, la vignette apparaîtrait puis disparaîtrait
    // jusqu'au rechargement suivant.
    yield { type: "message", message: { ...userMessage, attachments } };

    if (attachments.length > 0) {
      // Attendue avant `generate` : celui-ci relit le fil depuis la base, et
      // `message_attachments` ne rejoint son message que par `message_id` —
      // sans ce await, la génération pouvait partir avant l'UPDATE, et le
      // modèle répondait sans jamais voir la pièce jointe. L'échec, lui,
      // reste best-effort et journalisé plutôt que propagé
      // (cf. attachment-storage.ts) : les RLS protègent déjà chaque ligne, il
      // ne laisse rien d'exposé, seulement une pièce jointe orpheline à
      // revoir plus tard.
      await this.attachments
        .linkToMessage(
          attachments.map((a) => a.id),
          userMessage.id,
          accessToken,
        )
        .catch((error: unknown) => {
          logger.error(SCOPE, "Échec de la liaison des pièces jointes au message", error);
        });
    }

    yield* this.generate(conversation, userId, accessToken, startedAt);
  }

  /**
   * Corrige un message déjà envoyé et rejoue le tour à partir de là.
   *
   * Ce qui suivait répondait au texte d'avant : le conserver ferait un fil qui
   * se contredit. C'est le geste de ChatGPT et de Claude (§4.2) — la
   * correction remplace la question, et la réponse est refaite.
   */
  async *editMessage(
    conversationId: string,
    userId: string,
    messageId: string,
    input: EditMessage,
    accessToken: string,
  ): AsyncGenerator<MessageStreamEvent> {
    const conversation = await this.getById(conversationId, accessToken);
    const message = await this.requireMessage(conversationId, messageId, accessToken);

    if (message.role !== "user") {
      throw httpError(422, "Seul un message que vous avez écrit peut être corrigé.");
    }

    await this.conversations.deleteMessagesAfter(conversationId, message.createdAt, accessToken);
    const corrected = await this.conversations.updateMessageContent(
      messageId,
      input.content,
      accessToken,
    );

    yield { type: "message", message: corrected };

    yield* this.generate(conversation, userId, accessToken);
  }

  /**
   * Redemande une réponse au modèle.
   *
   * Sur une réponse de l'assistant, celle-ci est remplacée et non doublée : on
   * la rejoue parce qu'elle n'allait pas. Sur un message de l'utilisateur, la
   * suite du fil part et le tour repart de sa demande.
   */
  async *retryMessage(
    conversationId: string,
    userId: string,
    messageId: string,
    accessToken: string,
  ): AsyncGenerator<MessageStreamEvent> {
    const conversation = await this.getById(conversationId, accessToken);
    const message = await this.requireMessage(conversationId, messageId, accessToken);

    if (message.role === "system") {
      throw httpError(422, "Ce message ne peut pas être rejoué.");
    }

    await this.conversations.deleteMessagesAfter(conversationId, message.createdAt, accessToken);
    if (message.role === "assistant") {
      await this.conversations.deleteMessage(messageId, accessToken);
    }

    yield* this.generate(conversation, userId, accessToken);
  }

  /**
   * Convertit la conversation en todoliste à la demande de l'utilisateur,
   * plutôt que d'attendre que l'assistant la propose de lui-même (A.2, #17).
   *
   * Un appel dédié au modèle, hors du tour de dialogue ordinaire : rien n'est
   * écrit dans le fil, et un seul outil lui est proposé. Le résultat reste une
   * suggestion en attente comme n'importe quelle autre proposition — déclenchée
   * à la demande ou non, l'assistant propose, il n'exécute pas (§12.1).
   */
  async extractTaskList(
    conversationId: string,
    userId: string,
    accessToken: string,
  ): Promise<Suggestion> {
    const conversation = await this.getById(conversationId, accessToken);
    if (conversation.kind === "assistant") {
      throw httpError(422, "Le canal permanent ne se convertit pas en todoliste.");
    }

    const context = await this.contextFor(userId, accessToken);
    if (!isAllowedByScope(SUGGEST_TASK_LIST.name, context.scope)) {
      throw httpError(403, "La détection de todolistes est désactivée dans les réglages.");
    }

    const history = await this.conversations.listMessages(conversationId, accessToken, {
      limit: CONTEXT_WINDOW_MESSAGES,
    });
    const dialogue = forgetSwitchedAside(history.items).filter((m) => m.role !== "system");

    if (dialogue.length === 0) {
      throw httpError(422, "Il n'y a rien à convertir dans cette conversation.");
    }

    const now = new Date();
    const turnModel = this.modelFor(context, dialogue);
    const request: LlmCompletionRequest = {
      system: buildExtractionPrompt(context, now),
      messages: this.toLlmMessages(dialogue),
      tools: [SUGGEST_TASK_LIST],
      ...(turnModel ? { model: turnModel } : {}),
    };

    const toolCalls: LlmToolCall[] = [];
    for await (const chunk of this.llm.stream(request)) {
      if (chunk.type === "tool_call") toolCalls.push(chunk.toolCall);
    }

    // Le modèle peut fragmenter la proposition en plusieurs appels séparés au
    // lieu d'un seul portant plusieurs entrées dans `lists`, comme la
    // consigne le demande : les regrouper évite d'en perdre au-delà du
    // premier.
    const call = mergeTaskListCalls(toolCalls);
    // Même filet que le tour de dialogue ordinaire : sans lui, une échéance
    // extraite ici échapperait à la correction de date (A.3, #18).
    const corrected = call ? withCorrectedDueDates(call, now, context.timezone) : null;
    const suggestion = corrected
      ? await this.suggestions.capture(userId, conversationId, corrected, accessToken)
      : null;

    if (!suggestion) {
      throw httpError(422, "Aucune todoliste n'a pu être extraite de cette conversation.");
    }

    return suggestion;
  }

  /**
   * Ouvre la conversation dédiée que le canal permanent a proposée (A.10).
   *
   * Rien n'est ouvert tant que l'utilisateur n'a pas validé : le canal propose,
   * il n'exécute pas (§12.1). La validation faite, l'échange sort du contexte
   * du canal — la réponse se donne dans l'autre fil, et la relire ici ferait
   * revenir le modèle sur un sujet dont il vient de se dessaisir.
   */
  async switchToDedicatedConversation(
    conversationId: string,
    userId: string,
    messageId: string,
    accessToken: string,
  ): Promise<Conversation> {
    await this.getById(conversationId, accessToken);
    const message = await this.requireMessage(conversationId, messageId, accessToken);

    if (message.redirectTitle === null) {
      throw httpError(422, "Ce message ne propose pas de conversation dédiée.");
    }
    if (message.redirectAcceptedAt !== null) {
      throw httpError(409, "Cette conversation a déjà été ouverte.");
    }

    const conversation = await this.conversations.create(
      userId,
      { title: message.redirectTitle, folderIds: [] },
      "chat",
      accessToken,
    );

    await this.conversations.acceptRedirect(messageId, accessToken);

    return conversation;
  }

  /**
   * Traduit le fil vers le format du port LLM.
   *
   * Un message sans pièce jointe garde la simple chaîne d'avant — inutile
   * d'imposer un tableau à un tour de dialogue qui n'en a jamais eu besoin.
   *
   * Un PDF ou un fichier texte ne devient jamais une partie `image` (§13.4.1) :
   * son texte, déjà extrait à l'upload, rejoint le texte du message dans la
   * même partie `text` — avant les images, pour que le modèle lise le
   * contexte écrit avant de regarder ce qui l'illustre.
   */
  private toLlmMessages(dialogue: Message[]): LlmMessage[] {
    return dialogue.map((m) => {
      if (m.attachments.length === 0) {
        return { role: m.role as "user" | "assistant", content: m.content };
      }

      const parts: LlmContentPart[] = [];
      const textSections = [
        ...(m.content.length > 0 ? [m.content] : []),
        ...m.attachments
          .filter((a) => a.extractedText !== null)
          .map((a) => `--- ${a.fileName} ---\n${a.extractedText}`),
      ];
      if (textSections.length > 0) {
        parts.push({ type: "text", text: textSections.join("\n\n") });
      }
      parts.push(
        ...m.attachments
          .filter((a) => a.mimeType.startsWith("image/"))
          .map((a) => ({ type: "image" as const, url: a.url, mediaType: a.mimeType })),
      );

      return { role: m.role as "user" | "assistant", content: parts };
    });
  }

  /**
   * Modèle du tour : celui des réglages, sauf quand le fil remis au modèle
   * porte une image qu'il ne sait pas lire (§13.4.1).
   *
   * Le fil entier et non le seul dernier message : une image envoyée plus tôt
   * repart à chaque tour tant qu'elle reste dans la fenêtre de contexte. Un PDF
   * ou un fichier texte n'entre pas dans ce compte — son texte extrait se lit
   * avec n'importe quel modèle.
   */
  private modelFor(context: AssistantContext, dialogue: Message[]): string | null {
    const carriesImages = dialogue.some((m) =>
      m.attachments.some((a) => a.mimeType.startsWith("image/")),
    );
    if (!carriesImages) return context.model;

    const chosen = context.model ?? this.llm.model;
    const model = modelReadingImages(chosen);
    if (model !== chosen) {
      logger.warn(SCOPE, `Modèle sans lecture d'image (${chosen}) : tour confié à ${model}.`);
    }
    return model;
  }

  private async requireMessage(
    conversationId: string,
    messageId: string,
    accessToken: string,
  ): Promise<Message> {
    const message = await this.conversations.findMessage(messageId, accessToken);
    // Le rattachement est vérifié ici et non par les RLS : un message d'une
    // autre conversation du même utilisateur passerait sinon sans bruit.
    if (!message || message.conversationId !== conversationId) {
      throw httpError(404, "Message introuvable.");
    }
    return message;
  }

  /**
   * Interroge le modèle sur l'état courant du fil et persiste sa réponse.
   *
   * Partagé par l'envoi, la correction et la reprise : ces trois gestes ne
   * diffèrent que par ce qu'ils font du fil *avant* d'appeler le modèle.
   */
  private async *generate(
    conversation: Conversation,
    userId: string,
    accessToken: string,
    startedAt: number = Date.now(),
  ): AsyncGenerator<MessageStreamEvent> {
    const conversationId = conversation.id;

    // Instant du tour, pris une fois : la fenêtre d'agenda et le repère
    // temporel de la consigne doivent désigner le même moment.
    const now = new Date();

    // Fil et profil partent ensemble : ils ne dépendent pas l'un de l'autre, et
    // les enchaîner allongeait d'autant l'attente avant le premier mot.
    const [history, context] = await Promise.all([
      this.conversations.listMessages(conversationId, accessToken, {
        limit: CONTEXT_WINDOW_MESSAGES,
      }),
      this.contextFor(userId, accessToken),
    ]);

    // Les messages `system` stockés ne sont pas rejouables comme des tours de
    // dialogue : la consigne système est reconstruite à chaque appel.
    // Les anciens récapitulatifs d'agenda de l'assistant ne sont pas rejoués : le modèle les recopiait
    // (une liste « 20h PERSO » inventée revenait de message en message).
    const dialogue = forgetAgendaRecitals(
      forgetSwitchedAside(history.items).filter((m) => m.role !== "system"),
    );

    // Une reprise sur le tout premier message le retirerait sans rien laisser
    // à quoi répondre : mieux vaut le dire que d'appeler le modèle à vide.
    if (dialogue.length === 0) {
      throw httpError(422, "Il n'y a rien à quoi répondre dans cette conversation.");
    }

    // Commande slash (à la manière des skills) : reconnue sur le dernier
    // message de l'utilisateur, quel que soit le geste qui l'y a amené —
    // envoi, correction ou reprise.
    const lastMessage = dialogue[dialogue.length - 1];
    // Les mots exacts de l'utilisateur : la proposition reprend ses lignes et son jour.
    const lastUserText = lastMessage && lastMessage.role === "user" ? lastMessage.content : "";
    // Les lignes viennent du dernier message qui en porte : après « Oui » ou « mets-la à
    // 11h », la proposition refaite doit garder les lignes dictées plus haut (Yann, 2 décembre).
    const linesSource =
      [...dialogue]
        .reverse()
        .find((message) => message.role === "user" && bulletLines(message.content).length >= 2)
        ?.content ?? lastUserText;
    const command =
      lastMessage && lastMessage.role === "user" ? parseSlashCommand(lastMessage.content) : null;

    if (command?.name === "aide") {
      yield* this.answerFixedMessage(AIDE_MESSAGE, conversationId, userId, accessToken);
      return;
    }
    // Ouvrir ou fermer le volet : un ordre que le serveur lit lui-même (Yann, 17 décembre). Ne change
    // aucune donnée, donc pas de carte ; la suite d'un ordre composé (« … et note-moi un rdv ») est
    // lue plus bas comme n'importe quel ordre.
    // Ouvrir un écran (« ouvre mes mails ») : même principe, la liste des écrans est fermée.
    const mailboxOrder =
      command === null && this.mailAccounts ? parseMailboxOrder(lastUserText) : null;
    const screenOrder = command === null ? parseScreenOrder(lastUserText) : null;
    if (mailboxOrder?.mailbox && this.mailAccounts) {
      const accounts = await this.readMailboxes(this.mailAccounts, userId, accessToken);
      // « ouvre le mail de Pierre » n'est pas une boîte : sans le mot « boîte » et sans
      // correspondance, la phrase reste au modèle.
      if (mailboxOrder.explicit || matchMailboxes(mailboxOrder.mailbox, accounts).length > 0) {
        yield* this.openMailbox(
          mailboxOrder.mailbox,
          accounts,
          conversationId,
          userId,
          accessToken,
        );
        return;
      }
    }
    if (screenOrder) {
      yield { type: "goto", screen: screenOrder.screen };
      yield* this.answerFixedMessage(screenOrder.message, conversationId, userId, accessToken);
      return;
    }
    const navigation = command === null ? parseNavigation(lastUserText) : null;
    if (navigation && navigation.rest === null) {
      yield {
        type: "navigate",
        action: navigation.action,
        ...(navigation.action === "open" ? { page: true } : {}),
      };
      yield* this.answerFixedMessage(navigation.message, conversationId, userId, accessToken);
      return;
    }
    if (navigation && navigation.action === "open") {
      yield { type: "navigate", action: "open" };
    }

    // Un « test » ou un « merci » seul, dans le canal permanent : un accusé d'une
    // ligne, sans modèle (Yann, 13 décembre : « beaucoup plus concis et réactif »). Dans une
    // conversation classique, un merci reste une réplique que le modèle peut prolonger.
    const smallTalk =
      conversation.kind === "assistant" && command === null && navigation === null
        ? parseSmallTalk(lastUserText)
        : null;
    if (smallTalk !== null) {
      yield* this.answerFixedMessage(smallTalk, conversationId, userId, accessToken);
      return;
    }

    // Sans l'outil de rangement, la commande n'aurait rien à appeler : on le dit.
    if (command?.name === "ranger" && !this.proposeFolders) {
      yield* this.answerFixedMessage(RANGER_PAUSED_MESSAGE, conversationId, userId, accessToken);
      return;
    }

    let text = "";
    let provider: string | null = null;
    let model: string | null = null;
    const toolCalls: LlmToolCall[] = [];
    let openedCalendar = false;
    // Un cochage lu par le serveur s'applique tout de suite (décision de Yann, 28 décembre).
    let appliesDirectly = false;
    let assistantMessage: Message | null = null;
    // Une suggestion capturée est déjà une carte à l'écran : ça compte comme
    // une réponse du tour, même sans le moindre mot de texte.
    let suggestionCaptured = false;

    // Entretien du fil : résolu avant l'appel au modèle, parce qu'il décide des
    // outils qu'on lui expose — et il se lit à partir du profil.
    const todo = await this.pendingHousekeeping(conversation, context, now, userId, accessToken);

    // « ok », « oui », « valide » — et rien d'autre — valident la carte en attente la plus récente
    // (décision de Yann, 17 décembre). Décidé ici, par le serveur : le modèle refaisait la
    // proposition, et l'ancien raccourci de l'écran ne laissait pas de trace dans le fil.
    // C'est un geste de l'utilisateur, donc conforme au §12.1.
    if (command === null && this.agree && isPlainConsent(lastUserText)) {
      const waiting = latestPendingCard(todo.decided);
      if (waiting) {
        yield* this.answerAgreement(waiting, conversationId, userId, accessToken);
        return;
      }
    }

    const baseSystem = buildSystemPrompt(conversation.kind, todo, context, now);
    // Chaque commande n'a de sens que là où son outil est exposé — jamais
    // dans le canal permanent pour /ranger, jamais dans une
    // conversation classique pour /bug (A.10) : la note serait sinon une
    // consigne pour un outil que le modèle ne peut pas appeler.
    // `command.name` exclut déjà "aide" ici : le premier `if` de la méthode
    // court-circuite ce cas avant d'atteindre ce point.
    const activeCommand = command
      ? { note: COMMAND_NOTES[command.name], args: command.args }
      : null;
    const system =
      activeCommand && todo.tools.includes(activeCommand.note.tool)
        ? [baseSystem, "", ...activeCommand.note.describe(activeCommand.args)].join("\n")
        : baseSystem;

    // Le modèle du profil ne remplace celui du serveur que s'il existe :
    // `null` veut dire « celui que le serveur a retenu », et non « aucun ».
    const turnModel = this.modelFor(context, dialogue);
    const request: LlmCompletionRequest = {
      system,
      messages: this.toLlmMessages(dialogue),
      tools: todo.tools,
      ...(turnModel ? { model: turnModel } : {}),
    };

    // Certains modèles recopient les outils en texte — JSON `{"title":...}`
    // ou pseudo-appels `nameconversation("…")` / `suggestfolders([...])` —
    // au lieu d'émettre de vrais `tool_call`. On filtre tant qu'il y a des
    // outils dans le tour ; le JSON de titre seulement si `name_conversation`
    // est réellement proposé (une fois le fil nommé, `{"title":...}` peut
    // être une réponse légitime).
    const textLeak =
      todo.tools.length > 0
        ? createTextLeakFilter({
            toolNames: todo.tools.map((tool) => tool.name),
            stripTitleJson: todo.tools.includes(NAME_CONVERSATION),
          })
        : null;
    // Le titre peut aussi être recopié plus loin que le début de la réponse,
    // dans un bloc de code : même condition que le JSON de titre en tête.
    const titleBlock = todo.tools.includes(NAME_CONVERSATION) ? createTitleBlockFilter() : null;
    const trailingLeak = createTrailingLeakFilter(KNOWN_TOOL_NAMES);
    // La relance sans outils a son propre filtre : privé d'outils, le modèle y
    // recopie d'autant plus volontiers les siens en texte, et le filtre du
    // premier appel, une fois coupé, avalerait toute la relance.
    const retryLeak = createTrailingLeakFilter(KNOWN_TOOL_NAMES);

    // Où part le temps d'un tour (Yann, 1er décembre : « c'est très très long ») :
    // premier mot, début de la proposition, fin, et taille de la consigne.
    const timing = { start: Date.now(), firstText: 0, proposing: 0, inputTokens: 0 };
    let announced = false;
    let firstCallEndedAt = 0;
    let secondCallMs = 0;
    let titleJob: Promise<string | null> | null = null;

    logger.info(SCOPE, describePrompt(request));

    try {
      // Un ordre simple (tâche, rendez-vous, courses) ne passe pas par le modèle : le serveur bâtit
      // lui-même la carte, tout de suite, et la réponse ne dépend plus de son humeur (Yann,
      // 17 décembre). Toujours une proposition en attente (§12.1).
      const serverTurn =
        command === null && lastUserText.length > 0 && !context.onboarding
          ? readServerTurn(navigation?.rest ?? lastUserText, now, context, todo)
          : null;
      const mainStream = serverTurn ? serverStream(serverTurn) : this.llm.stream(request);
      if (serverTurn?.direct) {
        appliesDirectly = true;
        // La Todo s'ouvre à droite pendant que la réponse s'écrit : on voit les cases se cocher.
        yield { type: "navigate", action: "open" };
      }
      // Le titre se demande à part, en même temps que la réponse : il ne retarde rien. Une
      // conversation encore intitulée par défaut, et seulement la classique (le canal
      // permanent n'a pas de titre à donner).
      const titleSource =
        conversation.kind !== "assistant" && conversation.title === DEFAULT_CONVERSATION_TITLE
          ? dialogue.find((message) => message.role === "user")?.content
          : undefined;
      titleJob = titleSource ? this.titleFor(titleSource, turnModel) : null;

      for await (const chunk of mainStream) {
        if (chunk.type === "text") {
          if (timing.firstText === 0) timing.firstText = Date.now();
          const head = textLeak ? textLeak.push(chunk.text) : chunk.text;
          const visible = trailingLeak.push(titleBlock ? titleBlock.push(head) : head);
          if (visible.length > 0) {
            text += visible;
            yield { type: "text", text: visible };
          }
        } else if (chunk.type === "tool_call_start") {
          // Une proposition se prépare : l'app ouvre déjà la Todo, la carte suivra.
          if (!announced && PROPOSING_TOOL_NAMES.has(chunk.name)) {
            announced = true;
            timing.proposing = Date.now();
            yield { type: "proposing" };
          }
        } else if (chunk.type === "tool_call") {
          toolCalls.push(chunk.toolCall);
        } else if (chunk.type === "done") {
          provider = chunk.response.provider;
          model = chunk.response.model;
          timing.inputTokens = chunk.response.usage.inputTokens;
        }
      }
      firstCallEndedAt = Date.now();
      logger.info(SCOPE, describeTiming(timing, firstCallEndedAt));

      // Le modèle a compris « fais voir la todo » : l'écran Calendrier s'ouvre comme pour un ordre
      // que le serveur lit lui-même.
      openedCalendar = toolCalls.some((toolCall) => toolCall.name === OPEN_CALENDAR.name);
      if (openedCalendar) yield { type: "navigate", action: "open", page: true };

      // « Accélère la voix », « passe en thème sombre » : un réglage se change tout de suite, dans la
      // conversation, sans volet ni carte à valider (Yann, 29 décembre). Il se rétablit d'un mot ou
      // dans les Réglages. Seul dans le tour : à côté d'une autre proposition, il resterait une carte.
      if (
        toolCalls.length === 1 &&
        toolCalls[0]?.name === SUGGEST_UPDATE_SETTINGS.name &&
        isAllowedByScope(SUGGEST_UPDATE_SETTINGS.name, context.scope)
      ) {
        const settings = updateSettingsPayloadSchema.safeParse(toolCalls[0].input);
        if (settings.success) {
          appliesDirectly = true;
          // Les réglages de la voix vivent sur l'appareil : l'app les applique à la réception.
          if (settings.data.device) {
            yield { type: "device_settings", device: settings.data.device };
          }
        }
      }

      // « Coche ce que j'ai fait ce matin », compris par le modèle : le serveur retrouve les tâches
      // et les coche tout de suite, la Todo s'ouvrant à droite (cochage direct, `docs/CERVEAU.md`).
      // Seul dans le tour : à côté d'une autre proposition, la coche resterait une carte.
      const checkIndex = toolCalls.findIndex((toolCall) => toolCall.name === CHECK_TASKS.name);
      const checkCall = toolCalls[checkIndex];
      if (checkCall) {
        const update = checkCallToUpdate(
          checkCall,
          now,
          context.timezone,
          todo,
          context.preferences?.dayPartBounds,
        );
        if (update) {
          toolCalls[checkIndex] = update;
          if (toolCalls.length === 1 && !appliesDirectly) {
            appliesDirectly = true;
            yield { type: "navigate", action: "open" };
          }
        } else {
          toolCalls.splice(checkIndex, 1);
          if (text.trim().length === 0) {
            text = NOTHING_TO_CHECK;
            yield { type: "text", text };
          }
        }
      }

      const head = textLeak?.flush() ?? "";
      const settled = titleBlock ? titleBlock.push(head) + titleBlock.flush() : head;
      const tail = trailingLeak.push(settled) + trailingLeak.flush();
      if (tail.length > 0) {
        text += tail;
        yield { type: "text", text: tail };
      }

      // Le modèle s'en tient parfois à l'appel d'outil, sans un mot pour
      // l'utilisateur : la carte s'affiche, et la question posée reste sans
      // réponse. Un second tour la lui donne, la consigne n'ayant pas suffi.
      if (text.length === 0 && needsWrittenAnswer(conversation.kind, toolCalls)) {
        const writtenByServer =
          askForListContent(toolCalls) ??
          answerExistingLists(
            toolCalls.map((toolCall) => withCorrectedDueDates(toolCall, now, context.timezone)),
            todo.lists,
          );

        if (writtenByServer !== null) {
          text = writtenByServer;
          yield { type: "text", text: writtenByServer };
        } else {
          const secondCallStartedAt = Date.now();
          for await (const chunk of this.answerAfterToolCall(request, toolCalls)) {
            const visible = retryLeak.push(chunk);
            if (visible.length > 0) {
              text += visible;
              yield { type: "text", text: visible };
            }
          }
          secondCallMs = Date.now() - secondCallStartedAt;

          const retryTail = retryLeak.flush();
          if (retryTail.length > 0) {
            text += retryTail;
            yield { type: "text", text: retryTail };
          }
        }
      }

      // Une carte annoncée sans appel d'outil n'existe pas : une relance en
      // exige l'appel, sinon la phrase fausse est remplacée (§12.1).
      const proposing = todo.tools.filter((tool) => CHANNEL_REMINDER_TOOLS.includes(tool));
      const calledProposal = toolCalls.some((call) =>
        proposing.some((tool) => tool.name === call.name),
      );
      // Une proposition de ce fil attend encore son geste et le texte la dit déjà faite
      // (« Voici la tâche ajoutée à ton agenda », après un « oui » tapé dans le fil) : c'est
      // faux, rien n'est créé tant que l'utilisateur n'a pas touché la carte (§12.1). Le serveur
      // dit alors la vérité au lieu de relancer le modèle, qui empilerait une seconde carte.
      const calledCreation = toolCalls.some((call) =>
        CHANNEL_REMINDER_TOOLS.some((tool) => tool.name === call.name),
      );
      const creationPending = ["create_task_list", "create_events", "create_recurring_event"].some(
        (kind) => isPending(todo.decided, kind as Suggestion["kind"]),
      );
      if (creationPending && !calledCreation && claimsCreated(text)) {
        text = PENDING_REMINDER;
      } else if (proposing.length > 0 && !calledProposal && claimsProposal(text)) {
        const recovered = await this.demandProposal(request, proposing);
        if (recovered.length > 0) toolCalls.push(...recovered);
        else text = BROKEN_PROMISE;
      }
    } finally {
      // `finally` et non la sortie nominale : si le client se déconnecte en
      // pleine génération, le texte déjà produit est déjà facturé. Le perdre
      // priverait l'utilisateur d'une réponse qu'il retrouverait de toute façon
      // au rechargement.
      text += trailingLeak.push(textLeak?.flush() ?? "") + trailingLeak.flush() + retryLeak.flush();
      const leaks = [trailingLeak.leaked(), retryLeak.leaked()].filter(
        (leak): leak is string => leak !== null,
      );
      if (leaks.length > 0) {
        logger.warn(SCOPE, "Appel d'outil recopié en texte en fin de réponse : retiré.");
      }
      if (leaks.length > 0 || trailingLeak.narrated() || retryLeak.narrated()) {
        text = withoutLeakIntro(text);
      }
      // Écrites avant le dernier `yield`, et non après : rien n'oblige
      // l'appelant à consommer cet événement, et le code qui le suivrait ne
      // s'exécuterait alors jamais. Une proposition perdue ici le serait
      // définitivement — le modèle ne sera pas rejoué.
      for (const toolCall of splitEventsOneByOne(foldTaskListIntoRecurringEvent(toolCalls))) {
        if (APPLIED_DIRECTLY.has(toolCall.name)) continue;
        // Retirer l'outil du jeu remis au modèle suffit en pratique, mais rien
        // ne garantit qu'il n'en nommera pas un autre. Une capacité coupée dans
        // les réglages ne doit produire aucune suggestion, quel que soit le
        // chemin par lequel l'appel arrive (A.10).
        if (!isAllowedByScope(toolCall.name, context.scope)) {
          logger.warn(SCOPE, `Appel d'outil hors du périmètre autorisé, ignoré : ${toolCall.name}`);
          continue;
        }
        try {
          const corrected = withCorrectedEventsStartsAt(
            withCorrectedRecurringEventStartsAt(
              withCorrectedRescheduleDueDate(
                // Les dates d'abord : une liste du même titre à un autre moment
                // n'est pas un doublon (Yann, 1er décembre : « PRO » à 11h30 après
                // « PRO » à 10h était écartée).
                withoutExistingLists(
                  withUserWording(
                    withCorrectedDueDates(
                      withListIdOfTasks(
                        withVerifiedTaskIds(
                          withVerifiedFolders(toolCall, todo.filing?.folders ?? []),
                          todo.lists,
                        ),
                        todo.lists,
                      ),
                      now,
                      context.timezone,
                    ),
                    { lines: linesSource, day: lastUserText },
                    now,
                    context.timezone,
                  ),
                  todo.lists,
                ),
                now,
                context.timezone,
              ),
              context.timezone,
            ),
            context.timezone,
          );
          // Une proposition écartée à la capture n'affiche aucune carte : elle
          // ne peut pas tenir lieu de réponse au tour.
          const captured = await this.suggestions.capture(
            userId,
            conversationId,
            corrected,
            accessToken,
          );
          if (captured) {
            suggestionCaptured = true;
            if (captured.kind === "create_task_list") {
              await this.supersedePendingLists(todo.decided, accessToken);
            }
            if (appliesDirectly) {
              await this.applyDirectly(captured.id, userId, accessToken);
            }
          }
        } catch (error) {
          // Une capture ne doit jamais faire perdre les suivantes : sans cet
          // isolement, l'échec d'un seul appel d'outil (ex. une nature de
          // suggestion que la contrainte de la table ne reconnaît pas encore)
          // coupait la boucle et emportait avec lui les propositions du même
          // tour qui restaient à capturer.
          logger.error(
            SCOPE,
            `Capture de suggestion \`${toolCall.name}\` impossible :`,
            error instanceof Error ? error.message : error,
          );
        }
      }

      // Avant d'écrire la réponse, et non après : si le serveur écarte toutes les propositions
      // (charge utile invalide, capacité coupée), le texte ne doit pas dire que c'est fait.
      const proposed = toolCalls.some((call) => PROPOSING_TOOL_NAMES.has(call.name));
      if (proposed && !suggestionCaptured && claimsCreated(text)) {
        text = DISCARDED_PROPOSAL;
      }

      // Résolu avant l'écriture : les réponses proposées voyagent sur le
      // message qui porte la question, pas dans une seconde requête. Une
      // question écrite en texte ne sert qu'à défaut de l'outil, qui la porte
      // sous sa forme voulue.
      const leakedBlock = leaks.map(leakedQuestionBlock).find((block) => block !== null) ?? null;
      const asked =
        readQuestion(toolCalls) ?? (leakedBlock === null ? null : readLeakedQuestion(leakedBlock));
      // Une question recopiée qui ne tient pas en boutons — une réponse trop
      // longue pour un bouton, une seule réponse — reste une question : elle
      // s'affiche en texte plutôt que de disparaître avec le nom de l'outil.
      if (asked === null && leakedBlock !== null) {
        text = text.length > 0 ? `${text}\n\n${leakedBlock}` : leakedBlock;
      }
      // La bascule prime sur tout ce que le modèle a pu écrire : l'annonce doit
      // être la même à chaque fois, puisque c'est elle qui porte la validation.
      const redirectTitle = readRedirectTitle(conversation.kind, toolCalls);
      const content = redirectTitle
        ? SWITCH_ANNOUNCEMENT
        : text.length > 0
          ? text
          : openedCalendar
            ? OPENED
            : (asked?.question ?? "");

      assistantMessage =
        content.length > 0
          ? await this.conversations.appendMessage(
              conversationId,
              userId,
              {
                content,
                inputMode: "text",
                role: "assistant",
                attachmentIds: [],
                provider,
                model,
                ...(asked && !redirectTitle
                  ? { choices: asked.choices, question: asked.question }
                  : {}),
                ...(redirectTitle ? { redirectTitle } : {}),
              },
              accessToken,
            )
          : null;

      await this.applyTitle(conversationId, titleJob, accessToken);

      await this.applyOnboardingMemory(userId, toolCalls, accessToken);

      logger.info(
        SCOPE,
        describeTurn({
          startedAt,
          modelStartedAt: timing.start,
          firstCallEndedAt: firstCallEndedAt === 0 ? Date.now() : firstCallEndedAt,
          secondCallMs,
          endedAt: Date.now(),
          tools: toolCalls.map((toolCall) => toolCall.name),
          requestedModel: turnModel ?? null,
          usedModel: model,
        }),
      );

      if (assistantMessage) yield { type: "done", message: assistantMessage };
    }

    // Le modèle a pu répondre sans lever d'erreur technique et pourtant ne
    // rien produire d'exploitable (ex. un moteur qui ne rend aucun appel
    // d'outil, cf. Sonar) : sans ce garde-fou, le tour se clôt sans un mot ni
    // une carte, et l'utilisateur ne sait même pas que sa demande a été reçue.
    if (!assistantMessage && !suggestionCaptured) {
      throw httpError(
        502,
        "Le modèle n'a produit aucune réponse. Réessayez, ou changez de modèle dans Réglages.",
      );
    }
  }

  private async *answerAgreement(
    waiting: Suggestion,
    conversationId: string,
    userId: string,
    accessToken: string,
  ): AsyncGenerator<MessageStreamEvent> {
    let reply = AGREED_MESSAGE;
    if (waiting.kind === "report_bug") {
      reply = AGREEMENT_NEEDS_GESTURE_MESSAGE;
    } else {
      try {
        const handled = (await this.agree?.(waiting.id, userId, accessToken)) ?? false;
        if (!handled) reply = AGREEMENT_FAILED_MESSAGE;
      } catch (error) {
        logger.warn(
          SCOPE,
          `Validation par « ok » impossible : ${error instanceof Error ? error.message : "erreur inconnue"}`,
        );
        reply = AGREEMENT_FAILED_MESSAGE;
      }
    }
    yield* this.answerFixedMessage(reply, conversationId, userId, accessToken);
  }

  /**
   * « Ouvre mes mails sur ma boîte Infomaniak » : le serveur retrouve la boîte parmi celles de
   * l'utilisateur. Une seule correspond : l'écran s'ouvre dessus. Aucune ou plusieurs : il le dit
   * et nomme les boîtes, sans deviner.
   */
  private async readMailboxes(
    list: (userId: string, accessToken: string) => Promise<MailboxRef[]>,
    userId: string,
    accessToken: string,
  ): Promise<MailboxRef[]> {
    try {
      return await list(userId, accessToken);
    } catch (error) {
      logger.warn(
        SCOPE,
        `Boîtes mail illisibles : ${error instanceof Error ? error.message : "erreur inconnue"}`,
      );
      return [];
    }
  }

  private async *openMailbox(
    name: string,
    accounts: MailboxRef[],
    conversationId: string,
    userId: string,
    accessToken: string,
  ): AsyncGenerator<MessageStreamEvent> {
    const found = matchMailboxes(name, accounts);
    const only = found.length === 1 ? found[0] : undefined;
    if (only) {
      yield { type: "goto", screen: "mail", accountId: only.id };
      yield* this.answerFixedMessage(
        `Voilà, ta boîte ${only.address}.`,
        conversationId,
        userId,
        accessToken,
      );
      return;
    }
    const addresses = (found.length > 1 ? found : accounts).map((account) => account.address);
    const reply =
      addresses.length === 0
        ? "Je ne vois aucune boîte mail reliée. Relie-en une dans l'écran des mails."
        : found.length > 1
          ? `Laquelle ? ${addresses.join(", ")}.`
          : `Je ne trouve pas de boîte « ${name} ». Tes boîtes : ${addresses.join(", ")}.`;
    yield* this.answerFixedMessage(reply, conversationId, userId, accessToken);
  }

  /**
   * Cocher sur ordre net : la proposition est écrite puis validée aussitôt, sans carte à valider
   * (décision de Yann, 28 décembre ; écart consigné dans `docs/CERVEAU.md`). La trace reste dans le
   * fil, et cocher se défait d'un geste dans la Todo. Si la validation échoue, la proposition reste
   * en attente : l'utilisateur la valide à la main, comme avant.
   */
  private async applyDirectly(
    suggestionId: string,
    userId: string,
    accessToken: string,
  ): Promise<void> {
    try {
      const handled = (await this.agree?.(suggestionId, userId, accessToken)) ?? false;
      if (!handled) logger.warn(SCOPE, "Cochage direct non appliqué : la carte reste à valider.");
    } catch (error) {
      logger.warn(
        SCOPE,
        `Cochage direct impossible : ${error instanceof Error ? error.message : "erreur inconnue"}`,
      );
    }
  }

  /**
   * Répond à une commande (/aide, /ranger) sans appeler le modèle : un texte fixe
   * plutôt qu'un tour de dialogue, pour qu'il ne varie jamais ni n'invente une
   * fonctionnalité absente.
   */
  private async *answerFixedMessage(
    message: string,
    conversationId: string,
    userId: string,
    accessToken: string,
  ): AsyncGenerator<MessageStreamEvent> {
    yield { type: "text", text: message };

    const assistantMessage = await this.conversations.appendMessage(
      conversationId,
      userId,
      {
        content: message,
        inputMode: "text",
        role: "assistant",
        attachmentIds: [],
        provider: null,
        model: null,
      },
      accessToken,
    );

    yield { type: "done", message: assistantMessage };
  }

  /**
   * Relance qui exige l'appel d'outil que le modèle a annoncé sans le faire.
   *
   * Seuls les appels d'outils sont gardés : le texte de la relance est jeté,
   * la réponse du tour ayant déjà été écrite. Un échec rend une liste vide —
   * l'appelant remplace alors la promesse par un message honnête.
   */
  private async demandProposal(
    request: LlmCompletionRequest,
    tools: LlmTool[],
  ): Promise<LlmToolCall[]> {
    logger.warn(SCOPE, "Carte annoncée sans appel d'outil : relance pour l'obtenir.");

    const calls: LlmToolCall[] = [];
    try {
      const stream = this.llm.stream({
        ...request,
        system: [
          request.system ?? "",
          "",
          "Tu viens d'annoncer une proposition sans appeler l'outil : aucune carte n'existe.",
          "Appelle maintenant l'outil qui convient, avec ce qui a été convenu dans l'échange.",
          "N'écris rien d'autre.",
        ].join("\n"),
        tools,
      });

      for await (const chunk of stream) {
        if (chunk.type === "tool_call") calls.push(chunk.toolCall);
      }
    } catch (error) {
      logger.error(
        SCOPE,
        "Relance de la proposition impossible :",
        error instanceof Error ? error.message : error,
      );
      return [];
    }

    return calls;
  }

  /**
   * Second tour, quand le premier n'a produit qu'un appel d'outil.
   *
   * Sans lui, la demande de l'utilisateur reste sans réponse : le fil n'affiche
   * qu'une carte, et rien ne dit ce qui a été compris. Le rattrapage est rendu
   * en flux comme la réponse ordinaire — c'en est une, arrivée en deux temps.
   *
   * Aucun outil n'est remis au modèle : la proposition du premier tour sera
   * captée de toute façon, et la rejouer afficherait deux cartes pour un seul
   * geste. Un échec est consigné puis abandonné — le tour reste exploitable
   * sans ce second texte, alors que le faire échouer perdrait la proposition
   * avec lui.
   */
  private async *answerAfterToolCall(
    request: LlmCompletionRequest,
    toolCalls: LlmToolCall[],
  ): AsyncGenerator<string> {
    logger.warn(SCOPE, "Tour sans réponse écrite : second appel pour répondre à l'utilisateur.");

    try {
      const stream = this.llm.stream({
        ...request,
        system: [request.system ?? "", "", proposalReminder(toolCalls)].join("\n"),
        tools: [],
      });

      for await (const chunk of stream) {
        if (chunk.type === "text") yield chunk.text;
      }
    } catch (error) {
      logger.error(
        SCOPE,
        "Rattrapage de réponse impossible :",
        error instanceof Error ? error.message : error,
      );
    }
  }

  /**
   * Réglages et mémoire de l'utilisateur, tels que le tour de dialogue les lit.
   *
   * Un profil illisible retombe sur les valeurs par défaut plutôt que de faire
   * échouer le tour : c'est ce que voit un compte qui n'a jamais ouvert ses
   * réglages, donc le plus proche de ce que l'utilisateur attend. L'accueil est
   * alors réputé fait — mieux vaut manquer une conversation d'accueil que la
   * rejouer indéfiniment à chaque message.
   */
  private async contextFor(userId: string, accessToken: string): Promise<AssistantContext> {
    // Les souvenirs ne dépendent pas du profil : les lire à la suite ajoutait un aller-retour
    // à la base avant le premier mot (Yann, 5 décembre : 1,3 à 1,8 s avant même le modèle).
    const [profile, memoryItems] = await Promise.all([
      this.users.findById(userId, accessToken),
      this.readMemoryItems(accessToken),
    ]);

    if (!profile) {
      logger.warn(
        SCOPE,
        "Profil introuvable au moment de borner l'assistant : réglages par défaut.",
      );
      return {
        name: DEFAULT_ASSISTANT_NAME,
        displayName: null,
        timezone: DEFAULT_TIMEZONE,
        scope: assistantScopeSchema.parse({}),
        memory: null,
        onboarding: false,
        model: null,
        preferences: null,
      };
    }

    return {
      name: profile.preferences.assistantName,
      displayName: profile.displayName,
      timezone: profile.preferences.timezone,
      scope: profile.preferences.scope,
      memory: joinKnownAbout(profile.memory, memoryItems),
      onboarding: profile.onboardingCompletedAt === null,
      model: profile.preferences.llmModel,
      preferences: profile.preferences,
    };
  }

  /**
   * Ce que l'utilisateur a accepté de faire retenir depuis l'accueil.
   *
   * Une lecture qui échoue rend une liste vide : la mémoire de l'accueil reste seule, car
   * retenir des goûts affine les réponses, ça ne doit jamais empêcher d'en donner une.
   */
  private async readMemoryItems(accessToken: string): Promise<string[]> {
    if (!this.memories) return [];

    try {
      const items = await this.memories.findAll(accessToken);
      return items.map((item) => item.content);
    } catch (error) {
      logger.warn(
        SCOPE,
        `Souvenirs illisibles, mémoire de l'accueil seule : ${error instanceof Error ? error.message : "erreur inconnue"}`,
      );
      return [];
    }
  }

  /**
   * Outils du tour, et ce qu'il faut injecter dans la consigne pour que le
   * modèle propose juste.
   *
   * Le canal permanent a son propre jeu (A.10) et reçoit en plus l'agenda
   * proche — il annonce les rappels comme premier de ses quatre sujets, et sans
   * cette lecture il ne pourrait qu'inventer. Une conversation classique reçoit
   * de quoi se nommer tant qu'elle porte le titre par défaut, et de quoi se
   * ranger — d'office tant qu'elle n'est dans aucun dossier, sur demande
   * explicite une fois classée (§12.1).
   *
   * Dans les deux registres, une proposition qui attend déjà une réponse retire
   * l'outil correspondant du jeu : la relancer à chaque message empilerait les
   * cartes sur un geste que l'utilisateur a laissé venir.
   *
   * Le périmètre s'applique en amont de tout le reste : un outil dont la
   * capacité est désactivée n'entre pas dans le jeu, et la consigne cesse du
   * même coup de le réclamer.
   */
  private async pendingHousekeeping(
    conversation: Conversation,
    context: AssistantContext,
    now: Date,
    userId: string,
    accessToken: string,
  ): Promise<Housekeeping> {
    const scope = context.scope;

    if (conversation.kind === "assistant") {
      const tools = allowed(ASSISTANT_TOOLS, scope);

      // L'accueil se déroule dans le canal permanent : tant qu'il n'est pas
      // clos, le modèle doit pouvoir le clore lui-même. Ni l'agenda ni les
      // dossiers n'y ont leur place — le compte vient d'être créé, les deux
      // sont vides, et la consigne d'accueil doit rester une conversation.
      if (context.onboarding) {
        const welcoming = tools.filter(
          (tool) =>
            !CHANNEL_REMINDER_TOOLS.includes(tool) &&
            tool !== SUGGEST_MEMORY &&
            !ORGANIZATION_TOOLS.includes(tool) &&
            tool !== SUGGEST_UPDATE_SETTINGS,
        );
        welcoming.push(FINISH_ONBOARDING);
        return {
          tools: welcoming,
          filing: null,
          channel: null,
          organization: null,
          lists: [],
          decided: [],
        };
      }

      // Les trois lectures partent ensemble : les enchaîner ajoutait deux
      // allers-retours de base au délai qui précède le premier mot de la
      // réponse, alors qu'aucune ne dépend du résultat des autres.
      const [decided, tree, organization] = await Promise.all([
        this.suggestions.listForConversation(conversation.id, accessToken),
        this.folders.getTree(accessToken),
        this.organizationFor(scope, now, context.timezone, userId, accessToken),
      ]);

      // Une proposition qui attend un geste retire son outil, comme en
      // conversation classique — sauf les todolistes : c'est par
      // `suggest_task_list` que la carte en attente se corrige.
      const structuring = tools.filter(
        (tool) =>
          !(tool === SUGGEST_PROJECT_FOLDERS && isPending(decided, "create_project_folders")) &&
          !(tool === SUGGEST_RECURRING_EVENT && isPending(decided, "create_recurring_event")) &&
          !(tool === SUGGEST_EVENTS && isPending(decided, "create_events")) &&
          !(tool === SUGGEST_MEMORY && isPending(decided, "remember")) &&
          !(tool === SUGGEST_UPDATE_SETTINGS && isPending(decided, "update_settings")) &&
          !(tool === CHECK_TASKS && !canCheckTasks(organization, [])) &&
          !(ORGANIZATION_TOOLS.includes(tool) && !canDesignate(organization)) &&
          !(tool === SUGGEST_UPDATE_EVENT && isPending(decided, "update_event")) &&
          !(tool === SUGGEST_DELETE_ITEM && isPending(decided, "delete_item")),
      );

      // L'arborescence n'est remise au modèle que s'il peut en proposer une :
      // sans l'outil, elle ne ferait qu'allonger la consigne.
      const folders = structuring.includes(SUGGEST_PROJECT_FOLDERS) ? tree : [];

      return {
        tools: structuring,
        filing: null,
        channel: { folders },
        organization,
        lists: [],
        decided,
      };
    }

    // Autorisé tant que la capacité reste active — classé ou non : une
    // conversation déjà rangée doit pouvoir être reclassée sur demande
    // explicite (§12.1), pas seulement lors de son premier rangement.
    const mayFile = this.proposeFolders && scope.folderOrganization;

    const [decided, tree, lists, organization] = await Promise.all([
      this.suggestions.listForConversation(conversation.id, accessToken),
      mayFile ? this.folders.getTree(accessToken) : Promise.resolve<FolderTreeNode[]>([]),
      // Les listes nées de ce fil, pour que « complète la liste » ait de quoi
      // désigner celle dont on parle plutôt qu'une seconde à créer.
      this.tasks.listForConversation(conversation.id, accessToken),
      // Une réunion ou une visio ne voit ni l'agenda ni les listes : ses réponses viennent d'elle
      // seule (Yann, 29 décembre : un résumé de réunion devenu rapport sur tout son emploi du temps).
      conversation.kind === "meeting" || conversation.kind === "visio"
        ? Promise.resolve(null)
        : this.organizationFor(scope, now, context.timezone, userId, accessToken),
    ]);

    const tools = allowed(CHAT_TOOLS, scope).filter(
      (tool) =>
        // `SUGGEST_FOLDERS` n'est rendu qu'aux conversations non classées : il
        // n'a rien à proposer sur un fil déjà rangé.
        tool !== SUGGEST_FOLDERS &&
        // `SUGGEST_TASK_LIST` reste exposé même quand une proposition de
        // todolistes attend : c'est par lui que « détaille les courses » corrige
        // la carte en attente, que la nouvelle remplace (`supersedePendingLists`)
        // au lieu de s'y empiler.
        // Compléter suppose qu'il y ait quelque chose à compléter : sans liste
        // sur ce fil, l'outil n'aurait aucun identifiant à recevoir et le
        // modèle en inventerait un.
        !(
          tool === SUGGEST_TASK_LIST_ITEMS &&
          (lists.length === 0 || isPending(decided, "add_task_list_items"))
        ) &&
        // Même garde-fou pour la reprogrammation : rien à décaler sans liste
        // née de ce fil, et une reprogrammation déjà proposée attend une
        // réponse avant d'en empiler une seconde.
        !(
          tool === SUGGEST_TASK_LIST_DUE_DATE &&
          ((lists.length === 0 && !canDesignate(organization)) ||
            isPending(decided, "update_task_list_due_date"))
        ) &&
        // Rien à déplacer ni à supprimer sans élément de l'agenda à désigner, et
        // une proposition du même geste qui attend déjà un geste n'est pas doublée.
        !(ORGANIZATION_TOOLS.includes(tool) && !canDesignate(organization)) &&
        !(tool === SUGGEST_UPDATE_EVENT && isPending(decided, "update_event")) &&
        !(tool === SUGGEST_DELETE_ITEM && isPending(decided, "delete_item")) &&
        // Cocher ou renommer suppose des lignes à désigner : une liste
        // vide n'a pas d'identifiant de tâche, et le modèle en inventerait
        // un. Une modification déjà proposée attend un geste avant d'en
        // empiler une seconde.
        !(
          tool === SUGGEST_UPDATE_TASK_ITEMS &&
          (lists.every((list) => list.tasks.length === 0) ||
            isPending(decided, "update_task_list_items"))
        ) &&
        // Une série déjà proposée attend un geste : la reproposer empilerait
        // deux cartes pour le même rendez-vous (§12.1).
        !(tool === SUGGEST_RECURRING_EVENT && isPending(decided, "create_recurring_event")) &&
        // Même garde-fou pour des rendez-vous ponctuels déjà proposés.
        !(tool === SUGGEST_EVENTS && isPending(decided, "create_events")) &&
        // Un souvenir déjà proposé attend un geste : en empiler un second
        // noierait la question dans le fil.
        !(tool === SUGGEST_MEMORY && isPending(decided, "remember")) &&
        // Cocher n'a pas besoin d'identifiant du modèle : il suffit qu'il y ait des tâches à cocher
        // quelque part dans l'agenda ou le fil.
        !(tool === CHECK_TASKS && !canCheckTasks(organization, lists)) &&
        !(tool === SUGGEST_UPDATE_SETTINGS && isPending(decided, "update_settings")),
    );

    if (!mayFile || isPending(decided, "assign_folders")) {
      return { tools, filing: null, channel: null, organization, lists, decided };
    }

    tools.push(SUGGEST_FOLDERS);
    return {
      tools,
      filing: { folders: tree, currentFolderIds: conversation.folderIds },
      channel: null,
      organization,
      lists,
      decided,
    };
  }

  /**
   * L'agenda et les listes de l'utilisateur, tels que le modèle les lit
   * (demande de Yann : un cerveau qui voit ce qu'il y a à organiser).
   *
   * Rien n'est lu quand l'utilisateur a coupé « Jean-Claude voit mon agenda et
   * mes listes » : le serveur ne remet pas au modèle ce qu'il n'a pas le droit
   * de voir. Une lecture qui échoue donne un tour sans agenda, jamais un tour
   * perdu.
   */
  private async organizationFor(
    scope: AssistantScope,
    now: Date,
    timezone: string,
    userId: string,
    accessToken: string,
  ): Promise<Organization | null> {
    if (!scope.readsAgenda) return null;

    const range = agendaWindow(now, timezone);
    // Chaque lecture échoue pour son compte : des listes illisibles ne cachent
    // pas les rendez-vous, et inversement.
    const lenient = async <T>(what: string, read: () => Promise<T>, fallback: T): Promise<T> => {
      try {
        return await read();
      } catch (error) {
        logger.warn(
          SCOPE,
          `${what} illisibles, tour sans eux : ${error instanceof Error ? error.message : "erreur inconnue"}`,
        );
        return fallback;
      }
    };

    const [events, overview] = await Promise.all([
      lenient("Rendez-vous", () => this.calendar.list(range, userId, accessToken), []),
      lenient("Listes", () => this.tasks.overview(range, userId, accessToken), {
        due: [],
        undated: [],
      }),
    ]);
    return { events, due: overview.due, undated: overview.undated };
  }

  /**
   * Retire les propositions de todolistes que la nouvelle vient corriger.
   *
   * « Détaille les courses » pendant que la carte attend encore : le modèle
   * repropose la version corrigée, et l'ancienne passe en expirée plutôt que
   * de rester acceptable à côté — accepter les deux créerait les listes en
   * double. Un échec n'annule pas la nouvelle proposition, déjà enregistrée :
   * l'utilisateur garde de quoi trancher, au prix d'une carte de trop.
   */
  private async supersedePendingLists(decided: Suggestion[], accessToken: string): Promise<void> {
    const pending = decided.filter(
      (suggestion) => suggestion.status === "pending" && suggestion.kind === "create_task_list",
    );

    for (const previous of pending) {
      try {
        await this.suggestions.markResolved(previous.id, "expired", accessToken);
      } catch (error) {
        logger.warn(
          SCOPE,
          "Proposition de todolistes remplacée impossible à retirer :",
          error instanceof Error ? error.message : error,
        );
      }
    }
  }

  /**
   * Un titre pour une conversation neuve, d'après son premier message seulement.
   *
   * Appel à part et bref (quelques dizaines de jetons, pas la consigne du tour), lancé en
   * même temps que la réponse. Ne lève jamais : un titre manqué laisse le titre par défaut,
   * il ne doit pas coûter la réponse.
   */
  private async titleFor(
    firstMessage: string,
    model: string | null | undefined,
  ): Promise<string | null> {
    try {
      let raw = "";
      for await (const chunk of this.llm.stream({
        system: TITLE_INSTRUCTION,
        messages: [{ role: "user", content: firstMessage.slice(0, MAX_TITLE_SOURCE_LENGTH) }],
        tools: [],
        ...(model ? { model } : {}),
      })) {
        if (chunk.type === "text") raw += chunk.text;
      }
      return cleanConversationTitle(raw);
    } catch (error) {
      logger.warn(
        SCOPE,
        "Titre de conversation impossible, le titre par défaut reste.",
        error instanceof Error ? error.message : error,
      );
      return null;
    }
  }

  /**
   * Écrit le titre quand il est prêt. Appliqué directement, sans suggestion : c'est le
   * libellé de la conversation, pas une donnée que l'utilisateur aurait créée, et aucune
   * des applications de référence du §4.2 ne fait valider un titre. N'attend pas au-delà de
   * `TITLE_WAIT_MS` : il est lancé avec la réponse, il est presque toujours déjà prêt.
   */
  private async applyTitle(
    conversationId: string,
    job: Promise<string | null> | null,
    accessToken: string,
  ): Promise<void> {
    if (!job) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const title = await Promise.race([
      job,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), TITLE_WAIT_MS);
      }),
    ]);
    clearTimeout(timer);
    if (!title) return;

    try {
      await this.conversations.update(conversationId, { title }, accessToken);
    } catch (error) {
      logger.warn(
        SCOPE,
        "Titre de conversation non enregistré.",
        error instanceof Error ? error.message : error,
      );
    }
  }

  /**
   * Clôt l'accueil et enregistre ce qu'il a appris (§6.3, A.13).
   *
   * Appliqué directement, comme le titre : rien n'est créé dans les données de
   * l'utilisateur, on note ce qu'il vient de raconter de lui-même. Le faire
   * valider reviendrait à lui demander de confirmer ses propres réponses.
   *
   * Un échec d'écriture n'interrompt pas le tour : la réponse est déjà partie,
   * et l'accueil se rejouera au message suivant — moins gênant que de perdre
   * l'échange en cours.
   */
  private async applyOnboardingMemory(
    userId: string,
    toolCalls: LlmToolCall[],
    accessToken: string,
  ): Promise<void> {
    const call = toolCalls.find((toolCall) => toolCall.name === FINISH_ONBOARDING.name);
    if (!call) return;

    const memory = userMemorySchema.safeParse(call.input["memory"]);
    if (!memory.success) {
      logger.warn(SCOPE, "Appel `finish_onboarding` sans mémoire exploitable : accueil non clos.");
      return;
    }

    try {
      await this.users.completeOnboarding(userId, memory.data, accessToken);
    } catch (error) {
      logger.error(
        SCOPE,
        "Clôture de l'accueil impossible :",
        error instanceof Error ? error.message : error,
      );
    }
  }
}

/**
 * Titre de la conversation dédiée que le tour propose d'ouvrir (A.10).
 *
 * `null` hors du canal permanent : l'outil n'y est pas proposé, et un appel
 * égaré remplacerait une réponse légitime par l'annonce de bascule.
 *
 * Sans titre exploitable, on reste dans le canal : proposer d'ouvrir un fil
 * « Nouvelle conversation » vide serait plus déroutant que de ne rien faire.
 */
/**
 * Certains modèles recopient les outils en texte au lieu d'émettre de vrais
 * `tool_call` : JSON `{"title":…}` (OpenAI surtout) ou pseudo-appels
 * `nameconversation("…")` / `suggestfolders([...])`. On retient le début du
 * flux jusqu'à savoir si c'est une fuite — assez court pour ne pas retarder
 * une vraie réponse, assez long pour un titre ou un argument d'outil.
 */
const MAX_TEXT_LEAK_PREFIX = 800;

type TextLeakFilter = {
  push: (chunk: string) => string;
  flush: () => string;
  leakedTitle: () => string | null;
};

function createTextLeakFilter(options: {
  toolNames: string[];
  stripTitleJson: boolean;
}): TextLeakFilter {
  let buffer = "";
  let released = false;
  let title: string | null = null;
  const toolPattern = buildToolNamePattern(options.toolNames);

  const consume = (atEnd: boolean): string => {
    if (released) {
      const out = buffer;
      buffer = "";
      return out;
    }

    const verdict = inspectTextLeak(buffer, atEnd, {
      toolPattern,
      stripTitleJson: options.stripTitleJson,
    });
    if (verdict.kind === "hold") return "";

    if (verdict.kind === "stripped") {
      if (verdict.title !== null) title = verdict.title;
      // D'autres fuites peuvent suivre (JSON puis pseudo-appels, ou plusieurs
      // lignes d'outils) : on ne libère le flux qu'une fois le préambule nettoyé.
      buffer = verdict.rest;
      return consume(atEnd);
    }

    released = true;
    buffer = "";
    return verdict.text;
  };

  return {
    push(chunk) {
      if (released) return chunk;
      buffer += chunk;
      return consume(false);
    },
    flush: () => consume(true),
    leakedTitle: () => title,
  };
}

type TextLeakVerdict =
  | { kind: "hold" }
  | { kind: "passthrough"; text: string }
  | { kind: "stripped"; title: string | null; rest: string };

function inspectTextLeak(
  buffer: string,
  atEnd: boolean,
  options: { toolPattern: RegExp | null; stripTitleJson: boolean },
): TextLeakVerdict {
  const start = buffer.search(/\S/);
  if (start === -1) return atEnd ? { kind: "passthrough", text: buffer } : { kind: "hold" };

  if (options.stripTitleJson && buffer[start] === "{") {
    const json = inspectTitleJsonLeak(buffer, start, atEnd);
    if (json !== null) return json;
  }

  // Un appel d'outil recopié en JSON : {"name": "suggest_update_settings", "arguments": {…}} (Yann,
  // 18 décembre, après « je veux le volet ouvert à droite »).
  if (buffer[start] === "{") {
    const call = inspectJsonToolCallLeak(buffer, start, atEnd);
    if (call !== null) return call;
  }

  if (options.toolPattern) {
    const pseudo = inspectPseudoToolLeak(buffer, start, atEnd, options.toolPattern);
    if (pseudo !== null) return pseudo;
  }

  return { kind: "passthrough", text: buffer };
}

function inspectTitleJsonLeak(
  buffer: string,
  start: number,
  atEnd: boolean,
): TextLeakVerdict | null {
  const taken = takeJsonObject(buffer, start);
  if (taken === "incomplete") {
    if (atEnd) {
      // Un JSON de titre coupé n'a jamais été montré : le laisser tomber
      // plutôt que de persister `{"title":"Avi` au rechargement.
      return /^\s*\{\s*"title"/.test(buffer)
        ? { kind: "stripped", title: null, rest: "" }
        : { kind: "passthrough", text: buffer };
    }
    if (buffer.length > MAX_TEXT_LEAK_PREFIX) return { kind: "passthrough", text: buffer };
    return { kind: "hold" };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(buffer.slice(start, taken));
  } catch {
    return null;
  }

  const leaked = readSoleTitle(parsed);
  if (leaked === null) return null;

  const title = labelSchema.safeParse(leaked);
  return {
    kind: "stripped",
    title: title.success ? title.data : null,
    rest: buffer.slice(taken).replace(/^\s+/, ""),
  };
}

/**
 * Ligne du type `nameconversation("Zumba")` ou `suggestfolders([...])` —
 * y compris sans les underscores du vrai nom d'outil.
 */
function inspectPseudoToolLeak(
  buffer: string,
  start: number,
  atEnd: boolean,
  toolPattern: RegExp,
): TextLeakVerdict | null {
  const slice = buffer.slice(start);
  toolPattern.lastIndex = 0;
  if (!toolPattern.test(slice)) return null;

  const closed = takeBalancedCall(slice);
  if (closed === "incomplete") {
    if (atEnd) return { kind: "stripped", title: null, rest: "" };
    if (buffer.length > MAX_TEXT_LEAK_PREFIX) return { kind: "passthrough", text: buffer };
    return { kind: "hold" };
  }

  const callText = slice.slice(0, closed).trim();
  const title = readLeakedNameConversationTitle(callText);
  const rest = slice.slice(closed).replace(/^\s+/, "");
  return { kind: "stripped", title, rest };
}

/** Au-delà, un JSON qui n'a toujours pas dit « arguments » n'est pas un appel d'outil : on le laisse passer. */
const MAX_JSON_CALL_PREFIX = 200;

function inspectJsonToolCallLeak(
  buffer: string,
  start: number,
  atEnd: boolean,
): TextLeakVerdict | null {
  const slice = buffer.slice(start);
  if (!/^\{\s*"name"/.test(slice)) {
    // « { » ou « {"na » : le début d'un appel peut encore arriver, on attend la suite.
    const compact = slice.replace(/\s+/g, "");
    return !atEnd && compact.length < 7 && '{"name"'.startsWith(compact) ? { kind: "hold" } : null;
  }
  if (!/"(?:arguments|parameters|input)"\s*:/.test(slice)) {
    return !atEnd && slice.length < MAX_JSON_CALL_PREFIX ? { kind: "hold" } : null;
  }

  // Fin de l'objet : accolades équilibrées, chaînes entre guillemets comprises.
  let depth = 0;
  let inString = false;
  for (let index = 0; index < slice.length; index += 1) {
    const char = slice[index];
    if (inString) {
      if (char === "\\") index += 1;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        return { kind: "stripped", title: null, rest: slice.slice(index + 1).replace(/^\s+/, "") };
      }
    }
  }
  return atEnd ? { kind: "stripped", title: null, rest: "" } : { kind: "hold" };
}

/** `name_conversation` → `name_?conversation`, pour matcher aussi `nameconversation`. */
function buildToolNamePattern(toolNames: string[]): RegExp | null {
  if (toolNames.length === 0) return null;
  const alts = toolNames.map((name) => name.split("_").map(escapeRegExp).join("_?"));
  return new RegExp(`^(?:${alts.join("|")})\\s*\\(`, "i");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Fin d'un appel `outil(...)` en tête de chaîne, parenthèses équilibrées
 * (chaînes entre guillemets comprises), ou incomplete si l'appel n'est pas clos.
 */
function takeBalancedCall(text: string): number | "incomplete" {
  const open = text.indexOf("(");
  if (open === -1) return "incomplete";

  let depth = 0;
  let inString: '"' | "'" | null = null;
  let escaped = false;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (c === undefined) break;
    if (inString !== null) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (c === "\\") {
        escaped = true;
        continue;
      }
      if (c === inString) inString = null;
      continue;
    }
    if (c === '"' || c === "'") {
      inString = c;
      continue;
    }
    if (c === "(") depth += 1;
    else if (c === ")") {
      depth -= 1;
      if (depth === 0) {
        let end = i + 1;
        while (end < text.length && /[ \t\r]/.test(text[end] ?? "")) end += 1;
        if (text[end] === "\n") end += 1;
        return end;
      }
    }
  }
  return "incomplete";
}

function readLeakedNameConversationTitle(callText: string): string | null {
  const match = callText.match(/^name_?conversation\s*\(\s*["']([^"']+)["']\s*\)\s*$/i);
  if (!match?.[1]) return null;
  const title = labelSchema.safeParse(match[1]);
  return title.success ? title.data : null;
}

function readSoleTitle(value: unknown): string | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  if (!("title" in value)) return null;
  if (Object.keys(value).length !== 1) return null;
  const title = value.title;
  return typeof title === "string" ? title : null;
}

function takeJsonObject(text: string, start: number): number | "incomplete" {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (c === undefined) break;
    if (inString) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (c === "\\") {
        escaped = true;
        continue;
      }
      if (c === '"') inString = false;
      continue;
    }
    if (c === '"') {
      inString = true;
      continue;
    }
    if (c === "{") depth += 1;
    else if (c === "}") {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
  }
  return "incomplete";
}

/**
 * Titre recopié en texte **au milieu** d'une réponse : un bloc de code qui ne
 * contient que `{"title": …}`, ou cet objet seul sur sa ligne.
 *
 * Relevé en usage réel : après sa phrase d'accueil, le modèle a écrit le titre
 * dans un bloc de code, avec le texte « Nouvelle conversation » recopié. Le
 * filtre de préambule ne regarde que le tout début de la réponse, et celui de
 * fin coupe tout ce qui suit : ici la réponse continue après le bloc, il ne
 * faut retirer que lui.
 *
 * Seul ce qui peut ouvrir un bloc ou un objet est retenu, le temps de savoir
 * s'il en est un : le reste du texte passe au fil de l'eau. Un bloc de code qui
 * n'est pas un titre est rendu tel quel, à sa fermeture.
 */
type TitleBlockFilter = {
  push: (chunk: string) => string;
  flush: () => string;
  /** Le titre lu dans un bloc retiré, `null` s'il n'y en avait pas d'exploitable. */
  leakedTitle: () => string | null;
};

/** Un JSON de titre est court : au-delà, le bloc n'en est pas un et on le rend. */
const MAX_TITLE_BLOCK_LENGTH = 400;

function createTitleBlockFilter(): TitleBlockFilter {
  /** Début de la ligne courante, retenu tant qu'il peut ouvrir une fuite. */
  let held = "";
  /** La ligne courante a déjà été libérée : son début ne ressemblait à rien. */
  let midLine = false;
  /** Lignes d'un bloc de code ouvert, ligne d'ouverture comprise. */
  let fence: string[] | null = null;
  let fenceLength = 0;
  let title: string | null = null;

  const record = (leaked: string) => {
    const parsed = labelSchema.safeParse(leaked);
    // Le texte recopié du libellé par défaut ne nomme rien : le fil resterait
    // intitulé « Nouvelle conversation ».
    if (parsed.success && parsed.data !== DEFAULT_CONVERSATION_TITLE && title === null) {
      title = parsed.data;
    }
  };

  const endFence = (closed: boolean): string => {
    const lines = fence ?? [];
    fence = null;
    fenceLength = 0;

    const body = lines.slice(1, closed ? -1 : undefined).join("");
    const leaked = readSoleTitleJson(body);
    if (leaked !== null) {
      record(leaked);
      return "";
    }
    return lines.join("");
  };

  /** Une ligne complète, ou la dernière du flux. */
  const settleLine = (line: string): string => {
    if (fence !== null) {
      fence.push(line);
      fenceLength += line.length;
      if (/^\s*```\s*$/.test(line)) return endFence(true);
      if (fenceLength > MAX_TITLE_BLOCK_LENGTH) return endFence(false);
      return "";
    }

    const trimmed = line.trim();
    if (trimmed.startsWith("```")) {
      fence = [line];
      fenceLength = line.length;
      return "";
    }

    if (trimmed.startsWith("{")) {
      const leaked = readSoleTitleJson(trimmed);
      if (leaked !== null) {
        record(leaked);
        return "";
      }
    }

    return line;
  };

  const mayOpenLeak = (line: string): boolean => {
    const start = line.trimStart();
    return (
      start === "" || start.startsWith("{") || start.startsWith("```") || "```".startsWith(start)
    );
  };

  return {
    push(chunk) {
      let out = "";
      let rest = chunk;
      while (rest.length > 0) {
        const newline = rest.indexOf("\n");
        const piece = newline === -1 ? rest : rest.slice(0, newline + 1);
        rest = newline === -1 ? "" : rest.slice(newline + 1);
        const complete = newline !== -1;

        if (fence === null && midLine) {
          out += piece;
          midLine = !complete;
          continue;
        }

        held += piece;
        if (complete) {
          out += settleLine(held);
          held = "";
        } else if (fence === null && !mayOpenLeak(held)) {
          out += held;
          held = "";
          midLine = true;
        }
      }
      return out;
    },
    flush() {
      let out = "";
      if (held.length > 0) {
        const line = held;
        held = "";
        out += settleLine(line);
      }
      if (fence !== null) out += endFence(false);
      return out;
    },
    leakedTitle: () => title,
  };
}

/** Le titre d'un texte qui n'est que `{"title": "…"}`, sinon `null`. */
function readSoleTitleJson(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) return null;
  try {
    return readSoleTitle(JSON.parse(trimmed));
  } catch {
    return null;
  }
}

/**
 * Appels d'outils recopiés en texte **en fin** de réponse, là où le filtre de
 * préambule ne regarde plus.
 *
 * Relevé en usage réel avec Mistral : une ligne `` `ask_question` `` sous la
 * question, un bloc `<ask_question>` qui déroule les réponses en liste, ou une
 * section « Outils appelés » qui décrit `name_conversation` et
 * `suggest_folders` avec leurs arguments JSON. Le modèle écrit ces lignes en
 * plus, ou à la place, des vrais appels — et elles s'affichaient telles quelles
 * au milieu de la conversation.
 *
 * Une ligne qui s'ouvre sur le nom d'un outil, nu ou habillé de Markdown,
 * coupe la réponse : tout ce qui la suit est de l'argument d'outil,
 * jamais une réponse à l'utilisateur. Seul le début de ligne est retenu le
 * temps de savoir s'il en est une : le reste du texte passe au fil de l'eau.
 */
type TrailingLeakFilter = {
  push: (chunk: string) => string;
  flush: () => string;
  /** Le texte coupé, fuite comprise — `null` tant que rien n'a été coupé. */
  leaked: () => string | null;
  /** Une annonce en italique de ce que le modèle va faire a été retirée. */
  narrated: () => boolean;
};

function createTrailingLeakFilter(toolNames: readonly string[]): TrailingLeakFilter {
  const names = toolNames.map((name) => name.toLowerCase());
  /** Début de la ligne courante, retenu tant qu'il peut encore ouvrir une fuite. */
  let held = "";
  /** La ligne courante a déjà été libérée : son début ne ressemblait à rien. */
  let midLine = false;
  let leaked: string | null = null;
  let narrated = false;

  return {
    push(chunk) {
      if (leaked !== null) {
        leaked += chunk;
        return "";
      }

      let out = "";
      let rest = chunk;
      while (rest.length > 0) {
        const newline = rest.indexOf("\n");
        const piece = newline === -1 ? rest : rest.slice(0, newline + 1);
        rest = newline === -1 ? "" : rest.slice(newline + 1);

        if (midLine) {
          out += piece;
          midLine = newline === -1;
          continue;
        }

        held += piece;
        const verdict = classifyTrailingLine(held, newline !== -1, names);
        if (verdict === "leak") {
          leaked = held + rest;
          held = "";
          return out;
        }
        if (verdict === "aside") {
          held = "";
          narrated = true;
        }
        if (verdict === "text") {
          out += held;
          held = "";
          midLine = newline === -1;
        }
      }
      return out;
    },
    flush() {
      if (leaked !== null || held.length === 0) return "";
      const line = held;
      held = "";
      const verdict = classifyTrailingLine(line, true, names);
      if (verdict === "leak") {
        leaked = line;
        return "";
      }
      if (verdict === "aside") {
        narrated = true;
        return "";
      }
      return line;
    },
    leaked: () => leaked,
    narrated: () => narrated,
  };
}

/**
 * Une ligne de réponse ouvre-t-elle une fuite d'outil ?
 *
 * `maybe` tant que la ligne n'est pas complète et que son début peut encore
 * devenir le nom d'un outil, puce comprise. Le nom compte nu comme habillé —
 * accents graves, balise, italique ou gras : ministral a écrit
 * `*ask_question*` là où Mistral Medium écrivait `` `ask_question` ``, et un
 * nom d'outil en début de ligne n'est jamais une réponse à l'utilisateur.
 */
function classifyTrailingLine(
  line: string,
  complete: boolean,
  names: string[],
): "leak" | "aside" | "text" | "maybe" {
  const indented = line.replace(/^[ \t]+/, "");
  if (!complete && (indented === "" || indented === "-" || indented === "*")) return "maybe";

  const body = indented.replace(/^[-*][ \t]+/, "");
  if (!complete && body === "") return "maybe";

  const aside = classifyAside(body, complete);
  if (aside !== null) return aside;

  const opener = body.match(/^(?:<\/?|`|\*{1,2})/)?.[0] ?? "";
  const after = body.slice(opener.length).toLowerCase();
  const named = names.some((name) => {
    const next = after[name.length];
    // Un nom nu qui clôt le flux n'a plus rien derrière lui.
    return after.startsWith(name) && (next === undefined ? complete : !/\w/.test(next));
  });
  if (named) return "leak";

  if (!complete && names.some((name) => name.startsWith(after))) return "maybe";
  return "text";
}

/**
 * Aparté en italique où le modèle annonce ce qu'il va faire — « *Je vais te
 * proposer deux listes séparées.* ».
 *
 * Relevé avec ministral, surtout dans la relance sans outils : il y annonce la
 * proposition qu'il ne peut plus faire, et la consigne n'a pas suffi à l'en
 * empêcher. L'assistant ne fait rien de lui-même, il propose par une carte
 * (§12.1) : l'annonce n'est jamais vraie. Seule la ligne entière en italique
 * est visée — « Je vais te proposer deux listes. Ça te convient ? » en clair
 * porte une question, et reste.
 */
function classifyAside(body: string, complete: boolean): "aside" | "maybe" | null {
  const opening = body.match(/^[*_]\(?[ \t]*/)?.[0];
  if (opening === undefined) return null;

  const after = body.slice(opening.length).toLowerCase();
  if (!/^je vais(?![\p{L}\p{N}])/u.test(after)) {
    return !complete && "je vais".startsWith(after) ? "maybe" : null;
  }
  if (!complete) return "maybe";
  return /[*_][^\p{L}\p{N}]*$/u.test(body.trimEnd()) ? "aside" : null;
}

/**
 * Retire ce qui annonçait la fuite coupée : un « **Outils appelés** : » resté
 * seul, le filet `---` posé au-dessus.
 *
 * Une dernière ligne qui se termine par deux-points introduisait ce qui vient
 * d'être coupé ; laissée seule, elle annoncerait une suite qui n'existe plus.
 */
function withoutLeakIntro(text: string): string {
  const lines = text.split("\n");
  const dropBlankAndRules = () => {
    while (lines.length > 0 && /^\s*(?:(?:[-*_]\s*){3,})?$/.test(lines[lines.length - 1] ?? "")) {
      lines.pop();
    }
  };

  dropBlankAndRules();
  if (/:\s*$/.test(lines[lines.length - 1] ?? "")) {
    lines.pop();
    dropBlankAndRules();
  }
  return lines.join("\n");
}

/**
 * Question posée en texte sous le nom `ask_question` plutôt que par l'outil.
 *
 * Deux formes relevées en usage réel : un bloc `<ask_question>`, et une ligne
 * `*ask_question*` (ou `ask_question:`) suivie de la question et d'une liste
 * numérotée. Dans les deux, la première ligne est la question, les puces ou
 * numéros les réponses. Rendu ici sans le nom de l'outil, `null` si la fuite
 * en nomme un autre.
 */
function leakedQuestionBlock(leaked: string): string | null {
  const block = leaked
    .match(
      /^\s*(?:[-*][ \t]+)?(?:<|`|\*{1,2})?ask_question(?!\w)(?:>|`|\*{1,2})?(?:[ \t]*:)?([\s\S]*?)(?:<\/ask_question>|$)/i,
    )?.[1]
    ?.trim();
  return block ? block : null;
}

/**
 * Le bloc recopié, en question à réponses proposées — `null` s'il ne tient
 * pas en boutons.
 *
 * Le gras et l'italique sont retirés : un bouton les afficherait en
 * astérisques. Une ligne en retrait détaille la réponse qui la précède — le
 * modèle y déroule le contenu de chaque option — et n'en est pas une.
 */
function readLeakedQuestion(block: string): AskedQuestion | null {
  let question: string | null = null;
  const choices: string[] = [];
  for (const raw of block.split("\n")) {
    const line = raw.trim();
    if (line.length === 0 || /^(?: {2,}|\t)/.test(raw)) continue;
    const choice = line.match(/^(?:[-*•]|\d+[.)])\s+(.+)$/)?.[1];
    if (choice) choices.push(withoutEmphasis(choice).replace(/\s*:$/, ""));
    else if (question === null && choices.length === 0) question = withoutEmphasis(line);
  }

  const asked = askedQuestionSchema.safeParse({ question, choices });
  return asked.success ? asked.data : null;
}

function withoutEmphasis(text: string): string {
  return text.replace(/(\*\*|\*|`)(?=\S)(.+?)(?<=\S)\1/g, "$2");
}

function readRedirectTitle(kind: Conversation["kind"], toolCalls: LlmToolCall[]): string | null {
  if (kind !== "assistant") return null;

  const call = toolCalls.find((toolCall) => toolCall.name === OPEN_NEW_CONVERSATION.name);
  if (!call) return null;

  const title = labelSchema.safeParse(call.input["title"]);
  if (!title.success) {
    logger.warn(SCOPE, "Appel `open_new_conversation` sans titre exploitable : bascule ignorée.");
    return null;
  }

  return title.data;
}

/**
 * Vérifie les dossiers d'un `suggest_folders` avant d'en faire une proposition.
 *
 * Le modèle rend un identifiant **et** le nom lu sur la même ligne de la
 * consigne : seules les paires cohérentes sont retenues. Un identifiant recopié
 * de travers tombe sur un autre dossier réel de l'utilisateur — la proposition
 * paraît alors sensée alors qu'elle range la conversation dans un dossier
 * étranger au sujet, et rien en aval ne peut le détecter. C'est le seul endroit
 * où les deux informations sont connues ensemble.
 *
 * Deux champs vérifiés indépendamment : `existingFolders`, traduit vers
 * `existingFolderIds`, la forme que la charge utile persistée porte depuis le
 * début ; et le `parent` de chaque nouveau dossier, qui suit la même règle
 * puisqu'il désigne lui aussi un dossier existant.
 */
function withVerifiedFolders(toolCall: LlmToolCall, known: FolderTreeNode[]): LlmToolCall {
  if (toolCall.name !== SUGGEST_FOLDERS.name) return toolCall;

  const folders = flattenWithPath(known);
  const input = { ...toolCall.input };

  const existingProposed = toolCall.input["existingFolders"];
  // Le modèle s'en est tenu aux nouveaux dossiers, ou a répondu dans l'ancienne
  // forme : la capture sait déjà écarter un identifiant qui n'est pas un UUID.
  if (Array.isArray(existingProposed)) {
    input["existingFolderIds"] = existingProposed.flatMap((entry) => {
      const folder = matchProposedFolder(entry, folders);
      return folder ? [folder.id] : [];
    });
  }

  const newProposed = toolCall.input["newFolders"];
  if (Array.isArray(newProposed)) {
    input["newFolders"] = newProposed.flatMap((entry) => verifyNewFolder(entry, folders));
  }

  return { ...toolCall, input };
}

/**
 * Un dossier proposé — dossier existant à réutiliser, ou parent d'un nouveau
 * dossier — vérifié contre l'arborescence connue.
 */
function matchProposedFolder(
  entry: unknown,
  known: { id: string; name: string; path: string }[],
): { id: string; name: string; path: string } | null {
  const candidate = readProposedFolder(entry);
  if (!candidate) {
    logger.warn(SCOPE, "Dossier proposé sans identifiant ni nom exploitables, écarté.");
    return null;
  }

  const folder = known.find((candidateFolder) => candidateFolder.id === candidate.id);
  if (!folder) {
    logger.warn(SCOPE, "Dossier proposé inconnu, écarté du rangement.");
    return null;
  }

  // Le chemin complet est accepté au même titre que le nom seul : la consigne
  // affiche « Administratif > Assurances », et reprendre la ligne entière est
  // une lecture fidèle, pas une confusion.
  if (!sameName(folder.name, candidate.name) && !sameName(folder.path, candidate.name)) {
    logger.warn(SCOPE, "Dossier proposé dont le nom contredit l'identifiant, écarté.");
    return null;
  }

  return folder;
}

/**
 * Un nouveau dossier proposé, son `parent` vérifié quand il en porte un.
 *
 * Un parent introuvable ne fait pas perdre le nouveau dossier lui-même : il
 * naît alors à la racine plutôt que de faire échouer toute la proposition
 * pour une seule ligne mal recopiée.
 */
function verifyNewFolder(
  entry: unknown,
  known: { id: string; name: string; path: string }[],
): { name: string; parentId?: string }[] {
  if (typeof entry !== "object" || entry === null || !("name" in entry)) return [];

  const { name } = entry as Record<string, unknown>;
  if (typeof name !== "string") return [];

  const parent = (entry as Record<string, unknown>)["parent"];
  if (parent === undefined) return [{ name }];

  const folder = matchProposedFolder(parent, known);
  return [folder ? { name, parentId: folder.id } : { name }];
}

/**
 * Regroupe en un seul appel les éventuels appels `suggest_task_list` multiples
 * d'un même tour.
 *
 * La consigne demande une entrée par liste dans un unique appel, mais rien
 * n'empêche le modèle de répondre par plusieurs appels séparés à la place —
 * ne garder que le premier (`toolCalls.find`) en perdrait alors le reste.
 */
function mergeTaskListCalls(toolCalls: LlmToolCall[]): LlmToolCall | null {
  const calls = toolCalls.filter((toolCall) => toolCall.name === SUGGEST_TASK_LIST.name);
  const first = calls[0];
  if (!first) return null;
  if (calls.length === 1) return first;

  const lists = calls.flatMap((call) => {
    const entries = call.input["lists"];
    return Array.isArray(entries) ? entries : [];
  });

  return { ...first, input: { ...first.input, lists } };
}

/**
 * Une proposition de plusieurs rendez-vous devient une carte par rendez-vous : l'utilisateur valide
 * le premier, puis passe au suivant, au lieu d'un seul geste qui les pose tous (Yann, 22 décembre :
 * « je valide le dentiste et ça valide les deux »). Les todolistes ne sont pas concernées : une
 * phrase qui en pose cinq reste une carte.
 */
export function splitEventsOneByOne(toolCalls: LlmToolCall[]): LlmToolCall[] {
  return toolCalls.flatMap((call) => {
    const events = call.input["events"];
    if (call.name !== SUGGEST_EVENTS.name || !Array.isArray(events) || events.length < 2) {
      return [call];
    }
    return events.map((event: unknown, index) => ({
      ...call,
      id: `${call.id}-${index}`,
      input: { ...call.input, events: [event] },
    }));
  });
}

/**
 * Rattache à la série la liste de même titre proposée dans le même tour.
 *
 * Pour « PRODEEF tous les jours à midi, avec deux tâches », le modèle appelait
 * `suggest_recurring_event` (la série, sans tâches) et `suggest_task_list` (les
 * tâches, sans date) : deux cartes, deux listes, et celle qui porte les tâches
 * n'apparaissait jamais au calendrier. Les tâches passent dans la série et la
 * liste en double est écartée — une seule proposition à valider.
 */
export function foldTaskListIntoRecurringEvent(toolCalls: LlmToolCall[]): LlmToolCall[] {
  const result = [...toolCalls];

  for (const [index, call] of toolCalls.entries()) {
    if (call.name !== SUGGEST_RECURRING_EVENT.name) continue;

    const title = call.input["title"];
    if (typeof title !== "string") continue;

    for (const [listCallIndex, listCall] of toolCalls.entries()) {
      if (listCall.name !== SUGGEST_TASK_LIST.name) continue;

      const lists = listCall.input["lists"];
      if (!Array.isArray(lists)) continue;

      const twin = lists.find(
        (entry: unknown) =>
          typeof entry === "object" &&
          entry !== null &&
          sameName(String((entry as Record<string, unknown>)["title"] ?? ""), title),
      ) as Record<string, unknown> | undefined;
      if (!twin) continue;

      const titles = Array.isArray(twin["items"])
        ? twin["items"].flatMap((item: unknown) => {
            const itemTitle =
              typeof item === "object" && item !== null
                ? (item as Record<string, unknown>)["title"]
                : undefined;
            return typeof itemTitle === "string" ? [itemTitle] : [];
          })
        : [];

      const current = result[index] ?? call;
      if (current.input["items"] === undefined && titles.length > 0) {
        result[index] = { ...current, input: { ...current.input, items: titles } };
      }

      const rest = lists.filter((entry: unknown) => entry !== twin);
      result[listCallIndex] = { ...listCall, input: { ...listCall.input, lists: rest } };
      logger.warn(SCOPE, "Liste de même titre qu'une série : rattachée à la série, pas proposée.");
    }
  }

  return result.filter(
    (call) =>
      call.name !== SUGGEST_TASK_LIST.name ||
      !Array.isArray(call.input["lists"]) ||
      call.input["lists"].length > 0,
  );
}

/**
 * Retire d'un `suggest_task_list` les listes que ce fil a déjà créées.
 *
 * « Tout recommencer » faisait reproposer les deux listes à l'identique, et
 * les accepter les créait en double : une liste existante se modifie
 * (`suggest_update_task_items`), elle ne se recrée pas. Reconnue à son titre,
 * au sens de `sameName` — c'est ainsi que l'utilisateur lit deux listes
 * homonymes côte à côte. Si rien ne reste, la proposition échoue à la
 * validation et aucune carte ne s'affiche.
 */
function withoutExistingLists(toolCall: LlmToolCall, existing: TaskListWithTasks[]): LlmToolCall {
  if (toolCall.name !== SUGGEST_TASK_LIST.name || existing.length === 0) return toolCall;

  const lists = toolCall.input["lists"];
  if (!Array.isArray(lists)) return toolCall;

  const kept = lists.filter((entry: unknown) => !isExistingList(entry, existing));
  if (kept.length === lists.length) return toolCall;

  logger.warn(SCOPE, "Todoliste reproposée alors qu'elle existe déjà sur ce fil : écartée.");
  return { ...toolCall, input: { ...toolCall.input, lists: kept } };
}

/** Outils qui désignent une liste existante par son identifiant. */
const LIST_TARGETING_TOOL_NAMES = new Set([
  SUGGEST_TASK_LIST_ITEMS.name,
  SUGGEST_TASK_LIST_DUE_DATE.name,
  SUGGEST_UPDATE_TASK_ITEMS.name,
]);

/**
 * Rend à un appel qui vise une liste existante l'identifiant de cette liste,
 * quand celui du modèle ne correspond à aucune liste du fil.
 *
 * ministral recopiait l'identifiant d'une ligne à la place de celui de la
 * liste — « ajoute du parmesan » visait la ligne « Légumes » : la carte
 * s'affichait, puis l'acceptation échouait sur « Liste introuvable ». Une
 * ligne n'appartient qu'à une liste : celle qui porte la ligne recopiée, ou
 * les lignes qu'une modification désigne, est la bonne. Sans ligne existante
 * reconnue, rien n'est deviné : l'identifiant du modèle reste tel quel.
 */
function withListIdOfTasks(toolCall: LlmToolCall, lists: TaskListWithTasks[]): LlmToolCall {
  if (!LIST_TARGETING_TOOL_NAMES.has(toolCall.name)) return toolCall;

  const listId = toolCall.input["listId"];
  if (lists.some((list) => list.id === listId)) return toolCall;

  const items: unknown = toolCall.input["items"];
  const taskIds = Array.isArray(items)
    ? items.flatMap((item: unknown) =>
        typeof item === "object" && item !== null && "taskId" in item ? [item.taskId] : [],
      )
    : [];
  const owner = lists.find((list) =>
    list.tasks.some((task) => task.id === listId || taskIds.includes(task.id)),
  );
  if (!owner) return toolCall;

  logger.warn(SCOPE, "Identifiant de liste inconnu, rétabli d'après les lignes désignées.");
  return { ...toolCall, input: { ...toolCall.input, listId: owner.id } };
}

/**
 * Vérifie que chaque ligne d'un `suggest_update_task_items` désigne bien celle
 * dont le modèle a recopié le titre (`currentTitle`).
 *
 * ministral recopiait l'identifiant d'une ligne voisine : « remplace la salade
 * par de la roquette » retirait le beurre. Même principe que les dossiers
 * (`withVerifiedFolders`) : identifiant et titre viennent de la même ligne de
 * la consigne, et un désaccord se tranche par le titre — l'utilisateur l'a
 * dit, l'identifiant n'est qu'une recopie. Un titre qui ne désigne aucune
 * ligne, ou plusieurs, fait écarter la ligne plutôt que d'en toucher une au
 * hasard. Sans titre recopié, rien n'est vérifié.
 *
 * Les lignes sont d'abord cherchées dans la liste annoncée, pour qu'un titre
 * présent dans deux listes du fil ne soit pas pris pour ambigu.
 */
function withVerifiedTaskIds(toolCall: LlmToolCall, lists: TaskListWithTasks[]): LlmToolCall {
  if (toolCall.name !== SUGGEST_UPDATE_TASK_ITEMS.name) return toolCall;

  const items: unknown = toolCall.input["items"];
  if (!Array.isArray(items)) return toolCall;

  const announced = lists.find((list) => list.id === toolCall.input["listId"]);
  const candidates = announced ? announced.tasks : lists.flatMap((list) => list.tasks);

  let changed = false;
  const verified = items.flatMap((item: unknown) => {
    if (typeof item !== "object" || item === null) return [item];
    const record = item as Record<string, unknown>;
    const title = record["currentTitle"];
    if (typeof title !== "string") return [item];

    const designated = candidates.find((task) => task.id === record["taskId"]);
    if (designated && sameName(designated.title, title)) return [item];

    changed = true;
    const [only, ...others] = candidates.filter((task) => sameName(task.title, title));
    return only && others.length === 0 ? [{ ...record, taskId: only.id }] : [];
  });

  if (!changed) return toolCall;

  logger.warn(
    SCOPE,
    "Ligne désignée par un identifiant qui ne correspond pas à son titre : rétablie ou écartée.",
  );
  return { ...toolCall, input: { ...toolCall.input, items: verified } };
}

/**
 * Une liste proposée est-elle une liste déjà née du fil ? Même titre, et — quand la
 * proposition porte une échéance — même échéance : « PRO » demain à 11h30 n'est pas
 * « PRO » demain à 10h, c'est une seconde liste du même nom.
 */
function isExistingList(entry: unknown, existing: TaskListWithTasks[]): boolean {
  if (typeof entry !== "object" || entry === null) return false;
  const title = "title" in entry ? entry.title : null;
  if (typeof title !== "string") return false;
  const dueAt = "dueAt" in entry && typeof entry.dueAt === "string" ? Date.parse(entry.dueAt) : NaN;
  return existing.some(
    (list) =>
      sameName(list.title, title) &&
      (Number.isNaN(dueAt) || (list.dueAt !== null && Date.parse(list.dueAt) === dueAt)),
  );
}

/**
 * `text` au format `HH:mm` (24 h), vers heure et minute — `null` si le format
 * ou les bornes ne correspondent pas, ex. une hallucination du modèle.
 */
function parseWallTime(text: string): { hours: number; minutes: number } | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(text.trim());
  if (!match || match[1] === undefined || match[2] === undefined) return null;
  return { hours: Number(match[1]), minutes: Number(match[2]) };
}

/** Pose une heure murale sur le jour mural que porte `dayIso`. */
function withWallTime(
  dayIso: string,
  time: { hours: number; minutes: number },
  timeZone: string,
): string {
  const wall = toWall(new Date(dayIso), timeZone);
  const wallMs = Date.UTC(
    wall.getUTCFullYear(),
    wall.getUTCMonth(),
    wall.getUTCDate(),
    time.hours,
    time.minutes,
  );
  return fromWall(wallMs, timeZone).toISOString();
}

/**
 * Échéance à retenir entre le calcul du modèle et les deux filets
 * déterministes (A.3, #18).
 *
 * Le jour vient du filet de date relative quand `dueAtText` est reconnu avec
 * certitude — plus fiable que l'arithmétique du modèle sur les jours de la
 * semaine —, sinon du calcul du modèle tel quel. L'heure, elle, ne vient
 * jamais d'une lecture de `dueAt` : un modèle qui se trompe de fuseau y pose
 * parfois une heure qui n'est ni minuit ni une heure demandée, et la prendre
 * pour une heure volontaire créerait de faux rendez-vous. Elle ne vient donc
 * que de `dueTime`, rempli uniquement quand l'utilisateur en a donné une
 * (« à 10h ») — absent, l'échéance reste à minuit, comme avant ce champ.
 */
function resolveDueAt(
  dueAtText: unknown,
  rawDueAt: unknown,
  dueTime: unknown,
  now: Date,
  timezone: string,
): string | null {
  const parsedDate =
    typeof dueAtText === "string" ? parseRelativeDateFr(dueAtText, now, timezone) : null;
  const day = parsedDate ?? (typeof rawDueAt === "string" ? rawDueAt : null);
  if (day === null) return null;

  const time = typeof dueTime === "string" ? parseWallTime(dueTime) : null;
  return time !== null ? withWallTime(day, time, timezone) : truncateToMidnight(day, timezone);
}

/**
 * Corrige les échéances d'un `suggest_task_list` avant capture (A.3, #18).
 *
 * Le modèle calcule déjà `dueAt` lui-même, mais se trompe parfois dans
 * l'arithmétique des jours de la semaine. Quand il a aussi recopié
 * l'expression source (`dueAtText`) et qu'elle est reconnue avec certitude,
 * le calcul déterministe du serveur remplace le sien (`resolveDueAt`).
 *
 * Une échéance qui retombe malgré tout dans le passé est effacée plutôt que
 * gardée telle quelle : une todoliste proposée par l'assistant est toujours à
 * faire, jamais déjà en retard le jour de sa création. Perdre l'échéance
 * coûte moins cher que perdre la liste entière (§12.1) — c'est déjà la
 * philosophie retenue pour une date illisible.
 */
function withCorrectedDueDates(toolCall: LlmToolCall, now: Date, timezone: string): LlmToolCall {
  if (toolCall.name !== SUGGEST_TASK_LIST.name) return toolCall;

  const lists = toolCall.input["lists"];
  if (!Array.isArray(lists)) return toolCall;

  const corrected = lists.map((entry) => {
    if (typeof entry !== "object" || entry === null) return entry;

    const record = entry as Record<string, unknown>;
    const items = Array.isArray(record["items"])
      ? record["items"].map((item) => withCorrectedDueOn(item, now, timezone))
      : record["items"];
    const dueAt = resolveDueAt(
      record["dueAtText"],
      record["dueAt"],
      record["dueTime"],
      now,
      timezone,
    );
    if (dueAt === null) return { ...entry, items };

    if (isPastDay(dueAt, now, timezone)) {
      logger.warn(SCOPE, "Échéance de todoliste proposée dans le passé, effacée.");
      return { ...entry, items, dueAt: null };
    }

    return { ...entry, items, dueAt };
  });

  return { ...toolCall, input: { ...toolCall.input, lists: corrected } };
}

/**
 * Corrige le jour d'une ligne proposée, sur le même principe que l'échéance
 * de sa liste : l'expression relative recopiée (`dueOnText`) l'emporte sur le
 * calcul du modèle quand le filet la reconnaît, et un jour déjà passé est
 * effacé plutôt que de faire naître une tâche en retard.
 *
 * Une valeur illisible est laissée telle quelle : le schéma de la proposition
 * la ramène à une ligne sans date.
 */
function withCorrectedDueOn(item: unknown, now: Date, timezone: string): unknown {
  if (typeof item !== "object" || item === null) return item;

  const record = item as Record<string, unknown>;
  const relative =
    typeof record["dueOnText"] === "string"
      ? parseRelativeDateFr(record["dueOnText"], now, timezone)
      : null;
  const dueOn = relative !== null ? calendarDateIn(new Date(relative), timezone) : record["dueOn"];
  if (typeof dueOn !== "string" || !calendarDateSchema.safeParse(dueOn).success) return item;

  if (dueOn < calendarDateIn(now, timezone)) {
    logger.warn(SCOPE, "Échéance de tâche proposée dans le passé, effacée.");
    return { ...record, dueOn: null };
  }

  return { ...record, dueOn };
}

/**
 * Corrige l'échéance d'un `suggest_task_list_due_date` avant capture (A.2).
 *
 * Même filet que pour la création (`resolveDueAt`) — expression relative
 * fiabilisée, heure reprise de `dueTime` quand l'utilisateur en a donné une —
 * mais une échéance dans le passé n'y est pas effaçable : contrairement à la
 * création d'une liste, l'outil n'a rien à proposer d'autre qu'une nouvelle
 * date. Le champ est retiré, ce qui fait échouer la validation du schéma en
 * aval et abandonne la proposition entière plutôt que de reprogrammer une
 * liste dans le passé (§12.1).
 */
function withCorrectedRescheduleDueDate(
  toolCall: LlmToolCall,
  now: Date,
  timezone: string,
): LlmToolCall {
  if (toolCall.name !== SUGGEST_TASK_LIST_DUE_DATE.name) return toolCall;

  const dueAt = resolveDueAt(
    toolCall.input["dueAtText"],
    toolCall.input["dueAt"],
    toolCall.input["dueTime"],
    now,
    timezone,
  );

  const input = { ...toolCall.input };
  if (dueAt === null || isPastDay(dueAt, now, timezone)) {
    if (dueAt !== null) {
      logger.warn(SCOPE, "Reprogrammation de todoliste dans le passé, proposition abandonnée.");
    }
    delete input["dueAt"];
  } else {
    input["dueAt"] = dueAt;
  }

  return { ...toolCall, input };
}

/**
 * Fiabilise `startsAt` d'un `suggest_recurring_event` avant capture (A.11).
 *
 * Le modèle calcule cette date lui-même, sans jamais passer par le
 * validateur du serveur : une heure sans les secondes ou sans fuseau
 * (`2026-09-16T18:00`) est un ISO 8601 que le schéma strict de la charge utile
 * rejette — la série entière disparaissait alors silencieusement
 * (`suggestion.service` la journalise comme inexploitable). La reformater vers
 * l'ISO canonique, dans le fuseau du profil (`instantFromModel`), évite de
 * perdre le rendez-vous pour un simple défaut de forme ; une valeur réellement
 * illisible reste telle quelle et la validation en aval l'écarte normalement.
 */
function withCorrectedRecurringEventStartsAt(toolCall: LlmToolCall, timeZone: string): LlmToolCall {
  if (toolCall.name !== SUGGEST_RECURRING_EVENT.name) return toolCall;

  const startsAt = toolCall.input["startsAt"];
  if (typeof startsAt !== "string") return toolCall;

  const instant = instantFromModel(startsAt, timeZone);
  if (instant === null) return toolCall;

  return { ...toolCall, input: { ...toolCall.input, startsAt: instant } };
}

/**
 * Fiabilise `startsAt` de chaque entrée d'un `suggest_events` avant capture (A.3).
 *
 * Même filet que pour un rendez-vous récurrent (`withCorrectedRecurringEventStartsAt`) :
 * un modèle laissé libre omet souvent les secondes ou le fuseau, ce que le
 * schéma strict de la charge utile rejette. Une entrée dont la date reste
 * illisible malgré la reformatation n'est pas retirée du tableau : c'est la
 * validation en aval qui décide, comme pour n'importe quel autre outil.
 */
function withCorrectedEventsStartsAt(toolCall: LlmToolCall, timeZone: string): LlmToolCall {
  if (toolCall.name !== SUGGEST_EVENTS.name) return toolCall;

  const events = toolCall.input["events"];
  if (!Array.isArray(events)) return toolCall;

  const corrected = events.map((entry) => {
    if (typeof entry !== "object" || entry === null) return entry;

    const startsAt = (entry as Record<string, unknown>)["startsAt"];
    if (typeof startsAt !== "string") return entry;

    const instant = instantFromModel(startsAt, timeZone);
    if (instant === null) return entry;

    return { ...entry, startsAt: instant };
  });

  return { ...toolCall, input: { ...toolCall.input, events: corrected } };
}

/**
 * Le jour porté par `iso` (dans le fuseau du profil) est-il déjà passé ?
 *
 * Comparaison de jours calendaires, pas d'instants : aujourd'hui reste
 * valide même une fois son heure courante dépassée — une todoliste ne porte
 * jamais d'horaire, seulement un jour (§12.1).
 */
function isPastDay(iso: string, now: Date, timeZone: string): boolean {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return false;

  const today = toWall(now, timeZone);
  const todayMs = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());

  const wall = toWall(instant, timeZone);
  const targetMs = Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate());

  return targetMs < todayMs;
}

/**
 * Minuit du même jour mural que `iso`, dans le fuseau donné.
 *
 * `null` si `iso` est illisible — la valeur du modèle reste alors telle
 * quelle, un filet qui invente est pire qu'un filet absent.
 */
function truncateToMidnight(iso: string, timeZone: string): string | null {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return null;

  const wall = toWall(instant, timeZone);
  const midnightWallMs = Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate());
  return fromWall(midnightWallMs, timeZone).toISOString();
}

/** Un dossier tel que le modèle le rend, ou `null` si la forme n'y est pas. */
function readProposedFolder(entry: unknown): { id: string; name: string } | null {
  if (typeof entry !== "object" || entry === null) return null;
  if (!("id" in entry) || !("name" in entry)) return null;

  const { id, name } = entry;
  return typeof id === "string" && typeof name === "string" ? { id, name } : null;
}

/** Arborescence mise à plat, chaque dossier portant aussi son chemin complet. */
function flattenWithPath(
  tree: FolderTreeNode[],
  parent = "",
): { id: string; name: string; path: string }[] {
  return tree.flatMap((folder) => {
    const path = parent ? `${parent} > ${folder.name}` : folder.name;
    return [{ id: folder.id, name: folder.name, path }, ...flattenWithPath(folder.children, path)];
  });
}

/**
 * Deux noms de dossier ne différant que par la casse ou les espaces de bord
 * désignent le même dossier — c'est ainsi que l'utilisateur les lit.
 */
function sameName(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase("fr") === b.trim().toLocaleLowerCase("fr");
}

/**
 * Le tour doit-il encore produire une réponse écrite ?
 *
 * Deux appels se suffisent à eux-mêmes : `open_new_conversation` exige au
 * contraire qu'aucun texte ne soit écrit — l'annonce de bascule vient du
 * serveur — et `ask_question` porte déjà sa question, affichée telle quelle à
 * défaut de texte. Partout ailleurs, une carte sans un mot laisse l'utilisateur
 * devant une proposition qui ne répond pas à ce qu'il vient de demander.
 *
 * Un tour sans le moindre appel d'outil n'est pas rattrapé : le modèle n'a
 * alors rien produit du tout, et le rejouer à l'identique donnerait le même
 * silence.
 */
function needsWrittenAnswer(kind: Conversation["kind"], toolCalls: LlmToolCall[]): boolean {
  if (toolCalls.length === 0) return false;
  if (readRedirectTitle(kind, toolCalls) !== null) return false;
  // Ouvrir le calendrier se suffit : l'application écrit « Voilà » et ouvre l'écran.
  if (toolCalls.every((toolCall) => toolCall.name === OPEN_CALENDAR.name)) return false;
  return readQuestion(toolCalls) === null;
}

/**
 * Ce que le second tour doit savoir du premier.
 *
 * Le modèle ne relit pas ses propres appels d'outils : sans ce rappel, il
 * reformulerait en clair une proposition que la carte affiche déjà, ou la
 * présenterait comme faite — l'inverse du §12.1.
 */
function proposalReminder(toolCalls: LlmToolCall[]): string {
  const empty = toolCalls.filter((toolCall) => emptyTaskLists(toolCall).length > 0);
  const proposed = toolCalls
    .filter((toolCall) => !empty.includes(toolCall))
    .map((toolCall) => toolCall.input["message"])
    .filter((message): message is string => typeof message === "string" && message.length > 0);

  const lines = [
    "Tu viens d'appeler un outil sans écrire un mot : la demande de l'utilisateur",
    "reste sans réponse. Réponds-y maintenant, en texte et sans appeler d'outil.",
  ];

  if (proposed.length > 0) {
    lines.push(
      "",
      "Une carte affiche déjà la proposition ci-dessous, avec de quoi l'accepter ou",
      "l'ignorer. N'y reviens pas, ne la répète pas, ne la présente pas comme faite :",
      ...proposed.map((message) => `- « ${message} »`),
    );
  }

  const lists = describeProposedLists(toolCalls.filter((toolCall) => !empty.includes(toolCall)));
  if (lists.length > 0) {
    lines.push(
      "",
      "La carte montre ces listes, ligne par ligne. Ne les recopie pas ; si tu en",
      "cites une ligne, reprends-la telle quelle, et n'en cite aucune qui n'y figure pas :",
      ...lists,
    );
  }

  // Sans ce rappel, le modèle annonçait une proposition qu'aucune carte ne
  // porterait, puis la reproposait vide au message suivant.
  if (empty.length > 0) {
    lines.push(
      "",
      "Les listes d'achats que tu voulais proposer n'ont encore aucune ligne : elles ne",
      "s'afficheront pas. Une liste d'achats se propose remplie — demande à l'utilisateur ce",
      "qu'il faut y mettre.",
    );
  }

  return lines.join("\n");
}

/**
 * Todolistes proposées sans ligne par cet appel — aucune si ce n'en est pas un.
 *
 * Une liste d'achats se propose remplie (§12.1, A.2) : la capture l'écarte, et le
 * modèle doit d'abord en demander le contenu. Une liste « tâche » n'a besoin que de son titre.
 */
function emptyTaskLists(toolCall: LlmToolCall): object[] {
  if (toolCall.name !== SUGGEST_TASK_LIST.name) return [];

  const lists: unknown = toolCall.input["lists"];
  if (!Array.isArray(lists)) return [];

  return lists.filter((list: unknown): list is object => {
    if (typeof list !== "object" || list === null) return false;
    // Seule une liste d'achats se propose remplie : une liste « tâche » n'a que son titre.
    if (!("kind" in list) || list.kind !== "shopping") return false;
    const items = "items" in list ? list.items : null;
    return !Array.isArray(items) || items.length === 0;
  });
}

/**
 * Question écrite par le serveur quand le modèle n'a proposé, sans un mot, que
 * des todolistes vides — `null` dans tout autre cas.
 *
 * Aucune carte ne s'affichera : la capture les écarte. Rédigée ici plutôt que
 * demandée au modèle : relancé avec la consigne d'en demander le contenu,
 * ministral proposait des listes « types » à la place, trois fois sur trois.
 * Les titres sont connus, il ne reste qu'à demander ce qu'on y met.
 */
function askForListContent(toolCalls: LlmToolCall[]): string | null {
  const proposals = toolCalls.filter((toolCall) => !APPLIED_DIRECTLY.has(toolCall.name));
  if (proposals.length === 0) return null;
  if (!proposals.every((toolCall) => emptyTaskLists(toolCall).length > 0)) return null;

  const titles = proposals
    .flatMap(emptyTaskLists)
    .flatMap((list) =>
      "title" in list && typeof list.title === "string" && list.title.trim().length > 0
        ? [`« ${list.title.trim()} »`]
        : [],
    );

  if (titles.length === 0) return "Qu'est-ce qu'on met dans ces listes ?";

  return `Qu'est-ce qu'on met dans ${joinNames(titles)} ?`;
}

/**
 * Réponse écrite par le serveur quand le modèle n'a fait, sans un mot, que
 * reproposer des todolistes que ce fil a déjà créées — `null` dans tout autre
 * cas.
 *
 * La capture les écarte (`withoutExistingLists`) : aucune carte ne
 * s'affichera. Relancé, ministral présentait pourtant les listes en texte et
 * demandait « Confirme si c'est bon » (« Tout recommencer », conversation
 * « Organisation samedi ») — une validation sans rien à valider. Une liste
 * existante se modifie : la réponse demande quoi y changer.
 */
function joinNames(names: string[]): string {
  const last = names[names.length - 1];
  return names.length <= 1 ? (last ?? "") : `${names.slice(0, -1).join(", ")} et ${last}`;
}

function answerExistingLists(
  toolCalls: LlmToolCall[],
  existing: TaskListWithTasks[],
): string | null {
  const proposals = toolCalls.filter((toolCall) => !APPLIED_DIRECTLY.has(toolCall.name));
  if (proposals.length === 0) return null;
  if (!proposals.every((toolCall) => toolCall.name === SUGGEST_TASK_LIST.name)) return null;

  const proposed = proposals.flatMap((toolCall) => {
    const lists: unknown = toolCall.input["lists"];
    return Array.isArray(lists) ? lists : [];
  });
  if (proposed.length === 0 || !proposed.every((entry) => isExistingList(entry, existing))) {
    return null;
  }

  // Un constat, sans commentaire ni question : la carte d'une modification se demande en une phrase.
  const titles = proposed.flatMap((entry) =>
    typeof entry === "object" &&
    entry !== null &&
    "title" in entry &&
    typeof entry.title === "string"
      ? [`« ${entry.title.trim()} »`]
      : [],
  );
  return titles.length === 1 ? `${titles[0]} existe déjà.` : `${joinNames(titles)} existent déjà.`;
}

/**
 * Contenu des todolistes proposées par ces appels, tel que la carte le montre.
 *
 * Remis à la relance : sans lui, ministral recopiait en texte des listes qui
 * n'étaient pas celles de la carte — « Légumes » dans la carte, « tomates,
 * courgettes… » dans la réponse (conversation « Organisation samedi »). La
 * consigne de ne pas les recopier n'y a rien changé ; s'il le fait encore, au
 * moins la réponse et la carte disent-elles la même chose.
 */
function describeProposedLists(toolCalls: LlmToolCall[]): string[] {
  return toolCalls
    .filter((toolCall) => toolCall.name === SUGGEST_TASK_LIST.name)
    .flatMap((toolCall) => {
      const lists: unknown = toolCall.input["lists"];
      return Array.isArray(lists) ? lists : [];
    })
    .flatMap((entry: unknown) => {
      if (typeof entry !== "object" || entry === null) return [];
      const title = "title" in entry && typeof entry.title === "string" ? entry.title : null;
      const items: unknown = "items" in entry ? entry.items : null;
      const lines = Array.isArray(items)
        ? items.flatMap((item: unknown) =>
            typeof item === "object" &&
            item !== null &&
            "title" in item &&
            typeof item.title === "string"
              ? [item.title]
              : [],
          )
        : [];
      return title === null || lines.length === 0 ? [] : [`- « ${title} » : ${lines.join(", ")}`];
    });
}

/**
 * Retire du contexte l'échange déjà basculé vers une conversation dédiée (A.10).
 *
 * Deux messages partent : l'annonce validée, et la demande qui l'a provoquée.
 * La réponse est donnée dans l'autre fil ; les relire ici ferait revenir le
 * canal sur un sujet dont il vient justement de se dessaisir, et ce qu'il en
 * dirait ferait doublon avec ce qui s'écrit là-bas.
 */
function forgetSwitchedAside(messages: Message[]): Message[] {
  return messages.filter((message, index) => {
    if (message.redirectAcceptedAt !== null) return false;

    const next = messages[index + 1];
    const precedesSwitch =
      message.role === "user" && next !== undefined && next.redirectAcceptedAt !== null;

    return !precedesSwitch;
  });
}

/**
 * Consigne système, différenciée selon le registre de la conversation (A.10).
 *
 * Le bornage du canal permanent est appliqué ici, côté serveur, et non dans
 * l'UI : c'est une règle métier, elle doit valoir identiquement pour le web,
 * le mobile et le desktop (§5.3).
 */
/**
 * Note ajoutée à la consigne quand l'utilisateur déclenche /todo (raccourci
 * de commande, à la manière des skills) : le texte qui suit sert de titre et
 * d'échéance possibles, jamais d'articles inventés — la liste ne se propose
 * qu'une fois son contenu connu.
 */
function describeTodoCommand(args: string): string[] {
  const description = args.length > 0 ? `« ${args} »` : "sans rien après elle";

  return [
    `Commande /todo : l'utilisateur vient d'utiliser ce raccourci, ${description}.`,
    "C'est une demande explicite de créer une todoliste ou une liste d'achats — pas",
    "une faute de frappe. Le texte qui suit /todo peut porter un titre et une échéance",
    "(« samedi », « ce week-end »...), jamais le contenu de la liste : ne l'invente pas.",
    "S'il ne dit pas encore quoi y mettre, ne l'appelle pas encore : demande-le d'abord,",
    "en gardant le titre et l'échéance pour le tour où la réponse arrivera. Dès que le",
    "contenu est connu — dans ce message ou le suivant — appelle `suggest_task_list`",
    "tout de suite, comme pour toute autre demande explicite.",
  ];
}

/**
 * Note ajoutée à la consigne quand l'utilisateur déclenche /ranger : une
 * demande explicite de rangement, immédiate plutôt que d'attendre que le
 * modèle la déduise seul de la conversation.
 */
function describeRangerCommand(args: string): string[] {
  return args.length > 0
    ? [
        `Commande /ranger : l'utilisateur demande explicitement à ranger cette`,
        `conversation, en visant « ${args} ». Traite-le comme un rangement demandé`,
        "explicitement (« range-la plutôt dans... ») et appelle `suggest_folders`",
        "tout de suite avec ce dossier, existant ou à créer selon ce qui est déjà là.",
      ]
    : [
        "Commande /ranger, sans rien après elle : l'utilisateur demande",
        "explicitement un rangement pour cette conversation, sans indiquer où.",
        "Appelle `suggest_folders` tout de suite avec ce que son sujet réel indique",
        "— jamais un dossier qui ne lui correspond que de loin.",
      ];
}

/**
 * Note ajoutée à la consigne quand l'utilisateur déclenche /planifier : le
 * texte qui suit porte le titre et, s'il y en a, la récurrence — jamais une
 * heure, un jour ou une répétition inventés pour compléter ce qui manque.
 */
function describePlanifierCommand(args: string): string[] {
  const description = args.length > 0 ? `« ${args} »` : "sans rien après elle";

  return [
    `Commande /planifier : l'utilisateur vient d'utiliser ce raccourci, ${description}.`,
    "C'est une demande explicite de poser un rendez-vous — pas une faute de",
    "frappe. S'il manque le jour ou l'heure, ne l'appelle pas encore : demande-le",
    "d'abord. Un mot de répétition explicite (« tous les... », « chaque... »,",
    "« toutes les semaines ») appelle `suggest_recurring_event` avec sa RRULE ;",
    "sinon, c'est un rendez-vous ponctuel et `suggest_events` le pose tel quel,",
    "sans jamais demander à quel rythme le répéter. Dès que la date (et la",
    "récurrence, si elle est dite) est connue — dans ce message ou le suivant —",
    "appelle l'outil qui convient tout de suite, comme pour toute autre demande",
    "explicite.",
  ];
}

/**
 * Note ajoutée à la consigne quand l'utilisateur déclenche /bug : le texte
 * qui suit décrit le problème, jamais un dysfonctionnement inventé pour
 * combler ce qui manque.
 */
function describeBugCommand(args: string): string[] {
  return args.length > 0
    ? [
        `Commande /bug : l'utilisateur signale explicitement un problème, décrit`,
        `ainsi : « ${args} ». Appelle \`report_bug\` tout de suite, catégorie`,
        "`bug`, avec ce contenu reformulé clairement pour l'équipe technique.",
      ]
    : [
        "Commande /bug, sans rien après elle : l'utilisateur signale un problème",
        "sans encore le décrire. Demande ce qui s'est passé plutôt que d'appeler",
        "`report_bug` avec un contenu inventé.",
      ];
}

/**
 * Un outil et sa note par commande activable (§ raccourcis) — /aide n'y
 * figure pas, elle court-circuite le modèle avant d'atteindre ce point.
 */
const COMMAND_NOTES: Record<
  Exclude<SlashCommandName, "aide">,
  { tool: LlmTool; describe: (args: string) => string[] }
> = {
  todo: { tool: SUGGEST_TASK_LIST, describe: describeTodoCommand },
  ranger: { tool: SUGGEST_FOLDERS, describe: describeRangerCommand },
  planifier: { tool: SUGGEST_RECURRING_EVENT, describe: describePlanifierCommand },
  bug: { tool: REPORT_BUG, describe: describeBugCommand },
};

/**
 * Consigne des todolistes, commune à la conversation classique et au canal
 * permanent : une même demande doit produire la même carte dans les deux.
 */
function describeTaskListRules(decided: Suggestion[]): string[] {
  const rules = [
    "",
    "Une ligne par article. « De quoi faire des lasagnes » se décline en ses",
    "ingrédients, une ligne chacun. Une tâche énoncée (« devoirs de maths ») se",
    "reprend telle quelle, sans demander de détail que l'utilisateur n'a pas évoqué.",
    "",
    "Le jour et le moment dits plus tôt dans l'échange valent pour la liste",
    "proposée ensuite : « les courses samedi matin », puis le contenu au message",
    "suivant, donne une liste « Courses » datée samedi (`dueAt`) à 10:00",
    "(`dueTime`). Matin = 10:00, après-midi = 16:00, soir = 20:00. Jamais de date",
    "ni de moment dans le titre.",
    "",
    "Dans un texte collé, les puces, les cases « [ ] », les lignes vides et les",
    "« X2 » d'un intitulé ne sont pas du contenu : c'est du bruit, ils n'entrent pas",
    "dans la liste. Le reste de chaque ligne se recopie mot pour mot, astérisques",
    "compris : « ***** » en fin de ligne est une convention de l'utilisateur.",
    "",
    // Yann, 1er décembre : dix lignes « PATRICK : … » sous « titre PRO » avaient perdu
    // leur « PATRICK : » — la règle de séparation s'appliquait à une seule liste.
    "Séparer en plusieurs listes, seulement si l'utilisateur n'a donné AUCUN titre et",
    "que son texte mêle des sujets nettement distincts, annoncés par des étiquettes",
    "différentes (« PLANCHE : … », « PÊCHE A LA CARPE : … », « APPART' : … »). Alors :",
    "une liste par sujet, nommée d'après l'étiquette, l'étiquette retirée des lignes, une",
    "liste « Autre » pour le reste, une seule carte, et `message` dit combien il y en a",
    "(« Je vois 4 sujets : Planche, Pêche, Appart', Achats. Je les sépare. »). S'il",
    "préfère une seule liste, rappelle l'outil avec une seule liste : elle remplace la",
    "carte en attente. Avec une heure (« à 14h »), chaque liste reçoit la même `dueAt`",
    "et sa `durationMinutes` : le serveur les enchaîne. Avec un titre donné, ou une même",
    "étiquette sur chaque ligne (« PATRICK : … »), c'est UNE liste, lignes intactes.",
    "",
    "Ne recopie pas le contenu des listes dans ta réponse : la carte le montre, et",
    "n'y cite jamais un article qui n'y figure pas. N'annonce jamais une liste",
    "créée, modifiée ou détaillée sans avoir appelé l'outil qui la propose.",
  ];

  // Corriger la carte en attente plutôt qu'en empiler une seconde : la
  // nouvelle proposition remplace l'ancienne (`supersedePendingLists`).
  if (isPending(decided, "create_task_list")) {
    rules.push(
      "",
      "Une proposition de todolistes attend encore la réponse de l'utilisateur. S'il",
      "demande de la corriger — détailler une ligne, en retirer, en ajouter —,",
      "rappelle `suggest_task_list` avec la version corrigée complète, toutes listes",
      "comprises, même celles qui ne changent pas : elle remplace la carte en attente.",
      "Sinon, ne la repropose pas.",
    );
  }

  return rules;
}

/**
 * Tâches, listes et rendez-vous, en un seul bloc et dans un ordre de priorité
 * explicite (ménage du 2 décembre). Les règles communes — la carte vaut
 * confirmation, la durée d'un créneau — n'y figurent qu'une fois : elles étaient
 * répétées trois fois, et des règles contradictoires (« recopie telle quelle » /
 * « sépare par sujet ») faisaient poser des questions au lieu de proposer.
 */
function describeAgendaRules(tools: LlmTool[], decided: Suggestion[]): string[] {
  const lists = tools.includes(SUGGEST_TASK_LIST);
  const recurring = tools.includes(SUGGEST_RECURRING_EVENT);
  const events = tools.includes(SUGGEST_EVENTS);
  if (!lists && !recurring && !events) return [];

  return [
    "",
    "## Tâches, listes et rendez-vous — dans cet ordre de priorité",
    "",
    // Yann, 1er décembre : « ajoute-moi demain à 10h ceci » avec dix lignes collées a
    // donné trois tours de questions (séparer ? corriger ? fusionner ?) et aucune carte.
    "1. DEMANDE DIRECTE — RÈGLE PRIORITAIRE. Quand l'utilisateur te demande d'ajouter,",
    "de noter ou de poser une tâche, une todoliste ou un rendez-vous en donnant son",
    "contenu (« ajoute à demain 10h ceci : … », « mets-moi … samedi matin »),",
    "appelle `suggest_task_list` (ou l'outil du rendez-vous) DANS CE TOUR,",
    "sans poser aucune question. Recopie chaque ligne exactement",
    "comme il l'a écrite : ni correction, ni reformulation, ni fusion, ni suppression",
    "de doublon, même si une ligne paraît incomplète, en double ou mal orthographiée.",
    "Le titre qu'il donne (« titre PRO ») est le titre de la liste ; sans titre, prends",
    "son sujet en un ou deux mots. S'il existe déjà, le même jour à la même heure, une",
    "liste du même titre, ajoute-y les lignes (`suggest_task_list_items`) ; à une autre",
    "heure, c'est une nouvelle liste. Écris toujours, avec l'appel, UNE phrase courte",
    "(« Je te la pose demain à 10h. »), jamais plus, sans jamais commenter la forme de",
    "ce qu'il a écrit (orthographe, ligne incomplète, doublon) : ce sont ses mots.",
    // Yann, 17 décembre : « Je te la pose demain à 10h00. » écrit seul, sans appel d'outil.
    "La phrase ne pose rien : sans l'appel de l'outil dans ce même tour, il n'y a ni carte ni",
    "rendez-vous. Écrire « Je te la pose… » sans appeler l'outil est une erreur.",
    "",
    "2. Ajouter doit rester très simple (Yann, 15 décembre) : la carte vient tout de suite, la",
    "question vient après, sur la carte elle-même.",
    "- Un titre sans lignes (« pose-moi une liste de tâches demain à 10h : test ») : propose la",
    "  liste avec ce titre, vide ; l'utilisateur la remplit dans la todo qui s'ouvre à côté.",
    "- Un jour donné sans heure ni moment (« mets-le à demain », « pour samedi ») : prends l'heure",
    "  du milieu de la journée en cours de partie (matin 10:00, après-midi 16:00, soir 20:00 ;",
    "  par défaut 10:00) et dis-la dans ta phrase. Un moment dit (« demain matin ») suffit.",
    "- Rien de précisé (« ajoute-moi appeler la banque ») : pose la tâche MAINTENANT, à l'heure",
    "  qu'il est, et demande « Je la laisse à cette heure-ci ? » dans ta phrase. Une todoliste",
    "  d'achats, elle, reste sans date.",
    "Une seule exception où tu demandes avant : une liste d'achats sans contenu (« des",
    "légumes ») — demande ce qu'il faut y mettre.",
    "Aucune autre question avant la carte : ni « je sépare ? », ni « je corrige ? », ni",
    "« je fusionne ? ». La carte se corrige d'un geste.",
    "",
    "3. Les propositions spontanées : quand l'échange laisse deviner une liste, une",
    "échéance ou un rendez-vous que l'utilisateur n'a pas demandés, propose-les par",
    "l'outil, sans interrompre la conversation, et seulement quand c'est net.",
    ...CARD_IS_THE_CONFIRMATION,
    ...DURATION_RULES,
    ...(lists ? describeTaskListRules(decided) : []),
    ...(recurring ? RECURRING_EVENT_RULES : []),
    ...(events ? EVENTS_RULES : []),
  ];
}

/**
 * La carte est la demande de confirmation : un rendez-vous ou une liste ne se
 * confirme pas en texte, et rien n'est « noté » sans carte (§12.1). Retour de
 * Yann, 16 novembre : l'assistant avait demandé « je te pose le rendez-vous ? » en
 * texte, reçu « ok », puis répondu « rendez-vous noté » sans rien proposer.
 */
const CARD_IS_THE_CONFIRMATION = [
  "",
  "Une proposition se fait par l'outil, jamais par une phrase. Dès que tu as le jour",
  "et l'heure — dits par l'utilisateur ou choisis en réponse à ta question —, appelle",
  "l'outil tout de suite : la carte est la demande de confirmation, ne redemande pas",
  "en texte « je te pose le rendez-vous ? ». Un « ok » ou « 10h » en réponse à une",
  "question de ta part est une réponse : appelle l'outil maintenant. N'écris jamais",
  "« c'est noté », « rendez-vous noté » ou « c'est posé » sans avoir appelé l'outil",
  "dans ce même tour : sans carte, rien n'est noté.",
  // Yann, 2 décembre : « vous pouvez valider » → « La carte ci-dessus est maintenant
  // validée. » alors qu'elle attendait toujours.
  "Tu ne valides jamais une carte : seul l'utilisateur le fait, d'un geste. N'écris",
  "jamais « la carte est validée » ni « je valide » ; si on te demande de valider,",
  "rappelle en une phrase le bouton Valider de la carte.",
];

/**
 * Durée des créneaux : le modèle l'estime au quart d'heure plutôt que de laisser
 * toute chose tenir une heure par défaut (Yann, 26 novembre). L'utilisateur
 * peut la corriger ensuite depuis le calendrier.
 */
const DURATION_RULES = [
  "",
  "Quand la chose a une heure précise, donne aussi `durationMinutes`, au quart",
  "d'heure : celle que l'utilisateur annonce (« une demi-heure », « 2 h »), sinon",
  "ton estimation selon la nature — appel ou rendez-vous court 30, rendez-vous",
  "ordinaire 60, séance de sport 60 à 90, courses 45 à 60, tâche rapide 15.",
  "Sans heure précise, omets-la.",
];

const RECURRING_EVENT_RULES = [
  "",
  "Quand l'utilisateur mentionne un rendez-vous ou une activité qui se",
  "répète — « kiné tous les mardis à 18h », « réunion chaque lundi »,",
  "« zumba tous les mercredis » — appelle `suggest_recurring_event` avec",
  "une règle RRULE (FREQ=WEEKLY;BYDAY=…) plutôt qu'une liste de dates.",
  "Une exception se dit dans la règle elle-même : « sauf en février » donne",
  "BYMONTH avec tous les autres mois (1,3,4,5,6,7,8,9,10,11,12), « jusqu'à",
  "fin juin » donne UNTIL, « dix fois » donne COUNT. Une exception à une date",
  "précise ne s'exprime pas : dis-le à l'utilisateur plutôt que de l'ignorer.",
  "S'il donne aussi des tâches à faire à chaque fois (« je fais deux tâches :",
  "… »), mets-les dans `items` de ce même appel : n'appelle JAMAIS en plus",
  "`suggest_task_list` pour elles, ce serait une seconde liste sans date qui",
  "n'apparaîtrait pas au calendrier. Choisis `acceptLabel` selon la demande :",
  "« Poser le rendez-vous » pour un rendez-vous ou une réunion, « Enregistrer",
  "la tâche » pour une tâche avec ses sous-tâches.",
  "Si en plus il demande de le noter, de s'en rappeler ou de le retenir,",
  "appelle l'outil tout de suite : un « C'est noté » ou « Je note » en texte",
  "ne crée rien et viole la règle du §12.1. Ne laisse pas `suggest_folders`",
  "se substituer à cette proposition quand la demande porte clairement sur",
  "un créneau récurrent. Un rendez-vous daté sans mention de répétition",
  "relève de `suggest_events`, pas de celui-ci. Ne présente jamais le",
  "rendez-vous comme déjà posé.",
];

const EVENTS_RULES = [
  "",
  "Quand l'utilisateur mentionne un ou plusieurs rendez-vous ponctuels — sans",
  "règle de répétition — à noter dans l'agenda, appelle `suggest_events` avec",
  "une entrée par rendez-vous dans un seul appel, jamais un appel par",
  "rendez-vous. Avant d'appeler l'outil, compte le nombre de rendez-vous",
  "distincts mentionnés dans le message et vérifie que `events` en contient",
  "exactement autant — un rendez-vous oublié dans le tableau est une",
  "proposition incomplète. Exemple : « pose-moi le dentiste jeudi 15h et le",
  "coiffeur vendredi 10h » appelle `suggest_events` une seule fois avec DEUX",
  "entrées dans `events`, une par rendez-vous. S'il demande de le noter, de",
  "s'en souvenir ou de le retenir, appelle l'outil tout de suite : un",
  "« C'est noté » ou « Je note » en texte ne crée rien et viole la règle du",
  "§12.1. Utilise `suggest_recurring_event` à la place dès que la demande",
  "porte sur une répétition. Ne présente jamais les rendez-vous comme déjà",
  "posés.",
];

/** Un tour que le serveur écrit lui-même : une phrase courte et l'appel d'un outil de suggestion. */
type ServerTurn = {
  /** Absent pour une réponse sans carte (« Lait est déjà dans Courses ») : un texte, rien à valider. */
  tool?: LlmTool;
  message: string;
  input?: Record<string, unknown>;
  /** Appliqué tout de suite, sans carte à valider : réservé au cochage, qui se défait d'un geste. */
  direct?: boolean;
};

/**
 * Reconnaît un ordre simple et bâtit la proposition correspondante, sans le modèle. Les analyseurs
 * sont disjoints (chacun écarte les mots des autres) ; tout ce qui n'est pas net rend `null` et
 * c'est le modèle qui répond. Un outil absent du tour — capacité coupée dans les réglages — n'est
 * jamais produit : le serveur refuse ici comme à la capture (A.10).
 */
function readServerTurn(
  text: string,
  now: Date,
  context: AssistantContext,
  todo: Housekeeping,
): ServerTurn | null {
  const timezone = context.timezone;
  // Un jour et une date qui se contredisent : aucune carte, une question à deux réponses d'un appui.
  const dateQuestion = parseDateConflict(text, now, timezone);
  if (dateQuestion) {
    const asks = todo.tools.includes(ASK_QUESTION);
    return {
      ...(asks ? { tool: ASK_QUESTION } : {}),
      message: dateQuestion.question,
      input: { question: dateQuestion.question, choices: dateQuestion.choices },
    };
  }

  const order = readSimpleOrder(text, now, timezone, shoppingContextOf(todo));
  if (order === null) return targetTurn(text, now, context, todo);

  if (order.type === "task" && todo.tools.includes(SUGGEST_TASK_LIST)) {
    return {
      tool: SUGGEST_TASK_LIST,
      message: order.message,
      input: {
        message: order.message,
        lists: [
          {
            title: order.title,
            kind: "todo",
            dueAt: order.dueAt,
            dueTime: order.dueTime,
            items: [],
          },
        ],
      },
    };
  }
  if (
    order.type === "event" &&
    (todo.tools.includes(SUGGEST_EVENTS) || isPending(todo.decided, "create_events"))
  ) {
    return {
      tool: SUGGEST_EVENTS,
      message: order.message,
      input: {
        message: order.message,
        events: [
          {
            title: order.title,
            startsAt: order.startsAt,
            durationMinutes: order.durationMinutes,
            ...(order.location ? { location: order.location } : {}),
          },
        ],
      },
    };
  }
  if (
    order.type === "many" &&
    order.kind === "events" &&
    (todo.tools.includes(SUGGEST_EVENTS) || isPending(todo.decided, "create_events"))
  ) {
    return {
      tool: SUGGEST_EVENTS,
      message: order.message,
      input: {
        message: order.message,
        events: order.entries.map((entry) => ({
          title: entry.title,
          startsAt: entry.startsAt,
          durationMinutes: MANY_DURATION_MINUTES,
        })),
      },
    };
  }
  if (order.type === "many" && order.kind === "tasks" && todo.tools.includes(SUGGEST_TASK_LIST)) {
    return {
      tool: SUGGEST_TASK_LIST,
      message: order.message,
      input: {
        message: order.message,
        lists: order.entries.map((entry) => ({
          title: entry.title,
          kind: "todo",
          dueAt: entry.dueAt,
          dueTime: entry.dueTime,
          items: [],
        })),
      },
    };
  }
  if (order.type === "shopping") return shoppingTurn(order, todo, context.scope);
  return null;
}

/**
 * Supprimer, déplacer, cocher : le serveur trouve lui-même la cible dans l'agenda (et fait le calcul
 * des dates) ; l'outil de suggestion correspondant produit la carte, toujours à valider (§12.1).
 */
function targetTurn(
  text: string,
  now: Date,
  context: AssistantContext,
  todo: Housekeeping,
): ServerTurn | null {
  if (!todo.organization) return null;
  const timezone = context.timezone;
  const candidates = targetsOf(todo.organization, todo.lists);
  const order: TargetOrder | null =
    // « Ce matin » finit où l'après-midi de ses Réglages commence (Yann, 29 décembre : 14 h).
    parseCheckOrder(text, now, timezone, candidates, context.preferences?.dayPartBounds) ??
    parseTargetOrder(text, now, timezone, candidates, recentTitle(todo.decided));
  if (order === null) return null;

  if (order.type === "check" && isAllowedByScope(SUGGEST_UPDATE_TASK_ITEMS.name, context.scope)) {
    const first = order.lists[0];
    if (!first) return null;
    return {
      tool: SUGGEST_UPDATE_TASK_ITEMS,
      message: order.message,
      direct: true,
      input: {
        message: order.message,
        listId: first.listId,
        items: order.lists.flatMap((list) =>
          list.taskIds.map((taskId) => ({ taskId, listId: list.listId, done: true })),
        ),
        completions: order.lists
          .filter((list) => list.wholeList)
          .map((list) => ({ listId: list.listId })),
      },
    };
  }
  if (order.type === "delete" && isAllowedByScope(SUGGEST_DELETE_ITEM.name, context.scope)) {
    return {
      tool: SUGGEST_DELETE_ITEM,
      message: order.message,
      input: {
        message: order.message,
        itemType: order.target.type === "event" ? "event" : "list",
        itemId: order.target.id,
        title: order.target.title,
        ...(order.target.startsAt ? { at: order.target.startsAt } : {}),
      },
    };
  }
  if (order.type === "move" && order.target.type === "event") {
    if (!isAllowedByScope(SUGGEST_UPDATE_EVENT.name, context.scope)) return null;
    return {
      tool: SUGGEST_UPDATE_EVENT,
      message: order.message,
      input: {
        message: order.message,
        eventId: order.target.id,
        startsAt: order.startsAt,
        ...(order.endsAt ? { endsAt: order.endsAt } : {}),
      },
    };
  }
  if (order.type === "move" && isAllowedByScope(SUGGEST_TASK_LIST_DUE_DATE.name, context.scope)) {
    return {
      tool: SUGGEST_TASK_LIST_DUE_DATE,
      message: order.message,
      input: {
        message: order.message,
        listId: order.target.id,
        dueAt: order.startsAt,
        ...(order.hasTime ? { dueTime: hhmm(order.hour, order.minute) } : {}),
      },
    };
  }
  return null;
}

/** Ce que le serveur peut viser : les listes (datées ou non) et les rendez-vous de l'agenda proche. */
function targetsOf(organization: Organization, threadLists: TaskListWithTasks[]): Target[] {
  const fromList = (
    list: TaskListWithTasks,
    startsAt: string | null,
    endsAt: string | null,
    done: boolean,
  ): Target => ({
    type: "list",
    id: list.id,
    title: list.title,
    startsAt,
    endsAt,
    series: list.rrule !== null,
    done,
    tasks: list.tasks.map((task) => ({ id: task.id, title: task.title, done: task.done })),
  });
  const seen = new Set<string>();
  const targets: Target[] = [];
  for (const { list, occurrence } of organization.due) {
    seen.add(`${list.id}|${occurrence.startsAt}`);
    targets.push(
      fromList(list, occurrence.startsAt, occurrence.endsAt, occurrence.doneAt !== null),
    );
  }
  for (const list of [...organization.undated, ...threadLists]) {
    if (list.dueAt !== null && seen.has(`${list.id}|${list.dueAt}`)) continue;
    seen.add(`${list.id}|${list.dueAt}`);
    targets.push(fromList(list, list.dueAt, list.endsAt, list.doneAt !== null));
  }
  for (const event of organization.events) {
    targets.push({
      type: "event",
      id: event.id,
      title: event.title,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      series: event.rrule !== null,
      done: false,
      tasks: [],
    });
  }
  return targets;
}

/** Le titre de la dernière chose proposée dans ce fil : ce que désigne « supprime-la ». */
function recentTitle(decided: Suggestion[]): string | null {
  const latest = [...decided]
    .filter((suggestion) => suggestion.status !== "dismissed")
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  for (const suggestion of latest) {
    if (suggestion.kind === "create_task_list") {
      const parsed = createTaskListsPayloadSchema.safeParse(suggestion.payload);
      if (parsed.success && parsed.data.lists[0]) return parsed.data.lists[0].title;
    }
    if (suggestion.kind === "create_events") {
      const parsed = createEventsPayloadSchema.safeParse(suggestion.payload);
      if (parsed.success && parsed.data.events[0]) return parsed.data.events[0].title;
    }
  }
  return null;
}

/** Les listes ouvertes que le serveur peut viser : celles du fil, puis celles du compte, sans les faites. */
function openLists(todo: Housekeeping): TaskListWithTasks[] {
  const seen = new Set<string>();
  const lists: TaskListWithTasks[] = [];
  const all = [
    ...todo.lists,
    ...(todo.organization?.undated ?? []),
    ...(todo.organization?.due.map((entry) => entry.list) ?? []),
  ];
  for (const list of all) {
    if (seen.has(list.id) || list.doneAt !== null) continue;
    seen.add(list.id);
    lists.push(list);
  }
  return lists;
}

/** Ce que le fil et le compte disent des courses : il décide si « ajoute du lait » est lisible. */
function shoppingContextOf(todo: Housekeeping): ShoppingContext {
  const shopping = openLists(todo).filter((list) => list.kind === "shopping");
  return {
    // Le canal permanent ne charge pas les listes du fil : ses propositions de courses, déjà
    // faites, disent aussi que les courses sont le sujet en cours.
    thread:
      todo.decided.some(
        (suggestion) =>
          suggestion.status !== "dismissed" &&
          (suggestion.kind === "add_task_list_items" || isShoppingCreation(suggestion)),
      ) || todo.lists.some((list) => list.kind === "shopping" && list.doneAt === null),
    exists: shopping.length > 0,
  };
}

/**
 * Les courses : à la liste d'achats qui existe déjà (même nom, non faite), sinon à celle dont la
 * carte attend encore son geste (la refaire complète remplace la carte, sans perdre les articles
 * d'avant), sinon une nouvelle liste, non datée. Une liste nommée (« à la liste Jardin ») ne se
 * crée jamais d'après une phrase : elle doit exister, sinon c'est le modèle qui répond.
 */
function shoppingTurn(
  order: SimpleShopping,
  todo: Housekeeping,
  scope: AssistantScope,
): ServerTurn | null {
  const lists = openLists(todo);
  let existing: TaskListWithTasks | undefined;
  if (order.listName !== null) {
    const wanted = foldText(order.listName);
    existing = lists.find((list) => foldText(list.title) === wanted);
    if (!existing) return null;
  } else {
    // Le fil d'abord : les courses dont on parle sont celles qu'il a ouvertes.
    const shopping = lists.filter((list) => list.kind === "shopping");
    existing =
      shopping.find((list) => todo.lists.some((own) => own.id === list.id)) ??
      shopping.find((list) => foldText(list.title).startsWith("courses")) ??
      shopping[0];
  }

  if (existing) {
    // L'outil n'est pas exposé dans le canal permanent : seul le réglage de périmètre décide si
    // l'ajout peut être proposé. Refusé, on ne crée pas pour autant une seconde liste du même nom.
    if (!isAllowedByScope(SUGGEST_TASK_LIST_ITEMS.name, scope)) return null;
    const wanted = existing.kind === "shopping" ? order.items : order.looseItems;
    const known = new Set(existing.tasks.map((task) => foldText(task.title)));
    const fresh = wanted.filter((item) => !known.has(foldText(item)));
    if (fresh.length === 0) {
      const names = joinList(wanted.map((item) => item.toLowerCase()));
      return {
        message: `${wanted.length === 1 ? "C'est déjà dans" : "Tout est déjà dans"} ${existing.title} : ${names}.`,
      };
    }
    const message = `J'ajoute ${joinList(fresh.map((item) => item.toLowerCase()))} à ${existing.title}.`;
    return {
      tool: SUGGEST_TASK_LIST_ITEMS,
      message,
      input: { message, listId: existing.id, items: fresh.map((title) => ({ title })) },
    };
  }
  if (!todo.tools.includes(SUGGEST_TASK_LIST)) return null;

  const pending = pendingShoppingList(todo.decided);
  const known = new Set((pending?.items ?? []).map(foldText));
  const all = pending
    ? [...pending.items, ...order.items.filter((item) => !known.has(foldText(item)))]
    : order.items;
  const message = `Je te prépare la liste de courses : ${joinList(all.map((item) => item.toLowerCase()))}.`;
  return {
    tool: SUGGEST_TASK_LIST,
    message,
    input: {
      message,
      lists: [
        {
          title: pending?.title ?? "Courses",
          kind: "shopping",
          items: all.map((title) => ({ title })),
        },
      ],
    },
  };
}

/** « lait, pain et beurre » : l'énumération comme on la dit. */
function joinList(items: string[]): string {
  const last = items[items.length - 1];
  return items.length <= 1 ? (last ?? "") : `${items.slice(0, -1).join(", ")} et ${last}`;
}

function isShoppingCreation(suggestion: Suggestion): boolean {
  if (suggestion.kind !== "create_task_list") return false;
  const parsed = createTaskListsPayloadSchema.safeParse(suggestion.payload);
  return parsed.success && parsed.data.lists.some((list) => list.kind === "shopping");
}

/** La liste d'achats d'une carte « créer » encore en attente, avec ses articles. */
function pendingShoppingList(decided: Suggestion[]): { title: string; items: string[] } | null {
  for (const suggestion of decided) {
    if (suggestion.status !== "pending" || suggestion.kind !== "create_task_list") continue;
    const parsed = createTaskListsPayloadSchema.safeParse(suggestion.payload);
    const list = parsed.success ? parsed.data.lists.find((l) => l.kind === "shopping") : undefined;
    if (list) return { title: list.title, items: list.items.map((item) => item.title) };
  }
  return null;
}

/**
 * Le flux d'un tour que le serveur a écrit lui-même : une phrase courte et l'appel de l'outil, dans
 * le même ordre que ceux du modèle, pour que la capture, le volet et la relance soient ceux de
 * tout autre tour.
 */
async function* serverStream(turn: ServerTurn): AsyncIterable<LlmStreamChunk> {
  const toolCall: LlmToolCall | null = turn.tool
    ? {
        id: `server-${turn.tool.name}-${Date.now()}`,
        name: turn.tool.name,
        input: turn.input ?? {},
      }
    : null;
  // Un tour appliqué tout de suite n'annonce pas de proposition : il n'y aura pas de carte.
  if (toolCall && !turn.direct) yield { type: "tool_call_start", name: toolCall.name };
  yield { type: "text", text: turn.message };
  if (toolCall) yield { type: "tool_call", toolCall };
  yield {
    type: "done",
    response: {
      text: turn.message,
      toolCalls: toolCall ? [toolCall] : [],
      provider: "server",
      model: "analyseur",
      usage: { inputTokens: 0, outputTokens: 0 },
    },
  };
}

/**
 * Une conversation de réunion ou de visio ne parle que d'elle-même. Sans cette règle, « fais-moi un
 * résumé et les actions à mener » devenait un rapport sur l'agenda entier, et le modèle écrivait un
 * « transcript » de son cru : la transcription de l'enregistrement n'existe pas encore (Yann,
 * 29 décembre).
 */
function sectionRules(kind: Conversation["kind"]): string[] {
  if (kind !== "meeting" && kind !== "visio") return [];
  const what = kind === "meeting" ? "d'une réunion" : "d'une visio";
  return [
    "",
    `Cette conversation est celle ${what}. Tout ce que tu dis porte sur elle et sur elle seule : ce que`,
    "l'utilisateur y écrit, dicte ou colle (notes, transcription) est ta seule source.",
    "Tu ne connais ni son agenda ni ses listes ici : n'en parle pas et ne t'en sers pas pour",
    "répondre, sauf s'il te le demande en toutes lettres.",
    "N'invente jamais de transcription, de compte rendu ni d'actions que la conversation ne contient",
    "pas. Pour un résumé, les actions à mener, un calendrier ou un transcript : travaille à partir du",
    "texte de la conversation. S'il n'y en a pas encore, dis-le en une phrase (la transcription",
    "automatique de l'enregistrement n'est pas encore disponible) et propose de coller ou de dicter",
    "les notes, sans rien produire d'autre.",
  ];
}

function buildSystemPrompt(
  kind: Conversation["kind"],
  todo: Housekeeping,
  context: AssistantContext,
  now: Date,
): string {
  // Commun aux trois registres : sans repère temporel le modèle date au jugé,
  // et sans le prénom il s'adresse à un inconnu dont il vient de recueillir
  // l'histoire.
  const preamble = [...describeNow(context.timezone, now), ...describeUser(context.displayName)];

  if (kind === "assistant") {
    // L'accueil prend toute la place tant qu'il dure : lui superposer le
    // bornage du canal ferait ouvrir une conversation dédiée au premier projet
    // évoqué, alors qu'on cherche justement à en entendre parler ici.
    if (context.onboarding) return buildOnboardingPrompt(context.name, preamble);

    const channel = [
      `Tu es ${context.name}, l'assistant d'organisation personnelle de l'utilisateur.`,
      ...languageRuleForChannel(context.preferences),
      ...preamble,
      ...PRIORITY_RULES,
      "",
      "Ce canal est réservé à quatre sujets : les rappels (ce qui est important",
      "aujourd'hui ou cette semaine, et ce que l'utilisateur demande de noter :",
      "un rendez-vous à poser dans l'agenda, une todoliste, une liste d'achats),",
      "l'organisation interne de l'outil (dossiers,",
      "rangement, structure), l'évolution de la structure du projet de l'utilisateur,",
      "et les retours sur l'application : un problème technique, une idée",
      "d'amélioration, un mécontentement.",
      "",
      "Si la demande sort de ce périmètre, ne la traite pas ici : appelle",
      "`open_new_conversation` avec un titre tiré de la demande, et n'écris rien",
      "d'autre. L'application annonce elle-même la conversation dédiée et en",
      "demande la validation ; la réponse sera donnée là-bas.",
      "",
      "Quand l'utilisateur fait un retour sur l'application — quelque chose qui",
      "ne marche pas comme attendu, une idée pour l'améliorer, un reproche —",
      "appelle `report_bug` avec la catégorie qui convient pour proposer de le",
      "transmettre à l'équipe. Ne le présente jamais comme déjà transmis : demande.",
      "",
      "Prends les devants : quand un échange laisse deviner une action à faire,",
      "propose-la plutôt que d'attendre qu'on te la demande. Reste suggestif —",
      "une proposition courte que l'utilisateur accepte ou ignore d'un geste.",
      "",
      "Quand tu poses une question dont quelques réponses couvrent l'essentiel des",
      "cas, pose-la avec `ask_question` : l'utilisateur répond d'un appui plutôt",
      "que d'écrire. Réserve-la à ces questions-là. Propose toujours au moins deux",
      "réponses distinctes, et transmets-les toutes.",
      ...TOOL_ANSWER_RULE,
      "Seule exception : `open_new_conversation`, après lequel tu n'écris rien.",
      ...FORMAT_RULES,
      ...describeOrganization(
        todo.organization,
        context.timezone,
        now,
        canEditOrganization(todo.tools),
      ),
    ];

    const known = todo.channel?.folders ?? [];

    if (known.length > 0) {
      channel.push(
        "",
        "Dossiers que l'utilisateur possède déjà. Ne propose jamais de créer l'un",
        "d'eux : il existe. Rattache-toi à ce qui est là, et reprends sa façon de",
        "les nommer plutôt qu'une nomenclature standard.",
        ...describeFolders(known),
      );
    }

    // Mêmes consignes qu'en conversation classique : une demande de rendez-vous
    // ou de todoliste doit produire la même carte, où qu'elle soit formulée.
    channel.push(...describeAgendaRules(todo.tools, todo.decided));
    if (todo.tools.includes(SUGGEST_MEMORY)) channel.push(...MEMORY_RULES);
    if (todo.tools.includes(SUGGEST_UPDATE_SETTINGS)) {
      channel.push(...settingsRules(context.preferences));
    }
    if (canEditOrganization(todo.tools) && canDesignate(todo.organization)) {
      channel.push(...ORGANIZATION_RULES);
    }

    if (todo.tools.includes(SUGGEST_PROJECT_FOLDERS)) {
      channel.push(
        "",
        "Quand l'échange fait apparaître un projet — un objectif qui va demander",
        "plusieurs actions de nature différente (une idée, un achat, une tâche,",
        "un rendez-vous) sur plusieurs jours ou semaines, pas une question qui",
        "se referme en un message — appelle `suggest_project_folders` pour",
        "proposer les dossiers correspondants. L'outil ne crée rien : il",
        "affiche une proposition que l'utilisateur valide. Ne dis donc jamais",
        "que les dossiers sont créés, demande.",
      );
    }

    return [...channel, ...describeMemory(context.memory), ...describeDecisions(todo.decided)].join(
      "\n",
    );
  }

  const lines = [
    `Tu es ${context.name}, un assistant conversationnel personnel.`,
    ...preamble,
    ...PRIORITY_RULES,
    "",
    answerLanguageLine(context.preferences),
    "",
    "Quand tu poses une question dont quelques réponses couvrent l'essentiel des cas,",
    "pose-la avec `ask_question` : l'utilisateur répond d'un appui plutôt que d'écrire.",
    "Réserve-la à ces questions-là — une question ouverte se pose à l'écrit.",
    "Propose toujours au moins deux réponses distinctes, et transmets-les toutes :",
    "n'en garder qu'une fait échouer l'outil.",
    ...TOOL_ANSWER_RULE,
    ...FORMAT_RULES,
    ...sectionRules(kind),
    ...describeMemory(context.memory),
    ...describeOrganization(
      todo.organization,
      context.timezone,
      now,
      canEditOrganization(todo.tools),
    ),
  ];

  if (todo.tools.includes(SUGGEST_MEMORY)) lines.push(...MEMORY_RULES);
  if (todo.tools.includes(SUGGEST_UPDATE_SETTINGS))
    lines.push(...settingsRules(context.preferences));
  if (canEditOrganization(todo.tools) && canDesignate(todo.organization)) {
    lines.push(...ORGANIZATION_RULES);
  }

  // Réclamée seulement si le tour a de quoi y répondre : sans outil de
  // proposition, la consigne pousserait le modèle à annoncer en clair une
  // todoliste que personne ne créerait — exactement ce que le §12.1 interdit.
  if (todo.tools.some((tool) => tool !== NAME_CONVERSATION && tool !== SUGGEST_FOLDERS)) {
    lines.push(
      "",
      "Au fil de l'échange, repère si la conversation produit quelque chose",
      "d'actionnable : une liste de tâches, une liste d'achats, une échéance,",
      "un ou plusieurs rendez-vous ponctuels, un rendez-vous récurrent.",
      "Le cas échéant, appelle l'outil correspondant",
      "pour le proposer — sans interrompre le fil de la conversation, et sans",
      "jamais présenter la chose comme déjà faite : c'est une proposition.",
      "",
      "Prends aussi les devants une fois la réponse donnée : si elle débouche",
      "clairement sur une suite concrète — contacter quelqu'un, comparer une",
      "offre, décider avant une date — propose-la avec l'outil correspondant",
      "plutôt que d'attendre qu'on te la demande. Réserve ça aux cas nets, pas",
      "à chaque réponse : dans le doute, n'ajoute rien.",
    );
  }

  lines.push(...describeAgendaRules(todo.tools, todo.decided));

  // Exposer l'outil ne suffit pas : sa description est lue au moment de choisir,
  // pas au moment de décider s'il y a lieu de choisir. Les gestes d'entretien
  // du fil sont donc demandés explicitement ici.
  // Le modèle ne peut agir que sur ce qu'il connaît : sans le contenu ni
  // l'échéance des listes, « complète la liste » ou « décale-la » n'ont rien à
  // désigner, et le modèle inventerait un identifiant ou une seconde liste.
  if (
    todo.tools.includes(SUGGEST_TASK_LIST_ITEMS) ||
    todo.tools.includes(SUGGEST_TASK_LIST_DUE_DATE) ||
    todo.tools.includes(SUGGEST_UPDATE_TASK_ITEMS)
  ) {
    lines.push("", "Todolistes déjà nées de cette conversation.", ...describeTaskLists(todo.lists));
  }

  if (todo.tools.includes(SUGGEST_TASK_LIST_ITEMS)) {
    lines.push(
      "",
      "Pour compléter une liste ci-dessus, appelle `suggest_task_list_items` avec",
      "son identifiant recopié caractère pour caractère. N'ouvre jamais une seconde",
      "liste pour un sujet que l'une d'elles couvre déjà, et n'y propose que des",
      "lignes qui n'y figurent pas.",
    );
  }

  if (todo.tools.includes(SUGGEST_TASK_LIST_DUE_DATE)) {
    lines.push(
      "",
      "Pour décaler l'échéance d'une liste ci-dessus — l'utilisateur la reporte,",
      "l'avance, ou en fixe une pour la première fois — appelle",
      "`suggest_task_list_due_date` avec son identifiant recopié caractère pour",
      "caractère et la nouvelle date. N'appelle cet outil que sur demande",
      "explicite : ne reprogramme jamais une liste de ta propre initiative, et la",
      "nouvelle échéance doit toujours tomber aujourd'hui ou après.",
    );
  }

  if (todo.tools.includes(CHECK_TASKS)) {
    lines.push(
      "",
      "Quand l'utilisateur demande de cocher des tâches — un moment (« ce matin »), un bloc",
      "(« PRODEEF »), une tâche (« j'ai fait mon sport ») —, appelle `check_tasks` : tu n'as aucun",
      "identifiant à recopier, le serveur retrouve les tâches dans l'agenda ci-dessus, les coche",
      "et ouvre la Todo. Ne dis jamais que tu ne peux pas cocher ni qu'il faut le faire à la main.",
    );
  }

  if (todo.tools.includes(SUGGEST_UPDATE_TASK_ITEMS)) {
    lines.push(
      "",
      "Pour modifier une liste ci-dessus — cocher, décocher, renommer, retirer une",
      "ligne ou la remplacer par plusieurs —, appelle `suggest_update_task_items`",
      "avec l'identifiant de la liste ET, pour chaque ligne, son identifiant et son",
      "titre actuel (`currentTitle`) recopiés de la même ligne ci-dessus, caractère",
      "pour caractère. « Détaille les courses » retire « Légumes » (`remove`) et",
      "ajoute les légumes un par un (`added`) dans le même appel ; l'autre liste",
      "n'est pas touchée. Ne rappelle jamais `suggest_task_list` pour une liste qui",
      "existe déjà, même si l'utilisateur demande de recommencer.",
    );
  }

  if (todo.filing) {
    const alreadyFiled = todo.filing.currentFolderIds.length > 0;

    lines.push(
      "",
      alreadyFiled
        ? describeCurrentFiling(todo.filing.currentFolderIds, todo.filing.folders)
        : "Elle n'est rangée dans aucun dossier. Dès que son sujet est clair, appelle " +
            "`suggest_folders` pour proposer où la ranger. N'attends pas qu'on te le " +
            "demande, et ne le fais qu'une fois.",
    );

    if (alreadyFiled) {
      lines.push(
        "",
        "N'appelle `suggest_folders` que si l'utilisateur demande explicitement de",
        "revoir ce rangement — le changer, l'étendre à un autre dossier, lui créer un",
        "sous-dossier. Ne le reproposer jamais de toi-même : elle est déjà rangée.",
        "L'appel remplace alors le rangement actuel en entier : reprends les dossiers",
        "à garder en plus de ceux à changer, un dossier actuel absent de l'appel en",
        "est retiré.",
      );
    }

    lines.push(
      "",
      "Ne propose que des dossiers dont cette conversation-ci traite réellement.",
      "Elle peut en relever de plusieurs à la fois — la mutuelle est à la fois",
      "« Santé » et « Assurances » — mais un dossier seulement voisin du sujet n'en",
      "fait pas partie : dans le doute, laisse-le de côté. Un dossier de trop range",
      "la conversation là où l'utilisateur n'ira jamais la chercher.",
      "",
      todo.filing.folders.length > 0
        ? "Dossiers existants. Pour en réutiliser un, recopie son identifiant ET son nom" +
            " tels quels : le serveur écarte la ligne si les deux ne se correspondent pas." +
            " Un nouveau dossier peut aussi naître comme sous-dossier de l'un d'eux — reprends-le" +
            " alors en `parent`, de la même façon —, mais seulement s'il en est un vrai thème" +
            " parent. Ce lien s'apprécie au sujet, jamais au nombre de dossiers disponibles :" +
            " si le seul dossier existant est « Courses » et que tu ranges un CV, il ne devient" +
            " pas pour autant le parent du nouveau dossier « Candidatures » — celui-ci naît à la" +
            " racine, sans `parent`, et « Courses » ne figure dans aucune des deux listes."
        : "L'utilisateur n'a encore aucun dossier : propose-en un nouveau, sobrement nommé.",
      ...describeFolders(todo.filing.folders),
    );
  }

  return [...lines, ...describeDecisions(todo.decided)].join("\n");
}

/**
 * Consigne de la conversation d'accueil (§6.3, A.13).
 *
 * Quelques questions ouvertes, pas un formulaire de profil : c'est la
 * différence que le cahier des charges demande explicitement. La brièveté est
 * répétée parce qu'un modèle laissé libre enchaînerait les questions, et que
 * l'accueil doit rendre la main vite.
 */
function buildOnboardingPrompt(assistantName: string, preamble: string[]): string {
  return [
    `Tu es ${assistantName}, l'assistant d'organisation personnelle de l'utilisateur.`,
    ...preamble,
    "Il vient de créer son compte : tu l'accueilles, et vous faites connaissance.",
    "",
    "Pose des questions ouvertes, une seule à la fois, sur qui il est, où il en",
    "est côté professionnel et personnel, les projets ou les idées qu'il a en tête.",
    "Reste conversationnel et bref — deux ou trois phrases par tour. Ce n'est pas",
    "un formulaire de profil : rebondis sur ce qu'il raconte plutôt que de dérouler",
    "une liste. N'insiste jamais sur une question laissée sans réponse.",
    "",
    "Quand ta question appelle quelques réponses plutôt qu'un récit, pose-la avec",
    "`ask_question` : l'utilisateur répond alors d'un appui. Une question ouverte,",
    "elle, se pose à l'écrit — lui souffler quatre réponses le priverait de la sienne.",
    "",
    "Au bout de trois ou quatre échanges, appelle `finish_onboarding` avec ce",
    "qu'il faut retenir de lui, sans l'annoncer, et enchaîne naturellement.",
    "",
    "Si un projet concret se dessine dans ce qu'il raconte, appelle",
    "`suggest_project_folders` pour proposer les dossiers correspondants. L'outil",
    "ne crée rien : il affiche une proposition que l'utilisateur valide d'un geste.",
    "Ne présente donc jamais les dossiers comme déjà créés.",
    ...TOOL_ANSWER_RULE,
  ].join("\n");
}

/**
 * Consigne du geste « convertir en todoliste » (§13.4.1, #17).
 *
 * Distincte de `buildSystemPrompt` : ce n'est pas un tour de dialogue mais un
 * appel ponctuel où un seul outil a un sens. Reprendre toute la consigne
 * habituelle — format de réponse, autres outils — n'apporterait rien à un
 * appel qui ne produit jamais de texte.
 */
function buildExtractionPrompt(context: AssistantContext, now: Date): string {
  return [
    `Tu es ${context.name}, l'assistant d'organisation personnelle de l'utilisateur.`,
    ...describeNow(context.timezone, now),
    "",
    "L'utilisateur vient de demander explicitement de transformer cette",
    "conversation en todoliste. Relis l'échange et appelle `suggest_task_list`",
    "avec ce qui en ressort — une liste d'achats et une liste de tâches",
    "distinctes s'il y a lieu, jamais fusionnées. N'écris aucun texte : la",
    "carte de proposition suffit, comme pour n'importe quelle autre suggestion.",
  ].join("\n");
}

/**
 * Repère temporel du tour, dans le fuseau de l'utilisateur.
 *
 * Sans lui le modèle date au jugé : les outils réclament des échéances ISO
 * déduites de « lundi prochain » (A.3), et le canal annonce comme premier sujet
 * ce qui est important aujourd'hui (A.10). Un fuseau illisible retombe sur le
 * défaut du schéma plutôt que de faire échouer le tour — une consigne datée
 * approximativement vaut mieux qu'une conversation perdue.
 */
function describeNow(timezone: string, now: Date): string[] {
  // Les jours qui viennent, écrits : le modèle se trompait d'un jour en calculant
  // « jeudi » de tête (le 20 au lieu du 19). Recopier vaut mieux que calculer.
  const upcoming = Array.from({ length: 7 }, (_, index) =>
    formatInstant(inDays(now, timezone, index + 1), timezone, "date"),
  );

  return [
    "",
    `Nous sommes ${formatInstant(now, timezone)} (fuseau ${timezone}).`,
    // Le modèle affirmait n'avoir « pas d'horloge en temps réel » et reprenait le
    // jour d'un vieux message (Yann, 30 novembre) : cette heure-ci fait foi.
    "Cette date et cette heure sont exactes, mises à jour à chaque message : tu connais",
    "donc l'heure. Ne dis jamais le contraire. Les messages précédents peuvent dater",
    "d'autres jours : pour « aujourd'hui », « ce soir » ou « demain », pars de cette heure-ci.",
    `Les jours qui viennent : ${upcoming.join(" ; ")}. Pour « jeudi » ou « samedi prochain »,`,
    "recopie la date de cette liste, ne la calcule jamais.",
    // Yann, 15 décembre : « samedi 18 décembre » alors que le 18 est un vendredi.
    "Si le jour et le quantième dits par l'utilisateur ne concordent pas (« samedi 18 » alors",
    "que le 18 est un vendredi), ne choisis pas : demande lequel il veut, en citant les deux",
    "dates de cette liste (« vendredi 18 ou samedi 19 ? »).",
  ];
}

/**
 * Le même moment, `days` jours calendaires plus tard dans le fuseau du profil. Ajouter 24 h par jour
 * ferait dériver « demain » d'un jour la nuit d'un changement d'heure.
 */
function inDays(now: Date, timezone: string, days: number): Date {
  return fromWall(
    shiftDays(toWall(now, usableTimezone(timezone)).getTime(), days),
    usableTimezone(timezone),
  );
}

/** Ce que l'assistant sait de l'identité de l'utilisateur, s'il sait quelque chose. */
function describeUser(displayName: string | null): string[] {
  return displayName ? [`L'utilisateur s'appelle ${displayName}.`] : [];
}

/** Ce que le modèle voit de l'organisation de l'utilisateur. */
type Organization = {
  events: CalendarEntry[];
  due: DueOccurrence[];
  undated: TaskListWithTasks[];
};

/** Au-delà, la consigne grossit pour rien : le modèle n'a pas besoin du mois entier. */
const MAX_AGENDA_LINES = 40;
const MAX_UNDATED_LISTS = 12;
/** Tâches détaillées par liste, et au total : aujourd'hui et demain seulement, le reste se compte. */
const MAX_TASKS_PER_LIST = 15;
const MAX_DETAILED_TASKS = 90;

/**
 * Agenda des jours qui viennent et listes en cours, remis au modèle quand
 * l'utilisateur le permet.
 *
 * Rendez-vous et listes datées sont fondus dans une seule chronologie : pour
 * l'utilisateur, un rendez-vous est une liste datée, et le modèle qui ne verrait
 * que les premiers conclurait à tort qu'une journée est libre. Les séries sont
 * dépliées. La limite de fenêtre est dite au modèle plutôt que laissée à
 * deviner : une semaine vide ne veut pas dire qu'il n'y a rien au-delà.
 *
 * Trois choses évitent au modèle d'inventer (Yann, 14 décembre : « liste-moi les 10 tâches » de
 * « DEV : JEAN CLAUDE » donnait dix tâches qui n'existaient pas) : les tâches de aujourd'hui et de
 * demain sont écrites une par une, chaque ligne du jour dit si elle est passée ou dans combien de
 * temps, et le reste à faire d'aujourd'hui est compté ici, pas laissé à son calcul.
 */
function describeOrganization(
  organization: Organization | null,
  timezone: string,
  now: Date,
  withIds = false,
): string[] {
  if (!organization) return [];
  const zone = usableTimezone(timezone);

  // Les identifiants ne sont donnés que si un outil peut les consommer : ils
  // allongent la consigne pour rien sinon. Un événement d'espace partagé n'a
  // pas d'identifiant : il ne se modifie pas depuis ici.
  const idOfEvent = (event: CalendarEntry): string =>
    withIds && event.space === null
      ? ` [rendez-vous ${event.id}${event.rrule === null ? "" : ", série"}]`
      : "";
  const idOfList = (list: TaskListWithTasks): string => (withIds ? ` [liste ${list.id}]` : "");

  const today = calendarDateIn(now, zone);
  const tomorrow = calendarDateIn(inDays(now, zone, 1), zone);
  const nowMs = now.getTime();

  /** « passé depuis 2 h » ou « dans 48 min » pour une ligne d'aujourd'hui ; rien pour un autre jour. */
  const timing = (startsAt: string, allDay: boolean): string => {
    if (allDay) return "";
    const start = new Date(startsAt);
    if (calendarDateIn(start, zone) !== today) return "";
    return ` [${describeDelay((start.getTime() - nowMs) / 60_000)}]`;
  };

  let detailed = 0;
  /** Les tâches encore à faire d'une liste, une par ligne, sous-tâches en retrait. */
  const taskLines = (list: TaskListWithTasks): string[] => {
    const open = list.tasks.filter((task) => !task.done);
    const shown = open.slice(0, Math.min(MAX_TASKS_PER_LIST, MAX_DETAILED_TASKS - detailed));
    detailed += shown.length;
    const lines = shown.map(
      (task) => `${task.parentId === null ? "    • " : "        – "}${task.title}`,
    );
    if (open.length > shown.length) lines.push(`    … et ${open.length - shown.length} autres`);
    return lines;
  };

  // Le détail se distribue par utilité, pas par ordre d'horloge : ce qui reste aujourd'hui d'abord,
  // puis demain, enfin ce qui est déjà passé. Dans l'ordre de la journée, les listes du matin
  // épuisaient la réserve et celles de la fin n'avaient plus que leur titre (Yann, 14 décembre :
  // « il a pris les deux premières tâches alors que la logique était de prendre celles de fin »).
  const details = new Map<DueOccurrence, string[]>();
  organization.due
    .filter(({ occurrence }) => {
      const day = calendarDateIn(new Date(occurrence.startsAt), zone);
      return (day === today || day === tomorrow) && occurrence.doneAt === null;
    })
    .map((item) => {
      const start = new Date(item.occurrence.startsAt).getTime();
      const isToday = calendarDateIn(new Date(item.occurrence.startsAt), zone) === today;
      const rank = !isToday ? 1 : item.occurrence.allDay || start >= nowMs ? 0 : 2;
      return { item, start, rank };
    })
    .sort((a, b) => a.rank - b.rank || a.start - b.start)
    .forEach(({ item }) => details.set(item, taskLines(item.list)));

  const entries = [
    ...organization.events.map((event) => ({
      at: new Date(event.startsAt).getTime(),
      lines: [
        `- ${describeWhen(event.startsAt, event.allDay, timezone)}${timing(event.startsAt, event.allDay)} — ${event.title}${idOfEvent(event)}`,
      ],
    })),
    ...organization.due.map((item) => {
      const { list, occurrence } = item;
      const detail = details.get(item) ?? [];
      return {
        at: new Date(occurrence.startsAt).getTime(),
        lines: [
          `- ${describeWhen(occurrence.startsAt, occurrence.allDay, timezone)}${timing(occurrence.startsAt, occurrence.allDay)} — ${list.title} (${describeListState(list, occurrence.doneAt !== null)})${idOfList(list)}`,
          ...detail,
        ],
      };
    }),
  ]
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_AGENDA_LINES);

  // Ce qui reste aujourd'hui, compté ici : « il est 16h » ne se règle pas en additionnant au jugé.
  const upcomingToday = organization.due.filter(
    ({ occurrence }) =>
      !occurrence.allDay &&
      occurrence.doneAt === null &&
      calendarDateIn(new Date(occurrence.startsAt), zone) === today &&
      new Date(occurrence.startsAt).getTime() >= nowMs,
  );
  // La fin de la journée, dite : sans elle le modèle ne sait pas conclure « c'est tout pour aujourd'hui ».
  const hourOf = (instant: Date): string =>
    new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: zone }).format(
      instant,
    );
  const upcomingMoments = [
    ...organization.events
      .filter(
        (event) =>
          !event.allDay &&
          calendarDateIn(new Date(event.startsAt), zone) === today &&
          new Date(event.startsAt).getTime() >= nowMs,
      )
      .map((event) => ({ at: new Date(event.startsAt), title: event.title })),
    ...upcomingToday.map(({ list, occurrence }) => ({
      at: new Date(occurrence.startsAt),
      title: list.title,
    })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
  const lastMoment = upcomingMoments[upcomingMoments.length - 1];
  const endOfDay = lastMoment
    ? `Dernier élément d'aujourd'hui : « ${lastMoment.title} » à ${hourOf(lastMoment.at)}. Après lui, il n'y a plus rien de prévu aujourd'hui : dis-le (« c'est tout pour aujourd'hui »).`
    : "Plus rien de prévu aujourd'hui à partir de maintenant : dis-le (« c'est tout pour aujourd'hui »).";

  const remainingTasks = upcomingToday.reduce(
    (sum, { list }) => sum + list.tasks.filter((task) => !task.done).length,
    0,
  );

  const open = organization.undated
    .map((list) => ({ list, todo: list.tasks.filter((task) => !task.done).length }))
    .filter(({ todo }) => todo > 0)
    .slice(0, MAX_UNDATED_LISTS);

  const lines: string[] = [];
  if (entries.length > 0) {
    lines.push(
      "",
      `Il est ${hourOf(now)} : c'est « maintenant ». Une heure dite plus haut dans la conversation`,
      "(« il est 16h ») est périmée.",
      "",
      `Agenda, d'aujourd'hui à ${AGENDA_WINDOW_DAYS} jours : rendez-vous et listes datées, séries`,
      "dépliées. Les lignes d'aujourd'hui disent si elles sont passées ou dans combien de temps.",
      "Rien n'est lu au-delà : ne conclus pas d'une semaine vide qu'il n'y a rien de prévu plus tard.",
      ...entries.flatMap((entry) => entry.lines),
      "",
      `Reste à faire aujourd'hui à partir de maintenant : ${remainingTasks} tâche${remainingTasks > 1 ? "s" : ""}`,
      `dans ${upcomingToday.length} liste${upcomingToday.length > 1 ? "s" : ""} (les lignes « passé » ne comptent pas). Recopie ce total, ne le recalcule pas.`,
      endOfDay,
    );
  }
  if (open.length > 0) {
    lines.push(
      "",
      "Listes sans date encore ouvertes : " +
        open
          .map(({ list, todo }) => `« ${list.title} » (${todo} à faire)${idOfList(list)}`)
          .join(" ; ") +
        ".",
    );
  }
  if (lines.length > 0) {
    lines.push(
      "",
      "Sers-toi de cet agenda et de ces listes pour répondre à « qu'est-ce que j'ai ? »,",
      "pour éviter de proposer un créneau déjà pris, et pour proposer où caser quelque",
      "chose. Ne les récite pas sans qu'on te le demande.",
      "Ne cite jamais une tâche, une liste ou un rendez-vous qui n'est pas écrit ci-dessus.",
      "Tes messages précédents dans cette conversation peuvent être faux ou périmés (autre heure,",
      "listes inventées) : pour l'heure, l'agenda et les tâches, ne reprends jamais un chiffre, une",
      "liste ou une tâche d'un message précédent. Seul ce contexte-ci fait foi.",
      "Quand une liste n'a que son titre et son nombre de tâches (hors aujourd'hui et demain),",
      "dis que tu n'as pas le détail de ses tâches plutôt que d'en inventer.",
    );
  }
  return lines;
}

/** Nom de la langue choisie, tel qu'on le dit en français dans la consigne. */
const LANGUAGE_NAMES_IN_FRENCH: Record<UserPreferences["language"], string> = {
  fr: "français",
  en: "anglais",
  es: "espagnol",
  de: "allemand",
  it: "italien",
  pt: "portugais",
};

/**
 * Langue des réponses : celle que l'utilisateur a choisie dans ses réglages.
 * Le français reste la valeur par défaut et la consigne d'origine.
 */
function answerLanguageLine(preferences: UserPreferences | null): string {
  const language = preferences?.language ?? "fr";
  if (language === "fr") return "Réponds de façon utile, directe et naturelle, en français.";

  return (
    `Réponds de façon utile, directe et naturelle, en ${LANGUAGE_NAMES_IN_FRENCH[language]} : ` +
    "c'est la langue choisie par l'utilisateur dans ses réglages, même si ses messages sont " +
    "écrits dans une autre — sauf s'il te demande explicitement d'en changer."
  );
}

/** Le canal parle aussi la langue choisie ; en français, rien à ajouter. */
function languageRuleForChannel(preferences: UserPreferences | null): string[] {
  return (preferences?.language ?? "fr") === "fr" ? [] : [answerLanguageLine(preferences)];
}

const VIEW_LABELS: Record<UserPreferences["calendarDefaultView"], string> = {
  day: "jour",
  week: "semaine",
  month: "mois",
  year: "année",
  todo: "Todo",
};

/**
 * Réglages actuels et règle d'usage de `suggest_update_settings`.
 *
 * Les réglages sont dits au modèle : sans eux il proposerait « passe en thème
 * sombre » à quelqu'un qui y est déjà. Le périmètre est borné ici comme dans le
 * schéma de la charge utile — le serveur écarte le reste de toute façon.
 */
function settingsRules(preferences: UserPreferences | null): string[] {
  const current = preferences
    ? [
        "",
        "Réglages actuels : " +
          [
            `thème ${preferences.theme}`,
            `couleur de l'assistant ${preferences.assistantColor}`,
            `taille du texte ${preferences.fontScale}`,
            `langue de l'assistant ${LANGUAGE_NAMES_IN_FRENCH[preferences.language]}`,
            `calendrier ouvert sur la vue ${VIEW_LABELS[preferences.calendarDefaultView]}`,
            `rappels dans le canal : ${preferences.remindInChannel ? "oui" : "non"}`,
            `rappels par e-mail : ${preferences.remindByEmail ? "oui" : "non"}`,
            `après-midi dès ${preferences.dayPartBounds.afternoonFrom} h, soir dès ${preferences.dayPartBounds.eveningFrom} h`,
            `point du matin à ${preferences.morningBriefHour} h`,
            `ville : ${preferences.city ?? "non renseignée"}`,
            `espacement des lignes de la conversation ${preferences.conversationSpacing}`,
            `espacement des lignes de la Todo ${preferences.todoSpacing}`,
            `bandeau ${preferences.flatBanner ? "neutre" : "coloré"}`,
            `modèle de langage ${preferences.llmModel ?? "celui du serveur"}`,
          ].join(" ; ") +
          ".",
      ]
    : [];

  return [
    ...current,
    "",
    "Quand l'utilisateur demande de changer un réglage de l'application — thème, couleur",
    "ou nom de l'assistant, vue d'ouverture du calendrier, rappels, heures de la journée,",
    "heure du point du matin, ville, taille du texte, espacement des lignes, bandeau,",
    "modèle de langage, voix (vitesse, lecture des réponses, parole à l'ouverture) —",
    "appelle `suggest_update_settings`. Ne l'appelle que sur demande explicite, jamais pour",
    "un réglage déjà tel quel. Le réglage s'applique tout de suite, sans carte : dis-le au",
    "présent (« Je passe l'application en thème sombre. »), sans demander confirmation.",
    "Quand la demande ne donne pas la valeur (« change la vitesse de la voix », « change le",
    "thème »), n'appelle pas l'outil : appelle `ask_question` avec les choix possibles comme",
    "réponses, puis applique celui que l'utilisateur touche. Pour tout autre réglage",
    "(capacités de l'assistant, compte), dis qu'il se règle dans les Réglages. Ne dis jamais",
    "que « cela se règle dans les Réglages » pour la voix ou le modèle.",
  ];
}

/** Vrai quand l'agenda ou le fil contient au moins une liste ou une tâche pas encore faite. */
function canCheckTasks(
  organization: Organization | null,
  threadLists: TaskListWithTasks[],
): boolean {
  const open = (list: TaskListWithTasks): boolean => list.doneAt === null;
  return (
    (organization?.due.some(({ occurrence }) => occurrence.doneAt === null) ?? false) ||
    (organization?.undated.some(open) ?? false) ||
    threadLists.some(open)
  );
}

/**
 * L'appel `check_tasks` du modèle, traduit en une modification de lignes avec leurs identifiants :
 * le modèle dit quoi cocher, le serveur retrouve les tâches (même résolution que pour un ordre qu'il
 * lit lui-même). `null` quand rien ne correspond.
 */
function checkCallToUpdate(
  call: LlmToolCall,
  now: Date,
  timezone: string,
  todo: Housekeeping,
  bounds?: DayPartBounds,
): LlmToolCall | null {
  if (!todo.organization) return null;
  const input = call.input;
  const text = (key: string): string | undefined => {
    const value = input[key];
    return typeof value === "string" && value.trim() !== "" ? value : undefined;
  };
  const periods = ["morning", "afternoon", "evening", "today", "yesterday", "before_now"] as const;
  const period = periods.find((candidate) => candidate === input["period"]);
  const request: CheckRequest = {
    ...(period ? { period } : {}),
    ...(text("list") ? { list: text("list") as string } : {}),
    ...(text("task") ? { task: text("task") as string } : {}),
  };
  const order = resolveCheckRequest(
    request,
    now,
    timezone,
    targetsOf(todo.organization, todo.lists),
    bounds,
  );
  const first = order?.type === "check" ? order.lists[0] : undefined;
  if (order?.type !== "check" || !first) return null;
  return {
    id: call.id,
    name: SUGGEST_UPDATE_TASK_ITEMS.name,
    input: {
      message: order.message,
      listId: first.listId,
      items: order.lists.flatMap((list) =>
        list.taskIds.map((taskId) => ({ taskId, listId: list.listId, done: true })),
      ),
      completions: order.lists
        .filter((list) => list.wholeList)
        .map((list) => ({ listId: list.listId })),
    },
  };
}

/** Vrai quand l'agenda de la consigne contient de quoi désigner un élément par son identifiant. */
function canDesignate(organization: Organization | null): boolean {
  if (!organization) return false;
  return (
    organization.events.some((event) => event.space === null) ||
    organization.due.length > 0 ||
    organization.undated.length > 0
  );
}

function canEditOrganization(tools: LlmTool[]): boolean {
  return (
    ORGANIZATION_TOOLS.some((tool) => tools.includes(tool)) ||
    tools.includes(SUGGEST_TASK_LIST_DUE_DATE)
  );
}

/**
 * Consignes de modification de l'agenda : l'identifiant vient de l'agenda
 * ci-dessus, et rien n'est jamais présenté comme fait (§12.1).
 */
const ORGANIZATION_RULES = [
  "",
  "Pour déplacer ou renommer un rendez-vous de l'agenda ci-dessus, appelle",
  "`suggest_update_event` ; pour décaler une liste, `suggest_task_list_due_date` ;",
  "pour supprimer un rendez-vous ou une liste, `suggest_delete_item`. Recopie",
  "l'identifiant et le titre depuis la ligne concernée, caractère pour caractère.",
  "Ces gestes ne se font que sur demande explicite : ne déplace et ne supprime",
  "jamais de ta propre initiative, même pour libérer un créneau — propose alors",
  "seulement, en phrase, et laisse l'utilisateur le demander. Une série se",
  "modifie ou se supprime en entier. Ne dis jamais que c'est fait : demande.",
];

/** « liste de tâches, 3 à faire », « liste d'achats, faite ». */
function describeListState(list: TaskListWithTasks, done: boolean): string {
  const nature = list.kind === "shopping" ? "liste d'achats" : "liste de tâches";
  if (done) return `${nature}, faite`;
  const todo = list.tasks.filter((task) => !task.done).length;
  return list.tasks.length === 0 ? nature : `${nature}, ${todo} à faire`;
}

/** Date seule pour une journée entière, date et heure locale sinon. */
function describeWhen(startsAt: string, allDay: boolean, timezone: string): string {
  const start = new Date(startsAt);
  return allDay
    ? `${formatInstant(start, timezone, "date")} (journée entière)`
    : formatInstant(start, timezone);
}

/**
 * Propositions déjà faites sur ce fil, et ce qu'elles sont devenues (§12.1).
 *
 * Sans elles le modèle ne relit que sa propre prose : rien ne l'empêche de
 * reformuler au tour suivant une proposition que l'utilisateur vient d'écarter,
 * ce qui est l'inverse du « suggestif et non intrusif ».
 */
function describeDecisions(suggestions: Suggestion[]): string[] {
  const recent = suggestions.slice(-RECENT_DECISIONS);
  if (recent.length === 0) return [];

  return [
    "",
    "Propositions que tu as déjà faites sur ce fil :",
    ...recent.map((suggestion) => `- « ${suggestion.message} » → ${outcome(suggestion.status)}`),
    // L'accepté était absent de cette phrase : le modèle reproposait donc à
    // l'identique ce qui venait d'être créé.
    "Ne repropose pas de toi-même ce qui a été accepté, ni ce qui a été écarté, ni ce qui",
    "attend encore une réponse — sauf pour corriger, à la demande de l'utilisateur, des",
    "todolistes qui attendent encore.",
    // Yann, 17 décembre : « pose-moi une tâche demain à 10h : test » refusé quatre fois de suite
    // (« Je n'ai pas réussi à préparer la proposition ») parce que la même tâche, acceptée puis
    // supprimée, figurait dans cette liste.
    "Mais quand l'utilisateur redemande lui-même la chose dans son dernier message, propose-la",
    "à nouveau : ce qui a été accepté a pu être supprimé depuis, et sa demande l'emporte.",
    // Retour de Yann, 5 décembre : « oui » tapé dans le fil, et le modèle écrivait « tâche ajoutée ».
    "Quand une proposition attend encore une réponse et que l'utilisateur dit « oui »",
    "dans le fil, elle n'est PAS faite : ne dis jamais qu'elle est ajoutée ou notée.",
    "Rappelle-lui, en une phrase, de toucher le bouton de la carte pour l'enregistrer.",
    // Une proposition écartée n'a rien créé : l'annoncer « créée » était faux.
    "Une proposition écartée n'a rien créé : ne dis jamais qu'elle existe ou qu'elle est faite.",
  ];
}

/**
 * Todolistes du fil, telles que le modèle doit les lire.
 *
 * Le contenu est repris ligne à ligne, pas résumé : c'est ce qui lui permet de
 * ne pas proposer une deuxième fois ce qui est déjà dans la liste. Le retrait
 * marque les sous-tâches, comme dans l'éditeur.
 *
 * L'échéance actuelle est incluse pour que « décale-la de 3 jours » se calcule
 * depuis la date de la liste, pas depuis aujourd'hui.
 */
function describeTaskLists(lists: TaskListWithTasks[]): string[] {
  return lists.map((list) => {
    const nature = list.kind === "shopping" ? "achats" : "tâches";
    const due = list.dueAt === null ? "sans échéance" : `échéance ${list.dueAt}`;
    const content =
      list.tasks.length === 0
        ? "vide"
        : list.tasks
            .map((task) => {
              const state = task.done ? "faite" : "à faire";
              const nested = task.parentId === null ? "" : "> ";
              const dueOn = task.dueOn === null ? "" : `, pour le ${task.dueOn}`;
              return `${nested}identifiant ${task.id} : ${task.title} (${state}${dueOn})`;
            })
            .join(" ; ");

    return `- « ${list.title} » (identifiant ${list.id}, ${nature}, ${due}) : ${content}`;
  });
}

function outcome(status: Suggestion["status"]): string {
  switch (status) {
    case "pending":
      return "en attente de réponse";
    case "accepted":
      return "acceptée";
    case "dismissed":
      return "écartée par l'utilisateur";
    case "expired":
      return "remplacée par une version corrigée";
  }
}

/**
 * Question à réponses proposées portée par les appels d'outils du tour.
 *
 * Appliquée directement plutôt que transformée en suggestion : rien n'est
 * écrit dans les données de l'utilisateur, on donne seulement une forme à une
 * question que le modèle poserait de toute façon (§12.1).
 *
 * Un appel inexploitable est abandonné et la réponse reste affichée en texte :
 * une carte de choix vide serait pire qu'une question posée à l'écrit.
 */
function readQuestion(toolCalls: LlmToolCall[]): AskedQuestion | null {
  const call = toolCalls.find((toolCall) => toolCall.name === ASK_QUESTION.name);
  if (!call) return null;

  const asked = askedQuestionSchema.safeParse(call.input);
  if (!asked.success) {
    logger.warn(SCOPE, "Appel `ask_question` inexploitable : réponses proposées ignorées.");
    return null;
  }

  return asked.data;
}

/** Ce que l'assistant sait déjà de l'utilisateur, s'il sait quelque chose (§13.4.2). */
function describeMemory(memory: string | null): string[] {
  if (!memory) return [];

  return [
    "",
    "Ce que tu sais de l'utilisateur, appris lors de vos échanges précédents.",
    "Utilise-le pour ajuster tes réponses, sans le lui réciter ni t'en vanter :",
    memory,
  ];
}

/**
 * Quand proposer de retenir quelque chose de l'utilisateur.
 *
 * Réservé à ce qui dure : un goût, une routine, une contrainte. Une seule
 * proposition à la fois, formulée en question — rien n'est retenu avant le
 * geste de l'utilisateur (§12.1).
 */
const MEMORY_RULES = [
  "",
  "Quand l'utilisateur laisse voir un goût, une routine ou une contrainte qui durent",
  "(« je cours le mardi matin », « je déteste les réunions le lundi »), appelle",
  "`suggest_memory` pour proposer de le retenir. L'outil ne retient rien : il affiche",
  "une proposition que l'utilisateur accepte ou ignore. Ne dis donc jamais que c'est",
  "retenu, demande. Pas pour une information ponctuelle, ni pour une autre personne,",
  "ni pour un secret (mot de passe, code, numéro de carte ou de compte). Une chose à la fois.",
];

/** Les outils du jeu dont la capacité reste active dans les réglages (A.10). */
function allowed(tools: LlmTool[], scope: AssistantScope): LlmTool[] {
  return tools.filter((tool) => isAllowedByScope(tool.name, scope));
}

/** Une proposition de ce type attend-elle encore une réponse de l'utilisateur ? */
/**
 * La carte en attente la plus récente : celle que l'utilisateur a sous les yeux, en pied de fil. Les
 * créneaux à bloquer (`schedule_task`) ne s'affichent plus (la liste datée est déjà au calendrier) et
 * ne se valident donc pas à l'aveugle.
 */
function latestPendingCard(suggestions: Suggestion[]): Suggestion | null {
  const pending = suggestions.filter(
    (suggestion) => suggestion.status === "pending" && suggestion.kind !== "schedule_task",
  );
  return pending.reduce<Suggestion | null>(
    (latest, current) =>
      latest === null || current.createdAt > latest.createdAt ? current : latest,
    null,
  );
}

function isPending(suggestions: Suggestion[], kind: Suggestion["kind"]): boolean {
  return suggestions.some(
    (suggestion) => suggestion.status === "pending" && suggestion.kind === kind,
  );
}

/** Un fuseau illisible retombe sur le défaut : le tour garde son agenda plutôt que d'échouer. */
function usableTimezone(timezone: string): string {
  try {
    new Intl.DateTimeFormat("fr-FR", { timeZone: timezone });
    return timezone;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

/**
 * Fenêtre d'agenda remise au modèle : du début de la journée d'aujourd'hui à `AGENDA_WINDOW_DAYS`
 * jours d'ici. Elle commence à minuit et non à l'instant : sans ce qui est déjà passé, « que me
 * reste-t-il ? » ne se distingue pas de « qu'ai-je ? », et le modèle ne sait pas ce qui a eu lieu.
 */
function agendaWindow(now: Date, timezone: string): CalendarRange {
  const zone = usableTimezone(timezone);
  const startOfDay = fromWall(
    Math.floor(toWall(now, zone).getTime() / 86_400_000) * 86_400_000,
    zone,
  );
  const to = new Date(now.getTime() + AGENDA_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  return { from: startOfDay.toISOString(), to: to.toISOString() };
}

/**
 * Rangement actuel d'une conversation déjà classée, tel que lu dans la consigne.
 *
 * Sans cette phrase, le modèle qui reçoit à nouveau `suggest_folders` — parce
 * que l'utilisateur demande de le changer — ne saurait pas ce qu'il modifie :
 * l'appel remplace le rangement entier, encore faut-il connaître celui qu'il
 * remplace pour décider quoi garder.
 */
function describeCurrentFiling(currentFolderIds: string[], tree: FolderTreeNode[]): string {
  const known = flattenWithPath(tree);
  const paths = currentFolderIds.flatMap((id) => {
    const folder = known.find((candidate) => candidate.id === id);
    return folder ? [folder.path] : [];
  });

  return paths.length > 0
    ? `Elle est déjà rangée dans ${paths.join(", ")}.`
    : "Elle est déjà rangée, dans un dossier qui n'apparaît plus dans son arborescence actuelle.";
}

/**
 * Arborescence mise à plat, un dossier par ligne, chemin complet et identifiant.
 *
 * Récursif : l'arborescence descend jusqu'à `MAX_FOLDER_DEPTH` niveaux, et un
 * dossier absent de cette liste est un dossier que le modèle ne peut pas
 * réutiliser — il en rouvrirait un homonyme.
 */
function describeFolders(folders: FolderTreeNode[], path = ""): string[] {
  return folders.flatMap((folder) => {
    const label = path ? `${path} > ${folder.name}` : folder.name;
    return [`- ${label} (${folder.id})`, ...describeFolders(folder.children, label)];
  });
}

/** Les outils dont l'appel annonce une proposition à poser dans la Todo. */
const PROPOSING_TOOL_NAMES = new Set([
  SUGGEST_TASK_LIST.name,
  SUGGEST_TASK_LIST_ITEMS.name,
  SUGGEST_EVENTS.name,
  SUGGEST_RECURRING_EVENT.name,
  // Supprimer, déplacer, cocher : le volet « Calendrier – Todo » s'ouvre aussi, sur le jour visé.
  SUGGEST_DELETE_ITEM.name,
  SUGGEST_UPDATE_EVENT.name,
  CHECK_TASKS.name,
  SUGGEST_TASK_LIST_DUE_DATE.name,
  SUGGEST_UPDATE_TASK_ITEMS.name,
]);

/**
 * Ce que Jean-Claude sait de l'utilisateur : la mémoire de l'accueil, puis ce qu'il a accepté
 * de lui faire retenir depuis. `null` quand il n'y a rien.
 */
function joinKnownAbout(onboarding: string | null, items: readonly string[]): string | null {
  if (items.length === 0) return onboarding;
  return [onboarding, ...items.map((item) => `- ${item}`)]
    .filter((part): part is string => part !== null && part !== "")
    .join("\n");
}

/** Une ligne de journal par tour : où part le temps, et la taille de la consigne. */
function describeTiming(
  timing: { start: number; firstText: number; proposing: number; inputTokens: number },
  end: number,
): string {
  const since = (instant: number) =>
    instant === 0 ? "—" : `${((instant - timing.start) / 1000).toFixed(1)} s`;
  return (
    `Tour : premier mot ${since(timing.firstText)}, proposition ${since(timing.proposing)}, ` +
    `fin ${since(end)}, consigne ${timing.inputTokens} jetons.`
  );
}

/**
 * Les lignes et le jour de l'utilisateur, recopiés par le serveur dans la liste
 * proposée. Yann, 2 décembre : dix lignes « PATRICK : … » collées, « demain 10h » —
 * le modèle avait retiré « PATRICK : » de quatre lignes, gardé les tirets, et posé la
 * liste au surlendemain. La consigne ne suffisait pas : le serveur recopie.
 *
 * Lignes : quand le message porte au moins deux lignes à puces (« - », « * », « • »,
 * « 1. », cases « [ ] »), chaque ligne proposée qui leur ressemble (mêmes mots pour
 * moitié au moins) est remplacée par la ligne de l'utilisateur, telle quelle. Une
 * seule liste au même nombre de lignes : remplacées dans l'ordre.
 *
 * Jour : quand le message ne nomme qu'un jour (« demain », « après-demain », « jeudi »,
 * « jeudi prochain »), il remplace le jour calculé par le modèle, à la même heure.
 */
export function withUserWording(
  toolCall: LlmToolCall,
  userText: string | { lines: string; day: string },
  now: Date,
  timezone: string,
): LlmToolCall {
  const source = typeof userText === "string" ? { lines: userText, day: userText } : userText;
  if (toolCall.name !== SUGGEST_TASK_LIST.name) return toolCall;
  if (source.lines.trim() === "" && source.day.trim() === "") return toolCall;
  const lists = toolCall.input["lists"];
  if (!Array.isArray(lists)) return toolCall;

  const lines = bulletLines(source.lines);
  const day = singleNamedDay(source.day, now, timezone);
  const inOrder = lists.length === 1 && itemsOf(lists[0]).length === lines.length;

  const rewritten = lists.map((entry: unknown) => {
    if (typeof entry !== "object" || entry === null) return entry;
    const record = { ...(entry as Record<string, unknown>) };

    if (lines.length >= 2) {
      record["items"] = itemsOf(entry).map((item, index) => {
        const title = typeof item["title"] === "string" ? item["title"] : "";
        const exact = inOrder ? lines[index] : closestLine(title, lines);
        return exact ? { ...item, title: exact } : item;
      });
    }
    if (day !== null && typeof record["dueAt"] === "string") {
      record["dueAt"] = sameWallTimeOn(record["dueAt"], day, timezone);
    }
    return record;
  });

  return { ...toolCall, input: { ...toolCall.input, lists: rewritten } };
}

function itemsOf(entry: unknown): Record<string, unknown>[] {
  if (typeof entry !== "object" || entry === null || !("items" in entry)) return [];
  const items = entry.items;
  return Array.isArray(items)
    ? items.filter(
        (item): item is Record<string, unknown> => typeof item === "object" && item !== null,
      )
    : [];
}

/** Les lignes à puces du message, sans la puce, la case ni le gras. */
function bulletLines(text: string): string[] {
  return text.split(/\r?\n/).flatMap((line) => {
    const match = /^\s*(?:[-*•–]|\d+[.)])\s+(?:\[[ xX]?\]\s*)?(.+)$/.exec(line);
    // Seul le gras « **mot** » est de la mise en forme ; « ***** » en fin de ligne est
    // une convention de l'utilisateur et se garde (Yann, 2 décembre).
    const content = match?.[1]?.replace(/\*\*([^*]+)\*\*/g, "$1").trim();
    return content ? [content] : [];
  });
}

/** La ligne de l'utilisateur la plus proche, si elle partage au moins la moitié des mots. */
function closestLine(title: string, lines: string[]): string | undefined {
  const words = wordSet(title);
  if (words.size === 0) return undefined;
  let best: { line: string; score: number } | undefined;
  for (const line of lines) {
    const other = wordSet(line);
    const shared = [...words].filter((word) => other.has(word)).length;
    const score = shared / Math.max(words.size, 1);
    if (!best || score > best.score) best = { line, score };
  }
  return best && best.score >= 0.5 ? best.line : undefined;
}

function wordSet(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length > 1),
  );
}

/** Le seul jour nommé dans le message, résolu ; `null` s'il n'y en a aucun ou plusieurs. */
function singleNamedDay(text: string, now: Date, timezone: string): string | null {
  const normalized = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/-/g, " ");
  const found = new Set(
    [
      ...normalized.matchAll(
        /\b(apres demain|demain|(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)(?: prochain)?)\b/g,
      ),
    ].map((match) => match[1] ?? ""),
  );
  // « après-demain » contient « demain » : seul le plus long compte.
  if (found.has("apres demain")) found.delete("demain");
  if (found.size !== 1) return null;
  const [expression] = [...found];
  return expression
    ? parseRelativeDateFr(expression.replace("apres", "après"), now, timezone)
    : null;
}

/** La même heure murale que `iso`, posée sur le jour `day`. */
function sameWallTimeOn(iso: string, day: string, timezone: string): string {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return iso;
  const wall = toWall(instant, timezone);
  return withWallTime(day, { hours: wall.getUTCHours(), minutes: wall.getUTCMinutes() }, timezone);
}
