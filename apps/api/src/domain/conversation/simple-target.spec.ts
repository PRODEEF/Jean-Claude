import {
  parseCheckOrder,
  parseTargetOrder,
  resolveCheckRequest,
  type Target,
} from "./simple-target.js";

const TZ = "Europe/Paris";
// Jeudi 17 décembre 2026, 16 h 35 à Paris (15 h 35 UTC).
const NOW = new Date("2026-12-17T15:35:00.000Z");

function target(overrides: Partial<Target> & Pick<Target, "id" | "title">): Target {
  return {
    type: "list",
    startsAt: null,
    endsAt: null,
    series: false,
    done: false,
    tasks: [],
    ...overrides,
  };
}

/** Heure murale de Paris d'un instant, « AAAA-MM-JJ hh:mm ». */
function paris(iso: string): string {
  return new Date(iso).toLocaleString("sv-SE", { timeZone: TZ, hour12: false }).slice(0, 16);
}

const TEST = target({ id: "list-test", title: "TEST", startsAt: "2026-12-18T09:00:00.000Z" });
const DENTIST = target({
  id: "event-dentiste",
  title: "Dentiste",
  type: "event",
  startsAt: "2026-12-24T14:00:00.000Z",
  endsAt: "2026-12-24T15:00:00.000Z",
});

describe("parseTargetOrder — supprimer", () => {
  it("désigne la tâche par son nom : « supprime la tâche test »", () => {
    const order = parseTargetOrder("supprime la tâche test", NOW, TZ, [TEST, DENTIST], null);

    expect(order).toMatchObject({ type: "delete", target: { id: "list-test" } });
    expect(order?.message).toBe("Je supprime « TEST » de demain à 10h00.");
  });

  it("désigne un rendez-vous : « annule le rendez-vous dentiste »", () => {
    const order = parseTargetOrder(
      "annule le rendez-vous dentiste",
      NOW,
      TZ,
      [TEST, DENTIST],
      null,
    );

    expect(order).toMatchObject({ type: "delete", target: { id: "event-dentiste" } });
  });

  it("« supprime-la » vise la dernière chose dont on a parlé dans le fil", () => {
    const order = parseTargetOrder("tu peux la supprimer", NOW, TZ, [TEST, DENTIST], "TEST");
    const short = parseTargetOrder("supprime-la", NOW, TZ, [TEST, DENTIST], "TEST");

    // La phrase de Yann, 17 décembre : « tu peux la supprimer ».
    expect(order).toMatchObject({ type: "delete", target: { id: "list-test" } });
    expect(short).toMatchObject({ type: "delete", target: { id: "list-test" } });
  });

  it("retient la plus proche à venir quand deux choses portent le même nom", () => {
    const later = target({ id: "later", title: "TEST", startsAt: "2026-12-20T09:00:00.000Z" });
    const order = parseTargetOrder("supprime la tâche test", NOW, TZ, [later, TEST], null);

    expect(order).toMatchObject({ target: { id: "list-test" } });
  });

  it("rend la main au modèle : cible introuvable, série, pluriel, pronom sans repère", () => {
    const series = target({ id: "serie", title: "Kiné", series: true, startsAt: TEST.startsAt });
    expect(parseTargetOrder("supprime la tâche inconnue", NOW, TZ, [TEST], null)).toBeNull();
    expect(parseTargetOrder("supprime la tâche kiné", NOW, TZ, [series], null)).toBeNull();
    expect(parseTargetOrder("supprime toutes les tâches", NOW, TZ, [TEST], null)).toBeNull();
    expect(parseTargetOrder("supprime-la", NOW, TZ, [TEST], null)).toBeNull();
  });
});

