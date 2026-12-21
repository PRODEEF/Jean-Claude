import type { CalendarEvent, ListOccurrence, Task, TaskListWithTasks } from "../index";
import {
  busyIntervalsOfDay,
  byDueDate,
  firstFreeSlot,
  calendarDayOf,
  dateOfCalendarDay,
  datedLists,
  dueOnForDay,
  eventsOfDay,
  layoutDayEvents,
  layoutDayLists,
  LIST_CHIP_MINUTES,
  listsOfDay,
  listsWithoutVisibleEvent,
  dayOfTask,
  dueForMoment,
  dueForPlace,
  dueForSlot,
  momentOf,
  momentsOfDay,
  projectOccurrences,
  dayTaskState,
  listsInPeriod,
  listsInTimeOrder,
  currentListId,
  isListDone,
  limitPastLists,
  openTaskCount,
  todoDays,
  todoSpanFor,
  earlierTodoStart,
  todoSpanDays,
  todoChunks,
} from "./planning";

/**
 * Les dates sont construites en heure locale puis converties : ces règles
 * lisent l'horloge de l'appareil, et une constante ISO en dur ferait dépendre
 * le résultat du fuseau de la machine qui joue les tests.
 */
function localIso(year: number, month: number, day: number, hours = 0, minutes = 0): string {
  return new Date(year, month - 1, day, hours, minutes).toISOString();
}

function makeList(overrides: Partial<TaskListWithTasks> = {}): TaskListWithTasks {
  return {
    id: "list-1",
    title: "Courses",
    kind: "shopping",
    dueAt: null,
    dueAllDay: null,
    endsAt: null,
    rrule: null,
    reminderMinutesBefore: null,
    doneAt: null,
    notes: null,
    eventId: null,
    conversationId: null,
    folderId: null,
    createdByAssistant: false,
    createdAt: localIso(2026, 9, 1),
    updatedAt: localIso(2026, 9, 1),
    tasks: [],
    ...overrides,
  };
}

function makeEvent(overrides: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    id: "evt-1",
    title: "Kiné",
    notes: null,
    startsAt: localIso(2026, 9, 12, 10),
    endsAt: localIso(2026, 9, 12, 11),
    allDay: false,
    rrule: null,
    reminderMinutesBefore: null,
    folderId: null,
    conversationId: null,
    createdByAssistant: false,
    createdAt: localIso(2026, 9, 1),
    updatedAt: localIso(2026, 9, 1),
    ...overrides,
  };
}

const DAY = new Date(2026, 8, 12);

describe("momentOf", () => {
  it("range l'heure selon les bornes réglées par l'utilisateur", () => {
    const bounds = { afternoonFrom: 14, eveningFrom: 21 };
    const at = (hour: number) =>
      momentOf({ dueAt: localIso(2026, 9, 12, hour), dueAllDay: false }, bounds);

    expect(at(13)).toBe("morning");
    expect(at(20)).toBe("afternoon");
    expect(at(21)).toBe("evening");
  });

  it("range dans la journée une échéance qui ne vise pas de créneau", () => {
    expect(momentOf({ dueAt: localIso(2026, 9, 12, 9), dueAllDay: true })).toBe("anytime");
  });

  it("déduit le moment de l'heure quand l'échéance vise un créneau", () => {
    expect(momentOf({ dueAt: localIso(2026, 9, 12, 9), dueAllDay: false })).toBe("morning");
    expect(momentOf({ dueAt: localIso(2026, 9, 12, 14), dueAllDay: false })).toBe("afternoon");
    expect(momentOf({ dueAt: localIso(2026, 9, 12, 19), dueAllDay: false })).toBe("evening");
  });

  it("fait commencer l'après-midi à midi pile et le soir à 19h pile", () => {
    const at = (hour: number, minute: number) =>
      momentOf({ dueAt: localIso(2026, 9, 12, hour, minute), dueAllDay: false });

    expect(at(11, 59)).toBe("morning");
    expect(at(12, 0)).toBe("afternoon");
    expect(at(18, 59)).toBe("afternoon");
    expect(at(19, 0)).toBe("evening");
  });

  it("range la fin de soirée dans le soir, sans quatrième moment", () => {
    expect(momentOf({ dueAt: localIso(2026, 9, 12, 23), dueAllDay: false })).toBe("evening");
  });

  it("annonce dans la journée une échéance à minuit, jamais le matin", () => {
    // C'est l'heure que porte une liste datée sans créneau : l'annoncer à 0h
    // laisserait croire à un rendez-vous nocturne.
    expect(momentOf({ dueAt: localIso(2026, 9, 12, 0), dueAllDay: true })).toBe("anytime");
  });

  it("ne dit rien du moment d'une liste sans échéance", () => {
    expect(momentOf({ dueAt: null, dueAllDay: null })).toBe("anytime");
  });

  it("retombe sur la journée quand le moment n'a pas été enregistré", () => {
    expect(momentOf({ dueAt: localIso(2026, 9, 12, 9), dueAllDay: null })).toBe("anytime");
  });
});

describe("dueForPlace", () => {
  const day = new Date(2026, 8, 12);
  const at = (h: number, m = 0) => localIso(2026, 9, 12, h, m);
  const current = { dueAt: at(9), dueAllDay: false };

  it("prend l'heure du moment sans voisine", () => {
    expect(dueForPlace(day, "afternoon", current, { before: null, after: null })).toEqual(
      dueForMoment(day, "afternoon", current),
    );
  });

  it("se glisse au milieu de deux listes", () => {
    expect(dueForPlace(day, "afternoon", current, { before: at(13), after: at(17) }).dueAt).toBe(
      at(15),
    );
  });

  it("passe devant la première liste, sans sortir du moment", () => {
    expect(dueForPlace(day, "afternoon", current, { before: null, after: at(14) }).dueAt).toBe(
      at(13, 45),
    );
    expect(dueForPlace(day, "afternoon", current, { before: null, after: at(12, 5) }).dueAt).toBe(
      at(12),
    );
  });

  it("passe derrière la dernière liste, sans sortir du moment", () => {
    expect(dueForPlace(day, "afternoon", current, { before: at(14), after: null }).dueAt).toBe(
      at(14, 15),
    );
    expect(dueForPlace(day, "afternoon", current, { before: at(18, 55), after: null }).dueAt).toBe(
      at(18, 59),
    );
  });

  it("prend l'heure de la voisine du dessus quand plus aucune minute ne les sépare", () => {
    expect(dueForPlace(day, "afternoon", current, { before: at(14), after: at(14, 1) }).dueAt).toBe(
      at(14),
    );
  });
});

