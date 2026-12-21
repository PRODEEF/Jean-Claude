import { canFallBackToDefault, isUnknownModel, toHttpException } from "./llm-error.js";

/**
 * Forme d'une erreur du SDK `ai` : un objet portant `statusCode` et un message
 * qui peut citer le prompt. On ne construit pas une vraie `APICallError` ici —
 * l'importer ferait entrer tout l'arbre du SDK dans Jest.
 */
function upstreamError(statusCode: number) {
  return Object.assign(new Error("Prompt: « ma mutuelle rembourse-t-elle... » — quota exceeded"), {
    statusCode,
  });
}

describe("toHttpException", () => {
  it("distingue un quota dépassé d'une panne", () => {
    const exception = toHttpException(upstreamError(429));

    expect(exception.status).toBe(429);
    expect(exception.message).toContain("Réessayez");
  });

  it("signale un crédit épuisé, que patienter ne résoudra pas", () => {
    const exception = toHttpException(upstreamError(402));

    expect(exception.status).toBe(402);
    expect(exception.message).toContain("crédit");
  });

  it("lit le statut d'un échec emballé par les réessais du SDK", () => {
    const retryError = Object.assign(new Error("Failed after 3 attempts."), {
      reason: "maxRetriesExceeded",
      lastError: upstreamError(429),
    });

    expect(toHttpException(retryError).status).toBe(429);
  });

  it("lit le statut d'un échec emballé dans une cause", () => {
    const wrapped = new Error("No output generated.", { cause: upstreamError(402) });

    expect(toHttpException(wrapped).status).toBe(402);
  });

  it("distingue un délai dépassé d'une panne", () => {
    const timeout = new DOMException("Total timeout of 60000ms exceeded", "TimeoutError");
    const exception = toHttpException(timeout);

    expect(exception.status).toBe(504);
    expect(exception.message).toContain("trop de temps");
  });

  it("reconnaît un délai dépassé emballé dans une cause", () => {
    const wrapped = new Error("No output generated.", {
      cause: new DOMException("First chunk timeout of 15000ms exceeded", "TimeoutError"),
    });

    expect(toHttpException(wrapped).status).toBe(504);
  });

  it("ne boucle pas sur une chaîne de causes cyclique", () => {
    const first: { cause?: unknown } = new Error("premier");
    const second = new Error("second", { cause: first });
    first.cause = second;

    expect(toHttpException(first).status).toBe(503);
  });

  it("retombe sur une indisponibilité générique pour tout autre échec", () => {
    expect(toHttpException(upstreamError(500)).status).toBe(503);
    expect(toHttpException(new Error("réseau coupé")).status).toBe(503);
    expect(toHttpException(undefined).status).toBe(503);
  });

  it("ne reprend jamais le message du fournisseur, qui peut citer le prompt", () => {
    const exception = toHttpException(upstreamError(429));

    expect(exception.message).not.toContain("mutuelle");
    expect(exception.message).not.toContain("quota exceeded");
  });
});

describe("isUnknownModel", () => {
  it("reconnaît un modèle que le Gateway ne connaît pas, même emballé", () => {
    const notFound = Object.assign(new Error("model not found"), {
      name: "GatewayModelNotFoundError",
    });
    expect(isUnknownModel(notFound)).toBe(true);
    expect(isUnknownModel({ lastError: { cause: notFound } })).toBe(true);
  });

  it("ne confond pas une autre panne avec un modèle inconnu", () => {
    expect(isUnknownModel(Object.assign(new Error("quota"), { statusCode: 429 }))).toBe(false);
    expect(isUnknownModel(null)).toBe(false);
  });
});

describe("canFallBackToDefault", () => {
  const CHOSEN = "mistral/mistral-5-flash";
  const DEFAULT = "mistral/ministral-14b";
  const status = (code: number) => Object.assign(new Error("amont"), { statusCode: code });

  it("accepte une panne générique du modèle choisi", () => {
    expect(canFallBackToDefault(new Error("refus"), CHOSEN, DEFAULT)).toBe(true);
  });

  it("accepte un modèle inconnu du Gateway", () => {
    const notFound = Object.assign(new Error("inconnu"), { name: "GatewayModelNotFoundError" });
    expect(canFallBackToDefault(notFound, CHOSEN, DEFAULT)).toBe(true);
  });

  it("accepte un crédit épuisé : le modèle par défaut est du palier gratuit", () => {
    expect(canFallBackToDefault(status(402), "anthropic/claude-opus-5.5", DEFAULT)).toBe(true);
  });

  it("accepte une limite de débit quand le modèle par défaut est chez un autre éditeur", () => {
    expect(canFallBackToDefault(status(429), "openai/gpt-5.5", DEFAULT)).toBe(true);
  });

  it("refuse une limite de débit du même éditeur : la même limite attend le modèle par défaut", () => {
    expect(canFallBackToDefault(status(429), CHOSEN, DEFAULT)).toBe(false);
  });

  it("refuse un délai dépassé : l'utilisateur a déjà attendu", () => {
    const timeout = Object.assign(new Error("trop long"), { name: "TimeoutError" });
    expect(canFallBackToDefault(timeout, CHOSEN, DEFAULT)).toBe(false);
  });
});