describe("parseTargetOrder — déplacer", () => {
  it("« décale la tâche test à demain 11h »", () => {
    const order = parseTargetOrder("décale la tâche test à demain 11h", NOW, TZ, [TEST], null);

    expect(order?.type).toBe("move");
    if (order?.type !== "move") return;
    expect(paris(order.startsAt)).toBe("2026-12-18 11:00");
    expect(order.message).toBe("Je décale « TEST » à demain à 11h00.");
  });

  it("« décale-la à demain 11h » vise la dernière chose du fil", () => {
    const order = parseTargetOrder("décale-la à demain 11h", NOW, TZ, [TEST], "TEST");

    expect(order).toMatchObject({ type: "move", target: { id: "list-test" } });
  });

  it("un jour sans heure garde l'heure de la cible", () => {
    const order = parseTargetOrder("déplace la tâche test à samedi", NOW, TZ, [TEST], null);

    expect(order?.type === "move" && paris(order.startsAt)).toBe("2026-12-19 10:00");
  });

  it("un rendez-vous garde sa durée", () => {
    const order = parseTargetOrder(
      "décale le rendez-vous dentiste à vendredi 9h",
      NOW,
      TZ,
      [DENTIST],
      null,
    );

    expect(order?.type).toBe("move");
    if (order?.type !== "move") return;
    expect(paris(order.startsAt)).toBe("2026-12-18 09:00");
    expect(order.endsAt && paris(order.endsAt)).toBe("2026-12-18 10:00");
  });

  it("sans moment dit, rend la main au modèle", () => {
    expect(parseTargetOrder("décale la tâche test", NOW, TZ, [TEST], null)).toBeNull();
  });
});

describe("parseCheckOrder", () => {
  const PAST = target({ id: "past", title: "Passée", startsAt: "2026-12-17T08:00:00.000Z" });
  const PAST_LINES = target({
    id: "lines",
    title: "Ménage",
    startsAt: "2026-12-17T10:00:00.000Z",
    tasks: [
      { id: "t1", title: "Sol", done: false },
      { id: "t2", title: "Vitres", done: true },
    ],
  });
  const DONE = target({
    id: "done",
    title: "Déjà",
    startsAt: "2026-12-17T07:00:00.000Z",
    done: true,
  });

  it("« coche tout ce qui était à faire avant maintenant » : UNE carte, calculée par le serveur", () => {
    const order = parseCheckOrder("coche tout ce qui était à faire avant maintenant", NOW, TZ, [
      PAST,
      PAST_LINES,
      DONE,
      TEST,
    ]);

    expect(order?.type).toBe("check");
    if (order?.type !== "check") return;
    // Ni la liste déjà cochée, ni celle de demain, ni la ligne déjà faite.
    expect(order.lists).toEqual([
      { listId: "past", title: "Passée", taskIds: [], wholeList: true },
      { listId: "lines", title: "Ménage", taskIds: ["t1"], wholeList: false },
    ]);
  });

  it("« j'ai fait test » coche la liste qui porte ce nom", () => {
    const order = parseCheckOrder("j'ai fait test", NOW, TZ, [TEST]);

    expect(order).toMatchObject({
      type: "check",
      lists: [{ listId: "list-test", wholeList: true }],
    });
  });

  it("« j'ai fait sol » coche la ligne de ce nom", () => {
    const order = parseCheckOrder("j'ai fait sol", NOW, TZ, [PAST_LINES]);

    expect(order).toMatchObject({
      lists: [{ listId: "lines", taskIds: ["t1"], wholeList: false }],
    });
  });

  it("rend la main au modèle : rien à cocher, nom inconnu", () => {
    expect(
      parseCheckOrder("coche tout ce qui était à faire avant maintenant", NOW, TZ, [TEST]),
    ).toBeNull();
    expect(parseCheckOrder("j'ai fait inconnu", NOW, TZ, [TEST])).toBeNull();
  });
});

