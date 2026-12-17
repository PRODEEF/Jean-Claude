import { parseCheckOrder, parseTargetOrder, type Target } from "./simple-target.js";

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
