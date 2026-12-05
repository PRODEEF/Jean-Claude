import { claimsCreated } from "./conversation-claims.js";

describe("claimsCreated", () => {
  it("reconnaît la phrase du modèle qui a fait croire que c'était fait", () => {
    expect(
      claimsCreated(
        "Voici la tâche ajoutée à ton agenda pour demain lundi 7 décembre 2026 à 12:00.",
      ),
    ).toBe(true);
  });

  it.each([
    "Le rendez-vous est noté.",
    "J'ai ajouté la tâche à ton calendrier.",
    "La liste Courses a été créée.",
    "Je viens de poser le rendez-vous.",
    "C'est fait, c'est dans ton agenda.",
    "Tâche enregistrée pour demain.",
  ])("reconnaît une chose dite faite : %s", (text) => {
    expect(claimsCreated(text)).toBe(true);
  });

  it.each([
    "Je te pose la tâche « Préparer les ingrédients » demain à 12h ?",
    "Tu veux que je la note dans ton agenda ?",
    "Je l'ajouterai dès que tu valides la carte.",
    "Quelle heure te convient pour le rendez-vous ?",
    "Bonne idée, on y va.",
    "",
  ])("laisse passer une question ou une promesse : %s", (text) => {
    expect(claimsCreated(text)).toBe(false);
  });
});
