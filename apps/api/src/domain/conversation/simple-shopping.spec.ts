import { foldText, parseSimpleShopping } from "./simple-shopping.js";

const IN_THREAD = { thread: true, exists: true };
const ON_ACCOUNT = { thread: false, exists: true };

describe("parseSimpleShopping", () => {
  it("lit les formes courtes quand les courses sont ouvertes dans le fil", () => {
    expect(parseSimpleShopping("laut et pain merci", IN_THREAD)?.items).toEqual(["Laut", "Pain"]);
    expect(parseSimpleShopping("ajoute lait", IN_THREAD)?.items).toEqual(["Lait"]);
    expect(parseSimpleShopping("rajoute du pain", IN_THREAD)?.items).toEqual(["Pain"]);
    expect(parseSimpleShopping("mets du lait", IN_THREAD)?.items).toEqual(["Lait"]);
  });

  it("lit « ajoute lait » dès qu'une liste de courses existe dans le compte", () => {
    expect(parseSimpleShopping("ajoute du lait", ON_ACCOUNT)?.items).toEqual(["Lait"]);
  });

  it("ne devine rien sans courses ouvertes", () => {
    expect(parseSimpleShopping("ajoute lait")).toBeNull();
    expect(parseSimpleShopping("laut et pain merci", ON_ACCOUNT)).toBeNull();
  });

  it.each([
    "oui merci",
    "ok",
    "bonjour",
    "d'accord",
    "non merci",
    "demain à 10h",
    "mets le chauffage à 20",
  ])("laisse « %s » au modèle même quand les courses sont ouvertes", (phrase) => {
    expect(parseSimpleShopping(phrase, IN_THREAD)).toBeNull();
  });

  it("lit une liste nommée, sans couper « appeler Paul et Marie » dans la version large", () => {
    const order = parseSimpleShopping("ajoute appeler Paul et Marie à la liste Jardin");

    expect(order?.listName).toBe("Jardin");
    expect(order?.looseItems).toEqual(["Appeler Paul et Marie"]);
  });

  it("garde la liste de courses sans nom", () => {
    expect(parseSimpleShopping("ajoute du lait à la liste de courses")?.listName).toBeNull();
  });
});

describe("foldText", () => {
  it("ignore la casse et les accents", () => {
    expect(foldText(" Café ")).toBe(foldText("cafe"));
  });

  it("lit la destination dite d'abord, avec « peux tu » et des fautes de frappe (Yann, 22 décembre)", () => {
    expect(
      parseSimpleShopping("Peux tu ajouter à ma litse de coruse fruit et legume merci"),
    ).toMatchObject({ items: ["Fruit", "Legume"], listName: null });
    expect(parseSimpleShopping("peux-tu ajouter à ma liste de courses : lait, pain")).toMatchObject(
      {
        items: ["Lait", "Pain"],
      },
    );
  });

  it("ne corrige pas un mot qui n'est pas la destination", () => {
    expect(parseSimpleShopping("ajoute une piste de ski à ma liste de courses")).toMatchObject({
      items: ["Piste de ski"],
    });
  });
});
