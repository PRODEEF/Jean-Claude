import {
  messageStreamEventSchema,
  type AssignFolders,
  type CalendarEntry,
  type CalendarEvent,
  type CreateWorkspaceEvent,
  type UpdateWorkspaceEvent,
  type WorkspaceEvent,
  type CalendarRange,
  type Conversation,
  type CreateCalendarEvent,
  type CreateConversation,
  type UserConversationKind,
  type ConnectMailAccount,
  type CreateFeedback,
  type CreateFolder,
  type CreateTask,
  type CreateTaskList,
  type ListOccurrence,
  type SetOccurrence,
  type EditMessage,
  type Feedback,
  type FeedbackAnalysis,
  type FeedbackStatus,
  type CreateMemory,
  type Memory,
  type UpdateMemory,
  type MailAccount,
  type MailFolder,
  type MailInbox,
  type MailPreviews,
  type MailMessage,
  type MailMessageSummary,
  type MailContact,
  type MailUnseen,
  type MoveMail,
  type MoveMails,
  type MovedMail,
  type MovedMails,
  type SendMailInput,
  type Folder,
  type FolderTreeNode,
  type MeetingDocument,
  type MeetingDocumentKind,
  type Message,
  type MessageAttachment,
  type MessageRating,
  type MessageStreamEvent,
  type Paginated,
  type RateMessage,
  type ReplaceTasks,
  type ResolveSuggestion,
  type SearchFilters,
  type SearchResult,
  type SendMessage,
  type Task,
  type TaskList,
  type TesterFeedback,
  type TaskListWithTasks,
  type Suggestion,
  type UpdateCalendarEvent,
  type UpdateConversation,
  type UpdateTask,
  type UpdateTaskList,
  type UpdateFolder,
  type UpdateUserProfile,
  type UserProfile,
  type CreateWorkspace,
  type InviteToWorkspace,
  type ReceivedInvitation,
  type UpdateWorkspace,
  type Workspace,
  type WorkspaceInvitation,
  type WorkspaceMember,
  type WorkspaceRole,
  type CreateGroup,
  type Group,
  type GroupEventSuggestion,
  type GroupListSuggestion,
  type GroupMessage,
  type SendGroupMessage,
  type WorkspaceFile,
  type UpdateGroup,
  type CreateWorkspaceTask,
  type CreateWorkspaceTaskList,
  type ReorderWorkspaceTasks,
  type UpdateWorkspaceTask,
  type UpdateWorkspaceTaskList,
  type WorkspaceTask,
  type WorkspaceTaskList,
} from "@jc/domain";
import { ApiError, HttpClient, type ApiClientOptions, type RequestOptions } from "./http";

/**
 * Client de l'API Jean-Claude.
 *
 * Les types de retour viennent de `@jc/domain`, le même package que celui
 * utilisé par le backend pour produire ces réponses : une divergence de
 * contrat casse la compilation des deux côtés au lieu de passer inaperçue
 * jusqu'à l'exécution.
 */
/** Ce qu'on demande d'une liste de mails : combien, quoi chercher, et les non lus seulement. */
export type MailListParams = { limit?: number; q?: string; unseen?: boolean };

/** `unseen` ne part dans l'adresse que s'il est demandé : « faux » veut dire « pas de filtre ». */
function toMailQuery(params: MailListParams) {
  return {
    limit: params.limit,
    q: params.q || undefined,
    unseen: params.unseen ? true : undefined,
  };
}

export class JeanClaudeClient {
  private readonly http: HttpClient;

  constructor(options: ApiClientOptions) {
    this.http = new HttpClient(options);
  }

  readonly health = {
    check: () =>
      this.http.request<{
        status: string;
        llm: { provider: string; model: string; sovereign: boolean };
      }>("/health"),
  };

