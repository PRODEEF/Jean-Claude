import { MAX_FOLDER_DEPTH, type FolderTreeNode } from "./folder.schema";
import { moveFolderInTree, removeFolderFromTree, renameFolderInTree } from "./folder-tree";

const UUID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function node(n: number, name: string, children: FolderTreeNode[] = []): FolderTreeNode {
  return {
    id: UUID(n),
    name,
    parentId: null,
    category: null,
    purpose: "generic",
    color: null,
    position: n,
    createdByAssistant: false,
    workspaceId: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    children,
    conversationCount: 0,
  };
}

// Santé (1) > Mutuelle (2) ; Maison (3) ; Admin (4) > Assurances (5) > Auto (6)
const TREE = (): FolderTreeNode[] => [
  node(1, "Santé", [node(2, "Mutuelle")]),
  node(3, "Maison"),
  node(4, "Admin", [node(5, "Assurances", [node(6, "Auto")])]),
];

const names = (tree: FolderTreeNode[]): string[] =>
  tree.flatMap((n) => [n.name, ...names(n.children).map((c) => `${n.name}>${c}`)]);

describe("renameFolderInTree", () => {
  it("renomme un dossier à n'importe quel niveau, sans toucher aux autres", () => {
    expect(names(renameFolderInTree(TREE(), UUID(5), "Contrats"))).toEqual([
      "Santé",
      "Santé>Mutuelle",
      "Maison",
      "Admin",
      "Admin>Contrats",
      "Admin>Contrats>Auto",
    ]);
  });

  it("rend l'arbre inchangé pour un identifiant inconnu", () => {
    expect(names(renameFolderInTree(TREE(), UUID(99), "x"))).toEqual(names(TREE()));
  });
});

describe("removeFolderFromTree", () => {
  it("retire le dossier et ses descendants, et dit lesquels pour délier leurs conversations", () => {
    const { tree, removedIds } = removeFolderFromTree(TREE(), UUID(4));

    expect(names(tree)).toEqual(["Santé", "Santé>Mutuelle", "Maison"]);
    expect(removedIds.sort()).toEqual([UUID(4), UUID(5), UUID(6)].sort());
  });

  it("retire un sous-dossier sans toucher à son parent", () => {
    const { tree, removedIds } = removeFolderFromTree(TREE(), UUID(2));

    expect(names(tree)).toContain("Santé");
    expect(names(tree)).not.toContain("Santé>Mutuelle");
    expect(removedIds).toEqual([UUID(2)]);
  });

  it("ne retire rien pour un identifiant inconnu", () => {
    expect(removeFolderFromTree(TREE(), UUID(99)).removedIds).toEqual([]);
  });
});

describe("moveFolderInTree", () => {
  it("déplace un dossier sous un autre, avec ses descendants", () => {
    expect(names(moveFolderInTree(TREE(), UUID(5), UUID(1)))).toEqual([
      "Santé",
      "Santé>Mutuelle",
      "Santé>Assurances",
      "Santé>Assurances>Auto",
      "Maison",
      "Admin",
    ]);
  });

  it("remonte un sous-dossier à la racine, en dernier, avec son nouveau parent à jour", () => {
    const moved = moveFolderInTree(TREE(), UUID(2), null);

    expect(names(moved)).toEqual([
      "Santé",
      "Maison",
      "Admin",
      "Admin>Assurances",
      "Admin>Assurances>Auto",
      "Mutuelle",
    ]);
    expect(moved[moved.length - 1]?.parentId).toBeNull();
  });

  it("renseigne le parent du dossier déplacé", () => {
    const moved = moveFolderInTree(TREE(), UUID(3), UUID(1));

    expect(moved[0]?.children.find((c) => c.id === UUID(3))?.parentId).toBe(UUID(1));
  });

  it("refuse de le déplacer sous lui-même ou sous l'un de ses descendants", () => {
    expect(moveFolderInTree(TREE(), UUID(4), UUID(4))).toEqual(TREE());
    expect(moveFolderInTree(TREE(), UUID(4), UUID(6))).toEqual(TREE());
  });

  it("refuse un déplacement qui dépasserait la profondeur maximale", () => {
    let deep = node(60, "Fond");
    for (let n = 1; n < MAX_FOLDER_DEPTH; n += 1) deep = node(60 + n, `Niveau ${n}`, [deep]);
    const tree = [deep, node(1, "Autre")];

    // La chaîne occupe déjà tous les niveaux : y poser « Autre » en dessous les dépasse.
    const bottom = (n: FolderTreeNode): FolderTreeNode =>
      n.children[0] ? bottom(n.children[0]) : n;
    expect(moveFolderInTree(tree, UUID(1), bottom(deep).id)).toEqual(tree);
  });

  it("rend l'arbre inchangé pour un dossier ou un parent inconnu", () => {
    expect(moveFolderInTree(TREE(), UUID(99), UUID(1))).toEqual(TREE());
    expect(moveFolderInTree(TREE(), UUID(3), UUID(99))).toEqual(TREE());
  });
});
