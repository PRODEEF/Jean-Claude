import type { TaskListWithTasks } from "../task/task.schema";
import { conversationTone, strongestTone } from "./conversation-tone";

const conversation = (over: { unreadCount?: number; hasPendingQuestion?: boolean } = {}) => ({
  id: "c1",
  unreadCount: 0,
  hasPendingQuestion: false,
  ...over,
});

function list(conversationId: string | null, done: boolean): TaskListWithTasks {
  return {
    conversationId,
    doneAt: done ? "2026-12-04T10:00:00.000Z" : null,
    tasks: [],
  } as unknown as TaskListWithTasks;
}

describe("strongestTone", () => {
  it("préfère ce qui attend l'utilisateur à ce qui est en cours", () => {
    expect(strongestTone(["progress", "action"])).toBe("action");
    expect(strongestTone([null, "progress"])).toBe("progress");
  });

  it("ne rend rien quand il n'y a rien à signaler", () => {
    expect(strongestTone([])).toBeNull();
    expect(strongestTone([null, null])).toBeNull();
  });
});

describe("conversationTone", () => {
  it("est bleue quand l'assistant attend une réponse", () => {
    expect(conversationTone(conversation({ hasPendingQuestion: true, unreadCount: 2 }), [])).toBe(
      "action",
    );
  });

  it("est bleue aussi pour des messages non lus : du nouveau, c'est à lire", () => {
    expect(conversationTone(conversation({ unreadCount: 1 }), [])).toBe("action");
  });

  it("est verte tant qu'une liste de la conversation a des tâches à faire", () => {
    expect(conversationTone(conversation(), [list("c1", true), list("c1", false)])).toBe(
      "progress",
    );
  });

  it("n'a pas de pastille quand toutes les listes de la conversation sont terminées", () => {
    expect(conversationTone(conversation(), [list("c1", true), list("c1", true)])).toBeNull();
  });

  it("ignore les listes nées d'une autre conversation", () => {
    expect(conversationTone(conversation(), [list("c2", false)])).toBeNull();
  });

  it("n'a pas de pastille sans aucune liste", () => {
    expect(conversationTone(conversation(), [])).toBeNull();
  });

  it("garde le bleu avant le vert", () => {
    expect(conversationTone(conversation({ unreadCount: 1 }), [list("c1", false)])).toBe("action");
  });
});
