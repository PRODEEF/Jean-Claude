import type { Conversation, Message } from "@jc/domain";
import type { LlmProvider, LlmStreamChunk, LlmToolCall } from "../../core/llm/llm.port.js";
import type { IMeetingDocumentRepository } from "./meeting-document.repository.interface.js";
import { MeetingService } from "./meeting.service.js";

const USER = "user-1";
const TOKEN = "token";
const MEETING = "11111111-1111-4111-8111-111111111111";

function conversation(kind: Conversation["kind"]): Conversation {
  return {
    id: MEETING,
    kind,
    title: "Réunion",
    folderIds: [],
    archivedAt: null,
    lastMessageAt: null,
    createdAt: "2026-12-29T00:00:00.000Z",
    updatedAt: "2026-12-29T00:00:00.000Z",
    unreadCount: 0,
    hasPendingQuestion: false,
  };
}

/** Un moteur qui répond selon la consigne : une phrase par genre de document. */
function makeLlm(options: { failOn?: string; toolCall?: LlmToolCall } = {}): LlmProvider {
  return {
    name: "test",
    isSovereign: true,
    model: "test/modele",
    stream: jest.fn((request) => {
      const system = request.system ?? "";
      const kind = system.includes("très court")
        ? "court"
        : system.includes("détaillé")
          ? "detaille"
          : "actions";
      return (async function* (): AsyncGenerator<LlmStreamChunk> {
        if (options.failOn === kind) throw new Error("panne du fournisseur : contenu confidentiel");
        yield { type: "text", text: `texte ${kind}` };
        if (kind === "actions" && options.toolCall) {
          yield { type: "tool_call", toolCall: options.toolCall };
        }
      })();
    }),
  };
}

function makeDocuments(
  overrides: Partial<IMeetingDocumentRepository> = {},
): IMeetingDocumentRepository {
  return {
    findByConversation: jest.fn().mockResolvedValue([]),
    findConversationIds: jest.fn().mockResolvedValue([]),
    upsertMany: jest.fn().mockResolvedValue(undefined),
    update: jest.fn().mockResolvedValue(null),
    ...overrides,
  };
}

function makeService(
  kind: Conversation["kind"] | null = "meeting",
  llm: LlmProvider = makeLlm(),
  transcriber = jest.fn().mockResolvedValue("  Bonjour à tous.  "),
  documents: IMeetingDocumentRepository = makeDocuments(),
) {
  const appended: string[] = [];
  const capture = jest.fn().mockResolvedValue(null);
  const conversations = {
    findById: jest.fn().mockResolvedValue(kind ? conversation(kind) : null),
    appendMessage: jest.fn((_id: string, _user: string, message: { content: string }) => {
      appended.push(message.content);
      return Promise.resolve({} as Message);
    }),
  };
  return {
    service: new MeetingService(transcriber, llm, conversations, { capture }, documents),
    transcriber,
    appended,
    capture,
  };
}

