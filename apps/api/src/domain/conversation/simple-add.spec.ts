import { parseSimpleAdd } from "./simple-add.js";

const TZ = "Europe/Paris";
// Jeudi 17 décembre 2026, 16 h 35 à Paris (15 h 35 UTC).
const NOW = new Date("2026-12-17T15:35:00.000Z");

/** Heure murale de Paris d'un instant, au format « AAAA-MM-JJ hh:mm ». */
function paris(iso: string | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("sv-SE", { timeZone: TZ, hour12: false }).slice(0, 16);
}

describe("parseSimpleAdd", () => {
  it("lit « pose-moi une tâche demain à 10h : test » — le cas de Yann, 17 décembre", () => {
    const add = parseSimpleAdd("pose-moi une tâche demain à 10h : test", NOW, TZ);

    expect(add?.title).toBe("test");
    expect(paris(add?.dueAt)).toBe("2026-12-18 10:00");
    expect(add?.message).toBe("Je te la pose demain à 10h00.");
  });

  it("lit la faute de frappe et les guillemets du message de Yann", () => {
    const add = parseSimpleAdd('pause moi un tache demain à 10h00 "TEST" ?', NOW, TZ);

    expect(add?.title).toBe("TEST");
    expect(paris(add?.dueAt)).toBe("2026-12-18 10:00");
  });

  it("lit « ajoute moi une autre tache travail lattes planche à 18h » : aujourd'hui, 18h", () => {
    const add = parseSimpleAdd("ajoute moi une autre tache travail lattes planche à 18h", NOW, TZ);

    expect(add?.title).toBe("travail lattes planche");
    expect(paris(add?.dueAt)).toBe("2026-12-17 18:00");
    expect(add?.message).toBe("Je te la pose aujourd'hui à 18h00.");
  });

  it("passe à demain une heure déjà passée aujourd'hui, dite sans jour", () => {
    const add = parseSimpleAdd("ajoute une tâche appeler la banque à 9h", NOW, TZ);

    expect(add?.title).toBe("appeler la banque");
    expect(paris(add?.dueAt)).toBe("2026-12-18 09:00");
  });

  it("garde les articles du titre", () => {
    const add = parseSimpleAdd("mets-moi une tâche pour demain : appeler la banque", NOW, TZ);

    expect(add?.title).toBe("appeler la banque");
    expect(paris(add?.dueAt)).toBe("2026-12-18 10:00");
  });

  it("prend l'heure du moment pour un jour sans heure", () => {
    expect(paris(parseSimpleAdd("pose une tâche demain matin : kiné", NOW, TZ)?.dueAt)).toBe(
      "2026-12-18 10:00",
    );
    expect(paris(parseSimpleAdd("pose une tâche demain soir : kiné", NOW, TZ)?.dueAt)).toBe(
      "2026-12-18 20:00",
    );
    expect(paris(parseSimpleAdd("pose une tâche samedi : kiné", NOW, TZ)?.dueAt)).toBe(
      "2026-12-19 10:00",
    );
  });

  it("lit « ce soir » et « dix heures »", () => {
    expect(paris(parseSimpleAdd("ajoute une tâche ce soir : ranger", NOW, TZ)?.dueAt)).toBe(
      "2026-12-17 20:00",
    );
    expect(
      paris(parseSimpleAdd("ajoute une tâche demain dix heures : ranger", NOW, TZ)?.dueAt),
    ).toBe("2026-12-18 10:00");
  });

  it("pose la tâche maintenant quand rien n'est précisé, et demande de confirmer l'heure", () => {
    const add = parseSimpleAdd("ajoute-moi une tâche : appeler la banque", NOW, TZ);

    expect(add?.title).toBe("appeler la banque");
    expect(paris(add?.dueAt)).toBe("2026-12-17 16:35");
    expect(add?.message).toBe("Je te la pose maintenant, à 16h35. Je la laisse à cette heure-ci ?");
  });

  it("prend le prochain jour nommé, jamais aujourd'hui", () => {
    // Un jeudi, « jeudi » désigne le jeudi suivant.
    expect(paris(parseSimpleAdd("pose une tâche jeudi à 11h : kiné", NOW, TZ)?.dueAt)).toBe(
      "2026-12-24 11:00",
    );
  });

  it("rend la main au modèle pour ce qui n'est pas net", () => {
    for (const phrase of [
      "Salut",
      "pose-moi un rendez-vous demain à 10h : dentiste",
      "ajoute une tâche tous les mardis à 18h : kiné",
      "ajoute les courses demain à 10h : lait, pain",
      "supprime la tâche test",
      "coche tout ce qui était à faire avant maintenant",
      "pose-moi une tâche demain à 10h :\n- a\n- b",
      "ajoute une tâche demain à 10h",
    ]) {
      expect(parseSimpleAdd(phrase, NOW, TZ)).toBeNull();
    }
  });
});