  /** Profil et préférences de l'utilisateur connecté. */
  readonly me = {
    profile: () => this.http.request<UserProfile>("/me"),

    update: (patch: UpdateUserProfile) =>
      this.http.request<UserProfile>("/me", { method: "PATCH", body: patch }),

    /**
     * Passe la conversation d'accueil (§6.3, A.13).
     *
     * Hors de `update` : l'horodatage d'accueil n'est pas un réglage, et le
     * serveur ne le laisse pas écrire par le client.
     */
    completeOnboarding: () =>
      this.http.request<UserProfile>("/me/onboarding/complete", { method: "POST" }),

    /**
     * Supprime le compte et toutes ses données (§8, §13.4.6). Irréversible,
     * sans délai de grâce.
     */
    deleteAccount: () => this.http.request<void>("/me", { method: "DELETE" }),
  };

  /**
   * Ce que Jean-Claude retient de l'utilisateur. L'assistant n'y écrit que par
   * une proposition acceptée (§12.1) ; ces routes sont le geste direct de
   * l'utilisateur sur sa propre liste.
   */
  readonly memories = {
    list: () => this.http.request<Memory[]>("/memories"),

    create: (input: CreateMemory) =>
      this.http.request<Memory>("/memories", { method: "POST", body: input }),

    update: (id: string, input: UpdateMemory) =>
      this.http.request<Memory>(`/memories/${id}`, { method: "PATCH", body: input }),

    remove: (id: string) => this.http.request<void>(`/memories/${id}`, { method: "DELETE" }),
  };

  /**
   * Feedback utilisateur — jamais un `tool_call` de l'assistant (§12.1, A.10) :
   * un geste direct, comme `me.update`, écrit sans passer par le modèle.
   */
  readonly feedback = {
    submit: (input: CreateFeedback) =>
      this.http.request<Feedback>("/feedback", { method: "POST", body: input }),

    rateMessage: (messageId: string, input: RateMessage) =>
      this.http.request<MessageRating>(`/feedback/messages/${messageId}/rating`, {
        method: "POST",
        body: input,
      }),

    /** Revue par l'équipe — 403 pour qui n'est pas admin (`UserProfile.isAdmin`). */
    review: {
      list: () => this.http.request<TesterFeedback[]>("/feedback/review"),

      updateStatus: (id: string, status: FeedbackStatus) =>
        this.http.request<Feedback>(`/feedback/review/${id}`, {
          method: "PATCH",
          body: { status },
        }),

      /** Synthèse des retours encore au statut « nouveau », tous testeurs confondus. */
      analyzeNew: () =>
        this.http.request<FeedbackAnalysis>("/feedback/review/analysis", { method: "POST" }),
    },
  };

