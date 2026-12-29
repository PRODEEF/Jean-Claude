import type {
  Conversation,
  CreateCalendarEvent,
  CreateFeedback,
  CreateTask,
  CreateTaskList,
  Feedback,
  Folder,
  Suggestion,
  Task,
  TaskListWithTasks,
} from "@jc/domain";
import type { LlmProvider } from "../../core/llm/llm.port.js";
import type { IAttachmentRepository } from "../../domain/attachment/attachment.repository.interface.js";
import type { ICalendarRepository } from "../../domain/calendar/calendar.repository.interface.js";
import { CalendarService } from "../../domain/calendar/calendar.service.js";
import type { IConversationRepository } from "../../domain/conversation/conversation.repository.interface.js";
import { ConversationService } from "../../domain/conversation/conversation.service.js";
import type { IFeedbackRepository } from "../../domain/feedback/feedback.repository.interface.js";
import { FeedbackService } from "../../domain/feedback/feedback.service.js";
import type { IFolderRepository } from "../../domain/folder/folder.repository.interface.js";
import { FolderService } from "../../domain/folder/folder.service.js";
import type {
  CreateSuggestion,
  ISuggestionRepository,
} from "../../domain/suggestion/suggestion.repository.interface.js";
import type { IMemoryRepository } from "../../domain/memory/memory.repository.interface.js";
import { MemoryService } from "../../domain/memory/memory.service.js";
import { SuggestionService } from "../../domain/suggestion/suggestion.service.js";
import type {
  ITaskRepository,
  TaskListOrigin,
  TaskListPatch,
  TaskPatch,
} from "../../domain/task/task.repository.interface.js";
import { TaskService } from "../../domain/task/task.service.js";
import type { IUserRepository } from "../../domain/user/user.repository.interface.js";
import { AssistantService } from "./assistant.service.js";
import type { IWorkspaceEventRepository } from "../../domain/workspace-event/workspace-event.repository.interface.js";
import { WorkspaceEventService } from "../../domain/workspace-event/workspace-event.service.js";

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
const NOW = "2026-09-01T08:00:00.000Z";
/** 11h à Paris (fuseau par défaut) : une échéance qui porte une heure. */
const DESHERBAGE = "2026-09-12T09:00:00.000Z";
/** Minuit pile à Paris le même jour que DESHERBAGE : aucune heure donnée. */
const MINUIT_PARIS = "2026-09-11T22:00:00.000Z";

/**
 * Identifiants fabriqués au format UUID : la charge utile des créneaux les
 * valide comme tels, et un `list-1` la ferait échouer pour une raison qui
 * n'existe pas en vrai.
 */
function uuid(sequence: number): string {
  return `00000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`;
}

/** Les identifiants de dossier voyagent dans la charge utile, validés en UUID. */
const SANTE = "a1b2c3d4-0001-4000-8000-000000000001";
const ASSURANCES = "a1b2c3d4-0002-4000-8000-000000000002";
const INVENTE = "a1b2c3d4-0003-4000-8000-000000000003";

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

function makeSuggestion(overrides: Partial<Suggestion> = {}): Suggestion {
  return {
    id: "sug-1",
    kind: "create_project_folders",
    status: "pending",
    conversationId: "conv-1",
    message: "Je te crée un dossier Jardin ?",
    payload: {
      folders: [
        {
          name: "Jardin",
          purpose: "generic",
          children: [
            { name: "ACHAT", purpose: "purchase" },
            { name: "TODO", purpose: "todo" },
          ],
        },
      ],
    },
    createdAt: "2026-09-01T08:00:00.000Z",
    resolvedAt: null,
    ...overrides,
  };
}

function makeSuggestionRepository(
  overrides: Partial<ISuggestionRepository> = {},
): ISuggestionRepository {
  return {
    create: jest.fn().mockResolvedValue(makeSuggestion()),
    findById: jest.fn().mockResolvedValue(makeSuggestion()),
    listPending: jest.fn().mockResolvedValue([]),
    listForConversation: jest.fn().mockResolvedValue([]),
    markResolved: jest
      .fn()
      .mockImplementation((id: string, status: Suggestion["status"]) =>
        Promise.resolve(makeSuggestion({ id, status })),
      ),
    ...overrides,
  };
}

/**
 * Double avec état : `FolderService.create` relit le dossier parent avant
 * d'accepter un sous-dossier. Un double sans mémoire ferait échouer la
 * création du deuxième niveau pour une raison qui n'existe pas en vrai.
 */
function makeFolderRepository(initial: Folder[] = []): IFolderRepository {
  const store = new Map(initial.map((folder) => [folder.id, folder]));

  return {
    findAll: jest.fn().mockImplementation(() => Promise.resolve([...store.values()])),
    findById: jest.fn().mockImplementation((id: string) => Promise.resolve(store.get(id) ?? null)),
    create: jest
      .fn()
      .mockImplementation(
        (
          _userId: string,
          input: { name: string; parentId?: string | null; purpose?: Folder["purpose"] },
        ) => {
          const folder = makeFolder({
            id: `folder-${input.name}`,
            name: input.name,
            parentId: input.parentId ?? null,
            purpose: input.purpose ?? "generic",
          });
          store.set(folder.id, folder);
          return Promise.resolve(folder);
        },
      ),
    update: jest.fn(),
    delete: jest.fn().mockResolvedValue(undefined),
    countConversations: jest.fn().mockResolvedValue(new Map<string, number>()),
  };
}

function makeConversation(folderIds: string[] = []): Conversation {
  return {
    id: "conv-1",
    kind: "chat",
    title: "Mutuelle santé",
    folderIds,
    archivedAt: null,
    lastMessageAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    unreadCount: 0,
    hasPendingQuestion: false,
  };
}

function makeConversationRepository(
  overrides: Partial<IConversationRepository> = {},
): IConversationRepository {
  const conversation = makeConversation();

  return {
    findAll: jest.fn().mockResolvedValue({ items: [], nextCursor: null }),
    findById: jest.fn().mockResolvedValue(conversation),
    findAssistantChannel: jest.fn().mockResolvedValue(null),
    create: jest.fn().mockResolvedValue(conversation),
    update: jest.fn().mockResolvedValue(conversation),
    delete: jest.fn().mockResolvedValue(undefined),
    markRead: jest.fn().mockResolvedValue(conversation),
    setFolders: jest.fn().mockResolvedValue([]),
    listMessages: jest.fn().mockResolvedValue({ items: [], nextCursor: null }),
    appendMessage: jest.fn(),
    findMessage: jest.fn().mockResolvedValue(null),
    updateMessageContent: jest.fn(),
    deleteMessage: jest.fn().mockResolvedValue(undefined),
    deleteMessagesAfter: jest.fn().mockResolvedValue(undefined),
    acceptRedirect: jest.fn(),
    ...overrides,
  };
}

/** Le tour de dialogue n'est jamais joué ici : seul `assignFolders` est appelé. */
const IDLE_LLM: LlmProvider = {
  name: "gateway",
  model: "anthropic/claude-sonnet-5",
  isSovereign: false,
  stream: jest.fn(),
};

/** Même raison : le périmètre ne se lit qu'au moment d'appeler le moteur. */
const IDLE_USERS: IUserRepository = {
  findById: jest.fn(),
  update: jest.fn(),
  completeOnboarding: jest.fn(),
  deleteAccount: jest.fn(),
};

const IDLE_ATTACHMENTS: IAttachmentRepository = {
  create: jest.fn(),
  findById: jest.fn(),
  findByIds: jest.fn().mockResolvedValue([]),
  linkToMessage: jest.fn(),
  delete: jest.fn(),
  softDelete: jest.fn(),
  findWorkspaceRole: jest.fn(),
  findWorkspaceFiles: jest.fn(),
  findWorkspaceFolders: jest.fn(),
};

/**
 * Double avec état : `TaskService` relit la liste avant d'y ajouter une tâche,
 * pour en déduire sa position, et relit la tâche avant de lui rattacher un
 * créneau. Un double sans mémoire échouerait aux deux.
 */
function makeTaskRepository(): ITaskRepository {
  const lists = new Map<string, TaskListWithTasks>();
  let sequence = 0;

  return {
    findAll: jest
      .fn()
      .mockImplementation(() => Promise.resolve({ items: [...lists.values()], nextCursor: null })),
    findById: jest.fn().mockImplementation((id: string) => Promise.resolve(lists.get(id) ?? null)),
    findByConversation: jest
      .fn()
      .mockImplementation((conversationId: string) =>
        Promise.resolve(
          [...lists.values()].filter((list) => list.conversationId === conversationId),
        ),
      ),
    findByEventId: jest
      .fn()
      .mockImplementation((eventId: string) =>
        Promise.resolve([...lists.values()].find((list) => list.eventId === eventId) ?? null),
      ),
    createList: jest
      .fn()
      .mockImplementation((_userId: string, input: CreateTaskList & TaskListOrigin) => {
        sequence += 1;
        const list: TaskListWithTasks = {
          id: uuid(sequence),
          title: input.title,
          kind: input.kind,
          dueAt: input.dueAt ?? null,
          dueAllDay: input.dueAllDay ?? null,
          endsAt: input.endsAt ?? null,
          rrule: input.rrule ?? null,
          reminderMinutesBefore: input.reminderMinutesBefore ?? null,
          doneAt: null,
          notes: input.notes ?? null,
          eventId: null,
          conversationId: input.conversationId ?? null,
          folderId: input.folderId ?? null,
          createdByAssistant: input.createdByAssistant ?? false,
          createdAt: NOW,
          updatedAt: NOW,
          tasks: [],
        };
        lists.set(list.id, list);
        return Promise.resolve(list);
      }),
    updateList: jest.fn().mockImplementation((id: string, patch: TaskListPatch) => {
      const list = lists.get(id);
      if (!list) return Promise.reject(new Error("Liste introuvable"));
      if (patch.eventId !== undefined) list.eventId = patch.eventId;
      if (patch.dueAt !== undefined) list.dueAt = patch.dueAt;
      return Promise.resolve(list);
    }),
    deleteList: jest.fn(),
    createTask: jest
      .fn()
      .mockImplementation(
        (_userId: string, listId: string, input: CreateTask, position: number) => {
          sequence += 1;
          const task: Task = {
            id: uuid(sequence),
            listId,
            title: input.title,
            notes: input.notes ?? null,
            done: false,
            completedAt: null,
            parentId: input.parentId ?? null,
            dueOn: input.dueOn ?? null,
            position,
            gapBefore: 0,
            createdAt: NOW,
            updatedAt: NOW,
          };
          lists.get(listId)?.tasks.push(task);
          return Promise.resolve(task);
        },
      ),
    updateTask: jest.fn().mockImplementation((listId: string, taskId: string, patch: TaskPatch) => {
      const task = lists.get(listId)?.tasks.find((candidate) => candidate.id === taskId);
      if (!task) return Promise.reject(new Error("Tâche introuvable"));
      if (patch.title !== undefined) task.title = patch.title;
      if (patch.done !== undefined) task.done = patch.done;
      if (patch.completedAt !== undefined) task.completedAt = patch.completedAt;
      return Promise.resolve(task);
    }),
    deleteTask: jest.fn().mockImplementation((listId: string, taskId: string) => {
      const list = lists.get(listId);
      if (list) list.tasks = list.tasks.filter((task) => task.id !== taskId);
      return Promise.resolve();
    }),
    findOccurrences: jest.fn().mockResolvedValue([]),
    upsertOccurrence: jest.fn().mockResolvedValue(undefined),
    replaceTasks: jest.fn(),
  };
}

