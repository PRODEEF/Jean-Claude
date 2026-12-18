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
  // La note de substitution de la V0.00.68, que le modèle a recopiée comme réponse à un « Oui » et
  // qui est restée enregistrée dans le fil : revue telle quelle, elle est imitée à nouveau (Yann,
  // 17 décembre : « oui » répondu par « [Récapitulatif d'agenda écrit à 15:33, périmé… ] »).
  if (/^\s*\[Récapitulatif d'agenda/i.test(text)) return true;
  const hourLines = text
    .split("\n")
    .filter(
      (line) =>
        /\b\d{1,2}\s?h(?:\s?\d{2})?\b/i.test(line) && /t[âa]ches?|liste|à faire/i.test(line),
    );
  return hourLines.length >= 2;
}

/**
 * Le refus « Je ne peux pas ouvrir de volet… », que le modèle répétait de réponse en réponse à
 * chaque nouvelle demande (Yann, 18 décembre) : l'application ouvre le volet elle-même, ce refus est
 * faux et sa présence dans le fil apprend au modèle à le redire.
 */
export function isRefusedNavigation(text: string): boolean {
  return /^\s*je ne peux pas (?:ouvrir|fermer|afficher)\b[^.]{0,80}\b(?:volet|calendrier|interface|application)\b/i.test(
    text,
  );
}

/**
 * Le message que le serveur écrit quand ni le modèle ni la relance n'ont produit la carte
 * demandée. Rejoué, il apprend au modèle à répondre de même : Yann (17 décembre) l'a vu quatre fois de
 * suite à la même demande. Le serveur n'écrit que ce début de phrase, jamais le modèle.
 */
export function isFailedProposal(text: string): boolean {
  // Deux formulations : l'ancienne reste dans les fils déjà écrits.
  return /^\s*Je n'ai pas (?:réussi à préparer la proposition|pu préparer la carte)/i.test(text);
}

/**
 * L'historique rejoué au modèle, sans les récapitulatifs d'agenda ni les échecs de proposition de l'assistant, ni la question de
 * l'utilisateur qui les a provoqués. Le fil affiché à l'utilisateur n'est pas touché, seul ce qui
 * part au modèle change.
 *
 * Retirés, et non remplacés par une note : en V0.00.68 une note « récapitulatif périmé » mise à la
 * place a été imitée par le modèle, qui l'a recopiée comme réponse à un « Oui » (Yann, 15 décembre).
 * Retirer la question avec la réponse garde l'alternance des tours ; les messages de même rôle qui
 * se retrouveraient côte à côte sont fondus en un seul.
 */
export function forgetAgendaRecitals(messages: Message[]): Message[] {
  const dropped = new Set<number>();
  messages.forEach((message, index) => {
    if (message.role !== "assistant") return;
    if (
      !isAgendaRecital(message.content) &&
      !isFailedProposal(message.content) &&
      !isRefusedNavigation(message.content)
    )
      return;
    dropped.add(index);
    // Seulement la question qui précède immédiatement : « donne-moi les tâches » n'a plus d'objet
    // sans sa réponse.
    if (messages[index - 1]?.role === "user") dropped.add(index - 1);
  });
  if (dropped.size === 0) return messages;

  const kept: Message[] = [];
  messages.forEach((message, index) => {
    if (dropped.has(index)) return;
    const previous = kept[kept.length - 1];
    if (previous !== undefined && previous.role === message.role) {
      kept[kept.length - 1] = { ...previous, content: `${previous.content}\n\n${message.content}` };
      return;
    }
    kept.push(message);
  });
  return kept;
}
