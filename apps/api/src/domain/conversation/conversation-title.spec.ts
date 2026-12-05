import { cleanConversationTitle } from "./conversation-title.js";

describe("cleanConversationTitle", () => {
  it("garde un titre déjà propre", () => {
    expect(cleanConversationTitle("Travaux du jardin")).toBe("Travaux du jardin");
  });

  it("retire les guillemets et la ponctuation finale", () => {
    expect(cleanConversationTitle("« Travaux du jardin ».")).toBe("Travaux du jardin");
    expect(cleanConversationTitle('"Remorque !"')).toBe("Remorque");
  });

  it("retire un préfixe « Titre : »", () => {
    expect(cleanConversationTitle("Titre : Mutuelle santé")).toBe("Mutuelle santé");
  });

  it("ne garde que la première ligne quand le modèle explique son choix", () => {
    expect(cleanConversationTitle("Mutuelle santé\n\nJ'ai choisi ce titre car…")).toBe(
      "Mutuelle santé",
    );
  });

  it("retire la mise en forme Markdown autour du titre", () => {
    expect(cleanConversationTitle("**Mutuelle santé**")).toBe("Mutuelle santé");
    expect(cleanConversationTitle("# Mutuelle santé")).toBe("Mutuelle santé");
  });

  it("ne rend rien pour une réponse vide, le fil gardant alors son titre", () => {
    expect(cleanConversationTitle("")).toBeNull();
    expect(cleanConversationTitle('  ""  ')).toBeNull();
  });

  it("coupe un titre trop long sur un mot entier", () => {
    const long = "Organiser le jardin au printemps avec les voisins et préparer les plantations";

    const title = cleanConversationTitle(long);

    expect(title?.length).toBeLessThanOrEqual(60);
    expect(long.startsWith(title ?? "")).toBe(true);
    expect(title?.endsWith(" ")).toBe(false);
  });
});
