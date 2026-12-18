import { readSimpleOrder } from "./simple-orders.js";
import { parseCheckOrder, parseTargetOrder, type Target } from "./simple-target.js";

/**
 * Filet de non-régression du « cerveau » : une ligne par phrase de base d'un assistant personnel,
 * ce que le serveur en comprend SANS le modèle, et ce qui ne doit jamais arriver (§12.1, règle 95/5).
 * Une phrase qui sort de cette table retombe sur le modèle ; une phrase de cette table ne doit
 * jamais y retomber.
 */
const TZ = "Europe/Paris";
// Jeudi 17 décembre 2026, 16 h 35 à Paris (15 h 35 UTC).
const NOW = new Date("2026-12-17T15:35:00.000Z");

function paris(iso: string): string {
  return new Date(iso).toLocaleString("sv-SE", { timeZone: TZ, hour12: false }).slice(0, 16);
}

type Row = {
  phrase: string;
  type: "task" | "event" | "shopping";
  title?: string;
  /** Heure murale attendue, « AAAA-MM-JJ hh:mm ». */
  at?: string;
  items?: string[];
};

const ROWS: Row[] = [
  // — Tâche —
  {
    phrase: "pose-moi une tâche demain à 10h : test",
    type: "task",
    title: "test",
    at: "2026-12-18 10:00",
  },
  {
    phrase: "pause moi un tache demain à 10h00 TEST",
    type: "task",
    title: "TEST",
    at: "2026-12-18 10:00",
  },
  {
    phrase: "ajoute une tâche demain matin : appeler la banque",
    type: "task",
    title: "appeler la banque",
    at: "2026-12-18 10:00",
  },
  {
    phrase: "ajoute une tâche ce soir : ranger le salon",
    type: "task",
    title: "ranger le salon",
    at: "2026-12-17 20:00",
  },
  {
    phrase: "mets une tâche à dix heures : relire",
    type: "task",
    title: "relire",
    at: "2026-12-18 10:00",
  },
  {
    phrase: "ajoute une tâche samedi : faire le ménage",
    type: "task",
    title: "faire le ménage",
    at: "2026-12-19 10:00",
  },
  {
    phrase: "ajoute une tâche lundi prochain à 9h : réunion de rentrée",
    type: "task",
    title: "réunion de rentrée",
    at: "2026-12-21 09:00",
  },
  // — Rendez-vous —
  {
    phrase: "pose-moi un rendez-vous jeudi à 15h : dentiste",
    type: "event",
    title: "dentiste",
    at: "2026-12-24 15:00",
  },
  {
    phrase: "pose moi un rdv demain à 14h30 : coiffeur",
    type: "event",
    title: "coiffeur",
    at: "2026-12-18 14:30",
  },
  {
    phrase: "pause-moi un rendez vous samedi à 11h : marché",
    type: "event",
    title: "marché",
    at: "2026-12-19 11:00",
  },
  {
    phrase: "ajoute un rendez-vous demain matin chez le dentiste",
    type: "event",
    title: "Dentiste",
    at: "2026-12-18 10:00",
  },
  {
    phrase: "mets un rendez-vous ce soir à 19h : dîner",
    type: "event",
    title: "dîner",
    at: "2026-12-17 19:00",
  },
  {
    phrase: "note un rendez-vous lundi à dix heures : kiné",
    type: "event",
    title: "kiné",
    at: "2026-12-21 10:00",
  },
  // — Courses —
  {
    phrase: "ajoute du lait et du pain à la liste de courses",
    type: "shopping",
    items: ["Lait", "Pain"],
  },
  {
    phrase: "ajoute lait, pain, oeufs à ma liste de courses",
    type: "shopping",
    items: ["Lait", "Pain", "Oeufs"],
  },
  { phrase: "mets des pommes dans les courses", type: "shopping", items: ["Pommes"] },
  { phrase: "rajoute du beurre à la liste de course", type: "shopping", items: ["Beurre"] },
  {
    phrase: "note de l'huile d'olive sur la liste des courses",
    type: "shopping",
    items: ["Huile d'olive"],
  },
  {
    phrase: "ajoute à la liste de courses : lait, café",
    type: "shopping",
    items: ["Lait", "Café"],
  },
];

/** Ce qui ne doit JAMAIS arriver dans la phrase qui accompagne la carte. */
const FORBIDDEN_IN_MESSAGE = [/cela te convient/i, /\p{Extended_Pictographic}/u, /souhaites-tu/i];

