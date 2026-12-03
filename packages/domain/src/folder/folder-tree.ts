import { MAX_FOLDER_DEPTH, type FolderTreeNode } from "./folder.schema";

/**
 * Ce que l'arborescence affichée devient quand un geste sur un dossier réussit,
 * calculé côté client pour que l'écran réponde sans attendre le serveur.
 *
 * Seule la forme de l'arbre est reproduite : le serveur reste juge (profondeur,
 * homonymes) et sa relecture, qui suit tout de suite, remet les compteurs de
 * conversations d'aplomb — ils ne sont pas recalculés ici, une conversation
 * pouvant appartenir à plusieurs dossiers (§5.2, A.1).
 */

function mapTree(
  tree: FolderTreeNode[],
  change: (node: FolderTreeNode) => FolderTreeNode,
): FolderTreeNode[] {
  return tree.map((node) => {
    const next = change(node);
    return { ...next, children: mapTree(next.children, change) };
  });
}

export function renameFolderInTree(
  tree: FolderTreeNode[],
  id: string,
  name: string,
): FolderTreeNode[] {
  return mapTree(tree, (node) => (node.id === id ? { ...node, name } : node));
}

function collectIds(node: FolderTreeNode): string[] {
  return [node.id, ...node.children.flatMap(collectIds)];
}

function find(tree: FolderTreeNode[], id: string): FolderTreeNode | null {
  for (const node of tree) {
    if (node.id === id) return node;
    const inside = find(node.children, id);
    if (inside) return inside;
  }
  return null;
}

/**
 * Retire un dossier et tout ce qu'il contient. `removedIds` dit lesquels, pour
 * délier de la même façon leurs conversations : supprimer un dossier ne supprime
 * pas les conversations, il les délie (A.1).
 */
export function removeFolderFromTree(
  tree: FolderTreeNode[],
  id: string,
): { tree: FolderTreeNode[]; removedIds: string[] } {
  const target = find(tree, id);
  if (!target) return { tree, removedIds: [] };

  const drop = (nodes: FolderTreeNode[]): FolderTreeNode[] =>
    nodes
      .filter((node) => node.id !== id)
      .map((node) => ({ ...node, children: drop(node.children) }));

  return { tree: drop(tree), removedIds: collectIds(target) };
}

function height(node: FolderTreeNode): number {
  return 1 + node.children.reduce((deepest, child) => Math.max(deepest, height(child)), 0);
}

/** Niveau d'un dossier : 1 pour un dossier racine. `null` s'il n'y est pas. */
function levelOf(tree: FolderTreeNode[], id: string, level = 1): number | null {
  for (const node of tree) {
    if (node.id === id) return level;
    const inside = levelOf(node.children, id, level + 1);
    if (inside !== null) return inside;
  }
  return null;
}

/**
 * Déplace un dossier sous un autre (`null` : à la racine), en queue de ses
 * nouveaux voisins. L'arbre est rendu tel quel si le déplacement est impossible
 * — vers lui-même ou l'un de ses descendants, ou au-delà de `MAX_FOLDER_DEPTH` :
 * le serveur refuse alors et l'écran le dit, sans qu'on ait rien montré de faux.
 */
export function moveFolderInTree(
  tree: FolderTreeNode[],
  id: string,
  parentId: string | null,
): FolderTreeNode[] {
  const moved = find(tree, id);
  if (!moved) return tree;

  if (parentId !== null) {
    if (collectIds(moved).includes(parentId)) return tree;
    const parentLevel = levelOf(tree, parentId);
    if (parentLevel === null || parentLevel + height(moved) > MAX_FOLDER_DEPTH) return tree;
  } else if (height(moved) > MAX_FOLDER_DEPTH) {
    return tree;
  }

  const placed: FolderTreeNode = { ...moved, parentId };
  const without = removeFolderFromTree(tree, id).tree;

  if (parentId === null) return [...without, placed];

  return mapTree(without, (node) =>
    node.id === parentId ? { ...node, children: [...node.children, placed] } : node,
  );
}
