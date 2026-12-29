import { DEFAULT_CONVERSATION_TITLE, VISION_FALLBACK_MODEL } from "@jc/domain";
import type {
  AssistantScope,
  CalendarEvent,
  Conversation,
  Folder,
  Message,
  MessageStreamEvent,
  Suggestion,
  Task,
  TaskListWithTasks,
  UserPreferences,
} from "@jc/domain";
import type { LlmCompletionRequest, LlmProvider, LlmToolCall } from "../../core/llm/llm.port.js";
import { PENDING_REMINDER } from "./conversation-claims.js";
import { TITLE_INSTRUCTION } from "./conversation-title.js";
import type {
  AttachmentRecord,
  IAttachmentRepository,
} from "../attachment/attachment.repository.interface.js";
import type { ICalendarRepository } from "../calendar/calendar.repository.interface.js";
import { CalendarService } from "../calendar/calendar.service.js";
import type { IFolderRepository } from "../folder/folder.repository.interface.js";
import { FolderService } from "../folder/folder.service.js";
import type { ISuggestionRepository } from "../suggestion/suggestion.repository.interface.js";
import { SuggestionService } from "../suggestion/suggestion.service.js";
import type { ITaskRepository } from "../task/task.repository.interface.js";
import { TaskService } from "../task/task.service.js";
import type { IMemoryRepository } from "../memory/memory.repository.interface.js";
import type { IUserRepository, ProfileRecord } from "../user/user.repository.interface.js";
import {
  ConversationService,
  type AgreementHandler,
  foldTaskListIntoRecurringEvent,
  splitEventsOneByOne,
  withUserWording,
} from "./conversation.service.js";
import type { InvitationAnnouncer } from "./invitation-announcement.js";
import type { IConversationRepository } from "./conversation.repository.interface.js";
import type { IWorkspaceEventRepository } from "../workspace-event/workspace-event.repository.interface.js";
import { WorkspaceEventService } from "../workspace-event/workspace-event.service.js";

const IDLE_WORKSPACE_EVENTS: IWorkspaceEventRepository = {
  findSpace: jest.fn().mockResolvedValue(null),
  findById: jest.fn().mockResolvedValue(null),
  findInRange: jest.fn().mockResolvedValue([]),
  create: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  findAuthor: jest.fn(),
  appendSystemMessage: jest.fn(),
};

const TOKEN = "access-token";
const USER = "user-1";

function makeConversation(overrides: Partial<Conversation> = {}): Conversation {
  return {
    id: "conv-1",
    kind: "chat",
    title: "Travaux de jardin",
    folderIds: [],
    archivedAt: null,
    lastMessageAt: null,
    createdAt: "2026-08-31T08:00:00.000Z",
    updatedAt: "2026-08-31T08:00:00.000Z",
    unreadCount: 0,
    hasPendingQuestion: false,
    ...overrides,
  };
}

function makeMessage(
  overrides: Partial<Message> & Pick<Message, "id" | "role" | "content">,
): Message {
  return {
    conversationId: "conv-1",
    inputMode: "text",
    attachments: [],
    provider: null,
    model: null,
    choices: null,
    question: null,
    redirectTitle: null,
    redirectAcceptedAt: null,
    createdAt: "2026-08-31T08:00:00.000Z",
    ...overrides,
  };
}

/** Fil vide — l'état d'un canal permanent qui n'a encore rien reçu (§6.3). */
function emptyThread() {
  return jest.fn().mockResolvedValue({ items: [], nextCursor: null });
}

function makeRepository(overrides: Partial<IConversationRepository> = {}): IConversationRepository {
  return {
    findAll: jest.fn().mockResolvedValue({ items: [], nextCursor: null }),
    findById: jest.fn().mockResolvedValue(makeConversation()),
    findAssistantChannel: jest.fn().mockResolvedValue(null),
    create: jest.fn().mockResolvedValue(makeConversation()),
    update: jest.fn().mockResolvedValue(makeConversation()),
    delete: jest.fn().mockResolvedValue(undefined),
    markRead: jest.fn().mockResolvedValue(makeConversation()),
    setFolders: jest.fn().mockResolvedValue([]),
    // Le fil tel que le serveur le relit après avoir écrit la demande : la
    // génération part toujours d'au moins un message, jamais du vide.
    listMessages: jest.fn().mockResolvedValue({
      items: [makeMessage({ id: "msg-user", role: "user", content: "Bonjour" })],
      nextCursor: null,
    }),
    appendMessage: jest
      .fn()
      .mockImplementation((_id, _user, message: { role: Message["role"]; content: string }) =>
        Promise.resolve(makeMessage({ id: `msg-${message.role}`, ...message })),
      ),
    findMessage: jest.fn().mockResolvedValue(null),
    updateMessageContent: jest
      .fn()
      .mockImplementation((id: string, content: string) =>
        Promise.resolve(makeMessage({ id, role: "user", content })),
      ),
    deleteMessage: jest.fn().mockResolvedValue(undefined),
    deleteMessagesAfter: jest.fn().mockResolvedValue(undefined),
    acceptRedirect: jest.fn().mockImplementation((id: string) =>
      Promise.resolve(
        makeMessage({
          id,
          role: "assistant",
          content: "Ce sujet mérite une conversation dédiée. On y bascule ?",
          redirectTitle: "Itinéraire en Bretagne",
          redirectAcceptedAt: "2026-09-02T10:00:00.000Z",
        }),
      ),
    ),
    ...overrides,
  };
}

/**
 * Moteur qui rend `chunks` de texte, puis ses éventuels appels d'outils, puis
 * clôt par un `done` — dans cet ordre, comme le fait l'adaptateur réel.
 */
function makeLlm(
  chunks: string[] = ["Voici ", "ce que je propose."],
  toolCalls: LlmToolCall[] = [],
): LlmProvider {
  const stream = jest.fn(() =>
    (async function* () {
      let text = "";
      for (const chunk of chunks) {
        text += chunk;
        yield { type: "text" as const, text: chunk };
      }
      // Comme le Gateway : le début de l'appel est annoncé avant l'appel complet.
      for (const toolCall of toolCalls) {
        yield { type: "tool_call_start" as const, name: toolCall.name };
      }
      for (const toolCall of toolCalls) {
        yield { type: "tool_call" as const, toolCall };
      }
      yield {
        type: "done" as const,
        response: {
          text,
          toolCalls,
          provider: "anthropic",
          model: "claude-opus-5",
          usage: { inputTokens: 12, outputTokens: 34 },
        },
      };
    })(),
  );

  return {
    name: "gateway",
    model: "anthropic/claude-sonnet-5",
    isSovereign: false,
    stream,
  };
}

/**
 * Moteur dont chaque appel rend le tour suivant de `turns` — le dernier se
 * répète ensuite.
 *
 * Nécessaire au rattrapage : le premier tour peut n'être qu'un appel d'outil,
 * le second doit alors écrire la réponse. `makeLlm` rejoue au contraire les
 * mêmes fragments à chaque appel.
 */
function makeLlmTurns(
  turns: { chunks?: string[]; toolCalls?: LlmToolCall[]; fails?: boolean }[],
): LlmProvider {
  let index = 0;

  const stream = jest.fn(() => {
    const turn = turns[Math.min(index, turns.length - 1)] ?? {};
    index += 1;

    return (async function* () {
      if (turn.fails) throw new Error("moteur indisponible");

      const chunks = turn.chunks ?? [];
      const toolCalls = turn.toolCalls ?? [];
      let text = "";

      for (const chunk of chunks) {
        text += chunk;
        yield { type: "text" as const, text: chunk };
      }
      for (const toolCall of toolCalls) {
        yield { type: "tool_call" as const, toolCall };
      }
      yield {
        type: "done" as const,
        response: {
          text,
          toolCalls,
          provider: "anthropic",
          model: "claude-opus-5",
          usage: { inputTokens: 12, outputTokens: 34 },
        },
      };
    })();
  });

  return { name: "gateway", model: "anthropic/claude-sonnet-5", isSovereign: false, stream };
}

function makeSuggestion(overrides: Partial<Suggestion> = {}): Suggestion {
  return {
    id: "sug-1",
    kind: "create_project_folders",
    status: "pending",
    conversationId: "conv-1",
    message: "Je te crée un dossier Jardin ?",
    payload: {},
    createdAt: "2026-09-01T08:00:00.000Z",
    resolvedAt: null,
    ...overrides,
  };
}

function makeSuggestionRepository(
  overrides: Partial<ISuggestionRepository> = {},
): ISuggestionRepository {
  const suggestion = makeSuggestion();

  return {
    create: jest.fn().mockResolvedValue(suggestion),
    findById: jest.fn().mockResolvedValue(suggestion),
    listPending: jest.fn().mockResolvedValue([]),
    listForConversation: jest.fn().mockResolvedValue([]),
    markResolved: jest.fn().mockResolvedValue(suggestion),
    ...overrides,
  };
}

/**
 * Service sous test, avec des doubles par défaut.
 *
 * Passer par une fabrique plutôt que d'appeler le constructeur : une
 * dépendance de plus ne rouvre alors pas chacun des tests du fichier.
 */
function makeFolder(overrides: Partial<Folder> & Pick<Folder, "id" | "name">): Folder {
  return {
    parentId: null,
    category: null,
    purpose: "generic",
    color: null,
    position: 0,
    createdByAssistant: false,
    workspaceId: null,
    createdAt: "2026-09-01T08:00:00.000Z",
    updatedAt: "2026-09-01T08:00:00.000Z",
    ...overrides,
  };
}

function makeFolderRepository(folders: Folder[] = []): IFolderRepository {
  return {
    findAll: jest.fn().mockResolvedValue(folders),
    findById: jest.fn().mockResolvedValue(null),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn().mockResolvedValue(undefined),
    countConversations: jest.fn().mockResolvedValue(new Map<string, number>()),
  };
}

function makeEvent(
  overrides: Partial<CalendarEvent> & Pick<CalendarEvent, "title">,
): CalendarEvent {
  return {
    id: "evt-1",
    notes: null,
    startsAt: "2026-09-03T16:00:00.000Z",
    endsAt: null,
    allDay: false,
    rrule: null,
    reminderMinutesBefore: null,
    folderId: null,
    conversationId: null,
    createdByAssistant: false,
    createdAt: "2026-09-01T08:00:00.000Z",
    updatedAt: "2026-09-01T08:00:00.000Z",
    ...overrides,
  };
}

function makeCalendarRepository(events: CalendarEvent[] = []): ICalendarRepository {
  return {
    findInRange: jest.fn().mockResolvedValue(events),
    findById: jest.fn().mockResolvedValue(null),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn().mockResolvedValue(undefined),
  };
}

function makePreferences(
  overrides: Partial<UserPreferences> = {},
  scope: Partial<AssistantScope> = {},
): UserPreferences {
  return {
    assistantName: "Jean-Claude",
    assistantColor: "#6366F1",
    theme: "system",
    flatBanner: false,
    dayPartBounds: { afternoonFrom: 12, eveningFrom: 19 },
    remindInChannel: true,
    remindByEmail: true,
    calendarDefaultView: "todo",
    fontScale: "normal",
    conversationSpacing: "normal",
    todoSpacing: "normal",
    morningBriefHour: 8,
    city: null,
    language: "fr",
    timezone: "Europe/Paris",
    llmModel: null,
    ...overrides,
    scope: {
      morningReminders: true,
      afternoonBrief: false,
      eveningBrief: false,
      folderOrganization: true,
      structureSuggestions: true,
      proactiveTaskDetection: true,
      proactiveScheduling: true,
      learnsPreferences: true,
      readsAgenda: true,
      adjustsSettings: true,
      ...scope,
    },
  };
}

/**
 * Profil dont toutes les capacités du périmètre restent actives (A.10), et
 * dont l'accueil est déjà fait — c'est l'état d'un compte ordinaire, celui que
 * décrivent la plupart des tests. Ceux qui portent sur l'accueil (§6.3) le
 * remettent explicitement à `null`.
 */
function makeUserRepository(
  scope: Partial<AssistantScope> = {},
  record: Partial<ProfileRecord> = {},
): IUserRepository {
  const profile: ProfileRecord = {
    id: USER,
    displayName: "Clarisse",
    memory: null,
    onboardingCompletedAt: "2026-08-31T09:00:00.000Z",
    isAdmin: false,
    createdAt: "2026-08-31T08:00:00.000Z",
    preferences: makePreferences({}, scope),
    ...record,
  };

  return {
    findById: jest.fn().mockResolvedValue(profile),
    update: jest.fn().mockResolvedValue(profile),
    completeOnboarding: jest.fn().mockResolvedValue(profile),
    deleteAccount: jest.fn().mockResolvedValue(undefined),
  };
}

/**
 * Todolistes du fil, telles que la consigne les lira.
 *
 * Seule `findByConversation` est appelée depuis le tour de dialogue : le reste
 * de l'interface ne sert qu'à satisfaire le type.
 */
function makeTaskRepository(lists: TaskListWithTasks[] = []): ITaskRepository {
  return {
    findAll: jest.fn().mockResolvedValue({ items: lists, nextCursor: null }),
    findById: jest.fn().mockResolvedValue(null),
    findByConversation: jest.fn().mockResolvedValue(lists),
    findByEventId: jest.fn().mockResolvedValue(null),
    createList: jest.fn(),
    updateList: jest.fn(),
    deleteList: jest.fn(),
    createTask: jest.fn(),
    updateTask: jest.fn(),
    deleteTask: jest.fn(),
    findOccurrences: jest.fn().mockResolvedValue([]),
    upsertOccurrence: jest.fn().mockResolvedValue(undefined),
    replaceTasks: jest.fn(),
  };
}

function makeAttachment(overrides: Partial<AttachmentRecord> = {}): AttachmentRecord {
  return {
    id: "att-1",
    messageId: null,
    userId: "user-1",
    workspaceId: null,
    deletedAt: null,
    url: "https://storage.example/att-1.png",
    fileName: "photo.png",
    mimeType: "image/png",
    byteSize: 1024,
    extractedText: null,
    createdAt: "2026-09-09T08:00:00.000Z",
    ...overrides,
  };
}

function makeAttachmentRepository(
  overrides: Partial<IAttachmentRepository> = {},
): IAttachmentRepository {
  return {
    create: jest.fn(),
    findById: jest.fn().mockResolvedValue(null),
    findByIds: jest.fn().mockResolvedValue([]),
    linkToMessage: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn().mockResolvedValue(undefined),
    softDelete: jest.fn().mockResolvedValue(undefined),
    findWorkspaceRole: jest.fn().mockResolvedValue(null),
    findWorkspaceFiles: jest.fn().mockResolvedValue({ items: [], nextCursor: null }),
    findWorkspaceFolders: jest.fn().mockResolvedValue([]),
    ...overrides,
  };
}

function makeTaskListItem(overrides: Partial<Task> = {}): Task {
  return {
    id: "task-1",
    listId: "11111111-1111-4111-8111-111111111111",
    title: "Pain",
    notes: null,
    done: false,
    completedAt: null,
    parentId: null,
    dueOn: null,
    position: 0,
    gapBefore: 0,
    createdAt: "2026-09-03T08:00:00.000Z",
    updatedAt: "2026-09-03T08:00:00.000Z",
    ...overrides,
  };
}

function makeTaskList(overrides: Partial<TaskListWithTasks> = {}): TaskListWithTasks {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    title: "Courses de samedi",
    kind: "shopping",
    dueAt: null,
    dueAllDay: null,
    endsAt: null,
    rrule: null,
    reminderMinutesBefore: null,
    doneAt: null,
    notes: null,
    eventId: null,
    conversationId: "conv-1",
    folderId: null,
    createdByAssistant: true,
    createdAt: "2026-09-03T08:00:00.000Z",
    updatedAt: "2026-09-03T08:00:00.000Z",
    tasks: [],
    ...overrides,
  };
}

function makeService(
  repo: IConversationRepository = makeRepository(),
  llm: LlmProvider = makeLlm(),
  suggestions: ISuggestionRepository = makeSuggestionRepository(),
  folders: IFolderRepository = makeFolderRepository(),
  users: IUserRepository = makeUserRepository(),
  calendar: ICalendarRepository = makeCalendarRepository(),
  tasks: ITaskRepository = makeTaskRepository(),
  attachments: IAttachmentRepository = makeAttachmentRepository(),
  memories?: IMemoryRepository,
  // Les tests existants éprouvent le rangement, mis de côté en production.
  proposeFolders = true,
  invitations?: InvitationAnnouncer,
  agree?: AgreementHandler,
  mailAccounts?: ConstructorParameters<typeof ConversationService>[12],
): ConversationService {
  return new ConversationService(
    repo,
    llm,
    new SuggestionService(suggestions),
    new FolderService(folders),
    users,
    new CalendarService(calendar, tasks, new WorkspaceEventService(IDLE_WORKSPACE_EVENTS), users),
    new TaskService(tasks, calendar, users),
    attachments,
    memories,
    proposeFolders,
    invitations,
    agree,
    mailAccounts,
  );
}

/** Requête effectivement transmise au moteur IA lors du dernier appel. */
function lastRequest(llm: LlmProvider): LlmCompletionRequest {
  const stream = llm.stream as jest.Mock;
  return stream.mock.calls[0]?.[0] as LlmCompletionRequest;
}

/** Requête transmise au moteur lors de l'appel de rang `index`, à partir de 0. */
function requestAt(llm: LlmProvider, index: number): LlmCompletionRequest {
  const stream = llm.stream as jest.Mock;
  return stream.mock.calls[index]?.[0] as LlmCompletionRequest;
}

/** Nombre d'appels réellement passés au moteur pendant le tour. */
function callCount(llm: LlmProvider): number {
  return (llm.stream as jest.Mock).mock.calls.length;
}

/** Déroule le tour de dialogue en entier, comme le fait le controller. */
async function drain(
  service: ConversationService,
  input = { content: "Bonjour", inputMode: "text" as const, attachmentIds: [] as string[] },
): Promise<MessageStreamEvent[]> {
  const events: MessageStreamEvent[] = [];
  for await (const event of service.streamMessage("conv-1", USER, input, TOKEN)) {
    events.push(event);
  }
  return events;
}

/**
 * Horloge figée : la consigne système porte désormais la date du tour, et un
 * test qui la lirait sur l'horloge réelle changerait de verdict chaque jour.
 * 14 h 30 à Paris, 2 h 30 à Tahiti — de quoi vérifier que le fuseau du profil
 * l'emporte sur celui du serveur.
 */
const NOW = new Date("2026-09-02T12:30:00.000Z");

