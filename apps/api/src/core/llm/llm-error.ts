import type { HTTPException } from "hono/http-exception";
import { httpError } from "../http.js";

/**
 * Traduction des échecs du moteur IA en erreurs HTTP présentables.
 *
 * Fichier séparé de l'adaptateur pour une raison concrète et non de découpage :
 * `gateway.provider.ts` importe le SDK `ai`. Un test qui passerait par lui
 * entraînerait tout son arbre de dépendances dans Jest. Ici, la règle reste
 * couverte par des tests sans rien charger du SDK.
 */

/**
 * Profondeur d'emballage explorée. Deux niveaux suffisent aux formes connues
 * (`RetryError` → `lastError`, `NoOutputGeneratedError` → `cause`) ; la borne
 * est là pour qu'un cycle entre `cause` ne fasse pas boucler la traduction.
 */
const MAX_WRAPPING_DEPTH = 4;

/**
 * Statut HTTP renvoyé par le fournisseur, quand l'erreur en porte un.
 *
 * L'AI SDK emballe : un 429 du Gateway ressort en `RetryError` après trois
 * tentatives, et le statut ne vit plus que dans `lastError`. Sans cette
 * descente, un quota se présenterait comme une panne — exactement la confusion
 * que la traduction ci-dessous cherche à éviter.
 */
export function upstreamStatus(error: unknown, depth = 0): number | undefined {
  if (typeof error !== "object" || error === null || depth >= MAX_WRAPPING_DEPTH) return undefined;

  if ("statusCode" in error) {
    const { statusCode } = error as { statusCode: unknown };
    if (typeof statusCode === "number") return statusCode;
  }

  const { lastError, cause } = error as { lastError?: unknown; cause?: unknown };
  return upstreamStatus(lastError, depth + 1) ?? upstreamStatus(cause, depth + 1);
}

/**
 * L'appel a-t-il été coupé par l'un des délais de `gateway.provider.ts` ?
 *
 * L'AI SDK interrompt alors l'appel avec une `DOMException` nommée
 * `TimeoutError`, pour le délai total comme pour celui du premier jeton. Elle
 * ne porte aucun statut, et peut arriver emballée comme les autres échecs.
 */
function isTimeout(error: unknown, depth = 0): boolean {
  if (typeof error !== "object" || error === null || depth >= MAX_WRAPPING_DEPTH) return false;

  if ("name" in error && error.name === "TimeoutError") return true;

  const { lastError, cause } = error as { lastError?: unknown; cause?: unknown };
  return isTimeout(lastError, depth + 1) || isTimeout(cause, depth + 1);
}

/**
 * Seul le **statut** de l'erreur amont est lu, jamais son message : celui-ci
 * peut contenir des fragments de prompt, donc des données utilisateur. Le
 * détail complet part dans les logs serveur.
 *
 * Distinguer ces trois cas n'est pas cosmétique : un quota et une panne
 * appellent des gestes opposés de la part de l'utilisateur — patienter dans un
 * cas, recharger son compte dans l'autre. Les confondre sous un même « moteur
 * indisponible » le laisse attendre une panne qui ne se résoudra pas seule.
 */
export function toHttpException(error: unknown): HTTPException {
  // Un moteur lent n'est pas un moteur en panne : annoncer une indisponibilité
  // laissait l'utilisateur attendre qu'elle se résolve, alors qu'un nouvel
  // essai aboutit le plus souvent.
  if (isTimeout(error)) {
    return httpError(504, "Le moteur IA met trop de temps à répondre. Réessayez dans un instant.");
  }

  switch (upstreamStatus(error)) {
    // La limite atteinte est celle du fournisseur, partagée par tous les
    // utilisateurs : « trop de requêtes » accusait d'une rafale quelqu'un qui
    // venait d'envoyer son deuxième message. La limite propre à chacun a son
    // message à elle, dans `rate-limit.middleware.ts`.
    case 429:
      return httpError(
        429,
        "Le moteur IA est très sollicité en ce moment. Réessayez dans un instant.",
      );

    case 402:
      return httpError(402, "Le crédit du moteur IA est épuisé.");

    default:
      return httpError(503, "Le moteur IA est momentanément indisponible.");
  }
}

/**
 * Le Gateway ne connaît-il pas le modèle demandé ? Le catalogue des réglages est
 * tenu à la main : un identifiant retiré ou mal recopié ne doit pas laisser
 * l'assistant muet (élargissement du catalogue, 2 décembre).
 */
export function isUnknownModel(error: unknown, depth = 0): boolean {
  if (typeof error !== "object" || error === null || depth >= MAX_WRAPPING_DEPTH) return false;
  if ("name" in error && error.name === "GatewayModelNotFoundError") return true;
  const { lastError, cause } = error as { lastError?: unknown; cause?: unknown };
  return isUnknownModel(lastError, depth + 1) || isUnknownModel(cause, depth + 1);
}

/**
 * Le modèle choisi a-t-il échoué d'une façon que le modèle par défaut peut rattraper ?
 *
 * - un modèle inconnu du Gateway, ou une panne générique (503) : un modèle en préversion qui
 *   refuse la requête (Mistral 5 Flash, 20 décembre) ne doit pas laisser l'assistant muet ;
 * - un crédit épuisé (402) : le modèle par défaut est du palier gratuit, il répond encore ;
 * - une limite de débit (429) : seulement si le modèle par défaut est chez un autre éditeur, dont
 *   la limite n'est pas celle qui vient d'être atteinte.
 *
 * Pas pour un délai dépassé (504) : l'utilisateur a déjà attendu, un second essai le doublerait.
 */
export function canFallBackToDefault(
  error: unknown,
  requestedModel: string,
  defaultModel: string,
): boolean {
  if (isUnknownModel(error)) return true;
  switch (toHttpException(error).status) {
    case 503:
    case 402:
      return true;
    case 429:
      return requestedModel.split("/")[0] !== defaultModel.split("/")[0];
    default:
      return false;
  }
}
