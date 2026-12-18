import type { AgreementHandler } from "./conversation.service.js";

/**
 * Le pont par lequel `feature/assistant` donne au domaine le moyen de valider une proposition.
 *
 * `domain/conversation` décide qu'un « ok » est un accord ; l'appliquer (créer les listes, poser le
 * rendez-vous) vit dans `feature/assistant`, qui dépend du domaine et non l'inverse. Le rappel est
 * donc posé ici par la couche feature au démarrage, et lu par le domaine à chaque message.
 */
export const agreementBridge: { accept: AgreementHandler | null } = { accept: null };
