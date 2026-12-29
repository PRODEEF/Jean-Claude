import { parseSimpleEvent } from "./simple-event.js";

// Mardi 29 décembre 2026, 10h à Paris : « jeudi » est le 31.
const NOW = new Date("2026-12-29T09:00:00.000Z");
const TZ = "Europe/Paris";

describe("parseSimpleEvent : le lieu", () => {
  it("sépare le titre de l'adresse dite après une virgule", () => {
    const event = parseSimpleEvent(
      "pose-moi un rendez-vous jeudi à 15h chez le dentiste, 12 rue Victor Hugo",
      NOW,
      TZ,
    );

    expect(event).toMatchObject({ title: "Dentiste", location: "12 rue Victor Hugo" });
  });

  it("lit l'adresse aussi après un deux-points", () => {
    const event = parseSimpleEvent(
      "pose-moi un rendez-vous jeudi à 15h : dentiste, 12 bis avenue de la République",
      NOW,
      TZ,
    );

    // Après « : », le titre garde la casse de l'utilisateur (comportement d'avant).
    expect(event).toMatchObject({
      title: "dentiste",
      location: "12 bis avenue de la République",
    });
  });

  it("lit l'adresse sans virgule, après « au »", () => {
    const event = parseSimpleEvent(
      "pose-moi un rendez-vous jeudi à 15h dentiste au 12 rue Victor Hugo",
      NOW,
      TZ,
    );

    expect(event).toMatchObject({ title: "Dentiste", location: "12 rue Victor Hugo" });
  });

  it("n'ajoute aucun lieu quand la phrase n'en dit pas", () => {
    const event = parseSimpleEvent("pose-moi un rendez-vous jeudi à 15h chez le dentiste", NOW, TZ);

    expect(event).toMatchObject({ title: "Dentiste" });
    expect(event).not.toHaveProperty("location");
  });

  it("ne prend pas pour une adresse un nom de rendez-vous qui contient « place » ou « rue »", () => {
    const event = parseSimpleEvent(
      "pose-moi un rendez-vous jeudi à 15h : réunion place du marché",
      NOW,
      TZ,
    );

    expect(event).toMatchObject({ title: "réunion place du marché" });
    expect(event).not.toHaveProperty("location");
  });

  it("garde une adresse seule comme titre plutôt que de laisser le titre vide", () => {
    const event = parseSimpleEvent(
      "pose-moi un rendez-vous jeudi à 15h : 12 rue Victor Hugo",
      NOW,
      TZ,
    );

    expect(event).toMatchObject({ title: "12 rue Victor Hugo" });
    expect(event).not.toHaveProperty("location");
  });
});