  /**
   * Boîte mail reliée, en lecture seule. Le mot de passe part au serveur à la
   * connexion et n'en revient jamais.
   */
  readonly mail = {
    /** Les boîtes reliées ; vide tant qu'aucune ne l'est. */
    accounts: () => this.http.request<MailAccount[]>("/mail/accounts"),

    connect: (input: ConnectMailAccount) =>
      this.http.request<MailAccount>("/mail/accounts", { method: "POST", body: input }),

    disconnect: (accountId: string) =>
      this.http.request<void>(`/mail/accounts/${accountId}`, { method: "DELETE" }),

    /** Les boîtes de réception de toutes les boîtes, réunies. */
    inbox: (params: MailListParams = {}) =>
      this.http.request<MailInbox>("/mail/inbox", { query: toMailQuery(params) }),

    /**
     * Les dossiers d'une boîte. `counts: false` les rend sans leurs non lus, tout de suite ;
     * les compteurs, qui demandent un appel au fournisseur par dossier, se lisent à part.
     */
    folders: (accountId: string, options: { counts?: boolean } = {}) =>
      this.http.request<MailFolder[]>(`/mail/accounts/${accountId}/folders`, {
        query: { counts: options.counts === false ? false : undefined },
      }),

    /** Le début des mails demandés d'un dossier, par numéro de mail. */
    previews: (accountId: string, folder: string, uids: number[]) =>
      this.http.request<MailPreviews>(`/mail/accounts/${accountId}/previews`, {
        query: { folder, uids: uids.join(",") },
      }),

    /** Les messages les plus récents d'un dossier (la boîte de réception par défaut). */
    messages: (accountId: string, folder?: string, params: MailListParams = {}) =>
      this.http.request<MailMessageSummary[]>(`/mail/accounts/${accountId}/messages`, {
        query: { folder, ...toMailQuery(params) },
      }),

    message: (accountId: string, uid: number, folder?: string) =>
      this.http.request<MailMessage>(`/mail/accounts/${accountId}/messages/${uid}`, {
        query: { folder },
      }),

    /** Le fichier d'une pièce jointe, à enregistrer côté appareil. */
    attachment: (accountId: string, uid: number, index: number, folder?: string) =>
      this.http.blob(`/mail/accounts/${accountId}/messages/${uid}/attachments/${index}`, {
        query: { folder },
      }),

    /** Déplace un mail : corbeille, archives ou dossier au choix. Jamais d'effacement définitif. */
    move: (accountId: string, uid: number, destination: MoveMail, folder?: string) =>
      this.http.request<MovedMail>(`/mail/accounts/${accountId}/messages/${uid}/move`, {
        method: "POST",
        query: { folder },
        body: destination,
      }),

    /** Déplace plusieurs mails d'un même dossier sur une seule connexion à la boîte. */
    moveMany: (accountId: string, destination: MoveMails, folder?: string) =>
      this.http.request<MovedMails>(`/mail/accounts/${accountId}/messages/move`, {
        method: "POST",
        query: { folder },
        body: destination,
      }),

    /** Pose ou retire le drapeau d'un mail. */
    setFlagged: (accountId: string, uid: number, flagged: boolean, folder?: string) =>
      this.http.request<void>(`/mail/accounts/${accountId}/messages/${uid}/flag`, {
        method: "POST",
        query: { folder },
        body: { flagged },
      }),

    /** Marque un mail lu ou non lu chez le fournisseur. */
    setSeen: (accountId: string, uid: number, seen: boolean, folder?: string) =>
      this.http.request<void>(`/mail/accounts/${accountId}/messages/${uid}/seen`, {
        method: "POST",
        query: { folder },
        body: { seen },
      }),

    /** Les non lus de la boîte de réception, en une seule commande. */
    unseen: (accountId: string) =>
      this.http.request<MailUnseen>(`/mail/accounts/${accountId}/unseen`),

    /** Les correspondants d'une boîte, pour proposer des adresses pendant la rédaction. */
    contacts: (accountId: string) =>
      this.http.request<MailContact[]>(`/mail/accounts/${accountId}/contacts`),

    /** Envoie un mail depuis une boîte reliée. */
    send: (accountId: string, mail: SendMailInput) =>
      this.http.request<void>(`/mail/accounts/${accountId}/send`, {
        method: "POST",
        body: mail,
      }),
  };

  /** Espaces d'équipe — voir docs/COLLABORATION.md. */
  readonly workspaces = {
    list: () => this.http.request<Workspace[]>("/workspaces"),

    create: (input: CreateWorkspace) =>
      this.http.request<Workspace>("/workspaces", { method: "POST", body: input }),

    rename: (id: string, input: UpdateWorkspace) =>
      this.http.request<Workspace>(`/workspaces/${id}`, { method: "PATCH", body: input }),

    remove: (id: string) => this.http.request<void>(`/workspaces/${id}`, { method: "DELETE" }),

    members: {
      list: (workspaceId: string) =>
        this.http.request<WorkspaceMember[]>(`/workspaces/${workspaceId}/members`),

      changeRole: (workspaceId: string, userId: string, role: WorkspaceRole) =>
        this.http.request<WorkspaceMember>(`/workspaces/${workspaceId}/members/${userId}`, {
          method: "PATCH",
          body: { role },
        }),

      /** Retire un membre, ou quitte l'espace quand `userId` est l'utilisateur connecté. */
      remove: (workspaceId: string, userId: string) =>
        this.http.request<void>(`/workspaces/${workspaceId}/members/${userId}`, {
          method: "DELETE",
        }),
    },

    /** Invitations envoyées — réservées aux admins de l'espace. */
    invitations: {
      list: (workspaceId: string) =>
        this.http.request<WorkspaceInvitation[]>(`/workspaces/${workspaceId}/invitations`),

      create: (workspaceId: string, input: InviteToWorkspace) =>
        this.http.request<WorkspaceInvitation>(`/workspaces/${workspaceId}/invitations`, {
          method: "POST",
          body: input,
        }),

      revoke: (workspaceId: string, invitationId: string) =>
        this.http.request<void>(`/workspaces/${workspaceId}/invitations/${invitationId}`, {
          method: "DELETE",
        }),
    },

    /** Invitations reçues par l'utilisateur connecté, retrouvées par son adresse. */
    received: {
      list: () => this.http.request<ReceivedInvitation[]>("/workspaces/invitations"),

      accept: (invitationId: string) =>
        this.http.request<Workspace>(`/workspaces/invitations/${invitationId}/accept`, {
          method: "POST",
        }),

      decline: (invitationId: string) =>
        this.http.request<void>(`/workspaces/invitations/${invitationId}/decline`, {
          method: "POST",
        }),
    },
  };

