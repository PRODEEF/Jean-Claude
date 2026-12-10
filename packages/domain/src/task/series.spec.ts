import { atOccurrence, doneIdsAfter, isSeriesOccurrence } from "./series";

describe("isSeriesOccurrence", () => {
  it("reconnaît une date d'une série qui se répète", () => {
    expect(
      isSeriesOccurrence({ rrule: "FREQ=WEEKLY", occurrenceAt: "2026-12-07T09:00:00.000Z" }),
    ).toBe(true);
  });

  it("ne demande rien pour une liste ponctuelle", () => {
    expect(isSeriesOccurrence({ rrule: null, occurrenceAt: undefined })).toBe(false);
  });

  it("ne demande rien pour la série elle-même, qui n'est à aucune date en particulier", () => {
    expect(isSeriesOccurrence({ rrule: "FREQ=WEEKLY" })).toBe(false);
  });
});

describe("atOccurrence", () => {
  const saved = {
    id: "a",
    rrule: "FREQ=WEEKLY",
    dueAt: "2026-12-01T09:00:00.000Z",
    dueAllDay: false,
    tasks: [{ id: "t1", done: true }],
  };

  it("rend le « fait » de la date cliquée, pas celui de la série : une liste sans tâche se coche par date", () => {
    const empty = { ...saved, tasks: [], doneAt: null as string | null };
    const shown = {
      rrule: "FREQ=WEEKLY",
      dueAt: "2026-12-08T09:00:00.000Z",
      dueAllDay: false,
      occurrenceAt: "2026-12-08T09:00:00.000Z",
      doneAt: "2026-12-08T10:00:00.000Z" as string | null,
      tasks: [],
    };

    expect(atOccurrence(empty, shown).doneAt).toBe("2026-12-08T10:00:00.000Z");
    expect(atOccurrence(empty, { ...shown, doneAt: null }).doneAt).toBeNull();
  });

  it("rend à la liste enregistrée la date et l'heure de l'entrée cliquée", () => {
    const shown = {
      rrule: "FREQ=WEEKLY",
      dueAt: "2026-12-08T09:00:00.000Z",
      dueAllDay: false,
      occurrenceAt: "2026-12-08T09:00:00.000Z",
      tasks: [{ id: "t1", done: false }],
    };
    expect(atOccurrence(saved, shown)).toEqual({
      ...saved,
      tasks: [{ id: "t1", done: false }],
      dueAt: "2026-12-08T09:00:00.000Z",
      occurrenceAt: "2026-12-08T09:00:00.000Z",
    });
  });

  it("laisse intacte une liste qui n'est pas une date de série", () => {
    const shown = { rrule: null, dueAt: saved.dueAt, dueAllDay: false, tasks: saved.tasks };
    expect(atOccurrence(saved, shown)).toBe(saved);
  });
});

describe("doneIdsAfter", () => {
  const tasks = [
    { id: "a", done: true },
    { id: "b", done: false },
    { id: "c", done: false },
  ];

  it("ajoute la case cochée à celles qui l'étaient déjà", () => {
    expect(doneIdsAfter(tasks, ["b"], true)).toEqual(["a", "b"]);
  });

  it("retire la case décochée sans toucher aux autres", () => {
    expect(doneIdsAfter(tasks, ["a"], false)).toEqual([]);
  });

  it("coche toute la liste d'un geste", () => {
    expect(doneIdsAfter(tasks, ["a", "b", "c"], true)).toEqual(["a", "b", "c"]);
  });

  it("ne garde rien pour une liste sans tâche", () => {
    expect(doneIdsAfter([], ["x"], true)).toEqual([]);
  });
});