describe("parseCheckOrder — un moment de la journée ou un bloc", () => {
  // NOW : jeudi 17 décembre 2026, 16 h 35 à Paris.
  const morning = target({
    id: "matin",
    title: "PRODEEF",
    startsAt: "2026-12-17T08:00:00.000Z", // 9 h à Paris
    tasks: [{ id: "t1", title: "SCRAPP", done: false }],
  });
  const lateMorning = target({
    id: "matin-2",
    title: "PERSO",
    startsAt: "2026-12-17T10:30:00.000Z", // 11 h 30
    tasks: [{ id: "t2", title: "Appeler", done: false }],
  });
  const afternoon = target({ id: "aprem", title: "SPORT", startsAt: "2026-12-17T13:00:00.000Z" }); // 14 h
  const allDay = target({
    id: "journee",
    title: "SARAH OFF",
    startsAt: "2026-12-16T23:00:00.000Z",
  }); // minuit 17
  const yesterday = target({ id: "hier", title: "HIER", startsAt: "2026-12-16T09:00:00.000Z" });
  const all = [morning, lateMorning, afternoon, allDay, yesterday];

  it("« coche toutes les tâches de ce matin » coche ce qui est du matin, sans toucher au reste", () => {
    const order = parseCheckOrder("coche toutes les tâches de ce matin", NOW, TZ, all);

    expect(order).toMatchObject({ type: "check" });
    expect(order?.type === "check" ? order.lists.map((entry) => entry.listId) : []).toEqual([
      "matin",
      "matin-2",
    ]);
    expect(order?.message).toBe("Je coche les 2 choses de ce matin.");
  });

  it("l'après-midi ne reprend ni le matin ni la liste « Dans la journée »", () => {
    const order = parseCheckOrder("coche toutes les tâches de cet après-midi", NOW, TZ, all);

    expect(order?.type === "check" ? order.lists.map((entry) => entry.listId) : []).toEqual([
      "aprem",
    ]);
    expect(order?.message).toBe("Je coche la chose de cet après-midi.");
  });

  it("« d'aujourd'hui » prend tout le jour, la liste « Dans la journée » comprise, pas hier", () => {
    const order = parseCheckOrder("coche toutes les tâches d'aujourd'hui", NOW, TZ, all);

    expect(order?.type === "check" ? order.lists.map((entry) => entry.listId) : []).toEqual([
      "matin",
      "matin-2",
      "aprem",
      "journee",
    ]);
  });

  it("lit une phrase libre : « j'ai fait tout ce qui était à faire ce matin, tu peux le cocher merci ? »", () => {
    const order = parseCheckOrder(
      "j'ai fait tout ce qui etait à faire ce matin tu peux le cocher merci ?",
      NOW,
      TZ,
      all,
    );

    expect(order?.type === "check" ? order.lists.map((entry) => entry.listId) : []).toEqual([
      "matin",
      "matin-2",
    ]);
  });

  it("ne prend pas pour un cochage une phrase qui porte un autre ordre ou le futur", () => {
    for (const text of [
      "ajoute une tâche pour ce matin, tout est fait",
      "tout ce que j'ai fait ce matin, note-le",
      "coche tout ce qui est à faire demain matin",
      "décale tout ce qui est à faire ce matin",
    ]) {
      expect(parseCheckOrder(text, NOW, TZ, all)).toBeNull();
    }
  });

  it("« d'hier » vise la veille", () => {
    const order = parseCheckOrder("coche tout d'hier", NOW, TZ, all);

    expect(order?.type === "check" ? order.lists.map((entry) => entry.listId) : []).toEqual([
      "hier",
    ]);
  });

  it("rend la main au modèle quand le moment ne contient rien à cocher", () => {
    expect(parseCheckOrder("coche toutes les tâches de ce soir", NOW, TZ, all)).toBeNull();
  });

  it("n'inclut pas une liste déjà faite ni une série", () => {
    const done = target({ ...morning, id: "fait", done: true });
    const series = target({ ...lateMorning, id: "serie", series: true });

    expect(
      parseCheckOrder("coche toutes les tâches de ce matin", NOW, TZ, [done, series]),
    ).toBeNull();
  });

  it("« coche toutes les tâches du bloc PRODEEF » coche ce qui reste dans la liste de ce nom", () => {
    const order = parseCheckOrder("coche toutes les tâches du bloc PRODEEF", NOW, TZ, all);

    expect(order).toMatchObject({
      type: "check",
      lists: [{ listId: "matin", taskIds: ["t1"], wholeList: false }],
    });
    expect(order?.message).toBe("Je coche ce qui reste dans « PRODEEF ».");
  });

  it("ne confond pas un bloc inconnu avec un autre : le modèle reprend", () => {
    expect(
      parseCheckOrder("coche toutes les tâches de la liste INCONNUE", NOW, TZ, all),
    ).toBeNull();
  });
});