describe("cerveau — table de scénarios de base (sans le modèle)", () => {
  it.each(ROWS)("comprend « $phrase »", (row) => {
    const order = readSimpleOrder(row.phrase, NOW, TZ);

    expect(order?.type).toBe(row.type);
    if (!order) return;
    if (order.type === "shopping") {
      expect(order.items).toEqual(row.items);
      return;
    }
    if (order.type === "many") return;
    expect(order.title).toBe(row.title);
    const instant = order.type === "task" ? order.dueAt : order.startsAt;
    // Une tâche porte un instant UTC, un rendez-vous une heure locale : même heure murale.
    expect(order.type === "task" ? paris(instant) : instant.replace("T", " ")).toBe(row.at);
    // La phrase qui accompagne la carte n'est ni une question écrite ni un décor.
    for (const pattern of FORBIDDEN_IN_MESSAGE) expect(order.message).not.toMatch(pattern);
    expect(order.message).not.toMatch(/\?.*\?/);
  });

  it("sans jour ni heure, pose maintenant, en une ligne et sans question : la carte règle l'heure", () => {
    const order = readSimpleOrder("ajoute une tâche : arroser les plantes", NOW, TZ);

    expect(order?.type).toBe("task");
    const message = order && "message" in order ? order.message : "";
    expect(message).toBe("Je te la pose maintenant, à 16h35.");
  });

  it.each([
    "pose-moi le dentiste vendredi 15h et le coiffeur samedi 10h",
    "ajoute une tâche vendredi à 9h : appeler et une tâche samedi à 11h : ranger",
    "ajoute un rendez-vous : dentiste",
    "ajoute une tâche : arroser",
  ])("la phrase du serveur pour « %s » : une ligne, sans emoji, sans question", (phrase) => {
    const order = readSimpleOrder(phrase, NOW, TZ);

    const message = order && "message" in order ? order.message : "";
    expect(message.length).toBeGreaterThan(0);
    expect(message).not.toContain("\n");
    expect(message).not.toContain("?");
    for (const pattern of FORBIDDEN_IN_MESSAGE) expect(message).not.toMatch(pattern);
  });

  it.each([
    "bonjour",
    "qu'est-ce que j'ai demain ?",
    "supprime la tâche test",
    "ajoute un rendez-vous tous les mardis à 10h : kiné",
    "ajoute du lait",
    "ajoute une tâche",
    "ok",
  ])("laisse « %s » au modèle", (phrase) => {
    expect(readSimpleOrder(phrase, NOW, TZ)).toBeNull();
  });
});

/** Ce qui existe déjà : « TEST » demain à 10h, « Passée » ce matin, un rendez-vous « Dentiste ». */
const EXISTING: Target[] = [
  {
    type: "list",
    id: "test",
    title: "TEST",
    startsAt: "2026-12-18T09:00:00.000Z",
    endsAt: null,
    series: false,
    done: false,
    tasks: [],
  },
  {
    type: "list",
    id: "passee",
    title: "Passée",
    startsAt: "2026-12-17T08:00:00.000Z",
    endsAt: null,
    series: false,
    done: false,
    tasks: [],
  },
  {
    type: "event",
    id: "dentiste",
    title: "Dentiste",
    startsAt: "2026-12-24T14:00:00.000Z",
    endsAt: "2026-12-24T15:00:00.000Z",
    series: false,
    done: false,
    tasks: [],
  },
];

describe("cerveau — ordres sur l'existant (sans le modèle)", () => {
  it.each([
    ["supprime la tâche test", "delete", "test"],
    ["suprime la tache test", "delete", "test"],
    ["efface la tâche test", "delete", "test"],
    ["annule le rendez-vous dentiste", "delete", "dentiste"],
    ["tu peux la supprimer", "delete", "test"],
    ["décale la tâche test à demain 11h", "move", "test"],
    ["decale la tache test à samedi", "move", "test"],
    ["reporte le rendez-vous dentiste à vendredi 9h", "move", "dentiste"],
    ["décale-la à demain 11h", "move", "test"],
  ])("comprend « %s »", (phrase, type, id) => {
    const order = parseTargetOrder(phrase, NOW, TZ, EXISTING, "TEST");

    expect(order?.type).toBe(type);
    if (order && order.type !== "check") expect(order.target.id).toBe(id);
    // Jamais une question écrite : la carte porte la proposition.
    expect(order?.message).not.toContain("?");
  });

  it.each([
    ["coche tout ce qui était à faire avant maintenant", ["passee"]],
    ["coche tout ce qui est en retard", ["passee"]],
    ["j'ai fait passée", ["passee"]],
    ["j'ai terminé la tâche test", ["test"]],
  ])("comprend « %s » : coche %j", (phrase, ids) => {
    const order = parseCheckOrder(phrase, NOW, TZ, EXISTING);

    expect(order?.type === "check" && order.lists.map((list) => list.listId)).toEqual(ids);
  });

  it.each(["supprime tout", "supprime la tâche inconnue", "décale la tâche test", "bonjour", "ok"])(
    "laisse « %s » au modèle",
    (phrase) => {
      expect(parseTargetOrder(phrase, NOW, TZ, EXISTING, null)).toBeNull();
      expect(parseCheckOrder(phrase, NOW, TZ, EXISTING)).toBeNull();
    },
  );
});
