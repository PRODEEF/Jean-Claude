import type { Suggestion } from "@jc/domain";
import type { LlmToolCall } from "../../core/llm/llm.port.js";
import type { ISuggestionRepository } from "./suggestion.repository.interface.js";
import { SuggestionService } from "./suggestion.service.js";

const TOKEN = "access-token";
const USER = "user-1";
const CONVERSATION = "conv-1";
const NOW = "2026-09-01T08:00:00.000Z";

function makeSuggestion(overrides: Partial<Suggestion> = {}): Suggestion {
  return {
    id: "sug-1",
    kind: "create_project_folders",
    status: "pending",
    conversationId: CONVERSATION,
    message: "Je te crée un dossier Jardin ?",
    payload: { folders: [{ name: "Jardin", purpose: "generic", children: [] }] },
    createdAt: "2026-09-01T08:00:00.000Z",
    resolvedAt: null,
    ...overrides,
  };
}

function makeRepository(overrides: Partial<ISuggestionRepository> = {}): ISuggestionRepository {
  return {
    create: jest.fn().mockResolvedValue(makeSuggestion()),
    findById: jest.fn().mockResolvedValue(makeSuggestion()),
    listPending: jest.fn().mockResolvedValue([]),
    listForConversation: jest.fn().mockResolvedValue([]),
    markResolved: jest.fn().mockResolvedValue(makeSuggestion({ status: "accepted" })),
    ...overrides,
  };
}

function makeToolCall(
  input: Record<string, unknown>,
  name = "suggest_project_folders",
): LlmToolCall {
  return { id: "call-1", name, input };
}

