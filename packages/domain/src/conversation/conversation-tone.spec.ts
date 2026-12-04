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
  it("préfère ce qui attend une réponse à ce qui est nouveau, puis à ce qui est fait", () => {
    expect(strongestTone(["done", "new", "action"])).toBe("action");
    expect(strongestTone(["done", "new"])).toBe("new");
    expect(strongestTone([null, "done"])).toBe("done");
  });

  it("ne rend rien quand il n'y a rien à signaler", () => {
    expect(strongestTone([])).toBeNull();
    expect(strongestTone([null, null])).toBeNull();
  });
});

describe("conversationTone", () => {
  it("est bleue quand l'assistant attend une réponse, même s'il y a aussi du nouveau", () => {
    expect(conversationTone(conversation({ hasPendingQuestion: true, unreadCount: 2 }), [])).toBe(
      "action",
    );
  });

  it("est orange pour des messages non lus", () => {
    expect(conversationTone(conversation({ unreadCount: 1 }), [])).toBe("new");
  });

  it("est verte quand toutes les listes de la conversation sont terminées", () => {
    expect(conversationTone(conversation(), [list("c1", true), list("c1", true)])).toBe("done");
  });

  it("n'est pas verte tant qu'une liste de la conversation reste ouverte", () => {
    expect(conversationTone(conversation(), [list("c1", true), list("c1", false)])).toBeNull();
  });

  it("ignore les listes nées d'une autre conversation", () => {
    expect(conversationTone(conversation(), [list("c2", true)])).toBeNull();
  });

  it("n'est pas verte sans aucune liste", () => {
    expect(conversationTone(conversation(), [])).toBeNull();
  });

  it("garde le nouveau avant le fait", () => {
    expect(conversationTone(conversation({ unreadCount: 1 }), [list("c1", true)])).toBe("new");
  });
});