function makeCalendarRepository(): ICalendarRepository {
  let sequence = 0;

  return {
    findInRange: jest.fn().mockResolvedValue([]),
    findById: jest.fn().mockResolvedValue(null),
    create: jest.fn().mockImplementation((_userId: string, input: CreateCalendarEvent) => {
      sequence += 1;
      return Promise.resolve({
        id: `event-${sequence}`,
        title: input.title,
        notes: null,
        startsAt: input.startsAt,
        endsAt: input.endsAt ?? null,
        allDay: input.allDay,
        rrule: input.rrule ?? null,
        reminderMinutesBefore: input.reminderMinutesBefore ?? null,
        folderId: null,
        conversationId: null,
        createdByAssistant: false,
        createdAt: NOW,
        updatedAt: NOW,
      });
    }),
    update: jest.fn(),
    delete: jest.fn(),
  };
}

function makeService(
  suggestions: ISuggestionRepository = makeSuggestionRepository(),
  folders: IFolderRepository = makeFolderRepository(),
  conversations: IConversationRepository = makeConversationRepository(),
  tasks: ITaskRepository = makeTaskRepository(),
  events: ICalendarRepository = makeCalendarRepository(),
  users: IUserRepository = IDLE_USERS,
  feedback: IFeedbackRepository = makeFeedbackRepository(),
  memories?: IMemoryRepository,
): AssistantService {
  const suggestionService = new SuggestionService(suggestions);
  const folderService = new FolderService(folders);
  const calendarService = new CalendarService(
    events,
    tasks,
    new WorkspaceEventService(IDLE_WORKSPACE_EVENTS),
    users,
  );
  const taskService = new TaskService(tasks, events, users);

  return new AssistantService(
    suggestionService,
    folderService,
    new ConversationService(
      conversations,
      IDLE_LLM,
      suggestionService,
      folderService,
      users,
      calendarService,
      taskService,
      IDLE_ATTACHMENTS,
    ),
    taskService,
    calendarService,
    users,
    new FeedbackService(feedback, IDLE_LLM),
    memories ? new MemoryService(memories) : undefined,
  );
}

/**
 * Double avec état : la proposition de créneaux naît de l'acceptation des
 * todolistes, et doit être relisible pour être acceptée à son tour.
 */
function makeSuggestionStore(initial: Suggestion): ISuggestionRepository {
  const store = new Map<string, Suggestion>([[initial.id, initial]]);
  let sequence = 0;

  return {
    create: jest.fn().mockImplementation((_userId: string, input: CreateSuggestion) => {
      sequence += 1;
      const suggestion = makeSuggestion({ id: `sug-suite-${sequence}`, ...input });
      store.set(suggestion.id, suggestion);
      return Promise.resolve(suggestion);
    }),
    findById: jest.fn().mockImplementation((id: string) => Promise.resolve(store.get(id) ?? null)),
    listPending: jest.fn().mockResolvedValue([]),
    listForConversation: jest.fn().mockResolvedValue([]),
    markResolved: jest.fn().mockImplementation((id: string, status: Suggestion["status"]) => {
      const resolved = { ...(store.get(id) ?? makeSuggestion()), id, status };
      store.set(id, resolved);
      return Promise.resolve(resolved);
    }),
  };
}

/** Les deux listes du jardin : les achats d'un côté, le travail à faire de l'autre. */
function makeJardinSuggestion(): Suggestion {
  return makeSuggestion({
    kind: "create_task_list",
    message: "Je te les organise ?",
    payload: {
      lists: [
        {
          title: "Achats jardin",
          kind: "shopping",
          items: [{ title: "Terreau" }],
        },
        {
          title: "Travaux jardin",
          kind: "todo",
          dueAt: DESHERBAGE,
          items: [{ title: "Désherber" }, { title: "Tondre" }],
        },
      ],
    },
  });
}

