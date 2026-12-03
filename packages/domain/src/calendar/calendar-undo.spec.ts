import { inverseEventPatch, movesEvent } from "./calendar-undo";

const before = {
  title: "Dentiste",
  notes: null,
  startsAt: "2026-12-05T09:00:00.000Z",
  endsAt: "2026-12-05T09:45:00.000Z",
  allDay: false,
  rrule: null,
  reminderMinutesBefore: 30,
  folderId: null,
};

describe("inverseEventPatch", () => {
  it("remet les dates d'avant quand on a déplacé le rendez-vous", () => {
    const inverse = inverseEventPatch(before, {
      startsAt: "2026-12-06T10:00:00.000Z",
      endsAt: "2026-12-06T10:45:00.000Z",
    });

    expect(inverse).toEqual({ startsAt: before.startsAt, endsAt: before.endsAt });
  });

  it("ne touche pas aux champs que le geste n'a pas changés", () => {
    const inverse = inverseEventPatch(before, { title: "Dentiste (Dr Martin)" });

    expect(inverse).toEqual({ title: "Dentiste" });
  });

  it("restitue un null : une note ou un dossier effacés reviennent vides, pas absents", () => {
    const inverse = inverseEventPatch({ ...before, notes: "Carte vitale" }, { notes: null });

    expect(inverse).toEqual({ notes: "Carte vitale" });
  });

  it("refuse d'annuler un geste sur une série récurrente", () => {
    const series = { ...before, rrule: "FREQ=WEEKLY" as const };

    expect(inverseEventPatch(series, { startsAt: "2026-12-06T10:00:00.000Z" })).toBeNull();
  });

  it("ignore les champs que le formulaire renvoie sans les avoir changés", () => {
    const inverse = inverseEventPatch(before, { ...before, title: "Dentiste (Dr Martin)" });

    expect(inverse).toEqual({ title: "Dentiste" });
  });

  it("n'a rien à défaire quand rien n'a changé", () => {
    expect(inverseEventPatch(before, { ...before })).toBeNull();
  });
});

describe("movesEvent", () => {
  it("distingue un déplacement d'un changement de titre", () => {
    expect(movesEvent({ startsAt: "2026-12-06T10:00:00.000Z" })).toBe(true);
    expect(movesEvent({ title: "Dentiste" })).toBe(false);
  });
});
