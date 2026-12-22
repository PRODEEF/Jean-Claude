import { parseSimpleDates } from "./simple-dates.js";

const NOW = new Date("2026-12-22T10:00:00Z");
const TZ = "Europe/Paris";

describe("parseSimpleDates", () => {
  it("lit « SARAH OFF » en journée entière à cinq dates (Yann, 22 décembre)", () => {
    const order = parseSimpleDates(
      "Pose-moi “SARAH OFF” en journée entière, sans heure ni sous-tâches, les 23, 26, 27, 30 et 31 décembre 2026",
      NOW,
      TZ,
    );

    expect(order?.kind).toBe("tasks");
    expect(order?.entries.map((entry) => entry.title)).toEqual(Array(5).fill("SARAH OFF"));
    expect(order?.entries.map((entry) => entry.startsAt)).toEqual([
      "2026-12-23T00:00",
      "2026-12-26T00:00",
      "2026-12-27T00:00",
      "2026-12-30T00:00",
      "2026-12-31T00:00",
    ]);
    // À minuit, heure de Paris : c'est ce qui fait une liste « sans heure ».
    expect(order?.entries[0]?.dueAt).toBe("2026-12-22T23:00:00.000Z");
    expect(order?.entries.every((entry) => entry.dueTime === "00:00")).toBe(true);
    expect(order?.message).toBe(
      "Je te pose « SARAH OFF » les 23, 26, 27, 30 et 31 décembre, en journée entière.",
    );
  });

  it("lit une forme plus simple, sans guillemets", () => {
    const order = parseSimpleDates("ajoute Vacances les 24 et 25 décembre", NOW, TZ);

    expect(order?.entries.map((entry) => entry.title)).toEqual(["Vacances", "Vacances"]);
  });

  it("laisse au modèle une heure, un rythme ou un seul jour", () => {
    for (const text of [
      "pose-moi SARAH OFF les 23 et 24 décembre à 10h",
      "pose-moi SARAH OFF tous les lundis",
      "pose-moi SARAH OFF le 23 décembre",
      "qu'est-ce que j'ai les 23 et 24 décembre ?",
      "pose-moi un rendez-vous les 23 et 24 décembre",
    ]) {
      expect(parseSimpleDates(text, NOW, TZ)).toBeNull();
    }
  });

  it("refuse un jour qui n'existe pas ou cité deux fois", () => {
    expect(parseSimpleDates("pose-moi Congé les 30 et 31 avril", NOW, TZ)).toBeNull();
    expect(parseSimpleDates("pose-moi Congé les 23 et 23 décembre", NOW, TZ)).toBeNull();
  });
});
