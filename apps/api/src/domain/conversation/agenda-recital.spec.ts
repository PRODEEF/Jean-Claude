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

  it("laisse passer une phrase qui parle d'une heure ou de tâches, sans récapitulatif", () => {
    expect(isAgendaRecital("Ton rendez-vous est à 18h15.")).toBe(false);
    expect(isAgendaRecital("Tu as 3 tâches à faire demain, bon courage !")).toBe(false);
  });
});

describe("forgetAgendaRecitals", () => {
  const recital = "- 17h00 : DEV (10 tâches à faire)\n- 20h00 : PERSO (2 tâches à faire)";

  it("remplace le récapitulatif de l'assistant par une note périmée, avec son heure", () => {
    const [out] = forgetAgendaRecitals([message("assistant", recital)], "Europe/Paris");
    expect(out?.content).toContain("écrit à 17:05");
    expect(out?.content).toContain("périmé");
    expect(out?.content).not.toContain("PERSO");
  });

  it("ne touche ni aux messages de l'utilisateur ni aux réponses ordinaires", () => {
    const ordinary = message("assistant", "D'accord, je te le propose.");
    const user = message("user", recital);
    expect(forgetAgendaRecitals([ordinary, user], "Europe/Paris")).toEqual([ordinary, user]);
  });

  it("survit à un fuseau illisible", () => {
    const [out] = forgetAgendaRecitals([message("assistant", recital)], "Terre/Milieu");
    expect(out?.content).toContain("écrit plus tôt");
  });
});