describe("parseCheckOrder : phrases libres", () => {
  const MORNING = target({
    id: "morning",
    title: "PRODEEF",
    startsAt: "2026-12-17T08:00:00.000Z",
    tasks: [{ id: "t1", title: "Scrapp", done: false }],
  });

  it("lit la phrase de Yann malgré ses fautes : « oexu tu me cocher toute les taches de ce matin merci »", () => {
    const order = parseCheckOrder("oexu tu me cocher toute les taches de ce matin merci", NOW, TZ, [
      MORNING,
    ]);

    expect(order).toMatchObject({ type: "check", lists: [{ listId: "morning" }] });
  });

  it("lit « coche mes tâches de ce matin », la phrase que /aide propose", () => {
    const order = parseCheckOrder("coche mes tâches de ce matin", NOW, TZ, [MORNING]);

    expect(order).toMatchObject({ type: "check", lists: [{ listId: "morning" }] });
  });

  it("ne coche pas quand la phrase parle d'un autre ordre", () => {
    expect(
      parseCheckOrder("ajoute mes tâches de ce matin à demain", NOW, TZ, [MORNING]),
    ).toBeNull();
  });
});

describe("resolveCheckRequest : ce que le modèle demande de cocher", () => {
  const BLOCK = target({
    id: "block",
    title: "PRODEEF",
    startsAt: "2026-12-17T08:00:00.000Z",
    tasks: [
      { id: "t1", title: "Scrapp", done: false },
      { id: "t2", title: "Suivi", done: false },
    ],
  });
  const SPORT = target({
    id: "sport",
    title: "Routine",
    startsAt: "2026-12-17T07:00:00.000Z",
    tasks: [{ id: "t3", title: "Sport", done: false }],
  });

  it("un moment : tout ce qui est daté ce matin", () => {
    const order = resolveCheckRequest({ period: "morning" }, NOW, TZ, [BLOCK, SPORT, TEST]);

    expect(order).toMatchObject({ type: "check" });
    if (order?.type !== "check") return;
    expect(order.lists.map((list) => list.listId).sort()).toEqual(["block", "sport"]);
  });

  it("un bloc : tout ce qui reste dans la liste de ce nom", () => {
    const order = resolveCheckRequest({ list: "prodeef" }, NOW, TZ, [BLOCK, SPORT]);

    expect(order).toMatchObject({ type: "check", lists: [{ listId: "block" }] });
  });

  it("une tâche précise : la ligne de ce nom", () => {
    const order = resolveCheckRequest({ task: "sport" }, NOW, TZ, [BLOCK, SPORT]);

    expect(order).toMatchObject({
      type: "check",
      lists: [{ listId: "sport", taskIds: ["t3"], wholeList: false }],
    });
  });

  it("rend null quand rien ne correspond", () => {
    expect(resolveCheckRequest({ task: "inconnue" }, NOW, TZ, [BLOCK])).toBeNull();
    expect(resolveCheckRequest({}, NOW, TZ, [BLOCK])).toBeNull();
  });
});