describe("dueForMoment", () => {
  const timed = { dueAt: localIso(2026, 9, 10, 14, 30), dueAllDay: false };
  const target = new Date(2026, 8, 12);

  it("garde l'heure exacte quand la liste change de jour sans changer de moment", () => {
    expect(dueForMoment(target, "afternoon", timed)).toEqual({
      dueAt: localIso(2026, 9, 12, 14, 30),
      dueAllDay: false,
    });
  });

  it("prend l'heure par défaut du moment quand la liste change de moment", () => {
    expect(dueForMoment(target, "evening", timed)).toEqual({
      dueAt: localIso(2026, 9, 12, 20, 0),
      dueAllDay: false,
    });
    expect(dueForMoment(target, "morning", timed)).toEqual({
      dueAt: localIso(2026, 9, 12, 9, 0),
      dueAllDay: false,
    });
  });

  it("retire l'heure sur « Dans la journée »", () => {
    expect(dueForMoment(target, "anytime", timed)).toEqual({
      dueAt: localIso(2026, 9, 12),
      dueAllDay: true,
    });
  });

  it("donne une heure à une liste sans heure déposée sur un moment", () => {
    const allDay = { dueAt: localIso(2026, 9, 10), dueAllDay: true };
    expect(dueForMoment(target, "morning", allDay).dueAllDay).toBe(false);
    expect(dueForMoment(target, "morning", allDay).dueAt).toBe(localIso(2026, 9, 12, 9, 0));
  });

  it("suit les bornes de l'utilisateur pour décider si le moment change", () => {
    const bounds = { afternoonFrom: 15, eveningFrom: 21 };
    // 14h30 est le matin avec ces bornes : l'après-midi est donc un autre moment.
    expect(dueForMoment(target, "afternoon", timed, bounds).dueAt).toBe(
      localIso(2026, 9, 12, 17, 0),
    );
  });
});

describe("dueForSlot", () => {
  const target = new Date(2026, 8, 12);

  it("pose l'échéance à l'heure lâchée, arrondie au quart d'heure", () => {
    expect(dueForSlot(target, 14 * 60 + 7)).toEqual({
      dueAt: localIso(2026, 9, 12, 14, 0),
      dueAllDay: false,
    });
    expect(dueForSlot(target, 14 * 60 + 8).dueAt).toBe(localIso(2026, 9, 12, 14, 15));
  });

  it("ne sort pas de la journée", () => {
    expect(dueForSlot(target, -30).dueAt).toBe(localIso(2026, 9, 12, 0, 0));
    expect(dueForSlot(target, 24 * 60).dueAt).toBe(localIso(2026, 9, 12, 23, 45));
  });
});

describe("dayOfTask", () => {
  const list = { dueAt: localIso(2026, 9, 12, 14) };

  it("préfère le jour propre de la tâche à l'échéance de sa liste", () => {
    expect(dayOfTask(list, { dueOn: "2026-09-14" })).toBe("2026-09-14");
  });

  it("retombe sur le jour de l'échéance de la liste", () => {
    expect(dayOfTask(list, { dueOn: null })).toBe("2026-09-12");
  });

  it("n'invente pas de jour quand rien n'est daté", () => {
    expect(dayOfTask({ dueAt: null }, { dueOn: null })).toBeNull();
  });
});

describe("momentsOfDay", () => {
  it("rend matin, après-midi et soir même quand ils sont vides", () => {
    const groups = momentsOfDay(
      [makeList({ dueAt: localIso(2026, 9, 12, 9), dueAllDay: false })],
      DAY,
    );

    expect(groups.map((group) => group.moment.key)).toEqual(["morning", "afternoon", "evening"]);
    expect(groups[0]?.lists).toHaveLength(1);
    expect(groups[1]?.lists).toEqual([]);
  });

  it("n'annonce « Dans la journée » que s'il porte une liste", () => {
    const groups = momentsOfDay([makeList({ dueAt: localIso(2026, 9, 12), dueAllDay: true })], DAY);

    expect(groups.map((group) => group.moment.key)).toEqual([
      "anytime",
      "morning",
      "afternoon",
      "evening",
    ]);
    expect(groups[0]?.lists).toHaveLength(1);
  });

  it("annonce « Dans la journée » quand un rendez-vous sans heure l'occupe, même sans liste", () => {
    const groups = momentsOfDay([], DAY, undefined, new Set(["anytime"]));

    expect(groups.map((group) => group.moment.key)).toContain("anytime");
  });

  it("ordonne les listes d'un même moment de la plus tôt à la plus tard", () => {
    const groups = momentsOfDay(
      [
        makeList({ id: "b", title: "Tard", dueAt: localIso(2026, 9, 12, 11), dueAllDay: false }),
        makeList({ id: "a", title: "Tôt", dueAt: localIso(2026, 9, 12, 8), dueAllDay: false }),
      ],
      DAY,
    );

    expect(groups[0]?.lists.map((list) => list.title)).toEqual(["Tôt", "Tard"]);
  });

  it("laisse vide la trame d'un jour sans échéance", () => {
    const groups = momentsOfDay([makeList({ dueAt: localIso(2026, 9, 13, 9) })], DAY);

    expect(groups).toHaveLength(3);
    expect(groups.every((group) => group.lists.length === 0)).toBe(true);
  });
});