  /** Listes partagées d'un espace — une tâche s'écrit à part, sans écraser les autres. */
  readonly workspaceLists = {
    list: (workspaceId: string) =>
      this.http.request<WorkspaceTaskList[]>("/workspace-lists", { query: { workspaceId } }),

    get: (id: string) => this.http.request<WorkspaceTaskList>(`/workspace-lists/${id}`),

    create: (input: CreateWorkspaceTaskList) =>
      this.http.request<WorkspaceTaskList>("/workspace-lists", { method: "POST", body: input }),

    update: (id: string, patch: UpdateWorkspaceTaskList) =>
      this.http.request<WorkspaceTaskList>(`/workspace-lists/${id}`, {
        method: "PATCH",
        body: patch,
      }),

    remove: (id: string) => this.http.request<void>(`/workspace-lists/${id}`, { method: "DELETE" }),

    addTask: (listId: string, input: CreateWorkspaceTask) =>
      this.http.request<WorkspaceTask>(`/workspace-lists/${listId}/tasks`, {
        method: "POST",
        body: input,
      }),

    updateTask: (listId: string, taskId: string, patch: UpdateWorkspaceTask) =>
      this.http.request<WorkspaceTask>(`/workspace-lists/${listId}/tasks/${taskId}`, {
        method: "PATCH",
        body: patch,
      }),

    removeTask: (listId: string, taskId: string) =>
      this.http.request<void>(`/workspace-lists/${listId}/tasks/${taskId}`, { method: "DELETE" }),

    /** Nouvel ordre des tâches : tous les identifiants de la liste, dans l'ordre voulu. */
    reorderTasks: (listId: string, input: ReorderWorkspaceTasks) =>
      this.http.request<WorkspaceTaskList>(`/workspace-lists/${listId}/order`, {
        method: "PUT",
        body: input,
      }),
  };

  /** Discussions de groupe d'un espace — voir docs/COLLABORATION.md. */
  readonly groups = {
    list: (workspaceId: string) =>
      this.http.request<Group[]>("/groups", { query: { workspaceId } }),

    get: (id: string) => this.http.request<Group>(`/groups/${id}`),

    /** Range la conversation dans des dossiers de l'espace ; remplace le rangement précédent. */
    assignFolders: (id: string, folderIds: string[]) =>
      this.http.request<Group>(`/groups/${id}/folders`, { method: "PUT", body: { folderIds } }),

    /** Bouton silence : Jean-Claude ne parle plus que si on le mentionne. */
    update: (id: string, input: UpdateGroup) =>
      this.http.request<Group>(`/groups/${id}`, { method: "PATCH", body: input }),

    create: (input: CreateGroup) =>
      this.http.request<Group>("/groups", { method: "POST", body: input }),

    messages: (id: string, params: { cursor?: string; limit?: number } = {}) =>
      this.http.request<Paginated<GroupMessage>>(`/groups/${id}/messages`, { query: params }),

    send: (id: string, input: SendGroupMessage) =>
      this.http.request<GroupMessage>(`/groups/${id}/messages`, {
        method: "POST",
        body: input,
      }),

    markRead: (id: string) => this.http.request<Group>(`/groups/${id}/read`, { method: "POST" }),

    eventSuggestions: (id: string) =>
      this.http.request<GroupEventSuggestion[]>(`/groups/${id}/event-suggestions`),

    acceptEventSuggestion: (id: string, suggestionId: string) =>
      this.http.request<GroupEventSuggestion>(
        `/groups/${id}/event-suggestions/${suggestionId}/accept`,
        { method: "POST" },
      ),

    dismissEventSuggestion: (id: string, suggestionId: string) =>
      this.http.request<GroupEventSuggestion>(
        `/groups/${id}/event-suggestions/${suggestionId}/dismiss`,
        { method: "POST" },
      ),

    /** « Convertir en todoliste » : Jean-Claude propose une liste dans le fil. */
    extractList: (id: string) =>
      this.http.request<GroupListSuggestion>(`/groups/${id}/extract-list`, { method: "POST" }),

    /** Listes proposées par Jean-Claude dans la conversation, à accepter ou ignorer (§12.1). */
    suggestions: (id: string) =>
      this.http.request<GroupListSuggestion[]>(`/groups/${id}/suggestions`),

    acceptSuggestion: (id: string, suggestionId: string) =>
      this.http.request<GroupListSuggestion>(`/groups/${id}/suggestions/${suggestionId}/accept`, {
        method: "POST",
      }),

    dismissSuggestion: (id: string, suggestionId: string) =>
      this.http.request<GroupListSuggestion>(`/groups/${id}/suggestions/${suggestionId}/dismiss`, {
        method: "POST",
      }),
  };

