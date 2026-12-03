import { searchCalendar, type SearchableEvent, type SearchableList } from "./calendar-search";

const NOW = new Date("2026-12-03T12:00:00.000Z");

function event(
  id: string,
  title: string,
  startsAt: string,
  notes: string | null = null,
): SearchableEvent {
  return { id, title, notes, startsAt, allDay: false };
}

function list(
  id: string,
  title: string,
  dueAt: string | null,
  tasks: string[] = [],
  extra: Partial<SearchableList> = {},
): SearchableList {
  return { id, title, dueAt, tasks: tasks.map((task) => ({ title: task })), ...extra };
}

describe("searchCalendar", () => {
  it("trouve un rendez-vous par son titre, sans tenir compte des accents ni des majuscules", () => {
    const results = searchCalendar(
      [event("e1", "Dîner chez Paul", "2026-12-03T19:00:00.000Z")],
      [],
      "DINER",
      NOW,
    );

    expect(results.map((result) => result.id)).toEqual(["e1"]);
    expect(results[0]?.kind).toBe("event");
  });

  it("trouve aussi par les notes d'un rendez-vous", () => {
    const results = searchCalendar(
      [event("e1", "Dentiste", "2026-12-05T09:00:00.000Z", "Apporter la carte vitale")],
      [],
      "vitale",
      NOW,
    );

    expect(results).toHaveLength(1);
  });

  it("trouve une liste par l'une de ses tâches, et dit laquelle", () => {
    const results = searchCalendar(
      [],
      [list("l1", "Courses", "2026-12-04T10:00:00.000Z", ["Pain", "Terreau"])],
      "terre",
      NOW,
    );

    expect(results).toEqual([
      {
        kind: "list",
        id: "l1",
        title: "Courses",
        at: "2026-12-04T10:00:00.000Z",
        allDay: false,
        hint: "Terreau",
      },
    ]);
  });

  it("ne donne pas de précision quand c'est le titre de la liste qui correspond", () => {
    const results = searchCalendar(
      [],
      [list("l1", "Courses", null, ["Courses du soir"])],
      "courses",
      NOW,
    );

    expect(results[0]?.hint).toBeNull();
  });

  it("n'affiche qu'une fois un rendez-vous porté par une liste", () => {
    const results = searchCalendar(
      [event("e1", "Kiné", "2026-12-04T14:00:00.000Z")],
      [list("l1", "Kiné", "2026-12-04T14:00:00.000Z", [], { eventId: "e1" })],
      "kiné",
      NOW,
    );

    expect(results.map((result) => result.kind)).toEqual(["list"]);
  });

  it("classe du plus proche d'aujourd'hui au plus éloigné, les listes sans date en dernier", () => {
    const results = searchCalendar(
      [
        event("loin", "Réunion", "2027-03-01T09:00:00.000Z"),
        event("passe", "Réunion", "2026-12-02T09:00:00.000Z"),
        event("demain", "Réunion", "2026-12-04T09:00:00.000Z"),
      ],
      [list("sans-date", "Réunion", null)],
      "réunion",
      NOW,
    );

    expect(results.map((result) => result.id)).toEqual(["demain", "passe", "loin", "sans-date"]);
  });

  it("ne cherche pas avec moins de deux caractères", () => {
    expect(
      searchCalendar([event("e1", "Dentiste", "2026-12-05T09:00:00.000Z")], [], "d", NOW),
    ).toEqual([]);
    expect(
      searchCalendar([event("e1", "Dentiste", "2026-12-05T09:00:00.000Z")], [], "  ", NOW),
    ).toEqual([]);
  });

  it("plafonne le nombre de résultats", () => {
    const many = Array.from({ length: 60 }, (_, i) =>
      event(`e${i}`, "Réunion", "2026-12-04T09:00:00.000Z"),
    );

    expect(searchCalendar(many, [], "réunion", NOW)).toHaveLength(30);
  });

  it("ne rend rien quand rien ne correspond", () => {
    expect(
      searchCalendar([event("e1", "Dentiste", "2026-12-05T09:00:00.000Z")], [], "plombier", NOW),
    ).toEqual([]);
  });
});
