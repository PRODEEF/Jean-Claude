import type { Message } from "@jc/domain";

/**
 * Un récapitulatif d'agenda écrit par l'assistant : au moins deux lignes qui portent une heure
 * (« 17h00 », « 9h30 ») et parlent de tâches ou de listes.
 *
 * Un tel message est périmé dès qu'il est lu, et c'est pourtant ce que le modèle recopie le mieux :
 * Yann (14 décembre) a vu revenir à 18h une liste « 20h PERSO » qui n'existait pas, née dans un
 * récapitulatif plus ancien du même fil. L'agenda du tour est dans la consigne ; l'historique n'a
 * pas à le rejouer.
 */
export function isAgendaRecital(text: string): boolean {
  const hourLines = text
    .split("\n")
    .filter(
      (line) =>
        /\b\d{1,2}\s?h(?:\s?\d{2})?\b/i.test(line) && /t[âa]ches?|liste|à faire/i.test(line),
    );
  return hourLines.length >= 2;
}

/**
 * L'historique rejoué au modèle, sans les récapitulatifs d'agenda de l'assistant : chacun est
 * remplacé par une note qui dit à quelle heure il a été écrit et qu'il est périmé. Le fil affiché à
 * l'utilisateur n'est pas touché, seul ce qui part au modèle change.
 */
export function forgetAgendaRecitals(messages: Message[], timezone: string): Message[] {
  return messages.map((message) => {
    if (message.role !== "assistant" || !isAgendaRecital(message.content)) return message;

    let at = "plus tôt";
    try {
      at = `à ${new Intl.DateTimeFormat("fr-FR", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: timezone,
      }).format(new Date(message.createdAt))}`;
    } catch {
      // Fuseau ou date illisible : la note reste utile sans l'heure.
    }
    return {
      ...message,
      content: `[Récapitulatif d'agenda écrit ${at}, périmé : ne pas le reprendre. L'agenda à jour est dans la consigne.]`,
    };
  });
}