  readonly folders = {
    /** Sans argument, l'arborescence personnelle ; sinon celle d'un espace d'équipe. */
    tree: (workspaceId?: string) =>
      this.http.request<FolderTreeNode[]>(
        "/folders",
        workspaceId ? { query: { workspaceId } } : {},
      ),

    create: (input: CreateFolder) =>
      this.http.request<Folder>("/folders", { method: "POST", body: input }),

    update: (id: string, patch: UpdateFolder) =>
      this.http.request<Folder>(`/folders/${id}`, { method: "PATCH", body: patch }),

    remove: (id: string) => this.http.request<void>(`/folders/${id}`, { method: "DELETE" }),
  };

  /**
   * Calendrier (§3 Phase B).
   *
   * La fenêtre est bornée par l'appelant : la vue mois et la vue semaine
   * n'appellent pas deux routes différentes, elles demandent deux fenêtres.
   */
  readonly calendar = {
    /** Événements personnels et ceux des conversations d'espace, marqués par `space`. */
    list: (range: CalendarRange) =>
      this.http.request<CalendarEntry[]>("/calendar", { query: range }),

    create: (input: CreateCalendarEvent) =>
      this.http.request<CalendarEvent>("/calendar", { method: "POST", body: input }),

    update: (id: string, patch: UpdateCalendarEvent) =>
      this.http.request<CalendarEvent>(`/calendar/${id}`, { method: "PATCH", body: patch }),

    remove: (id: string) => this.http.request<void>(`/calendar/${id}`, { method: "DELETE" }),
  };

  /**
   * Événements d'espace (lot 8). Leur lecture passe par `calendar.list` ;
   * chaque geste laisse une ligne dans le fil de la conversation.
   */
  readonly workspaceEvents = {
    create: (input: CreateWorkspaceEvent) =>
      this.http.request<WorkspaceEvent>("/workspace-events", { method: "POST", body: input }),

    update: (id: string, patch: UpdateWorkspaceEvent) =>
      this.http.request<WorkspaceEvent>(`/workspace-events/${id}`, {
        method: "PATCH",
        body: patch,
      }),

    remove: (id: string) =>
      this.http.request<void>(`/workspace-events/${id}`, { method: "DELETE" }),
  };