describe("todoDays", () => {
  const september = Array.from({ length: 30 }, (_, index) => new Date(2026, 8, index + 1));

  it("ouvre le mois en cours sur aujourd'hui", () => {
    const days = todoDays(september, new Date(2026, 8, 28, 15, 30));

    expect(days.map((day) => day.getDate())).toEqual([28, 29, 30]);
  });

  it("déroule en entier un mois qui n'est pas le mois en cours", () => {
    expect(todoDays(september, new Date(2026, 9, 2))).toHaveLength(30);
    expect(todoDays(september, new Date(2026, 7, 31))).toHaveLength(30);
  });

  it("garde le dernier jour du mois quand c'est aujourd'hui", () => {
    expect(todoDays(september, new Date(2026, 8, 30, 23, 59))).toHaveLength(1);
  });
});

describe("listsOfDay", () => {
  it("retient la liste échue ce jour-là, pas celle de la veille ni du lendemain", () => {
    const lists = [
      makeList({ id: "veille", dueAt: localIso(2026, 9, 11, 23, 59) }),
      makeList({ id: "jour", dueAt: localIso(2026, 9, 12, 0) }),
      makeList({ id: "fin", dueAt: localIso(2026, 9, 12, 23, 59) }),
      makeList({ id: "lendemain", dueAt: localIso(2026, 9, 13, 0) }),
    ];

    expect(listsOfDay(lists, DAY).map((list) => list.id)).toEqual(["jour", "fin"]);
  });

  it("ignore les listes sans échéance", () => {
    expect(listsOfDay([makeList()], DAY)).toEqual([]);
  });
});

describe("listsWithoutVisibleEvent", () => {
  it("ne redessine pas une liste que son rendez-vous représente déjà", () => {
    const lists = [makeList({ dueAt: localIso(2026, 9, 12), eventId: "evt-1" })];

    expect(listsWithoutVisibleEvent(lists, new Set(["evt-1"]))).toEqual([]);
  });

  it("montre la liste quand son rendez-vous n'est pas dans la fenêtre chargée", () => {
    // Sans ce repli elle disparaîtrait des deux lectures à la fois.
    const lists = [makeList({ dueAt: localIso(2026, 9, 12), eventId: "evt-9" })];

    expect(listsWithoutVisibleEvent(lists, new Set(["evt-1"]))).toHaveLength(1);
  });

  it("écarte les listes sans échéance, qui ne tombent aucun jour", () => {
    expect(listsWithoutVisibleEvent([makeList()], new Set())).toEqual([]);
  });
});

describe("openTaskCount", () => {
  it("ne compte que ce qui reste à faire", () => {
    const list = makeList({
      tasks: [{ ...task("a"), done: true }, task("b"), task("c")],
    });

    expect(openTaskCount(list)).toBe(2);
  });

  it("rend zéro sur une liste vide", () => {
    expect(openTaskCount(makeList())).toBe(0);
  });
});

describe("isListDone", () => {
  it("est vraie quand toutes les tâches sont cochées", () => {
    const list = makeList({
      tasks: [
        { ...task("a"), done: true },
        { ...task("b"), done: true },
      ],
    });
    expect(isListDone(list)).toBe(true);
  });

  it("est fausse dès qu'une tâche reste", () => {
    const list = makeList({ tasks: [{ ...task("a"), done: true }, task("b")] });
    expect(isListDone(list)).toBe(false);
  });

  it("est fausse sur une liste vide qu'on n'a pas cochée", () => {
    expect(isListDone(makeList())).toBe(false);
  });

  it("suit le « fait » de la liste elle-même quand elle n'a pas de tâche", () => {
    expect(isListDone(makeList({ doneAt: "2026-11-23T10:00:00.000Z" }))).toBe(true);
  });

  it("ignore son « fait » quand elle a des tâches : ce sont elles qui comptent", () => {
    const list = makeList({ doneAt: "2026-11-23T10:00:00.000Z", tasks: [task("a")] });
    expect(isListDone(list)).toBe(false);
  });
});

describe("byDueDate", () => {
  it("place la plus tôt en premier", () => {
    const tot = makeList({ dueAt: localIso(2026, 9, 12, 8) });
    const tard = makeList({ dueAt: localIso(2026, 9, 12, 18) });

    expect([tard, tot].sort(byDueDate)[0]).toBe(tot);
  });
});

describe("dueOnForDay", () => {
  it("date la tâche tapée un autre jour que celui de sa liste", () => {
    const list = makeList({ dueAt: localIso(2026, 9, 12), dueAllDay: true });

    expect(dueOnForDay(list, new Date(2026, 8, 14))).toBe("2026-09-14");
  });

  it("ne répète pas le jour que la liste porte déjà", () => {
    const list = makeList({ dueAt: localIso(2026, 9, 12, 9, 30), dueAllDay: false });

    expect(dueOnForDay(list, new Date(2026, 8, 12))).toBeNull();
  });

  it("date la tâche d'une liste sans échéance, visible par ses seules tâches", () => {
    expect(dueOnForDay(makeList(), new Date(2026, 8, 14))).toBe("2026-09-14");
  });
});

