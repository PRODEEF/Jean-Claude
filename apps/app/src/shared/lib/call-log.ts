import { useSyncExternalStore } from "react";
import {
  anonymizePath,
  functionRegion,
  parseServerTiming,
  pushCall,
  type ApiCall,
} from "@jc/domain";

/**
 * Mémoire des derniers appels à l'API, lue par la page « Diagnostic de vitesse ».
 *
 * Gardée en mémoire seulement : rien n'est écrit ni envoyé, un rechargement la vide.
 */
let calls: ApiCall[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function record(call: Omit<ApiCall, "id">): void {
  calls = pushCall(calls, { ...call, id: nextId++ });
  for (const listener of listeners) listener();
}

/**
 * Enveloppe un `fetch` : chronomètre l'appel jusqu'à l'arrivée des en-têtes (pour un flux,
 * c'est le délai avant le premier octet) et le consigne. La réponse est rendue telle quelle.
 */
export function withCallLog(inner: typeof fetch): typeof fetch {
  return async (input, init) => {
    const started = performance.now();
    const target =
      typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const method = (init?.method ?? "GET").toUpperCase();
    const path = anonymizePath(safePathname(target));

    try {
      const response = await inner(input, init);
      record({
        method,
        path,
        status: response.status,
        totalMs: Math.round(performance.now() - started),
        steps: parseServerTiming(response.headers.get("Server-Timing")),
        region: functionRegion(response.headers.get("X-Vercel-Id")),
      });
      return response;
    } catch (error) {
      record({
        method,
        path,
        status: null,
        totalMs: Math.round(performance.now() - started),
        steps: [],
        region: null,
      });
      throw error;
    }
  };
}

function safePathname(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return "";
  }
}

export function useCallLog(): ApiCall[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => calls,
    () => calls,
  );
}

export function clearCallLog(): void {
  calls = [];
  for (const listener of listeners) listener();
}
