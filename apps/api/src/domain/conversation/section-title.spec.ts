import { sectionTitle } from "./section-title.js";

describe("sectionTitle", () => {
  const instant = new Date("2026-12-15T13:30:00.000Z");

  it("titre une réunion de sa date et de son heure, dans le fuseau de l'utilisateur", () => {
    expect(sectionTitle("meeting", instant, "Europe/Paris", "Europe/Paris")).toBe(
      "Réunion du 15/12/2026 14:30",
    );
  });

  it("titre une visio de la même façon", () => {
    expect(sectionTitle("visio", instant, "America/New_York", "Europe/Paris")).toBe(
      "Visio du 15/12/2026 08:30",
    );
  });

  it("garde deux chiffres au jour, au mois et à l'heure", () => {
    expect(
      sectionTitle("meeting", new Date("2026-03-05T07:05:00.000Z"), "UTC", "Europe/Paris"),
    ).toBe("Réunion du 05/03/2026 07:05");
  });

  it("retombe sur le fuseau par défaut quand le fuseau est illisible", () => {
    expect(sectionTitle("meeting", instant, "Terre/Milieu", "Europe/Paris")).toBe(
      "Réunion du 15/12/2026 14:30",
    );
  });
});