  /**
   * Todolistes (A.2).
   *
   * `lists` est paginée par curseur, comme les conversations — un garde-fou
   * pour un compte qui en accumule beaucoup, la vue hebdomadaire et la vue
   * « toutes mes listes » continuant de se dériver du même chargement côté
   * app (`useTaskLists`, qui enchaîne les pages).
   */
  readonly tasks = {
    lists: (params: { cursor?: string; limit?: number } = {}) =>
      this.http.request<Paginated<TaskListWithTasks>>("/tasks", { query: params }),

    /** Les dates des listes datées dans la fenêtre : une par occurrence, séries dépliées. */
    occurrences: (range: CalendarRange) =>
      this.http.request<ListOccurrence[]>("/tasks/occurrences", { query: range }),

    createList: (input: CreateTaskList) =>
      this.http.request<TaskList>("/tasks", { method: "POST", body: input }),

    updateList: (id: string, patch: UpdateTaskList) =>
      this.http.request<TaskList>(`/tasks/${id}`, { method: "PATCH", body: patch }),

    removeList: (id: string) => this.http.request<void>(`/tasks/${id}`, { method: "DELETE" }),

    /** Cocher, déplacer ou supprimer UNE date d'une série, sans toucher à la série. */
    setOccurrence: (id: string, input: SetOccurrence) =>
      this.http.request<void>(`/tasks/${id}/occurrences`, { method: "PUT", body: input }),

    addTask: (listId: string, input: CreateTask) =>
      this.http.request<Task>(`/tasks/${listId}/items`, { method: "POST", body: input }),

    updateTask: (listId: string, taskId: string, patch: UpdateTask) =>
      this.http.request<Task>(`/tasks/${listId}/items/${taskId}`, {
        method: "PATCH",
        body: patch,
      }),

    removeTask: (listId: string, taskId: string) =>
      this.http.request<void>(`/tasks/${listId}/items/${taskId}`, { method: "DELETE" }),

    /**
     * Réécrit le contenu d'une liste en un appel.
     *
     * L'éditeur se tient comme une zone de texte : insérer une ligne au milieu
     * décale toutes les suivantes, et une suite d'appels unitaires laisserait
     * la liste incohérente entre deux d'entre eux.
     */
    replaceTasks: (listId: string, input: ReplaceTasks) =>
      this.http.request<Task[]>(`/tasks/${listId}/items`, { method: "PUT", body: input }),
  };

  /**
   * Canal permanent Jean-Claude (A.10).
   *
   * Les propositions de l'assistant vivent hors du fil des messages : elles
   * survivent au rechargement, ce qu'un événement de flux ne permettrait pas
   * (§12.1). Le fil les rend toutes, tranchées comprises — une proposition
   * acceptée a créé des dossiers, et ce qu'elle a fait doit rester lisible.
   */
  readonly assistant = {
    suggestions: (conversationId: string) =>
      this.http.request<Suggestion[]>("/assistant/suggestions", { query: { conversationId } }),

    /**
     * Accepte ou ignore d'un geste.
     *
     * Rend ce que l'acceptation a réellement produit, et `next` quand elle fait
     * naître la proposition suivante — les dates des todolistes qui viennent
     * d'être créées (§12.1).
     */
    resolve: (id: string, input: ResolveSuggestion) =>
      this.http.request<{
        suggestion: Suggestion;
        folders: Folder[];
        taskLists: TaskList[];
        events: CalendarEvent[];
        next: Suggestion | null;
      }>(`/assistant/suggestions/${id}/resolve`, { method: "POST", body: input }),
  };

  /**
   * Recherche par filtres (A.6).
   *
   * Les listes et les booléens sont mis à plat ici : une chaîne de requête ne
   * porte que du texte, et `searchQuerySchema` décrit côté serveur exactement
   * ce format-là.
   */
  readonly search = {
    conversations: (filters: Partial<SearchFilters> & { cursor?: string } = {}) =>
      this.http.request<Paginated<SearchResult>>("/search", {
        query: {
          ...(filters.query ? { query: filters.query } : {}),
          ...(filters.folderIds?.length ? { folderIds: filters.folderIds.join(",") } : {}),
          ...(filters.shortcut ? { shortcut: filters.shortcut } : {}),
          ...(filters.from ? { from: filters.from } : {}),
          ...(filters.to ? { to: filters.to } : {}),
          ...(filters.includeArchived ? { includeArchived: "true" } : {}),
          ...(filters.limit ? { limit: filters.limit } : {}),
          ...(filters.cursor ? { cursor: filters.cursor } : {}),
        },
      }),
  };

  /** Voix du serveur : le mp3 d'un morceau de texte (§12.3). */
  readonly speech = {
    /** `voice` : la voix choisie dans les réglages de l'appareil ; absente, la voix en service. */
    synthesize: (text: string, signal?: AbortSignal, voice?: string) =>
      this.http.blob("/speech", {
        method: "POST",
        body: { text, ...(voice ? { voice } : {}) },
        ...(signal ? { signal } : {}),
      }),
  };

