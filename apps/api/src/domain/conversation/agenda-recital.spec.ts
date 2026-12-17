import type { Message } from "@jc/domain";
import { forgetAgendaRecitals, isAgendaRecital } from "./agenda-recital.js";

function message(role: Message["role"], content: string): Message {
  return {
    id: "m",
    conversationId: "c",
    role,
    content,
    inputMode: "text",
    attachments: [],
    provider: null,
    model: null,
    choices: null,
    question: null,
    redirectTitle: null,
    redirectAcceptedAt: null,
    createdAt: "2026-12-14T16:05:00.000Z",
  } as Message;
}

describe("isAgendaRecital", () => {
  it("reconnaît un récapitulatif d'agenda daté, ligne par ligne", () => {
    expect(
      isAgendaRecital(
        "Voici :\n- 17h00 : DEV (10 tâches à faire)\n- 20h00 : PERSO (2 tâches à faire)",
      ),
    ).toBe(true);
  });

  it("reconnaît la note « Récapitulatif d'agenda… périmé » restée enregistrée dans le fil", () => {
    expect(
      isAgendaRecital(
        "[Récapitulatif d'agenda écrit à 15:33, périmé : ne pas le reprendre. L'agenda à jour est dans la consigne.]",
      ),
    ).toBe(true);
  });

  it("laisse passer une phrase qui parle d'une heure ou de tâches, sans récapitulatif", () => {
    expect(isAgendaRecital("Ton rendez-vous est à 18h15.")).toBe(false);
    expect(isAgendaRecital("Tu as 3 tâches à faire demain, bon courage !")).toBe(false);
  });
});

describe("forgetAgendaRecitals", () => {
  const recital = "- 17h00 : DEV (10 tâches à faire)\n- 20h00 : PERSO (2 tâches à faire)";

  it("retire le récapitulatif de l'assistant et la question qui l'a provoqué", () => {
    const out = forgetAgendaRecitals([
      message("user", "Bonjour"),
      message("assistant", "Salut !"),
      message("user", "donne-moi les tâches"),
      message("assistant", recital),
      message("user", "pose-moi une liste"),
    ]);
    expect(out.map((m) => m.content)).toEqual(["Bonjour", "Salut !", "pose-moi une liste"]);
  });

  it("ne laisse aucune note que le modèle pourrait imiter", () => {
    const out = forgetAgendaRecitals([
      message("user", "tâches ?"),
      message("assistant", recital),
      message("user", "Oui"),
    ]);
    expect(out.map((m) => m.content)).toEqual(["Oui"]);
  });

  it("fond les messages de même rôle qui se retrouvent côte à côte", () => {
    const out = forgetAgendaRecitals([
      message("user", "A"),
      message("assistant", recital),
      message("user", "B"),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]?.content).toBe("B");

    const merged = forgetAgendaRecitals([
      message("user", "Avant"),
      message("assistant", "Ok"),
      message("assistant", recital),
      message("user", "Après"),
    ]);
    expect(merged.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
  });

  it("ne touche ni aux messages de l'utilisateur ni aux réponses ordinaires", () => {
    const ordinary = message("assistant", "D'accord, je te le propose.");
    const user = message("user", recital);
    expect(forgetAgendaRecitals([user, ordinary])).toEqual([user, ordinary]);
  });
});
