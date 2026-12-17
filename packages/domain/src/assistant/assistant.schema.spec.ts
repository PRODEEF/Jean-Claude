import {
  addTaskListItemsPayloadSchema,
  createEventsPayloadSchema,
  createRecurringEventPayloadSchema,
  createTaskListsPayloadSchema,
} from "./assistant.schema";

const LONG =
  "THUNDERBIRD : Paramétrages des dossiers entre ROUNDCUBE / THUNDERBIRD et OUTLOOK, demander à Claude pourquoi l'existence de ce dossier n'émane pas d'OUTLOOK";

describe("listes proposées sans ligne", () => {
  it("accepte une liste « tâche » qui n'a que son titre", () => {
    const parsed = createTaskListsPayloadSchema.safeParse({
      lists: [{ title: "test", kind: "todo", dueAt: "2026-12-18T09:00:00.000Z" }],
    });

    expect(parsed.success).toBe(true);
    expect(parsed.success ? parsed.data.lists[0]?.items : null).toEqual([]);
  });

  it("accepte une liste « tâche » dont les lignes sont un tableau vide", () => {
    const parsed = createTaskListsPayloadSchema.safeParse({
      lists: [{ title: "test", kind: "todo", items: [] }],
    });

    expect(parsed.success).toBe(true);
  });

  it("refuse toujours une liste d'achats sans ligne", () => {
    const parsed = createTaskListsPayloadSchema.safeParse({
      lists: [{ title: "Courses", kind: "shopping", items: [] }],
    });

    expect(parsed.success).toBe(false);
  });
});

describe("titres venus du modèle", () => {
  it("raccourcit une sous-tâche trop longue au lieu de rejeter la proposition", () => {
    const parsed = createTaskListsPayloadSchema.safeParse({
      lists: [
        {
          title: "PRO MAIL - DEAD LINE MICROSOFT DEC 2026",
          kind: "todo",
          items: [{ title: "Court" }, { title: LONG }],
        },
      ],
    });

    expect(parsed.success).toBe(true);
    const items = parsed.success ? (parsed.data.lists[0]?.items ?? []) : [];
    expect(items[0]?.title).toBe("Court");
    expect(items[1]?.title.length).toBeLessThanOrEqual(120);
    expect(items[1]?.title.endsWith("…")).toBe(true);
  });

  it("coupe à un mot quand c'est possible", () => {
    const parsed = createTaskListsPayloadSchema.safeParse({
      lists: [{ title: "Liste", kind: "todo", items: [{ title: LONG }] }],
    });

    const title = parsed.success ? (parsed.data.lists[0]?.items[0]?.title ?? "") : "";
    expect(LONG.startsWith(title.slice(0, -1))).toBe(true);
    expect(title.slice(0, -1).endsWith(" ")).toBe(false);
    expect(LONG[title.length - 1] === " " || title.length > 60).toBe(true);
  });

  it("garde le texte entier d'une ligne trop longue dans sa note", () => {
    const parsed = createTaskListsPayloadSchema.safeParse({
      lists: [{ title: "Liste", kind: "todo", items: [{ title: "Court" }, { title: LONG }] }],
    });

    const items = parsed.success ? (parsed.data.lists[0]?.items ?? []) : [];
    expect(items[0]?.notes).toBeUndefined();
    expect(items[1]?.notes).toBe(LONG);
    expect(items[1]?.title.endsWith("…")).toBe(true);
  });

  it("laisse la note posée par le modèle plutôt que de la remplacer par le titre", () => {
    const parsed = createTaskListsPayloadSchema.safeParse({
      lists: [{ title: "Liste", kind: "todo", items: [{ title: LONG, notes: "Voir Paul" }] }],
    });

    expect(parsed.success && parsed.data.lists[0]?.items[0]?.notes).toBe("Voir Paul");
  });

  it("garde aussi le texte entier quand on complète une liste existante", () => {
    const parsed = addTaskListItemsPayloadSchema.safeParse({
      listId: "00000000-0000-4000-8000-000000000001",
      items: [{ title: LONG }],
    });

    expect(parsed.success && parsed.data.items[0]?.notes).toBe(LONG);
  });

  it("laisse un titre de moins de 120 caractères tel quel", () => {
    const parsed = createEventsPayloadSchema.safeParse({
      events: [{ title: "Dentiste", startsAt: "2026-11-27T14:00:00.000Z" }],
    });

    expect(parsed.success && parsed.data.events[0]?.title).toBe("Dentiste");
  });

  it("raccourcit aussi les sous-tâches d'une série", () => {
    const parsed = createRecurringEventPayloadSchema.safeParse({
      title: "PRODEEF",
      startsAt: "2026-11-27T12:00:00.000Z",
      rrule: "FREQ=DAILY",
      items: [LONG],
    });

    expect(parsed.success).toBe(true);
  });

  it("rejette toujours un titre vide", () => {
    const parsed = createEventsPayloadSchema.safeParse({
      events: [{ title: "   ", startsAt: "2026-11-27T14:00:00.000Z" }],
    });

    expect(parsed.success).toBe(false);
  });
});

describe("liste proposée très longue", () => {
  const list = (count: number) => ({
    lists: [
      {
        title: "PERSO",
        kind: "todo",
        items: Array.from({ length: count }, (_, i) => ({ title: `Tâche ${i + 1}` })),
      },
    ],
  });

  it("accepte une liste de 46 tâches, comme celle collée par Yann", () => {
    expect(createTaskListsPayloadSchema.safeParse(list(46)).success).toBe(true);
  });

  it("refuse toujours une liste démesurée", () => {
    expect(createTaskListsPayloadSchema.safeParse(list(101)).success).toBe(false);
  });
});