/** Crée la liste du jardin, puis rend l'identifiant de la liste de tâches. */
async function withTravauxList() {
  const tasks = makeTaskRepository();
  await makeService(
    makeSuggestionStore(makeJardinSuggestion()),
    makeFolderRepository(),
    makeConversationRepository(),
    tasks,
  ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

  const travaux = (await tasks.findAll(TOKEN, { limit: 100 })).items.find(
    (list) => list.title === "Travaux jardin",
  );
  if (!travaux) throw new Error("La liste de travaux devrait exister");
  return { tasks, listId: travaux.id };
}

/** Listes créées, dans l'ordre, avec ce que le serveur y a posé. */
function createdLists(repo: ITaskRepository): (CreateTaskList & TaskListOrigin)[] {
  return (repo.createList as jest.Mock).mock.calls.map(
    (call) => call[1] as CreateTaskList & TaskListOrigin,
  );
}

function makeFilingSuggestion(payload: Record<string, unknown>): Suggestion {
  return makeSuggestion({ kind: "assign_folders", message: "Je range ça ?", payload });
}

function makeReportBugSuggestion(payload: Record<string, unknown>): Suggestion {
  return makeSuggestion({
    kind: "report_bug",
    message: "On dirait un bug, je le signale ?",
    payload,
  });
}

function makeFeedbackRepository(overrides: Partial<IFeedbackRepository> = {}): IFeedbackRepository {
  return {
    createGeneral: jest
      .fn()
      .mockImplementation((_userId: string, input: CreateFeedback) =>
        Promise.resolve<Feedback>({ id: "fb-1", status: "new", createdAt: NOW, ...input }),
      ),
    rateMessage: jest.fn(),
    isAdmin: jest.fn().mockResolvedValue(false),
    listFeedback: jest.fn().mockResolvedValue([]),
    listRatings: jest.fn().mockResolvedValue([]),
    listAuthors: jest.fn().mockResolvedValue([]),
    updateStatus: jest.fn().mockResolvedValue(null),
    ...overrides,
  };
}

/** Dossiers finalement rattachés à la conversation, dans l'ordre d'appel. */
function assignedFolders(repo: IConversationRepository): string[] {
  const call = (repo.setFolders as jest.Mock).mock.calls[0] as [string, string[], string, string];
  return call[1];
}

/** Noms des dossiers créés, dans l'ordre, avec leur parent. */
function createdFolders(repo: IFolderRepository): { name: string; parentId: string | null }[] {
  return (repo.create as jest.Mock).mock.calls.map((call) => {
    const input = call[1] as { name: string; parentId: string | null };
    return { name: input.name, parentId: input.parentId };
  });
}

describe("AssistantService", () => {
  // Horloge figée à `NOW`, avant toutes les échéances des fixtures : accepter
  // une todoliste datée passe par `assertDueNotPast`, qui compare au jour
  // courant — ces tests échouaient dès que leurs dates étaient passées.
  beforeEach(() => {
    jest.useFakeTimers({
      now: new Date(NOW),
      doNotFake: ["nextTick", "queueMicrotask", "setImmediate"],
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe("acceptation d'une proposition", () => {
    it("crée le dossier racine puis ses sous-dossiers", async () => {
      const folders = makeFolderRepository();

      await makeService(makeSuggestionRepository(), folders).resolve(
        USER,
        "sug-1",
        { action: "accept" },
        TOKEN,
      );

      expect(createdFolders(folders)).toEqual([
        { name: "Jardin", parentId: null },
        { name: "ACHAT", parentId: "folder-Jardin" },
        { name: "TODO", parentId: "folder-Jardin" },
      ]);
    });

    it("marque les dossiers créés comme venant de l'assistant", async () => {
      const folders = makeFolderRepository();

      await makeService(makeSuggestionRepository(), folders).resolve(
        USER,
        "sug-1",
        { action: "accept" },
        TOKEN,
      );

      for (const call of (folders.create as jest.Mock).mock.calls) {
        expect(call[1]).toMatchObject({ createdByAssistant: true });
      }
    });

    it("passe la proposition en acceptée", async () => {
      const suggestions = makeSuggestionRepository();

      const resolved = await makeService(suggestions).resolve(
        USER,
        "sug-1",
        { action: "accept" },
        TOKEN,
      );

      expect(suggestions.markResolved).toHaveBeenCalledWith("sug-1", "accepted", TOKEN);
      expect(resolved.suggestion.status).toBe("accepted");
    });

    it("ne recrée pas un dossier déjà présent, et complète ce qui manque", async () => {
      const folders = makeFolderRepository([
        makeFolder({ id: "existing-jardin", name: "jardin" }),
        makeFolder({ id: "existing-achat", name: "ACHAT", parentId: "existing-jardin" }),
      ]);

      const resolved = await makeService(makeSuggestionRepository(), folders).resolve(
        USER,
        "sug-1",
        { action: "accept" },
        TOKEN,
      );

      // « jardin » et « ACHAT » existent déjà : seul « TODO » est à créer, sous
      // le dossier retrouvé.
      expect(createdFolders(folders)).toEqual([{ name: "TODO", parentId: "existing-jardin" }]);
      expect(resolved.folders.map((folder) => folder.name)).toEqual(["TODO"]);
    });

    it("refuse une proposition dont la charge utile n'est plus lisible", async () => {
      jest.spyOn(console, "error").mockImplementation(() => undefined);
      const folders = makeFolderRepository();
      const suggestions = makeSuggestionRepository({
        findById: jest.fn().mockResolvedValue(makeSuggestion({ payload: { folders: [] } })),
      });

      await expect(
        makeService(suggestions, folders).resolve(USER, "sug-1", { action: "accept" }, TOKEN),
      ).rejects.toMatchObject({ status: 422 });

      expect(folders.create).not.toHaveBeenCalled();
      expect(suggestions.markResolved).not.toHaveBeenCalled();
      jest.restoreAllMocks();
    });
  });

  describe("rangement d'une conversation (A.1)", () => {
    it("rattache la conversation aux dossiers existants proposés", async () => {
      const suggestions = makeSuggestionRepository({
        findById: jest
          .fn()
          .mockResolvedValue(
            makeFilingSuggestion({ existingFolderIds: [SANTE, ASSURANCES], newFolders: [] }),
          ),
      });
      const folders = makeFolderRepository([
        makeFolder({ id: SANTE, name: "Santé" }),
        makeFolder({ id: ASSURANCES, name: "Assurances" }),
      ]);
      const conversations = makeConversationRepository();

      await makeService(suggestions, folders, conversations).resolve(
        USER,
        "sug-1",
        { action: "accept" },
        TOKEN,
      );

      // Plusieurs dossiers d'un coup : une conversation n'a pas de parent
      // unique (§5.2, A.1).
      expect(assignedFolders(conversations)).toEqual([SANTE, ASSURANCES]);
      expect(folders.create).not.toHaveBeenCalled();
    });

    it("crée le dossier proposé quand aucun existant ne convient", async () => {
      const suggestions = makeSuggestionRepository({
        findById: jest
          .fn()
          .mockResolvedValue(
            makeFilingSuggestion({ existingFolderIds: [], newFolders: [{ name: "Assurances" }] }),
          ),
      });
      const folders = makeFolderRepository();
      const conversations = makeConversationRepository();

      const resolved = await makeService(suggestions, folders, conversations).resolve(
        USER,
        "sug-1",
        { action: "accept" },
        TOKEN,
      );

      expect(folders.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({ name: "Assurances", createdByAssistant: true }),
        TOKEN,
      );
      expect(assignedFolders(conversations)).toEqual(["folder-Assurances"]);
      expect(resolved.folders.map((folder) => folder.name)).toEqual(["Assurances"]);
    });

    it("réutilise un dossier homonyme au lieu d'en créer un doublon", async () => {
      const suggestions = makeSuggestionRepository({
        findById: jest
          .fn()
          .mockResolvedValue(
            makeFilingSuggestion({ existingFolderIds: [], newFolders: [{ name: "assurances" }] }),
          ),
      });
      const folders = makeFolderRepository([makeFolder({ id: ASSURANCES, name: "Assurances" })]);
      const conversations = makeConversationRepository();

      await makeService(suggestions, folders, conversations).resolve(
        USER,
        "sug-1",
        { action: "accept" },
        TOKEN,
      );

      expect(folders.create).not.toHaveBeenCalled();
      expect(assignedFolders(conversations)).toEqual([ASSURANCES]);
    });

    it("crée le nouveau dossier comme sous-dossier de son parent existant", async () => {
      const suggestions = makeSuggestionRepository({
        findById: jest.fn().mockResolvedValue(
          makeFilingSuggestion({
            existingFolderIds: [],
            newFolders: [{ name: "Documents", parentId: SANTE }],
          }),
        ),
      });
      const folders = makeFolderRepository([
        makeFolder({ id: SANTE, name: "Projet professionnel" }),
      ]);
      const conversations = makeConversationRepository();

      await makeService(suggestions, folders, conversations).resolve(
        USER,
        "sug-1",
        { action: "accept" },
        TOKEN,
      );

      expect(folders.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({ name: "Documents", parentId: SANTE, createdByAssistant: true }),
        TOKEN,
      );
    });

    it("pose le nouveau dossier à la racine quand son parent a disparu avant l'acceptation", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const suggestions = makeSuggestionRepository({
        findById: jest.fn().mockResolvedValue(
          makeFilingSuggestion({
            existingFolderIds: [],
            newFolders: [{ name: "Documents", parentId: INVENTE }],
          }),
        ),
      });
      const folders = makeFolderRepository();
      const conversations = makeConversationRepository();

      await makeService(suggestions, folders, conversations).resolve(
        USER,
        "sug-1",
        { action: "accept" },
        TOKEN,
      );

      // Le parent introuvable ne fait pas échouer toute l'acceptation : le
      // dossier naît à la racine plutôt que de perdre la proposition entière.
      expect(folders.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({ name: "Documents", parentId: null, createdByAssistant: true }),
        TOKEN,
      );
      jest.restoreAllMocks();
    });

    it("accepte un dossier situé profond dans l'arborescence", async () => {
      const suggestions = makeSuggestionRepository({
        findById: jest
          .fn()
          .mockResolvedValue(
            makeFilingSuggestion({ existingFolderIds: [ASSURANCES], newFolders: [] }),
          ),
      });
      const intermediaire = "a1b2c3d4-0004-4000-8000-000000000004";
      const folders = makeFolderRepository([
        makeFolder({ id: SANTE, name: "Santé" }),
        makeFolder({ id: intermediaire, name: "Contrats", parentId: SANTE }),
        // Troisième niveau : hors de portée d'un aplatissement à deux niveaux.
        makeFolder({ id: ASSURANCES, name: "Assurances", parentId: intermediaire }),
      ]);
      const conversations = makeConversationRepository();

      await makeService(suggestions, folders, conversations).resolve(
        USER,
        "sug-1",
        { action: "accept" },
        TOKEN,
      );

      // Un dossier oublié par l'aplatissement passerait pour un identifiant
      // inventé et serait écarté du rangement.
      expect(assignedFolders(conversations)).toEqual([ASSURANCES]);
    });

    it("écarte un identifiant de dossier que le modèle a inventé", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const suggestions = makeSuggestionRepository({
        findById: jest.fn().mockResolvedValue(
          makeFilingSuggestion({
            existingFolderIds: [SANTE, INVENTE],
            newFolders: [],
          }),
        ),
      });
      const folders = makeFolderRepository([makeFolder({ id: SANTE, name: "Santé" })]);
      const conversations = makeConversationRepository();

      await makeService(suggestions, folders, conversations).resolve(
        USER,
        "sug-1",
        { action: "accept" },
        TOKEN,
      );

      // L'identifiant inventé échouerait sur la clé étrangère et emporterait
      // tout le rangement avec lui.
      expect(assignedFolders(conversations)).toEqual([SANTE]);
      jest.restoreAllMocks();
    });

    it("refuse un rangement dont plus aucun dossier n'est applicable", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      jest.spyOn(console, "error").mockImplementation(() => undefined);
      const suggestions = makeSuggestionRepository({
        findById: jest
          .fn()
          .mockResolvedValue(
            makeFilingSuggestion({ existingFolderIds: [INVENTE], newFolders: [] }),
          ),
      });
      const conversations = makeConversationRepository();

      await expect(
        makeService(suggestions, makeFolderRepository(), conversations).resolve(
          USER,
          "sug-1",
          { action: "accept" },
          TOKEN,
        ),
      ).rejects.toMatchObject({ status: 422 });

      expect(conversations.setFolders).not.toHaveBeenCalled();
      expect(suggestions.markResolved).not.toHaveBeenCalled();
      jest.restoreAllMocks();
    });

    it("ne range que dans les dossiers restés cochés", async () => {
      const suggestions = makeSuggestionRepository({
        findById: jest.fn().mockResolvedValue(
          makeFilingSuggestion({
            existingFolderIds: [SANTE],
            newFolders: [{ name: "Assurances" }],
          }),
        ),
      });
      const folders = makeFolderRepository([makeFolder({ id: SANTE, name: "Santé" })]);
      const conversations = makeConversationRepository();

      await makeService(suggestions, folders, conversations).resolve(
        USER,
        "sug-1",
        {
          action: "accept",
          folderSelection: { existingFolderIds: [SANTE], newFolders: [] },
        },
        TOKEN,
      );

      // Le dossier décoché n'est pas créé : l'utilisateur retient une partie de
      // la proposition sans avoir à la refuser en entier (§5.2, A.1).
      expect(folders.create).not.toHaveBeenCalled();
      expect(assignedFolders(conversations)).toEqual([SANTE]);
    });

    it("ne laisse dans le fil que la trace des dossiers retenus", async () => {
      const suggestions = makeSuggestionRepository({
        findById: jest
          .fn()
          .mockResolvedValue(
            makeFilingSuggestion({ existingFolderIds: [SANTE, ASSURANCES], newFolders: [] }),
          ),
      });
      const folders = makeFolderRepository([
        makeFolder({ id: SANTE, name: "Santé" }),
        makeFolder({ id: ASSURANCES, name: "Assurances" }),
      ]);

      await makeService(suggestions, folders).resolve(
        USER,
        "sug-1",
        {
          action: "accept",
          folderSelection: { existingFolderIds: [ASSURANCES], newFolders: [] },
        },
        TOKEN,
      );

      // La ligne « Conversation rangée » se relit dans le fil : elle doit dire
      // ce qui a été fait, pas ce qui avait été proposé.
      expect(suggestions.markResolved).toHaveBeenCalledWith("sug-1", "accepted", TOKEN, {
        existingFolderIds: [ASSURANCES],
        newFolders: [],
      });
    });

    it("refuse une réponse qui ne retient aucun dossier proposé", async () => {
      const suggestions = makeSuggestionRepository({
        findById: jest
          .fn()
          .mockResolvedValue(makeFilingSuggestion({ existingFolderIds: [SANTE], newFolders: [] })),
      });
      const conversations = makeConversationRepository();

      await expect(
        makeService(suggestions, makeFolderRepository(), conversations).resolve(
          USER,
          "sug-1",
          {
            action: "accept",
            folderSelection: { existingFolderIds: [ASSURANCES], newFolders: [] },
          },
          TOKEN,
        ),
      ).rejects.toMatchObject({ status: 400 });

      // Le client ne peut que retirer des dossiers de la proposition : un
      // dossier qu'elle ne portait pas ne rentre pas par cette porte.
      expect(conversations.setFolders).not.toHaveBeenCalled();
      expect(suggestions.markResolved).not.toHaveBeenCalled();
    });
  });

  describe("refus d'une proposition", () => {
    it("ne crée aucun dossier", async () => {
      const folders = makeFolderRepository();
      const suggestions = makeSuggestionRepository();

      const resolved = await makeService(suggestions, folders).resolve(
        USER,
        "sug-1",
        { action: "dismiss" },
        TOKEN,
      );

      expect(folders.create).not.toHaveBeenCalled();
      expect(suggestions.markResolved).toHaveBeenCalledWith("sug-1", "dismissed", TOKEN);
      expect(resolved.folders).toEqual([]);
    });
  });

  describe("acceptation d'une todoliste (§12.1, A.2)", () => {
    it("garde les achats et les tâches dans deux listes distinctes", async () => {
      const tasks = makeTaskRepository();

      await makeService(
        makeSuggestionStore(makeJardinSuggestion()),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      // Les fusionner rendrait la liste de courses illisible au milieu du
      // désherbage — c'est l'exemple même du §12.1.
      expect(createdLists(tasks).map((list) => [list.title, list.kind])).toEqual([
        ["Achats jardin", "shopping"],
        ["Travaux jardin", "todo"],
      ]);
    });

    it("ajoute chaque tâche proposée à sa liste", async () => {
      const tasks = makeTaskRepository();

      const resolved = await makeService(
        makeSuggestionStore(makeJardinSuggestion()),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      const created = (await tasks.findAll(TOKEN, { limit: 100 })).items;
      expect(resolved.taskLists).toHaveLength(2);
      expect(created.map((list) => list.tasks.map((task) => task.title))).toEqual([
        ["Terreau"],
        ["Désherber", "Tondre"],
      ]);
    });

    it("date la liste entière et non ses lignes", async () => {
      const tasks = makeTaskRepository();

      await makeService(
        makeSuggestionStore(makeJardinSuggestion()),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      // « Avant samedi » date le travail à faire, pas le sac de terreau : les
      // achats restent sans échéance.
      expect(createdLists(tasks).map((list) => [list.title, list.dueAt ?? null])).toEqual([
        ["Achats jardin", null],
        ["Travaux jardin", DESHERBAGE],
      ]);
    });

    it("marque les listes comme venant de l'assistant et de leur conversation", async () => {
      const tasks = makeTaskRepository();

      await makeService(
        makeSuggestionStore(makeJardinSuggestion()),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      expect(createdLists(tasks)[0]).toMatchObject({
        conversationId: "conv-1",
        createdByAssistant: true,
      });
    });

    it("range les listes dans le dossier de la conversation d'origine", async () => {
      const tasks = makeTaskRepository();
      const conversations = makeConversationRepository({
        findById: jest.fn().mockResolvedValue(makeConversation([SANTE, ASSURANCES])),
      });

      await makeService(
        makeSuggestionStore(makeJardinSuggestion()),
        makeFolderRepository(),
        conversations,
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      // Jamais demandé à l'utilisateur (§13.4.1) : la liste hérite du rangement
      // que la conversation exprime déjà.
      expect(createdLists(tasks).map((list) => list.folderId)).toEqual([SANTE, SANTE]);
    });

    it("range chaque liste dans le sous-dossier typé du projet, quand il existe (A.4)", async () => {
      const jardin = uuid(201);
      const achat = uuid(202);
      const todo = uuid(203);
      const tasks = makeTaskRepository();
      const folders = makeFolderRepository([
        makeFolder({ id: jardin, name: "Jardin" }),
        makeFolder({ id: achat, name: "ACHAT", parentId: jardin, purpose: "purchase" }),
        makeFolder({ id: todo, name: "TODO", parentId: jardin, purpose: "todo" }),
      ]);
      const conversations = makeConversationRepository({
        findById: jest.fn().mockResolvedValue(makeConversation([jardin])),
      });

      await makeService(
        makeSuggestionStore(makeJardinSuggestion()),
        folders,
        conversations,
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      // La liste d'achats rejoint ACHAT, la liste de tâches rejoint TODO — pas
      // le dossier Jardin lui-même.
      expect(createdLists(tasks).map((list) => [list.title, list.folderId])).toEqual([
        ["Achats jardin", achat],
        ["Travaux jardin", todo],
      ]);
    });

    it("retombe sur le dossier de la conversation quand aucun sous-dossier ne correspond au type de liste", async () => {
      const jardin = uuid(204);
      const idee = uuid(205);
      const tasks = makeTaskRepository();
      const folders = makeFolderRepository([
        makeFolder({ id: jardin, name: "Jardin" }),
        makeFolder({ id: idee, name: "IDÉE", parentId: jardin, purpose: "idea" }),
      ]);
      const conversations = makeConversationRepository({
        findById: jest.fn().mockResolvedValue(makeConversation([jardin])),
      });

      await makeService(
        makeSuggestionStore(makeJardinSuggestion()),
        folders,
        conversations,
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      expect(createdLists(tasks).map((list) => list.folderId)).toEqual([jardin, jardin]);
    });

    it("range chaque liste dans le dossier de la conversation qui porte son sujet", async () => {
      const courses = uuid(301);
      const devoirs = uuid(302);
      const tasks = makeTaskRepository();
      const folders = makeFolderRepository([
        makeFolder({ id: courses, name: "Courses" }),
        makeFolder({ id: devoirs, name: "Devoirs" }),
      ]);
      const conversations = makeConversationRepository({
        findById: jest.fn().mockResolvedValue(makeConversation([courses, devoirs])),
      });

      await makeService(
        makeSuggestionStore(
          makeSuggestion({
            kind: "create_task_list",
            message: "Je te les organise ?",
            payload: {
              lists: [
                { title: "Devoirs", kind: "todo", items: [{ title: "Maths" }] },
                { title: "Courses", kind: "shopping", items: [{ title: "Courgettes" }] },
              ],
            },
          }),
        ),
        folders,
        conversations,
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      // Cas relevé en usage réel : les devoirs rejoignaient « Courses », premier
      // dossier de la conversation.
      expect(createdLists(tasks).map((list) => [list.title, list.folderId])).toEqual([
        ["Devoirs", devoirs],
        ["Courses", courses],
      ]);
    });

    it("crée une tâche réduite à son titre, sans aucune ligne", async () => {
      const tasks = makeTaskRepository();

      await makeService(
        makeSuggestionStore(
          makeSuggestion({
            kind: "create_task_list",
            message: "Je te la pose demain à 10h00.",
            payload: { lists: [{ title: "test", kind: "todo", dueAt: null, items: [] }] },
          }),
        ),
        makeFolderRepository([]),
        makeConversationRepository({
          findById: jest.fn().mockResolvedValue(makeConversation([])),
        }),
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      expect(createdLists(tasks).map((list) => list.title)).toEqual(["test"]);
    });

    it("ne prend pas un morceau de mot du titre pour le nom d'un dossier", async () => {
      const voyage = uuid(303);
      const art = uuid(304);
      const tasks = makeTaskRepository();
      const folders = makeFolderRepository([
        makeFolder({ id: voyage, name: "Voyage" }),
        makeFolder({ id: art, name: "Art" }),
      ]);
      const conversations = makeConversationRepository({
        findById: jest.fn().mockResolvedValue(makeConversation([voyage, art])),
      });

      await makeService(
        makeSuggestionStore(
          makeSuggestion({
            kind: "create_task_list",
            message: "Je te l'organise ?",
            payload: {
              lists: [{ title: "Départ en vacances", kind: "todo", items: [{ title: "Valise" }] }],
            },
          }),
        ),
        folders,
        conversations,
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      expect(createdLists(tasks).map((list) => list.folderId)).toEqual([voyage]);
    });

    it("laisse les listes hors dossier quand la conversation n'est pas rangée", async () => {
      const tasks = makeTaskRepository();

      await makeService(
        makeSuggestionStore(makeJardinSuggestion()),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      expect(createdLists(tasks).map((list) => list.folderId)).toEqual([null, null]);
    });

    it("n'enchaîne sur aucune proposition de créneaux, même pour une liste datée", async () => {
      const resolved = await makeService(makeSuggestionStore(makeJardinSuggestion())).resolve(
        USER,
        "sug-1",
        { action: "accept" },
        TOKEN,
      );

      // L'assistant a déjà demandé le jour et l'heure : une liste datée est au
      // calendrier, une seconde carte « Bloquer les créneaux » ferait double emploi.
      expect(resolved.next).toBeNull();
      expect(resolved.events).toEqual([]);
    });

    it("range la liste dans le dossier choisi dans la carte, avant le rangement déduit", async () => {
      const chosen = "00000000-0000-4000-8000-0000000000f1";
      const choisie = makeSuggestion({
        kind: "create_task_list",
        message: "Je te l'organise ?",
        payload: {
          lists: [
            { title: "Sport", kind: "todo", folderId: chosen, items: [{ title: "Pompes" }] },
            { title: "Courses", kind: "shopping", folderId: null, items: [{ title: "Pain" }] },
          ],
        },
      });
      const tasks = makeTaskRepository();

      await makeService(
        makeSuggestionStore(choisie),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      expect(createdLists(tasks).map((list) => list.folderId)).toEqual([chosen, null]);
    });

    it("garde dans la note d'une tâche le texte entier d'une ligne trop longue", async () => {
      const longue =
        "THUNDERBIRD : Paramétrages des dossiers entre ROUNDCUBE / THUNDERBIRD et OUTLOOK, demander à Claude pourquoi l'existence de ce dossier n'émane pas d'OUTLOOK";
      const tasks = makeTaskRepository();

      await makeService(
        makeSuggestionStore(
          makeSuggestion({
            kind: "create_task_list",
            message: "Je te l'organise ?",
            payload: {
              lists: [
                { title: "PRO", kind: "todo", items: [{ title: "Court" }, { title: longue }] },
              ],
            },
          }),
        ),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      const created = (tasks.createTask as jest.Mock).mock.calls.map(
        (call) => call[2] as CreateTask,
      );
      expect(created[0]?.notes).toBeUndefined();
      expect(created[1]?.title.endsWith("…")).toBe(true);
      expect(created[1]?.notes).toBe(longue);
    });

    it("n'enchaîne sur rien quand aucune liste ne porte d'échéance", async () => {
      const sansDate = makeSuggestion({
        kind: "create_task_list",
        message: "Je te l'organise ?",
        payload: {
          lists: [{ title: "Courses", kind: "shopping", items: [{ title: "Terreau" }] }],
        },
      });

      const resolved = await makeService(makeSuggestionStore(sansDate)).resolve(
        USER,
        "sug-1",
        { action: "accept" },
        TOKEN,
      );

      expect(resolved.next).toBeNull();
    });

    it("ne crée aucune liste quand la proposition est ignorée", async () => {
      const tasks = makeTaskRepository();

      const resolved = await makeService(
        makeSuggestionStore(makeJardinSuggestion()),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "dismiss" }, TOKEN);

      expect(resolved.taskLists).toEqual([]);
      expect(tasks.createList).not.toHaveBeenCalled();
    });

    it("date chaque tâche du jour que lui donnait la proposition", async () => {
      const tasks = makeTaskRepository();
      const suggestion = makeSuggestion({
        kind: "create_task_list",
        message: "Je te les organise ?",
        payload: {
          lists: [
            {
              title: "Tâches Okiosk",
              kind: "todo",
              items: [
                { title: "Refaire le site internet", dueOn: "2026-09-12" },
                { title: "Améliorer les groupes", dueOn: "2026-09-14" },
                { title: "Relire la charte" },
              ],
            },
          ],
        },
      });

      await makeService(
        makeSuggestionStore(suggestion),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      // Une seule liste : c'est ce qui évitait la liste recopiée avec ses dates
      // dans les titres.
      const lists = (await tasks.findAll(TOKEN, { limit: 100 })).items;
      expect(lists).toHaveLength(1);
      expect(lists[0]?.tasks.map((task) => [task.title, task.dueOn])).toEqual([
        ["Refaire le site internet", "2026-09-12"],
        ["Améliorer les groupes", "2026-09-14"],
        ["Relire la charte", null],
      ]);
    });

    it("crée les listes telles que corrigées avant validation, plutôt que la proposition d'origine (#17)", async () => {
      const tasks = makeTaskRepository();

      const resolved = await makeService(
        makeSuggestionStore(makeJardinSuggestion()),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(
        USER,
        "sug-1",
        {
          action: "accept",
          taskListEdits: {
            lists: [
              {
                title: "Achats jardin",
                kind: "shopping",
                dueAt: null,
                items: [
                  { title: "Terreau", dueOn: null },
                  { title: "Gants", dueOn: null },
                ],
              },
            ],
          },
        },
        TOKEN,
      );

      // La liste des travaux, écartée par l'édition, n'est pas créée : c'est ce
      // que l'utilisateur a retenu qui compte, pas ce que le modèle proposait.
      expect(createdLists(tasks).map((list) => list.title)).toEqual(["Achats jardin"]);
      expect(resolved.taskLists).toHaveLength(1);
      const created = (await tasks.findAll(TOKEN, { limit: 100 })).items[0];
      expect(created?.tasks.map((task) => task.title)).toEqual(["Terreau", "Gants"]);
    });

    it("laisse dans le fil la trace de ce qui a réellement été créé, édition comprise (#17)", async () => {
      const suggestions = makeSuggestionStore(makeJardinSuggestion());

      await makeService(suggestions, makeFolderRepository(), makeConversationRepository()).resolve(
        USER,
        "sug-1",
        {
          action: "accept",
          taskListEdits: {
            lists: [
              {
                title: "Courses de printemps",
                kind: "shopping",
                dueAt: null,
                items: [{ title: "Terreau", dueOn: null }],
              },
            ],
          },
        },
        TOKEN,
      );

      expect(suggestions.markResolved).toHaveBeenCalledWith(
        "sug-1",
        "accepted",
        TOKEN,
        expect.objectContaining({
          lists: [
            {
              title: "Courses de printemps",
              kind: "shopping",
              dueAt: null,
              items: [{ title: "Terreau", dueOn: null }],
            },
          ],
        }),
      );
    });
  });

  describe("acceptation d'une complétion de liste (§12.1, A.2)", () => {
    it("ajoute les lignes proposées à la liste existante, sans en créer une seconde", async () => {
      const { tasks, listId } = await withTravauxList();
      const before = (tasks.createList as jest.Mock).mock.calls.length;

      await makeService(
        makeSuggestionStore(
          makeSuggestion({
            kind: "add_task_list_items",
            message: "J'ajoute tailler la haie et arroser ?",
            payload: { listId, items: [{ title: "Tailler la haie" }, { title: "Arroser" }] },
          }),
        ),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      const travaux = (await tasks.findAll(TOKEN, { limit: 100 })).items.find(
        (list) => list.title === "Travaux jardin",
      );
      expect(travaux?.tasks.map((task) => task.title)).toEqual([
        "Désherber",
        "Tondre",
        "Tailler la haie",
        "Arroser",
      ]);
      // Le point de départ du défaut corrigé : le modèle reproposait une liste
      // homonyme au lieu de compléter celle-ci.
      expect((tasks.createList as jest.Mock).mock.calls.length).toBe(before);
    });

    it("ajoute les lignes à la suite des positions déjà prises", async () => {
      const { tasks, listId } = await withTravauxList();

      await makeService(
        makeSuggestionStore(
          makeSuggestion({
            kind: "add_task_list_items",
            message: "J'ajoute arroser ?",
            payload: { listId, items: [{ title: "Arroser" }] },
          }),
        ),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      const travaux = (await tasks.findAll(TOKEN, { limit: 100 })).items.find(
        (list) => list.title === "Travaux jardin",
      );
      expect(travaux?.tasks.map((task) => task.position)).toEqual([0, 1, 2]);
    });

    it("refuse une complétion dont la charge utile est illisible", async () => {
      const tasks = makeTaskRepository();

      await expect(
        makeService(
          makeSuggestionStore(
            makeSuggestion({
              kind: "add_task_list_items",
              message: "J'ajoute quelque chose ?",
              payload: { items: [{ title: "Arroser" }] },
            }),
          ),
          makeFolderRepository(),
          makeConversationRepository(),
          tasks,
        ).resolve(USER, "sug-1", { action: "accept" }, TOKEN),
      ).rejects.toMatchObject({ status: 422 });
    });
  });

  describe("acceptation d'une modification de lignes (§12.1, A.2)", () => {
    it("coche et renomme les lignes désignées, sans créer de liste", async () => {
      const { tasks, listId } = await withTravauxList();
      const before = (tasks.createList as jest.Mock).mock.calls.length;
      const travaux = (await tasks.findAll(TOKEN, { limit: 100 })).items.find(
        (list) => list.title === "Travaux jardin",
      );
      const desherber = travaux?.tasks.find((task) => task.title === "Désherber");
      const tondre = travaux?.tasks.find((task) => task.title === "Tondre");
      if (!desherber || !tondre) throw new Error("Les lignes de travaux devraient exister");

      await makeService(
        makeSuggestionStore(
          makeSuggestion({
            kind: "update_task_list_items",
            message: "Je coche Désherber et je renomme Tondre ?",
            payload: {
              listId,
              items: [
                { taskId: desherber.id, done: true },
                { taskId: tondre.id, title: "Tondre la pelouse" },
              ],
            },
          }),
        ),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      const updated = (await tasks.findAll(TOKEN, { limit: 100 })).items.find(
        (list) => list.title === "Travaux jardin",
      );
      expect(updated?.tasks.find((task) => task.id === desherber.id)?.done).toBe(true);
      expect(updated?.tasks.find((task) => task.id === tondre.id)?.title).toBe("Tondre la pelouse");
      expect((tasks.createList as jest.Mock).mock.calls.length).toBe(before);
    });

    it("remplace une ligne par ses lignes détaillées, sans toucher à l'autre liste", async () => {
      const { tasks, listId } = await withTravauxList();
      const before = (tasks.createList as jest.Mock).mock.calls.length;
      const listed = async () => (await tasks.findAll(TOKEN, { limit: 100 })).items;
      const tondre = (await listed())
        .find((list) => list.id === listId)
        ?.tasks.find((task) => task.title === "Tondre");
      if (!tondre) throw new Error("La ligne Tondre devrait exister");

      await makeService(
        makeSuggestionStore(
          makeSuggestion({
            kind: "update_task_list_items",
            message: "Je remplace Tondre par la tonte et le ramassage ?",
            payload: {
              listId,
              items: [{ taskId: tondre.id, remove: true }],
              added: [{ title: "Tondre la pelouse" }, { title: "Ramasser l'herbe" }],
            },
          }),
        ),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      const titles = (title: string) =>
        listed().then((lists) =>
          lists.find((list) => list.title === title)?.tasks.map((task) => task.title),
        );
      expect(await titles("Travaux jardin")).toEqual([
        "Désherber",
        "Tondre la pelouse",
        "Ramasser l'herbe",
      ]);
      expect(await titles("Achats jardin")).toEqual(["Terreau"]);
      expect((tasks.createList as jest.Mock).mock.calls.length).toBe(before);
    });

    it("refuse de retirer une ligne qui n'existe plus", async () => {
      const { tasks, listId } = await withTravauxList();

      await expect(
        makeService(
          makeSuggestionStore(
            makeSuggestion({
              kind: "update_task_list_items",
              message: "Je retire Désherber ?",
              payload: { listId, items: [{ taskId: uuid(99), remove: true }] },
            }),
          ),
          makeFolderRepository(),
          makeConversationRepository(),
          tasks,
        ).resolve(USER, "sug-1", { action: "accept" }, TOKEN),
      ).rejects.toMatchObject({ status: 404 });
    });

    it("refuse une modification dont la charge utile est illisible", async () => {
      const tasks = makeTaskRepository();

      await expect(
        makeService(
          makeSuggestionStore(
            makeSuggestion({
              kind: "update_task_list_items",
              message: "Je coche quelque chose ?",
              payload: { items: [{ taskId: uuid(1), done: true }] },
            }),
          ),
          makeFolderRepository(),
          makeConversationRepository(),
          tasks,
        ).resolve(USER, "sug-1", { action: "accept" }, TOKEN),
      ).rejects.toMatchObject({ status: 422 });
    });

    it("refuse une ligne qui n'existe plus", async () => {
      const { tasks, listId } = await withTravauxList();

      await expect(
        makeService(
          makeSuggestionStore(
            makeSuggestion({
              kind: "update_task_list_items",
              message: "Je coche Désherber ?",
              payload: { listId, items: [{ taskId: uuid(99), done: true }] },
            }),
          ),
          makeFolderRepository(),
          makeConversationRepository(),
          tasks,
        ).resolve(USER, "sug-1", { action: "accept" }, TOKEN),
      ).rejects.toMatchObject({ status: 404 });
    });
  });

  describe("acceptation d'une reprogrammation de liste (§12.1, A.2)", () => {
    it("déplace l'échéance de la liste existante", async () => {
      const { tasks, listId } = await withTravauxList();
      const nouvelleEcheance = "2026-09-12T00:00:00.000Z";

      await makeService(
        makeSuggestionStore(
          makeSuggestion({
            kind: "update_task_list_due_date",
            message: "Je décale Travaux jardin à samedi ?",
            payload: { listId, dueAt: nouvelleEcheance },
          }),
        ),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      const travaux = (await tasks.findAll(TOKEN, { limit: 100 })).items.find(
        (list) => list.title === "Travaux jardin",
      );
      expect(travaux?.dueAt).toBe(nouvelleEcheance);
    });

    it("refuse une reprogrammation dont la liste visée n'existe plus", async () => {
      const tasks = makeTaskRepository();

      await expect(
        makeService(
          makeSuggestionStore(
            makeSuggestion({
              kind: "update_task_list_due_date",
              message: "Je décale Travaux jardin ?",
              payload: {
                listId: "11111111-1111-4111-8111-111111111111",
                dueAt: "2026-09-12T00:00:00.000Z",
              },
            }),
          ),
          makeFolderRepository(),
          makeConversationRepository(),
          tasks,
        ).resolve(USER, "sug-1", { action: "accept" }, TOKEN),
      ).rejects.toMatchObject({ status: 404 });
    });

    it("refuse une reprogrammation dont la charge utile est illisible", async () => {
      const tasks = makeTaskRepository();

      await expect(
        makeService(
          makeSuggestionStore(
            makeSuggestion({
              kind: "update_task_list_due_date",
              message: "Je décale la liste ?",
              payload: { listId: "11111111-1111-4111-8111-111111111111" },
            }),
          ),
          makeFolderRepository(),
          makeConversationRepository(),
          tasks,
        ).resolve(USER, "sug-1", { action: "accept" }, TOKEN),
      ).rejects.toMatchObject({ status: 422 });
    });
  });

  describe("acceptation des créneaux (A.3)", () => {
    /**
     * Joue les deux temps : les listes d'abord, puis la carte de créneaux. Celle-ci
     * n'est plus proposée à la suite des listes ; elle reste acceptable quand elle
     * attend déjà dans la file, d'où sa création directe ici.
     */
    async function acceptBothCards(suggestion: Suggestion = makeJardinSuggestion()) {
      const tasks = makeTaskRepository();
      const events = makeCalendarRepository();
      const store = makeSuggestionStore(suggestion);
      const service = makeService(
        store,
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
        events,
      );

      const first = await service.resolve(USER, "sug-1", { action: "accept" }, TOKEN);
      const dated = first.taskLists.flatMap((list) =>
        list.dueAt === null ? [] : [{ listId: list.id, title: list.title, dueAt: list.dueAt }],
      );
      const schedule = await store.create(
        USER,
        {
          conversationId: suggestion.conversationId ?? "conv-1",
          kind: "schedule_task",
          message: "Je te bloque le créneau ?",
          payload: { lists: dated },
        },
        TOKEN,
      );

      const second = await service.resolve(USER, schedule.id, { action: "accept" }, TOKEN);
      return { second, tasks, events };
    }

    it("pose un rendez-vous à heure fixe quand l'échéance porte une heure précise", async () => {
      const { second, events } = await acceptBothCards();

      // Un seul créneau pour les deux tâches du jardin : c'est la liste qui
      // porte l'échéance, pas chacune de ses lignes.
      expect(second.events).toHaveLength(1);
      // DESHERBAGE porte 11h à Paris (fuseau par défaut, profil illisible en
      // test) : une heure donnée vaut un rendez-vous, pas une journée entière.
      expect(events.create).toHaveBeenCalledWith(
        USER,
        {
          title: "Travaux jardin",
          startsAt: DESHERBAGE,
          endsAt: "2026-09-12T10:00:00.000Z",
          allDay: false,
        },
        TOKEN,
      );
    });

    it("pose un créneau journée entière quand l'échéance ne porte aucune heure", async () => {
      const sansHeure = makeSuggestion({
        kind: "create_task_list",
        message: "Je te la pose dans ton agenda ?",
        payload: {
          lists: [
            {
              title: "Travaux jardin",
              kind: "todo",
              dueAt: MINUIT_PARIS,
              items: [{ title: "Désherber" }],
            },
          ],
        },
      });

      const { events } = await acceptBothCards(sansHeure);

      expect(events.create).toHaveBeenCalledWith(
        USER,
        {
          title: "Travaux jardin",
          startsAt: MINUIT_PARIS,
          endsAt: null,
          allDay: true,
        },
        TOKEN,
      );
    });

    it("rattache la liste à son créneau", async () => {
      const { second, tasks } = await acceptBothCards();

      const travaux = (await tasks.findAll(TOKEN, { limit: 100 })).items.find(
        (list) => list.title === "Travaux jardin",
      );

      // Sans ce lien, le calendrier montrerait deux fois la même échéance : la
      // liste datée et le créneau posé pour elle.
      expect(travaux?.eventId).toBe(second.events[0]?.id);
    });
  });

  describe("acceptation d'un rendez-vous récurrent (A.11)", () => {
    const KINE = "2026-09-08T16:00:00.000Z"; // mardi 18h à Paris

    function makeKineSuggestion(overrides: Partial<Suggestion> = {}): Suggestion {
      return makeSuggestion({
        kind: "create_recurring_event",
        message: "J'ai noté kiné tous les mardis à 18h, je pose le rappel ?",
        payload: {
          title: "Kiné",
          startsAt: KINE,
          rrule: "FREQ=WEEKLY;BYDAY=TU",
        },
        ...overrides,
      });
    }

    it("pose l'événement avec la règle et un rappel de 30 min par défaut", async () => {
      const tasks = makeTaskRepository();

      const resolved = await makeService(
        makeSuggestionStore(makeKineSuggestion()),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      expect(resolved.taskLists).toHaveLength(1);
      expect(createdLists(tasks)).toEqual([
        expect.objectContaining({
          title: "Kiné",
          kind: "todo",
          folderId: null,
          dueAt: KINE,
          dueAllDay: false,
          endsAt: "2026-09-08T17:00:00.000Z",
          rrule: "FREQ=WEEKLY;BYDAY=TU",
          reminderMinutesBefore: 30,
          createdByAssistant: true,
        }),
      ]);
    });

    it("conserve le rappel fourni par le modèle", async () => {
      const tasks = makeTaskRepository();

      await makeService(
        makeSuggestionStore(
          makeKineSuggestion({
            payload: {
              title: "Kiné",
              startsAt: KINE,
              rrule: "FREQ=WEEKLY;BYDAY=TU",
              reminderMinutesBefore: 60,
            },
          }),
        ),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      expect(createdLists(tasks)[0]).toMatchObject({ reminderMinutesBefore: 60 });
    });

    it("pose les sous-tâches de la série dans la liste datée", async () => {
      const tasks = makeTaskRepository();

      await makeService(
        makeSuggestionStore(
          makeKineSuggestion({
            payload: {
              title: "PRODEEF",
              startsAt: KINE,
              rrule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR",
              items: ["SCRAPP", "SCRAPPING"],
            },
          }),
        ),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      expect(createdLists(tasks)).toHaveLength(1);
      const titles = (tasks.createTask as jest.Mock).mock.calls.map(
        (call) => (call[2] as CreateTask).title,
      );
      expect(titles).toEqual(["SCRAPP", "SCRAPPING"]);
    });

    it("ne crée rien quand la proposition est ignorée", async () => {
      const tasks = makeTaskRepository();

      await makeService(
        makeSuggestionStore(makeKineSuggestion()),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "dismiss" }, TOKEN);

      expect(tasks.createList).not.toHaveBeenCalled();
    });

    it("refuse une charge utile illisible", async () => {
      await expect(
        makeService(
          makeSuggestionStore(
            makeKineSuggestion({
              payload: { title: "Kiné", startsAt: KINE, rrule: "tous les mardis" },
            }),
          ),
        ).resolve(USER, "sug-1", { action: "accept" }, TOKEN),
      ).rejects.toMatchObject({ status: 422 });
    });
  });

  describe("acceptation de plusieurs rendez-vous ponctuels (A.3)", () => {
    function makeEventsSuggestion(overrides: Partial<Suggestion> = {}): Suggestion {
      return makeSuggestion({
        kind: "create_events",
        message: "Je te pose ces deux rendez-vous dans ton agenda ?",
        payload: {
          events: [
            { title: "Dentiste", startsAt: DESHERBAGE },
            { title: "Anniversaire", startsAt: MINUIT_PARIS },
          ],
        },
        ...overrides,
      });
    }

    it("pose un événement par entrée, à heure fixe ou journée entière selon `startsAt`", async () => {
      const tasks = makeTaskRepository();

      const resolved = await makeService(
        makeSuggestionStore(makeEventsSuggestion()),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      expect(resolved.taskLists).toHaveLength(2);
      expect(createdLists(tasks)[0]).toMatchObject({
        title: "Dentiste",
        kind: "todo",
        folderId: null,
        dueAt: DESHERBAGE,
        dueAllDay: false,
        endsAt: "2026-09-12T10:00:00.000Z",
      });
      expect(createdLists(tasks)[1]).toMatchObject({
        title: "Anniversaire",
        kind: "todo",
        folderId: null,
        dueAt: MINUIT_PARIS,
        dueAllDay: true,
        endsAt: null,
      });
    });

    it("pose le lieu quand l'utilisateur l'a dit, et n'en invente pas sinon", async () => {
      const tasks = makeTaskRepository();

      await makeService(
        makeSuggestionStore(
          makeEventsSuggestion({
            payload: {
              events: [
                { title: "Dentiste", startsAt: DESHERBAGE, location: "12 rue Victor Hugo" },
                { title: "Anniversaire", startsAt: MINUIT_PARIS },
              ],
            },
          }),
        ),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      expect(createdLists(tasks)[0]).toMatchObject({ location: "12 rue Victor Hugo" });
      expect(createdLists(tasks)[1]).not.toHaveProperty("location");
    });

    it("donne au rendez-vous la durée estimée par le modèle, au quart d'heure", async () => {
      const tasks = makeTaskRepository();

      await makeService(
        makeSuggestionStore(
          makeEventsSuggestion({
            payload: {
              events: [{ title: "Call rapide", startsAt: DESHERBAGE, durationMinutes: 30 }],
            },
          }),
        ),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      expect(createdLists(tasks)[0]).toMatchObject({
        dueAt: DESHERBAGE,
        endsAt: "2026-09-12T09:30:00.000Z",
      });
    });

    it("applique une heure par défaut quand le modèle ne donne aucune durée", async () => {
      const tasks = makeTaskRepository();

      await makeService(
        makeSuggestionStore(
          makeEventsSuggestion({
            payload: { events: [{ title: "Dentiste", startsAt: DESHERBAGE }] },
          }),
        ),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      expect(createdLists(tasks)[0]).toMatchObject({ endsAt: "2026-09-12T10:00:00.000Z" });
    });

    it("arrondit une durée au quart d'heure et la borne à 12 h", async () => {
      const tasks = makeTaskRepository();

      await makeService(
        makeSuggestionStore(
          makeEventsSuggestion({
            payload: {
              events: [
                { title: "Atelier", startsAt: DESHERBAGE, durationMinutes: 50 },
                { title: "Journée", startsAt: DESHERBAGE, durationMinutes: 5000 },
              ],
            },
          }),
        ),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      expect(createdLists(tasks)[0]).toMatchObject({ endsAt: "2026-09-12T09:45:00.000Z" });
      expect(createdLists(tasks)[1]).toMatchObject({ endsAt: "2026-09-12T21:00:00.000Z" });
    });

    it("range les rendez-vous dans le sous-dossier PRENDRE RDV du projet, quand il existe (A.4)", async () => {
      const jardin = uuid(401);
      const rdv = uuid(402);
      const tasks = makeTaskRepository();
      const folders = makeFolderRepository([
        makeFolder({ id: jardin, name: "Jardin" }),
        makeFolder({ id: rdv, name: "PRENDRE RDV", parentId: jardin, purpose: "appointment" }),
      ]);
      const conversations = makeConversationRepository({
        findById: jest.fn().mockResolvedValue(makeConversation([jardin])),
      });

      await makeService(
        makeSuggestionStore(makeEventsSuggestion()),
        folders,
        conversations,
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      expect(createdLists(tasks)[0]).toMatchObject({ folderId: rdv });
      expect(createdLists(tasks)[1]).toMatchObject({ folderId: rdv });
    });

    it("retombe sur le dossier de la conversation quand le projet n'a pas de sous-dossier PRENDRE RDV", async () => {
      const jardin = uuid(403);
      const tasks = makeTaskRepository();
      const folders = makeFolderRepository([makeFolder({ id: jardin, name: "Jardin" })]);
      const conversations = makeConversationRepository({
        findById: jest.fn().mockResolvedValue(makeConversation([jardin])),
      });

      await makeService(
        makeSuggestionStore(makeEventsSuggestion()),
        folders,
        conversations,
        tasks,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      expect(createdLists(tasks)[0]).toMatchObject({ folderId: jardin });
    });

    it("ne crée rien quand la proposition est ignorée", async () => {
      const tasks = makeTaskRepository();

      await makeService(
        makeSuggestionStore(makeEventsSuggestion()),
        makeFolderRepository(),
        makeConversationRepository(),
        tasks,
      ).resolve(USER, "sug-1", { action: "dismiss" }, TOKEN);

      expect(tasks.createList).not.toHaveBeenCalled();
    });

    it("refuse une charge utile illisible", async () => {
      await expect(
        makeService(makeSuggestionStore(makeEventsSuggestion({ payload: { events: [] } }))).resolve(
          USER,
          "sug-1",
          { action: "accept" },
          TOKEN,
        ),
      ).rejects.toMatchObject({ status: 422 });
    });
  });

  describe("souvenir à retenir", () => {
    function makeRememberSuggestion(payload: Record<string, unknown>): Suggestion {
      return makeSuggestion({
        kind: "remember",
        message: "Je retiens que tu préfères courir le matin, c'est bon ?",
        payload,
      });
    }

    function makeMemories(overrides: Partial<IMemoryRepository> = {}): IMemoryRepository {
      return {
        findAll: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({}),
        update: jest.fn(),
        delete: jest.fn(),
        ...overrides,
      };
    }

    function serviceWith(suggestion: Suggestion, memories?: IMemoryRepository): AssistantService {
      return makeService(
        makeSuggestionRepository({ findById: jest.fn().mockResolvedValue(suggestion) }),
        makeFolderRepository(),
        makeConversationRepository(),
        makeTaskRepository(),
        makeCalendarRepository(),
        IDLE_USERS,
        makeFeedbackRepository(),
        memories,
      );
    }

    it("retient la phrase de la carte quand l'utilisateur accepte", async () => {
      const memories = makeMemories();

      await serviceWith(
        makeRememberSuggestion({ content: "Préfère courir le matin." }),
        memories,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      expect(memories.create).toHaveBeenCalledWith(
        USER,
        "Préfère courir le matin.",
        "assistant",
        TOKEN,
      );
    });

    it("ne retient rien quand la proposition est ignorée", async () => {
      const memories = makeMemories();

      await serviceWith(
        makeRememberSuggestion({ content: "Préfère courir le matin." }),
        memories,
      ).resolve(USER, "sug-1", { action: "dismiss" }, TOKEN);

      expect(memories.create).not.toHaveBeenCalled();
    });

    it("refuse une charge utile illisible", async () => {
      jest.spyOn(console, "error").mockImplementation(() => undefined);

      await expect(
        serviceWith(makeRememberSuggestion({ content: "  " }), makeMemories()).resolve(
          USER,
          "sug-1",
          { action: "accept" },
          TOKEN,
        ),
      ).rejects.toMatchObject({ status: 422 });
    });

    it("refuse d'accepter plutôt que de faire croire que c'est retenu, quand la mémoire est absente", async () => {
      jest.spyOn(console, "error").mockImplementation(() => undefined);

      await expect(
        serviceWith(makeRememberSuggestion({ content: "Préfère courir le matin." })).resolve(
          USER,
          "sug-1",
          { action: "accept" },
          TOKEN,
        ),
      ).rejects.toMatchObject({ status: 422 });
    });
  });

  describe("signalement d'un bug (A.10)", () => {
    it("transmet le signalement à feedback, catégorie bug", async () => {
      const feedback = makeFeedbackRepository();
      const suggestions = makeSuggestionRepository({
        findById: jest
          .fn()
          .mockResolvedValue(makeReportBugSuggestion({ content: "Le bouton reste grisé." })),
      });

      await makeService(
        suggestions,
        makeFolderRepository(),
        makeConversationRepository(),
        makeTaskRepository(),
        makeCalendarRepository(),
        IDLE_USERS,
        feedback,
      ).resolve(
        USER,
        "sug-1",
        { action: "accept", bugReportContext: { platform: "web", screen: "/assistant" } },
        TOKEN,
      );

      expect(feedback.createGeneral).toHaveBeenCalledWith(
        USER,
        {
          category: "bug",
          content: "Le bouton reste grisé.",
          platform: "web",
          screen: "/assistant",
        },
        TOKEN,
      );
    });

    it("transmet une idée dans sa catégorie, sans la ranger parmi les bugs", async () => {
      const feedback = makeFeedbackRepository();
      const suggestions = makeSuggestionRepository({
        findById: jest.fn().mockResolvedValue(
          makeReportBugSuggestion({
            category: "idea",
            content: "Pouvoir archiver plusieurs conversations d'un coup.",
          }),
        ),
      });

      await makeService(
        suggestions,
        makeFolderRepository(),
        makeConversationRepository(),
        makeTaskRepository(),
        makeCalendarRepository(),
        IDLE_USERS,
        feedback,
      ).resolve(
        USER,
        "sug-1",
        { action: "accept", bugReportContext: { platform: "ios", screen: "/assistant" } },
        TOKEN,
      );

      expect(feedback.createGeneral).toHaveBeenCalledWith(
        USER,
        {
          category: "idea",
          content: "Pouvoir archiver plusieurs conversations d'un coup.",
          platform: "ios",
          screen: "/assistant",
        },
        TOKEN,
      );
    });

    it("refuse un signalement accepté sans le contexte de plateforme", async () => {
      jest.spyOn(console, "error").mockImplementation(() => undefined);
      const feedback = makeFeedbackRepository();
      const suggestions = makeSuggestionRepository({
        findById: jest
          .fn()
          .mockResolvedValue(makeReportBugSuggestion({ content: "Le bouton reste grisé." })),
      });

      // `platform` et `screen` n'arrivent qu'avec `bugReportContext` : sans lui,
      // la charge utile ne porte que le texte du bug, illisible pour `feedback`.
      await expect(
        makeService(
          suggestions,
          makeFolderRepository(),
          makeConversationRepository(),
          makeTaskRepository(),
          makeCalendarRepository(),
          IDLE_USERS,
          feedback,
        ).resolve(USER, "sug-1", { action: "accept" }, TOKEN),
      ).rejects.toMatchObject({ status: 422 });

      expect(feedback.createGeneral).not.toHaveBeenCalled();
      jest.restoreAllMocks();
    });

    it("ne transmet rien quand le signalement est ignoré", async () => {
      const feedback = makeFeedbackRepository();
      const suggestions = makeSuggestionRepository({
        findById: jest
          .fn()
          .mockResolvedValue(makeReportBugSuggestion({ content: "Le bouton reste grisé." })),
      });

      await makeService(
        suggestions,
        makeFolderRepository(),
        makeConversationRepository(),
        makeTaskRepository(),
        makeCalendarRepository(),
        IDLE_USERS,
        feedback,
      ).resolve(USER, "sug-1", { action: "dismiss" }, TOKEN);

      expect(feedback.createGeneral).not.toHaveBeenCalled();
    });
  });

  describe("propositions en attente", () => {
    it("refuse de traiter une proposition introuvable", async () => {
      const suggestions = makeSuggestionRepository({ findById: jest.fn().mockResolvedValue(null) });

      await expect(
        makeService(suggestions).resolve(USER, "sug-1", { action: "accept" }, TOKEN),
      ).rejects.toMatchObject({ status: 404 });
    });

    it("liste celles du fil demandé, tranchées comprises", async () => {
      const history = [makeSuggestion({ status: "accepted" }), makeSuggestion({ id: "sug-2" })];
      const suggestions = makeSuggestionRepository({
        listForConversation: jest.fn().mockResolvedValue(history),
      });

      await expect(makeService(suggestions).listForConversation("conv-1", TOKEN)).resolves.toEqual(
        history,
      );
      expect(suggestions.listForConversation).toHaveBeenCalledWith("conv-1", TOKEN);
    });
  });

  describe("acceptation d'un réglage de l'outil", () => {
    function usersRepository(): IUserRepository {
      return { ...IDLE_USERS, update: jest.fn().mockResolvedValue({}) };
    }

    it("applique les réglages proposés, et eux seuls", async () => {
      const users = usersRepository();

      await makeService(
        makeSuggestionStore(
          makeSuggestion({
            kind: "update_settings",
            message: "Je passe en thème sombre ?",
            // Un champ hors liste glissé dans une proposition stockée : écarté à l'écriture.
            payload: { theme: "dark", remindByEmail: false, timezone: "Asia/Tokyo" },
          }),
        ),
        makeFolderRepository(),
        makeConversationRepository(),
        makeTaskRepository(),
        makeCalendarRepository(),
        users,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      expect(users.update).toHaveBeenCalledWith(
        USER,
        { theme: "dark", remindByEmail: false },
        TOKEN,
      );
    });

    it("laisse les réglages de la voix à l'appareil : rien n'est écrit au profil", async () => {
      const users = usersRepository();

      await makeService(
        makeSuggestionStore(
          makeSuggestion({
            kind: "update_settings",
            message: "J'accélère la voix ?",
            payload: { device: { speechSpeed: "fast" } },
          }),
        ),
        makeFolderRepository(),
        makeConversationRepository(),
        makeTaskRepository(),
        makeCalendarRepository(),
        users,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      expect(users.update).not.toHaveBeenCalled();
    });

    it("écrit le modèle au profil et laisse la voix de côté quand les deux sont proposés", async () => {
      const users = usersRepository();

      await makeService(
        makeSuggestionStore(
          makeSuggestion({
            kind: "update_settings",
            message: "Je change de modèle et j'accélère la voix ?",
            payload: { llmModel: "mistral/mistral-small", device: { speechSpeed: "fast" } },
          }),
        ),
        makeFolderRepository(),
        makeConversationRepository(),
        makeTaskRepository(),
        makeCalendarRepository(),
        users,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      expect(users.update).toHaveBeenCalledWith(USER, { llmModel: "mistral/mistral-small" }, TOKEN);
    });

    it("n'écrit rien quand la proposition est ignorée", async () => {
      const users = usersRepository();

      await makeService(
        makeSuggestionStore(
          makeSuggestion({
            kind: "update_settings",
            message: "Je passe en thème sombre ?",
            payload: { theme: "dark" },
          }),
        ),
        makeFolderRepository(),
        makeConversationRepository(),
        makeTaskRepository(),
        makeCalendarRepository(),
        users,
      ).resolve(USER, "sug-1", { action: "dismiss" }, TOKEN);

      expect(users.update).not.toHaveBeenCalled();
    });

    it("refuse une proposition de réglage illisible", async () => {
      const users = usersRepository();

      await expect(
        makeService(
          makeSuggestionStore(
            makeSuggestion({
              kind: "update_settings",
              message: "Je règle ?",
              payload: { scope: { readsAgenda: false } },
            }),
          ),
          makeFolderRepository(),
          makeConversationRepository(),
          makeTaskRepository(),
          makeCalendarRepository(),
          users,
        ).resolve(USER, "sug-1", { action: "accept" }, TOKEN),
      ).rejects.toMatchObject({ status: 422 });
      expect(users.update).not.toHaveBeenCalled();
    });
  });

  describe("acceptation d'un déplacement ou d'une suppression", () => {
    const EVENT_ID = "22222222-2222-4222-8222-222222222222";
    const existing = {
      id: EVENT_ID,
      title: "Dentiste",
      notes: null,
      startsAt: "2026-09-03T08:00:00.000Z",
      endsAt: null,
      allDay: false,
      rrule: null,
      reminderMinutesBefore: null,
      folderId: null,
      conversationId: null,
      createdByAssistant: false,
      createdAt: NOW,
      updatedAt: NOW,
    };

    function calendarWithEvent(): ICalendarRepository {
      const events = makeCalendarRepository();
      events.findById = jest.fn().mockResolvedValue(existing);
      events.update = jest.fn().mockResolvedValue(existing);
      return events;
    }

    it("déplace le rendez-vous désigné, sans toucher aux champs non cités", async () => {
      const events = calendarWithEvent();

      await makeService(
        makeSuggestionStore(
          makeSuggestion({
            kind: "update_event",
            message: "Je déplace Dentiste à jeudi 10h ?",
            payload: { eventId: EVENT_ID, startsAt: "2026-09-10T08:00:00.000Z" },
          }),
        ),
        makeFolderRepository(),
        makeConversationRepository(),
        makeTaskRepository(),
        events,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      expect(events.update).toHaveBeenCalledWith(
        EVENT_ID,
        { startsAt: "2026-09-10T08:00:00.000Z" },
        TOKEN,
      );
    });

    it("refuse un déplacement qui ne change rien", async () => {
      await expect(
        makeService(
          makeSuggestionStore(
            makeSuggestion({
              kind: "update_event",
              message: "Je déplace Dentiste ?",
              payload: { eventId: EVENT_ID },
            }),
          ),
          makeFolderRepository(),
          makeConversationRepository(),
          makeTaskRepository(),
          calendarWithEvent(),
        ).resolve(USER, "sug-1", { action: "accept" }, TOKEN),
      ).rejects.toMatchObject({ status: 422 });
    });

    it("refuse de déplacer un rendez-vous supprimé entre-temps", async () => {
      await expect(
        makeService(
          makeSuggestionStore(
            makeSuggestion({
              kind: "update_event",
              message: "Je déplace Dentiste ?",
              payload: { eventId: EVENT_ID, title: "Dentiste (annulé)" },
            }),
          ),
          makeFolderRepository(),
          makeConversationRepository(),
          makeTaskRepository(),
          makeCalendarRepository(),
        ).resolve(USER, "sug-1", { action: "accept" }, TOKEN),
      ).rejects.toMatchObject({ status: 404 });
    });

    it("supprime le rendez-vous désigné, et seulement à l'acceptation", async () => {
      const events = calendarWithEvent();
      events.delete = jest.fn().mockResolvedValue(undefined);
      const store = makeSuggestionStore(
        makeSuggestion({
          kind: "delete_item",
          message: "Je supprime Dentiste ?",
          payload: { itemType: "event", itemId: EVENT_ID, title: "Dentiste" },
        }),
      );
      const service = makeService(
        store,
        makeFolderRepository(),
        makeConversationRepository(),
        makeTaskRepository(),
        events,
      );

      await service.resolve(USER, "sug-1", { action: "dismiss" }, TOKEN);
      expect(events.delete).not.toHaveBeenCalled();
    });

    it("supprime bien à l'acceptation", async () => {
      const events = calendarWithEvent();
      events.delete = jest.fn().mockResolvedValue(undefined);

      await makeService(
        makeSuggestionStore(
          makeSuggestion({
            kind: "delete_item",
            message: "Je supprime Dentiste ?",
            payload: { itemType: "event", itemId: EVENT_ID, title: "Dentiste" },
          }),
        ),
        makeFolderRepository(),
        makeConversationRepository(),
        makeTaskRepository(),
        events,
      ).resolve(USER, "sug-1", { action: "accept" }, TOKEN);

      expect(events.delete).toHaveBeenCalledWith(EVENT_ID, TOKEN);
    });

    it("refuse une suppression dont la charge utile est illisible", async () => {
      await expect(
        makeService(
          makeSuggestionStore(
            makeSuggestion({
              kind: "delete_item",
              message: "Je supprime ?",
              payload: { itemType: "event" },
            }),
          ),
          makeFolderRepository(),
          makeConversationRepository(),
          makeTaskRepository(),
          calendarWithEvent(),
        ).resolve(USER, "sug-1", { action: "accept" }, TOKEN),
      ).rejects.toMatchObject({ status: 422 });
    });
  });
});