describe("projectOccurrences", () => {
  function occurrence(overrides: Partial<ListOccurrence> = {}): ListOccurrence {
    return {
      listId: "list-1",
      occurrenceAt: localIso(2026, 9, 7, 18),
      startsAt: localIso(2026, 9, 7, 18),
      endsAt: localIso(2026, 9, 7, 19),
      allDay: false,
      doneAt: null,
      doneTaskIds: [],
      ...overrides,
    };
  }

  it("fait apparaître une liste qui se répète à chacune de ses dates", () => {
    const kine = makeList({ rrule: "FREQ=WEEKLY;BYDAY=MO", dueAt: localIso(2026, 9, 7, 18) });

    const projected = projectOccurrences(
      [kine],
      [
        occurrence(),
        occurrence({
          occurrenceAt: localIso(2026, 9, 14, 18),
          startsAt: localIso(2026, 9, 14, 18),
          endsAt: localIso(2026, 9, 14, 19),
        }),
      ],
    );

    expect(projected.map((list) => list.dueAt)).toEqual([
      localIso(2026, 9, 7, 18),
      localIso(2026, 9, 14, 18),
    ]);
    expect(projected.every((list) => list.id === "list-1")).toBe(true);
  });

  it("garde sur chaque copie la clé de sa date, même déplacée", () => {
    const kine = makeList({ rrule: "FREQ=WEEKLY;BYDAY=MO", dueAt: localIso(2026, 9, 7, 18) });

    // La date du 7 a été déplacée au 8 : la clé reste celle que la série calcule.
    const [moved] = projectOccurrences(
      [kine],
      [occurrence({ startsAt: localIso(2026, 9, 8, 9), endsAt: localIso(2026, 9, 8, 10) })],
    );

    expect(moved?.dueAt).toBe(localIso(2026, 9, 8, 9));
    expect(moved?.occurrenceAt).toBe(localIso(2026, 9, 7, 18));
  });

  it("coche les sous-tâches date par date : cocher celle du lundi ne coche pas le lundi suivant", () => {
    const kine = makeList({
      rrule: "FREQ=WEEKLY;BYDAY=MO",
      dueAt: localIso(2026, 9, 7, 18),
      tasks: [
        { ...task("a"), done: false },
        { ...task("b"), done: false },
      ],
    });

    const projected = projectOccurrences(
      [kine],
      [
        occurrence({ doneTaskIds: ["a"] }),
        occurrence({
          occurrenceAt: localIso(2026, 9, 14, 18),
          startsAt: localIso(2026, 9, 14, 18),
          endsAt: localIso(2026, 9, 14, 19),
        }),
      ],
    );

    expect(projected.map((list) => list.tasks.map((item) => item.done))).toEqual([
      [true, false],
      [false, false],
    ]);
  });

  it("ne pose pas de clé de date sur une liste ponctuelle", () => {
    const once = makeList({ rrule: null, dueAt: localIso(2026, 9, 7, 18) });

    expect(projectOccurrences([once], [occurrence()])[0]?.occurrenceAt).toBeUndefined();
  });

  it("reprend la date déplacée et l'état coché de l'occurrence, pas ceux de la série", () => {
    const kine = makeList({ rrule: "FREQ=WEEKLY;BYDAY=MO", dueAt: localIso(2026, 9, 7, 18) });

    const [moved] = projectOccurrences(
      [kine],
      [
        occurrence({
          startsAt: localIso(2026, 9, 8, 9),
          endsAt: localIso(2026, 9, 8, 10),
          doneAt: localIso(2026, 9, 8, 12),
        }),
      ],
    );

    expect(moved?.dueAt).toBe(localIso(2026, 9, 8, 9));
    expect(moved?.endsAt).toBe(localIso(2026, 9, 8, 10));
    expect(moved?.doneAt).toBe(localIso(2026, 9, 8, 12));
  });

  it("laisse une liste ponctuelle telle quelle", () => {
    const once = makeList({ rrule: null, dueAt: localIso(2026, 9, 7, 18) });

    expect(projectOccurrences([once], [occurrence()])).toEqual([once]);
  });

  it("ne montre pas une série sans date dans la fenêtre, une fois les dates chargées", () => {
    const kine = makeList({ rrule: "FREQ=WEEKLY;BYDAY=MO", dueAt: localIso(2026, 9, 7, 18) });

    expect(projectOccurrences([kine], [])).toEqual([]);
  });

  it("garde la liste de base tant que les dates ne sont pas chargées", () => {
    const kine = makeList({ rrule: "FREQ=WEEKLY;BYDAY=MO", dueAt: localIso(2026, 9, 7, 18) });

    expect(projectOccurrences([kine], undefined)).toEqual([kine]);
  });
});