  /** La réunion enregistrée : transcription par morceaux, puis les quatre documents. */
  readonly meetings = {
    /** Le texte d'un morceau d'enregistrement ; l'audio n'est pas gardé par le serveur. */
    transcribe: (conversationId: string, formData: FormData, signal?: AbortSignal) =>
      this.http.upload<{ text: string }>(`/meetings/${conversationId}/transcribe`, formData, {
        ...(signal ? { signal } : {}),
      }),
    /** Écrit résumé court, résumé détaillé, actions à mener et transcript dans la conversation. */
    writeDocuments: (conversationId: string, transcript: string) =>
      this.http.request<void>(`/meetings/${conversationId}/documents`, {
        method: "POST",
        body: { transcript },
      }),
    /** Les réunions qui ont leurs documents : la barre latérale en tire ses chevrons. */
    documentConversationIds: () =>
      this.http.request<{ conversationIds: string[] }>("/meetings/documents"),
    documents: (conversationId: string) =>
      this.http.request<MeetingDocument[]>(`/meetings/${conversationId}/documents`),
    /** Enregistre le texte corrigé d'un des quatre documents. */
    updateDocument: (conversationId: string, kind: MeetingDocumentKind, content: string) =>
      this.http.request<MeetingDocument>(`/meetings/${conversationId}/documents/${kind}`, {
        method: "PUT",
        body: { content },
      }),
  };

  /**
   * Pièces jointes (images), uploadées indépendamment de tout message.
   *
   * Le trombone est utilisable dès l'écran d'accueil, avant qu'aucune
   * conversation n'existe : une pièce jointe ne peut donc pas dépendre d'un
   * identifiant de conversation. `send` référence ensuite les identifiants
   * déjà uploadés (`attachmentIds`), qui les rattache au message créé.
   */
  readonly attachments = {
    upload: (formData: FormData, signal?: AbortSignal) =>
      this.http.upload<MessageAttachment>("/attachments", formData, {
        ...(signal ? { signal } : {}),
      }),

    /**
     * Retire une pièce jointe pas encore envoyée, ou supprime un fichier
     * d'espace déjà envoyé (son auteur ou un admin).
     */
    remove: (id: string) => this.http.request<void>(`/attachments/${id}`, { method: "DELETE" }),

    /** Page « Fichiers » d'un espace, du plus récent au plus ancien. */
    listWorkspaceFiles: (params: {
      workspaceId: string;
      folderId?: string;
      cursor?: string;
      limit?: number;
    }) => this.http.request<Paginated<WorkspaceFile>>("/attachments", { query: params }),
  };