describe("MeetingService.transcribeSegment", () => {
  it("rend le texte du morceau, sans les blancs autour", async () => {
    const { service, transcriber } = makeService();

    const text = await service.transcribeSegment(MEETING, new Uint8Array([1, 2, 3]), TOKEN);

    expect(text).toBe("Bonjour à tous.");
    expect(transcriber).toHaveBeenCalledWith(
      expect.objectContaining({ model: "mistral/voxtral-mini-transcribe-3.1" }),
    );
  });

  it("refuse un fil qui n'est pas une réunion ou une visio", async () => {
    await expect(
      makeService("chat").service.transcribeSegment(MEETING, new Uint8Array([1]), TOKEN),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      makeService(null).service.transcribeSegment(MEETING, new Uint8Array([1]), TOKEN),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("refuse un morceau vide ou trop gros", async () => {
    const { service } = makeService();

    await expect(service.transcribeSegment(MEETING, new Uint8Array(), TOKEN)).rejects.toMatchObject(
      { status: 400 },
    );
    await expect(
      service.transcribeSegment(MEETING, new Uint8Array(5 * 1024 * 1024), TOKEN),
    ).rejects.toMatchObject({ status: 413 });
  });

  it("ne fait pas remonter le message brut du fournisseur", async () => {
    const { service } = makeService(
      "meeting",
      makeLlm(),
      jest.fn().mockRejectedValue(new Error("contenu de la réunion cité par le fournisseur")),
    );

    await expect(
      service.transcribeSegment(MEETING, new Uint8Array([1]), TOKEN),
    ).rejects.toMatchObject({ status: 502, message: expect.not.stringContaining("contenu") });
  });
});

describe("MeetingService.transcribeSegment : cause de l'échec", () => {
  it("dit que le crédit est épuisé quand le fournisseur répond 402", async () => {
    const { service } = makeService(
      "meeting",
      makeLlm(),
      jest.fn().mockRejectedValue(Object.assign(new Error("secret"), { statusCode: 402 })),
    );

    await expect(
      service.transcribeSegment(MEETING, new Uint8Array([1]), TOKEN),
    ).rejects.toMatchObject({ status: 402, message: "Le crédit du moteur IA est épuisé." });
  });
});

describe("MeetingService.transcribeSegment : format de l'audio", () => {
  it("transmet le format déclaré par le navigateur, sans ses paramètres de codec", async () => {
    const { service, transcriber } = makeService();

    await service.transcribeSegment(MEETING, new Uint8Array([1]), TOKEN, "audio/webm;codecs=opus");

    expect(transcriber).toHaveBeenCalledWith(expect.objectContaining({ mediaType: "audio/webm" }));
  });

  it("suppose du WebM quand aucun format n'est déclaré", async () => {
    const { service, transcriber } = makeService();

    await service.transcribeSegment(MEETING, new Uint8Array([1]), TOKEN, "");

    expect(transcriber).toHaveBeenCalledWith(expect.objectContaining({ mediaType: "audio/webm" }));
  });
});

describe("MeetingService.transcribeSegment : panne sans cause connue", () => {
  it("nomme la classe d'erreur et le statut, jamais le message du fournisseur", async () => {
    class GatewayInternalServerError extends Error {
      override name = "GatewayInternalServerError";
      statusCode = 500;
    }
    const { service } = makeService(
      "meeting",
      makeLlm(),
      jest.fn().mockRejectedValue(new GatewayInternalServerError("contenu secret")),
    );

    await expect(
      service.transcribeSegment(MEETING, new Uint8Array([1]), TOKEN),
    ).rejects.toMatchObject({
      status: 502,
      message: expect.stringContaining("GatewayInternalServerError, code 500"),
    });
  });
});

describe("MeetingService.transcribeSegment : accès refusé", () => {
  it("rapporte le message et la règle d'un refus 403 du Gateway", async () => {
    class GatewayForbiddenError extends Error {
      override name = "GatewayForbiddenError";
      statusCode = 403;
      ruleId = "rule_abc";
    }
    const { service } = makeService(
      "meeting",
      makeLlm(),
      jest.fn().mockRejectedValue(new GatewayForbiddenError("Blocked before routing")),
    );

    await expect(
      service.transcribeSegment(MEETING, new Uint8Array([1]), TOKEN),
    ).rejects.toMatchObject({
      status: 502,
      message: expect.stringContaining("règle rule_abc"),
    });
  });

  it("ne cite pas le message d'un 403 qui ne vient pas du Gateway", async () => {
    const { service } = makeService(
      "meeting",
      makeLlm(),
      jest.fn().mockRejectedValue(Object.assign(new Error("contenu secret"), { statusCode: 403 })),
    );

    await expect(
      service.transcribeSegment(MEETING, new Uint8Array([1]), TOKEN),
    ).rejects.toMatchObject({ status: 502, message: expect.not.stringContaining("secret") });
  });
});

describe("MeetingService : documents modifiables", () => {
  it("enregistre les quatre textes sous la réunion, par type", async () => {
    const documents = makeDocuments();
    const { service } = makeService("meeting", makeLlm(), undefined, documents);

    await service.produceDocuments(USER, MEETING, "Le transcript.", "Europe/Paris", TOKEN);

    expect(documents.upsertMany).toHaveBeenCalledWith(
      USER,
      MEETING,
      [
        { kind: "short", content: "texte court" },
        { kind: "detailed", content: "texte detaille" },
        { kind: "actions", content: "texte actions" },
        { kind: "transcript", content: "Le transcript." },
      ],
      TOKEN,
    );
  });

  it("n'empêche pas la conversation de recevoir ses documents si leur enregistrement échoue", async () => {
    const documents = makeDocuments({
      upsertMany: jest.fn().mockRejectedValue(new Error("table absente")),
    });
    const { service, appended } = makeService("meeting", makeLlm(), undefined, documents);

    await service.produceDocuments(USER, MEETING, "Le transcript.", "Europe/Paris", TOKEN);

    expect(appended).toHaveLength(4);
  });

  it("enregistre le texte corrigé par l'utilisateur", async () => {
    const saved = {
      conversationId: MEETING,
      kind: "short" as const,
      content: "Corrigé",
      updatedAt: "2026-12-29T12:00:00.000Z",
    };
    const documents = makeDocuments({ update: jest.fn().mockResolvedValue(saved) });
    const { service } = makeService("meeting", makeLlm(), undefined, documents);

    await expect(service.updateDocument(MEETING, "short", "Corrigé", TOKEN)).resolves.toEqual(
      saved,
    );
    expect(documents.update).toHaveBeenCalledWith(MEETING, "short", "Corrigé", TOKEN);
  });

  it("refuse de corriger un document qui n'existe pas", async () => {
    const { service } = makeService();

    await expect(service.updateDocument(MEETING, "short", "x", TOKEN)).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe("MeetingService.produceDocuments", () => {
  const TODO: LlmToolCall = { id: "c1", name: "suggest_task_list", input: { lists: [] } };

  it("écrit les quatre documents dans l'ordre, le transcript en dernier", async () => {
    const { service, appended } = makeService();

    await service.produceDocuments(USER, MEETING, "Le transcript.", "Europe/Paris", TOKEN);

    expect(appended).toEqual([
      "## Résumé court\n\ntexte court",
      "## Résumé détaillé\n\ntexte detaille",
      "## Actions à mener\n\ntexte actions",
      "## Transcript complet\n\nLe transcript.",
    ]);
  });

  it("propose la todoliste des actions comme une carte à valider", async () => {
    const { service, capture } = makeService("meeting", makeLlm({ toolCall: TODO }));

    await service.produceDocuments(USER, MEETING, "Le transcript.", "Europe/Paris", TOKEN);

    expect(capture).toHaveBeenCalledWith(USER, MEETING, TODO, TOKEN);
  });

  it("dit qu'un document n'a pas pu s'écrire plutôt que de l'omettre, sans citer la panne", async () => {
    const { service, appended } = makeService("meeting", makeLlm({ failOn: "detaille" }));

    await service.produceDocuments(USER, MEETING, "Le transcript.", "Europe/Paris", TOKEN);

    expect(appended).toHaveLength(4);
    expect(appended[1]).toContain("Ce document n'a pas pu être rédigé");
    expect(appended[1]).not.toContain("confidentiel");
  });

  it("refuse une transcription vide et un fil qui n'est pas une réunion", async () => {
    await expect(
      makeService().service.produceDocuments(USER, MEETING, "   ", "Europe/Paris", TOKEN),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      makeService("chat").service.produceDocuments(USER, MEETING, "Texte", "Europe/Paris", TOKEN),
    ).rejects.toMatchObject({ status: 404 });
  });
});