describe("ConversationService", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe("dossier d'une réunion ou d'une visio", () => {
    const createdFolder = makeFolder({ id: "dossier-reunion", name: "Réunion" });

    it("crée le dossier « Réunion » la première fois et y range la conversation", async () => {
      const repository = makeRepository();
      const folders = makeFolderRepository([]);
      (folders.create as jest.Mock).mockResolvedValue(createdFolder);

      await makeService(repository, makeLlm(), makeSuggestionRepository(), folders).create(
        "user-1",
        { folderIds: [], kind: "meeting" },
        TOKEN,
      );

      expect(folders.create).toHaveBeenCalledWith("user-1", { name: "Réunion" }, TOKEN);
      expect(repository.create).toHaveBeenCalledWith(
        "user-1",
        expect.objectContaining({ folderIds: ["dossier-reunion"] }),
        "meeting",
        TOKEN,
      );
    });

    it("réutilise le dossier « Visio » qui existe déjà, sans en créer un second", async () => {
      const repository = makeRepository();
      const folders = makeFolderRepository([makeFolder({ id: "dossier-visio", name: "Visio" })]);

      await makeService(repository, makeLlm(), makeSuggestionRepository(), folders).create(
        "user-1",
        { folderIds: ["autre"], kind: "visio" },
        TOKEN,
      );

      expect(folders.create).not.toHaveBeenCalled();
      expect(repository.create).toHaveBeenCalledWith(
        "user-1",
        expect.objectContaining({ folderIds: ["autre", "dossier-visio"] }),
        "visio",
        TOKEN,
      );
    });

    it("ne range pas une conversation classique", async () => {
      const repository = makeRepository();
      const folders = makeFolderRepository([]);

      await makeService(repository, makeLlm(), makeSuggestionRepository(), folders).create(
        "user-1",
        { folderIds: [] },
        TOKEN,
      );

      expect(folders.findAll).not.toHaveBeenCalled();
      expect(folders.create).not.toHaveBeenCalled();
    });

    it("crée quand même la réunion quand le dossier est indisponible", async () => {
      const repository = makeRepository();
      const folders = makeFolderRepository([]);
      (folders.findAll as jest.Mock).mockRejectedValue(new Error("base indisponible"));

      await makeService(repository, makeLlm(), makeSuggestionRepository(), folders).create(
        "user-1",
        { folderIds: [], kind: "meeting" },
        TOKEN,
      );

      expect(repository.create).toHaveBeenCalledWith(
        "user-1",
        expect.objectContaining({ folderIds: [] }),
        "meeting",
        TOKEN,
      );
    });
  });

  describe("titre d'une réunion ou d'une visio", () => {
    it("titre la réunion de sa date et de son heure quand aucun titre n'est donné", async () => {
      const repository = makeRepository();

      await makeService(repository, makeLlm()).create(
        "user-1",
        { folderIds: [], kind: "meeting" },
        TOKEN,
      );

      // NOW est 14h30 à Paris, le 2 septembre 2026.
      expect(repository.create).toHaveBeenCalledWith(
        "user-1",
        expect.objectContaining({ title: "Réunion du 02/09/2026 14:30" }),
        "meeting",
        TOKEN,
      );
    });

    it("titre la visio de la même façon, et garde un titre donné", async () => {
      const repository = makeRepository();
      const service = makeService(repository, makeLlm());

      await service.create("user-1", { folderIds: [], kind: "visio" }, TOKEN);
      await service.create(
        "user-1",
        { folderIds: [], kind: "meeting", title: "Point Supordo" },
        TOKEN,
      );

      expect(repository.create).toHaveBeenNthCalledWith(
        1,
        "user-1",
        expect.objectContaining({ title: "Visio du 02/09/2026 14:30" }),
        "visio",
        TOKEN,
      );
      expect(repository.create).toHaveBeenNthCalledWith(
        2,
        "user-1",
        expect.objectContaining({ title: "Point Supordo" }),
        "meeting",
        TOKEN,
      );
    });

    it("ne titre pas une conversation classique", async () => {
      const repository = makeRepository();

      await makeService(repository, makeLlm()).create("user-1", { folderIds: [] }, TOKEN);

      expect(repository.create).toHaveBeenCalledWith(
        "user-1",
        expect.not.objectContaining({ title: expect.anything() }),
        "chat",
        TOKEN,
      );
    });
  });

  describe("réunions et visios", () => {
    it("crée une réunion avec son type, une conversation classique sinon", async () => {
      const repository = makeRepository();
      const service = makeService(repository, makeLlm());

      await service.create("user-1", { folderIds: [], kind: "meeting" }, TOKEN);
      await service.create("user-1", { folderIds: [] }, TOKEN);

      expect(repository.create).toHaveBeenNthCalledWith(
        1,
        "user-1",
        expect.anything(),
        "meeting",
        TOKEN,
      );
      expect(repository.create).toHaveBeenNthCalledWith(
        2,
        "user-1",
        expect.anything(),
        "chat",
        TOKEN,
      );
    });

    it("lit les conversations classiques par défaut, les visios sur demande", async () => {
      const repository = makeRepository();
      const service = makeService(repository, makeLlm());

      await service.list(TOKEN, { limit: 20 });
      await service.list(TOKEN, { limit: 20 }, false, "visio");

      expect(repository.findAll).toHaveBeenNthCalledWith(
        1,
        TOKEN,
        expect.objectContaining({ kind: "chat" }),
      );
      expect(repository.findAll).toHaveBeenNthCalledWith(
        2,
        TOKEN,
        expect.objectContaining({ kind: "visio" }),
      );
    });
  });

  describe("getById", () => {
    it("signale une conversation introuvable plutôt que de renvoyer null", async () => {
      const service = makeService(
        makeRepository({ findById: jest.fn().mockResolvedValue(null) }),
        makeLlm(),
      );

      await expect(service.getById("absente", TOKEN)).rejects.toMatchObject({ status: 404 });
    });
  });

  describe("markRead", () => {
    it("délègue la remise à zéro du compteur au dépôt", async () => {
      const repo = makeRepository({
        markRead: jest.fn().mockResolvedValue(makeConversation({ unreadCount: 0 })),
      });

      const conversation = await makeService(repo).markRead("conv-1", TOKEN);

      expect(repo.markRead).toHaveBeenCalledWith("conv-1", TOKEN);
      expect(conversation.unreadCount).toBe(0);
    });
  });

  describe("invitations annoncées dans le canal", () => {
    const announcer = () =>
      ({ announce: jest.fn().mockResolvedValue(true) }) as unknown as InvitationAnnouncer & {
        announce: jest.Mock;
      };
    const channel = makeConversation({ id: "canal", kind: "assistant", title: "Jean-Claude" });
    const repo = () =>
      makeRepository({ findAssistantChannel: jest.fn().mockResolvedValue(channel) });

    it("les annonce une fois l'accueil terminé, puis relit le canal", async () => {
      const invitations = announcer();
      const conversations = repo();

      await makeService(
        conversations,
        makeLlm(),
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        true,
        invitations,
      ).getOrCreateAssistantChannel(USER, TOKEN, "camille@exemple.fr");

      expect(invitations.announce).toHaveBeenCalledWith(
        expect.objectContaining({ channelId: "canal", email: "camille@exemple.fr" }),
      );
      expect(conversations.findById).toHaveBeenCalledWith("canal", TOKEN);
    });

    it("attend la fin de l'accueil : la première connexion commence par se présenter", async () => {
      const invitations = announcer();

      await makeService(
        repo(),
        makeLlm(),
        undefined,
        undefined,
        makeUserRepository({}, { onboardingCompletedAt: null }),
        undefined,
        undefined,
        undefined,
        undefined,
        true,
        invitations,
      ).getOrCreateAssistantChannel(USER, TOKEN, "camille@exemple.fr");

      expect(invitations.announce).not.toHaveBeenCalled();
    });

    it("ne dit rien sans adresse", async () => {
      const invitations = announcer();

      await makeService(
        repo(),
        makeLlm(),
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        true,
        invitations,
      ).getOrCreateAssistantChannel(USER, TOKEN);

      expect(invitations.announce).not.toHaveBeenCalled();
    });
  });

  describe("getOrCreateAssistantChannel", () => {
    it("réutilise le canal permanent existant sans en créer un second", async () => {
      const existing = makeConversation({ id: "canal", kind: "assistant", title: "Jean-Claude" });
      const repo = makeRepository({
        findAssistantChannel: jest.fn().mockResolvedValue(existing),
      });

      const channel = await makeService(repo, makeLlm()).getOrCreateAssistantChannel(USER, TOKEN);

      expect(channel).toBe(existing);
      expect(repo.create).not.toHaveBeenCalled();
    });

    it("crée le canal permanent au premier accès", async () => {
      const repo = makeRepository();

      await makeService(repo, makeLlm()).getOrCreateAssistantChannel(USER, TOKEN);

      expect(repo.create).toHaveBeenCalledWith(
        USER,
        { title: "Jean-Claude", folderIds: [] },
        "assistant",
        TOKEN,
      );
    });

    it("titre le canal du nom d'assistant choisi dans les réglages (§4.5)", async () => {
      const repo = makeRepository();

      await makeService(
        repo,
        makeLlm(),
        makeSuggestionRepository(),
        makeFolderRepository(),
        makeUserRepository({}, { preferences: makePreferences({ assistantName: "Marcel" }) }),
      ).getOrCreateAssistantChannel(USER, TOKEN);

      expect(repo.create).toHaveBeenCalledWith(
        USER,
        { title: "Marcel", folderIds: [] },
        "assistant",
        TOKEN,
      );
    });

    it("ouvre l'accueil sur une question plutôt que sur un fil vide (§6.3)", async () => {
      const repo = makeRepository({ listMessages: emptyThread() });

      await makeService(
        repo,
        makeLlm(),
        makeSuggestionRepository(),
        makeFolderRepository(),
        makeUserRepository({}, { onboardingCompletedAt: null }),
      ).getOrCreateAssistantChannel(USER, TOKEN);

      expect(repo.appendMessage).toHaveBeenCalledWith(
        "conv-1",
        USER,
        expect.objectContaining({ role: "assistant" }),
        TOKEN,
      );

      const [, , message] = (repo.appendMessage as jest.Mock).mock.calls[0] as [
        string,
        string,
        { content: string },
        string,
      ];
      // L'accueil doit se présenter et dire qu'il est facultatif : le §6.3
      // demande une étape brève et sautable.
      expect(message.content).toContain("Jean-Claude");
      expect(message.content).toContain("passer cette étape");
    });

    it("relit le canal après l'accueil pour que la pastille reflète le message qui vient d'être posé (§6.3)", async () => {
      const refreshed = makeConversation({ id: "conv-1", kind: "assistant", unreadCount: 1 });
      const repo = makeRepository({
        listMessages: emptyThread(),
        findById: jest.fn().mockResolvedValue(refreshed),
      });

      const channel = await makeService(
        repo,
        makeLlm(),
        makeSuggestionRepository(),
        makeFolderRepository(),
        makeUserRepository({}, { onboardingCompletedAt: null }),
      ).getOrCreateAssistantChannel(USER, TOKEN);

      // `create` renvoie un canal avec un `unreadCount` à 0, capturé avant le
      // message d'accueil : c'est la version relue par `findById`, celle que
      // le trigger vient de mettre à jour, qui doit sortir de la méthode.
      expect(channel).toBe(refreshed);
      expect(repo.findById).toHaveBeenCalledWith("conv-1", TOKEN);
    });

    it("accueille aussi dans un canal déjà ouvert mais resté vide (§6.3)", async () => {
      const repo = makeRepository({
        listMessages: emptyThread(),
        findAssistantChannel: jest
          .fn()
          .mockResolvedValue(makeConversation({ id: "canal", kind: "assistant" })),
      });

      await makeService(
        repo,
        makeLlm(),
        makeSuggestionRepository(),
        makeFolderRepository(),
        makeUserRepository({}, { onboardingCompletedAt: null }),
      ).getOrCreateAssistantChannel(USER, TOKEN);

      expect(repo.create).not.toHaveBeenCalled();
      expect(repo.appendMessage).toHaveBeenCalledWith(
        "canal",
        USER,
        expect.objectContaining({ role: "assistant" }),
        TOKEN,
      );
    });

    it("n'accueille pas deux fois un canal où l'accueil a déjà commencé", async () => {
      const repo = makeRepository({
        findAssistantChannel: jest
          .fn()
          .mockResolvedValue(makeConversation({ id: "canal", kind: "assistant" })),
        listMessages: jest.fn().mockResolvedValue({
          items: [makeMessage({ id: "m1", role: "assistant", content: "Bonjour, moi c'est…" })],
          nextCursor: null,
        }),
      });

      await makeService(
        repo,
        makeLlm(),
        makeSuggestionRepository(),
        makeFolderRepository(),
        makeUserRepository({}, { onboardingCompletedAt: null }),
      ).getOrCreateAssistantChannel(USER, TOKEN);

      expect(repo.appendMessage).not.toHaveBeenCalled();
    });

    it("n'accueille pas une seconde fois un utilisateur déjà passé par là", async () => {
      const repo = makeRepository();

      await makeService(repo, makeLlm()).getOrCreateAssistantChannel(USER, TOKEN);

      expect(repo.appendMessage).not.toHaveBeenCalled();
    });
  });

  describe("avant le premier mot : les lectures qui ne s'attendent pas partent ensemble", () => {
    const input = {
      content: "Bonjour",
      inputMode: "text" as const,
      attachmentIds: [] as string[],
    };

    /** Une promesse qu'on résout à la main, pour voir ce qui part pendant qu'elle attend. */
    function deferred<T>() {
      let resolve!: (value: T) => void;
      const promise = new Promise<T>((done) => {
        resolve = done;
      });
      return { promise, resolve };
    }

    it("lit les souvenirs sans attendre le profil", async () => {
      const users = makeUserRepository();
      const found: unknown = await users.findById(USER, TOKEN);
      const profile = deferred<unknown>();
      (users.findById as jest.Mock).mockReturnValueOnce(profile.promise);
      const memories: IMemoryRepository = {
        findAll: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      };
      const service = makeService(
        makeRepository(),
        makeLlm(),
        makeSuggestionRepository(),
        makeFolderRepository(),
        users,
        makeCalendarRepository(),
        makeTaskRepository(),
        makeAttachmentRepository(),
        memories,
      );

      const turn = drain(service, input);
      await new Promise((done) => setImmediate(done));

      // Le profil n'a pas répondu : les souvenirs, eux, sont déjà demandés.
      expect(memories.findAll).toHaveBeenCalled();
      profile.resolve(found);
      await turn;
    });

    it("écrit le message sans attendre la lecture de la conversation", async () => {
      const conversation = deferred<ReturnType<typeof makeConversation>>();
      const repo = makeRepository({ findById: jest.fn().mockReturnValue(conversation.promise) });
      const service = makeService(repo, makeLlm());

      const turn = drain(service, input);
      await new Promise((done) => setImmediate(done));

      // La lecture n'a pas répondu : l'écriture est déjà partie.
      expect(repo.appendMessage).toHaveBeenCalledTimes(1);
      conversation.resolve(makeConversation({}));
      await turn;
    });

    it("garde l'ordre d'avant avec une pièce jointe : elle est vérifiée avant toute écriture", async () => {
      const attachments = makeAttachmentRepository({
        findByIds: jest.fn().mockResolvedValue([]),
      });
      const repo = makeRepository();
      const service = makeService(
        repo,
        makeLlm(),
        makeSuggestionRepository(),
        makeFolderRepository(),
        makeUserRepository(),
        makeCalendarRepository(),
        makeTaskRepository(),
        attachments,
      );

      await expect(drain(service, { ...input, attachmentIds: ["att-1"] })).rejects.toMatchObject({
        status: 404,
      });

      expect(repo.appendMessage).not.toHaveBeenCalled();
    });

    it("répond 404 pour une conversation introuvable, sans interroger le modèle", async () => {
      const llm = makeLlm();
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(null),
        appendMessage: jest.fn().mockRejectedValue(new Error("violation de clé étrangère")),
      });

      await expect(drain(makeService(repo, llm), input)).rejects.toMatchObject({ status: 404 });

      expect(callCount(llm)).toBe(0);
    });
  });

  describe("streamMessage", () => {
    it("persiste le message de l'utilisateur, interroge le moteur, puis persiste la réponse", async () => {
      const repo = makeRepository();

      const events = await drain(makeService(repo, makeLlm()), {
        content: "Que planter en septembre ?",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(repo.appendMessage).toHaveBeenNthCalledWith(
        1,
        "conv-1",
        USER,
        {
          content: "Que planter en septembre ?",
          inputMode: "text",
          attachmentIds: [],
          role: "user",
        },
        TOKEN,
      );

      // La traçabilité du moteur est conservée par message et non par
      // conversation : le modèle peut changer en cours de fil (§5.1).
      expect(repo.appendMessage).toHaveBeenNthCalledWith(
        2,
        "conv-1",
        USER,
        {
          content: "Voici ce que je propose.",
          inputMode: "text",
          role: "assistant",
          attachmentIds: [],
          provider: "anthropic",
          model: "claude-opus-5",
        },
        TOKEN,
      );

      expect(events.map((e) => e.type)).toEqual(["message", "text", "text", "done"]);
    });

    it("attache au message de l'assistant la question et les réponses qu'il propose", async () => {
      const repo = makeRepository();
      const llm = makeLlm(
        ["On peut prendre ça par plusieurs bouts."],
        [
          {
            id: "call-1",
            name: "ask_question",
            input: {
              question: "Quel type de questions voulez-vous ?",
              choices: ["Vous connaître", "Cadrer un projet", "Creuser un problème"],
            },
          },
        ],
      );

      await drain(makeService(repo, llm));

      expect(repo.appendMessage).toHaveBeenNthCalledWith(
        2,
        "conv-1",
        USER,
        expect.objectContaining({
          role: "assistant",
          choices: ["Vous connaître", "Cadrer un projet", "Creuser un problème"],
          question: "Quel type de questions voulez-vous ?",
        }),
        TOKEN,
      );
    });

    it("prend la question pour texte quand le modèle n'a rien écrit d'autre", async () => {
      const repo = makeRepository();
      const llm = makeLlm(
        [],
        [
          {
            id: "call-1",
            name: "ask_question",
            input: { question: "On part sur quel angle ?", choices: ["Le mien", "Le vôtre"] },
          },
        ],
      );

      await drain(makeService(repo, llm));

      expect(repo.appendMessage).toHaveBeenNthCalledWith(
        2,
        "conv-1",
        USER,
        expect.objectContaining({ content: "On part sur quel angle ?" }),
        TOKEN,
      );
    });

    it("laisse la réponse en texte quand une seule réponse est proposée", async () => {
      // L'appel inexploitable est consigné : on vérifie le comportement, pas le log.
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const repo = makeRepository();
      const llm = makeLlm(
        ["Et sinon ?"],
        [
          {
            id: "call-1",
            name: "ask_question",
            input: { question: "On continue ?", choices: ["Oui"] },
          },
        ],
      );

      await drain(makeService(repo, llm));

      // Une carte de choix à une seule réponse n'est pas un choix : mieux vaut
      // la question posée à l'écrit qu'un bouton unique.
      const call = (repo.appendMessage as jest.Mock).mock.calls[1] as [
        string,
        string,
        Record<string, unknown>,
        string,
      ];
      expect(call[2]["choices"]).toBeUndefined();
      jest.restoreAllMocks();
    });

    it("émet le message de l'utilisateur avant toute génération", async () => {
      // C'est ce qui permet au fil de l'afficher immédiatement, sans attendre
      // le premier jeton du modèle.
      const events = await drain(makeService(makeRepository(), makeLlm()));

      expect(events[0]).toEqual({
        type: "message",
        message: expect.objectContaining({ role: "user" }),
      });
    });

    it("rend la réponse par fragments plutôt qu'en un bloc", async () => {
      const events = await drain(makeService(makeRepository(), makeLlm(["Bon", "jour", " !"])));

      expect(events.filter((e) => e.type === "text")).toEqual([
        { type: "text", text: "Bon" },
        { type: "text", text: "jour" },
        { type: "text", text: " !" },
      ]);
    });

    it("persiste le texte déjà produit si le flux est interrompu", async () => {
      // Le client a fermé l'onglet : la génération s'arrête, mais ce qui a été
      // produit est déjà facturé et doit se retrouver au rechargement.
      const repo = makeRepository();
      const llm = makeLlm(["Première partie", "jamais lue"]);
      const service = makeService(repo, llm);

      const stream = service.streamMessage(
        "conv-1",
        USER,
        { content: "Raconte", inputMode: "text", attachmentIds: [] },
        TOKEN,
      );

      await stream.next(); // message utilisateur
      await stream.next(); // premier fragment
      await stream.return(undefined as never); // l'appelant abandonne

      expect(repo.appendMessage).toHaveBeenNthCalledWith(
        2,
        "conv-1",
        USER,
        expect.objectContaining({ role: "assistant", content: "Première partie" }),
        TOKEN,
      );
    });

    it("signale l'échec quand le modèle n'a rien produit, sans perdre le message de l'utilisateur", async () => {
      // Sonar (§5.1) peut répondre sans erreur technique et sans le moindre
      // appel d'outil : ce silence doit remonter, pas disparaître.
      const repo = makeRepository();

      await expect(drain(makeService(repo, makeLlm([])))).rejects.toMatchObject({ status: 502 });

      // Le message de l'utilisateur reste acquis : seule la réponse manque.
      expect(repo.appendMessage).toHaveBeenCalledTimes(1);
    });

    it("ne rejoue pas les messages système de l'historique comme des tours de dialogue", async () => {
      const llm = makeLlm();
      const repo = makeRepository({
        listMessages: jest.fn().mockResolvedValue({
          items: [
            makeMessage({ id: "m1", role: "system", content: "Consigne interne" }),
            makeMessage({ id: "m2", role: "user", content: "Bonjour" }),
            makeMessage({ id: "m3", role: "assistant", content: "Bonjour !" }),
          ],
          nextCursor: null,
        }),
      });

      await drain(makeService(repo, llm));

      expect(lastRequest(llm).messages).toEqual([
        { role: "user", content: "Bonjour" },
        { role: "assistant", content: "Bonjour !" },
      ]);
    });

    it("borne le canal permanent aux quatre sujets prévus (A.10)", async () => {
      const llm = makeLlm();
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
      });

      await drain(makeService(repo, llm), {
        content: "Qu'est-ce qui est important aujourd'hui ?",
        inputMode: "text",
        attachmentIds: [],
      });

      const system = lastRequest(llm).system ?? "";
      expect(system).toContain("réservé à quatre sujets");
      expect(system).toContain("conversation dédiée");
    });

    it("borne une conversation de réunion à son propre contenu : ni agenda, ni transcription inventée", async () => {
      const llm = makeLlm();
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "meeting" })),
      });

      await drain(makeService(repo, llm), {
        content: "Fais-moi un résumé et les actions à mener",
        inputMode: "text",
        attachmentIds: [],
      });

      const system = lastRequest(llm).system ?? "";
      expect(system).toContain("celle d'une réunion");
      expect(system).toContain("N'invente jamais de transcription");
      expect(system).toContain("ni son agenda ni ses listes");
    });

    it("ne dit rien de tel dans une conversation classique", async () => {
      const llm = makeLlm();

      await drain(makeService(makeRepository(), llm), {
        content: "Bonjour",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(lastRequest(llm).system ?? "").not.toContain("celle d'une réunion");
    });

    it("ne répète qu'une fois les règles communes et garde une seule liste sous un titre donné", async () => {
      const llm = makeLlm();
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
      });

      await drain(makeService(repo, llm), {
        content: "Ajoute demain 10h, titre PRO",
        inputMode: "text",
        attachmentIds: [],
      });

      const system = lastRequest(llm).system ?? "";
      // Ménage du 2 décembre : ces deux règles étaient répétées trois fois.
      expect(system.split("Une proposition se fait par l'outil").length - 1).toBe(1);
      expect(system.split("donne aussi `durationMinutes`").length - 1).toBe(1);
      expect(system).toContain("c'est UNE liste, lignes intactes");
      expect(system).toContain("dans cet ordre de priorité");
    });

    it("demande au modèle de proposer tout de suite une liste dictée, recopiée telle quelle", async () => {
      const llm = makeLlm();
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
      });

      await drain(makeService(repo, llm), {
        content: "Ajoute à demain 10h, titre PRO : appeler Patrick",
        inputMode: "text",
        attachmentIds: [],
      });

      const system = lastRequest(llm).system ?? "";
      expect(system).toContain("DEMANDE DIRECTE");
      expect(system).toContain("sans poser aucune question");
      expect(system).toContain("La phrase ne pose rien");
    });

    it("impose le style court, l'ordre de priorité et la concordance jour/date dans le canal", async () => {
      const llm = makeLlm();
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
      });

      await drain(makeService(repo, llm), {
        content: "Salut",
        inputMode: "text",
        attachmentIds: [],
      });

      const system = lastRequest(llm).system ?? "";
      expect(system).toContain("Réponds court");
      expect(system).toContain("Pas d'emoji");
      expect(system).toContain("N'écris jamais « Cela te convient ? »");
      expect(system).toContain("Si deux consignes se contredisent");
      expect(system).toContain("ne choisis pas : demande lequel il veut");
      // Une seule copie : le style ne doit pas être répété d'un bloc à l'autre.
      expect(system.split("Réponds court").length - 1).toBe(1);
      // Les exemples de phrase ne posent plus de question écrite : la carte en est une.
      expect(system).not.toContain("Je te la pose demain à 10h ?");
    });

    it("impose le même style court en conversation classique", async () => {
      const llm = makeLlm();
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "chat" })),
      });

      await drain(makeService(repo, llm), {
        content: "Salut",
        inputMode: "text",
        attachmentIds: [],
      });

      const system = lastRequest(llm).system ?? "";
      expect(system).toContain("Réponds court");
      expect(system).toContain("Si deux consignes se contredisent");
      expect(system).toContain("Ne recopie jamais un identifiant technique");
      expect(system).toContain("appelle `open_calendar`");
    });

    it("pose lui-même la carte d'un ordre d'ajout net, sans appeler le modèle", async () => {
      const llm = makeLlmTurns([{ chunks: ["Ne doit jamais être lu."] }]);
      const suggestions = makeSuggestionRepository();
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
        listMessages: jest.fn().mockResolvedValue({
          items: [
            makeMessage({
              id: "msg-user",
              role: "user",
              content: "pose-moi une tâche demain à 10h : test",
            }),
          ],
          nextCursor: null,
        }),
      });

      const events = await drain(makeService(repo, llm, suggestions), {
        content: "pose-moi une tâche demain à 10h : test",
        inputMode: "text",
        attachmentIds: [],
      });

      // Yann, 17 décembre : la même phrase était refusée quatre fois de suite par le modèle.
      expect(callCount(llm)).toBe(0);
      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "create_task_list",
          payload: {
            lists: [
              expect.objectContaining({
                title: "test",
                // Demain 10h00 à Paris (l'horloge des tests est au 2 septembre 2026).
                dueAt: "2026-09-03T08:00:00.000Z",
                items: [],
              }),
            ],
          },
        }),
        TOKEN,
      );
      expect(events.some((event) => event.type === "proposing")).toBe(true);
    });

    describe("« ok » dans le fil valide la carte en attente la plus récente (§12.1)", () => {
      function threadWith(content: string): IConversationRepository {
        return makeRepository({
          findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
          listMessages: jest.fn().mockResolvedValue({
            items: [makeMessage({ id: "msg-user", role: "user", content })],
            nextCursor: null,
          }),
        });
      }
      const send = (content: string) => ({
        content,
        inputMode: "text" as const,
        attachmentIds: [],
      });
      const pendingCard = (
        id: string,
        createdAt: string,
        kind: Suggestion["kind"] = "create_events",
      ) => makeSuggestion({ id, kind, status: "pending", createdAt });

      function setup(content: string, cards: Suggestion[], agree: AgreementHandler) {
        const llm = makeLlmTurns([{ chunks: ["Réponse du modèle."] }]);
        const suggestions = makeSuggestionRepository({
          listForConversation: jest.fn().mockResolvedValue(cards),
        });
        const service = makeService(
          threadWith(content),
          llm,
          suggestions,
          makeFolderRepository(),
          makeUserRepository(),
          makeCalendarRepository(),
          makeTaskRepository(),
          makeAttachmentRepository(),
          undefined,
          true,
          undefined,
          agree,
        );
        return { llm, service, content };
      }

      it.each(["ok", "oui", "valide", "vas-y", "d'accord", "valide ok"])(
        "« %s » valide la carte la plus récente, sans appeler le modèle",
        async (content) => {
          const agree = jest.fn().mockResolvedValue(true);
          const { llm, service } = setup(
            content,
            [
              pendingCard("ancienne", "2026-09-02T10:00:00.000Z"),
              pendingCard("recente", "2026-09-02T12:00:00.000Z"),
            ],
            agree,
          );

          await drain(service, send(content));

          expect(agree).toHaveBeenCalledTimes(1);
          expect(agree).toHaveBeenCalledWith("recente", USER, TOKEN);
          expect(callCount(llm)).toBe(0);
        },
      );

      it.each(["ok pour jeudi", "oui mais à 11h", "ok, et ajoute le pain", "ne valide pas", "non"])(
        "« %s » ne valide jamais : le message va au modèle",
        async (content) => {
          const agree = jest.fn().mockResolvedValue(true);
          const { llm, service } = setup(
            content,
            [pendingCard("carte", "2026-09-02T10:00:00.000Z")],
            agree,
          );

          await drain(service, send(content));

          expect(agree).not.toHaveBeenCalled();
          expect(callCount(llm)).toBe(1);
        },
      );

      it("sans carte en attente, « ok » va au modèle", async () => {
        const agree = jest.fn().mockResolvedValue(true);
        const resolved = makeSuggestion({ id: "faite", status: "accepted" });
        const { llm, service } = setup("ok", [resolved], agree);

        await drain(service, send("ok"));

        expect(agree).not.toHaveBeenCalled();
        expect(callCount(llm)).toBe(1);
      });

      it("ne valide pas un retour sur l'appli sans relecture", async () => {
        const agree = jest.fn().mockResolvedValue(true);
        const { llm, service } = setup(
          "ok",
          [pendingCard("bug", "2026-09-02T10:00:00.000Z", "report_bug")],
          agree,
        );

        await drain(service, send("ok"));

        expect(agree).not.toHaveBeenCalled();
        expect(callCount(llm)).toBe(0);
      });

      it("dit honnêtement qu'il n'a pas pu valider quand l'application échoue", async () => {
        jest.spyOn(console, "warn").mockImplementation(() => undefined);
        const agree = jest.fn().mockRejectedValue(new Error("panne"));
        const { llm, service } = setup(
          "ok",
          [pendingCard("carte", "2026-09-02T10:00:00.000Z")],
          agree,
        );

        const events = await drain(service, send("ok"));

        expect(callCount(llm)).toBe(0);
        expect(events.some((e) => e.type === "text" && e.text.includes("pas pu valider"))).toBe(
          true,
        );
        jest.restoreAllMocks();
      });
    });

    describe("ordres sur l'existant lus par le serveur, sans le modèle", () => {
      const LIST_ID = "22222222-2222-4222-8222-222222222222";
      const send = (content: string) => ({
        content,
        inputMode: "text" as const,
        attachmentIds: [],
      });
      function threadWith(content: string): IConversationRepository {
        return makeRepository({
          findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
          listMessages: jest.fn().mockResolvedValue({
            items: [makeMessage({ id: "msg-user", role: "user", content })],
            nextCursor: null,
          }),
        });
      }
      // Demain 3 septembre, 10h à Paris : la tâche « TEST », sans ligne.
      const TEST_LIST = makeTaskList({
        id: LIST_ID,
        title: "TEST",
        kind: "todo",
        dueAt: "2026-09-03T08:00:00.000Z",
        dueAllDay: false,
      });

      function run(content: string, lists: TaskListWithTasks[], agree?: AgreementHandler) {
        const llm = makeLlmTurns([{ chunks: ["Ne doit jamais être lu."] }]);
        const suggestions = makeSuggestionRepository();
        const service = makeService(
          threadWith(content),
          llm,
          suggestions,
          makeFolderRepository(),
          makeUserRepository(),
          makeCalendarRepository(),
          makeTaskRepository(lists),
          undefined,
          undefined,
          true,
          undefined,
          agree,
        );
        return { llm, suggestions, done: drain(service, send(content)) };
      }

      it("propose la suppression de la tâche visée, avec son titre", async () => {
        const { llm, suggestions, done } = run("supprime la tâche test", [TEST_LIST]);
        const events = await done;

        expect(callCount(llm)).toBe(0);
        expect(suggestions.create).toHaveBeenCalledWith(
          USER,
          expect.objectContaining({
            kind: "delete_item",
            payload: {
              itemType: "list",
              itemId: LIST_ID,
              title: "TEST",
              // Le jour de la tâche : le volet s'ouvre dessus et la montre à sa place.
              at: "2026-09-03T08:00:00.000Z",
            },
          }),
          TOKEN,
        );
        // Le volet « Calendrier – Todo » s'ouvre aussi pour une suppression (V0.00.93).
        expect(events.some((event) => event.type === "proposing")).toBe(true);
      });

      it("propose de décaler la tâche à demain 11h : le serveur calcule la date", async () => {
        const { llm, suggestions, done } = run("décale la tâche test à vendredi 11h", [TEST_LIST]);
        await done;

        expect(callCount(llm)).toBe(0);
        // Vendredi 4 septembre, 11h à Paris.
        expect(suggestions.create).toHaveBeenCalledWith(
          USER,
          expect.objectContaining({
            kind: "update_task_list_due_date",
            payload: { listId: LIST_ID, dueAt: "2026-09-04T09:00:00.000Z" },
          }),
          TOKEN,
        );
      });

      it("propose UNE carte « tout cocher » pour ce qui était à faire avant maintenant", async () => {
        const passed = makeTaskList({
          id: LIST_ID,
          title: "Passée",
          kind: "todo",
          dueAt: "2026-09-02T07:00:00.000Z",
          dueAllDay: false,
        });
        const { llm, suggestions, done } = run("coche tout ce qui était à faire avant maintenant", [
          passed,
          { ...TEST_LIST, id: "33333333-3333-4333-8333-333333333333" },
        ]);
        await done;

        expect(callCount(llm)).toBe(0);
        expect(suggestions.create).toHaveBeenCalledTimes(1);
        expect(suggestions.create).toHaveBeenCalledWith(
          USER,
          expect.objectContaining({
            kind: "update_task_list_items",
            payload: expect.objectContaining({ completions: [{ listId: LIST_ID }] }),
          }),
          TOKEN,
        );
      });

      it("propose UNE carte « tout cocher » pour « toutes les tâches de ce matin », sans le modèle", async () => {
        const morning = makeTaskList({
          id: LIST_ID,
          title: "Du matin",
          kind: "todo",
          dueAt: "2026-09-02T06:30:00.000Z",
          dueAllDay: false,
        });
        const afternoon = makeTaskList({
          id: "33333333-3333-4333-8333-333333333333",
          title: "De l'après-midi",
          kind: "todo",
          dueAt: "2026-09-02T13:00:00.000Z",
          dueAllDay: false,
        });
        const { llm, suggestions, done } = run("coche toutes les tâches de ce matin", [
          morning,
          afternoon,
        ]);
        await done;

        expect(callCount(llm)).toBe(0);
        expect(suggestions.create).toHaveBeenCalledTimes(1);
        expect(suggestions.create).toHaveBeenCalledWith(
          USER,
          expect.objectContaining({
            kind: "update_task_list_items",
            payload: expect.objectContaining({ completions: [{ listId: LIST_ID }] }),
          }),
          TOKEN,
        );
      });

      it("coche tout de suite, sans carte à valider : la Todo s'ouvre et la proposition est validée", async () => {
        const agree = jest.fn().mockResolvedValue(true);
        const morning = makeTaskList({
          id: LIST_ID,
          title: "Du matin",
          kind: "todo",
          dueAt: "2026-09-02T06:30:00.000Z",
          dueAllDay: false,
        });
        const { llm, suggestions, done } = run(
          "coche toutes les tâches de ce matin",
          [morning],
          agree,
        );
        const events = await done;

        expect(callCount(llm)).toBe(0);
        expect(suggestions.create).toHaveBeenCalledTimes(1);
        // La proposition écrite est validée aussitôt (valeur rendue par le double : « suggestion-1 »).
        expect(agree).toHaveBeenCalledTimes(1);
        expect(agree).toHaveBeenCalledWith(expect.any(String), USER, TOKEN);
        expect(events.some((event) => event.type === "navigate")).toBe(true);
        // Aucune carte n'est annoncée : le volet ne passe pas par « Proposition de Jean-Claude ».
        expect(events.some((event) => event.type === "proposing")).toBe(false);
      });

      describe("réglages changés par la conversation, sans carte à valider", () => {
        function runSettings(toolCalls: LlmToolCall[]) {
          const agree = jest.fn().mockResolvedValue(true);
          const llm = makeLlmTurns([{ chunks: ["Je règle la voix."], toolCalls }]);
          const suggestions = makeSuggestionRepository();
          const content = "tu peux accélérer la voix ?";
          const service = makeService(
            threadWith(content),
            llm,
            suggestions,
            makeFolderRepository(),
            makeUserRepository(),
            makeCalendarRepository(),
            makeTaskRepository([]),
            undefined,
            undefined,
            true,
            undefined,
            agree,
          );
          return { agree, suggestions, done: drain(service, send(content)) };
        }

        it("applique tout de suite, et dit à l'app de régler la voix de l'appareil", async () => {
          const { agree, suggestions, done } = runSettings([
            {
              id: "call-1",
              name: "suggest_update_settings",
              input: { message: "J'accélère la voix.", device: { speechSpeed: "fast" } },
            },
          ]);
          const events = await done;

          expect(suggestions.create).toHaveBeenCalledTimes(1);
          expect(agree).toHaveBeenCalledTimes(1);
          expect(events).toContainEqual({
            type: "device_settings",
            device: { speechSpeed: "fast" },
          });
          // Ni volet ni carte : rien n'est annoncé comme une proposition.
          expect(events.some((event) => event.type === "proposing")).toBe(false);
        });

        it("n'ouvre pas de réglage de l'appareil pour un réglage du profil", async () => {
          const { agree, done } = runSettings([
            {
              id: "call-1",
              name: "suggest_update_settings",
              input: { message: "Je passe en thème sombre.", theme: "dark" },
            },
          ]);
          const events = await done;

          expect(agree).toHaveBeenCalledTimes(1);
          expect(events.some((event) => event.type === "device_settings")).toBe(false);
        });

        it("laisse une carte quand le réglage vient avec une autre proposition", async () => {
          const { agree, done } = runSettings([
            {
              id: "call-1",
              name: "suggest_update_settings",
              input: { message: "Je passe en thème sombre.", theme: "dark" },
            },
            { id: "call-2", name: "suggest_events", input: { message: "x", events: [] } },
          ]);
          await done;

          expect(agree).not.toHaveBeenCalled();
        });
      });

      describe("cocher compris par le modèle (`check_tasks`)", () => {
        const MORNING_LIST = makeTaskList({
          id: LIST_ID,
          title: "Du matin",
          kind: "todo",
          dueAt: "2026-09-02T06:30:00.000Z",
          dueAllDay: false,
        });

        function runModel(toolCalls: LlmToolCall[], chunks: string[] = []) {
          const agree = jest.fn().mockResolvedValue(true);
          const llm = makeLlmTurns([{ chunks, toolCalls }]);
          const suggestions = makeSuggestionRepository();
          const content = "c'est bon pour le matin, merci";
          const service = makeService(
            threadWith(content),
            llm,
            suggestions,
            makeFolderRepository(),
            makeUserRepository(),
            makeCalendarRepository(),
            makeTaskRepository([MORNING_LIST]),
            undefined,
            undefined,
            true,
            undefined,
            agree,
          );
          return { agree, suggestions, done: drain(service, send(content)) };
        }

        it("le serveur retrouve les tâches et les coche tout de suite, sans identifiant du modèle", async () => {
          const { agree, suggestions, done } = runModel([
            {
              id: "call-1",
              name: "check_tasks",
              input: { message: "Je coche ce matin.", period: "morning" },
            },
          ]);
          const events = await done;

          expect(suggestions.create).toHaveBeenCalledWith(
            USER,
            expect.objectContaining({ kind: "update_task_list_items" }),
            TOKEN,
          );
          expect(agree).toHaveBeenCalledTimes(1);
          expect(events.some((event) => event.type === "navigate")).toBe(true);
        });

        it("dit qu'il ne trouve rien quand aucune tâche ne correspond, sans rien créer", async () => {
          const { agree, suggestions, done } = runModel([
            {
              id: "call-1",
              name: "check_tasks",
              input: { message: "Je coche.", task: "tâche inexistante" },
            },
          ]);
          const events = await done;

          expect(suggestions.create).not.toHaveBeenCalled();
          expect(agree).not.toHaveBeenCalled();
          expect(
            events.some((event) => event.type === "text" && /ne trouve rien/.test(event.text)),
          ).toBe(true);
        });
      });

      it("ne valide pas tout seul une suppression : elle reste une carte à valider", async () => {
        const agree = jest.fn().mockResolvedValue(true);
        const { done } = run("supprime la tâche test", [TEST_LIST], agree);
        const events = await done;

        expect(agree).not.toHaveBeenCalled();
        expect(events.some((event) => event.type === "proposing")).toBe(true);
      });

      it("rend la main au modèle quand la cible n'existe pas", async () => {
        const { llm, done } = run("supprime la tâche inconnue", [TEST_LIST]);
        await done;

        expect(callCount(llm)).toBe(1);
      });
    });

    describe("ordres simples lus par le serveur, sans le modèle", () => {
      /** Fil du canal permanent dont le dernier message est `content`. */
      function channelWith(content: string): IConversationRepository {
        return makeRepository({
          findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
          listMessages: jest.fn().mockResolvedValue({
            items: [makeMessage({ id: "msg-user", role: "user", content })],
            nextCursor: null,
          }),
        });
      }
      const send = (content: string) => ({
        content,
        inputMode: "text" as const,
        attachmentIds: [],
      });

      it("pose lui-même la carte d'un rendez-vous (create_events)", async () => {
        const llm = makeLlmTurns([{ chunks: ["Ne doit jamais être lu."] }]);
        const suggestions = makeSuggestionRepository();
        const content = "pose-moi un rendez-vous jeudi à 15h : dentiste";

        const events = await drain(
          makeService(channelWith(content), llm, suggestions),
          send(content),
        );

        expect(callCount(llm)).toBe(0);
        // Jeudi 3 septembre 2026, 15h à Paris (l'horloge des tests est au 2 septembre).
        expect(suggestions.create).toHaveBeenCalledWith(
          USER,
          expect.objectContaining({
            kind: "create_events",
            payload: {
              events: [
                expect.objectContaining({
                  title: "dentiste",
                  startsAt: "2026-09-03T13:00:00.000Z",
                }),
              ],
            },
          }),
          TOKEN,
        );
        expect(events.some((event) => event.type === "proposing")).toBe(true);
      });

      it("pose un même titre à plusieurs dates en journée entière : une carte, une liste vide par date", async () => {
        const llm = makeLlmTurns([{ chunks: ["Ne doit jamais être lu."] }]);
        const suggestions = makeSuggestionRepository();
        const content =
          "Pose-moi “SARAH OFF” en journée entière, sans heure ni sous-tâches, les 3, 4 et 5 septembre 2026";

        await drain(makeService(channelWith(content), llm, suggestions), send(content));

        expect(callCount(llm)).toBe(0);
        const lists = (suggestions.create as jest.Mock).mock.calls[0]?.[1]?.payload?.lists;
        expect(lists).toHaveLength(3);
        // Minuit à Paris (UTC+2 début septembre) : sans heure, donc en journée entière.
        expect(lists.map((list: { dueAt: string }) => list.dueAt)).toEqual([
          "2026-09-02T22:00:00.000Z",
          "2026-09-03T22:00:00.000Z",
          "2026-09-04T22:00:00.000Z",
        ]);
        expect(lists.every((list: { title: string }) => list.title === "SARAH OFF")).toBe(true);
      });

      it("propose une nouvelle liste d'achats non datée pour « ajoute du lait et du pain »", async () => {
        const llm = makeLlmTurns([{ chunks: ["Ne doit jamais être lu."] }]);
        const suggestions = makeSuggestionRepository();
        const content = "ajoute du lait et du pain à la liste de courses";

        await drain(makeService(channelWith(content), llm, suggestions), send(content));

        expect(callCount(llm)).toBe(0);
        expect(suggestions.create).toHaveBeenCalledWith(
          USER,
          expect.objectContaining({
            kind: "create_task_list",
            payload: {
              lists: [
                expect.objectContaining({
                  title: "Courses",
                  kind: "shopping",
                  dueAt: null,
                  items: [
                    expect.objectContaining({ title: "Lait" }),
                    expect.objectContaining({ title: "Pain" }),
                  ],
                }),
              ],
            },
          }),
          TOKEN,
        );
      });

      it("ajoute les articles à la liste d'achats qui existe déjà (add_task_list_items)", async () => {
        const llm = makeLlmTurns([{ chunks: ["Ne doit jamais être lu."] }]);
        const suggestions = makeSuggestionRepository();
        const content = "ajoute du lait et du pain à la liste de courses";
        const existing = makeTaskList({
          id: "11111111-1111-4111-8111-111111111111",
          title: "Courses",
          kind: "shopping",
          conversationId: "conv-1",
          tasks: [makeTaskListItem({ title: "Pain" })],
        });

        await drain(
          makeService(
            channelWith(content),
            llm,
            suggestions,
            makeFolderRepository(),
            makeUserRepository(),
            makeCalendarRepository(),
            makeTaskRepository([existing]),
          ),
          send(content),
        );

        expect(callCount(llm)).toBe(0);
        // Le pain y est déjà : seule la ligne nouvelle est proposée.
        expect(suggestions.create).toHaveBeenCalledWith(
          USER,
          expect.objectContaining({
            kind: "add_task_list_items",
            payload: {
              listId: "11111111-1111-4111-8111-111111111111",
              items: [expect.objectContaining({ title: "Lait" })],
            },
          }),
          TOKEN,
        );
      });

      it("garde les articles de la carte en attente quand on en ajoute d'autres", async () => {
        const llm = makeLlmTurns([{ chunks: ["Ne doit jamais être lu."] }]);
        const content = "ajoute des oeufs à la liste de courses";
        const suggestions = makeSuggestionRepository({
          listForConversation: jest.fn().mockResolvedValue([
            makeSuggestion({
              kind: "create_task_list",
              status: "pending",
              payload: {
                lists: [{ title: "Courses", kind: "shopping", items: [{ title: "Lait" }] }],
              },
            }),
          ]),
        });

        await drain(makeService(channelWith(content), llm, suggestions), send(content));

        expect(callCount(llm)).toBe(0);
        // Sans cela, la nouvelle carte (« Oeufs » seul) remplacerait l'ancienne et le lait serait perdu.
        expect(suggestions.create).toHaveBeenCalledWith(
          USER,
          expect.objectContaining({
            kind: "create_task_list",
            payload: {
              lists: [
                expect.objectContaining({
                  items: [
                    expect.objectContaining({ title: "Lait" }),
                    expect.objectContaining({ title: "Oeufs" }),
                  ],
                }),
              ],
            },
          }),
          TOKEN,
        );
      });

      describe("courses vers une liste qui existe déjà", () => {
        const LIST_ID = "11111111-1111-4111-8111-111111111111";

        /** Une liste du compte, hors de ce fil : celle que Yann retrouvait en double. */
        function accountRepository(list: TaskListWithTasks): ITaskRepository {
          return {
            ...makeTaskRepository([list]),
            findByConversation: jest.fn().mockResolvedValue([]),
          };
        }

        async function run(
          content: string,
          tasks: ITaskRepository,
          suggestions = makeSuggestionRepository(),
        ) {
          const llm = makeLlmTurns([{ chunks: ["Ne doit jamais être lu."] }]);
          const events = await drain(
            makeService(
              channelWith(content),
              llm,
              suggestions,
              makeFolderRepository(),
              makeUserRepository(),
              makeCalendarRepository(),
              tasks,
            ),
            send(content),
          );
          expect(callCount(llm)).toBe(0);
          return { suggestions, events };
        }

        it("ajoute à la liste « Courses » du compte, accents et casse ignorés, sans doublon de ligne", async () => {
          const existing = makeTaskList({
            id: LIST_ID,
            title: "Courses",
            conversationId: "autre",
            tasks: [makeTaskListItem({ title: "Café" })],
          });

          const { suggestions } = await run(
            "ajoute du CAFE et du thé à la liste de courses",
            accountRepository(existing),
          );

          expect(suggestions.create).toHaveBeenCalledWith(
            USER,
            expect.objectContaining({
              kind: "add_task_list_items",
              payload: { listId: LIST_ID, items: [expect.objectContaining({ title: "Thé" })] },
            }),
            TOKEN,
          );
        });

        it("retrouve aussi une liste d'achats datée, au lieu d'en créer une seconde", async () => {
          const existing = makeTaskList({
            id: LIST_ID,
            title: "Courses",
            conversationId: "autre",
            dueAt: "2026-09-05T08:00:00.000Z",
          });

          const { suggestions } = await run(
            "ajoute du lait à la liste de courses",
            accountRepository(existing),
          );

          expect(suggestions.create).toHaveBeenCalledWith(
            USER,
            expect.objectContaining({ kind: "add_task_list_items" }),
            TOKEN,
          );
        });

        it("crée une liste quand celle qui porte le nom est déjà faite", async () => {
          const done = makeTaskList({
            id: LIST_ID,
            title: "Courses",
            conversationId: "autre",
            doneAt: "2026-09-01T08:00:00.000Z",
          });

          const { suggestions } = await run(
            "ajoute du lait à la liste de courses",
            accountRepository(done),
          );

          expect(suggestions.create).toHaveBeenCalledWith(
            USER,
            expect.objectContaining({ kind: "create_task_list" }),
            TOKEN,
          );
        });

        it("ajoute à une liste nommée qui existe (« à la liste Jardin »)", async () => {
          const garden = makeTaskList({
            id: LIST_ID,
            title: "Jardin",
            kind: "todo",
            conversationId: "autre",
          });

          const { suggestions } = await run(
            "ajoute tailler la haie à la liste Jardin",
            accountRepository(garden),
          );

          expect(suggestions.create).toHaveBeenCalledWith(
            USER,
            expect.objectContaining({
              kind: "add_task_list_items",
              payload: {
                listId: LIST_ID,
                items: [expect.objectContaining({ title: "Tailler la haie" })],
              },
            }),
            TOKEN,
          );
        });

        it("comprend « ajoute lait » quand la liste de courses existe, sans mot « courses »", async () => {
          const existing = makeTaskList({ id: LIST_ID, title: "Courses", conversationId: "autre" });

          const { suggestions } = await run("ajoute lait", accountRepository(existing));

          expect(suggestions.create).toHaveBeenCalledWith(
            USER,
            expect.objectContaining({ kind: "add_task_list_items" }),
            TOKEN,
          );
        });

        it("répond en une ligne, sans carte, quand tout y est déjà", async () => {
          const existing = makeTaskList({
            id: LIST_ID,
            title: "Courses",
            conversationId: "autre",
            tasks: [makeTaskListItem({ title: "Lait" })],
          });

          const { suggestions, events } = await run("ajoute du lait", accountRepository(existing));

          expect(suggestions.create).not.toHaveBeenCalled();
          const text = events.flatMap((e) => (e.type === "text" ? [e.text] : [])).join("");
          expect(text).toBe("C'est déjà dans Courses : lait.");
        });

        it("laisse « laut et pain merci » à la liste de courses dont on parle dans le fil", async () => {
          const existing = makeTaskList({ id: LIST_ID, title: "Courses", conversationId: "autre" });
          const suggestions = makeSuggestionRepository({
            listForConversation: jest.fn().mockResolvedValue([
              makeSuggestion({
                kind: "add_task_list_items",
                status: "accepted",
                payload: { listId: LIST_ID, items: [{ title: "Riz" }] },
              }),
            ]),
          });

          await run("laut et pain merci", accountRepository(existing), suggestions);

          expect(suggestions.create).toHaveBeenCalledWith(
            USER,
            expect.objectContaining({
              kind: "add_task_list_items",
              payload: {
                listId: LIST_ID,
                items: [
                  expect.objectContaining({ title: "Laut" }),
                  expect.objectContaining({ title: "Pain" }),
                ],
              },
            }),
            TOKEN,
          );
        });
      });

      it("ouvre l'écran des mails sur « ouvre mes mails », sans le modèle ni carte", async () => {
        const llm = makeLlmTurns([{ chunks: ["Ne doit jamais être lu."] }]);
        const suggestions = makeSuggestionRepository();
        const content = "ouvre mes mails";

        const events = await drain(
          makeService(channelWith(content), llm, suggestions),
          send(content),
        );

        expect(callCount(llm)).toBe(0);
        expect(events).toContainEqual({ type: "goto", screen: "mail" });
        expect(suggestions.create).not.toHaveBeenCalled();
      });

      describe("ouvrir la boîte mail nommée", () => {
        const ACCOUNTS = [
          {
            id: "11111111-1111-4111-8111-111111111111",
            address: "yann@prodeef.com",
            host: "ssl0.ovh.net",
          },
          {
            id: "22222222-2222-4222-8222-222222222222",
            address: "yann@exemple.ch",
            host: "mail.infomaniak.com",
          },
        ];
        function run(content: string, accounts = ACCOUNTS) {
          const llm = makeLlmTurns([{ chunks: ["Au modèle."] }]);
          const service = makeService(
            channelWith(content),
            llm,
            makeSuggestionRepository(),
            makeFolderRepository(),
            makeUserRepository(),
            makeCalendarRepository(),
            makeTaskRepository(),
            makeAttachmentRepository(),
            undefined,
            true,
            undefined,
            undefined,
            async () => accounts,
          );
          return { llm, done: drain(service, send(content)) };
        }
        const text = (events: { type: string; text?: string }[]) =>
          events.flatMap((event) => (event.type === "text" ? [event.text] : [])).join("");

        it("ouvre l'écran des mails sur la boîte désignée, sans le modèle", async () => {
          const { llm, done } = run("tu peux m'ouvrir mes mails sur ma boite Ikmail stp ?");
          const events = await done;

          expect(callCount(llm)).toBe(0);
          expect(events).toContainEqual({
            type: "goto",
            screen: "mail",
            accountId: "22222222-2222-4222-8222-222222222222",
          });
        });

        it("dit les boîtes quand le nom n'en désigne aucune, sans rien ouvrir", async () => {
          const { llm, done } = run("ouvre ma boîte zorglub");
          const events = await done;

          expect(callCount(llm)).toBe(0);
          expect(events.some((event) => event.type === "goto")).toBe(false);
          expect(text(events as never)).toContain("yann@prodeef.com");
        });

        it("laisse au modèle « ouvre le mail de Pierre » : ce n'est pas une boîte", async () => {
          const { llm, done } = run("ouvre le mail de Pierre");
          await done;

          expect(callCount(llm)).toBe(1);
        });
      });

      it("rend la main au modèle pour un message qui n'est pas un ordre net", async () => {
        const llm = makeLlmTurns([{ chunks: ["Bien sûr."] }]);
        const content = "ajoute un truc pour la semaine prochaine";

        await drain(makeService(channelWith(content), llm), send(content));

        expect(callCount(llm)).toBe(1);
      });

      it("pose UNE carte PAR rendez-vous quand une phrase en dit deux, sans le modèle", async () => {
        const llm = makeLlmTurns([{ chunks: ["Ne doit jamais être lu."] }]);
        const suggestions = makeSuggestionRepository();
        const content = "pose-moi le dentiste vendredi à 15h et le coiffeur samedi à 10h";

        await drain(makeService(channelWith(content), llm, suggestions), send(content));

        expect(callCount(llm)).toBe(0);
        expect(suggestions.create).toHaveBeenCalledTimes(2);
        expect(suggestions.create).toHaveBeenNthCalledWith(
          1,
          USER,
          expect.objectContaining({
            kind: "create_events",
            payload: { events: [expect.objectContaining({ title: "Dentiste" })] },
          }),
          TOKEN,
        );
        expect(suggestions.create).toHaveBeenNthCalledWith(
          2,
          USER,
          expect.objectContaining({
            kind: "create_events",
            payload: { events: [expect.objectContaining({ title: "Coiffeur" })] },
          }),
          TOKEN,
        );
      });

      it("ne bâtit aucune carte quand le jour et la date se contredisent, et pose la question", async () => {
        const llm = makeLlmTurns([{ chunks: ["Ne doit jamais être lu."] }]);
        const suggestions = makeSuggestionRepository();
        const content = "ajoute une tâche samedi 18 décembre à 10h : test";

        const events = await drain(
          makeService(channelWith(content), llm, suggestions),
          send(content),
        );

        expect(callCount(llm)).toBe(0);
        expect(suggestions.create).not.toHaveBeenCalled();
        const text = events.flatMap((e) => (e.type === "text" ? [e.text] : [])).join("");
        expect(text).toBe("Vendredi 18 ou samedi 19 ?");
      });
    });

    it("ouvre et ferme le volet sur ordre, sans carte ni appel au modèle", async () => {
      for (const [content, action, answer] of [
        [
          "ouvre-moi le volet calendrier todo",
          "open",
          "Voilà. [Voir le calendrier](/calendar?view=todo)",
        ],
        ["ferme-le", "close", "C'est fermé."],
      ] as const) {
        const llm = makeLlmTurns([{ chunks: ["Ne doit jamais être lu."] }]);
        const suggestions = makeSuggestionRepository();
        const repo = makeRepository({
          findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
          listMessages: jest.fn().mockResolvedValue({
            items: [makeMessage({ id: "msg-user", role: "user", content })],
            nextCursor: null,
          }),
        });

        const events = await drain(makeService(repo, llm, suggestions), {
          content,
          inputMode: "text",
          attachmentIds: [],
        });

        expect(callCount(llm)).toBe(0);
        expect(suggestions.create).not.toHaveBeenCalled();
        expect(events).toContainEqual(
          action === "open"
            ? { type: "navigate", action, page: true }
            : { type: "navigate", action },
        );
        expect(events.filter((event) => event.type === "text").map((event) => event.text)).toEqual([
          answer,
        ]);
      }
    });

    it("accuse « test » et « merci » en une ligne dans le canal, sans appeler le modèle", async () => {
      for (const [content, answer] of [
        ["Test", "Je suis là."],
        ["Merci", "Avec plaisir."],
      ] as const) {
        const llm = makeLlmTurns([{ chunks: ["Ne doit jamais être lu."] }]);
        const repo = makeRepository({
          findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
          listMessages: jest.fn().mockResolvedValue({
            items: [makeMessage({ id: "msg-user", role: "user", content })],
            nextCursor: null,
          }),
        });

        const events = await drain(makeService(repo, llm, makeSuggestionRepository()), {
          content,
          inputMode: "text",
          attachmentIds: [],
        });

        expect(callCount(llm)).toBe(0);
        expect(events.filter((event) => event.type === "text").map((event) => event.text)).toEqual([
          answer,
        ]);
      }
    });

    it("laisse le modèle répondre à « test » dans une conversation classique", async () => {
      const content = "Test";
      const llm = makeLlmTurns([{ chunks: ["Bien reçu."] }]);
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "chat" })),
        listMessages: jest.fn().mockResolvedValue({
          items: [makeMessage({ id: "msg-user", role: "user", content })],
          nextCursor: null,
        }),
      });

      await drain(makeService(repo, llm, makeSuggestionRepository()), {
        content,
        inputMode: "text",
        attachmentIds: [],
      });

      expect(callCount(llm)).toBe(1);
    });

    it("ouvre le calendrier quand le modèle appelle open_calendar, sans second appel ni carte", async () => {
      const content = "j'aimerais jeter un oeil à mes tâches";
      const llm = makeLlmTurns([
        { toolCalls: [{ id: "call-open", name: "open_calendar", input: {} }] },
        { chunks: ["Ne doit jamais être lu."] },
      ]);
      const suggestions = makeSuggestionRepository();
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
        listMessages: jest.fn().mockResolvedValue({
          items: [makeMessage({ id: "msg-user", role: "user", content })],
          nextCursor: null,
        }),
      });

      const events = await drain(makeService(repo, llm, suggestions), {
        content,
        inputMode: "text",
        attachmentIds: [],
      });

      expect(callCount(llm)).toBe(1);
      expect(suggestions.create).not.toHaveBeenCalled();
      expect(events).toContainEqual({ type: "navigate", action: "open", page: true });
      expect(events.filter((event) => event.type === "text").map((event) => event.text)).toEqual(
        [],
      );
    });

    it("ouvre le volet puis pose le rendez-vous d'un ordre composé, sans appeler le modèle", async () => {
      const content = "ouvre le calendrier et note-moi un rendez-vous jeudi à 15h : dentiste";
      const llm = makeLlmTurns([{ chunks: ["Ne doit jamais être lu."] }]);
      const suggestions = makeSuggestionRepository();
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
        listMessages: jest.fn().mockResolvedValue({
          items: [makeMessage({ id: "msg-user", role: "user", content })],
          nextCursor: null,
        }),
      });

      const events = await drain(makeService(repo, llm, suggestions), {
        content,
        inputMode: "text",
        attachmentIds: [],
      });

      expect(callCount(llm)).toBe(0);
      expect(events).toContainEqual({ type: "navigate", action: "open" });
      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({ kind: "create_events" }),
        TOKEN,
      );
    });

    it("n'affiche pas un appel d'outil recopié en JSON dans la réponse", async () => {
      const llm = makeLlm([
        '{"name": "suggest_update_settings", "arguments": "{\\"openRightPanel\\": true}"} Je ne sais pas faire ça.',
      ]);
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
      });

      const events = await drain(makeService(repo, llm), {
        content: "Salut",
        inputMode: "text",
        attachmentIds: [],
      });

      // Yann, 18 décembre : le JSON s'affichait tel quel dans le fil.
      const shown = events
        .filter((event) => event.type === "text")
        .map((event) => event.text)
        .join("");
      expect(shown).not.toContain("openRightPanel");
      expect(shown).not.toContain('"name"');
    });

    it("annonce une proposition dès que le modèle commence à la préparer", async () => {
      const llm = makeLlm(
        ["Je te la pose demain à 10h ?"],
        [
          {
            id: "call-1",
            name: "suggest_task_list",
            input: {
              message: "Je te la pose demain à 10h ?",
              lists: [{ title: "PRO", kind: "todo", items: [{ title: "Appeler Patrick" }] }],
            },
          },
        ],
      );
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
      });

      const events = await drain(makeService(repo, llm), {
        content: "Ajoute demain 10h, titre PRO : appeler Patrick",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(events.filter((event) => event.type === "proposing")).toHaveLength(1);
    });

    describe("horloge donnée au modèle (fuseau du profil)", () => {
      async function systemAt(instant: string): Promise<string> {
        jest.setSystemTime(new Date(instant));
        const llm = makeLlm();
        const repo = makeRepository({
          findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
        });
        await drain(makeService(repo, llm), {
          content: "Que dois-je faire ?",
          inputMode: "text",
          attachmentIds: [],
        });
        return lastRequest(llm).system ?? "";
      }

      it("cite l'heure murale de Paris, pas celle d'UTC (15h13 à Paris, jamais « 13:13 »)", async () => {
        const system = await systemAt("2026-12-15T14:13:00.000Z");

        expect(system).toContain("mardi 15 décembre 2026 à 15:13");
        expect(system).not.toContain("14:13");
      });

      it("donne le bon jour quand il est déjà demain à Paris mais encore hier en UTC", async () => {
        const system = await systemAt("2026-12-17T23:30:00.000Z");

        expect(system).toContain("vendredi 18 décembre 2026 à 00:30");
        expect(system).toContain("Les jours qui viennent : samedi 19 décembre 2026");
      });

      it("ne saute pas un jour la nuit du passage à l'heure d'été", async () => {
        // 23h30 à Paris le samedi 27 mars 2027 : demain est le dimanche 28, pas le lundi 29.
        const system = await systemAt("2027-03-27T22:30:00.000Z");

        expect(system).toContain(
          "Les jours qui viennent : dimanche 28 mars 2027 ; lundi 29 mars 2027",
        );
      });
    });

    it("donne l'heure exacte au modèle et lui interdit de dire qu'il ne la connaît pas", async () => {
      const llm = makeLlm();
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
      });

      await drain(makeService(repo, llm), {
        content: "Quelle heure est-il ?",
        inputMode: "text",
        attachmentIds: [],
      });

      const system = lastRequest(llm).system ?? "";
      expect(system).toContain("Nous sommes");
      expect(system).toContain("tu connais\ndonc l'heure");
    });

    it("conduit l'accueil avant de borner le canal (§6.3)", async () => {
      const llm = makeLlm();

      await drain(
        makeService(
          makeRepository({
            findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
          }),
          llm,
          makeSuggestionRepository(),
          makeFolderRepository(),
          makeUserRepository({}, { onboardingCompletedAt: null }),
        ),
        { content: "Je monte une boîte de menuiserie.", inputMode: "text", attachmentIds: [] },
      );

      const system = lastRequest(llm).system ?? "";
      expect(system).toContain("vient de créer son compte");
      // Le bornage du canal ferait ouvrir une conversation dédiée au premier
      // projet évoqué, alors que l'accueil cherche justement à en entendre parler.
      expect(system).not.toContain("réservé à quatre sujets");
      expect(lastRequest(llm).tools?.map((t) => t.name)).toContain("finish_onboarding");
    });

    it("propose des dossiers pour un projet évoqué pendant l'accueil (§12.1)", async () => {
      const llm = makeLlm();

      await drain(
        makeService(
          makeRepository({
            findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
          }),
          llm,
          makeSuggestionRepository(),
          makeFolderRepository(),
          makeUserRepository({}, { onboardingCompletedAt: null }),
        ),
        {
          content: "Je refais tout mon jardin ce printemps.",
          inputMode: "text",
          attachmentIds: [],
        },
      );

      expect(lastRequest(llm).tools?.map((t) => t.name)).toContain("suggest_project_folders");
    });

    it("enregistre ce que l'accueil a appris et le clôt (§6.3, A.13)", async () => {
      const users = makeUserRepository({}, { onboardingCompletedAt: null });
      const suggestions = makeSuggestionRepository();
      const llm = makeLlm(
        ["Merci, c'est noté."],
        [
          {
            id: "call-1",
            name: "finish_onboarding",
            input: { memory: "Menuisier à son compte, monte son atelier." },
          },
        ],
      );

      await drain(
        makeService(
          makeRepository({
            findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
          }),
          llm,
          suggestions,
          makeFolderRepository(),
          users,
        ),
      );

      expect(users.completeOnboarding).toHaveBeenCalledWith(
        USER,
        "Menuisier à son compte, monte son atelier.",
        TOKEN,
      );
      // Appliqué directement, comme le titre : on ne demande pas à l'utilisateur
      // de valider ce qu'il vient lui-même de raconter.
      expect(suggestions.create).not.toHaveBeenCalled();
    });

    it("ne clôt pas l'accueil sur une mémoire inexploitable", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);

      const users = makeUserRepository({}, { onboardingCompletedAt: null });
      const llm = makeLlm(
        ["Enchanté."],
        [{ id: "call-1", name: "finish_onboarding", input: { memory: "   " } }],
      );

      await drain(
        makeService(
          makeRepository({
            findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
          }),
          llm,
          makeSuggestionRepository(),
          makeFolderRepository(),
          users,
        ),
      );

      expect(users.completeOnboarding).not.toHaveBeenCalled();
    });

    it("n'offre plus de clore l'accueil une fois qu'il a eu lieu", async () => {
      const llm = makeLlm();

      await drain(
        makeService(
          makeRepository({
            findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
          }),
          llm,
        ),
        {
          content: "Qu'est-ce qui est important aujourd'hui ?",
          inputMode: "text",
          attachmentIds: [],
        },
      );

      expect(lastRequest(llm).tools?.map((t) => t.name)).not.toContain("finish_onboarding");
    });

    it("appelle l'assistant par le nom choisi dans les réglages (§4.5)", async () => {
      const llm = makeLlm();

      await drain(
        makeService(
          makeRepository(),
          llm,
          makeSuggestionRepository(),
          makeFolderRepository(),
          makeUserRepository({}, { preferences: makePreferences({ assistantName: "Marcel" }) }),
        ),
      );

      const system = lastRequest(llm).system ?? "";
      expect(system).toContain("Tu es Marcel");
      expect(system).not.toContain("Jean-Claude");
    });

    it("rappelle au modèle ce qu'il sait déjà de l'utilisateur (§13.4.2)", async () => {
      const llm = makeLlm();

      await drain(
        makeService(
          makeRepository(),
          llm,
          makeSuggestionRepository(),
          makeFolderRepository(),
          makeUserRepository({}, { memory: "Menuisier à son compte." }),
        ),
      );

      expect(lastRequest(llm).system ?? "").toContain("Menuisier à son compte.");
    });

    it("écrit les jours qui viennent pour que le modèle recopie « jeudi » au lieu de le calculer", async () => {
      const llm = makeLlm();

      await drain(makeService(makeRepository(), llm));

      // Mercredi 2 septembre : jeudi est le 3, pas le 4 — l'écart que le modèle
      // faisait de tête.
      const system = lastRequest(llm).system ?? "";
      expect(system).toContain("jeudi 3 septembre 2026");
      expect(system).toContain("recopie la date de cette liste");
    });

    it("ne laisse pas dire « noté » sans carte, ni confirmer en texte ce que la carte demande", async () => {
      const llm = makeLlm();

      await drain(makeService(makeRepository(), llm));

      const system = lastRequest(llm).system ?? "";
      expect(system).toContain("sans carte, rien n'est noté");
      expect(system).toContain("la carte est la demande de confirmation");
    });

    it("date le tour de dialogue dans le fuseau du profil", async () => {
      const llm = makeLlm();

      await drain(makeService(makeRepository(), llm));

      // Sans ce repère, une échéance déduite de « lundi prochain » tombe sur
      // l'horizon d'entraînement du modèle plutôt que sur le calendrier réel.
      const system = lastRequest(llm).system ?? "";
      expect(system).toContain("mercredi 2 septembre 2026 à 14:30");
      expect(system).toContain("Europe/Paris");
    });

    it("annonce l'heure du fuseau choisi, pas celle du serveur", async () => {
      const llm = makeLlm();

      await drain(
        makeService(
          makeRepository(),
          llm,
          makeSuggestionRepository(),
          makeFolderRepository(),
          makeUserRepository({}, { preferences: makePreferences({ timezone: "Pacific/Tahiti" }) }),
        ),
      );

      expect(lastRequest(llm).system ?? "").toContain("Pacific/Tahiti");
      expect(lastRequest(llm).system ?? "").not.toContain("à 14:30");
    });

    it("garde le tour de dialogue quand le fuseau enregistré est illisible", async () => {
      const llm = makeLlm();
      const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);

      await drain(
        makeService(
          makeRepository(),
          llm,
          makeSuggestionRepository(),
          makeFolderRepository(),
          makeUserRepository({}, { preferences: makePreferences({ timezone: "Terre/Milieu" }) }),
        ),
      );

      // Une consigne datée sur le fuseau par défaut vaut mieux qu'un tour perdu.
      expect(lastRequest(llm).system ?? "").toContain("2 septembre 2026");
      expect(warn).toHaveBeenCalled();
      warn.mockRestore();
    });

    it("donne au modèle le nom sous lequel s'adresser à l'utilisateur", async () => {
      const llm = makeLlm();

      await drain(makeService(makeRepository(), llm));

      expect(lastRequest(llm).system ?? "").toContain("L'utilisateur s'appelle Clarisse.");
    });

    it("n'annonce aucun nom quand le profil n'en porte pas", async () => {
      const llm = makeLlm();

      await drain(
        makeService(
          makeRepository(),
          llm,
          makeSuggestionRepository(),
          makeFolderRepository(),
          makeUserRepository({}, { displayName: null }),
        ),
      );

      expect(lastRequest(llm).system ?? "").not.toContain("L'utilisateur s'appelle");
    });

    it("laisse une conversation classique sans bornage de périmètre", async () => {
      const llm = makeLlm();

      await drain(makeService(makeRepository(), llm), {
        content: "Une recette de tarte ?",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(lastRequest(llm).system ?? "").not.toContain("réservé à quatre sujets");
    });

    it("expose les outils de suggestion au modèle sans jamais les exécuter (§12.1)", async () => {
      const llm = makeLlm();
      const repo = makeRepository();

      await drain(makeService(repo, llm), {
        content: "Il me faut du terreau et des bulbes.",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(lastRequest(llm).tools?.map((t) => t.name)).toContain("suggest_task_list");
      // Seuls les deux messages du tour sont écrits : aucune todoliste n'est
      // créée à la volée. L'assistant propose, il n'exécute pas.
      expect(repo.appendMessage).toHaveBeenCalledTimes(2);
    });

    it("pousse le modèle à proposer une action après coup, même hors sujet actionnable explicite (A.8)", async () => {
      const llm = makeLlm();

      await drain(makeService(makeRepository(), llm), {
        content: "Il me faut du terreau et des bulbes.",
        inputMode: "text",
        attachmentIds: [],
      });

      // Le trou identifié dans #20 : le modèle ne fait alors que repérer du
      // contenu déjà actionnable, jamais déduire une suite après avoir
      // répondu sur un sujet qui n'en a lui-même rien d'actionnable.
      expect(lastRequest(llm).system ?? "").toContain(
        "Prends aussi les devants une fois la réponse donnée",
      );
    });

    it("ne propose pas de compléter une liste quand le fil n'en a produit aucune", async () => {
      const llm = makeLlm();

      await drain(makeService(makeRepository(), llm), {
        content: "Il me faut des courses pour samedi.",
        inputMode: "text",
        attachmentIds: [],
      });

      // Sans liste à compléter, l'outil n'aurait aucun identifiant à recevoir
      // et le modèle en inventerait un.
      const tools = lastRequest(llm).tools?.map((t) => t.name) ?? [];
      expect(tools).toContain("suggest_task_list");
      expect(tools).not.toContain("suggest_task_list_items");
      expect(tools).not.toContain("suggest_update_task_items");
    });

    it("donne au modèle de quoi compléter une liste déjà née du fil", async () => {
      const llm = makeLlm();
      const list = makeTaskList({
        tasks: [
          makeTaskListItem({ id: "task-1", title: "Pain" }),
          makeTaskListItem({ id: "task-2", title: "Lait", parentId: "task-1" }),
        ],
      });

      await drain(
        makeService(
          makeRepository(),
          llm,
          makeSuggestionRepository(),
          makeFolderRepository(),
          makeUserRepository(),
          makeCalendarRepository(),
          makeTaskRepository([list]),
        ),
        { content: "Complète la liste.", inputMode: "text", attachmentIds: [] },
      );

      const tools = lastRequest(llm).tools?.map((t) => t.name) ?? [];
      expect(tools).toContain("suggest_task_list_items");
      expect(tools).toContain("suggest_update_task_items");

      // Sans le contenu ni l'identifiant, « complète la liste » n'a rien à
      // désigner : le modèle rappelle l'outil de création et propose une
      // seconde liste homonyme.
      const system = lastRequest(llm).system ?? "";
      expect(system).toContain(list.id);
      expect(system).toContain("identifiant task-1 : Pain");
      expect(system).toContain("> identifiant task-2 : Lait");
    });

    it("rappelle au modèle de ne pas reproposer ce qui a déjà été accepté", async () => {
      const llm = makeLlm();
      const suggestions = makeSuggestionRepository({
        listForConversation: jest.fn().mockResolvedValue([
          makeSuggestion({
            kind: "create_task_list",
            status: "accepted",
            message: "Je te l'organise ?",
          }),
        ]),
      });

      await drain(makeService(makeRepository(), llm, suggestions), {
        content: "Complète la liste.",
        inputMode: "text",
        attachmentIds: [],
      });

      const system = lastRequest(llm).system ?? "";
      expect(system).toContain("Ne repropose pas de toi-même ce qui a été accepté");
      // Yann, 17 décembre : la même tâche, acceptée puis supprimée, ne pouvait plus être redemandée.
      expect(system).toContain("quand l'utilisateur redemande lui-même la chose");
    });

    it("n'expose au canal permanent que les outils de son périmètre (A.10)", async () => {
      const llm = makeLlm();
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
      });

      await drain(makeService(repo, llm), {
        content: "Aide-moi à ranger mon espace.",
        inputMode: "text",
        attachmentIds: [],
      });

      const tools = lastRequest(llm).tools?.map((t) => t.name) ?? [];
      expect(tools).toContain("suggest_project_folders");
      expect(tools).toContain("open_new_conversation");
      expect(tools).not.toContain("suggest_folders");
      expect(tools).not.toContain("suggest_task_list_items");
    });

    it("laisse le canal permanent proposer rendez-vous et todolistes (A.10)", async () => {
      const llm = makeLlm();
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
      });

      await drain(makeService(repo, llm), {
        content: "Note-moi le dentiste jeudi à 15h.",
        inputMode: "text",
        attachmentIds: [],
      });

      const request = lastRequest(llm);
      const tools = request.tools?.map((t) => t.name) ?? [];
      expect(tools).toEqual(
        expect.arrayContaining(["suggest_events", "suggest_recurring_event", "suggest_task_list"]),
      );
      expect(request.system ?? "").toContain("appelle `suggest_events`");
      expect(request.system ?? "").toContain("appelle `suggest_task_list`");
    });

    it("retire au canal permanent l'outil d'un rendez-vous déjà proposé en attente", async () => {
      const llm = makeLlm();
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
      });
      const suggestions = makeSuggestionRepository({
        listForConversation: jest
          .fn()
          .mockResolvedValue([makeSuggestion({ kind: "create_events", status: "pending" })]),
      });

      await drain(makeService(repo, llm, suggestions), {
        content: "Et le coiffeur vendredi ?",
        inputMode: "text",
        attachmentIds: [],
      });

      const tools = lastRequest(llm).tools?.map((t) => t.name) ?? [];
      expect(tools).not.toContain("suggest_events");
      expect(tools).toContain("suggest_task_list");
    });

    it("ne propose ni rendez-vous ni todoliste pendant l'accueil (A.13)", async () => {
      const llm = makeLlm();
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
      });

      await drain(
        makeService(
          repo,
          llm,
          makeSuggestionRepository(),
          makeFolderRepository(),
          makeUserRepository({}, { onboardingCompletedAt: null }),
        ),
        { content: "Bonjour", inputMode: "text", attachmentIds: [] },
      );

      const tools = lastRequest(llm).tools?.map((t) => t.name) ?? [];
      expect(tools).toContain("finish_onboarding");
      expect(tools).not.toContain("suggest_events");
      expect(tools).not.toContain("suggest_task_list");
    });

    it("transforme un appel d'outil en proposition en attente (§12.1)", async () => {
      const suggestions = makeSuggestionRepository();
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
      });
      const llm = makeLlm(
        ["Je peux structurer ça."],
        [
          {
            id: "call-1",
            name: "suggest_project_folders",
            input: {
              message: "Je te crée un dossier Jardin ?",
              folders: [{ name: "Jardin", children: [{ name: "ACHAT", purpose: "purchase" }] }],
            },
          },
        ],
      );

      await drain(makeService(repo, llm, suggestions), {
        content: "Je me lance dans le jardin.",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          conversationId: "conv-1",
          kind: "create_project_folders",
          message: "Je te crée un dossier Jardin ?",
        }),
        TOKEN,
      );

      // La proposition est écrite, les dossiers ne le sont pas : le tour n'a
      // produit que les deux messages du dialogue.
      expect(repo.appendMessage).toHaveBeenCalledTimes(2);
    });

    it("capture les suggestions suivantes même quand l'une d'elles échoue à s'enregistrer", async () => {
      jest.spyOn(console, "error").mockImplementation(() => undefined);
      const suggestions = makeSuggestionRepository({
        create: jest
          .fn()
          .mockRejectedValueOnce(new Error("contrainte de la table non satisfaite"))
          .mockResolvedValue(makeSuggestion()),
      });
      const llm = makeLlm(
        ["Je m'en occupe."],
        [
          {
            id: "call-1",
            name: "suggest_task_list",
            input: {
              message: "Je t'organise les achats ?",
              lists: [{ title: "Achats jardin", kind: "shopping", items: [{ title: "Terreau" }] }],
            },
          },
          {
            id: "call-2",
            name: "suggest_folders",
            input: { message: "Je range ça dans Jardin ?", newFolders: [{ name: "Jardin" }] },
          },
        ],
      );

      const events = await drain(makeService(makeRepository(), llm, suggestions), {
        content: "Je me lance dans le jardin.",
        inputMode: "text",
        attachmentIds: [],
      });

      // Sans isolement, l'échec de la première capture aurait interrompu la
      // boucle et emporté avec lui la seconde proposition, jamais capturée —
      // exactement le symptôme rapporté (« l'IA ne propose que le 1er choix »).
      expect(suggestions.create).toHaveBeenCalledTimes(2);
      expect(suggestions.create).toHaveBeenNthCalledWith(
        2,
        USER,
        expect.objectContaining({ kind: "assign_folders" }),
        TOKEN,
      );
      // Le tour reste exploitable malgré l'échec : la réponse est bien écrite.
      expect(events.some((event) => event.type === "done")).toBe(true);
      jest.restoreAllMocks();
    });

    it("propose la bascule sans ouvrir la conversation dédiée (A.10)", async () => {
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
      });
      const llm = makeLlm(
        [],
        [
          {
            id: "call-1",
            name: "open_new_conversation",
            input: { title: "Itinéraire en Bretagne" },
          },
        ],
      );

      await drain(makeService(repo, llm), {
        content: "Propose-moi un itinéraire de 5 jours en Bretagne.",
        inputMode: "text",
        attachmentIds: [],
      });

      // Rien n'est ouvert tant que l'utilisateur n'a pas validé : la
      // proposition voyage sur le message qui l'annonce.
      expect(repo.create).not.toHaveBeenCalled();
      expect(repo.appendMessage).toHaveBeenLastCalledWith(
        "conv-1",
        USER,
        expect.objectContaining({
          role: "assistant",
          redirectTitle: "Itinéraire en Bretagne",
        }),
        TOKEN,
      );
    });

    it("annonce la bascule dans les mêmes termes, quoi qu'écrive le modèle", async () => {
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
      });
      const llm = makeLlm(
        ["Alors, pour la Bretagne, je te conseille de commencer par Saint-Malo…"],
        [
          {
            id: "call-1",
            name: "open_new_conversation",
            input: { title: "Itinéraire en Bretagne" },
          },
        ],
      );

      await drain(makeService(repo, llm), {
        content: "Propose-moi un itinéraire de 5 jours en Bretagne.",
        inputMode: "text",
        attachmentIds: [],
      });

      // C'est ce message qui porte la validation : il doit être le même à
      // chaque bascule, et non le début d'une réponse hors périmètre.
      expect(repo.appendMessage).toHaveBeenLastCalledWith(
        "conv-1",
        USER,
        expect.objectContaining({
          content: "Ce sujet mérite une conversation dédiée. On y bascule ?",
        }),
        TOKEN,
      );
    });

    it("ne transforme pas la bascule en proposition à valider", async () => {
      const suggestions = makeSuggestionRepository();
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
      });
      const llm = makeLlm(
        ["J'ouvre un fil dédié."],
        [{ id: "call-1", name: "open_new_conversation", input: { title: "Recette de tarte" } }],
      );

      await drain(makeService(repo, llm, suggestions), {
        content: "Une recette de tarte aux pommes ?",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(suggestions.create).not.toHaveBeenCalled();
    });

    it("reste dans le canal quand le titre de bascule est inexploitable", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
      });
      const llm = makeLlm(
        ["Je regarde ça."],
        [{ id: "call-1", name: "open_new_conversation", input: { title: "   " } }],
      );

      await drain(makeService(repo, llm), { content: "?", inputMode: "text", attachmentIds: [] });

      // Proposer un fil sans titre serait plus déroutant que de ne pas basculer.
      expect(repo.appendMessage).toHaveBeenLastCalledWith(
        "conv-1",
        USER,
        expect.objectContaining({ content: "Je regarde ça." }),
        TOKEN,
      );
      jest.restoreAllMocks();
    });

    it("ouvre la conversation dédiée une fois la bascule validée", async () => {
      const proposal = makeMessage({
        id: "msg-switch",
        role: "assistant",
        content: "Ce sujet mérite une conversation dédiée. On y bascule ?",
        redirectTitle: "Itinéraire en Bretagne",
      });
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
        findMessage: jest.fn().mockResolvedValue(proposal),
        create: jest
          .fn()
          .mockResolvedValue(makeConversation({ id: "conv-2", title: "Itinéraire en Bretagne" })),
      });

      const conversation = await makeService(repo).switchToDedicatedConversation(
        "conv-1",
        USER,
        "msg-switch",
        TOKEN,
      );

      expect(conversation.id).toBe("conv-2");
      expect(repo.create).toHaveBeenCalledWith(
        USER,
        { title: "Itinéraire en Bretagne", folderIds: [] },
        "chat",
        TOKEN,
      );
      expect(repo.acceptRedirect).toHaveBeenCalledWith("msg-switch", TOKEN);
    });

    it("refuse de basculer depuis un message qui ne le propose pas", async () => {
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
        findMessage: jest
          .fn()
          .mockResolvedValue(makeMessage({ id: "msg-1", role: "assistant", content: "Bonjour." })),
      });

      await expect(
        makeService(repo).switchToDedicatedConversation("conv-1", USER, "msg-1", TOKEN),
      ).rejects.toThrow();
      expect(repo.create).not.toHaveBeenCalled();
    });

    it("retire du contexte l'échange déjà basculé", async () => {
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
        listMessages: jest.fn().mockResolvedValue({
          items: [
            makeMessage({
              id: "msg-1",
              role: "user",
              content: "Un itinéraire en Bretagne ?",
              createdAt: "2026-09-02T08:00:00.000Z",
            }),
            makeMessage({
              id: "msg-2",
              role: "assistant",
              content: "Ce sujet mérite une conversation dédiée. On y bascule ?",
              redirectTitle: "Itinéraire en Bretagne",
              redirectAcceptedAt: "2026-09-02T08:00:10.000Z",
              createdAt: "2026-09-02T08:00:05.000Z",
            }),
            makeMessage({
              id: "msg-3",
              role: "user",
              content: "Qu'est-ce que j'ai cette semaine ?",
              createdAt: "2026-09-02T09:00:00.000Z",
            }),
          ],
          nextCursor: null,
        }),
      });
      const llm = makeLlm();

      await drain(makeService(repo, llm), {
        content: "Qu'est-ce que j'ai cette semaine ?",
        inputMode: "text",
        attachmentIds: [],
      });

      // La réponse se donne dans l'autre fil : la relire ici ferait revenir le
      // canal sur un sujet dont il vient de se dessaisir.
      expect(lastRequest(llm).messages).toEqual([
        { role: "user", content: "Qu'est-ce que j'ai cette semaine ?" },
      ]);
    });

    /**
     * `generate()` relit le fil depuis `listMessages` plutôt que depuis le
     * texte transmis à `streamMessage` : c'est ce que le double doit rendre
     * pour que la commande soit reconnue, exactement comme un aller-retour
     * réel en base l'aurait fait.
     */
    function withLastUserMessage(content: string): IConversationRepository {
      return makeRepository({
        listMessages: jest.fn().mockResolvedValue({
          items: [makeMessage({ id: "m1", role: "user", content })],
          nextCursor: null,
        }),
      });
    }

    describe("rangement mis de côté (Yann, 4 décembre)", () => {
      it("n'expose pas l'outil de rangement et ne demande pas de proposer un dossier", async () => {
        const repo = makeRepository();
        const llm = makeLlm();

        await drain(
          makeService(
            repo,
            llm,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            false,
          ),
          {
            content: "Ajoute une tâche tous les jours à midi",
            inputMode: "text",
            attachmentIds: [],
          },
        );

        const request = lastRequest(llm);
        expect(request.tools?.map((tool) => tool.name)).not.toContain("suggest_folders");
        expect(request.system).not.toContain("Elle n'est rangée dans aucun dossier");
        expect(request.system).not.toContain("pour proposer où la ranger");
      });

      it("répond à /ranger par un texte fixe, sans appeler le modèle", async () => {
        const repo = withLastUserMessage("/ranger Santé");
        const llm = makeLlm();

        await drain(
          makeService(
            repo,
            llm,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            false,
          ),
          { content: "/ranger Santé", inputMode: "text", attachmentIds: [] },
        );

        expect(llm.stream).not.toHaveBeenCalled();
        const call = (repo.appendMessage as jest.Mock).mock.calls[1] as [
          string,
          string,
          { content: string },
          string,
        ];
        expect(call[2].content).toContain("Sans dossier");
      });
    });

    describe("commande /aide", () => {
      it("répond par un texte fixe sans appeler le modèle", async () => {
        const repo = withLastUserMessage("/aide");
        const llm = makeLlm();

        const events = await drain(makeService(repo, llm), {
          content: "/aide",
          inputMode: "text",
          attachmentIds: [],
        });

        expect(llm.stream).not.toHaveBeenCalled();
        expect(events.map((e) => e.type)).toEqual(["message", "text", "done"]);
        expect(repo.appendMessage).toHaveBeenNthCalledWith(
          2,
          "conv-1",
          USER,
          expect.objectContaining({ role: "assistant", provider: null, model: null }),
          TOKEN,
        );
      });

      it("répond de la même façon, quel que soit le texte tapé après la commande", async () => {
        const repo = withLastUserMessage("/aide comment ça marche");

        await drain(makeService(repo, makeLlm()), {
          content: "/aide comment ça marche",
          inputMode: "text",
          attachmentIds: [],
        });

        const call = (repo.appendMessage as jest.Mock).mock.calls[1] as [
          string,
          string,
          { content: string },
          string,
        ];
        expect(call[2].content).toContain("Commandes : /todo, /planifier, /bug, /aide.");
        // Ce que l'assistant sait faire sur ordre doit y figurer : c'était le manque signalé.
        expect(call[2].content).toContain("ouvre le calendrier");
        expect(call[2].content).toContain("coche mes tâches de ce matin");
      });
    });

    describe("commande /todo", () => {
      it("ajoute à la consigne une note qui reconnaît la commande, sans en inventer le contenu", async () => {
        const llm = makeLlm();

        await drain(makeService(withLastUserMessage("/todo liste de courses samedi"), llm), {
          content: "/todo liste de courses samedi",
          inputMode: "text",
          attachmentIds: [],
        });

        const system = lastRequest(llm).system ?? "";
        expect(system).toContain("Commande /todo");
        expect(system).toContain("« liste de courses samedi »");
      });

      it("l'ajoute aussi dans le canal permanent, qui note les todolistes (A.10)", async () => {
        const llm = makeLlm();
        const repo = makeRepository({
          findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
          listMessages: jest.fn().mockResolvedValue({
            items: [
              makeMessage({ id: "m1", role: "user", content: "/todo liste de courses samedi" }),
            ],
            nextCursor: null,
          }),
        });

        await drain(makeService(repo, llm), {
          content: "/todo liste de courses samedi",
          inputMode: "text",
          attachmentIds: [],
        });

        expect(lastRequest(llm).system ?? "").toContain("Commande /todo");
      });

      it("ne l'ajoute pas quand la détection proactive de todolistes est désactivée (A.10)", async () => {
        const llm = makeLlm();

        await drain(
          makeService(
            withLastUserMessage("/todo liste de courses samedi"),
            llm,
            makeSuggestionRepository(),
            makeFolderRepository(),
            makeUserRepository({ proactiveTaskDetection: false }),
          ),
          { content: "/todo liste de courses samedi", inputMode: "text", attachmentIds: [] },
        );

        expect(lastRequest(llm).system ?? "").not.toContain("Commande /todo");
      });
    });

    describe("commande /ranger", () => {
      it("ajoute à la consigne une note qui reconnaît la commande", async () => {
        const llm = makeLlm();

        await drain(makeService(withLastUserMessage("/ranger Jardin"), llm), {
          content: "/ranger Jardin",
          inputMode: "text",
          attachmentIds: [],
        });

        const system = lastRequest(llm).system ?? "";
        expect(system).toContain("Commande /ranger");
        expect(system).toContain("« Jardin »");
      });

      it("ne l'ajoute pas dans le canal permanent, où le rangement ne s'applique pas (A.10)", async () => {
        const llm = makeLlm();
        const repo = makeRepository({
          findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
          listMessages: jest.fn().mockResolvedValue({
            items: [makeMessage({ id: "m1", role: "user", content: "/ranger Jardin" })],
            nextCursor: null,
          }),
        });

        await drain(makeService(repo, llm), {
          content: "/ranger Jardin",
          inputMode: "text",
          attachmentIds: [],
        });

        expect(lastRequest(llm).system ?? "").not.toContain("Commande /ranger");
      });
    });

    describe("commande /planifier", () => {
      it("ajoute à la consigne une note qui reconnaît la commande, sans en inventer la récurrence", async () => {
        const llm = makeLlm();

        await drain(
          makeService(withLastUserMessage("/planifier kiné tous les mardis à 18h"), llm),
          {
            content: "/planifier kiné tous les mardis à 18h",
            inputMode: "text",
            attachmentIds: [],
          },
        );

        const system = lastRequest(llm).system ?? "";
        expect(system).toContain("Commande /planifier");
        expect(system).toContain("« kiné tous les mardis à 18h »");
      });

      it("l'ajoute aussi dans le canal permanent, qui note les rendez-vous (A.10)", async () => {
        const llm = makeLlm();
        const repo = makeRepository({
          findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
          listMessages: jest.fn().mockResolvedValue({
            items: [
              makeMessage({
                id: "m1",
                role: "user",
                content: "/planifier kiné tous les mardis à 18h",
              }),
            ],
            nextCursor: null,
          }),
        });

        await drain(makeService(repo, llm), {
          content: "/planifier kiné tous les mardis à 18h",
          inputMode: "text",
          attachmentIds: [],
        });

        expect(lastRequest(llm).system ?? "").toContain("Commande /planifier");
      });
    });

    describe("commande /bug", () => {
      it("ajoute à la consigne une note qui reconnaît la commande, dans le canal permanent (A.10)", async () => {
        const llm = makeLlm();
        const repo = makeRepository({
          findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
          listMessages: jest.fn().mockResolvedValue({
            items: [
              makeMessage({
                id: "m1",
                role: "user",
                content: "/bug le bouton d'envoi ne répond plus",
              }),
            ],
            nextCursor: null,
          }),
        });

        await drain(makeService(repo, llm), {
          content: "/bug le bouton d'envoi ne répond plus",
          inputMode: "text",
          attachmentIds: [],
        });

        const system = lastRequest(llm).system ?? "";
        expect(system).toContain("Commande /bug");
        expect(system).toContain("« le bouton d'envoi ne répond plus »");
      });

      it("ne l'ajoute pas dans une conversation classique, où le signalement de bug est hors périmètre", async () => {
        const llm = makeLlm();

        await drain(
          makeService(withLastUserMessage("/bug le bouton d'envoi ne répond plus"), llm),
          {
            content: "/bug le bouton d'envoi ne répond plus",
            inputMode: "text",
            attachmentIds: [],
          },
        );

        expect(lastRequest(llm).system ?? "").not.toContain("Commande /bug");
      });
    });

    it("laisse une commande inconnue suivre le tour de dialogue ordinaire", async () => {
      const llm = makeLlm();

      await drain(makeService(withLastUserMessage("/inexistante quelque chose"), llm), {
        content: "/inexistante quelque chose",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(llm.stream).toHaveBeenCalledTimes(1);
      expect(lastRequest(llm).system ?? "").not.toContain("Commande /todo");
    });

    describe("pièces jointes", () => {
      function withAttachments(
        attachments: IAttachmentRepository,
        repo: IConversationRepository = makeRepository(),
        users: IUserRepository = makeUserRepository(),
      ): ConversationService {
        return makeService(
          repo,
          makeLlm(),
          makeSuggestionRepository(),
          makeFolderRepository(),
          users,
          makeCalendarRepository(),
          makeTaskRepository(),
          attachments,
        );
      }

      /** Le fil tel que relu après la liaison : la photo est rattachée à la demande. */
      const illustratedThread = () =>
        makeRepository({
          listMessages: jest.fn().mockResolvedValue({
            items: [
              makeMessage({
                id: "msg-user",
                role: "user",
                content: "Regarde cette photo.",
                attachments: [makeAttachment({ messageId: "msg-user" })],
              }),
            ],
            nextCursor: null,
          }),
        });

      it("confie à un modèle qui lit les images le tour que le modèle actif ne saurait pas lire", async () => {
        // Le modèle du serveur des tests est hors catalogue : rien ne dit qu'il
        // lit les images. Refuser l'envoi renvoyait l'utilisateur à ses réglages.
        jest.spyOn(console, "warn").mockImplementation(() => undefined);
        const repo = illustratedThread();
        const llm = makeLlm();
        const attachments = makeAttachmentRepository({
          findByIds: jest.fn().mockResolvedValue([makeAttachment()]),
        });

        await drain(
          makeService(
            repo,
            llm,
            makeSuggestionRepository(),
            makeFolderRepository(),
            makeUserRepository(),
            makeCalendarRepository(),
            makeTaskRepository(),
            attachments,
          ),
          { content: "Regarde cette photo.", inputMode: "text", attachmentIds: ["att-1"] },
        );

        expect(lastRequest(llm).model).toBe(VISION_FALLBACK_MODEL);
        expect(repo.appendMessage).toHaveBeenCalledTimes(2);
        jest.restoreAllMocks();
      });

      it("garde le modèle des réglages quand il lit les images", async () => {
        const llm = makeLlm();
        const users = makeUserRepository(
          {},
          { preferences: makePreferences({ llmModel: "openai/gpt-5.5" }) },
        );

        await drain(
          makeService(
            illustratedThread(),
            llm,
            makeSuggestionRepository(),
            makeFolderRepository(),
            users,
            makeCalendarRepository(),
            makeTaskRepository(),
            makeAttachmentRepository({
              findByIds: jest.fn().mockResolvedValue([makeAttachment()]),
            }),
          ),
          { content: "Regarde cette photo.", inputMode: "text", attachmentIds: ["att-1"] },
        );

        expect(lastRequest(llm).model).toBe("openai/gpt-5.5");
      });

      it("refuse une pièce jointe introuvable", async () => {
        const repo = makeRepository();
        const attachments = makeAttachmentRepository({
          findByIds: jest.fn().mockResolvedValue([]),
        });

        await expect(
          drain(withAttachments(attachments, repo), {
            content: "",
            inputMode: "text",
            attachmentIds: ["att-inconnu"],
          }),
        ).rejects.toMatchObject({ status: 404 });
        expect(repo.appendMessage).not.toHaveBeenCalled();
      });

      it("refuse une pièce jointe déjà envoyée dans un autre message", async () => {
        const repo = makeRepository();
        const attachments = makeAttachmentRepository({
          findByIds: jest.fn().mockResolvedValue([makeAttachment({ messageId: "msg-autre" })]),
        });

        await expect(
          drain(withAttachments(attachments, repo), {
            content: "",
            inputMode: "text",
            attachmentIds: ["att-1"],
          }),
        ).rejects.toMatchObject({ status: 409 });
        expect(repo.appendMessage).not.toHaveBeenCalled();
      });

      it("refuse un fichier déposé dans un espace d'équipe", async () => {
        const repo = makeRepository();
        const attachments = makeAttachmentRepository({
          findByIds: jest.fn().mockResolvedValue([makeAttachment({ workspaceId: "ws-1" })]),
        });

        await expect(
          drain(withAttachments(attachments, repo), {
            content: "",
            inputMode: "text",
            attachmentIds: ["att-1"],
          }),
        ).rejects.toMatchObject({ status: 400 });
        expect(repo.appendMessage).not.toHaveBeenCalled();
      });

      it("accepte une image seule, sans texte, avec un modèle qui lit les images", async () => {
        const repo = makeRepository();
        const attachment = makeAttachment();
        const attachments = makeAttachmentRepository({
          findByIds: jest.fn().mockResolvedValue([attachment]),
        });
        const users = makeUserRepository(
          {},
          { preferences: makePreferences({ llmModel: "mistral/ministral-14b" }) },
        );

        const events = await drain(withAttachments(attachments, repo, users), {
          content: "",
          inputMode: "text",
          attachmentIds: ["att-1"],
        });

        // Fusionnées manuellement : pas encore liées en base à cet instant —
        // sans cela, la vignette apparaîtrait puis disparaîtrait jusqu'au
        // rechargement suivant.
        expect(events[0]).toEqual({
          type: "message",
          message: expect.objectContaining({ attachments: [attachment] }),
        });
        expect(attachments.linkToMessage).toHaveBeenCalledWith(["att-1"], "msg-user", TOKEN);
      });

      it("attend la liaison des pièces jointes avant de relire le fil pour générer la réponse", async () => {
        // `message_attachments` ne rejoint son message que par `message_id` :
        // relire le fil avant que l'UPDATE soit posé renverrait un message
        // sans pièce jointe, et le modèle répondrait sans l'avoir vue.
        const order: string[] = [];
        const repo = makeRepository({
          listMessages: jest.fn().mockImplementation(() => {
            order.push("listMessages");
            return Promise.resolve({
              items: [makeMessage({ id: "msg-user", role: "user", content: "Bonjour" })],
              nextCursor: null,
            });
          }),
        });
        const attachments = makeAttachmentRepository({
          findByIds: jest.fn().mockResolvedValue([makeAttachment()]),
          linkToMessage: jest.fn().mockImplementation(async () => {
            await Promise.resolve();
            await Promise.resolve();
            order.push("linkToMessage");
          }),
        });
        const users = makeUserRepository(
          {},
          { preferences: makePreferences({ llmModel: "mistral/ministral-14b" }) },
        );

        await drain(withAttachments(attachments, repo, users), {
          content: "",
          inputMode: "text",
          attachmentIds: ["att-1"],
        });

        expect(order).toEqual(["linkToMessage", "listMessages"]);
      });

      it("n'interrompt pas le tour si la liaison des pièces jointes échoue", async () => {
        const repo = makeRepository();
        const attachments = makeAttachmentRepository({
          findByIds: jest.fn().mockResolvedValue([makeAttachment()]),
          linkToMessage: jest.fn().mockRejectedValue(new Error("indisponible")),
        });
        const users = makeUserRepository(
          {},
          { preferences: makePreferences({ llmModel: "mistral/ministral-14b" }) },
        );

        const events = await drain(withAttachments(attachments, repo, users), {
          content: "",
          inputMode: "text",
          attachmentIds: ["att-1"],
        });

        expect(events.at(-1)?.type).toBe("done");
      });

      it("accepte un PDF seul, même avec un modèle qui ne lit pas les images", async () => {
        const repo = makeRepository();
        const attachment = makeAttachment({
          mimeType: "application/pdf",
          fileName: "contrat.pdf",
          extractedText: "Préavis de deux mois.",
        });
        const attachments = makeAttachmentRepository({
          findByIds: jest.fn().mockResolvedValue([attachment]),
        });

        const events = await drain(withAttachments(attachments, repo), {
          content: "",
          inputMode: "text",
          attachmentIds: ["att-1"],
        });

        expect(events[0]).toEqual({
          type: "message",
          message: expect.objectContaining({ attachments: [attachment] }),
        });
      });

      it("place le texte extrait d'un PDF avant le texte du message, dans une seule partie texte", async () => {
        const repo = makeRepository({
          listMessages: jest.fn().mockResolvedValue({
            items: [
              makeMessage({
                id: "msg-user",
                role: "user",
                content: "Voici mon bail.",
                attachments: [
                  makeAttachment({
                    mimeType: "application/pdf",
                    fileName: "contrat.pdf",
                    extractedText: "Préavis de deux mois.",
                  }),
                ],
              }),
            ],
            nextCursor: null,
          }),
        });
        const llm = makeLlm();

        await drain(makeService(repo, llm), { content: "?", inputMode: "text", attachmentIds: [] });

        expect(lastRequest(llm).messages).toEqual([
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Voici mon bail.\n\n--- contrat.pdf ---\nPréavis de deux mois.",
              },
            ],
          },
        ]);
      });

      it("combine le texte extrait d'un PDF et une image dans le même message", async () => {
        const repo = makeRepository({
          listMessages: jest.fn().mockResolvedValue({
            items: [
              makeMessage({
                id: "msg-user",
                role: "user",
                content: "Voici mon bail et une photo du logement.",
                attachments: [
                  makeAttachment({
                    id: "att-pdf",
                    mimeType: "application/pdf",
                    fileName: "contrat.pdf",
                    extractedText: "Préavis de deux mois.",
                  }),
                  makeAttachment({
                    id: "att-img",
                    url: "https://storage.example/att-img.png",
                    mimeType: "image/png",
                  }),
                ],
              }),
            ],
            nextCursor: null,
          }),
        });
        const llm = makeLlm();

        await drain(makeService(repo, llm), { content: "?", inputMode: "text", attachmentIds: [] });

        expect(lastRequest(llm).messages).toEqual([
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Voici mon bail et une photo du logement.\n\n--- contrat.pdf ---\nPréavis de deux mois.",
              },
              { type: "image", url: "https://storage.example/att-img.png", mediaType: "image/png" },
            ],
          },
        ]);
      });

      it("accepte un fichier texte seul, même avec un modèle qui ne lit pas les images", async () => {
        const repo = makeRepository();
        const attachment = makeAttachment({
          mimeType: "text/plain",
          fileName: "notes.txt",
          extractedText: "Liste de courses : pain, lait.",
        });
        const attachments = makeAttachmentRepository({
          findByIds: jest.fn().mockResolvedValue([attachment]),
        });

        const events = await drain(withAttachments(attachments, repo), {
          content: "",
          inputMode: "text",
          attachmentIds: ["att-1"],
        });

        expect(events[0]).toEqual({
          type: "message",
          message: expect.objectContaining({ attachments: [attachment] }),
        });
      });

      it("place le texte d'un fichier texte brut dans le contexte, jamais comme une partie image", async () => {
        const repo = makeRepository({
          listMessages: jest.fn().mockResolvedValue({
            items: [
              makeMessage({
                id: "msg-user",
                role: "user",
                content: "Voici mes notes.",
                attachments: [
                  makeAttachment({
                    mimeType: "text/plain",
                    fileName: "notes.txt",
                    extractedText: "Liste de courses : pain, lait.",
                  }),
                ],
              }),
            ],
            nextCursor: null,
          }),
        });
        const llm = makeLlm();

        await drain(makeService(repo, llm), { content: "?", inputMode: "text", attachmentIds: [] });

        expect(lastRequest(llm).messages).toEqual([
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Voici mes notes.\n\n--- notes.txt ---\nListe de courses : pain, lait.",
              },
            ],
          },
        ]);
      });
    });
  });

  describe("réponse écrite malgré un appel d'outil (§12.1)", () => {
    /** Une proposition de todoliste valide, telle que le modèle la rend. */
    const SUGGESTION: LlmToolCall = {
      id: "call-1",
      name: "suggest_task_list",
      input: {
        message: "Je te fais la liste du rempotage ?",
        lists: [{ title: "Rempotage", kind: "todo", items: [{ title: "Acheter du terreau" }] }],
      },
    };

    it("répond quand le modèle s'en est tenu à son appel d'outil", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const repo = makeRepository();
      const llm = makeLlmTurns([
        { toolCalls: [SUGGESTION] },
        { chunks: ["Il te faut ", "du terreau."] },
      ]);

      await drain(makeService(repo, llm), {
        content: "Que faut-il pour rempoter ?",
        inputMode: "text",
        attachmentIds: [],
      });

      // Sans ce second tour, la carte s'affichait seule et la question restait
      // sans réponse : l'utilisateur voyait sa demande ignorée.
      expect(callCount(llm)).toBe(2);
      expect(repo.appendMessage).toHaveBeenNthCalledWith(
        2,
        "conv-1",
        USER,
        expect.objectContaining({ content: "Il te faut du terreau." }),
        TOKEN,
      );
      jest.restoreAllMocks();
    });

    it("rappelle au second tour la proposition déjà affichée, sans lui rendre les outils", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const llm = makeLlmTurns([{ toolCalls: [SUGGESTION] }, { chunks: ["Voilà."] }]);

      await drain(makeService(makeRepository(), llm));

      const retry = requestAt(llm, 1);
      // Sans outils : la proposition du premier tour sera captée de toute
      // façon, la rejouer afficherait deux cartes pour un seul geste.
      expect(retry.tools).toEqual([]);
      expect(retry.system ?? "").toContain("Je te fais la liste du rempotage ?");
      jest.restoreAllMocks();
    });

    it("demande le contenu des listes proposées vides, sans relancer le modèle", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const suggestions = makeSuggestionRepository();
      const repo = makeRepository();
      // Appel relevé avec ministral-14b : rien n'a encore été listé.
      const llm = makeLlmTurns([
        {
          toolCalls: [
            {
              id: "call-1",
              name: "suggest_task_list",
              input: {
                message: "On organise ça en deux listes ?",
                lists: [
                  { title: "Courses samedi matin", kind: "shopping", items: [] },
                  { title: "Courses du dimanche", kind: "shopping", items: [] },
                ],
              },
            },
          ],
        },
      ]);

      await drain(makeService(repo, llm, suggestions));

      // Une liste d'achats se propose remplie : aucune carte, et la question porte sur
      // ce qui manque plutôt que sur l'envie d'avoir des listes.
      expect(callCount(llm)).toBe(1);
      expect(suggestions.create).not.toHaveBeenCalled();
      expect(repo.appendMessage).toHaveBeenNthCalledWith(
        2,
        "conv-1",
        USER,
        expect.objectContaining({
          content: "Qu'est-ce qu'on met dans « Courses samedi matin » et « Courses du dimanche » ?",
        }),
        TOKEN,
      );
      jest.restoreAllMocks();
    });

    it("propose une tâche réduite à son titre au lieu de demander son contenu", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const suggestions = makeSuggestionRepository();
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
      });
      // « pose-moi une tâche demain à 10h : test » (Yann, 17 décembre) : titre seul, sans lignes.
      const llm = makeLlmTurns([
        {
          chunks: ["Je te la pose demain à 10h."],
          toolCalls: [
            {
              id: "call-1",
              name: "suggest_task_list",
              input: {
                message: "Je te la pose demain à 10h.",
                lists: [{ title: "test", kind: "todo", dueAt: "2026-12-18T09:00:00.000Z" }],
              },
            },
          ],
        },
      ]);

      await drain(makeService(repo, llm, suggestions), {
        content: "pose-moi une tâche demain à 10h : test",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(suggestions.create).toHaveBeenCalled();
      expect(callCount(llm)).toBe(1);
      jest.restoreAllMocks();
    });

    it("ne présente pas au second tour une liste vide comme affichée", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const empty: LlmToolCall = {
        id: "call-2",
        name: "suggest_task_list",
        input: {
          message: "Je te prépare la liste des courses ?",
          lists: [{ title: "Courses", kind: "shopping", items: [] }],
        },
      };
      const llm = makeLlmTurns([{ toolCalls: [SUGGESTION, empty] }, { chunks: ["Voilà."] }]);

      await drain(makeService(makeRepository(), llm));

      const reminder = requestAt(llm, 1).system ?? "";
      expect(reminder).toContain("Je te fais la liste du rempotage ?");
      expect(reminder).not.toContain("Je te prépare la liste des courses ?");
      expect(reminder).toContain("demande à l'utilisateur ce");
      jest.restoreAllMocks();
    });

    it("ne rappelle pas le modèle quand il a déjà écrit sa réponse", async () => {
      const llm = makeLlmTurns([{ chunks: ["Bien sûr."], toolCalls: [SUGGESTION] }]);

      await drain(makeService(makeRepository(), llm));

      expect(callCount(llm)).toBe(1);
    });

    it("ne rappelle pas le modèle quand la question porte déjà les réponses", async () => {
      const llm = makeLlmTurns([
        {
          toolCalls: [
            {
              id: "call-1",
              name: "ask_question",
              input: { question: "On part sur quel angle ?", choices: ["Le mien", "Le vôtre"] },
            },
          ],
        },
      ]);

      await drain(makeService(makeRepository(), llm));

      // La question est affichée telle quelle : un second tour la doublerait.
      expect(callCount(llm)).toBe(1);
    });

    it("ne rappelle pas le modèle quand la bascule est annoncée (A.10)", async () => {
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
      });
      const llm = makeLlmTurns([
        {
          toolCalls: [
            { id: "call-1", name: "open_new_conversation", input: { title: "Recette de tarte" } },
          ],
        },
      ]);

      await drain(makeService(repo, llm));

      // L'annonce de bascule vient du serveur : le modèle doit justement se
      // taire, et la réponse sera donnée dans l'autre fil.
      expect(callCount(llm)).toBe(1);
    });

    it("garde la proposition quand le rattrapage échoue", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      jest.spyOn(console, "error").mockImplementation(() => undefined);
      const suggestions = makeSuggestionRepository();
      const repo = makeRepository();
      const llm = makeLlmTurns([{ toolCalls: [SUGGESTION] }, { fails: true }]);

      await drain(makeService(repo, llm, suggestions));

      // Le tour reste exploitable sans le second texte ; le faire échouer
      // perdrait la proposition avec lui.
      expect(suggestions.create).toHaveBeenCalled();
      expect(repo.appendMessage).toHaveBeenCalledTimes(1);
      jest.restoreAllMocks();
    });
  });

  describe("appels d'outils recopiés en fin de réponse", () => {
    /** Texte persisté pour la réponse de l'assistant. */
    const savedContent = (repo: IConversationRepository) =>
      ((repo.appendMessage as jest.Mock).mock.calls[1] as [string, string, { content: string }])[2]
        .content;
    const streamed = (events: MessageStreamEvent[]) =>
      events.flatMap((event) => (event.type === "text" ? [event.text] : [])).join("");

    beforeEach(() => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
    });
    afterEach(() => jest.restoreAllMocks());

    it("retire la ligne `ask_question` écrite sous la question, à l'écran comme en base", async () => {
      const repo = makeRepository();
      const llm = makeLlm(
        ["Tu veux que je te rappelle les dates ?\n", "`ask_", "question`"],
        [
          {
            id: "call-1",
            name: "ask_question",
            input: { question: "Je te rappelle les dates ?", choices: ["Oui", "Non"] },
          },
        ],
      );

      const events = await drain(makeService(repo, llm));

      expect(streamed(events)).not.toContain("ask_question");
      expect(savedContent(repo)).toBe("Tu veux que je te rappelle les dates ?");
      expect(repo.appendMessage).toHaveBeenNthCalledWith(
        2,
        "conv-1",
        USER,
        expect.objectContaining({ choices: ["Oui", "Non"] }),
        TOKEN,
      );
    });

    it("fait d'un bloc <ask_question> écrit en texte des réponses à choisir d'un appui", async () => {
      const repo = makeRepository();
      const llm = makeLlm([
        "Je t'organise ça ?\n<ask_",
        "question>\nOn fait :\n- Une todoliste pour les étapes\n",
        "- Une liste d'achats\n- Les deux\n</ask_question>",
      ]);

      const events = await drain(makeService(repo, llm));

      expect(streamed(events)).toBe("Je t'organise ça ?\n");
      expect(repo.appendMessage).toHaveBeenNthCalledWith(
        2,
        "conv-1",
        USER,
        expect.objectContaining({
          content: "Je t'organise ça ?",
          choices: ["Une todoliste pour les étapes", "Une liste d'achats", "Les deux"],
          question: "On fait :",
        }),
        TOKEN,
      );
    });

    it("fait d'une ligne *ask_question* suivie d'une liste numérotée des réponses à choisir", async () => {
      // Réponse relevée telle quelle avec ministral-14b.
      const repo = makeRepository();
      const llm = makeLlm([
        'Je propose de créer un dossier **"Impôts"**. Tu veux des sous-dossiers ?\n\n*ask_',
        'question*\nTu veux :\n1. Un dossier **"Impôts"** simple, sans sous-dossiers.\n',
        '2. Un dossier **"Impôts"** avec des sous-dossiers pour mieux organiser.',
      ]);

      const events = await drain(makeService(repo, llm));

      expect(streamed(events)).not.toContain("ask_question");
      expect(repo.appendMessage).toHaveBeenNthCalledWith(
        2,
        "conv-1",
        USER,
        expect.objectContaining({
          content: 'Je propose de créer un dossier **"Impôts"**. Tu veux des sous-dossiers ?',
          choices: [
            'Un dossier "Impôts" simple, sans sous-dossiers.',
            'Un dossier "Impôts" avec des sous-dossiers pour mieux organiser.',
          ],
          question: "Tu veux :",
        }),
        TOKEN,
      );
    });

    it("filtre aussi la relance écrite après un appel d'outil sans texte", async () => {
      // Réponse relevée telle quelle avec ministral-14b : le premier appel
      // propose des listes sans un mot, la relance recopie `ask_question`.
      const repo = makeRepository();
      const llm = makeLlmTurns([
        {
          toolCalls: [
            {
              id: "call-1",
              name: "suggest_task_list",
              input: { message: "Je te les organise ?", lists: [] },
            },
          ],
        },
        {
          chunks: [
            "**ask_question**\nTu veux que je crée **deux listes séparées** pour samedi :\n",
            "1. Une pour les **courses du matin** (avec rappels si besoin).\n",
            "2. Une pour les **devoirs de l’après-midi** (avec rappels si besoin).\n\n",
            "Ou bien préfères-tu :\n- **Une seule liste** avec les deux sections mélangées ?\n",
            "- **Aucune liste automatique** et que je te propose juste un modèle à recopier ?",
          ],
        },
      ]);

      const events = await drain(makeService(repo, llm));

      expect(streamed(events)).not.toContain("ask_question");
      expect(repo.appendMessage).toHaveBeenNthCalledWith(
        2,
        "conv-1",
        USER,
        expect.objectContaining({
          content: "Tu veux que je crée deux listes séparées pour samedi :",
          question: "Tu veux que je crée deux listes séparées pour samedi :",
          choices: [
            "Une pour les courses du matin (avec rappels si besoin).",
            "Une pour les devoirs de l’après-midi (avec rappels si besoin).",
            "Une seule liste avec les deux sections mélangées ?",
            "Aucune liste automatique et que je te propose juste un modèle à recopier ?",
          ],
        }),
        TOKEN,
      );
    });

    it("ne prend pour réponses que les options, pas le détail en retrait sous chacune", async () => {
      // Relance rejouée telle quelle avec ministral-14b.
      const repo = makeRepository();
      const llm = makeLlm([
        "ask_question:\nTu veux que je crée :\n\n1. **Deux listes séparées** :\n",
        "   - Une pour les *courses* (samedi matin)\n   - Une autre pour les *devoirs* (samedi après-midi)\n\n",
        "2. **Une seule liste combinée** avec deux sections :\n",
        '   - "À faire samedi matin" (courses)\n   - "À faire samedi après-midi" (devoirs)\n\n',
        "*(Réponds par 1 ou 2.)*",
      ]);

      await drain(makeService(repo, llm));

      expect(repo.appendMessage).toHaveBeenNthCalledWith(
        2,
        "conv-1",
        USER,
        expect.objectContaining({
          question: "Tu veux que je crée :",
          choices: ["Deux listes séparées", "Une seule liste combinée avec deux sections"],
        }),
        TOKEN,
      );
    });

    it("laisse en texte une question recopiée qui ne tient pas en boutons", async () => {
      const repo = makeRepository();
      const llm = makeLlmTurns([
        {
          toolCalls: [
            { id: "call-1", name: "suggest_task_list", input: { message: "Ok ?", lists: [] } },
          ],
        },
        {
          chunks: [
            "ask_question\nTu préfères :\n- Une **liste de courses** ?\n",
            '- Une **liste de tâches** pour tes devoirs (ex : "Relire le chapitre 3", "Faire les exercices 5 à 8") ?',
          ],
        },
      ]);

      await drain(makeService(repo, llm));

      // La seconde réponse dépasse la longueur d'un bouton : la question
      // reste lisible, seul le nom de l'outil disparaît.
      expect(savedContent(repo)).toBe(
        'Tu préfères :\n- Une **liste de courses** ?\n- Une **liste de tâches** pour tes devoirs (ex : "Relire le chapitre 3", "Faire les exercices 5 à 8") ?',
      );
    });

    it("signale un tour vide quand la seule proposition est écartée à la capture", async () => {
      const llm = makeLlmTurns([
        {
          toolCalls: [
            { id: "call-1", name: "suggest_task_list", input: { message: "Ok ?", lists: [] } },
          ],
        },
        { chunks: ["`ask_question`"] },
      ]);

      // Rien à l'écran, ni texte ni carte : l'utilisateur doit savoir que sa
      // demande n'a pas abouti plutôt que rester devant un fil muet.
      await expect(drain(makeService(makeRepository(), llm))).rejects.toThrow(
        "Le modèle n'a produit aucune réponse",
      );
    });

    it("ne laisse pas dire « c'est créé » quand la proposition est écartée à la capture", async () => {
      const repo = makeRepository();
      const llm = makeLlmTurns([
        {
          chunks: ["J'ai créé la liste de 46 tâches."],
          toolCalls: [
            { id: "call-1", name: "suggest_task_list", input: { message: "Ok ?", lists: [] } },
          ],
        },
      ]);

      await drain(makeService(repo, llm));

      // La charge utile est invalide : aucune carte, et le texte ne prétend pas le contraire.
      expect(savedContent(repo)).toContain("Je n'ai pas pu préparer la carte");
      expect(savedContent(repo)).not.toContain("J'ai créé");
    });

    it("retire l'aparté en italique où le modèle annonce ce qu'il va faire", async () => {
      // Réponse relevée telle quelle avec ministral-14b.
      const repo = makeRepository();
      const llm = makeLlm([
        "Tu veux que je crée ces deux listes directement, ou tu préfères les préparer toi-même avant ?\n\n*Je v",
        "ais proposer la création de ces listes pour que tu puisses les compléter facilement.*",
      ]);

      const events = await drain(makeService(repo, llm));

      expect(streamed(events)).not.toContain("Je vais");
      expect(savedContent(repo)).toBe(
        "Tu veux que je crée ces deux listes directement, ou tu préfères les préparer toi-même avant ?",
      );
    });

    it("garde une annonce écrite en clair, qui porte une question", async () => {
      // « options » et non « listes » : une question de confirmation sur une liste ou un
      // rendez-vous relance le modèle pour obtenir la carte (cf. « carte annoncée »).
      const text = "Voici l'idée.\n\nJe vais te proposer deux pistes. Ça te convient ?";
      const repo = makeRepository();
      const llm = makeLlm([text]);

      await drain(makeService(repo, llm));

      expect(savedContent(repo)).toBe(text);
    });

    it("retire un nom d'outil écrit nu en fin de réponse", async () => {
      const repo = makeRepository();
      const llm = makeLlm(["Ça te convient ?\nask_", "question"]);

      const events = await drain(makeService(repo, llm));

      expect(streamed(events)).toBe("Ça te convient ?\n");
      expect(savedContent(repo)).toBe("Ça te convient ?");
    });

    it("préfère la question de l'outil à celle recopiée en texte", async () => {
      const repo = makeRepository();
      const llm = makeLlm(
        ["On y va ?\n<ask_question>\nOn fait :\n- A\n- B\n</ask_question>"],
        [
          {
            id: "call-1",
            name: "ask_question",
            input: { question: "On y va ?", choices: ["Oui", "Plus tard"] },
          },
        ],
      );

      await drain(makeService(repo, llm));

      expect(repo.appendMessage).toHaveBeenNthCalledWith(
        2,
        "conv-1",
        USER,
        expect.objectContaining({ choices: ["Oui", "Plus tard"] }),
        TOKEN,
      );
    });

    it("coupe la section qui décrit les outils appelés, et ce qui l'annonçait", async () => {
      const repo = makeRepository();
      const llm = makeLlm([
        "Je te propose de ranger cette conversation. Ça te convient ?\n\n---\n**Outils appelés** :\n",
        '- `name_conversation` → *"Remorque"*\n- `suggest_folders` →\n  ```json\n  {"folders": []}\n  ```',
      ]);

      const events = await drain(makeService(repo, llm));

      expect(streamed(events)).not.toContain("name_conversation");
      expect(savedContent(repo)).toBe(
        "Je te propose de ranger cette conversation. Ça te convient ?",
      );
    });

    it("laisse passer accents graves, balises et puces qui ne nomment aucun outil", async () => {
      const text =
        "Deux options :\n- `npm install` d'abord\n- **Budget** ensuite\n<div> reste du HTML.\n*Astuce* : suggestions bienvenues.\nAssure-toi d'avoir tout.";
      const repo = makeRepository();
      const llm = makeLlm([
        "Deux options :\n- `np",
        "m install` d'abord\n- **Bud",
        "get** ensuite\n<div> reste du HTML.\n*Ast",
        "uce* : suggestions bienvenues.\nAs",
        "sure-toi d'avoir tout.",
      ]);

      const events = await drain(makeService(repo, llm));

      expect(streamed(events)).toBe(text);
      expect(savedContent(repo)).toBe(text);
    });
  });

  describe("correction et reprise d'un tour", () => {
    /** Déroule un générateur de tour, comme le fait le controller. */
    async function collect(
      events: AsyncGenerator<MessageStreamEvent>,
    ): Promise<MessageStreamEvent[]> {
      const collected: MessageStreamEvent[] = [];
      for await (const event of events) collected.push(event);
      return collected;
    }

    const history = (...items: Message[]) =>
      jest.fn().mockResolvedValue({ items, nextCursor: null });

    it("efface la suite du fil avant de rejouer un message corrigé", async () => {
      const question = makeMessage({
        id: "msg-1",
        role: "user",
        content: "Une recette de tarte ?",
        createdAt: "2026-09-02T08:00:00.000Z",
      });
      const repo = makeRepository({
        findMessage: jest.fn().mockResolvedValue(question),
        listMessages: history(
          makeMessage({ id: "msg-1", role: "user", content: "Une recette de tarte aux poires ?" }),
        ),
      });

      const events = await collect(
        makeService(repo).editMessage(
          "conv-1",
          USER,
          "msg-1",
          { content: "Une recette de tarte aux poires ?" },
          TOKEN,
        ),
      );

      // Ce qui suivait répondait au texte d'avant : le garder ferait un fil
      // qui se contredit.
      expect(repo.deleteMessagesAfter).toHaveBeenCalledWith(
        "conv-1",
        "2026-09-02T08:00:00.000Z",
        TOKEN,
      );
      expect(repo.updateMessageContent).toHaveBeenCalledWith(
        "msg-1",
        "Une recette de tarte aux poires ?",
        TOKEN,
      );
      expect(events[0]).toEqual({
        type: "message",
        message: expect.objectContaining({ content: "Une recette de tarte aux poires ?" }),
      });
      expect(events.at(-1)?.type).toBe("done");
    });

    it("refuse de corriger une réponse de l'assistant", async () => {
      const repo = makeRepository({
        findMessage: jest
          .fn()
          .mockResolvedValue(makeMessage({ id: "msg-2", role: "assistant", content: "Voilà." })),
      });

      await expect(
        collect(
          makeService(repo).editMessage("conv-1", USER, "msg-2", { content: "Autre chose" }, TOKEN),
        ),
      ).rejects.toThrow();
      expect(repo.updateMessageContent).not.toHaveBeenCalled();
    });

    it("remplace la réponse rejouée plutôt que de la doubler", async () => {
      const answer = makeMessage({
        id: "msg-2",
        role: "assistant",
        content: "Voilà une première réponse.",
        createdAt: "2026-09-02T08:00:05.000Z",
      });
      const repo = makeRepository({
        findMessage: jest.fn().mockResolvedValue(answer),
        listMessages: history(
          makeMessage({ id: "msg-1", role: "user", content: "Une recette de tarte ?" }),
        ),
      });

      const events = await collect(makeService(repo).retryMessage("conv-1", USER, "msg-2", TOKEN));

      expect(repo.deleteMessagesAfter).toHaveBeenCalledWith(
        "conv-1",
        "2026-09-02T08:00:05.000Z",
        TOKEN,
      );
      expect(repo.deleteMessage).toHaveBeenCalledWith("msg-2", TOKEN);
      expect(events.at(-1)?.type).toBe("done");
    });

    it("garde la demande quand c'est elle qu'on rejoue", async () => {
      const question = makeMessage({
        id: "msg-1",
        role: "user",
        content: "Une recette de tarte ?",
        createdAt: "2026-09-02T08:00:00.000Z",
      });
      const repo = makeRepository({
        findMessage: jest.fn().mockResolvedValue(question),
        listMessages: history(question),
      });

      await collect(makeService(repo).retryMessage("conv-1", USER, "msg-1", TOKEN));

      expect(repo.deleteMessage).not.toHaveBeenCalled();
    });

    it("refuse de rejouer un message d'une autre conversation", async () => {
      const repo = makeRepository({
        findMessage: jest.fn().mockResolvedValue(
          makeMessage({
            id: "msg-9",
            conversationId: "conv-9",
            role: "user",
            content: "Ailleurs",
          }),
        ),
      });

      await expect(
        collect(makeService(repo).retryMessage("conv-1", USER, "msg-9", TOKEN)),
      ).rejects.toThrow();
      expect(repo.deleteMessagesAfter).not.toHaveBeenCalled();
    });

    it("refuse de rejouer quand il ne reste rien à quoi répondre", async () => {
      const answer = makeMessage({
        id: "msg-1",
        role: "assistant",
        content: "Bonjour, moi c'est Jean-Claude.",
        createdAt: "2026-09-02T08:00:00.000Z",
      });
      const repo = makeRepository({
        findMessage: jest.fn().mockResolvedValue(answer),
        listMessages: history(),
      });

      await expect(
        collect(makeService(repo).retryMessage("conv-1", USER, "msg-1", TOKEN)),
      ).rejects.toThrow();
    });

    it("rejoue un message illustré avec un modèle qui lit les images, même si les réglages ont changé", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const question = makeMessage({
        id: "msg-1",
        role: "user",
        content: "Regarde cette photo.",
        createdAt: "2026-09-02T08:00:00.000Z",
        attachments: [makeAttachment({ messageId: "msg-1" })],
      });
      const repo = makeRepository({
        findMessage: jest.fn().mockResolvedValue(question),
        listMessages: jest.fn().mockResolvedValue({ items: [question], nextCursor: null }),
      });
      const llm = makeLlm();

      await collect(makeService(repo, llm).retryMessage("conv-1", USER, "msg-1", TOKEN));

      expect(repo.deleteMessagesAfter).toHaveBeenCalled();
      expect(lastRequest(llm).model).toBe(VISION_FALLBACK_MODEL);
      jest.restoreAllMocks();
    });
  });

  describe("entretien du fil", () => {
    const untitled = () =>
      makeRepository({
        findById: jest
          .fn()
          .mockResolvedValue(makeConversation({ title: DEFAULT_CONVERSATION_TITLE })),
      });

    it("n'offre plus l'outil de titre au modèle principal : il répondrait sans un mot, et il faudrait le rappeler", async () => {
      const llm = makeLlm();

      await drain(makeService(untitled(), llm));

      expect(lastRequest(llm).tools?.map((t) => t.name)).not.toContain("name_conversation");
      expect(lastRequest(llm).system ?? "").not.toContain("name_conversation");
    });

    it("nomme un fil encore intitulé par défaut par un appel à part, avec le seul premier message", async () => {
      const llm = makeLlmTurns([{ chunks: ["Bien noté."] }, { chunks: ["Travaux du jardin"] }]);

      await drain(makeService(untitled(), llm));

      expect(llm.stream).toHaveBeenCalledTimes(2);
      const titleRequest = requestAt(llm, 1);
      expect(titleRequest.system).toBe(TITLE_INSTRUCTION);
      expect(titleRequest.messages).toEqual([{ role: "user", content: "Bonjour" }]);
      expect(titleRequest.tools).toEqual([]);
    });

    it("applique le titre sans passer par une proposition à valider (§5.2)", async () => {
      const repo = untitled();
      const suggestions = makeSuggestionRepository();
      const llm = makeLlmTurns([
        { chunks: ["Bien noté."] },
        { chunks: ["« Travaux du jardin ». "] },
      ]);

      await drain(makeService(repo, llm, suggestions));

      // Nettoyé : sans guillemets ni point final.
      expect(repo.update).toHaveBeenCalledWith("conv-1", { title: "Travaux du jardin" }, TOKEN);
      // Le titre est le libellé du fil, pas une donnée créée pour l'utilisateur :
      // il ne relève pas du §12.1.
      expect(suggestions.create).not.toHaveBeenCalled();
    });

    it("ne rappelle pas le modèle pour un fil qui porte déjà un titre", async () => {
      const llm = makeLlm();

      await drain(makeService(makeRepository(), llm));

      expect(llm.stream).toHaveBeenCalledTimes(1);
    });

    it("garde la réponse et le titre par défaut quand l'appel du titre échoue", async () => {
      const repo = untitled();
      const llm = makeLlmTurns([{ chunks: ["Bien noté."] }, { fails: true }]);

      const events = await drain(makeService(repo, llm));

      expect(events.some((event) => event.type === "done")).toBe(true);
      expect(repo.update).not.toHaveBeenCalled();
    });

    it("laisse le titre par défaut quand le modèle n'en donne aucun d'exploitable", async () => {
      const repo = untitled();
      const llm = makeLlmTurns([{ chunks: ["Bien noté."] }, { chunks: ['  ""  '] }]);

      await drain(makeService(repo, llm));

      expect(repo.update).not.toHaveBeenCalled();
    });

    it("ne nomme pas le canal permanent, qui n'a pas de titre à donner", async () => {
      const repo = makeRepository({
        findById: jest
          .fn()
          .mockResolvedValue(
            makeConversation({ kind: "assistant", title: DEFAULT_CONVERSATION_TITLE }),
          ),
      });
      const llm = makeLlm();

      await drain(makeService(repo, llm));

      expect(llm.stream).toHaveBeenCalledTimes(1);
      expect(repo.update).not.toHaveBeenCalled();
    });

    it("rend un bloc de code resté ouvert à la fin de la réponse", async () => {
      const repo = untitled();
      const llm = makeLlm(["Exemple :\n", "```js\n", "const a = 1;"]);

      const events = await drain(makeService(repo, llm));

      const shown = events
        .filter((event) => event.type === "text")
        .map((event) => event.text)
        .join("");
      expect(shown).toBe("Exemple :\n```js\nconst a = 1;");
    });

    it('ne touche pas à un bloc `{"title"}` quand le fil a déjà un titre', async () => {
      // Une fois nommé, `{"title": …}` peut être une réponse légitime.
      const repo = makeRepository();
      const llm = makeLlm(["Voici :\n", "```json\n", '{"title":"Exemple"}\n', "```\n"]);

      const events = await drain(makeService(repo, llm));

      const shown = events
        .filter((event) => event.type === "text")
        .map((event) => event.text)
        .join("");
      expect(shown).toBe('Voici :\n```json\n{"title":"Exemple"}\n```\n');
    });

    it("donne au modèle les dossiers existants quand le fil n'est rangé nulle part", async () => {
      const llm = makeLlm();
      const folders = makeFolderRepository([
        makeFolder({ id: "folder-1", name: "Santé" }),
        makeFolder({ id: "folder-2", name: "Assurances", parentId: "folder-1" }),
        makeFolder({ id: "folder-3", name: "Mutuelle", parentId: "folder-2" }),
      ]);

      await drain(makeService(makeRepository(), llm, makeSuggestionRepository(), folders));

      const request = lastRequest(llm);
      expect(request.tools?.map((t) => t.name)).toContain("suggest_folders");
      // Sans les identifiants, le modèle ne pourrait proposer que des dossiers
      // neufs et rouvrirait « Santé » à chaque conversation.
      expect(request.system ?? "").toContain("Santé (folder-1)");
      expect(request.system ?? "").toContain("Santé > Assurances (folder-2)");
      // L'arborescence descend jusqu'à MAX_FOLDER_DEPTH : s'arrêter au deuxième
      // niveau rendrait les dossiers profonds inutilisables.
      expect(request.system ?? "").toContain("Santé > Assurances > Mutuelle (folder-3)");
    });

    it("demande explicitement de ranger, sans compter sur les seuls outils", async () => {
      const llm = makeLlm();

      await drain(makeService(untitled(), llm));

      const system = lastRequest(llm).system ?? "";
      expect(system).toContain("`suggest_folders`");
    });

    it("continue d'offrir le rangement à un fil déjà classé, pour le cas où on demande de le revoir", async () => {
      const llm = makeLlm();
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ folderIds: ["folder-1"] })),
      });

      await drain(makeService(repo, llm));

      // Sinon « déplace-la plutôt dans Documents » n'aurait aucun outil à sa
      // portée une fois le premier rangement fait (§12.1).
      expect(lastRequest(llm).tools?.map((t) => t.name)).toContain("suggest_folders");
    });

    it("dit au modèle le rangement actuel d'un fil déjà classé, et de n'y revenir que sur demande explicite", async () => {
      const llm = makeLlm();
      const folders = makeFolderRepository([
        makeFolder({ id: "folder-1", name: "Projet professionnel" }),
      ]);
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ folderIds: ["folder-1"] })),
      });

      await drain(makeService(repo, llm, makeSuggestionRepository(), folders));

      const system = lastRequest(llm).system ?? "";
      expect(system).toContain("Elle est déjà rangée dans Projet professionnel.");
      expect(system).toContain("que si l'utilisateur demande explicitement");
      // L'outil remplace le rangement en entier : le modèle doit savoir qu'un
      // dossier actuel omis de l'appel en est retiré.
      expect(system).toContain("un dossier actuel absent de l'appel en");
    });

    it("ne relance pas un rangement tant que la proposition précédente attend", async () => {
      const llm = makeLlm();
      const suggestions = makeSuggestionRepository({
        listForConversation: jest
          .fn()
          .mockResolvedValue([{ id: "sug-1", kind: "assign_folders", status: "pending" }]),
      });

      await drain(makeService(makeRepository(), llm, suggestions));

      // Sinon chaque message empilerait une carte sur un geste que
      // l'utilisateur a simplement laissé venir.
      expect(lastRequest(llm).tools?.map((t) => t.name)).not.toContain("suggest_folders");
    });
  });

  describe("une proposition qui attend encore son geste n'est jamais dite faite (§12.1)", () => {
    /** Le texte du message de l'assistant tel qu'il est enregistré (le second écrit du tour). */
    const savedContent = (repo: IConversationRepository): unknown =>
      ((repo.appendMessage as jest.Mock).mock.calls[1]?.[2] as { content?: string } | undefined)
        ?.content;

    const waiting = (kind: "create_events" | "create_task_list" = "create_events") =>
      makeSuggestionRepository({
        listForConversation: jest
          .fn()
          .mockResolvedValue([makeSuggestion({ kind, status: "pending" })]),
      });

    it("remplace « tâche ajoutée à ton agenda » par ce qui est vrai quand la carte attend encore", async () => {
      const repo = makeRepository();
      const llm = makeLlm(["Voici la tâche ajoutée à ton agenda pour demain à 12:00."]);

      await drain(makeService(repo, llm, waiting()), {
        content: "oui",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(savedContent(repo)).toBe(PENDING_REMINDER);
    });

    it("vaut aussi pour une todoliste proposée", async () => {
      const repo = makeRepository();
      const llm = makeLlm(["La liste Courses est créée."]);

      await drain(makeService(repo, llm, waiting("create_task_list")));

      expect(savedContent(repo)).toBe(PENDING_REMINDER);
    });

    it("laisse la phrase quand aucune proposition n'attend (c'est peut-être vrai)", async () => {
      const repo = makeRepository();
      const llm = makeLlm(["Voici la tâche ajoutée à ton agenda."]);

      await drain(makeService(repo, llm));

      expect(savedContent(repo)).toBe("Voici la tâche ajoutée à ton agenda.");
    });

    it("laisse une question ou une promesse, même quand une carte attend", async () => {
      const repo = makeRepository();
      const llm = makeLlm(["Tu veux que je la note dans ton agenda ?"]);

      await drain(makeService(repo, llm, waiting()));

      expect(savedContent(repo)).toBe("Tu veux que je la note dans ton agenda ?");
    });

    it("rappelle au modèle qu'un « oui » tapé dans le fil ne valide pas la carte", async () => {
      const llm = makeLlm();

      await drain(makeService(makeRepository(), llm, waiting()));

      expect(lastRequest(llm).system ?? "").toContain("elle n'est PAS faite");
    });
  });

  describe("dossiers proposés au rangement (§5.2, A.1)", () => {
    // De vrais UUID : la charge utile écarte tout identifiant qui n'en est pas
    // un, et un libellé de fixture passerait pour un dossier inventé.
    const TAXES = "11111111-1111-4111-8111-111111111111";
    const OTHER = "22222222-2222-4222-8222-222222222222";

    /** Le rangement tel que le modèle le rend, dossiers existants et nouveaux compris. */
    function filing(existingFolders: unknown, newFolders: unknown[] = []): LlmToolCall {
      return {
        id: "call-1",
        name: "suggest_folders",
        input: { message: "Je range ça où il faut ?", existingFolders, newFolders },
      };
    }

    /** Charge utile de la proposition effectivement enregistrée. */
    function capturedPayload(suggestions: ISuggestionRepository): Record<string, unknown> {
      const call = (suggestions.create as jest.Mock).mock.calls[0] as [
        string,
        { payload: Record<string, unknown> },
        string,
      ];
      return call[1].payload;
    }

    it("écarte le dossier dont le nom contredit l'identifiant", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const suggestions = makeSuggestionRepository();
      const folders = makeFolderRepository([
        makeFolder({ id: TAXES, name: "Impôts" }),
        makeFolder({ id: OTHER, name: "Environnement" }),
      ]);
      const llm = makeLlm(
        ["Je te range ça."],
        [
          filing([
            { id: TAXES, name: "Impôts" },
            { id: OTHER, name: "Impôts" },
          ]),
        ],
      );

      await drain(makeService(makeRepository(), llm, suggestions, folders), {
        content: "C'est quand la date de déclaration ?",
        inputMode: "text",
        attachmentIds: [],
      });

      // Un identifiant recopié de travers tombe sur un autre dossier réel : la
      // proposition paraît sensée alors qu'elle range la conversation ailleurs.
      expect(capturedPayload(suggestions)["existingFolderIds"]).toEqual([TAXES]);
      jest.restoreAllMocks();
    });

    it("accepte un dossier désigné par son chemin complet", async () => {
      const suggestions = makeSuggestionRepository();
      const folders = makeFolderRepository([
        makeFolder({ id: TAXES, name: "Administratif" }),
        makeFolder({ id: OTHER, name: "Assurances", parentId: TAXES }),
      ]);
      const llm = makeLlm(
        ["Je te range ça."],
        [filing([{ id: OTHER, name: "Administratif > Assurances" }])],
      );

      await drain(makeService(makeRepository(), llm, suggestions, folders));

      // La consigne affiche « Administratif > Assurances » : reprendre la ligne
      // entière est une lecture fidèle, pas une confusion.
      expect(capturedPayload(suggestions)["existingFolderIds"]).toEqual([OTHER]);
    });

    it("écarte un identifiant que l'utilisateur ne possède pas", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const suggestions = makeSuggestionRepository();
      const folders = makeFolderRepository([makeFolder({ id: TAXES, name: "Impôts" })]);
      const llm = makeLlm(
        ["Je te range ça."],
        [filing([{ id: OTHER, name: "Impôts" }], [{ name: "Déclarations" }])],
      );

      await drain(makeService(makeRepository(), llm, suggestions, folders));

      const payload = capturedPayload(suggestions);
      // Le dossier neuf survit : perdre tout le rangement pour une ligne
      // fautive coûterait plus cher que de l'écarter.
      expect(payload["existingFolderIds"]).toEqual([]);
      expect(payload["newFolders"]).toEqual([{ name: "Déclarations" }]);
      jest.restoreAllMocks();
    });

    it("rattache un nouveau dossier vérifié à son parent existant", async () => {
      const suggestions = makeSuggestionRepository();
      const folders = makeFolderRepository([makeFolder({ id: TAXES, name: "Impôts" })]);
      const llm = makeLlm(
        ["Je te crée le sous-dossier."],
        [filing([], [{ name: "Déclarations", parent: { id: TAXES, name: "Impôts" } }])],
      );

      await drain(makeService(makeRepository(), llm, suggestions, folders));

      expect(capturedPayload(suggestions)["newFolders"]).toEqual([
        { name: "Déclarations", parentId: TAXES },
      ]);
    });

    it("pose le nouveau dossier à la racine quand son parent proposé est introuvable", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const suggestions = makeSuggestionRepository();
      const folders = makeFolderRepository([makeFolder({ id: TAXES, name: "Impôts" })]);
      const llm = makeLlm(
        ["Je te crée le dossier."],
        [filing([], [{ name: "Déclarations", parent: { id: OTHER, name: "Impôts" } }])],
      );

      await drain(makeService(makeRepository(), llm, suggestions, folders));

      // Le parent recopié de travers ne fait pas perdre le nouveau dossier :
      // il naît à la racine plutôt que de perdre toute la proposition.
      expect(capturedPayload(suggestions)["newFolders"]).toEqual([{ name: "Déclarations" }]);
      jest.restoreAllMocks();
    });

    it("demande de ne proposer que les dossiers dont la conversation traite", async () => {
      const llm = makeLlm();

      await drain(
        makeService(
          makeRepository(),
          llm,
          makeSuggestionRepository(),
          makeFolderRepository([makeFolder({ id: TAXES, name: "Impôts" })]),
        ),
      );

      const system = lastRequest(llm).system ?? "";
      expect(system).toContain("dont cette conversation-ci traite réellement");
      expect(system).toContain("dans le doute, laisse-le de côté");
    });
  });

  describe("contexte du canal permanent (A.10)", () => {
    /** Le canal, tel que la route le remet au service. */
    function channel(): IConversationRepository {
      return makeRepository({
        findById: jest
          .fn()
          .mockResolvedValue(
            makeConversation({ id: "canal", kind: "assistant", title: "Jean-Claude" }),
          ),
      });
    }

    it("remet au canal l'agenda des jours qui viennent", async () => {
      const llm = makeLlm();
      const calendar = makeCalendarRepository([
        makeEvent({ title: "Kiné", startsAt: "2026-09-03T16:00:00.000Z" }),
      ]);

      await drain(
        makeService(
          channel(),
          llm,
          makeSuggestionRepository(),
          makeFolderRepository(),
          makeUserRepository(),
          calendar,
        ),
      );

      // Le canal annonce les rappels comme premier de ses quatre sujets : sans
      // cette lecture, « qu'est-ce que j'ai cette semaine ? » ne pouvait
      // produire qu'une invention.
      const system = lastRequest(llm).system ?? "";
      expect(system).toContain("Kiné");
      expect(system).toContain("jeudi 3 septembre 2026 à 18:00");
    });

    it("ouvre la fenêtre d'agenda au début de la journée et la borne à sept jours du tour", async () => {
      const calendar = makeCalendarRepository();

      await drain(
        makeService(
          channel(),
          makeLlm(),
          makeSuggestionRepository(),
          makeFolderRepository(),
          makeUserRepository(),
          calendar,
        ),
      );

      expect(calendar.findInRange).toHaveBeenCalledWith(
        // Minuit à Paris (UTC+2 en septembre) : ce qui est déjà passé aujourd'hui reste lisible.
        { from: "2026-09-01T22:00:00.000Z", to: "2026-09-09T12:30:00.000Z" },
        TOKEN,
      );
    });

    it("ne mentionne pas d'agenda quand rien n'est prévu", async () => {
      const llm = makeLlm();

      await drain(makeService(channel(), llm, makeSuggestionRepository(), makeFolderRepository()));

      // Une section vide pousserait le modèle à commenter un agenda dont
      // personne ne lui a parlé.
      expect(lastRequest(llm).system ?? "").not.toContain("Agenda des");
    });

    describe("un cerveau qui voit l'organisation de l'utilisateur", () => {
      const dated = (overrides: Partial<TaskListWithTasks> = {}) =>
        makeTaskList({
          title: "FINANCE",
          kind: "todo",
          dueAt: "2026-09-03T08:00:00.000Z",
          dueAllDay: false,
          tasks: [
            makeTaskListItem({ id: "t1", title: "Relancer", done: false }),
            makeTaskListItem({ id: "t2", title: "Payer", done: true }),
          ],
          ...overrides,
        });
      const classic = () => makeRepository();
      /** Les listes du compte, sans qu'aucune soit née de ce fil : seul l'agenda les montre. */
      const accountOf = (lists: TaskListWithTasks[]): ITaskRepository => ({
        ...makeTaskRepository(lists),
        findByConversation: jest.fn().mockResolvedValue([]),
      });
      const see = (
        repo: IConversationRepository,
        llm: LlmProvider,
        users: IUserRepository,
        lists: TaskListWithTasks[],
        calendar: ICalendarRepository = makeCalendarRepository(),
      ) =>
        drain(
          makeService(
            repo,
            llm,
            makeSuggestionRepository(),
            makeFolderRepository(),
            users,
            calendar,
            accountOf(lists),
          ),
        );

      it("remet aussi l'agenda à une conversation classique (décision de Yann, 25 novembre)", async () => {
        const llm = makeLlm();
        const calendar = makeCalendarRepository([makeEvent({ title: "Kiné" })]);

        await see(classic(), llm, makeUserRepository(), [], calendar);

        expect(calendar.findInRange).toHaveBeenCalled();
        expect(lastRequest(llm).system ?? "").toContain("Kiné");
      });

      it("range dans la même chronologie les rendez-vous et les listes datées", async () => {
        const llm = makeLlm();
        const calendar = makeCalendarRepository([
          makeEvent({ title: "Kiné", startsAt: "2026-09-03T16:00:00.000Z" }),
        ]);

        await see(classic(), llm, makeUserRepository(), [dated()], calendar);

        const system = lastRequest(llm).system ?? "";
        expect(system).toContain("FINANCE (liste de tâches, 1 à faire)");
        expect(system.indexOf("FINANCE")).toBeLessThan(system.indexOf("Kiné"));
      });

      it("écrit une à une les tâches à faire d'aujourd'hui et de demain, pas celles déjà cochées", async () => {
        const llm = makeLlm();

        await see(classic(), llm, makeUserRepository(), [dated()]);

        const system = lastRequest(llm).system ?? "";
        expect(system).toContain("• Relancer");
        expect(system).not.toContain("Payer");
      });

      it("ne détaille pas les tâches d'une liste plus lointaine et dit de ne rien inventer", async () => {
        const llm = makeLlm();

        await see(classic(), llm, makeUserRepository(), [
          dated({
            title: "LOINTAINE",
            dueAt: "2026-09-07T08:00:00.000Z",
            tasks: [makeTaskListItem({ id: "t9", title: "Secrète", done: false })],
          }),
        ]);

        const system = lastRequest(llm).system ?? "";
        expect(system).toContain("LOINTAINE (liste de tâches, 1 à faire)");
        expect(system).not.toContain("Secrète");
        expect(system).toContain("Ne cite jamais une tâche");
      });

      it("marque ce qui est passé aujourd'hui et compte lui-même le reste à faire", async () => {
        const llm = makeLlm();

        await see(classic(), llm, makeUserRepository(), [
          // NOW est 14h30 à Paris : 12h est passée, 17h arrive.
          dated({
            title: "MATIN",
            dueAt: "2026-09-02T10:00:00.000Z",
            tasks: [
              makeTaskListItem({ id: "m1", title: "Un", done: false }),
              makeTaskListItem({ id: "m2", title: "Deux", done: false }),
            ],
          }),
          dated({
            title: "SOIR",
            dueAt: "2026-09-02T15:00:00.000Z",
            tasks: [makeTaskListItem({ id: "s1", title: "Trois", done: false })],
          }),
        ]);

        const system = lastRequest(llm).system ?? "";
        expect(system).toContain("[passé depuis 2 h 30]");
        expect(system).toContain("[dans 2 h 30]");
        expect(system).toContain("Reste à faire aujourd'hui à partir de maintenant : 1 tâche");
        expect(system).toContain("dans 1 liste");
      });

      it("détaille d'abord ce qui reste aujourd'hui, avant les listes du matin déjà passées", async () => {
        const llm = makeLlm();
        // Sept listes passées de quinze tâches : 105 lignes, plus que la réserve de détail.
        const morning = Array.from({ length: 7 }, (_, index) =>
          dated({
            id: `matin-${index}`,
            title: `MATIN ${index}`,
            dueAt: `2026-09-02T0${index + 1}:00:00.000Z`,
            tasks: Array.from({ length: 15 }, (_unused, task) =>
              makeTaskListItem({ id: `m${index}-${task}`, title: `Tâche ${index}-${task}` }),
            ),
          }),
        );
        const evening = dated({
          id: "soir",
          title: "SOIR",
          dueAt: "2026-09-02T15:00:00.000Z",
          tasks: [makeTaskListItem({ id: "s1", title: "Appeler le garage", done: false })],
        });

        await see(classic(), llm, makeUserRepository(), [...morning, evening]);

        expect(lastRequest(llm).system ?? "").toContain("• Appeler le garage");
      });

      it("dit quel est le dernier élément d'aujourd'hui pour conclure « c'est tout »", async () => {
        const llm = makeLlm();

        await see(classic(), llm, makeUserRepository(), [
          dated({ title: "SOIR", dueAt: "2026-09-02T15:00:00.000Z" }),
        ]);

        const system = lastRequest(llm).system ?? "";
        expect(system).toContain("Dernier élément d'aujourd'hui : « SOIR » à 17:00");
        expect(system).toContain("c'est tout pour aujourd'hui");
      });

      it("donne l'heure de référence et écarte les messages précédents comme source", async () => {
        const llm = makeLlm();

        await see(classic(), llm, makeUserRepository(), [dated()]);

        const system = lastRequest(llm).system ?? "";
        expect(system).toContain("Il est 14:30 : c'est « maintenant »");
        expect(system).toContain("ne reprends jamais un chiffre");
      });

      it("dit qu'il ne reste plus rien aujourd'hui quand tout est passé", async () => {
        const llm = makeLlm();

        await see(classic(), llm, makeUserRepository(), [
          dated({ title: "MATIN", dueAt: "2026-09-02T08:00:00.000Z" }),
        ]);

        expect(lastRequest(llm).system ?? "").toContain(
          "Plus rien de prévu aujourd'hui à partir de maintenant",
        );
      });

      it("ne remet pas une liste datée hors de la fenêtre de sept jours", async () => {
        const llm = makeLlm();

        await see(classic(), llm, makeUserRepository(), [
          dated({ title: "LOINTAINE", dueAt: "2026-12-24T08:00:00.000Z" }),
        ]);

        expect(lastRequest(llm).system ?? "").not.toContain("LOINTAINE");
      });

      it("signale une liste datée déjà faite", async () => {
        const llm = makeLlm();

        await see(classic(), llm, makeUserRepository(), [
          dated({ tasks: [makeTaskListItem({ id: "t1", done: true })] }),
        ]);

        // Le jour de la liste n'est pas « libre » pour autant : elle y est.
        expect(lastRequest(llm).system ?? "").toContain("FINANCE");
      });

      it("liste à part les listes sans date encore ouvertes", async () => {
        const llm = makeLlm();

        await see(classic(), llm, makeUserRepository(), [
          dated({
            title: "Courses",
            dueAt: null,
            dueAllDay: null,
            tasks: [
              makeTaskListItem({ id: "t1", done: false }),
              makeTaskListItem({ id: "t2", done: false }),
            ],
          }),
          dated({ title: "Terminée", dueAt: null, dueAllDay: null, tasks: [] }),
        ]);

        const system = lastRequest(llm).system ?? "";
        expect(system).toContain("« Courses » (2 à faire)");
        expect(system).not.toContain("Terminée");
      });

      it("donne l'identifiant des rendez-vous et des listes, pour pouvoir les désigner", async () => {
        const llm = makeLlm();
        const calendar = makeCalendarRepository([
          makeEvent({ id: "evt-kine", title: "Kiné", startsAt: "2026-09-03T16:00:00.000Z" }),
        ]);

        await see(classic(), llm, makeUserRepository(), [dated({ id: "list-finance" })], calendar);

        const system = lastRequest(llm).system ?? "";
        expect(system).toContain("[rendez-vous evt-kine]");
        expect(system).toContain("[liste list-finance]");
        expect(system).toContain("suggest_update_event");
        expect(lastRequest(llm).tools?.map((t) => t.name)).toEqual(
          expect.arrayContaining(["suggest_update_event", "suggest_delete_item"]),
        );
      });

      it("signale une série : la modifier ou la supprimer vaut pour toutes ses occurrences", async () => {
        const llm = makeLlm();
        const calendar = makeCalendarRepository([
          makeEvent({ id: "evt-serie", title: "Kiné", rrule: "FREQ=WEEKLY;BYDAY=TU" }),
        ]);

        await see(classic(), llm, makeUserRepository(), [], calendar);

        expect(lastRequest(llm).system ?? "").toContain("[rendez-vous evt-serie, série]");
      });

      it("n'expose ni déplacement ni suppression quand l'agenda est vide", async () => {
        const llm = makeLlm();

        await see(classic(), llm, makeUserRepository(), []);

        const tools = lastRequest(llm).tools?.map((t) => t.name) ?? [];
        expect(tools).not.toContain("suggest_update_event");
        expect(tools).not.toContain("suggest_delete_item");
      });

      it("refuse déplacement et suppression quand l'agenda est coupé, serveur compris", async () => {
        const llm = makeLlm();
        const calendar = makeCalendarRepository([makeEvent({ title: "Kiné" })]);

        await see(classic(), llm, makeUserRepository({ readsAgenda: false }), [dated()], calendar);

        const tools = lastRequest(llm).tools?.map((t) => t.name) ?? [];
        expect(tools).not.toContain("suggest_update_event");
        expect(tools).not.toContain("suggest_delete_item");
        expect(lastRequest(llm).system ?? "").not.toContain("[rendez-vous");
      });

      it("répond en français par défaut", async () => {
        const llm = makeLlm();

        await see(classic(), llm, makeUserRepository(), []);

        expect(lastRequest(llm).system ?? "").toContain("en français");
      });

      it("répond dans la langue choisie dans les réglages", async () => {
        const llm = makeLlm();
        const users = makeUserRepository({}, { preferences: makePreferences({ language: "en" }) });

        await see(classic(), llm, users, []);

        const system = lastRequest(llm).system ?? "";
        expect(system).toContain("en anglais");
        expect(system).not.toContain("en français");
      });

      it("propose de régler l'outil en disant au modèle les réglages actuels", async () => {
        const llm = makeLlm();

        await see(classic(), llm, makeUserRepository(), []);

        const system = lastRequest(llm).system ?? "";
        expect(lastRequest(llm).tools?.map((t) => t.name)).toContain("suggest_update_settings");
        expect(system).toContain("Réglages actuels");
        expect(system).toContain("thème system");
        expect(system).toContain("après-midi dès 12 h, soir dès 19 h");
      });

      it("refuse de régler l'outil quand l'utilisateur l'a coupé, serveur compris", async () => {
        const llm = makeLlm();

        await see(classic(), llm, makeUserRepository({ adjustsSettings: false }), []);

        expect(lastRequest(llm).tools?.map((t) => t.name)).not.toContain("suggest_update_settings");
        expect(lastRequest(llm).system ?? "").not.toContain("Réglages actuels");
      });

      it("ne lit rien quand l'utilisateur a coupé « Jean-Claude voit mon agenda et mes listes »", async () => {
        const llm = makeLlm();
        const calendar = makeCalendarRepository([makeEvent({ title: "Kiné" })]);

        await see(classic(), llm, makeUserRepository({ readsAgenda: false }), [dated()], calendar);

        expect(calendar.findInRange).not.toHaveBeenCalled();
        const system = lastRequest(llm).system ?? "";
        expect(system).not.toContain("Kiné");
        expect(system).not.toContain("FINANCE");
      });

      it("répond sans les listes quand leur lecture échoue, en gardant les rendez-vous", async () => {
        const llm = makeLlm();
        jest.spyOn(console, "warn").mockImplementation(() => undefined);
        const tasks = makeTaskRepository();
        tasks.findAll = jest.fn().mockRejectedValue(new Error("panne"));
        const calendar = makeCalendarRepository([makeEvent({ title: "Kiné" })]);

        await drain(
          makeService(
            classic(),
            llm,
            makeSuggestionRepository(),
            makeFolderRepository(),
            makeUserRepository(),
            calendar,
            tasks,
          ),
        );

        expect(lastRequest(llm).system ?? "").toContain("Kiné");
      });
    });

    it("donne au canal les dossiers déjà créés, pour qu'il n'en propose pas d'homonyme", async () => {
      const llm = makeLlm();
      const folders = makeFolderRepository([makeFolder({ id: "folder-1", name: "Jardin" })]);

      await drain(makeService(channel(), llm, makeSuggestionRepository(), folders));

      // Sans cette liste, le canal annonçait « je te crée un dossier Jardin ? »
      // alors que Jardin existait : le service ne le dupliquait pas, mais la
      // phrase affichée à l'utilisateur était fausse (§12.1).
      const system = lastRequest(llm).system ?? "";
      expect(system).toContain("- Jardin (folder-1)");
      expect(system).toContain("Ne propose jamais de créer l'un");
    });

    it("ne relance pas une structure de dossiers tant que la précédente attend", async () => {
      const llm = makeLlm();
      const suggestions = makeSuggestionRepository({
        listForConversation: jest
          .fn()
          .mockResolvedValue([{ id: "sug-1", kind: "create_project_folders", status: "pending" }]),
      });

      await drain(makeService(channel(), llm, suggestions));

      expect(lastRequest(llm).tools?.map((t) => t.name)).not.toContain("suggest_project_folders");
    });
  });

  describe("propositions déjà tranchées (§12.1)", () => {
    it("rappelle au modèle ce qu'il a proposé et ce qu'il en est advenu", async () => {
      const llm = makeLlm();
      const suggestions = makeSuggestionRepository({
        listForConversation: jest.fn().mockResolvedValue([
          {
            id: "sug-1",
            kind: "assign_folders",
            status: "dismissed",
            message: "Je range ça dans Santé ?",
          },
        ]),
      });

      await drain(makeService(makeRepository(), llm, suggestions));

      // Sans cette trace, le modèle ne relit que sa propre prose et reformule
      // au tour suivant une proposition que l'utilisateur vient d'écarter.
      const system = lastRequest(llm).system ?? "";
      expect(system).toContain("Je range ça dans Santé ?");
      expect(system).toContain("écartée par l'utilisateur");
    });

    it("ne parle d'aucune proposition sur un fil qui n'en a pas reçu", async () => {
      const llm = makeLlm();

      await drain(makeService(makeRepository(), llm));

      expect(lastRequest(llm).system ?? "").not.toContain("Propositions que tu as déjà faites");
    });
  });

  describe("choix du modèle par l'utilisateur (§5.1)", () => {
    it("interroge le modèle retenu dans les réglages", async () => {
      const llm = makeLlm();
      const users = makeUserRepository(
        {},
        { preferences: makePreferences({ llmModel: "mistral/ministral-14b" }) },
      );

      await drain(makeService(makeRepository(), llm, undefined, undefined, users));

      expect(lastRequest(llm).model).toBe("mistral/ministral-14b");
    });

    it("laisse répondre le modèle du serveur tant que rien n'est choisi", async () => {
      const llm = makeLlm();

      await drain(makeService(makeRepository(), llm));

      // `undefined` et non `null` : l'adaptateur retombe alors sur `LLM_MODEL`,
      // ce qui permet d'en changer par configuration sans toucher aux profils.
      expect(lastRequest(llm).model).toBeUndefined();
    });

    it("laisse répondre le modèle du serveur quand le profil est introuvable", async () => {
      const llm = makeLlm();
      const users = makeUserRepository();
      (users.findById as jest.Mock).mockResolvedValue(null);

      await drain(makeService(makeRepository(), llm, undefined, undefined, users));

      expect(lastRequest(llm).model).toBeUndefined();
    });
  });

  describe("périmètre du mode assistant (A.10)", () => {
    it("retire du jeu l'outil dont la capacité est désactivée", async () => {
      const llm = makeLlm();

      await drain(
        makeService(
          makeRepository(),
          llm,
          makeSuggestionRepository(),
          makeFolderRepository(),
          makeUserRepository({ proactiveTaskDetection: false }),
        ),
        { content: "Il me faut du terreau et des bulbes.", inputMode: "text", attachmentIds: [] },
      );

      const tools = lastRequest(llm).tools?.map((t) => t.name) ?? [];
      expect(tools).not.toContain("suggest_task_list");
      // Les autres capacités restent actives : le réglage est par capacité,
      // pas un interrupteur général.
      expect(tools).toContain("suggest_folders");
      expect(tools).toContain("suggest_recurring_event");
    });

    describe("ce que Jean-Claude retient (second cerveau)", () => {
      const aMemory = (content: string) => ({
        id: "00000000-0000-4000-8000-000000000001",
        content,
        source: "assistant" as const,
        createdAt: "2026-11-25T10:00:00.000Z",
        updatedAt: "2026-11-25T10:00:00.000Z",
      });
      const memoriesOf = (...contents: string[]): IMemoryRepository => ({
        findAll: jest.fn().mockResolvedValue(contents.map(aMemory)),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      });
      const send = (service: ConversationService, _llm: LlmProvider) =>
        drain(service, {
          content: "Je cours le mardi matin.",
          inputMode: "text",
          attachmentIds: [],
        });

      it("expose suggest_memory et dit quand l'utiliser", async () => {
        const llm = makeLlm();

        await send(makeService(makeRepository(), llm), llm);

        expect(lastRequest(llm).tools?.map((t) => t.name)).toContain("suggest_memory");
        expect(lastRequest(llm).system).toContain("suggest_memory");
      });

      it("retire suggest_memory quand l'utilisateur a coupé l'apprentissage", async () => {
        const llm = makeLlm();

        await send(
          makeService(
            makeRepository(),
            llm,
            makeSuggestionRepository(),
            makeFolderRepository(),
            makeUserRepository({ learnsPreferences: false }),
          ),
          llm,
        );

        expect(lastRequest(llm).tools?.map((t) => t.name)).not.toContain("suggest_memory");
        expect(lastRequest(llm).system).not.toContain("suggest_memory");
      });

      it("ne repropose pas un souvenir tant que le précédent attend un geste", async () => {
        const llm = makeLlm();
        const pending = makeSuggestion({ kind: "remember", payload: { content: "Court." } });

        await send(
          makeService(
            makeRepository(),
            llm,
            makeSuggestionRepository({
              listForConversation: jest.fn().mockResolvedValue([pending]),
            }),
          ),
          llm,
        );

        expect(lastRequest(llm).tools?.map((t) => t.name)).not.toContain("suggest_memory");
      });

      it("rappelle au modèle, avec la mémoire de l'accueil, ce qu'il a déjà retenu", async () => {
        const llm = makeLlm();

        await send(
          makeService(
            makeRepository(),
            llm,
            makeSuggestionRepository(),
            makeFolderRepository(),
            makeUserRepository({}, { memory: "Menuisier à son compte." }),
            makeCalendarRepository(),
            makeTaskRepository(),
            makeAttachmentRepository(),
            memoriesOf("Préfère courir le matin.", "Déteste les réunions le lundi."),
          ),
          llm,
        );

        const system = lastRequest(llm).system ?? "";
        expect(system).toContain("Menuisier à son compte.");
        expect(system).toContain("- Préfère courir le matin.");
        expect(system).toContain("- Déteste les réunions le lundi.");
      });

      it("répond quand même si la lecture des souvenirs échoue", async () => {
        const llm = makeLlm();
        jest.spyOn(console, "warn").mockImplementation(() => undefined);
        const broken: IMemoryRepository = {
          findAll: jest.fn().mockRejectedValue(new Error("panne")),
          create: jest.fn(),
          update: jest.fn(),
          delete: jest.fn(),
        };

        await send(
          makeService(
            makeRepository(),
            llm,
            makeSuggestionRepository(),
            makeFolderRepository(),
            makeUserRepository({}, { memory: "Menuisier à son compte." }),
            makeCalendarRepository(),
            makeTaskRepository(),
            makeAttachmentRepository(),
            broken,
          ),
          llm,
        );

        expect(lastRequest(llm).system ?? "").toContain("Menuisier à son compte.");
      });
    });

    it("retire suggest_recurring_event quand la planification proactive est coupée", async () => {
      const llm = makeLlm();

      await drain(
        makeService(
          makeRepository(),
          llm,
          makeSuggestionRepository(),
          makeFolderRepository(),
          makeUserRepository({ proactiveScheduling: false }),
        ),
        { content: "J'ai kiné tous les mardis à 18h.", inputMode: "text", attachmentIds: [] },
      );

      const tools = lastRequest(llm).tools?.map((t) => t.name) ?? [];
      expect(tools).not.toContain("suggest_recurring_event");
      expect(lastRequest(llm).system).not.toContain("suggest_recurring_event");
    });

    it("réclame suggest_recurring_event dès qu'on demande de noter une récurrence", async () => {
      const llm = makeLlm();

      await drain(makeService(makeRepository(), llm), {
        content: "Je vais faire de la zumba tous les mercredi à 18h30, note le.",
        inputMode: "text",
        attachmentIds: [],
      });

      const system = lastRequest(llm).system ?? "";
      expect(lastRequest(llm).tools?.map((t) => t.name)).toContain("suggest_recurring_event");
      expect(system).toContain("suggest_recurring_event");
      expect(system).toMatch(/noter|rappeler|retenir/i);
      expect(system).toMatch(/C'est noté|Je note/);
    });

    it("cesse de réclamer dans la consigne un outil qu'on ne remet plus", async () => {
      const llm = makeLlm();

      await drain(
        makeService(
          makeRepository({
            findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
          }),
          llm,
          makeSuggestionRepository(),
          makeFolderRepository(),
          makeUserRepository({ structureSuggestions: false }),
        ),
        { content: "Aide-moi à ranger mon espace.", inputMode: "text", attachmentIds: [] },
      );

      expect(lastRequest(llm).tools?.map((t) => t.name)).not.toContain("suggest_project_folders");
      expect(lastRequest(llm).system).not.toContain("suggest_project_folders");
    });

    it("n'offre plus de ranger un fil quand l'aide à l'organisation est coupée", async () => {
      const llm = makeLlm();
      const folders = makeFolderRepository([makeFolder({ id: "sante", name: "Santé" })]);

      await drain(
        makeService(
          makeRepository(),
          llm,
          makeSuggestionRepository(),
          folders,
          makeUserRepository({ folderOrganization: false }),
        ),
      );

      expect(lastRequest(llm).tools?.map((t) => t.name)).not.toContain("suggest_folders");
      // L'arborescence n'est pas non plus décrite au modèle : elle n'aurait
      // servi qu'à formuler la proposition qu'on vient de lui retirer.
      expect(lastRequest(llm).system).not.toContain("Santé");
    });

    it("laisse la bascule hors périmètre, qui n'est pas une capacité désactivable", async () => {
      const llm = makeLlm();

      await drain(
        makeService(
          makeRepository({
            findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
          }),
          llm,
          makeSuggestionRepository(),
          makeFolderRepository(),
          makeUserRepository({
            structureSuggestions: false,
            folderOrganization: false,
            morningReminders: false,
            proactiveTaskDetection: false,
            proactiveScheduling: false,
            learnsPreferences: false,
            adjustsSettings: false,
          }),
        ),
        { content: "Donne-moi une recette de tarte.", inputMode: "text", attachmentIds: [] },
      );

      // Sans elle, le canal répondrait lui-même hors de son périmètre : A.10
      // ne tiendrait plus. `report_bug` et `ask_question` restent eux aussi :
      // ni l'un ni l'autre n'ouvre de capacité désactivable.
      expect(lastRequest(llm).tools?.map((t) => t.name)).toEqual([
        "open_new_conversation",
        "report_bug",
        "ask_question",
        "open_calendar",
      ]);
    });

    it("ignore l'appel d'un outil désactivé plutôt que d'en faire une proposition", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);

      const suggestions = makeSuggestionRepository();
      const llm = makeLlm(
        ["Je peux ranger ça."],
        [
          {
            id: "call-1",
            name: "suggest_folders",
            input: { message: "Je range ça dans Santé ?", newFolders: [{ name: "Santé" }] },
          },
        ],
      );

      await drain(
        makeService(
          makeRepository(),
          llm,
          suggestions,
          makeFolderRepository(),
          makeUserRepository({ folderOrganization: false }),
        ),
      );

      // Une capacité coupée n'est pas seulement masquée dans l'UI : aucune
      // suggestion correspondante n'est produite, même si le modèle nomme
      // malgré tout l'outil.
      expect(suggestions.create).not.toHaveBeenCalled();
    });

    it("retombe sur le périmètre par défaut quand le profil est illisible", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);

      const llm = makeLlm();

      await drain(
        makeService(makeRepository(), llm, makeSuggestionRepository(), makeFolderRepository(), {
          findById: jest.fn().mockResolvedValue(null),
          update: jest.fn(),
          completeOnboarding: jest.fn(),
          deleteAccount: jest.fn(),
        }),
        { content: "Il me faut du terreau.", inputMode: "text", attachmentIds: [] },
      );

      // Un profil manquant ne doit pas priver l'utilisateur de son tour de
      // dialogue : on retient le périmètre d'un compte qui n'a jamais ouvert
      // ses réglages.
      expect(lastRequest(llm).tools?.map((t) => t.name)).toContain("suggest_task_list");
    });
  });

  describe("assignFolders", () => {
    it("remplace l'ensemble des rattachements plutôt que d'en ajouter un (§5.2, A.1)", async () => {
      const repo = makeRepository();

      await makeService(repo, makeLlm()).assignFolders(
        "conv-1",
        { folderIds: ["sante", "assurances"], source: "user" },
        TOKEN,
      );

      expect(repo.setFolders).toHaveBeenCalledWith(
        "conv-1",
        ["sante", "assurances"],
        "user",
        TOKEN,
      );
    });

    it("détache la conversation de tous ses dossiers quand la liste est vide", async () => {
      const repo = makeRepository();

      const result = await makeService(repo, makeLlm()).assignFolders(
        "conv-1",
        { folderIds: [], source: "user" },
        TOKEN,
      );

      expect(repo.setFolders).toHaveBeenCalledWith("conv-1", [], "user", TOKEN);
      expect(result.folderIds).toEqual([]);
    });

    it("signale une conversation introuvable plutôt que d'écrire un rangement dans le vide", async () => {
      const repo = makeRepository({ findById: jest.fn().mockResolvedValue(null) });

      await expect(
        makeService(repo, makeLlm()).assignFolders(
          "absente",
          { folderIds: ["sante"], source: "user" },
          TOKEN,
        ),
      ).rejects.toMatchObject({ status: 404 });
      expect(repo.setFolders).not.toHaveBeenCalled();
    });
  });

  describe("extractTaskList (§13.4.1, #17)", () => {
    it("convertit l'historique du fil en todoliste, sans rien écrire dans la conversation", async () => {
      const repo = makeRepository();
      const created = makeSuggestion({
        kind: "create_task_list",
        payload: { lists: [{ title: "Courses", kind: "shopping", items: [{ title: "Terreau" }] }] },
      });
      const suggestions = makeSuggestionRepository({
        create: jest.fn().mockResolvedValue(created),
      });
      const llm = makeLlm(
        [],
        [
          {
            id: "call-1",
            name: "suggest_task_list",
            input: {
              message: "Je t'organise ça ?",
              lists: [{ title: "Courses", kind: "shopping", items: [{ title: "Terreau" }] }],
            },
          },
        ],
      );

      const suggestion = await makeService(repo, llm, suggestions).extractTaskList(
        "conv-1",
        USER,
        TOKEN,
      );

      expect(suggestion).toBe(created);
      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({ conversationId: "conv-1", kind: "create_task_list" }),
        TOKEN,
      );
      // Un appel dédié, hors du tour de dialogue ordinaire : rien n'est écrit
      // dans le fil, contrairement à un envoi de message classique.
      expect(repo.appendMessage).not.toHaveBeenCalled();
    });

    it("ramène aussi l'échéance à minuit local ici (A.3, #18)", async () => {
      const repo = makeRepository();
      const suggestions = makeSuggestionRepository();
      const llm = makeLlm(
        [],
        [
          {
            id: "call-1",
            name: "suggest_task_list",
            input: {
              message: "Je t'organise ça ?",
              lists: [
                {
                  title: "Courses",
                  kind: "shopping",
                  // Convention de « fin de journée » qu'un LLM produit souvent :
                  // sans ce même filet qu'au fil du dialogue ordinaire, cette
                  // échéance extraite ici y échapperait.
                  dueAt: "2026-09-10T23:59:00.000+02:00",
                  items: [{ title: "Terreau" }],
                },
              ],
            },
          },
        ],
      );

      await makeService(repo, llm, suggestions).extractTaskList("conv-1", USER, TOKEN);

      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          payload: expect.objectContaining({
            lists: [expect.objectContaining({ dueAt: "2026-09-09T22:00:00.000Z" })],
          }),
        }),
        TOKEN,
      );
    });

    it("regroupe plusieurs appels suggest_task_list séparés en une seule proposition", async () => {
      const repo = makeRepository();
      const suggestions = makeSuggestionRepository();
      const llm = makeLlm(
        [],
        [
          {
            id: "call-1",
            name: "suggest_task_list",
            input: {
              message: "Je t'organise les achats ?",
              lists: [{ title: "Achats jardin", kind: "shopping", items: [{ title: "Terreau" }] }],
            },
          },
          {
            id: "call-2",
            name: "suggest_task_list",
            input: {
              message: "Et les travaux ?",
              lists: [{ title: "Travaux jardin", kind: "todo", items: [{ title: "Désherber" }] }],
            },
          },
        ],
      );

      await makeService(repo, llm, suggestions).extractTaskList("conv-1", USER, TOKEN);

      // Sans le regroupement, seul le premier appel (`toolCalls.find`) survivait :
      // la liste de travaux disparaissait silencieusement — le symptôme rapporté
      // (« l'IA ne propose que le 1er choix »).
      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          payload: expect.objectContaining({
            lists: [
              expect.objectContaining({ title: "Achats jardin" }),
              expect.objectContaining({ title: "Travaux jardin" }),
            ],
          }),
        }),
        TOKEN,
      );
    });

    it("ne propose que l'outil de conversion au modèle, pas le jeu habituel", async () => {
      const llm = makeLlm();

      await expect(
        makeService(makeRepository(), llm).extractTaskList("conv-1", USER, TOKEN),
      ).rejects.toMatchObject({ status: 422 });

      // Sans appel exploitable, il n'y a rien à capturer : le geste explicite
      // n'a pas plus de garantie qu'une proposition spontanée.
      expect(lastRequest(llm).tools?.map((t) => t.name)).toEqual(["suggest_task_list"]);
    });

    it("refuse de convertir le canal permanent", async () => {
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeConversation({ kind: "assistant" })),
      });

      await expect(makeService(repo).extractTaskList("conv-1", USER, TOKEN)).rejects.toMatchObject({
        status: 422,
      });
    });

    it("refuse quand la détection de todolistes est désactivée dans les réglages (A.10)", async () => {
      const users = makeUserRepository({ proactiveTaskDetection: false });

      await expect(
        makeService(
          makeRepository(),
          makeLlm(),
          makeSuggestionRepository(),
          makeFolderRepository(),
          users,
        ).extractTaskList("conv-1", USER, TOKEN),
      ).rejects.toMatchObject({ status: 403 });
    });

    it("refuse une conversation sans historique exploitable", async () => {
      const repo = makeRepository({ listMessages: emptyThread() });

      await expect(makeService(repo).extractTaskList("conv-1", USER, TOKEN)).rejects.toMatchObject({
        status: 422,
      });
    });
  });

  describe("correction des échéances relatives (A.3, #18)", () => {
    it("date chaque ligne de son propre jour, expression relative fiabilisée comprise", async () => {
      const suggestions = makeSuggestionRepository();
      const llm = makeLlm(
        [],
        [
          {
            id: "call-1",
            name: "suggest_task_list",
            input: {
              message: "Je te les organise ?",
              lists: [
                {
                  title: "Tâches Okiosk",
                  kind: "todo",
                  items: [
                    { title: "Refaire le site internet", dueOn: "2026-09-12" },
                    // Jour fautif du modèle : NOW est le mercredi 2 septembre,
                    // le prochain vendredi est le 4.
                    { title: "Appeler l'imprimeur", dueOn: "2026-09-11", dueOnText: "vendredi" },
                    // Déjà passé : la ligne reste, sans date.
                    { title: "Relire la charte", dueOn: "2026-08-28" },
                  ],
                },
              ],
            },
          },
        ],
      );

      await drain(makeService(makeRepository(), llm, suggestions), {
        content: "Le site pour le 12, l'imprimeur vendredi, la charte fin août.",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          payload: {
            lists: [
              {
                title: "Tâches Okiosk",
                kind: "todo",
                dueAt: null,
                items: [
                  { title: "Refaire le site internet", dueOn: "2026-09-12" },
                  { title: "Appeler l'imprimeur", dueOn: "2026-09-04" },
                  { title: "Relire la charte", dueOn: null },
                ],
              },
            ],
          },
        }),
        TOKEN,
      );
    });

    it("remplace l'échéance du modèle par le calcul déterministe quand l'expression est reconnue", async () => {
      const suggestions = makeSuggestionRepository();
      const llm = makeLlm(
        [],
        [
          {
            id: "call-1",
            name: "suggest_task_list",
            input: {
              message: "Je t'organise ça ?",
              lists: [
                {
                  title: "Courses",
                  kind: "shopping",
                  // Date fautive du modèle : le serveur doit la corriger.
                  // NOW est un mercredi (2 septembre) : le prochain vendredi
                  // est le 4, minuit Paris.
                  dueAt: "2026-09-01T00:00:00.000Z",
                  dueAtText: "vendredi",
                  items: [{ title: "Pain" }],
                },
              ],
            },
          },
        ],
      );

      await drain(makeService(makeRepository(), llm, suggestions), {
        content: "Il me faut du pain pour vendredi.",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          payload: expect.objectContaining({
            lists: [
              expect.objectContaining({ title: "Courses", dueAt: "2026-09-03T22:00:00.000Z" }),
            ],
          }),
        }),
        TOKEN,
      );
    });

    it("conserve l'heure donnée explicitement même quand le jour vient du filet déterministe", async () => {
      const suggestions = makeSuggestionRepository();
      const llm = makeLlm(
        [],
        [
          {
            id: "call-1",
            name: "suggest_task_list",
            input: {
              message: "Je t'organise ça ?",
              lists: [
                {
                  title: "Courses",
                  kind: "shopping",
                  dueAt: "2026-09-05T08:00:00.000Z",
                  dueAtText: "samedi",
                  dueTime: "10:00",
                  items: [{ title: "Œufs" }],
                },
              ],
            },
          },
        ],
      );

      await drain(makeService(makeRepository(), llm, suggestions), {
        content: "Crée une liste de courses pour samedi à 10h.",
        inputMode: "text",
        attachmentIds: [],
      });

      // Le jour vient du filet (le prochain samedi, 5 septembre), mais
      // `dueTime` porte l'heure donnée explicitement : elle n'est plus
      // perdue au passage du filet, contrairement à avant ce champ (#18).
      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          payload: expect.objectContaining({
            lists: [
              expect.objectContaining({ title: "Courses", dueAt: "2026-09-05T08:00:00.000Z" }),
            ],
          }),
        }),
        TOKEN,
      );
    });

    it("ignore l'heure du calcul du modèle en l'absence de dueTime, même non nulle", async () => {
      const suggestions = makeSuggestionRepository();
      const llm = makeLlm(
        [],
        [
          {
            id: "call-1",
            name: "suggest_task_list",
            input: {
              message: "Je t'organise ça ?",
              lists: [
                {
                  title: "Courses",
                  kind: "shopping",
                  // Le modèle s'est trompé de fuseau (2h du matin à Paris,
                  // ni minuit ni une heure demandée) sans qu'aucune heure
                  // n'ait été donnée : sans `dueTime`, ce n'est pas une heure
                  // à retenir — la déduire de `dueAt` créerait un faux
                  // rendez-vous là où l'utilisateur n'en a jamais demandé.
                  dueAt: "2026-09-05T00:00:00.000Z",
                  dueAtText: "samedi",
                  items: [{ title: "Œufs" }],
                },
              ],
            },
          },
        ],
      );

      await drain(makeService(makeRepository(), llm, suggestions), {
        content: "Crée une liste de courses pour samedi.",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          payload: expect.objectContaining({
            lists: [expect.objectContaining({ dueAt: "2026-09-04T22:00:00.000Z" })],
          }),
        }),
        TOKEN,
      );
    });

    it("ignore une heure au format invalide plutôt que d'échouer", async () => {
      const suggestions = makeSuggestionRepository();
      const llm = makeLlm(
        [],
        [
          {
            id: "call-1",
            name: "suggest_task_list",
            input: {
              message: "Je t'organise ça ?",
              lists: [
                {
                  title: "Courses",
                  kind: "shopping",
                  dueAt: "2026-09-05T08:00:00.000Z",
                  dueAtText: "samedi",
                  // Hallucination de format : ni « HH:mm » ni exploitable.
                  dueTime: "10h",
                  items: [{ title: "Œufs" }],
                },
              ],
            },
          },
        ],
      );

      await drain(makeService(makeRepository(), llm, suggestions), {
        content: "Crée une liste de courses pour samedi.",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          payload: expect.objectContaining({
            lists: [expect.objectContaining({ dueAt: "2026-09-04T22:00:00.000Z" })],
          }),
        }),
        TOKEN,
      );
    });

    it("ramène l'échéance du modèle à minuit local quand l'expression n'est pas reconnue", async () => {
      const suggestions = makeSuggestionRepository();
      const llm = makeLlm(
        [],
        [
          {
            id: "call-1",
            name: "suggest_task_list",
            input: {
              message: "Je t'organise ça ?",
              lists: [
                {
                  title: "Courses",
                  kind: "shopping",
                  // Minuit UTC, mais « le 15 septembre » n'est pas reconnu par
                  // le filet déterministe : le calcul du modèle reste la base,
                  // mais son heure est tout de même ramenée à minuit à Paris —
                  // une todoliste ne porte jamais d'horaire (A.3, #18).
                  dueAt: "2026-09-15T00:00:00.000Z",
                  dueAtText: "le 15 septembre",
                  items: [{ title: "Pain" }],
                },
              ],
            },
          },
        ],
      );

      await drain(makeService(makeRepository(), llm, suggestions), {
        content: "Il me faut du pain pour le 15.",
        inputMode: "text",
        attachmentIds: [],
      });

      // Minuit à Paris le 15 septembre, encore à l'heure d'été (UTC+2).
      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          payload: expect.objectContaining({
            lists: [expect.objectContaining({ dueAt: "2026-09-14T22:00:00.000Z" })],
          }),
        }),
        TOKEN,
      );
    });

    it("ramène l'échéance du modèle à minuit local quand la liste ne porte pas d'expression source", async () => {
      const suggestions = makeSuggestionRepository();
      const llm = makeLlm(
        [],
        [
          {
            id: "call-1",
            name: "suggest_task_list",
            input: {
              message: "Je t'organise ça ?",
              lists: [
                {
                  title: "Courses",
                  kind: "shopping",
                  dueAt: "2026-09-10T00:00:00.000Z",
                  items: [{ title: "Pain" }],
                },
              ],
            },
          },
        ],
      );

      await drain(makeService(makeRepository(), llm, suggestions), {
        content: "Il me faut du pain.",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          payload: expect.objectContaining({
            lists: [expect.objectContaining({ dueAt: "2026-09-09T22:00:00.000Z" })],
          }),
        }),
        TOKEN,
      );
    });

    it("corrige une échéance que le modèle a calée en fin de journée plutôt qu'à minuit", async () => {
      const suggestions = makeSuggestionRepository();
      const llm = makeLlm(
        [],
        [
          {
            id: "call-1",
            name: "suggest_task_list",
            input: {
              message: "Je t'organise ça ?",
              lists: [
                {
                  title: "Courses",
                  kind: "shopping",
                  // Un LLM laissé libre retombe souvent sur cette convention de
                  // « fin de journée » plutôt que sur minuit : sans correction,
                  // un `schedule_task` accepté poserait un rendez-vous à 23h59
                  // au lieu d'un créneau journée entière.
                  dueAt: "2026-09-10T23:59:00.000+02:00",
                  items: [{ title: "Pain" }],
                },
              ],
            },
          },
        ],
      );

      await drain(makeService(makeRepository(), llm, suggestions), {
        content: "Il me faut du pain pour vendredi soir.",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          payload: expect.objectContaining({
            lists: [expect.objectContaining({ dueAt: "2026-09-09T22:00:00.000Z" })],
          }),
        }),
        TOKEN,
      );
    });

    it("efface l'échéance d'une todoliste que le modèle propose dans le passé", async () => {
      const suggestions = makeSuggestionRepository();
      const llm = makeLlm(
        [],
        [
          {
            id: "call-1",
            name: "suggest_task_list",
            input: {
              message: "Je t'organise ça ?",
              lists: [
                {
                  title: "Courses",
                  kind: "shopping",
                  // NOW est le 2 septembre : une échéance calée la veille ne
                  // doit jamais atteindre la carte proposée (§12.1).
                  dueAt: "2026-09-01T00:00:00.000Z",
                  items: [{ title: "Pain" }],
                },
              ],
            },
          },
        ],
      );

      await drain(makeService(makeRepository(), llm, suggestions), {
        content: "Il me fallait du pain hier.",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          payload: expect.objectContaining({
            lists: [expect.objectContaining({ dueAt: null })],
          }),
        }),
        TOKEN,
      );
    });
  });

  describe("création d'un rendez-vous récurrent (A.11)", () => {
    it("pose dans le fuseau du profil une heure donnée sans secondes ni fuseau", async () => {
      const suggestions = makeSuggestionRepository();
      const llm = makeLlm(
        [],
        [
          {
            id: "call-1",
            name: "suggest_recurring_event",
            input: {
              message: "J'ai noté kiné tous les mardis à 18h, je pose le rappel ?",
              title: "Kiné",
              // Un LLM laissé libre omet souvent les secondes et le fuseau,
              // ce que `isoDateTimeSchema` rejette sans cette correction —
              // la proposition disparaissait alors silencieusement.
              startsAt: "2026-09-08T18:00",
              rrule: "FREQ=WEEKLY;BYDAY=TU",
            },
          },
        ],
      );

      await drain(makeService(makeRepository(), llm, suggestions), {
        content: "J'ai kiné tous les mardis à 18h.",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "create_recurring_event",
          // 18h à Paris, heure d'été : 16h UTC. Lue dans le fuseau du serveur,
          // la kiné tombait à 20h pour l'utilisateur.
          payload: expect.objectContaining({ startsAt: "2026-09-08T16:00:00.000Z" }),
        }),
        TOKEN,
      );
    });
  });

  describe("carte annoncée sans appel d'outil (§12.1)", () => {
    const EVENT_CALL: LlmToolCall = {
      id: "call-1",
      name: "suggest_events",
      input: {
        message: "Je te pose le dentiste jeudi 18h ?",
        events: [{ title: "Dentiste", startsAt: "2026-11-19T18:00:00.000Z" }],
      },
    };

    it("relance le modèle pour obtenir la carte qu'il a annoncée sans l'appeler", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const suggestions = makeSuggestionRepository();
      const llm = makeLlmTurns([
        { chunks: ["(La proposition apparaît ci-dessous pour confirmation.)"] },
        { toolCalls: [EVENT_CALL] },
      ]);

      await drain(makeService(makeRepository(), llm, suggestions), {
        content: "parfait",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(callCount(llm)).toBe(2);
      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({ kind: "create_events" }),
        TOKEN,
      );
      jest.restoreAllMocks();
    });

    it("remplace la promesse par un message honnête quand la relance ne produit rien", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const suggestions = makeSuggestionRepository();
      const repo = makeRepository();
      const llm = makeLlmTurns([{ chunks: ["Rendez-vous noté : dentiste jeudi 18h."] }, {}]);

      await drain(makeService(repo, llm, suggestions), {
        content: "ok c'est bon",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(suggestions.create).not.toHaveBeenCalled();
      expect(repo.appendMessage).toHaveBeenNthCalledWith(
        2,
        "conv-1",
        USER,
        expect.objectContaining({ content: expect.stringContaining("pas pu préparer la carte") }),
        TOKEN,
      );
      jest.restoreAllMocks();
    });

    it("relance quand le modèle décrit le rendez-vous et demande de confirmer en texte", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const suggestions = makeSuggestionRepository();
      // Texte relevé en production le 17 novembre (V0.00.73).
      const llm = makeLlmTurns([
        {
          chunks: [
            "Je te propose de noter ce rendez-vous chez le dentiste pour vendredi 20 novembre à 18h. Est-ce que cela te convient ?",
          ],
        },
        { toolCalls: [EVENT_CALL] },
      ]);

      await drain(makeService(makeRepository(), llm, suggestions), {
        content: "rdv chez le dentiste vendredi à 18h",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(callCount(llm)).toBe(2);
      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({ kind: "create_events" }),
        TOKEN,
      );
      jest.restoreAllMocks();
    });

    it("relance quand le modèle demande en texte « Je te la pose demain à 10h ? » sans carte", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const suggestions = makeSuggestionRepository();
      // Texte relevé en production le 15 décembre : la chose y est désignée par « la », sans le mot liste.
      const llm = makeLlmTurns([
        { chunks: ["Je te la pose demain, mardi 16 décembre 2026 à 10h ?"] },
        { toolCalls: [EVENT_CALL] },
      ]);

      await drain(makeService(makeRepository(), llm, suggestions), {
        content: "pose-moi une liste de tâches demain à 10h : test",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(callCount(llm)).toBe(2);
      jest.restoreAllMocks();
    });

    it("relance quand le modèle écrit « Je te les ajoute à la liste de courses… » sans carte", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const suggestions = makeSuggestionRepository();
      // Texte relevé en production le 18 décembre : une promesse d'ajout, sans aucune carte.
      const llm = makeLlmTurns([
        { chunks: ["Je te les ajoute à la liste de courses de demain matin."] },
        { toolCalls: [EVENT_CALL] },
      ]);

      await drain(makeService(makeRepository(), llm, suggestions), {
        content: "laut et pain merci",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(callCount(llm)).toBe(2);
      jest.restoreAllMocks();
    });

    it("relance quand le modèle écrit « Je te la pose demain à 10h00. » sans carte", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const suggestions = makeSuggestionRepository();
      // Texte relevé en production le 17 décembre (V0.00.83) : une phrase affirmative, sans carte.
      const llm = makeLlmTurns([
        { chunks: ["Je te la pose demain à 10h00."] },
        { toolCalls: [EVENT_CALL] },
      ]);

      await drain(makeService(makeRepository(), llm, suggestions), {
        content: 'pause moi un tache demain à 10h00 "TEST" ?',
        inputMode: "text",
        attachmentIds: [],
      });

      expect(callCount(llm)).toBe(2);
      jest.restoreAllMocks();
    });

    it("ne relance pas quand « te convient » ne porte que sur l'heure", async () => {
      const llm = makeLlmTurns([
        {
          chunks: [
            "Pour ton rendez-vous chez le dentiste, 10h te convient ? Sinon donne-moi l'heure.",
          ],
        },
      ]);

      await drain(makeService(makeRepository(), llm));

      expect(callCount(llm)).toBe(1);
    });

    it("ne relance pas quand le modèle demande seulement l'heure", async () => {
      const llm = makeLlmTurns([
        { chunks: ["Pouvez-vous me donner l'heure ? 10h, cela vous va ?"] },
      ]);

      await drain(makeService(makeRepository(), llm));

      expect(callCount(llm)).toBe(1);
    });

    it("ne relance pas quand la carte a bien été appelée", async () => {
      const llm = makeLlmTurns([
        { chunks: ["La proposition apparaît ci-dessous."], toolCalls: [EVENT_CALL] },
      ]);

      await drain(makeService(makeRepository(), llm));

      expect(callCount(llm)).toBe(1);
    });
  });

  describe("création de plusieurs rendez-vous ponctuels (A.3)", () => {
    it("capture une carte par rendez-vous quand un seul appel en porte plusieurs", async () => {
      const suggestions = makeSuggestionRepository();
      const llm = makeLlm(
        [],
        [
          {
            id: "call-1",
            name: "suggest_events",
            input: {
              message: "Je te pose ces deux rendez-vous dans ton agenda ?",
              events: [
                { title: "Dentiste", startsAt: "2026-09-10T15:00:00.000Z" },
                { title: "Coiffeur", startsAt: "2026-09-11T08:00:00.000Z" },
              ],
            },
          },
        ],
      );

      await drain(makeService(makeRepository(), llm, suggestions), {
        content:
          "J'ai rendez-vous chez le dentiste jeudi à 17h et chez le coiffeur vendredi à 10h.",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(suggestions.create).toHaveBeenCalledTimes(2);
      expect(suggestions.create).toHaveBeenNthCalledWith(
        1,
        USER,
        expect.objectContaining({
          kind: "create_events",
          payload: { events: [{ title: "Dentiste", startsAt: "2026-09-10T15:00:00.000Z" }] },
        }),
        TOKEN,
      );
      expect(suggestions.create).toHaveBeenNthCalledWith(
        2,
        USER,
        expect.objectContaining({
          kind: "create_events",
          payload: { events: [{ title: "Coiffeur", startsAt: "2026-09-11T08:00:00.000Z" }] },
        }),
        TOKEN,
      );
    });

    it("pose à 17h à Paris un rendez-vous donné « 17h » sans secondes ni fuseau", async () => {
      const suggestions = makeSuggestionRepository();
      const llm = makeLlm(
        [],
        [
          {
            id: "call-1",
            name: "suggest_events",
            input: {
              message: "Je te pose ce rendez-vous dans ton agenda ?",
              events: [{ title: "Dentiste", startsAt: "2026-09-10T17:00" }],
            },
          },
        ],
      );

      await drain(makeService(makeRepository(), llm, suggestions), {
        content: "J'ai rendez-vous chez le dentiste jeudi à 17h.",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "create_events",
          payload: { events: [{ title: "Dentiste", startsAt: "2026-09-10T15:00:00.000Z" }] },
        }),
        TOKEN,
      );
    });

    it("suit le changement d'heure pour une heure donnée sans fuseau", async () => {
      const suggestions = makeSuggestionRepository();
      const llm = makeLlm(
        [],
        [
          {
            id: "call-1",
            name: "suggest_events",
            input: {
              message: "Je te pose ce rendez-vous dans ton agenda ?",
              events: [{ title: "Dentiste", startsAt: "2026-11-05T17:00:00" }],
            },
          },
        ],
      );

      await drain(makeService(makeRepository(), llm, suggestions), {
        content: "J'ai rendez-vous chez le dentiste le 5 novembre à 17h.",
        inputMode: "text",
        attachmentIds: [],
      });

      // Heure d'hiver : Paris est à UTC+1.
      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          payload: { events: [{ title: "Dentiste", startsAt: "2026-11-05T16:00:00.000Z" }] },
        }),
        TOKEN,
      );
    });

    it("laisse à minuit du profil un rendez-vous daté sans heure", async () => {
      const suggestions = makeSuggestionRepository();
      const llm = makeLlm(
        [],
        [
          {
            id: "call-1",
            name: "suggest_events",
            input: {
              message: "Je te pose ce rendez-vous dans ton agenda ?",
              events: [{ title: "Salon", startsAt: "2026-09-10" }],
            },
          },
        ],
      );

      await drain(makeService(makeRepository(), llm, suggestions), {
        content: "Il y a le salon jeudi.",
        inputMode: "text",
        attachmentIds: [],
      });

      // Minuit à Paris : c'est ce qui en fait un rendez-vous sur la journée
      // entière à l'acceptation, et non un créneau de 2h du matin.
      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          payload: { events: [{ title: "Salon", startsAt: "2026-09-09T22:00:00.000Z" }] },
        }),
        TOKEN,
      );
    });

    it("garde l'instant d'une heure qui porte son propre décalage", async () => {
      const suggestions = makeSuggestionRepository();
      const llm = makeLlm(
        [],
        [
          {
            id: "call-1",
            name: "suggest_events",
            input: {
              message: "Je te pose ce rendez-vous dans ton agenda ?",
              events: [{ title: "Dentiste", startsAt: "2026-09-10T17:00:00+02:00" }],
            },
          },
        ],
      );

      await drain(makeService(makeRepository(), llm, suggestions), {
        content: "J'ai rendez-vous chez le dentiste jeudi à 17h.",
        inputMode: "text",
        attachmentIds: [],
      });

      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          payload: { events: [{ title: "Dentiste", startsAt: "2026-09-10T15:00:00.000Z" }] },
        }),
        TOKEN,
      );
    });

    it("retire suggest_events quand la planification proactive est coupée", async () => {
      const llm = makeLlm();

      await drain(
        makeService(
          makeRepository(),
          llm,
          makeSuggestionRepository(),
          makeFolderRepository(),
          makeUserRepository({ proactiveScheduling: false }),
        ),
        {
          content: "J'ai rendez-vous chez le dentiste jeudi à 17h.",
          inputMode: "text",
          attachmentIds: [],
        },
      );

      const tools = lastRequest(llm).tools?.map((t) => t.name) ?? [];
      expect(tools).not.toContain("suggest_events");
      expect(lastRequest(llm).system).not.toContain("suggest_events");
    });
  });

  describe("reprogrammation d'une todoliste existante (§12.1, A.2)", () => {
    const EXISTING_LIST = makeTaskList({
      id: "11111111-1111-4111-8111-111111111111",
      title: "Travaux jardin",
      kind: "todo",
      dueAt: "2026-09-05T00:00:00.000Z",
      conversationId: "conv-1",
    });

    it("expose l'outil de reprogrammation dès qu'une liste est née de ce fil", async () => {
      const llm = makeLlm();
      const tasks = makeTaskRepository([EXISTING_LIST]);

      await drain(
        makeService(
          makeRepository(),
          llm,
          makeSuggestionRepository(),
          makeFolderRepository(),
          makeUserRepository(),
          makeCalendarRepository(),
          tasks,
        ),
      );

      expect(lastRequest(llm).tools?.map((t) => t.name)).toContain("suggest_task_list_due_date");
      expect(lastRequest(llm).system ?? "").toContain("échéance 2026-09-05T00:00:00.000Z");
    });

    it("pose la carte tout de suite : heure par défaut, ou maintenant, sans question", async () => {
      const llm = makeLlm();

      await drain(makeService(makeRepository(), llm));

      // Yann, 15 décembre : ajouter doit être très simple, la carte d'abord, la question dessus.
      const system = lastRequest(llm).system ?? "";
      expect(system).toContain("la carte vient tout de suite");
      expect(system).toContain("pose la tâche MAINTENANT");
      expect(system).toContain("propose la");
      expect(system).not.toContain("Pouvez-vous me donner l'heure");
    });

    it("traite les lignes vides et les « X2 » d'un texte collé comme du bruit", async () => {
      const llm = makeLlm();

      await drain(makeService(makeRepository(), llm));

      expect(lastRequest(llm).system ?? "").toContain("c'est du bruit");
    });

    it("ne propose pas de reprogrammer quand le fil n'a encore aucune liste", async () => {
      const llm = makeLlm();

      await drain(makeService(makeRepository(), llm));

      expect(lastRequest(llm).tools?.map((t) => t.name)).not.toContain(
        "suggest_task_list_due_date",
      );
    });

    it("capture une reprogrammation vers une date résolue par le filet déterministe", async () => {
      const suggestions = makeSuggestionRepository();
      const tasks = makeTaskRepository([EXISTING_LIST]);
      const llm = makeLlm(
        [],
        [
          {
            id: "call-1",
            name: "suggest_task_list_due_date",
            input: {
              message: "Je décale Travaux jardin à vendredi ?",
              listId: EXISTING_LIST.id,
              // Date fautive du modèle, comme pour la création : le calcul
              // déterministe du serveur la remplace.
              dueAt: "2026-09-01T00:00:00.000Z",
              dueAtText: "vendredi",
            },
          },
        ],
      );

      await drain(
        makeService(
          makeRepository(),
          llm,
          suggestions,
          makeFolderRepository(),
          makeUserRepository(),
          makeCalendarRepository(),
          tasks,
        ),
        {
          content: "Décale les travaux du jardin à vendredi.",
          inputMode: "text",
          attachmentIds: [],
        },
      );

      // Vendredi 4 septembre, minuit à Paris.
      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "update_task_list_due_date",
          payload: { listId: EXISTING_LIST.id, dueAt: "2026-09-03T22:00:00.000Z" },
        }),
        TOKEN,
      );
    });

    it("conserve l'heure donnée explicitement lors d'une reprogrammation", async () => {
      const suggestions = makeSuggestionRepository();
      const tasks = makeTaskRepository([EXISTING_LIST]);
      const llm = makeLlm(
        [],
        [
          {
            id: "call-1",
            name: "suggest_task_list_due_date",
            input: {
              message: "Je décale Travaux jardin à vendredi 14h ?",
              listId: EXISTING_LIST.id,
              dueAt: "2026-09-04T12:00:00.000Z",
              dueAtText: "vendredi",
              dueTime: "14:00",
            },
          },
        ],
      );

      await drain(
        makeService(
          makeRepository(),
          llm,
          suggestions,
          makeFolderRepository(),
          makeUserRepository(),
          makeCalendarRepository(),
          tasks,
        ),
        {
          content: "Décale les travaux du jardin à vendredi 14h.",
          inputMode: "text",
          attachmentIds: [],
        },
      );

      // Vendredi 4 septembre, 14h à Paris (UTC+2).
      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "update_task_list_due_date",
          payload: { listId: EXISTING_LIST.id, dueAt: "2026-09-04T12:00:00.000Z" },
        }),
        TOKEN,
      );
    });

    it("abandonne une reprogrammation dont la nouvelle échéance retombe dans le passé", async () => {
      const suggestions = makeSuggestionRepository();
      const tasks = makeTaskRepository([EXISTING_LIST]);
      // Le tour porte une réponse écrite : sans elle, la proposition écartée
      // le laisserait vide, et c'est ce tour vide qui serait signalé.
      const llm = makeLlm(
        ["Le 1er est déjà passé."],
        [
          {
            id: "call-1",
            name: "suggest_task_list_due_date",
            input: {
              message: "Je décale Travaux jardin ?",
              listId: EXISTING_LIST.id,
              dueAt: "2026-09-01T00:00:00.000Z",
            },
          },
        ],
      );

      await drain(
        makeService(
          makeRepository(),
          llm,
          suggestions,
          makeFolderRepository(),
          makeUserRepository(),
          makeCalendarRepository(),
          tasks,
        ),
        { content: "Décale les travaux du jardin au 1er.", inputMode: "text", attachmentIds: [] },
      );

      expect(suggestions.create).not.toHaveBeenCalled();
    });
  });

  describe("modification des lignes d'une todoliste existante (§12.1, A.2)", () => {
    const EXISTING_LIST = makeTaskList({
      id: "11111111-1111-4111-8111-111111111111",
      title: "Courses",
      kind: "shopping",
      conversationId: "conv-1",
      tasks: [makeTaskListItem({ id: "22222222-2222-4222-8222-222222222222", title: "Pain" })],
    });

    it("expose l'outil dès qu'une liste du fil porte des lignes", async () => {
      const llm = makeLlm();

      await drain(
        makeService(
          makeRepository(),
          llm,
          makeSuggestionRepository(),
          makeFolderRepository(),
          makeUserRepository(),
          makeCalendarRepository(),
          makeTaskRepository([EXISTING_LIST]),
        ),
      );

      expect(lastRequest(llm).tools?.map((t) => t.name)).toContain("suggest_update_task_items");
      expect(lastRequest(llm).system ?? "").toContain("suggest_update_task_items");
    });

    it("ne propose pas de modifier des lignes quand les listes du fil sont vides", async () => {
      const llm = makeLlm();
      const empty = makeTaskList({
        id: "11111111-1111-4111-8111-111111111111",
        title: "Courses",
        kind: "shopping",
        conversationId: "conv-1",
        tasks: [],
      });

      await drain(
        makeService(
          makeRepository(),
          llm,
          makeSuggestionRepository(),
          makeFolderRepository(),
          makeUserRepository(),
          makeCalendarRepository(),
          makeTaskRepository([empty]),
        ),
      );

      const tools = lastRequest(llm).tools?.map((t) => t.name) ?? [];
      expect(tools).not.toContain("suggest_update_task_items");
      expect(tools).toContain("suggest_task_list_items");
    });
  });

  describe("correction des todolistes proposées (§12.1, A.2)", () => {
    const PENDING_LISTS = makeSuggestion({
      id: "sug-1",
      kind: "create_task_list",
      status: "pending",
      message: "Je te les organise ?",
    });

    /** Appel relevé sur « Organisation samedi » : les courses détaillées, les devoirs inchangés. */
    const CORRECTED: LlmToolCall = {
      id: "call-1",
      name: "suggest_task_list",
      input: {
        message: "Je te propose les courses détaillées ?",
        lists: [
          {
            title: "Courses",
            kind: "shopping",
            items: [{ title: "Pâtes à lasagnes" }, { title: "Viande hachée" }],
          },
          { title: "Devoirs", kind: "todo", items: [{ title: "Maths" }, { title: "Français" }] },
        ],
      },
    };

    /** Dépôt qui rend la proposition telle qu'elle vient d'être enregistrée. */
    const makeRecordingSuggestions = (decided: Suggestion[]) =>
      makeSuggestionRepository({
        listForConversation: jest.fn().mockResolvedValue(decided),
        create: jest
          .fn()
          .mockImplementation((_userId: string, input: Partial<Suggestion>) =>
            Promise.resolve(makeSuggestion({ id: "sug-2", ...input })),
          ),
      });

    /** Titres des listes portées par la proposition enregistrée. */
    const proposedTitles = (suggestions: ISuggestionRepository): unknown[] => {
      const call = (suggestions.create as jest.Mock).mock.calls[0] as [
        string,
        { payload: { lists: { title: string }[] } },
      ];
      return call[1].payload.lists.map((list) => list.title);
    };

    it("laisse au modèle de quoi corriger une proposition de todolistes qui attend", async () => {
      const llm = makeLlm();

      await drain(makeService(makeRepository(), llm, makeRecordingSuggestions([PENDING_LISTS])));

      // « Détaille les courses » pendant que la carte attend : sans l'outil, le
      // modèle répondait « voici ta liste détaillée » sans rien proposer.
      expect(lastRequest(llm).tools?.map((t) => t.name)).toContain("suggest_task_list");
      expect(lastRequest(llm).system ?? "").toContain("remplace la carte en attente");
    });

    it("retire la proposition en attente que la version corrigée remplace", async () => {
      const suggestions = makeRecordingSuggestions([PENDING_LISTS]);

      await drain(
        makeService(
          makeRepository(),
          makeLlm(["C'est détaillé dans la carte."], [CORRECTED]),
          suggestions,
        ),
        { content: "Détaille les courses", inputMode: "text", attachmentIds: [] },
      );

      // Accepter les deux cartes créerait les listes en double.
      expect(suggestions.create).toHaveBeenCalledTimes(1);
      expect(suggestions.markResolved).toHaveBeenCalledWith("sug-1", "expired", TOKEN);
    });

    it("ne retire rien quand aucune proposition de todolistes n'attend", async () => {
      const suggestions = makeRecordingSuggestions([]);

      await drain(makeService(makeRepository(), makeLlm(["Voilà."], [CORRECTED]), suggestions));

      expect(suggestions.create).toHaveBeenCalledTimes(1);
      expect(suggestions.markResolved).not.toHaveBeenCalled();
    });

    it("écarte une todoliste reproposée alors qu'elle existe déjà sur ce fil", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const suggestions = makeRecordingSuggestions([]);
      const existing = makeTaskList({
        title: "courses",
        tasks: [makeTaskListItem({ id: "22222222-2222-4222-8222-222222222222", title: "Légumes" })],
      });

      await drain(
        makeService(
          makeRepository(),
          makeLlm(["Je recommence."], [CORRECTED]),
          suggestions,
          makeFolderRepository(),
          makeUserRepository(),
          makeCalendarRepository(),
          makeTaskRepository([existing]),
        ),
        { content: "Tout recommencer", inputMode: "text", attachmentIds: [] },
      );

      // « Tout recommencer » recréait les deux listes : celle qui existe se
      // modifie, seule la nouvelle se propose.
      expect(proposedTitles(suggestions)).toEqual(["Devoirs"]);
      jest.restoreAllMocks();
    });

    it("garde une liste du même titre proposée à un autre moment", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const suggestions = makeRecordingSuggestions([]);
      const existing = makeTaskList({ title: "PRO", dueAt: "2030-01-02T09:00:00.000Z" });
      const later: LlmToolCall = {
        id: "call-2",
        name: "suggest_task_list",
        input: {
          message: "Je pose la liste PRO à 11h30 ?",
          lists: [
            {
              title: "PRO",
              kind: "todo",
              dueAt: "2030-01-02T10:30:00.000Z",
              items: [{ title: "SPORTEED : faire un retour UX UI" }],
            },
          ],
        },
      };

      await drain(
        makeService(
          makeRepository(),
          makeLlm(["Voilà."], [later]),
          suggestions,
          makeFolderRepository(),
          makeUserRepository(),
          makeCalendarRepository(),
          makeTaskRepository([existing]),
        ),
        { content: "celle-ci à 11h30, PRO", inputMode: "text", attachmentIds: [] },
      );

      // Yann, 1er décembre : la seconde « PRO » était écartée comme un doublon.
      expect(proposedTitles(suggestions)).toEqual(["PRO"]);
      jest.restoreAllMocks();
    });

    it("demande quoi changer quand le modèle repropose, sans un mot, des listes qui existent déjà", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const repo = makeRepository();
      const suggestions = makeRecordingSuggestions([]);
      const lists = ["Courses", "Devoirs"].map((title, index) =>
        makeTaskList({
          id: `11111111-1111-4111-8111-11111111111${index}`,
          title,
          tasks: [makeTaskListItem({ id: `22222222-2222-4222-8222-22222222222${index}` })],
        }),
      );
      const llm = makeLlmTurns([{ toolCalls: [CORRECTED] }]);

      await drain(
        makeService(
          repo,
          llm,
          suggestions,
          makeFolderRepository(),
          makeUserRepository(),
          makeCalendarRepository(),
          makeTaskRepository(lists),
        ),
        { content: "Tout recommencer", inputMode: "text", attachmentIds: [] },
      );

      // Relancé, le modèle présentait les listes en texte et demandait de
      // confirmer — sans aucune carte à valider.
      expect(callCount(llm)).toBe(1);
      expect(suggestions.create).not.toHaveBeenCalled();
      expect(repo.appendMessage).toHaveBeenNthCalledWith(
        2,
        "conv-1",
        USER,
        expect.objectContaining({
          content: "« Courses » et « Devoirs » existent déjà.",
        }),
        TOKEN,
      );
      jest.restoreAllMocks();
    });

    it("remet à la relance le contenu exact des listes de la carte", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const llm = makeLlmTurns([{ toolCalls: [CORRECTED] }, { chunks: ["Voilà pour samedi."] }]);

      await drain(makeService(makeRepository(), llm, makeRecordingSuggestions([])));

      // Sans lui, la relance détaillait en texte des lignes absentes de la carte.
      expect(requestAt(llm, 1).system ?? "").toContain(
        "- « Courses » : Pâtes à lasagnes, Viande hachée",
      );
      jest.restoreAllMocks();
    });

    it("rétablit la liste d'un ajout de lignes quand le modèle a recopié l'identifiant d'une ligne", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const suggestions = makeRecordingSuggestions([]);
      const listId = "11111111-1111-4111-8111-111111111111";
      const legumes = "22222222-2222-4222-8222-222222222222";
      const existing = makeTaskList({
        id: listId,
        title: "Courses",
        tasks: [makeTaskListItem({ id: legumes, title: "Légumes" })],
      });
      // Relevé en usage réel : « ajoute du parmesan » visait la ligne Légumes.
      const add: LlmToolCall = {
        id: "call-1",
        name: "suggest_task_list_items",
        input: {
          message: "J'ajoute du parmesan à ta liste de courses ?",
          listId: legumes,
          items: [{ title: "Parmesan" }],
        },
      };

      await drain(
        makeService(
          makeRepository(),
          makeLlm(["C'est proposé."], [add]),
          suggestions,
          makeFolderRepository(),
          makeUserRepository(),
          makeCalendarRepository(),
          makeTaskRepository([existing]),
        ),
      );

      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "add_task_list_items",
          payload: expect.objectContaining({ listId }) as unknown,
        }),
        TOKEN,
      );
      jest.restoreAllMocks();
    });

    it("rétablit l'identifiant de liste d'après les lignes que la modification désigne", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const suggestions = makeRecordingSuggestions([]);
      const listId = "11111111-1111-4111-8111-111111111111";
      const taskId = "22222222-2222-4222-8222-222222222222";
      const existing = makeTaskList({
        id: listId,
        title: "Courses",
        tasks: [makeTaskListItem({ id: taskId, title: "Salade" })],
      });
      // Relevé avec ministral-14b : un identifiant de liste qui n'existe pas,
      // des lignes justes.
      const replace: LlmToolCall = {
        id: "call-1",
        name: "suggest_update_task_items",
        input: {
          message: "Je remplace la salade par de la roquette ?",
          listId: "befad81b-9e98-46aa-87b5-fac4c1ab20f5",
          items: [{ taskId, remove: true }],
          added: [{ title: "Roquette" }],
        },
      };

      await drain(
        makeService(
          makeRepository(),
          makeLlm(["C'est proposé."], [replace]),
          suggestions,
          makeFolderRepository(),
          makeUserRepository(),
          makeCalendarRepository(),
          makeTaskRepository([existing]),
        ),
      );

      expect(suggestions.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "update_task_list_items",
          payload: expect.objectContaining({ listId }) as unknown,
        }),
        TOKEN,
      );
      jest.restoreAllMocks();
    });

    describe("ligne désignée par une modification", () => {
      const listId = "11111111-1111-4111-8111-111111111111";
      const SALADE = "22222222-2222-4222-8222-222222222221";
      const BEURRE = "22222222-2222-4222-8222-222222222222";
      const courses = makeTaskList({
        id: listId,
        title: "Courses",
        tasks: [
          makeTaskListItem({ id: SALADE, title: "Salade" }),
          makeTaskListItem({ id: BEURRE, title: "Beurre" }),
        ],
      });

      const replaceSalade = (taskId: string, currentTitle: string): LlmToolCall => ({
        id: "call-1",
        name: "suggest_update_task_items",
        input: {
          message: "Je remplace la salade par de la roquette ?",
          listId,
          items: [{ taskId, currentTitle, remove: true }],
          added: [{ title: "Roquette" }],
        },
      });

      const proposedItems = async (call: LlmToolCall): Promise<unknown> => {
        const suggestions = makeRecordingSuggestions([]);
        await drain(
          makeService(
            makeRepository(),
            makeLlm(["C'est proposé."], [call]),
            suggestions,
            makeFolderRepository(),
            makeUserRepository(),
            makeCalendarRepository(),
            makeTaskRepository([courses]),
          ),
        );
        const created = (suggestions.create as jest.Mock).mock.calls[0] as
          [string, { payload: { items: unknown } }] | undefined;
        return created?.[1].payload.items;
      };

      it("retrouve par son titre la ligne dont le modèle a recopié un autre identifiant", async () => {
        jest.spyOn(console, "warn").mockImplementation(() => undefined);

        // Relevé avec ministral-14b : l'identifiant du beurre, pour retirer la salade.
        expect(await proposedItems(replaceSalade(BEURRE, "Salade"))).toEqual([
          { taskId: SALADE, remove: true },
        ]);
        jest.restoreAllMocks();
      });

      it("écarte une ligne dont le titre recopié ne désigne aucune ligne de la liste", async () => {
        jest.spyOn(console, "warn").mockImplementation(() => undefined);

        expect(await proposedItems(replaceSalade(BEURRE, "Laitue"))).toEqual([]);
        jest.restoreAllMocks();
      });

      it("garde la ligne quand identifiant et titre se correspondent", async () => {
        expect(await proposedItems(replaceSalade(SALADE, "salade"))).toEqual([
          { taskId: SALADE, remove: true },
        ]);
      });
    });

    it("n'affiche aucune carte quand toutes les listes proposées existent déjà", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const suggestions = makeRecordingSuggestions([]);
      const lists = ["Courses", "Devoirs"].map((title, index) =>
        makeTaskList({
          id: `11111111-1111-4111-8111-11111111111${index}`,
          title,
          tasks: [makeTaskListItem({ id: `22222222-2222-4222-8222-22222222222${index}` })],
        }),
      );

      await drain(
        makeService(
          makeRepository(),
          makeLlm(["Je recommence."], [CORRECTED]),
          suggestions,
          makeFolderRepository(),
          makeUserRepository(),
          makeCalendarRepository(),
          makeTaskRepository(lists),
        ),
      );

      expect(suggestions.create).not.toHaveBeenCalled();
      jest.restoreAllMocks();
    });
  });
});

