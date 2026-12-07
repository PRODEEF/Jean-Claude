import { forSpeech, pronounceAcronyms, stripSpeechSymbols } from "./speech-text";

describe("stripSpeechSymbols", () => {
  it("remplace une flèche par une pause", () => {
    expect(stripSpeechSymbols("TODO PRO => faire les courses")).toBe("TODO PRO, faire les courses");
    expect(stripSpeechSymbols("A -> B")).toBe("A, B");
    expect(stripSpeechSymbols("A → B ⇒ C")).toBe("A, B, C");
  });

  it("retire la mise en forme et le code", () => {
    expect(stripSpeechSymbols("# Titre **gras** _italique_ `code` | colonne")).toBe(
      "Titre gras italique code colonne",
    );
  });

  it("retire les émojis et les pictogrammes", () => {
    expect(stripSpeechSymbols("Bravo 🎉 c'est fait ✅")).toBe("Bravo c'est fait");
    expect(stripSpeechSymbols("Un café ☕️ et c'est parti")).toBe("Un café et c'est parti");
  });

  it("retire les puces et les coches", () => {
    expect(stripSpeechSymbols("• pain ✓ lait ★ œufs")).toBe("pain lait œufs");
  });

  it("garde la ponctuation qui a un sens à l'oreille", () => {
    const sentence =
      "Bonjour Camille ! Tu as 3 tâches : appeler (avant midi), puis écrire… « d'accord ? »";
    expect(stripSpeechSymbols(sentence)).toBe(sentence);
  });

  it("garde le pourcentage, l'euro et l'arobase", () => {
    expect(stripSpeechSymbols("20 % de 15 € à jean@exemple.fr")).toBe(
      "20 % de 15 € à jean@exemple.fr",
    );
  });

  it("dit « et » pour le signe &, « plus » pour un + entre deux mots", () => {
    expect(stripSpeechSymbols("Pain & lait")).toBe("Pain et lait");
    expect(stripSpeechSymbols("pain + lait")).toBe("pain plus lait");
  });

  it("garde la barre oblique d'une date, l'espace entre deux mots", () => {
    expect(stripSpeechSymbols("le 07/12/2026")).toBe("le 07/12/2026");
    expect(stripSpeechSymbols("et/ou")).toBe("et ou");
  });

  it("ne laisse ni espaces ni virgules en double", () => {
    expect(stripSpeechSymbols("a ,  , b  =>  , c")).toBe("a, b, c");
  });

  it("rend un texte vide quand il n'y a rien à dire", () => {
    expect(stripSpeechSymbols("**  ---  ==>")).toBe("");
    expect(stripSpeechSymbols("🎉✅")).toBe("");
  });
});

describe("pronounceAcronyms", () => {
  it("dit PRO comme un mot, pas P-R-O", () => {
    expect(pronounceAcronyms("Liste PRO du jour")).toBe("Liste pro du jour");
    expect(pronounceAcronyms("PRODEEF et TEST CLARISSE")).toBe("prodeef et test clarisse");
  });

  it("garde les sigles qui s'épellent en capitales", () => {
    expect(pronounceAcronyms("Envoyer le PDF à la SNCF avec la TVA")).toBe(
      "Envoyer le PDF à la SNCF avec la TVA",
    );
  });

  it("développe RDV", () => {
    expect(pronounceAcronyms("RDV demain")).toBe("rendez-vous demain");
  });

  it("ne touche pas une lettre seule, ni un mot avec un chiffre", () => {
    expect(pronounceAcronyms("Plan A, feuille A4, version V2, PRO2")).toBe(
      "Plan A, feuille A4, version V2, PRO2",
    );
  });

  it("garde un mot dont seule la première lettre est une capitale", () => {
    expect(pronounceAcronyms("Camille aime Paris")).toBe("Camille aime Paris");
  });

  it("traite les capitales accentuées", () => {
    expect(pronounceAcronyms("À L'ÉCOLE")).toBe("À L'école");
  });
});

describe("forSpeech", () => {
  it("applique les deux règles : la flèche devient une pause et PRO se dit pro", () => {
    expect(forSpeech("TODO PRO => appeler la SNCF 📞")).toBe("todo pro, appeler la SNCF");
  });
});
