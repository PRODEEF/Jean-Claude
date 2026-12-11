import { useEffect, useRef, type RefObject } from "react";
import { Platform, type View } from "react-native";
import { TASK_ROW_MIME, activeTaskRowDrag } from "@/features/todo/task-row-drag";

/**
 * Glisser-déposer d'une liste vers un moment d'un jour, dans la vue Todo.
 *
 * Type nommé, comme pour les lignes de tâche : une image ou un texte lâché sur
 * un moment ne doit pas dater une liste.
 */
const LIST_MIME = "application/x-jean-claude-list";

/**
 * Glisser en cours, lu par les cibles : `dataTransfer.getData` est vide
 * pendant le survol, le navigateur ne livrant la charge qu'au dépôt.
 */
let activeListId: string | null = null;
/** Date de la série qu'on tient, quand la liste se répète : le dépôt s'en sert pour ne déplacer qu'elle. */
let activeOccurrenceAt: string | undefined;

/**
 * Poignée de la liste : seule elle est déplaçable. La carte entière l'étant,
 * on ne pourrait plus sélectionner le texte ni cocher une tâche sans risque
 * de déplacer la liste.
 *
 * Web seulement, comme le rangement des dossiers : au doigt, le geste se
 * confond avec le défilement de la page.
 */
export function useListDragHandle(
  listId: string,
  enabled: boolean,
  occurrenceAt?: string,
): { cardRef: RefObject<View | null>; gripRef: RefObject<View | null> } {
  const cardRef = useRef<View | null>(null);
  const gripRef = useRef<View | null>(null);

  // Repère des cibles de dépôt, posé même sur une carte qu'on ne peut pas déplacer : elles
  // y lisent d'où elle se tient pour ranger ce qu'on lâche.
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const card = cardRef.current as unknown as HTMLElement | null;
    if (!card) return;
    card.dataset["dueList"] = listId;
    return () => {
      delete card.dataset["dueList"];
    };
  }, [listId]);

  useEffect(() => {
    if (Platform.OS !== "web" || !enabled) return;

    const card = cardRef.current as unknown as HTMLElement | null;
    // Sans poignée, l'élément entier se saisit : une pastille du calendrier n'a
    // ni texte à sélectionner ni case à cocher.
    const grip = (gripRef.current as unknown as HTMLElement | null) ?? card;
    if (!card || !grip) return;

    const start = (event: DragEvent) => {
      if (!event.dataTransfer) return;
      event.dataTransfer.setData(LIST_MIME, listId);
      event.dataTransfer.effectAllowed = "move";
      // L'image suivie est la carte entière : on voit ce qu'on déplace.
      const rect = card.getBoundingClientRect();
      event.dataTransfer.setDragImage(card, event.clientX - rect.left, event.clientY - rect.top);
      activeListId = listId;
      activeOccurrenceAt = occurrenceAt;
      // Opacité posée sur le nœud, pas via un état : un rendu au milieu du
      // geste remplacerait le nœud et le navigateur annulerait le dépôt.
      card.style.opacity = "0.5";
    };

    const end = () => {
      if (activeListId === listId) activeListId = null;
      card.style.opacity = "";
    };

    grip.setAttribute("draggable", "true");
    grip.style.cursor = "grab";
    grip.style.userSelect = "none";
    grip.addEventListener("dragstart", start);
    grip.addEventListener("dragend", end);

    return () => {
      card.style.opacity = "";
      grip.removeAttribute("draggable");
      grip.removeEventListener("dragstart", start);
      grip.removeEventListener("dragend", end);
      if (activeListId === listId) activeListId = null;
    };
  }, [enabled, listId, occurrenceAt]);

  return { cardRef, gripRef };
}

/** Ce qu'on glisse vers un jour : une liste entière, ou une seule de ses tâches. */
export type DayDrag =
  | { kind: "list"; listId: string; occurrenceAt?: string }
  | { kind: "task"; listId: string; taskId: string };