describe("datedLists", () => {
  it("ne garde que ce qui est daté", () => {
    expect(datedLists([makeList(), makeList({ dueAt: localIso(2026, 9, 12) })])).toHaveLength(1);
  });

  it("pose chaque tâche datée à son jour, même dans une liste sans échéance", () => {
    // Le cas remonté en usage réel : trois tâches, trois jours, une liste.
    const list = makeList({
      tasks: [
        { ...task("site"), dueOn: "2026-09-12" },
        { ...task("groupes"), dueOn: "2026-09-14" },
        { ...task("onboarding"), dueOn: "2026-09-20" },
      ],
    });

    const entries = datedLists([list]);

    expect(listsOfDay(entries, DAY).map((entry) => entry.tasks.map((t) => t.id))).toEqual([
      ["site"],
    ]);
    expect(listsOfDay(entries, new Date(2026, 8, 14))[0]?.tasks.map((t) => t.id)).toEqual([
      "groupes",
    ]);
    expect(listsOfDay(entries, new Date(2026, 8, 20))[0]?.tasks.map((t) => t.id)).toEqual([
      "onboarding",
    ]);
  });

  it("ne duplique pas la tâche datée d'une série : une entrée par jour, pas une par date de la série", () => {
    // Une série à trois dates, une tâche « Carte Vital » datée du 22 : avant, chaque copie de la
    // série ouvrait sa propre entrée au 22.
    const serie = (day: number) =>
      makeList({
        dueAt: localIso(2026, 9, day),
        rrule: "FREQ=WEEKLY",
        tasks: [{ ...task("carte"), dueOn: "2026-09-22" }],
      });

    const entries = datedLists([serie(15), serie(29), serie(30)]);

    // Le 22, la série n'a pas de date : une seule entrée, portant la tâche.
    expect(listsOfDay(entries, new Date(2026, 8, 22))).toHaveLength(1);
  });

  it("n'ouvre pas d'entrée à part le jour où la série a déjà sa date", () => {
    const serie = (day: number) =>
      makeList({
        dueAt: localIso(2026, 9, day),
        rrule: "FREQ=WEEKLY",
        tasks: [{ ...task("carte"), dueOn: "2026-09-22" }],
      });

    const entries = datedLists([serie(15), serie(22), serie(29)]);

    expect(listsOfDay(entries, new Date(2026, 8, 22))).toHaveLength(1);
  });

  it("regroupe les tâches d'une même liste dues le même jour", () => {
    const list = makeList({
      tasks: [
        { ...task("a"), dueOn: "2026-09-12" },
        { ...task("b"), dueOn: "2026-09-12" },
      ],
    });

    expect(datedLists([list])).toHaveLength(1);
  });

  it("garde l'identité de la liste, sans créneau ni heure", () => {
    const list = makeList({ eventId: "evt-1", tasks: [{ ...task("a"), dueOn: "2026-09-12" }] });

    expect(datedLists([list])[0]).toMatchObject({
      id: "list-1",
      title: "Courses",
      dueAt: localIso(2026, 9, 12),
      dueAllDay: true,
      eventId: null,
    });
  });

  it("montre la liste à son échéance, et en plus aux jours de ses tâches datées", () => {
    const list = makeList({
      dueAt: localIso(2026, 9, 20),
      dueAllDay: true,
      tasks: [task("sans-date"), { ...task("a"), dueOn: "2026-09-12" }],
    });

    const entries = datedLists([list]);

    expect(entries).toHaveLength(2);
    expect(listsOfDay(entries, new Date(2026, 8, 20))[0]).toBe(list);
  });

  it("ne dédouble pas la liste pour une tâche due le jour même de son échéance", () => {
    const list = makeList({
      dueAt: localIso(2026, 9, 12, 18),
      dueAllDay: false,
      tasks: [{ ...task("a"), dueOn: "2026-09-12" }],
    });

    expect(datedLists([list])).toEqual([list]);
  });
});

describe("jours civils", () => {
  it("lit un jour civil à minuit dans l'horloge de l'appareil", () => {
    expect(dateOfCalendarDay("2026-09-12")).toEqual(new Date(2026, 8, 12));
  });

  it("rend le jour civil d'une date sans passer par UTC", () => {
    expect(calendarDayOf(new Date(2026, 8, 5, 23, 30))).toBe("2026-09-05");
  });
});

describe("eventsOfDay", () => {
  it("garde un rendez-vous commencé la veille et qui occupe encore la journée", () => {
    const event = makeEvent({
      startsAt: localIso(2026, 9, 11, 22),
      endsAt: localIso(2026, 9, 12, 2),
    });

    expect(eventsOfDay([event], DAY)).toHaveLength(1);
  });

  it("ne fait pas déborder sur le lendemain un rappel sans heure de fin", () => {
    const event = makeEvent({ startsAt: localIso(2026, 9, 12, 9), endsAt: null });

    expect(eventsOfDay([event], DAY)).toHaveLength(1);
    expect(eventsOfDay([event], new Date(2026, 8, 13))).toHaveLength(0);
  });
});

describe("layoutDayEvents", () => {
  it("laisse toute la largeur à un rendez-vous seul", () => {
    const [box] = layoutDayEvents([makeEvent()], DAY);

    expect(box).toMatchObject({ startMinute: 600, endMinute: 660, lane: 0, laneCount: 1 });
  });

  it("partage la largeur entre deux rendez-vous qui se chevauchent", () => {
    const boxes = layoutDayEvents(
      [
        makeEvent({
          id: "a",
          startsAt: localIso(2026, 9, 12, 10),
          endsAt: localIso(2026, 9, 12, 11),
        }),
        makeEvent({
          id: "b",
          startsAt: localIso(2026, 9, 12, 10, 30),
          endsAt: localIso(2026, 9, 12, 12),
        }),
      ],
      DAY,
    );

    expect(boxes.map((box) => box.lane)).toEqual([0, 1]);
    expect(boxes.every((box) => box.laneCount === 2)).toBe(true);
  });

  it("ne rétrécit pas toute la journée pour un chevauchement du matin", () => {
    const boxes = layoutDayEvents(
      [
        makeEvent({
          id: "a",
          startsAt: localIso(2026, 9, 12, 9),
          endsAt: localIso(2026, 9, 12, 10),
        }),
        makeEvent({
          id: "b",
          startsAt: localIso(2026, 9, 12, 9, 30),
          endsAt: localIso(2026, 9, 12, 10),
        }),
        makeEvent({
          id: "c",
          startsAt: localIso(2026, 9, 12, 16),
          endsAt: localIso(2026, 9, 12, 17),
        }),
      ],
      DAY,
    );

    expect(boxes.find((box) => box.event.id === "c")?.laneCount).toBe(1);
  });

  it("sort la journée entière de la grille horaire", () => {
    expect(layoutDayEvents([makeEvent({ allDay: true, endsAt: null })], DAY)).toEqual([]);
  });

  it("ne rend jamais une fin antérieure au début", () => {
    // Fin avant le début — donnée incohérente, ou rendez-vous à cheval sur la
    // veille : sans borne, la hauteur devenait négative et les colonnes se
    // calculaient sur un intervalle à l'envers.
    const event = makeEvent({
      startsAt: localIso(2026, 9, 12, 15),
      endsAt: localIso(2026, 9, 12, 11),
    });

    const [box] = layoutDayEvents([event], DAY);
    expect(box?.endMinute).toBeGreaterThanOrEqual(box?.startMinute ?? 0);
  });
});