  readonly conversations = {
    list: (
      params: {
        cursor?: string;
        limit?: number;
        includeArchived?: boolean;
        kind?: UserConversationKind;
      } = {},
    ) => this.http.request<Paginated<Conversation>>("/conversations", { query: params }),

    get: (id: string) => this.http.request<Conversation>(`/conversations/${id}`),

    /** Canal permanent Jean-Claude — créé au premier accès (A.10). */
    assistantChannel: () => this.http.request<Conversation>("/conversations/assistant"),

    create: (input: CreateConversation) =>
      this.http.request<Conversation>("/conversations", { method: "POST", body: input }),

    update: (id: string, patch: UpdateConversation) =>
      this.http.request<Conversation>(`/conversations/${id}`, { method: "PATCH", body: patch }),

    remove: (id: string) => this.http.request<void>(`/conversations/${id}`, { method: "DELETE" }),

    /** Marque la conversation comme lue (pastille de la barre latérale). */
    markRead: (id: string) =>
      this.http.request<Conversation>(`/conversations/${id}/read`, { method: "POST" }),

    /** Rangement matriciel : remplace l'ensemble des dossiers (§5.2, A.1). */
    assignFolders: (id: string, input: AssignFolders) =>
      this.http.request<Conversation>(`/conversations/${id}/folders`, {
        method: "PUT",
        body: input,
      }),

    /**
     * Convertit la conversation en todoliste à la demande, plutôt que
     * d'attendre une suggestion spontanée (A.2, #17).
     *
     * Rend une suggestion en attente comme n'importe quelle autre
     * proposition : même déclenchée à la demande, il reste un geste à
     * valider (§12.1).
     */
    extractTaskList: (id: string) =>
      this.http.request<Suggestion>(`/conversations/${id}/extract-task-list`, { method: "POST" }),

    messages: (id: string, params: { cursor?: string; limit?: number } = {}) =>
      this.http.request<Paginated<Message>>(`/conversations/${id}/messages`, { query: params }),

    /**
     * Envoie un message et rend la réponse de l'assistant au fil de sa
     * génération.
     *
     * Un générateur ne pouvant pas s'écrire en fonction fléchée, il vit dans
     * une méthode privée : c'est le seul moyen de garder `this` lié à
     * l'instance comme le font les autres entrées de cet objet.
     */
    send: (id: string, input: SendMessage, signal?: AbortSignal) =>
      this.streamTurn(`/conversations/${id}/messages`, {
        method: "POST",
        body: input,
        ...(signal ? { signal } : {}),
      }),

    /**
     * Corrige un message envoyé et rejoue le tour à partir de là.
     *
     * Ce qui suivait disparaît côté serveur : c'était la réponse à un texte
     * qui n'existe plus.
     */
    editMessage: (id: string, messageId: string, input: EditMessage, signal?: AbortSignal) =>
      this.streamTurn(`/conversations/${id}/messages/${messageId}`, {
        method: "PUT",
        body: input,
        ...(signal ? { signal } : {}),
      }),

    /** Redemande une réponse au modèle sur ce point du fil. */
    retryMessage: (id: string, messageId: string, signal?: AbortSignal) =>
      this.streamTurn(`/conversations/${id}/messages/${messageId}/retry`, {
        method: "POST",
        ...(signal ? { signal } : {}),
      }),

    /**
     * Valide la bascule proposée par le canal permanent (A.10) et rend la
     * conversation dédiée qui vient d'être ouverte.
     */
    switchAside: (id: string, messageId: string) =>
      this.http.request<Conversation>(`/conversations/${id}/messages/${messageId}/switch`, {
        method: "POST",
      }),
  };

  /**
   * Les événements sont validés à l'arrivée par le schéma de `@jc/domain` :
   * un flux tronqué, ou un contrat qui aurait divergé entre le serveur et le
   * client, échoue ici plutôt que trois écrans plus loin.
   */
  private async *streamTurn(
    path: string,
    init: RequestOptions,
  ): AsyncGenerator<MessageStreamEvent> {
    for await (const block of this.http.stream(path, init)) {
      const event = parseEvent(block);
      if (event) yield event;
    }
  }
}

/**
 * Un bloc illisible est soit un flux coupé au milieu d'un événement, soit un
 * contrat qui a divergé entre le serveur et le client.
 *
 * Dans les deux cas l'utilisateur n'a que faire du détail : le message d'une
 * `ZodError` est un pavé JSON, et c'est lui qui s'affichait jusqu'ici sous le
 * fil. Le détail reste consultable, la phrase rendue est lisible.
 */
function parseEvent(block: string): MessageStreamEvent | null {
  try {
    const raw: unknown = JSON.parse(block);
    // Un événement d'un type que ce client ne connaît pas (serveur plus récent qu'une
    // page restée ouverte) est ignoré : le tour continue avec ceux qu'il connaît.
    if (isUnknownEventType(raw)) return null;
    return messageStreamEventSchema.parse(raw);
  } catch (error) {
    console.warn("Événement de flux illisible :", error instanceof Error ? error.message : error);
    throw new ApiError(502, "La réponse a été interrompue avant la fin.");
  }
}

/** Les types d'événements que ce client sait lire. */
const KNOWN_EVENT_TYPES: ReadonlySet<string> = new Set<string>(
  messageStreamEventSchema.options.map((option) => option.shape.type.value),
);

function isUnknownEventType(raw: unknown): boolean {
  if (typeof raw !== "object" || raw === null || !("type" in raw)) return false;
  return typeof raw.type === "string" && !KNOWN_EVENT_TYPES.has(raw.type);
}