/** Les appels inexploitables sont consignés : on vérifie le comportement, pas le log. */
beforeEach(() => {
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("SuggestionService", () => {
  describe("capture", () => {
    it("transforme un appel d'outil en suggestion en attente", async () => {
      const repo = makeRepository();

      await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall({
          message: "Je te crée un dossier Jardin avec IDÉE et ACHAT dedans ?",
          folders: [
            {
              name: "Jardin",
              children: [
                { name: "IDÉE", purpose: "idea" },
                { name: "ACHAT", purpose: "purchase" },
              ],
            },
          ],
        }),
        TOKEN,
      );

      expect(repo.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          conversationId: CONVERSATION,
          kind: "create_project_folders",
          message: "Je te crée un dossier Jardin avec IDÉE et ACHAT dedans ?",
        }),
        TOKEN,
      );
    });

    it("complète les champs omis par le modèle", async () => {
      const repo = makeRepository();

      await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall({ message: "Je te crée un dossier Jardin ?", folders: [{ name: "Jardin" }] }),
        TOKEN,
      );

      const input = (repo.create as jest.Mock).mock.calls[0]?.[1] as { payload: unknown };
      expect(input.payload).toEqual({
        folders: [{ name: "Jardin", purpose: "generic", children: [] }],
      });
    });

    it("enchaîne dans la journée les listes séparées d'un même message, à partir de l'heure demandée", async () => {
      const repo = makeRepository();
      const at14 = "2026-11-29T14:00:00.000Z";
      const list = (title: string, durationMinutes: number) => ({
        title,
        kind: "todo",
        dueAt: at14,
        durationMinutes,
        items: [{ title: "Une tâche" }],
      });

      await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          {
            message: "Je vois 3 sujets : Planche, Pêche, Autre. Je les sépare ?",
            lists: [list("Planche", 60), list("Pêche à la carpe", 150), list("Autre", 30)],
          },
          "suggest_task_list",
        ),
        TOKEN,
      );

      const input = (repo.create as jest.Mock).mock.calls[0]?.[1] as {
        payload: { lists: { dueAt: string }[] };
      };
      expect(input.payload.lists.map((entry) => entry.dueAt)).toEqual([
        "2026-11-29T14:00:00.000Z",
        "2026-11-29T15:00:00.000Z",
        "2026-11-29T17:30:00.000Z",
      ]);
    });

    it("accepte plus de quatre listes dans une même proposition", async () => {
      const repo = makeRepository();
      const lists = Array.from({ length: 6 }, (_, i) => ({
        title: `Sujet ${i + 1}`,
        kind: "todo",
        items: [{ title: "Une tâche" }],
      }));

      const captured = await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall({ message: "Je les sépare en 6 listes ?", lists }, "suggest_task_list"),
        TOKEN,
      );

      expect(captured).not.toBeNull();
    });

    it("capture un rendez-vous récurrent proposé par le modèle (A.11)", async () => {
      const repo = makeRepository();

      await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          {
            message: "J'ai noté kiné tous les mardis à 18h, je pose le rappel ?",
            title: "Kiné",
            startsAt: NOW,
            rrule: "FREQ=WEEKLY;BYDAY=TU",
            reminderMinutesBefore: 30,
          },
          "suggest_recurring_event",
        ),
        TOKEN,
      );

      expect(repo.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "create_recurring_event",
          message: "J'ai noté kiné tous les mardis à 18h, je pose le rappel ?",
          payload: {
            title: "Kiné",
            startsAt: NOW,
            rrule: "FREQ=WEEKLY;BYDAY=TU",
            reminderMinutesBefore: 30,
          },
        }),
        TOKEN,
      );
    });

    it("capture plusieurs rendez-vous ponctuels proposés en un seul appel (A.3)", async () => {
      const repo = makeRepository();

      await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          {
            message: "Je te pose ces deux rendez-vous dans ton agenda ?",
            events: [
              { title: "Dentiste", startsAt: NOW },
              { title: "Coiffeur", startsAt: "2026-09-03T08:00:00.000Z" },
            ],
          },
          "suggest_events",
        ),
        TOKEN,
      );

      expect(repo.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "create_events",
          message: "Je te pose ces deux rendez-vous dans ton agenda ?",
          payload: {
            events: [
              { title: "Dentiste", startsAt: NOW },
              { title: "Coiffeur", startsAt: "2026-09-03T08:00:00.000Z" },
            ],
          },
        }),
        TOKEN,
      );
    });

    it("ignore une proposition de rendez-vous ponctuels sans aucun événement", async () => {
      const repo = makeRepository();

      const suggestion = await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall({ message: "Je te les pose ?", events: [] }, "suggest_events"),
        TOKEN,
      );

      expect(suggestion).toBeNull();
      expect(repo.create).not.toHaveBeenCalled();
    });

    it("ignore un rendez-vous récurrent dont la règle est illisible", async () => {
      const repo = makeRepository();

      const suggestion = await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          {
            message: "Je pose le rappel ?",
            title: "Kiné",
            startsAt: NOW,
            rrule: "tous les mardis",
          },
          "suggest_recurring_event",
        ),
        TOKEN,
      );

      expect(suggestion).toBeNull();
      expect(repo.create).not.toHaveBeenCalled();
    });

    it("ignore un appel d'outil qui ne correspond à aucune suggestion", async () => {
      const repo = makeRepository();

      const suggestion = await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall({ title: "Sans nature" }, "outil_inconnu"),
        TOKEN,
      );

      expect(suggestion).toBeNull();
      expect(repo.create).not.toHaveBeenCalled();
    });

    it("garde les listes d'achats et de tâches distinctes", async () => {
      const repo = makeRepository();

      await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          {
            message: "Je te les organise ?",
            lists: [
              { title: "Achats jardin", kind: "shopping", items: [{ title: "Terreau" }] },
              { title: "Travaux jardin", kind: "todo", items: [{ title: "Désherber" }] },
            ],
          },
          "suggest_task_list",
        ),
        TOKEN,
      );

      expect(repo.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "create_task_list",
          message: "Je te les organise ?",
          payload: {
            lists: [
              {
                title: "Achats jardin",
                kind: "shopping",
                dueAt: null,
                items: [{ title: "Terreau", dueOn: null }],
              },
              {
                title: "Travaux jardin",
                kind: "todo",
                dueAt: null,
                items: [{ title: "Désherber", dueOn: null }],
              },
            ],
          },
        }),
        TOKEN,
      );
    });

    it("écarte une échéance illisible sans perdre la liste", async () => {
      const repo = makeRepository();

      await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          {
            message: "Je te l'organise ?",
            lists: [
              {
                title: "Travaux jardin",
                kind: "todo",
                dueAt: "lundi prochain",
                items: [{ title: "Désherber" }],
              },
            ],
          },
          "suggest_task_list",
        ),
        TOKEN,
      );

      // Le modèle laisse parfois l'échéance en clair : la liste vaut mieux sans
      // date que pas de liste du tout.
      const input = (repo.create as jest.Mock).mock.calls[0]?.[1] as { payload: unknown };
      expect(input.payload).toEqual({
        lists: [
          {
            title: "Travaux jardin",
            kind: "todo",
            dueAt: null,
            items: [{ title: "Désherber", dueOn: null }],
          },
        ],
      });
    });

    it("garde dans une seule liste des lignes datées de jours différents", async () => {
      const repo = makeRepository();

      await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          {
            message: "Je te les organise ?",
            lists: [
              {
                title: "Tâches Okiosk",
                kind: "todo",
                items: [
                  { title: "Refaire le site internet", dueOn: "2026-09-12" },
                  { title: "Améliorer les groupes", dueOn: "2026-09-14" },
                  { title: "Relire la charte", dueOn: "le 20" },
                ],
              },
            ],
          },
          "suggest_task_list",
        ),
        TOKEN,
      );

      // Une date illisible retombe sur une ligne sans date, sans perdre la ligne.
      const input = (repo.create as jest.Mock).mock.calls[0]?.[1] as { payload: unknown };
      expect(input.payload).toEqual({
        lists: [
          {
            title: "Tâches Okiosk",
            kind: "todo",
            dueAt: null,
            items: [
              { title: "Refaire le site internet", dueOn: "2026-09-12" },
              { title: "Améliorer les groupes", dueOn: "2026-09-14" },
              { title: "Relire la charte", dueOn: null },
            ],
          },
        ],
      });
    });

    it("traduit une complétion de liste en proposition d'ajout", async () => {
      const repo = makeRepository();
      const listId = "11111111-1111-4111-8111-111111111111";

      await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          {
            message: "J'ajoute le pain et les œufs à Courses de samedi ?",
            listId,
            items: [{ title: "Pain" }, { title: "Œufs" }],
          },
          "suggest_task_list_items",
        ),
        TOKEN,
      );

      expect(repo.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "add_task_list_items",
          payload: { listId, items: [{ title: "Pain" }, { title: "Œufs" }] },
        }),
        TOKEN,
      );
    });

    it("ignore une complétion dont l'identifiant de liste n'est pas un UUID", async () => {
      const repo = makeRepository();

      // Le modèle recopie parfois le titre là où la consigne demandait
      // l'identifiant : la carte serait inapplicable, mieux vaut la perdre.
      const suggestion = await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          {
            message: "J'ajoute le pain ?",
            listId: "Courses de samedi",
            items: [{ title: "Pain" }],
          },
          "suggest_task_list_items",
        ),
        TOKEN,
      );

      expect(suggestion).toBeNull();
      expect(repo.create).not.toHaveBeenCalled();
    });

    it("ignore une complétion sans aucune ligne à ajouter", async () => {
      const repo = makeRepository();

      const suggestion = await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          {
            message: "Je complète ?",
            listId: "11111111-1111-4111-8111-111111111111",
            items: [],
          },
          "suggest_task_list_items",
        ),
        TOKEN,
      );

      expect(suggestion).toBeNull();
      expect(repo.create).not.toHaveBeenCalled();
    });

    it("traduit une reprogrammation en proposition de nouvelle échéance", async () => {
      const repo = makeRepository();
      const listId = "11111111-1111-4111-8111-111111111111";

      await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          { message: "Je décale Courses à vendredi ?", listId, dueAt: NOW },
          "suggest_task_list_due_date",
        ),
        TOKEN,
      );

      expect(repo.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "update_task_list_due_date",
          payload: { listId, dueAt: NOW },
        }),
        TOKEN,
      );
    });

    it("traduit une modification de lignes en proposition update_task_list_items", async () => {
      const repo = makeRepository();
      const listId = "11111111-1111-4111-8111-111111111111";
      const taskId = "22222222-2222-4222-8222-222222222222";

      await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          {
            message: "Je coche le pain ?",
            listId,
            items: [{ taskId, done: true }],
          },
          "suggest_update_task_items",
        ),
        TOKEN,
      );

      expect(repo.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "update_task_list_items",
          payload: { listId, items: [{ taskId, done: true }], added: [], completions: [] },
        }),
        TOKEN,
      );
    });

    it("traduit le remplacement d'une ligne par des lignes détaillées en une seule proposition", async () => {
      const repo = makeRepository();
      const listId = "11111111-1111-4111-8111-111111111111";
      const taskId = "22222222-2222-4222-8222-222222222222";

      await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          {
            message: "Je remplace Légumes par courgettes et tomates ?",
            listId,
            items: [{ taskId, remove: true }],
            added: [{ title: "Courgettes" }, { title: "Tomates" }],
            completions: [],
          },
          "suggest_update_task_items",
        ),
        TOKEN,
      );

      expect(repo.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "update_task_list_items",
          payload: {
            listId,
            items: [{ taskId, remove: true }],
            added: [{ title: "Courgettes" }, { title: "Tomates" }],
            completions: [],
          },
        }),
        TOKEN,
      );
    });

    it("pose une phrase par défaut sur une modification de lignes que le modèle n'a pas formulée", async () => {
      const repo = makeRepository();
      const listId = "11111111-1111-4111-8111-111111111111";
      const taskId = "22222222-2222-4222-8222-222222222222";

      await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          { listId, items: [{ taskId, remove: true }], added: [{ title: "Roquette" }] },
          "suggest_update_task_items",
        ),
        TOKEN,
      );

      expect(repo.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "update_task_list_items",
          message: "Je mets la liste à jour ?",
        }),
        TOKEN,
      );
    });

    it("écarte une modification qui ne touche ni n'ajoute aucune ligne", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      const repo = makeRepository();

      const captured = await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          {
            message: "Je mets la liste à jour ?",
            listId: "11111111-1111-4111-8111-111111111111",
            items: [],
            added: [],
          },
          "suggest_update_task_items",
        ),
        TOKEN,
      );

      expect(captured).toBeNull();
      expect(repo.create).not.toHaveBeenCalled();
      jest.restoreAllMocks();
    });

    it("traduit un souvenir proposé en proposition remember", async () => {
      const repo = makeRepository();

      await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          {
            message: "Je retiens que tu préfères courir le matin, c'est bon ?",
            content: "Préfère courir le matin.",
          },
          "suggest_memory",
        ),
        TOKEN,
      );

      expect(repo.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "remember",
          message: "Je retiens que tu préfères courir le matin, c'est bon ?",
          payload: { content: "Préfère courir le matin." },
        }),
        TOKEN,
      );
    });

    it("abandonne un souvenir vide plutôt que de proposer une carte sans rien à retenir", async () => {
      const repo = makeRepository();
      jest.spyOn(console, "warn").mockImplementation(() => undefined);

      const captured = await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall({ message: "Je retiens ?", content: "   " }, "suggest_memory"),
        TOKEN,
      );

      expect(captured).toBeNull();
      expect(repo.create).not.toHaveBeenCalled();
      jest.restoreAllMocks();
    });

    it("traduit un déplacement de rendez-vous en proposition update_event", async () => {
      const repo = makeRepository();
      const eventId = "22222222-2222-4222-8222-222222222222";

      await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          {
            message: "Je déplace Dentiste à jeudi 10h ?",
            eventId,
            startsAt: "2026-09-10T08:00:00.000Z",
          },
          "suggest_update_event",
        ),
        TOKEN,
      );

      expect(repo.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "update_event",
          payload: { eventId, startsAt: "2026-09-10T08:00:00.000Z" },
        }),
        TOKEN,
      );
    });

    it("abandonne un déplacement qui ne change rien", async () => {
      const repo = makeRepository();
      jest.spyOn(console, "warn").mockImplementation(() => undefined);

      const captured = await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          { message: "Je déplace ?", eventId: "22222222-2222-4222-8222-222222222222" },
          "suggest_update_event",
        ),
        TOKEN,
      );

      expect(captured).toBeNull();
      expect(repo.create).not.toHaveBeenCalled();
      jest.restoreAllMocks();
    });

    it("traduit une suppression en proposition delete_item, titre compris", async () => {
      const repo = makeRepository();
      const itemId = "33333333-3333-4333-8333-333333333333";

      await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          { message: "Je supprime Courses ?", itemType: "list", itemId, title: "Courses" },
          "suggest_delete_item",
        ),
        TOKEN,
      );

      expect(repo.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "delete_item",
          payload: { itemType: "list", itemId, title: "Courses" },
        }),
        TOKEN,
      );
    });

    it("traduit une demande de réglage en proposition update_settings", async () => {
      const repo = makeRepository();

      await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          { message: "Je passe en thème sombre ?", theme: "dark", remindByEmail: false },
          "suggest_update_settings",
        ),
        TOKEN,
      );

      expect(repo.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "update_settings",
          payload: { theme: "dark", remindByEmail: false },
        }),
        TOKEN,
      );
    });

    it("abandonne un réglage hors liste : le périmètre de l'assistant ne se change pas ainsi", async () => {
      const repo = makeRepository();
      jest.spyOn(console, "warn").mockImplementation(() => undefined);

      const captured = await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          { message: "Je coupe la lecture de l'agenda ?", scope: { readsAgenda: false } },
          "suggest_update_settings",
        ),
        TOKEN,
      );

      expect(captured).toBeNull();
      expect(repo.create).not.toHaveBeenCalled();
      jest.restoreAllMocks();
    });

    it("traduit un signalement en proposition report_bug", async () => {
      const repo = makeRepository();

      await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          {
            message: "On dirait un bug, je le signale ?",
            content: "Le bouton d'envoi reste grisé après une erreur réseau.",
          },
          "report_bug",
        ),
        TOKEN,
      );

      expect(repo.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "report_bug",
          message: "On dirait un bug, je le signale ?",
          payload: {
            category: "bug",
            content: "Le bouton d'envoi reste grisé après une erreur réseau.",
          },
        }),
        TOKEN,
      );
    });

    it("retient la catégorie d'une idée proposée depuis le canal", async () => {
      const repo = makeRepository();

      await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          {
            message: "Bonne idée, je la transmets à l'équipe ?",
            category: "idea",
            content: "Pouvoir archiver plusieurs conversations d'un coup.",
          },
          "report_bug",
        ),
        TOKEN,
      );

      expect(repo.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "report_bug",
          payload: {
            category: "idea",
            content: "Pouvoir archiver plusieurs conversations d'un coup.",
          },
        }),
        TOKEN,
      );
    });

    it("range parmi les bugs un retour dont la catégorie est inventée", async () => {
      const repo = makeRepository();

      await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          {
            message: "Je transmets ta remarque ?",
            category: "complaint",
            content: "Les réponses sont trop longues.",
          },
          "report_bug",
        ),
        TOKEN,
      );

      expect(repo.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          payload: { category: "bug", content: "Les réponses sont trop longues." },
        }),
        TOKEN,
      );
    });

    it("ignore un signalement sans description exploitable", async () => {
      const repo = makeRepository();

      const suggestion = await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          { message: "On dirait un bug, je le signale ?", content: "   " },
          "report_bug",
        ),
        TOKEN,
      );

      expect(suggestion).toBeNull();
      expect(repo.create).not.toHaveBeenCalled();
    });

    it("ignore une reprogrammation sans nouvelle échéance exploitable", async () => {
      const repo = makeRepository();

      // C'est ce que rend le correcteur du service appelant quand la date
      // proposée retombe dans le passé : le champ est retiré plutôt que gardé.
      const suggestion = await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          { message: "Je décale Courses ?", listId: "11111111-1111-4111-8111-111111111111" },
          "suggest_task_list_due_date",
        ),
        TOKEN,
      );

      expect(suggestion).toBeNull();
      expect(repo.create).not.toHaveBeenCalled();
    });

    it("ignore une proposition de todoliste sans aucune liste", async () => {
      const repo = makeRepository();

      const suggestion = await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall({ message: "Je te les organise ?", lists: [] }, "suggest_task_list"),
        TOKEN,
      );

      expect(suggestion).toBeNull();
      expect(repo.create).not.toHaveBeenCalled();
    });

    it("ignore une proposition sans dossier : il n'y aurait rien à créer", async () => {
      const repo = makeRepository();

      const suggestion = await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall({ message: "Je range ça ?", folders: [] }),
        TOKEN,
      );

      expect(suggestion).toBeNull();
      expect(repo.create).not.toHaveBeenCalled();
    });

    it("ignore une proposition sans phrase à afficher à l'utilisateur", async () => {
      const repo = makeRepository();

      const suggestion = await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall({ message: "   ", folders: [{ name: "Jardin" }] }),
        TOKEN,
      );

      expect(suggestion).toBeNull();
      expect(repo.create).not.toHaveBeenCalled();
    });

    it("ignore un sous-dossier qui porterait lui-même des enfants", async () => {
      const repo = makeRepository();

      const suggestion = await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall({
          message: "Je te crée cette arborescence ?",
          folders: [
            { name: "Maison", children: [{ name: "Jardin", children: [{ name: "Outils" }] }] },
          ],
        }),
        TOKEN,
      );

      expect(suggestion).toBeNull();
      expect(repo.create).not.toHaveBeenCalled();
    });

    it("écarte un identifiant de dossier inventé sans perdre le reste du rangement", async () => {
      const repo = makeRepository();

      await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          {
            message: "Je range ça dans Santé ?",
            existingFolderIds: ["Santé", "f8f4c0ec-6f0b-4a9a-8f0f-2f2a7b0d1c3e"],
          },
          "suggest_folders",
        ),
        TOKEN,
      );

      // Le modèle reprend parfois le nom du dossier là où la consigne demandait
      // son identifiant : perdre tout le rangement pour une ligne serait pire
      // que de la laisser de côté.
      expect(repo.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "assign_folders",
          payload: expect.objectContaining({
            existingFolderIds: ["f8f4c0ec-6f0b-4a9a-8f0f-2f2a7b0d1c3e"],
          }),
        }),
        TOKEN,
      );
    });

    it("écarte le parent d'un nouveau dossier inventé sans perdre le nouveau dossier", async () => {
      const repo = makeRepository();

      await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          {
            message: "Je te crée le sous-dossier Documents ?",
            newFolders: [{ name: "Documents", parentId: "Projet professionnel" }],
          },
          "suggest_folders",
        ),
        TOKEN,
      );

      // Le `parentId` halluciné échouerait sur la clé étrangère : le nouveau
      // dossier survit, simplement posé à la racine plutôt que perdu avec lui.
      expect(repo.create).toHaveBeenCalledWith(
        USER,
        expect.objectContaining({
          kind: "assign_folders",
          payload: expect.objectContaining({
            newFolders: [{ name: "Documents" }],
          }),
        }),
        TOKEN,
      );
    });

    it("renonce au rangement quand aucun dossier proposé n'est exploitable", async () => {
      const repo = makeRepository();

      const suggestion = await new SuggestionService(repo).capture(
        USER,
        CONVERSATION,
        makeToolCall(
          { message: "Je range ça dans Santé ?", existingFolderIds: ["Santé"] },
          "suggest_folders",
        ),
        TOKEN,
      );

      // Une carte dont l'acceptation ne rangerait rien serait pire que pas de carte.
      expect(suggestion).toBeNull();
      expect(repo.create).not.toHaveBeenCalled();
    });
  });

  describe("requirePending", () => {
    it("refuse une proposition introuvable", async () => {
      const repo = makeRepository({ findById: jest.fn().mockResolvedValue(null) });

      await expect(
        new SuggestionService(repo).requirePending("sug-1", TOKEN),
      ).rejects.toMatchObject({
        status: 404,
      });
    });

    it("refuse une proposition déjà traitée", async () => {
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeSuggestion({ status: "dismissed" })),
      });

      await expect(
        new SuggestionService(repo).requirePending("sug-1", TOKEN),
      ).rejects.toMatchObject({
        status: 409,
      });
    });
  });

  describe("markResolved", () => {
    it("marque la proposition du statut demandé", async () => {
      const repo = makeRepository();

      await new SuggestionService(repo).markResolved("sug-1", "dismissed", TOKEN);

      expect(repo.markResolved).toHaveBeenCalledWith("sug-1", "dismissed", TOKEN);
    });

    it("ne retraite pas une proposition déjà résolue", async () => {
      const repo = makeRepository({
        findById: jest.fn().mockResolvedValue(makeSuggestion({ status: "accepted" })),
      });

      await expect(
        new SuggestionService(repo).markResolved("sug-1", "dismissed", TOKEN),
      ).rejects.toMatchObject({ status: 409 });
      expect(repo.markResolved).not.toHaveBeenCalled();
    });
  });
});