/**
 * Ces cas supposent le fuseau Europe/Paris, fixé pour tout le paquet par
 * `jest.global-setup.js` : une journée UTC n'a jamais 23 ni 25 heures.
 */
describe("placement un jour de changement d'heure", () => {
  it("place sur la ligne de 10h un rendez-vous de 10h le jour du passage à l'heure d'hiver", () => {
    const [box] = layoutDayEvents(
      [makeEvent({ startsAt: localIso(2026, 10, 25, 10), endsAt: localIso(2026, 10, 25, 11) })],
      new Date(2026, 9, 25),
    );

    expect(box).toMatchObject({ startMinute: 600, endMinute: 660 });
  });

  it("place sur la ligne de 10h un rendez-vous de 10h le jour du passage à l'heure d'été", () => {
    const [box] = layoutDayEvents(
      [makeEvent({ startsAt: localIso(2026, 3, 29, 10), endsAt: localIso(2026, 3, 29, 11) })],
      new Date(2026, 2, 29),
    );

    expect(box).toMatchObject({ startMinute: 600, endMinute: 660 });
  });

  it("garde dans la grille un rendez-vous de fin de soirée le jour de 25 heures", () => {
    const [box] = layoutDayEvents(
      [
        makeEvent({
          startsAt: localIso(2026, 10, 25, 23),
          endsAt: localIso(2026, 10, 25, 23, 45),
        }),
      ],
      new Date(2026, 9, 25),
    );

    expect(box).toMatchObject({ startMinute: 1380, endMinute: 1425 });
  });

  it("place une todoliste à heure précise sur la ligne de son heure", () => {
    const { timed } = layoutDayLists(
      [makeList({ dueAt: localIso(2026, 10, 25, 14), dueAllDay: false })],
      new Date(2026, 9, 25),
    );

    expect(timed[0]).toMatchObject({ startMinute: 840, endMinute: 900 });
  });
});

describe("layoutDayLists", () => {
  it("place dans la grille la liste qui vise un créneau", () => {
    const { timed, untimed } = layoutDayLists(
      [makeList({ dueAt: localIso(2026, 9, 12, 10), dueAllDay: false })],
      DAY,
    );

    expect(untimed).toEqual([]);
    // Une liste sans heure de fin tient une heure, comme dans un calendrier classique.
    expect(timed[0]).toMatchObject({ startMinute: 600, endMinute: 660 });
  });

  it("empile l'une sous l'autre des listes à la même heure, sans partager la largeur", () => {
    const { timed } = layoutDayLists(
      [
        makeList({ id: "a", dueAt: localIso(2026, 9, 12, 19), dueAllDay: false }),
        makeList({ id: "b", dueAt: localIso(2026, 9, 12, 19), dueAllDay: false }),
        makeList({ id: "c", dueAt: localIso(2026, 9, 12, 19), dueAllDay: false }),
      ],
      DAY,
    );

    expect(timed.map((box) => box.startMinute)).toEqual([
      1140,
      1140 + LIST_CHIP_MINUTES,
      1140 + 2 * LIST_CHIP_MINUTES,
    ]);
    expect(timed.every((box) => box.lane === 0 && box.laneCount === 1)).toBe(true);
  });

  it("respecte l'heure de fin d'une liste quand elle en a une", () => {
    const { timed } = layoutDayLists(
      [
        makeList({
          dueAt: localIso(2026, 9, 12, 10),
          endsAt: localIso(2026, 9, 12, 11, 30),
          dueAllDay: false,
        }),
      ],
      DAY,
    );

    expect(timed[0]).toMatchObject({ startMinute: 600, endMinute: 690 });
  });

  it("raccourcit à l'écran la liste d'avant quand la suivante commence au milieu", () => {
    // 14 h (une heure par défaut) puis 14 h 30 : la première s'arrête à 14 h 30.
    const { timed } = layoutDayLists(
      [
        makeList({ id: "a", dueAt: localIso(2026, 9, 12, 14), dueAllDay: false }),
        makeList({ id: "b", dueAt: localIso(2026, 9, 12, 14, 30), dueAllDay: false }),
      ],
      DAY,
    );

    expect(timed[0]).toMatchObject({ startMinute: 840, endMinute: 870 });
    expect(timed[1]).toMatchObject({ startMinute: 870, endMinute: 930 });
  });

  it("ne descend jamais sous la hauteur d'une pastille quand la suivante est toute proche", () => {
    const { timed } = layoutDayLists(
      [
        makeList({ id: "a", dueAt: localIso(2026, 9, 12, 14), dueAllDay: false }),
        makeList({ id: "b", dueAt: localIso(2026, 9, 12, 14, 10), dueAllDay: false }),
      ],
      DAY,
    );

    expect(timed[0]).toMatchObject({ startMinute: 840, endMinute: 840 + LIST_CHIP_MINUTES });
    expect(timed[1]?.startMinute).toBe(840 + LIST_CHIP_MINUTES);
  });

  it("ne décale pas une liste qui ne chevauche pas la précédente", () => {
    const { timed } = layoutDayLists(
      [
        makeList({ id: "a", dueAt: localIso(2026, 9, 12, 10), dueAllDay: false }),
        makeList({ id: "b", dueAt: localIso(2026, 9, 12, 15), dueAllDay: false }),
      ],
      DAY,
    );

    expect(timed.map((box) => box.startMinute)).toEqual([600, 900]);
  });

  it("laisse au bandeau la liste qui vise la journée", () => {
    const { timed, untimed } = layoutDayLists(
      [makeList({ dueAt: localIso(2026, 9, 12), dueAllDay: true })],
      DAY,
    );

    expect(timed).toEqual([]);
    expect(untimed).toHaveLength(1);
  });
});

