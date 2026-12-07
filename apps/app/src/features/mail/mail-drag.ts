import { useEffect, useRef, type RefObject } from "react";
import { Platform, type View } from "react-native";
import { movableTo, type MailMoveTarget } from "@jc/domain";

/**
 * Glisser des mails vers un dossier de l'arbre de gauche (Yann, 6 décembre).
 *
 * Web seulement, comme le rangement des dossiers et des listes : au doigt, le geste se confond avec
 * le défilement de la liste. Sur téléphone, « Déplacer » reste dans la lecture du mail.
 *
 * Type nommé : une image ou un texte lâché sur un dossier ne doit pas déplacer de mail.
 */
const MAIL_MIME = "application/x-jean-claude-mail";

/**
 * Glisser en cours, lu par les cibles : `dataTransfer.getData` est vide pendant le survol, le
 * navigateur ne livrant la charge qu'au dépôt.
 */
let activeTargets: MailMoveTarget[] | null = null;

/** Les mails qu'on tient en ce moment, ou `null` si rien n'est glissé. */
export function activeMailDrag(): MailMoveTarget[] | null {
  return activeTargets;
}

/**
 * Rend une ligne de la liste saisissable. `getTargets` est relu au départ du geste : tenir un mail
 * de la sélection emporte toute la sélection, tenir un autre mail emporte celui-là seul.
 */
export function useMailDragSource(
  rowRef: RefObject<View | null>,
  enabled: boolean,
  getTargets: () => MailMoveTarget[],
): void {
  const latest = useRef(getTargets);
  latest.current = getTargets;

  useEffect(() => {
    if (Platform.OS !== "web" || !enabled) return;
    const row = rowRef.current as unknown as HTMLElement | null;
    if (!row) return;

    const start = (event: DragEvent) => {
      const targets = latest.current();
      if (!event.dataTransfer || targets.length === 0) return;
      event.dataTransfer.setData(MAIL_MIME, String(targets.length));
      event.dataTransfer.effectAllowed = "move";
      activeTargets = targets;
      // Opacité posée sur le nœud, pas via un état : un rendu au milieu du geste remplacerait le
      // nœud et le navigateur annulerait le dépôt.
      row.style.opacity = "0.5";
    };
    const end = () => {
      activeTargets = null;
      row.style.opacity = "";
    };

    row.setAttribute("draggable", "true");
    row.addEventListener("dragstart", start);
    row.addEventListener("dragend", end);
    return () => {
      row.style.opacity = "";
      row.removeAttribute("draggable");
      row.removeEventListener("dragstart", start);
      row.removeEventListener("dragend", end);
    };
  }, [enabled, rowRef]);
}

/**
 * Cible de dépôt : un dossier d'une boîte. Elle ne s'allume que si au moins un des mails tenus peut
 * y aller (`movableTo`), et le dépôt ne rend à `onDrop` que ceux-là.
 */
export function useMailDropZone(
  enabled: boolean,
  accountId: string,
  folder: string,
  onDrop: (targets: MailMoveTarget[]) => void,
): RefObject<View | null> {
  const zoneRef = useRef<View | null>(null);
  const latest = useRef({ accountId, folder, onDrop });
  latest.current = { accountId, folder, onDrop };

  useEffect(() => {
    if (Platform.OS !== "web" || !enabled) return;
    const zone = zoneRef.current as unknown as HTMLElement | null;
    if (!zone) return;

    const accepted = (event: DragEvent): MailMoveTarget[] => {
      if (!activeTargets || !event.dataTransfer?.types.includes(MAIL_MIME)) return [];
      return movableTo(activeTargets, latest.current.accountId, latest.current.folder);
    };
    const clear = () => {
      zone.style.outline = "";
      zone.style.outlineOffset = "";
    };
    const over = (event: DragEvent) => {
      if (accepted(event).length === 0 || !event.dataTransfer) {
        clear();
        return;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      zone.style.outline = "2px dashed currentColor";
      zone.style.outlineOffset = "-2px";
    };
    const drop = (event: DragEvent) => {
      const targets = accepted(event);
      clear();
      if (targets.length === 0) return;
      event.preventDefault();
      latest.current.onDrop(targets);
    };

    zone.addEventListener("dragover", over);
    zone.addEventListener("dragleave", clear);
    zone.addEventListener("drop", drop);
    return () => {
      clear();
      zone.removeEventListener("dragover", over);
      zone.removeEventListener("dragleave", clear);
      zone.removeEventListener("drop", drop);
    };
  }, [enabled]);

  return zoneRef;
}