describe("foldTaskListIntoRecurringEvent", () => {
  const SERIE: LlmToolCall = {
    id: "call-1",
    name: "suggest_recurring_event",
    input: {
      message: "Je te pose PRODEEF tous les jours à midi ?",
      title: "PRODEEF",
      startsAt: "2026-11-27T12:00",
      rrule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR",
    },
  };

  const LISTE = (title: string): LlmToolCall => ({
    id: "call-2",
    name: "suggest_task_list",
    input: {
      message: "Je te pose les deux tâches ?",
      lists: [{ title, kind: "todo", items: [{ title: "SCRAPP" }, { title: "SCRAPPING" }] }],
    },
  });

  beforeEach(() => {
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it("passe les tâches de la liste de même titre dans la série et n'en propose qu'une", () => {
    const result = foldTaskListIntoRecurringEvent([SERIE, LISTE("PRODEEF")]);

    expect(result).toHaveLength(1);
    expect(result[0]?.name).toBe("suggest_recurring_event");
    expect(result[0]?.input["items"]).toEqual(["SCRAPP", "SCRAPPING"]);
  });

  it("reconnaît le même titre malgré la casse", () => {
    const result = foldTaskListIntoRecurringEvent([SERIE, LISTE("prodeef")]);

    expect(result.map((call) => call.name)).toEqual(["suggest_recurring_event"]);
  });

  it("garde la liste quand son titre n'est pas celui de la série", () => {
    const result = foldTaskListIntoRecurringEvent([SERIE, LISTE("Courses")]);

    expect(result.map((call) => call.name)).toEqual([
      "suggest_recurring_event",
      "suggest_task_list",
    ]);
    expect(result[0]?.input["items"]).toBeUndefined();
  });

  it("ne touche pas aux appels quand il n'y a pas de série", () => {
    const calls = [LISTE("PRODEEF")];

    expect(foldTaskListIntoRecurringEvent(calls)).toEqual(calls);
  });

  it("laisse les sous-tâches que le modèle a déjà mises dans la série", () => {
    const withItems: LlmToolCall = { ...SERIE, input: { ...SERIE.input, items: ["Déjà là"] } };

    const result = foldTaskListIntoRecurringEvent([withItems, LISTE("PRODEEF")]);

    expect(result).toHaveLength(1);
    expect(result[0]?.input["items"]).toEqual(["Déjà là"]);
  });
});

describe("withUserWording", () => {
  // Mercredi 2 décembre 2026, 1 h 35 à Paris.
  const NOW = new Date("2026-12-02T00:35:00.000Z");
  const MESSAGE = [
    "Peux tu m'ajouter cette tache à demain 1000 titre PRO",
    "",
    "- PATRICK : Souveraineté : Organiser visio TugDual",
    "- PATRICK : Benchmark Whatsapp ?",
    "- PATRICK : Verre Noël (Florian !)",
  ].join("\n");
  const proposal = (items: string[], dueAt = "2026-12-04T09:00:00.000Z"): LlmToolCall => ({
    id: "call-1",
    name: "suggest_task_list",
    input: {
      message: "Je te la pose demain à 10h ?",
      lists: [{ title: "PRO", kind: "todo", dueAt, items: items.map((title) => ({ title })) }],
    },
  });
  const listOf = (call: LlmToolCall) => (call.input["lists"] as Record<string, unknown>[])[0];

  it("reprend les lignes de l'utilisateur telles quelles, sans la puce", () => {
    const fixed = withUserWording(
      proposal([
        "- PATRICK : Souveraineté : Organiser visio TugDual",
        "Benchmark Whatsapp ?",
        "- Verre Noël (Florian !)",
      ]),
      MESSAGE,
      NOW,
      "Europe/Paris",
    );
    expect(listOf(fixed)?.["items"]).toEqual([
      { title: "PATRICK : Souveraineté : Organiser visio TugDual" },
      { title: "PATRICK : Benchmark Whatsapp ?" },
      { title: "PATRICK : Verre Noël (Florian !)" },
    ]);
  });

  it("pose la liste au jour nommé par l'utilisateur, à l'heure choisie par le modèle", () => {
    const fixed = withUserWording(proposal(["a", "b", "c"]), MESSAGE, NOW, "Europe/Paris");
    // Demain = jeudi 3, 10 h à Paris ; le modèle avait mis vendredi 4.
    expect(listOf(fixed)?.["dueAt"]).toBe("2026-12-03T09:00:00.000Z");
  });

  it("reprend les lignes d'un message précédent quand la réponse n'en porte pas (« Oui »)", () => {
    const fixed = withUserWording(
      proposal([
        "- PATRICK : Souveraineté : Organiser visio TugDual",
        "Benchmark Whatsapp ?",
        "Verre Noël (Florian !)",
      ]),
      { lines: MESSAGE, day: "Oui" },
      NOW,
      "Europe/Paris",
    );
    expect(listOf(fixed)?.["items"]).toEqual([
      { title: "PATRICK : Souveraineté : Organiser visio TugDual" },
      { title: "PATRICK : Benchmark Whatsapp ?" },
      { title: "PATRICK : Verre Noël (Florian !)" },
    ]);
    // « Oui » ne nomme aucun jour : celui de la proposition reste.
    expect(listOf(fixed)?.["dueAt"]).toBe("2026-12-04T09:00:00.000Z");
  });

  it("garde les astérisques d'une ligne, mais retire le gras", () => {
    const fixed = withUserWording(
      proposal(["Appeler le notaire", "Relire le contrat"]),
      "- Appeler le notaire *****\n- **Relire** le contrat",
      NOW,
      "Europe/Paris",
    );
    expect(listOf(fixed)?.["items"]).toEqual([
      { title: "Appeler le notaire *****" },
      { title: "Relire le contrat" },
    ]);
  });

  it("ne touche pas au jour quand le message en nomme plusieurs", () => {
    const fixed = withUserWording(
      proposal(["a"]),
      "Décale de lundi à mardi :\n- a\n- b",
      NOW,
      "Europe/Paris",
    );
    expect(listOf(fixed)?.["dueAt"]).toBe("2026-12-04T09:00:00.000Z");
  });

  it("laisse une ligne du modèle qui ne ressemble à aucune ligne de l'utilisateur", () => {
    const fixed = withUserWording(
      {
        ...proposal([]),
        input: { lists: [{ title: "PRO", items: [{ title: "Acheter du pain" }, { title: "x" }] }] },
      },
      MESSAGE,
      NOW,
      "Europe/Paris",
    );
    expect(listOf(fixed)?.["items"]).toEqual([{ title: "Acheter du pain" }, { title: "x" }]);
  });
});

describe("splitEventsOneByOne", () => {
  const events = (...titles: string[]): LlmToolCall => ({
    id: "call-1",
    name: "suggest_events",
    input: {
      message: "Je te pose les rendez-vous.",
      events: titles.map((title) => ({ title, startsAt: "2026-12-24T15:00", durationMinutes: 60 })),
    },
  });

  it("fait une carte par rendez-vous, dans l'ordre dit", () => {
    const result = splitEventsOneByOne([events("Dentiste", "Kiné")]);

    expect(result).toHaveLength(2);
    expect(result.map((call) => call.input["events"])).toEqual([
      [expect.objectContaining({ title: "Dentiste" })],
      [expect.objectContaining({ title: "Kiné" })],
    ]);
    expect(result[0]?.input["message"]).toBe("Je te pose les rendez-vous.");
    expect(new Set(result.map((call) => call.id)).size).toBe(2);
  });

  it("laisse un rendez-vous seul tel quel", () => {
    const single = events("Dentiste");

    expect(splitEventsOneByOne([single])).toEqual([single]);
  });

  it("ne touche pas aux todolistes, même à plusieurs dates", () => {
    const lists: LlmToolCall = {
      id: "call-2",
      name: "suggest_task_list",
      input: { message: "Je te pose les listes.", lists: [{ title: "A" }, { title: "B" }] },
    };

    expect(splitEventsOneByOne([lists])).toEqual([lists]);
  });
});