function task(id: string): Task {
  return {
    id,
    listId: "list-1",
    title: id,
    notes: null,
    done: false,
    completedAt: null,
    parentId: null,
    dueOn: null,
    position: 0,
    gapBefore: 0,
    createdAt: localIso(2026, 9, 1),
    updatedAt: localIso(2026, 9, 1),
  };
}

describe("dayTaskState", () => {
  const dueDay = localIso(2026, 9, 12, 9);
  const withTasks = (done: boolean[]) =>
    makeList({
      dueAt: dueDay,
      dueAllDay: false,
      tasks: done.map((isDone, index) => ({ ...task(`t${index}`), done: isDone })),
    });

  it("compte les tâches restantes d'un jour", () => {
    expect(dayTaskState([withTasks([true, false, false])], DAY)).toEqual({
      open: 2,
      allDone: false,
    });
  });

  it("dit que tout est fait quand toutes les tâches du jour sont cochées", () => {
    expect(dayTaskState([withTasks([true, true])], DAY)).toEqual({ open: 0, allDone: true });
  });

  it("ne dit pas « fait » d'un jour qui n'a aucune tâche", () => {
    expect(dayTaskState([], DAY)).toEqual({ open: 0, allDone: false });
    expect(dayTaskState([withTasks([])], DAY)).toEqual({ open: 0, allDone: false });
  });

  it("garde le décompte quand une liste est finie et une autre non", () => {
    expect(dayTaskState([withTasks([true, true]), withTasks([false])], DAY)).toEqual({
      open: 1,
      allDone: false,
    });
  });
});

describe("listsInPeriod", () => {
  const now = new Date(2026, 10, 13, 15);
  const hier = makeList({ id: "hier", dueAt: localIso(2026, 11, 12, 18) });
  const ceMatin = makeList({ id: "ce-matin", dueAt: localIso(2026, 11, 13, 8) });
  const demain = makeList({ id: "demain", dueAt: localIso(2026, 11, 14, 8) });
  const sansDate = makeList({ id: "sans-date" });
  const toutes = [hier, ceMatin, demain, sansDate];

  it("garde ce qui est antérieur à aujourd'hui, pas ce qui est d'aujourd'hui", () => {
    expect(listsInPeriod(toutes, "past", now).map((list) => list.id)).toEqual(["hier"]);
  });

  it("garde les listes sans échéance", () => {
    expect(listsInPeriod(toutes, "undated", now).map((list) => list.id)).toEqual(["sans-date"]);
  });

  it("rend une liste vide quand rien ne correspond", () => {
    expect(listsInPeriod([demain], "past", now)).toEqual([]);
  });
});

describe("limitPastLists", () => {
  const now = new Date(2026, 10, 13, 15);
  const passee = (n: number) =>
    makeList({
      id: `passee-${n}`,
      dueAt: localIso(2026, 10, n, 9),
      createdAt: localIso(2026, 9, n),
    });
  const aujourdhui = makeList({ id: "aujourdhui", dueAt: localIso(2026, 11, 13, 18) });
  const futur = makeList({ id: "futur", dueAt: localIso(2026, 11, 20, 9) });
  const sansDate = makeList({ id: "sans-date" });
  const tri = (lists: ReturnType<typeof makeList>[]) => listsInTimeOrder(lists);

  it("écarte les plus anciennes du passé et garde les plus récentes", () => {
    const toutes = tri([passee(1), passee(2), passee(3), aujourdhui, futur, sansDate]);
    const { lists, hidden } = limitPastLists(toutes, now, 2);

    expect(hidden).toBe(1);
    expect(lists.map((list) => list.id)).toEqual([
      "passee-2",
      "passee-3",
      "aujourdhui",
      "futur",
      "sans-date",
    ]);
  });

  it("ne touche jamais à aujourd'hui, au futur ni aux listes sans date", () => {
    const toutes = tri([passee(1), aujourdhui, futur, sansDate]);
    const { lists } = limitPastLists(toutes, now, 0);

    expect(lists.map((list) => list.id)).toEqual(["aujourdhui", "futur", "sans-date"]);
  });

  it("ne cache rien quand le passé tient dans la tranche", () => {
    const toutes = tri([passee(1), passee(2), futur]);
    const { lists, hidden } = limitPastLists(toutes, now, 5);

    expect(hidden).toBe(0);
    expect(lists).toHaveLength(3);
  });
});

describe("listsInTimeOrder", () => {
  const dated = (id: string, month: number, day: number) =>
    makeList({ id, dueAt: localIso(2026, month, day, 9), dueAllDay: false });

  it("range les listes par date croissante, quel que soit l'ordre d'arrivée", () => {
    const sorted = listsInTimeOrder([
      dated("1-dec", 12, 1),
      dated("10-nov", 11, 10),
      dated("20-nov", 11, 20),
    ]);

    expect(sorted.map((list) => list.id)).toEqual(["10-nov", "20-nov", "1-dec"]);
  });

  it("met les listes sans date à la fin", () => {
    const sorted = listsInTimeOrder([
      makeList({ id: "sans-date" }),
      dated("20-nov", 11, 20),
      dated("10-nov", 11, 10),
    ]);

    expect(sorted.map((list) => list.id)).toEqual(["10-nov", "20-nov", "sans-date"]);
  });

  it("ne modifie pas le tableau reçu", () => {
    const input = [dated("b", 11, 20), dated("a", 11, 10)];
    listsInTimeOrder(input);

    expect(input.map((list) => list.id)).toEqual(["b", "a"]);
  });
});

