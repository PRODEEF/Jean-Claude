import type { QueryClient, QueryKey } from "@tanstack/react-query";

/**
 * Montre le résultat d'un geste avant la réponse du serveur, et garde de quoi
 * revenir en arrière s'il refuse.
 *
 * Toutes les entrées de cache qui commencent par `queryKey` sont changées, y
 * compris celles qu'une autre fenêtre ou un autre espace a chargées. Avec
 * `exact`, seule l'entrée de cette clé l'est : `["conversation", id]` est aussi
 * le début de la clé des messages de la conversation, d'une tout autre forme. Les requêtes
 * en vol sont annulées d'abord : leur réponse, arrivée après, écraserait ce
 * qu'on vient d'afficher par l'état d'avant le geste.
 */
export async function showFirst<T>(
  queryClient: QueryClient,
  queryKey: QueryKey,
  change: (data: T) => T,
  exact = false,
): Promise<{ previous: [QueryKey, T | undefined][] }> {
  await queryClient.cancelQueries({ queryKey, exact });
  const previous = queryClient.getQueriesData<T>({ queryKey, exact });
  queryClient.setQueriesData<T>({ queryKey, exact }, (data) =>
    data === undefined ? data : change(data),
  );
  return { previous };
}

/** Remet le cache comme `showFirst` l'avait trouvé. */
export function putBack<T>(
  queryClient: QueryClient,
  context: { previous: [QueryKey, T | undefined][] } | undefined,
): void {
  for (const [key, data] of context?.previous ?? []) queryClient.setQueryData(key, data);
}
