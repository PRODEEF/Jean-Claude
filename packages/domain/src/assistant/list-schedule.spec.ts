import { chainListStarts } from "./list-schedule";

const AT_14 = "2026-11-29T14:00:00.000Z";

describe("enchaînement des listes dans la journée", () => {
  it("fait commencer chaque liste quand la précédente finit", () => {
    const result = chainListStarts([
      { dueAt: AT_14, durationMinutes: 60 },
      { dueAt: AT_14, durationMinutes: 150 },
      { dueAt: AT_14, durationMinutes: 30 },
    ]);

    expect(result.map((list) => list.dueAt)).toEqual([
      "2026-11-29T14:00:00.000Z",
      "2026-11-29T15:00:00.000Z",
      "2026-11-29T17:30:00.000Z",
    ]);
  });

  it("prête une heure à une liste sans durée annoncée", () => {
    const result = chainListStarts([{ dueAt: AT_14 }, { dueAt: AT_14 }]);

    expect(result[1]?.dueAt).toBe("2026-11-29T15:00:00.000Z");
  });

  it("ne touche pas une liste qui a sa propre heure", () => {
    const result = chainListStarts([
      { dueAt: AT_14, durationMinutes: 60 },
      { dueAt: "2026-11-29T18:00:00.000Z", durationMinutes: 60 },
    ]);

    expect(result[1]?.dueAt).toBe("2026-11-29T18:00:00.000Z");
  });

  it("laisse sans heure les listes sans heure", () => {
    const result = chainListStarts([{ dueAt: null }, { dueAt: null }]);

    expect(result.map((list) => list.dueAt)).toEqual([null, null]);
  });

  it("rend une liste seule inchangée, et une collection vide vide", () => {
    expect(chainListStarts([{ dueAt: AT_14 }])).toEqual([{ dueAt: AT_14 }]);
    expect(chainListStarts([])).toEqual([]);
  });
});
