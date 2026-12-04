import type { ListOccurrence } from "./task.schema";
import { listCachePatch, withOccurrenceDone, withOccurrenceDoneTasks } from "./list-cache";

const NOW = "2026-12-04T15:00:00.000Z";

describe("listCachePatch", () => {
  it("traduit « fait » en date de fin, la seule chose que l'écran lit", () => {
    expect(listCachePatch({ done: true }, NOW)).toEqual({ doneAt: NOW });
  });

  it("efface la date de fin quand on décoche", () => {
    expect(listCachePatch({ done: false }, NOW)).toEqual({ doneAt: null });
  });

  it("laisse les autres champs tels quels et n'invente pas de date sans geste de cocher", () => {
    expect(listCachePatch({ title: "Courses" }, NOW)).toEqual({ title: "Courses" });
  });
});

describe("withOccurrenceDone", () => {
  const occurrence = (occurrenceAt: string): ListOccurrence => ({
    listId: "l1",
    occurrenceAt,
    startsAt: occurrenceAt,
    endsAt: null,
    allDay: false,
    doneAt: null,
    doneTaskIds: [],
  });
  const series = [occurrence("2026-12-04T11:00:00.000Z"), occurrence("2026-12-05T11:00:00.000Z")];

  it("ne coche que la date visée de la série", () => {
    const next = withOccurrenceDone(series, "l1", "2026-12-04T11:00:00.000Z", true, NOW);

    expect(next.map((item) => item.doneAt)).toEqual([NOW, null]);
  });

  it("ignore une autre liste portant la même date", () => {
    const other = [{ ...occurrence("2026-12-04T11:00:00.000Z"), listId: "l2" }];

    expect(
      withOccurrenceDone(other, "l1", "2026-12-04T11:00:00.000Z", true, NOW)[0]?.doneAt,
    ).toBeNull();
  });

  it("ne modifie pas le tableau d'origine", () => {
    withOccurrenceDone(series, "l1", "2026-12-04T11:00:00.000Z", true, NOW);

    expect(series[0]?.doneAt).toBeNull();
  });
});

describe("withOccurrenceDoneTasks", () => {
  const occurrence = (occurrenceAt: string): ListOccurrence => ({
    listId: "l1",
    occurrenceAt,
    startsAt: occurrenceAt,
    endsAt: null,
    allDay: false,
    doneAt: null,
    doneTaskIds: [],
  });
  const series = [occurrence("2026-12-07T09:00:00.000Z"), occurrence("2026-12-14T09:00:00.000Z")];

  it("ne coche les sous-tâches que de la date visée", () => {
    const next = withOccurrenceDoneTasks(series, "l1", "2026-12-07T09:00:00.000Z", ["t1"]);

    expect(next.map((item) => item.doneTaskIds)).toEqual([["t1"], []]);
  });

  it("ne modifie pas le tableau d'origine", () => {
    withOccurrenceDoneTasks(series, "l1", "2026-12-07T09:00:00.000Z", ["t1"]);

    expect(series[0]?.doneTaskIds).toEqual([]);
  });
});