function currentDrag(event: DragEvent): DayDrag | null {
  const types = event.dataTransfer?.types;
  if (activeListId && types?.includes(LIST_MIME)) {
    return {
      kind: "list",
      listId: activeListId,
      ...(activeOccurrenceAt ? { occurrenceAt: activeOccurrenceAt } : {}),
    };
  }
  const row = activeTaskRowDrag();
  // Une ligne sans identifiant n'est pas encore enregistrée : rien à dater.
  if (row && types?.includes(TASK_ROW_MIME) && row.key !== "draft") {
    return { kind: "task", listId: row.listId, taskId: row.key };
  }
  return null;
}

/**
 * Où tombe ce qu'on tient dans un moment : les cartes de liste (`data-due-list`) au-dessus du curseur.
 * Le curseur seul ne dit rien à l'appelant, qui ne connaît pas la position des cartes à l'écran.
 */
export type DropPlace = { above: string[] };

function placeOf(zone: HTMLElement, drag: DayDrag, clientY: number): DropPlace {
  const above: string[] = [];
  for (const card of Array.from(zone.querySelectorAll<HTMLElement>("[data-due-list]"))) {
    const id = card.dataset["dueList"];
    // La liste qu'on tient ne compte pas : elle quitte sa place d'origine.
    if (!id || id === drag.listId) continue;
    const rect = card.getBoundingClientRect();
    if (rect.top + rect.height / 2 < clientY) above.push(id);
  }
  return { above };
}

/**
 * Cible de dépôt : un moment d'un jour.
 *
 * `accepts` dit si ce qu'on glisse peut y atterrir (jour révolu, même place) ;
 * la surbrillance passe par le nœud pour la même raison que l'opacité.
 */
export function useMomentDropZone(
  enabled: boolean,
  accepts: (drag: DayDrag, place: DropPlace) => boolean,
  onDrop: (drag: DayDrag, offsetY: number, place: DropPlace) => void,
  /** Ce qu'on tient passe au-dessus de la cible (`null` : plus rien) : de quoi tracer le trait d'insertion. */
  onHover?: (drag: DayDrag | null, place: DropPlace) => void,
): RefObject<View | null> {
  const zoneRef = useRef<View | null>(null);
  const latest = useRef({ accepts, onDrop, onHover });
  latest.current = { accepts, onDrop, onHover };

  useEffect(() => {
    if (Platform.OS !== "web" || !enabled) return;

    const zone = zoneRef.current as unknown as HTMLElement | null;
    if (!zone) return;

    const clear = () => {
      zone.style.outline = "";
      zone.style.outlineOffset = "";
      latest.current.onHover?.(null, { above: [] });
    };

    const over = (event: DragEvent) => {
      const drag = currentDrag(event);
      if (!drag || !event.dataTransfer) return;
      const place = placeOf(zone, drag, event.clientY);
      if (!latest.current.accepts(drag, place)) {
        clear();
        return;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      zone.style.outline = "2px dashed currentColor";
      zone.style.outlineOffset = "2px";
      latest.current.onHover?.(drag, place);
    };

    // Passer d'un élément à l'autre de la zone fait aussi « quitter » le premier : seul compte
    // le départ de la zone elle-même, sans quoi le trait clignoterait.
    const leave = (event: DragEvent) => {
      const next = event.relatedTarget;
      if (next instanceof Node && zone.contains(next)) return;
      clear();
    };

    const drop = (event: DragEvent) => {
      const drag = currentDrag(event);
      clear();
      if (!drag) return;
      const place = placeOf(zone, drag, event.clientY);
      if (!latest.current.accepts(drag, place)) return;
      event.preventDefault();
      // Ordonnée du lâcher dans la cible : la grille horaire en tire l'heure.
      latest.current.onDrop(drag, event.clientY - zone.getBoundingClientRect().top, place);
    };

    zone.addEventListener("dragover", over);
    zone.addEventListener("dragleave", leave);
    zone.addEventListener("drop", drop);

    return () => {
      clear();
      zone.removeEventListener("dragover", over);
      zone.removeEventListener("dragleave", leave);
      zone.removeEventListener("drop", drop);
    };
  }, [enabled]);

  return zoneRef;
}
