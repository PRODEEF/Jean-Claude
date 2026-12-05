import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  moveFolderInTree,
  removeFolderFromTree,
  renameFolderInTree,
  type Conversation,
  type CreateFolder,
  type FolderTreeNode,
  type Paginated,
  type UpdateFolder,
} from "@jc/domain";
import { ApiError } from "@jc/api-client";
import { api } from "@/shared/lib/api";
import { putBack, showFirst } from "@/shared/lib/optimistic-cache";

/**
 * Mutations de dossier : création, renommage, déplacement, suppression.
 *
 * Toutes invalident `["conversations"]` autant que `["folders"]`. Ce n'est
 * pas de la prudence : supprimer un dossier ne supprime pas les conversations
 * qu'il contenait, il les délie (A.1). Leur `folderIds` change côté serveur, et
 * la barre latérale doit les reclasser en « Sans dossier » sans rechargement.
 */
export function useFolderActions() {
  const queryClient = useQueryClient();

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["folders"] }),
      queryClient.invalidateQueries({ queryKey: ["conversations"] }),
    ]);
  };

  const create = useMutation({
    mutationFn: (input: CreateFolder) => api.folders.create(input),
    onSuccess: refresh,
  });

  // Renommer, déplacer et supprimer montrent leur résultat tout de suite et
  // reviennent en arrière si le serveur refuse (profondeur, homonyme…). La
  // relecture qui suit remet les compteurs d'aplomb.
  const showTree = (change: (tree: FolderTreeNode[]) => FolderTreeNode[]) =>
    showFirst<FolderTreeNode[]>(queryClient, ["folders"], change);

  const rename = useMutation({
    mutationFn: (variables: { id: string; patch: UpdateFolder }) =>
      api.folders.update(variables.id, variables.patch),
    onMutate: ({ id, patch }) =>
      showTree((tree) =>
        patch.name === undefined ? tree : renameFolderInTree(tree, id, patch.name),
      ),
    onError: (_error, _variables, context) => putBack(queryClient, context),
    onSettled: refresh,
  });

  // Distincte de `rename` bien qu'elle appelle la même route : un déplacement
  // en cours ne doit pas rendre le renommage inerte, et l'inverse non plus.
  const move = useMutation({
    mutationFn: (variables: { id: string; parentId: string | null }) =>
      api.folders.update(variables.id, { parentId: variables.parentId }),
    onMutate: ({ id, parentId }) => showTree((tree) => moveFolderInTree(tree, id, parentId)),
    onError: (_error, _variables, context) => putBack(queryClient, context),
    onSettled: refresh,
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.folders.remove(id),
    onMutate: async (id) => {
      // Les conversations du dossier, et de ses sous-dossiers, ne sont pas
      // supprimées : elles sont déliées (A.1) et passent en « Sans dossier ».
      let removedIds: string[] = [];
      const folders = await showTree((tree) => {
        const result = removeFolderFromTree(tree, id);
        if (result.removedIds.length > removedIds.length) removedIds = result.removedIds;
        return result.tree;
      });
      const conversations = await showFirst<Paginated<Conversation>>(
        queryClient,
        ["conversations"],
        (page) => ({
          ...page,
          items: page.items.map((conversation) => ({
            ...conversation,
            folderIds: conversation.folderIds.filter((folderId) => !removedIds.includes(folderId)),
          })),
        }),
        // `exact` : le canal permanent (`["conversations", "assistant"]`) n'est pas une page.
        true,
      );
      return { previous: folders.previous, conversations };
    },
    onError: (_error, _id, context) => {
      putBack(queryClient, context);
      putBack(queryClient, context?.conversations);
    },
    onSettled: refresh,
  });

  return { create, rename, move, remove };
}

/**
 * Ce qu'on peut montrer d'un déplacement raté.
 *
 * Nos 4xx portent un message écrit pour l'utilisateur — profondeur dépassée,
 * dossier homonyme. Tout le reste est une panne : la dire en clair reviendrait
 * à afficher une erreur du fournisseur, qui peut porter des fragments de
 * requête.
 */
export function moveErrorMessage(cause: Error): string {
  if (cause instanceof ApiError && cause.status >= 400 && cause.status < 500) return cause.message;
  return "Le déplacement a échoué. Réessayez dans un instant.";
}
