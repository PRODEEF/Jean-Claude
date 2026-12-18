import { parseDateConflict } from "./simple-date-check.js";
import { parseSimpleMany } from "./simple-many.js";
import { parseSimpleAdd } from "./simple-add.js";
import { findDate, readWhen } from "./simple-when.js";

const TZ = "Europe/Paris";
// Jeudi 17 décembre 2026, 16 h 35 à Paris (15 h 35 UTC).
const NOW = new Date("2026-12-17T15:35:00.000Z");

describe("parseSimpleMany", () => {
  it("lit deux rendez-vous séparés par « et » : une carte, deux entrées", () => {
    const many = parseSimpleMany(
      "pose-moi le dentiste vendredi 15h et le coiffeur samedi 10h",
      NOW,
      TZ,
    );

    expect(many?.kind).toBe("events");
    expect(many?.entries.map((e) => [e.title, e.startsAt])).toEqual([
      ["Dentiste", "2026-12-18T15:00"],
      ["Coiffeur", "2026-12-19T10:00"],
    ]);
    expect(many?.message).toBe("Je te pose dentiste demain à 15h00 et coiffeur samedi 19 à 10h00.");
  });

  it("lit la phrase sans verbe de Yann : « dentiste jeudi 15h et coiffeur vendredi 10h »", () => {
    const many = parseSimpleMany("dentiste jeudi 15h et coiffeur vendredi 10h", NOW, TZ);

    expect(many?.entries).toHaveLength(2);
  });

  it("sépare aussi sur « puis » et reprend le jour du morceau précédent", () => {
    const many = parseSimpleMany("ajoute dentiste vendredi 15h puis coiffeur 17h", NOW, TZ);

    expect(many?.entries.map((e) => e.startsAt)).toEqual(["2026-12-18T15:00", "2026-12-18T17:00"]);
  });

  it("lit la forme « rendez-vous … : titre » répétée", () => {
    const many = parseSimpleMany(
      "pose-moi un rendez-vous vendredi à 15h : dentiste et un autre samedi à 10h : coiffeur",
      NOW,
      TZ,
    );

    expect(many?.entries.map((e) => e.title)).toEqual(["Dentiste", "Coiffeur"]);
  });

  it("fait de deux tâches deux listes datées", () => {
    const many = parseSimpleMany(
      "ajoute une tâche vendredi à 9h : appeler Paul et une tâche samedi à 11h : ranger",
      NOW,
      TZ,
    );

    expect(many?.kind).toBe("tasks");
    expect(many?.entries.map((e) => e.dueTime)).toEqual(["09:00", "11:00"]);
  });

  it.each([
    "pose-moi le dentiste vendredi 15h",
    "pose-moi le dentiste vendredi et le coiffeur samedi",
    "j'ai le dentiste vendredi 15h et le coiffeur samedi 10h",
    "dentiste vendredi 15h et coiffeur samedi 10h, ça va ?",
    "pose le dentiste tous les vendredis 15h et le coiffeur samedi 10h",
    "ajoute dentiste vendredi 15h et coiffeur",
  ])("laisse « %s » au modèle", (phrase) => {
    expect(parseSimpleMany(phrase, NOW, TZ)).toBeNull();
  });
});

describe("jour et date qui ne concordent pas", () => {
  it("lit une date en toutes lettres, sans la confondre avec le prochain jour de semaine", () => {
    expect(findDate("vendredi 18 décembre")).toMatchObject({ weekday: 5, day: 18, month: 11 });
    expect(readWhen("le 18 décembre à 10h", NOW, TZ).local).toBe("2026-12-18T10:00");
  });

  it("repère « samedi 18 décembre » (le 18 est un vendredi) et propose vendredi 18 ou samedi 19", () => {
    const question = parseDateConflict("ajoute une tâche samedi 18 décembre à 10h : test", NOW, TZ);

    expect(question?.question).toBe("Vendredi 18 ou samedi 19 ?");
    expect(question?.choices).toEqual([
      "ajoute une tâche vendredi 18 décembre à 10h : test",
      "ajoute une tâche samedi 19 décembre à 10h : test",
    ]);
  });

  it("ne bâtit aucune carte d'une date qui se contredit", () => {
    expect(parseSimpleAdd("ajoute une tâche samedi 18 décembre à 10h : test", NOW, TZ)).toBeNull();
  });

  it("lit la réponse corrigée comme un ordre complet", () => {
    const add = parseSimpleAdd("ajoute une tâche vendredi 18 décembre à 10h : test", NOW, TZ);

    expect(add?.dueAt).toBe("2026-12-18T09:00:00.000Z");
  });

  it("laisse passer une date qui concorde (le 14 décembre 2026 est un lundi)", () => {
    const now = new Date("2026-12-01T10:00:00.000Z");

    expect(
      parseDateConflict("ajoute une tâche lundi 14 décembre à 10h : test", now, TZ),
    ).toBeNull();
    expect(
      parseDateConflict("ajoute une tâche mardi 14 décembre à 10h : test", now, TZ)?.question,
    ).toBe("Lundi 14 ou mardi 15 ?");
  });

  it("une date passée cette année vise l'an prochain", () => {
    expect(readWhen("le 3 mars à 9h", NOW, TZ).local).toBe("2027-03-03T09:00");
  });

  it("ne pose pas de question sur une phrase qui n'est pas un ordre", () => {
    expect(parseDateConflict("c'était samedi 18 décembre", NOW, TZ)).toBeNull();
  });
});

describe("horloge du profil", () => {
  it("« demain » est le lendemain à Paris, même quand il est encore hier en UTC", () => {
    // 00h30 à Paris le vendredi 18 décembre (23h30 UTC le 17).
    const night = new Date("2026-12-17T23:30:00.000Z");

    expect(readWhen("demain à 10h", night, TZ).local).toBe("2026-12-19T10:00");
    // 00h15 est déjà passée à 00h30 : c'est demain.
    expect(readWhen("à 0h15", night, TZ).local).toBe("2026-12-19T00:15");
  });

  it("annonce l'heure du fuseau du profil dans « maintenant »", () => {
    const add = parseSimpleAdd(
      "ajoute une tâche : arroser",
      new Date("2026-12-15T14:13:00.000Z"),
      TZ,
    );

    expect(add?.message).toBe("Je te la pose maintenant, à 15h13.");
  });
});