describe("« ce matin » suit l'heure de l'après-midi des Réglages", () => {
  // Mêmes listes, un jeudi 17 décembre à Paris : 13 h 59 et 14 h 00.
  const AT_1359 = target({ id: "a", title: "Avant 14 h", startsAt: "2026-12-17T12:59:00.000Z" });
  const AT_1400 = target({ id: "b", title: "À 14 h", startsAt: "2026-12-17T13:00:00.000Z" });
  const LATE_BOUNDS = { afternoonFrom: 14, eveningFrom: 19 };
  const ids = (order: ReturnType<typeof parseCheckOrder>) =>
    order?.type === "check" ? order.lists.map((list) => list.listId) : null;

  it("avec l'après-midi à 14 h, 13 h 59 est encore le matin et 14 h non", () => {
    const order = parseCheckOrder(
      "coche toutes les tâches de ce matin",
      NOW,
      TZ,
      [AT_1359, AT_1400],
      LATE_BOUNDS,
    );

    expect(ids(order)).toEqual(["a"]);
  });

  it("sans réglage, le matin s'arrête à midi : 13 h 59 n'en fait pas partie", () => {
    expect(
      ids(parseCheckOrder("coche toutes les tâches de ce matin", NOW, TZ, [AT_1359, AT_1400])),
    ).toBeNull();
  });

  it("vaut aussi pour ce que le modèle demande de cocher", () => {
    const order = resolveCheckRequest(
      { period: "morning" },
      NOW,
      TZ,
      [AT_1359, AT_1400],
      LATE_BOUNDS,
    );

    expect(ids(order)).toEqual(["a"]);
  });

  it("et pour l'après-midi : elle commence à 14 h pile", () => {
    const order = resolveCheckRequest(
      { period: "afternoon" },
      NOW,
      TZ,
      [AT_1359, AT_1400],
      LATE_BOUNDS,
    );

    expect(ids(order)).toEqual(["b"]);
  });
});

describe("cocher la liste d'aujourd'hui quand la même se répète chaque jour", () => {
  // « SPORT » chaque jour à 11 h : hier, aujourd'hui (déjà passée à 16 h 35) et demain.
  const lines = (prefix: string) => [
    { id: `${prefix}-1`, title: "Squats", done: false },
    { id: `${prefix}-2`, title: "Pompes", done: false },
  ];
  const YESTERDAY = target({
    id: "sport-hier",
    title: "SPORT",
    startsAt: "2026-12-16T10:00:00.000Z",
    tasks: lines("hier"),
  });
  const TODAY = target({
    id: "sport-aujourdhui",
    title: "SPORT",
    startsAt: "2026-12-17T10:00:00.000Z",
    tasks: lines("auj"),
  });
  const TOMORROW = target({
    id: "sport-demain",
    title: "SPORT",
    startsAt: "2026-12-18T10:00:00.000Z",
    tasks: lines("dem"),
  });
  const ALL = [YESTERDAY, TODAY, TOMORROW];
  const ids = (order: ReturnType<typeof parseCheckOrder>) =>
    order?.type === "check" ? order.lists.map((list) => list.listId) : null;

  it("« j'ai fait sport » coche celle d'aujourd'hui, pas la prochaine", () => {
    expect(ids(parseCheckOrder("j'ai fait sport", NOW, TZ, ALL))).toEqual(["sport-aujourdhui"]);
  });

  it("« coche tout ce qui reste de sport » coche celle d'aujourd'hui", () => {
    expect(ids(parseCheckOrder("coche tout de sport", NOW, TZ, ALL))).toEqual(["sport-aujourdhui"]);
  });

  it("ce que le modèle demande : la liste « SPORT » vise celle d'aujourd'hui", () => {
    expect(ids(resolveCheckRequest({ list: "SPORT" }, NOW, TZ, ALL))).toEqual(["sport-aujourdhui"]);
  });

  it("le moment dit restreint les candidats : « le sport de ce matin »", () => {
    expect(ids(resolveCheckRequest({ list: "SPORT", period: "morning" }, NOW, TZ, ALL))).toEqual([
      "sport-aujourdhui",
    ]);
  });

  it("une ligne de ce nom : celle d'aujourd'hui d'abord", () => {
    const order = resolveCheckRequest({ task: "Squats" }, NOW, TZ, ALL);

    expect(order).toMatchObject({
      type: "check",
      lists: [{ listId: "sport-aujourdhui", taskIds: ["auj-1"] }],
    });
  });

  it("sans occurrence aujourd'hui, retombe sur la plus proche comme avant", () => {
    expect(ids(resolveCheckRequest({ list: "SPORT" }, NOW, TZ, [YESTERDAY, TOMORROW]))).toEqual([
      "sport-demain",
    ]);
  });
});