describe("currentListId", () => {
  const dated = (id: string, month: number, day: number, hour = 9) =>
    makeList({ id, dueAt: localIso(2026, month, day, hour), dueAllDay: false });
  const NOW = new Date(2026, 10, 12, 15, 0);

  it("ouvre sur la prochaine liste quand les autres sont passées ou lointaines", () => {
    const sorted = listsInTimeOrder([
      dated("1-dec", 12, 1),
      dated("10-nov", 11, 10),
      dated("20-nov", 11, 20),
    ]);

    expect(currentListId(sorted, NOW)).toBe("20-nov");
  });

  it("garde une liste d'aujourd'hui même si son heure est passée", () => {
    const sorted = listsInTimeOrder([dated("10-nov", 11, 10), dated("ce-matin", 11, 12, 8)]);

    expect(currentListId(sorted, NOW)).toBe("ce-matin");
  });

  it("ouvre sur la dernière quand tout est passé", () => {
    const sorted = listsInTimeOrder([dated("5-nov", 11, 5), dated("10-nov", 11, 10)]);

    expect(currentListId(sorted, NOW)).toBe("10-nov");
  });

  it("ignore les listes sans date, et rend rien s'il n'y en a que de ce genre", () => {
    expect(currentListId(listsInTimeOrder([makeList({ id: "x" })]), NOW)).toBeNull();
    expect(currentListId([], NOW)).toBeNull();
  });
});

describe("vue Todo qui remonte le temps", () => {
  const today = new Date(2026, 10, 23, 14, 0);

  it("pose le mois en cours sur aujourd'hui, avec le mois précédent au-dessus", () => {
    const span = todoSpanFor(new Date(2026, 10, 5), today);

    expect(span.focus).toEqual(new Date(2026, 10, 23));
    expect(span.from).toEqual(new Date(2026, 9, 1));
    expect(span.toMonth).toEqual(new Date(2026, 10, 1));
  });

  it("pose un autre mois sur son premier jour", () => {
    const span = todoSpanFor(new Date(2026, 11, 14), today);

    expect(span.focus).toEqual(new Date(2026, 11, 1));
    expect(span.from).toEqual(new Date(2026, 10, 1));
  });

  it("remonte d'un mois entier à la fois", () => {
    expect(earlierTodoStart(new Date(2026, 9, 1))).toEqual(new Date(2026, 8, 1));
    expect(earlierTodoStart(new Date(2026, 0, 1))).toEqual(new Date(2025, 11, 1));
  });

  it("déroule tous les jours, du début au dernier jour du mois d'arrivée", () => {
    const days = todoSpanDays(todoSpanFor(new Date(2026, 10, 5), today));

    expect(days).toHaveLength(31 + 30);
    expect(days[0]).toEqual(new Date(2026, 9, 1));
    expect(days[days.length - 1]).toEqual(new Date(2026, 10, 30));
  });

  it("coupe les blocs à chaque mois et au jour de départ", () => {
    const span = todoSpanFor(new Date(2026, 10, 5), today);
    const chunks = todoChunks(todoSpanDays(span), span.focus);

    expect(chunks.map((chunk) => [chunk[0]?.getDate(), chunk.length])).toEqual([
      [1, 31],
      [1, 22],
      [23, 8],
    ]);
  });

  it("ne coupe pas un mois entier dont le départ est le premier jour", () => {
    const span = todoSpanFor(new Date(2026, 11, 14), today);
    const chunks = todoChunks(todoSpanDays(span), span.focus);

    expect(chunks.map((chunk) => chunk.length)).toEqual([30, 31]);
  });
});

describe("premier créneau libre", () => {
  const day = new Date(2026, 10, 23);
  const at = (hour: number, minute = 0) => new Date(2026, 10, 23, hour, minute).toISOString();
  const timed = (hour: number, endHour?: number) => ({
    dueAt: at(hour),
    dueAllDay: false,
    endsAt: endHour === undefined ? null : at(endHour),
  });

  it("prend l'heure demandée quand la journée est libre", () => {
    expect(firstFreeSlot([], 14 * 60)).toBe(14 * 60);
  });

  it("se pose après ce qui est déjà en place (exemple de Yann : pris jusqu'à 15h, on prend 16h)", () => {
    const busy = busyIntervalsOfDay(day, [timed(12), timed(13), timed(14), timed(15)], []);
    expect(firstFreeSlot(busy, 12 * 60)).toBe(16 * 60);
  });

  it("saute un créneau déjà pris plus tard et garde le premier trou", () => {
    const busy = busyIntervalsOfDay(day, [timed(12), timed(14)], []);
    expect(firstFreeSlot(busy, 12 * 60)).toBe(13 * 60);
  });

  it("compte la durée d'un élément qui a une heure de fin", () => {
    const busy = busyIntervalsOfDay(day, [timed(13, 16)], []);
    expect(firstFreeSlot(busy, 13 * 60)).toBe(16 * 60);
  });

  it("une demie heure bloque les deux heures qu'elle touche", () => {
    const busy = busyIntervalsOfDay(
      day,
      [{ dueAt: at(15, 30), dueAllDay: false, endsAt: null }],
      [],
    );
    expect(firstFreeSlot(busy, 15 * 60)).toBe(17 * 60);
  });

  it("ignore les éléments d'une journée entière et ceux des autres jours", () => {
    const busy = busyIntervalsOfDay(
      day,
      [
        { dueAt: at(9), dueAllDay: true, endsAt: null },
        { dueAt: new Date(2026, 10, 24, 9).toISOString(), dueAllDay: false, endsAt: null },
      ],
      [],
    );
    expect(busy).toEqual([]);
  });

  it("compte aussi les rendez-vous", () => {
    const busy = busyIntervalsOfDay(day, [], [{ startsAt: at(9), endsAt: at(10), allDay: false }]);
    expect(firstFreeSlot(busy, 9 * 60)).toBe(10 * 60);
  });

  it("retombe sur l'heure demandée quand tout est pris jusqu'à 22h", () => {
    const busy = Array.from({ length: 15 }, (_, i) => ({
      from: (8 + i) * 60,
      to: (9 + i) * 60,
    }));
    expect(firstFreeSlot(busy, 8 * 60)).toBe(8 * 60);
  });
});
