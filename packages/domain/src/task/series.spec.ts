import { atOccurrence, isSeriesOccurrence } from "./series";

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
  };

  it("rend à la liste enregistrée la date et l'heure de l'entrée cliquée", () => {
    const shown = {
      rrule: "FREQ=WEEKLY",
      dueAt: "2026-12-08T09:00:00.000Z",
      dueAllDay: false,
      occurrenceAt: "2026-12-08T09:00:00.000Z",
    };
    expect(atOccurrence(saved, shown)).toEqual({
      ...saved,
      dueAt: "2026-12-08T09:00:00.000Z",
      occurrenceAt: "2026-12-08T09:00:00.000Z",
    });
  });

  it("laisse intacte une liste qui n'est pas une date de série", () => {
    const shown = { rrule: null, dueAt: saved.dueAt, dueAllDay: false };
    expect(atOccurrence(saved, shown)).toBe(saved);
  });
});
