import { memo, useCallback, useEffect, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type TextInputKeyPressEventData,
} from "react-native";
import { ChevronsLeft, ChevronsRight, NotebookPen } from "lucide-react-native";
import type { Task, TaskListWithTasks } from "@jc/domain";
import {
  dateOfCalendarDay,
  MAX_TASK_GAP,
  pasteIntoTitle,
  rangeKeys,
  removeRows,
  rowsAsText,
  splitTaskLines,
  TASK_TITLE_MAX,
} from "@jc/domain";
import { formatDayLabel, formatFullDay } from "@/shared/lib/dates";
import { FONT_FAMILY } from "@/shared/lib/fonts";
import { cn } from "@/shared/lib/utils";
import { titleMatchesQuery } from "@/shared/lib/tasks";
import { useReplaceTasks, useTaskActions } from "@/shared/hooks/use-task-lists";
import { Icon } from "@/shared/ui/icon";
import { Text } from "@/shared/ui/text";
import { useTheme } from "@/shared/providers/theme-provider";
import {
  TaskRowBlankZone,
  TaskRowCheckbox,
  TaskRowGrip,
  taskRowStyle,
  useTaskRowHeight,
} from "@/shared/ui/task-list-card";
import { reorderTaskRows, taskDropIndex, useTaskRowDrag } from "./task-row-drag";

/** Délai avant d'enregistrer une frappe. Un mot se tape plus vite que ça. */
const AUTOSAVE_DELAY = 700;

/**
 * Une ligne de l'éditeur.
 *
 * `id` est absent tant que la ligne n'a pas été enregistrée. `key` lui survit :
 * c'est elle qui garde le focus au même endroit quand la sauvegarde renvoie
 * enfin l'identifiant du serveur.
 */
type Row = { key: string; id?: string; title: string; depth: 0 | 1; done: boolean };

export type TaskListEditorProps = {
  list: TaskListWithTasks;
  /** Recherche en cours : les lignes qui y répondent sont mises en avant. */
  query: string;
  /** Ouvre le détail d'une tâche — ses notes et son échéance. */
  onOpenTask: (task: Task) => void;
  /**
   * Tâches montrées, quand la liste n'est là que pour le jour de certaines
   * d'entre elles. Absentes, l'éditeur tient la liste entière.
   */
  visibleTaskIds?: readonly string[];
  /**
   * Jour des lignes nouvelles, quand on écrit depuis un autre jour que
   * l'échéance de la liste. Sans lui, elles la rejoindraient.
   */
  dueOnForNew?: string;
  /**
   * Texte de la dernière ligne, vide, qui ajoute une sous-tâche. Absent, « Ajouter une
   * tâche » ; vide (`""`), la ligne reste totalement vierge : dans la Todo du calendrier, la ligne
   * « Ajouter une tâche » de la journée étant celle des tâches principales (Yann, 15 décembre :
   * plus de « … », une zone vierge où l'on clique).
   */
  addPlaceholder?: string;
};

/**
 * Contenu d'une todoliste, édité comme on écrit dans une zone de texte.
 *
 * Une ligne vaut une tâche, l'indentation vaut la filiation : c'est le modèle
 * de Things 3, de Todoist et de Notion (§4.2), et c'est ce qui permet de vider
 * sa tête d'un trait sans quitter le clavier. Entrée ouvre la ligne suivante,
 * Retour arrière sur une ligne vide la referme, Tabulation la range sous la
 * précédente.
 *
 * L'état vit ici et non dans le serveur à chaque frappe : la liste entière est
 * réécrite en un appel, au repos ou à la sortie du champ. Insérer une ligne au
 * milieu décale toutes les suivantes — l'envoyer geste par geste laisserait la
 * liste incohérente entre deux appels.
 *
 * L'ordre se change en glissant une ligne (web). Le même appel réécrit les
 * positions : c'est l'ordre du tableau qui les porte.
 */
/**
 * Mémoïsé : `ListsBoard` en rend une par todoliste, et un rafraîchissement
 * du cache ne doit pas redessiner celles dont le contenu n'a pas changé.
 */
export const TaskListEditor = memo(function TaskListEditor({
  list,
  query,
  onOpenTask,
  visibleTaskIds,
  dueOnForNew,
  addPlaceholder,
}: TaskListEditorProps) {
  const { palette } = useTheme();
  const { setTasksDone } = useTaskActions();
  const replaceTasks = useReplaceTasks(list.id);

  const [rows, setRows] = useState<Row[]>(() => seed(list, visibleTaskIds));
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  /** Trait d'insertion du glisser-déposer : index de la ligne devant laquelle on lâche. */
  const [insertBefore, setInsertBefore] = useState<number | null>(null);
  /** Niveau de la ligne tenue : le trait d'insertion en prend le retrait. */
  const [insertDepth, setInsertDepth] = useState<0 | 1>(0);

  const inputs = useRef(new Map<string, TextInput>());
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const listRef = useRef(list);
  listRef.current = list;
  const visibleRef = useRef(visibleTaskIds);
  visibleRef.current = visibleTaskIds;
  const dueOnRef = useRef(dueOnForNew);
  dueOnRef.current = dueOnForNew;
  const nextKey = useRef(0);
  /** Ligne à laquelle rendre le focus une fois l'état appliqué. */
  const pendingFocus = useRef<string | null>(null);
  /** Où poser le curseur dans la ligne qui reprend le focus ; absent, il reste où le navigateur le met. */
  const pendingCaret = useRef<number | null>(null);
  /** Dernière sélection connue du champ actif : sert à savoir si le curseur est en début de ligne. */
  const selection = useRef<{ key: string; start: number; end: number } | null>(null);
  /**
   * Lignes choisies comme on choisit du texte (glisser d'une ligne à l'autre,
   * Maj + flèches). Les lignes sont des champs séparés : le navigateur ne sait
   * pas sélectionner à travers plusieurs champs, la sélection est donc la nôtre.
   */
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const pickedRef = useRef(picked);
  pickedRef.current = picked;
  const anchor = useRef<string | null>(null);
  const cursor = useRef<string | null>(null);
  const container = useRef<View>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Sortie d'édition différée : le focus passe souvent d'une ligne à sa voisine. */
  const leaving = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Des frappes attendent d'être enregistrées : ne pas les écraser. */
  const dirty = useRef(false);
  const focused = useRef(false);
  /** Dernier contenu enregistré, pour ne pas réécrire une liste inchangée. */
  const saved = useRef(contentSignature(list.tasks));
  /** Dernier état du serveur déjà repris dans l'éditeur, complétion comprise. */
  const seeded = useRef(stateSignature(list.tasks));

  const makeKey = () => `local-${nextKey.current++}`;

  /**
   * Envoie le contenu au serveur, puis reprend les identifiants qu'il attribue.
   *
   * Sans cette reprise, chaque sauvegarde suivante renverrait les mêmes lignes
   * sans identifiant : le serveur les prendrait pour des lignes neuves et
   * effacerait au passage ce que l'éditeur ne transporte pas — la complétion
   * et les notes.
   */
  const flush = useCallback(
    (current: Row[]) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;

      const { written, gaps } = writtenRows(current);
      const dueOn = dueOnRef.current;
      const edited = written.map((row, at) => ({
        ...(row.id ? { id: row.id } : {}),
        title: row.title.trim(),
        depth: row.depth,
        gapBefore: gaps[at] ?? 0,
        // Seulement les lignes neuves : une ligne déjà là garde le jour que
        // le serveur lui connaît, et le renvoyer l'écraserait.
        ...(!row.id && dueOn ? { dueOn } : {}),
      }));
      const visible = visibleRef.current;
      const merged = visible
        ? mergeVisibleItems(listRef.current.tasks, new Set(visible), edited)
        : null;
      const items = merged?.items ?? edited;

      const sent = payloadSignature(items);
      if (sent === saved.current) {
        dirty.current = false;
        return;
      }

      dirty.current = false;
      replaceTasks.mutate(
        { items },
        {
          onSuccess: (tasks) => {
            saved.current = contentSignature(tasks);
            seeded.current = stateSignature(tasks);
            setFailed(false);
            setRows((now) => adopt(now, newIdsByKey(items, tasks, written)));
          },
          onError: () => {
            dirty.current = true;
            setFailed(true);
          },
        },
      );
    },
    [replaceTasks],
  );

  // Les frappes sont regroupées : une sauvegarde par pause, pas une par
  // caractère. Les gestes de structure, eux, partent tout de suite — ce sont
  // eux qui donnent son identifiant à une ligne neuve.
  const apply = (next: Row[], immediate: boolean) => {
    setRows(next);
    dirty.current = true;

    if (timer.current) clearTimeout(timer.current);
    timer.current = null;

    if (immediate) {
      flush(next);
      return;
    }

    // Une ligne déjà enregistrée qu'on vient de vider est en cours de
    // réécriture, pas de suppression — celle-ci se demande par Retour arrière.
    // L'enregistrer derrière le dos de qui tape l'effacerait du serveur avec sa
    // complétion et ses notes, et la retaper en créerait une neuve. Seul
    // l'enregistrement automatique attend : sortir du champ, lui, tranche.
    if (isBeingRewritten(next)) return;

    timer.current = setTimeout(() => flush(next), AUTOSAVE_DELAY);
  };

  // Rien n'est réécrit tant que l'utilisateur tape ou garde le curseur dans la
  // liste : le rechargement qui suit une sauvegarde lui reprendrait sa ligne
  // en cours de route.
  const serverSignature = stateSignature(list.tasks);
  useEffect(() => {
    if (dirty.current || focused.current || seeded.current === serverSignature) return;
    seeded.current = serverSignature;
    saved.current = contentSignature(list.tasks);
    setRows(seed(list, visibleRef.current));
  }, [list, serverSignature]);

  useEffect(() => {
    const key = pendingFocus.current;
    if (!key) return;
    pendingFocus.current = null;
    const input = inputs.current.get(key);
    input?.focus();
    const caret = pendingCaret.current;
    pendingCaret.current = null;
    if (caret !== null && input) {
      // Sur le web, la référence est l'élément du navigateur, qui n'a pas `setSelection`.
      const node: unknown = input;
      if (Platform.OS === "web" && node instanceof HTMLInputElement) {
        node.setSelectionRange(caret, caret);
      } else {
        input.setSelection(caret, caret);
      }
    }
  }, [rows]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (leaving.current) clearTimeout(leaving.current);
    },
    [],
  );

  const focus = (key: string) => {
    pendingFocus.current = key;
    inputs.current.get(key)?.focus();
  };

  const edit = (index: number, title: string) => {
    const next = [...rows];
    const row = next[index];
    if (!row) return;
    next[index] = { ...row, title };
    apply(next, false);
  };

  const insertBelow = (index: number) => {
    const row = rows[index];
    if (!row) return;

    const created: Row = { key: makeKey(), title: "", depth: row.depth, done: false };
    // Une tâche principale se referme après ses sous-tâches : la filiation tient à la position, et
    // une ligne posée entre le parent et ses sous-tâches les adoptait (Yann, 16 décembre :
    // « je n'arrive pas à créer une autre tâche principale »).
    let at = index + 1;
    if (row.depth === 0) {
      while (rows[at]?.depth === 1 && rows[at]?.key !== "draft") at += 1;
    }
    const next = [...rows.slice(0, at), created, ...rows.slice(at)];
    pendingFocus.current = created.key;
    // Une ligne vide posée devant une tâche est un espace à garder : on l'enregistre tout de suite,
    // sans attendre une frappe (Yann, 18 décembre : « j'actualise la page et il n'est plus là »).
    // Sous la dernière tâche, il n'y a rien à enregistrer et `flush` ne part pas.
    apply(next, true);
  };

  /**
   * Entrée : comme dans un traitement de texte, le texte après le curseur passe à la ligne
   * suivante (Yann, 10 décembre : la ligne vide s'ouvrait en dessous et le texte restait en haut
   * alors que le curseur descendait).
   *
   * Au tout début d'une ligne qui a du texte, c'est elle qui descend (`insertAbove`) ; en fin de
   * ligne ou sur une ligne vide, une ligne vide s'ouvre en dessous (`insertBelow`).
   */
  const enter = (index: number, caret: { start: number; end: number } | null) => {
    const row = rows[index];
    if (!row) return;
    const start = caret?.start ?? row.title.length;
    const end = caret?.end ?? row.title.length;

    // Entrée sur une sous-tâche vide la sort d'un niveau, comme dans un traitement de texte : c'est
    // le geste pour passer à une tâche principale sans quitter le clavier.
    if (row.title.length === 0 && row.depth === 1) {
      // La ligne vide passe après les sous-tâches qui la suivent : laissée en place, elle devenait
      // tâche principale au milieu de la liste et adoptait ses sœurs suivantes.
      let at = index + 1;
      while (rows[at]?.depth === 1 && rows[at]?.key !== "draft") at += 1;
      const next = [...rows];
      next.splice(index, 1);
      next.splice(at - 1, 0, { ...row, depth: 0 });
      pendingFocus.current = row.key;
      apply(next, true);
    } else if (row.key === "draft" || row.title.length === 0 || start >= row.title.length) {
      insertBelow(index);
    } else if (start === 0 && end === 0) {
      insertAbove(index);
    } else {
      // Un texte sélectionné est remplacé par le retour à la ligne, comme ailleurs.
      const created: Row = {
        key: makeKey(),
        title: row.title.slice(end),
        depth: row.depth,
        done: false,
      };
      const next = [...rows];
      next[index] = { ...row, title: row.title.slice(0, start) };
      next.splice(index + 1, 0, created);
      pendingFocus.current = created.key;
      pendingCaret.current = 0;
      apply(next, true);
    }
  };

  /**
   * Entrée avec le curseur au tout début d'une ligne qui a du texte : la ligne
   * descend, une ligne vide prend sa place au-dessus (comme Notion et Apple
   * Notes). Sans cela, la nouvelle ligne s'ouvrait en dessous et la ligne
   * visée ne bougeait pas (retour de Yann, 26 novembre).
   *
   * Le curseur reste au début de la ligne d'origine, devenue la suivante.
   */
  const insertAbove = (index: number) => {
    const row = rows[index];
    if (!row) return;

    const created: Row = { key: makeKey(), title: "", depth: row.depth, done: false };
    const next = [...rows.slice(0, index), created, ...rows.slice(index)];
    pendingFocus.current = row.key;
    apply(next, true);
  };

  /**
   * Retour arrière sur une ligne vide.
   *
   * Une ligne indentée remonte d'abord d'un niveau, comme dans Notion : c'est
   * le geste attendu, et supprimer d'emblée ferait perdre une ligne qu'on
   * voulait seulement sortir de son parent.
   */
  const backspace = (index: number) => {
    const row = rows[index];
    if (!row || row.title.length > 0) return;

    if (row.depth === 1) {
      const next = [...rows];
      next[index] = { ...row, depth: 0 };
      apply(next, true);
      return;
    }

    if (rows.length === 1) return;

    const previous = rows[index - 1];
    const next = rows.filter((_, position) => position !== index);
    if (previous) pendingFocus.current = previous.key;
    apply(next, true);
  };

  /**
   * Retour arrière, curseur au tout début d'une ligne qui a du texte : comme dans un traitement
   * de texte, la ligne rejoint la fin de celle du dessus, et le curseur se pose à la jointure.
   * Une ligne du second niveau remonte d'abord d'un niveau, comme pour une ligne vide.
   * (Yann, 9 décembre : « il faut que cela fonctionne comme du traitement de texte ».)
   */
  const joinWithPrevious = (index: number) => {
    const row = rows[index];
    const previous = rows[index - 1];
    if (!row || !previous || previous.key === "draft") return;

    if (row.depth === 1) {
      outdent(index);
      return;
    }
    // Les deux textes ne tiendraient pas dans une seule ligne : on ne coupe rien en silence.
    if (previous.title.length + row.title.length > TASK_TITLE_MAX) return;

    const next = rows.filter((_, position) => position !== index);
    next[index - 1] = { ...previous, title: previous.title + row.title };
    pendingFocus.current = previous.key;
    pendingCaret.current = previous.title.length;
    apply(next, true);
  };

  const pick = (from: string, to: string) => {
    anchor.current = from;
    cursor.current = to;
    // La ligne vierge du bas n'est pas une tâche : elle n'entre pas dans la sélection.
    setPicked(new Set(rangeKeys(rowsRef.current, from, to).filter((key) => key !== "draft")));
  };

  const clearPicked = () => {
    anchor.current = null;
    cursor.current = null;
    setPicked((now) => (now.size === 0 ? now : new Set()));
  };

  const removePicked = () => {
    const next = removeRows(rowsRef.current, pickedRef.current);
    // Il y a toujours une ligne vierge en bas pour continuer à écrire.
    if (!next.some((row) => row.key === "draft")) {
      next.push({ key: "draft", title: "", depth: 0, done: false });
    }
    clearPicked();
    apply(next, true);
  };

  /** Maj + flèche : étend la sélection d'une ligne, ou la commence depuis la ligne active. */
  const extendPicked = (direction: 1 | -1) => {
    const order = rowsRef.current;
    const from = anchor.current;
    const at = order.findIndex((row) => row.key === cursor.current);
    const target = order[at + direction];
    if (from === null || !target) return;
    pick(from, target.key);
  };

  /**
   * Un texte de plusieurs lignes collé dans une ligne : une tâche par ligne
   * collée (Yann, 3 décembre). Le champ d'une ligne n'a qu'une ligne : sans ce
   * geste, le navigateur colle tout bout à bout, retours à la ligne perdus.
   */
  const pasteLines = (index: number, lines: string[]) => {
    const row = rows[index];
    if (!row) return;

    const caret =
      selection.current?.key === row.key
        ? selection.current
        : { start: row.title.length, end: row.title.length };
    const titles = pasteIntoTitle(row.title, caret.start, caret.end, lines);
    const [first = "", ...others] = titles;

    // La ligne vierge du bas (`draft`) reste en bas : le texte collé prend des
    // lignes neuves, et on peut continuer à écrire dessous.
    const wasDraft = row.key === "draft";
    const head: Row = { ...row, key: wasDraft ? makeKey() : row.key, title: first };
    const created: Row[] = others.map((title) => ({
      key: makeKey(),
      title,
      depth: row.depth,
      done: false,
    }));
    const next = [
      ...rows.slice(0, index),
      head,
      ...created,
      ...(wasDraft ? [{ key: "draft", title: "", depth: 0 as const, done: false }] : []),
      ...rows.slice(index + 1),
    ];
    pendingFocus.current = wasDraft ? "draft" : (created[created.length - 1]?.key ?? head.key);
    apply(next, true);
  };

  const move = (index: number, direction: 1 | -1) => {
    const target = rows[index + direction];
    if (target) focus(target.key);
  };

  const indent = (index: number) => {
    if (!canIndent(rows, index)) return;
    const row = rows[index];
    if (!row) return;

    const next = [...rows];
    next[index] = { ...row, depth: 1 };
    apply(next, true);
  };

  const outdent = (index: number) => {
    const row = rows[index];
    if (!row || row.depth === 0) return;

    const next = [...rows];
    next[index] = { ...row, depth: 0 };
    apply(next, true);
  };

  const toggle = (index: number) => {
    const row = rows[index];
    if (!row?.id) return;

    const { key: toggled, id } = row;
    const done = !row.done;
    setRows((now) => withDone(now, toggled, done));

    setTasksDone(list, [id], done, {
      // Sans ce retour en arrière, une case cochée dont l'enregistrement
      // échoue le reste à l'écran : le rechargement ne la corrigerait pas
      // non plus, l'éditeur ayant déjà pris sa nouvelle valeur pour acquise.
      onError: () => setRows((now) => withDone(now, toggled, !done)),
    });
  };

  const showInsert = (index: number | null, sourceKey?: string) => {
    if (index === null) {
      setInsertBefore((current) => (current === null ? current : null));
      return;
    }
    setInsertDepth(rowsRef.current.find((row) => row.key === sourceKey)?.depth ?? 0);
    const draftAt = rowsRef.current.findIndex((row) => row.key === "draft");
    const shown = draftAt >= 0 && index > draftAt ? draftAt : index;
    setInsertBefore((current) => (current === shown ? current : shown));
  };

  const dropRow = (sourceKey: string, index: number) => {
    const next = commitReorder(rowsRef.current, sourceKey, index);
    setInsertBefore(null);
    if (!next) return;
    apply(next, true);
  };

  /**
   * Position du curseur dans la ligne. Sur le web, on la lit sur le champ lui-même : la dernière
   * position signalée par `onSelection` peut être en retard d'un geste.
   */
  const caretOf = (
    event: KeyPressEvent | null,
    row: Row | undefined,
  ): { start: number; end: number } | null => {
    if (!row) return null;
    const target: unknown = event?.target;
    if (
      Platform.OS === "web" &&
      target instanceof HTMLInputElement &&
      target.selectionStart !== null &&
      target.selectionEnd !== null
    ) {
      return { start: target.selectionStart, end: target.selectionEnd };
    }
    const known = selection.current;
    return known?.key === row.key ? { start: known.start, end: known.end } : null;
  };

  const key = (event: KeyPressEvent, index: number) => {
    const pressed = event.nativeEvent.key;

    if (pressed === "Tab") {
      event.preventDefault();
      if (event.nativeEvent.shiftKey) outdent(index);
      else indent(index);
      return;
    }

    if (pressed === "Backspace") {
      // Sur une ligne vide, le geste est entièrement le nôtre : sans cela, le focus passe à la
      // ligne du dessus et la touche y efface aussi son dernier caractère (Yann, 9 décembre :
      // le « A » d'IKEA).
      const row = rows[index];
      if (row?.title.length === 0) event.preventDefault();
      const caret = caretOf(event, row);
      const atStart =
        row !== undefined &&
        row.title.length > 0 &&
        index > 0 &&
        caret?.start === 0 &&
        caret.end === 0;
      if (atStart) {
        event.preventDefault();
        joinWithPrevious(index);
        return;
      }
      backspace(index);
      return;
    }

    if (pressed === "ArrowUp" || pressed === "ArrowDown") {
      event.preventDefault();
      const direction = pressed === "ArrowUp" ? -1 : 1;
      const row = rows[index];
      const target = rows[index + direction];
      // Maj + flèche : on passe de l'écriture à la sélection de lignes.
      if (event.nativeEvent.shiftKey && row && target && target.key !== "draft") {
        inputs.current.get(row.key)?.blur();
        pick(row.key, target.key);
        return;
      }
      move(index, direction);
      return;
    }

    // Sur le web, la touche Entrée passe ici ; ailleurs, elle passe par
    // `onSubmitEditing`. La traiter des deux côtés créerait deux lignes.
    if (pressed === "Enter" && Platform.OS === "web") {
      event.preventDefault();
      enter(index, caretOf(event, rows[index]));
    }
  };

  // Glisser d'une ligne à l'autre : la sélection de lignes prend le relais du texte.
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const root = container.current as unknown as HTMLElement | null;
    if (!root) return;
    const keyAt = (target: EventTarget | null): string | null =>
      target instanceof Element
        ? (target.closest("[data-row-key]")?.getAttribute("data-row-key") ?? null)
        : null;
    let from: string | null = null;
    const onDown = (event: MouseEvent) => {
      // Seul un appui dans le texte d'une ligne commence le geste : la case, la
      // poignée de déplacement et « voir plus » gardent le leur.
      from =
        event.button === 0 && event.target instanceof HTMLInputElement ? keyAt(event.target) : null;
    };
    const onMove = (event: MouseEvent) => {
      if (from === null || event.buttons !== 1) return;
      const over = keyAt(document.elementFromPoint(event.clientX, event.clientY));
      if (over === null || (over === from && pickedRef.current.size === 0)) return;
      event.preventDefault();
      (document.activeElement as HTMLElement | null)?.blur();
      window.getSelection()?.removeAllRanges();
      pick(from, over);
    };
    const onUp = () => {
      from = null;
    };
    root.addEventListener("mousedown", onDown);
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    return () => {
      root.removeEventListener("mousedown", onDown);
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
  }, []);

  // Tant que des lignes sont choisies, le clavier agit sur elles : Supprimer les
  // retire, Cmd/Ctrl + C ou X les copie en texte, Échap referme.
  const hasPicked = picked.size > 0;
  useEffect(() => {
    if (Platform.OS !== "web" || !hasPicked) return;
    const textOfPicked = () => rowsAsText(rowsRef.current, pickedRef.current);
    const onKey = (event: KeyboardEvent) => {
      const command = event.metaKey || event.ctrlKey;
      if (event.key === "Escape") {
        event.preventDefault();
        clearPicked();
      } else if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        removePicked();
      } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault();
        const direction = event.key === "ArrowUp" ? -1 : 1;
        if (event.shiftKey) {
          extendPicked(direction);
        } else {
          const at = rowsRef.current.findIndex((row) => row.key === cursor.current);
          const target = rowsRef.current[at + direction] ?? rowsRef.current[at];
          clearPicked();
          if (target) focus(target.key);
        }
      } else if (!command && event.key.length === 1) {
        clearPicked();
      }
    };
    const onCopy = (event: ClipboardEvent) => {
      event.preventDefault();
      event.clipboardData?.setData("text/plain", textOfPicked());
    };
    const onCut = (event: ClipboardEvent) => {
      onCopy(event);
      removePicked();
    };
    // Un appui ailleurs referme la sélection (celui d'une ligne en commence une autre).
    const onDown = () => clearPicked();
    document.addEventListener("keydown", onKey);
    document.addEventListener("copy", onCopy);
    document.addEventListener("cut", onCut);
    document.addEventListener("mousedown", onDown, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("cut", onCut);
      document.removeEventListener("mousedown", onDown, true);
    };
  }, [hasPicked]);

  return (
    <View ref={container} className="gap-0.5">
      {rows.map((row, index) => (
        <EditorRow
          key={row.key}
          row={row}
          index={index}
          listId={list.id}
          listTitle={list.title}
          kind={list.kind}
          {...(addPlaceholder !== undefined ? { addPlaceholder } : {})}
          isLast={index === rows.length - 1}
          active={focusedKey === row.key}
          matched={titleMatchesQuery(row.title, query)}
          selected={picked.has(row.key)}
          task={row.id ? list.tasks.find((candidate) => candidate.id === row.id) : undefined}
          canIndentRow={canIndent(rows, index)}
          insertBefore={insertBefore}
          insertDepth={insertDepth}
          placeholderColor={palette.textMuted}
          textColor={row.done ? palette.textMuted : palette.text}
          onToggle={() => toggle(index)}
          onEdit={(title) => edit(index, title)}
          onPasteLines={(lines) => pasteLines(index, lines)}
          onKeyPress={(event) => key(event, index)}
          onSelection={(start, end) => {
            selection.current = { key: row.key, start, end };
          }}
          onSubmit={() => {
            if (Platform.OS !== "web") enter(index, caretOf(null, rows[index]));
          }}
          onFocus={() => {
            if (leaving.current) clearTimeout(leaving.current);
            leaving.current = null;
            focused.current = true;
            setFocusedKey(row.key);
          }}
          onBlur={() => {
            if (dirty.current) flush(rows);
            // Entrée, Tabulation et les flèches font passer le focus d'une
            // ligne à l'autre : entre les deux, l'éditeur est brièvement
            // sans curseur. S'en remettre au blur seul rouvrirait cette
            // fenêtre-là au rechargement, qui reprendrait la ligne en cours.
            if (leaving.current) clearTimeout(leaving.current);
            leaving.current = setTimeout(() => {
              leaving.current = null;
              focused.current = false;
              setFocusedKey(null);
            }, 0);
          }}
          onOutdent={() => outdent(index)}
          onIndent={() => indent(index)}
          onOpenTask={onOpenTask}
          registerInput={(instance) => {
            if (instance) inputs.current.set(row.key, instance);
            else inputs.current.delete(row.key);
          }}
          resolveDrop={(sourceKey, targetIndex, place) =>
            taskDropIndex(rowsRef.current, sourceKey, targetIndex, place)
          }
          onHover={showInsert}
          onDrop={dropRow}
        />
      ))}

      {failed ? (
        <Text className="text-destructive text-xs">
          La liste n'a pas pu être enregistrée. Elle repartira à la prochaine modification.
        </Text>
      ) : null}
    </View>
  );
});

/**
 * Identifiants des lignes neuves, dans l'ordre où l'éditeur les a écrites.
 *
 * Le serveur rend toute la charge, y compris les tâches d'un autre jour qui
 * encadrent celles-ci : on ne peut pas apparier par simple index de l'éditeur.
 * Les lignes neuves sont celles parties sans identifiant, et elles reviennent
 * dans le même ordre.
 */
function newIdsByKey(
  sent: { id?: string }[],
  returned: Task[],
  written: Row[],
): Map<string, string> {
  const created: string[] = [];
  sent.forEach((item, index) => {
    const task = returned[index];
    if (item.id === undefined && task) created.push(task.id);
  });

  const assigned = new Map<string, string>();
  let cursor = 0;
  for (const row of written) {
    if (row.id) continue;
    const id = created[cursor];
    cursor += 1;
    if (id) assigned.set(row.key, id);
  }
  return assigned;
}

/**
 * Les lignes à enregistrer, et pour chacune le nombre d'espaces laissés devant elle.
 *
 * Une ligne vide jamais enregistrée (sans identifiant) est un espace posé à la main : il s'attache
 * à la tâche qui le suit. Une ligne vide qui avait un identifiant est une tâche qu'on a vidée, pas
 * un espace — elle s'écarte comme avant. Les espaces tout en bas, ou devant la ligne vierge, ne
 * suivent aucune tâche et ne sont pas gardés.
 */
function writtenRows(rows: Row[]): { written: Row[]; gaps: number[] } {
  const written: Row[] = [];
  const gaps: number[] = [];
  let pending = 0;
  for (const row of rows) {
    if (row.title.trim().length > 0) {
      written.push(row);
      gaps.push(Math.min(pending, MAX_TASK_GAP));
      pending = 0;
    } else if (row.id === undefined && row.key !== "draft") {
      pending += 1;
    }
  }
  return { written, gaps };
}

function adopt(rows: Row[], assigned: Map<string, string>): Row[] {
  let changed = false;
  const next = rows.map((row) => {
    const id = assigned.get(row.key);
    // Jamais sur une ligne vide : la ligne vierge du bas porte toujours la clé
    // `draft`, et un réamorçage pendant l'aller-retour lui ferait adopter
    // l'identifiant de celle qui l'a précédée — donc écraser une autre tâche à
    // la frappe suivante.
    if (id === undefined || row.id === id || row.title.trim().length === 0) return row;
    changed = true;
    return { ...row, id };
  });

  // Rendre le tableau inchangé plutôt qu'une copie : une sauvegarde qui
  // n'attribue aucun identifiant ne doit pas redessiner les champs de saisie
  // sous le curseur de qui est en train d'écrire.
  return changed ? next : rows;
}

/**
 * Une ligne déjà enregistrée est-elle momentanément vide ?
 *
 * C'est le signe qu'on la réécrit, pas qu'on la supprime : la suppression se
 * demande par Retour arrière.
 */
function isBeingRewritten(rows: Row[]): boolean {
  return rows.some((row) => row.id !== undefined && row.title.trim().length === 0);
}

/** Complétion d'une ligne, désignée par sa clé — l'index bouge, pas elle. */
function withDone(rows: Row[], key: string, done: boolean): Row[] {
  return rows.map((row) => (row.key === key ? { ...row, done } : row));
}

function EditorRow({
  row,
  index,
  listId,
  listTitle,
  kind,
  addPlaceholder,
  isLast,
  active,
  matched,
  selected,
  task,
  canIndentRow,
  insertBefore,
  insertDepth,
  placeholderColor,
  textColor,
  onToggle,
  onEdit,
  onKeyPress,
  onSelection,
  onSubmit,
  onFocus,
  onBlur,
  onOutdent,
  onIndent,
  onOpenTask,
  registerInput,
  onPasteLines,
  resolveDrop,
  onHover,
  onDrop,
}: {
  row: Row;
  index: number;
  listId: string;
  listTitle: string;
  kind: TaskListWithTasks["kind"];
  addPlaceholder?: string;
  isLast: boolean;
  active: boolean;
  matched: boolean;
  /** Ligne choisie par la sélection de lignes. */
  selected: boolean;
  task: Task | undefined;
  canIndentRow: boolean;
  insertBefore: number | null;
  insertDepth: 0 | 1;
  placeholderColor: string;
  textColor: string;
  onToggle: () => void;
  onEdit: (title: string) => void;
  onKeyPress: (event: KeyPressEvent) => void;
  onSelection: (start: number, end: number) => void;
  onSubmit: () => void;
  onFocus: () => void;
  onBlur: () => void;
  onOutdent: () => void;
  onIndent: () => void;
  onOpenTask: (task: Task) => void;
  registerInput: (instance: TextInput | null) => void;
  /** Texte de plusieurs lignes collé dans cette ligne, une tâche par ligne. */
  onPasteLines: (lines: string[]) => void;
  resolveDrop: (sourceKey: string, targetIndex: number, place: "before" | "after") => number | null;
  onHover: (insertBefore: number | null, sourceKey?: string) => void;
  onDrop: (sourceKey: string, insertBefore: number) => void;
}) {
  // Le champ web n'expose pas `onPaste` : l'écoute se pose sur le nœud lui-même.
  const input = useRef<TextInput | null>(null);
  const pasteRef = useRef(onPasteLines);
  pasteRef.current = onPasteLines;
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const node = input.current as unknown as HTMLElement | null;
    if (!node) return;
    const onPaste = (event: ClipboardEvent) => {
      const lines = splitTaskLines(event.clipboardData?.getData("text") ?? "");
      // Une seule ligne : le collage ordinaire du navigateur suffit.
      if (lines.length < 2) return;
      event.preventDefault();
      pasteRef.current(lines);
    };
    node.addEventListener("paste", onPaste);
    return () => node.removeEventListener("paste", onPaste);
  }, []);

  const draggable =
    Platform.OS === "web" &&
    row.key !== "draft" &&
    (row.id !== undefined || row.title.trim().length > 0);
  const { rowRef, gripRef } = useTaskRowDrag(listId, row.key, draggable, {
    rowIndex: index,
    resolveDrop,
    onHover,
    onDrop,
  });

  // Les commandes de la ligne s'ouvrent au survol de la souris (demande de Yann,
  // 23 novembre), en plus de la ligne où l'on écrit. Elles restent un instant
  // après la sortie du champ : appuyer sur un bouton fait perdre le curseur au
  // champ, et la commande disparaissait avant que l'appui n'aboutisse — c'est
  // ce qui les rendait inertes.
  const [hovered, setHovered] = useState(false);
  const [lingering, setLingering] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const row = rowRef.current as unknown as HTMLElement | null;
    if (!row) return;
    const enter = () => setHovered(true);
    const leave = () => setHovered(false);
    row.addEventListener("mouseenter", enter);
    row.addEventListener("mouseleave", leave);
    return () => {
      row.removeEventListener("mouseenter", enter);
      row.removeEventListener("mouseleave", leave);
    };
  }, [rowRef]);
  // La sélection de lignes retrouve la ligne sous le pointeur par cet attribut.
  useEffect(() => {
    if (Platform.OS !== "web") return;
    (rowRef.current as unknown as HTMLElement | null)?.setAttribute("data-row-key", row.key);
  }, [rowRef, row.key]);
  useEffect(() => {
    if (active) {
      setLingering(true);
      return;
    }
    const timer = setTimeout(() => setLingering(false), 400);
    return () => clearTimeout(timer);
  }, [active]);
  const showControls = active || hovered || lingering;

  const marked = insertBefore === index;
  const rowHeight = useTaskRowHeight();

  return (
    <View
      ref={rowRef}
      style={taskRowStyle(row.depth, rowHeight)}
      accessibilityState={{ selected }}
      className={`relative flex-row items-center gap-2 rounded-md ${matched || selected ? "bg-accent-soft" : ""}`}
    >
      {/* Le trait d'insertion : épais, avec un point au bout, et retiré comme la ligne tenue —
          on voit où elle tombe et à quel niveau (Yann, 10 décembre : « on ne sait trop où »). */}
      {marked ? (
        <View
          pointerEvents="none"
          className="bg-primary absolute right-0 flex-row items-center"
          style={{
            top: -2,
            height: 4,
            left: taskRowStyle(insertDepth).paddingLeft - 4,
            borderRadius: 2,
          }}
        >
          <View className="bg-primary -ml-1 size-2.5 rounded-full" style={{ marginTop: 0 }} />
        </View>
      ) : null}
      {/* Une ligne vide (la vierge du bas, ou celle qu'Entrée vient d'ouvrir) n'a ni case ni texte :
          on écrit dedans, et la case naît avec le premier caractère. */}
      {row.title.length === 0 ? (
        <TaskRowBlankZone
          label={addPlaceholder || placeholder(kind)}
          onPress={() => input.current?.focus()}
        />
      ) : (
        <TaskRowCheckbox
          done={row.done}
          pending={!row.id}
          label={row.done ? `Décocher ${row.title}` : `Cocher ${row.title}`}
          onPress={onToggle}
        />
      )}

      <TextInput
        ref={(instance) => {
          input.current = instance;
          registerInput(instance);
        }}
        value={row.title}
        onChangeText={onEdit}
        // Le champ s'arrête à 120 caractères (Yann, 9 décembre) : la suite se met dans la note.
        maxLength={TASK_TITLE_MAX}
        onKeyPress={onKeyPress}
        onSelectionChange={(event) =>
          onSelection(event.nativeEvent.selection.start, event.nativeEvent.selection.end)
        }
        onSubmitEditing={onSubmit}
        submitBehavior="submit"
        onFocus={onFocus}
        onBlur={onBlur}
        placeholder={isLast ? (addPlaceholder ?? placeholder(kind)) : ""}
        placeholderTextColor={placeholderColor}
        accessibilityLabel={`Ligne ${index + 1} de ${listTitle}`}
        style={{
          fontFamily: FONT_FAMILY,
          color: textColor,
          textDecorationLine: row.done ? "line-through" : "none",
        }}
        className={cn("min-w-0 flex-1 text-sm", Platform.select({ web: "outline-none" }))}
      />

      {/* Une ligne trop longue est coupée à 120 caractères et son texte entier
          part dans la note : « voir plus » ouvre le détail où elle se lit. Le
          « … » du titre est la marque de cette coupe ; une note écrite à la main
          sous un titre court ne déclenche rien (Yann, 2 décembre). */}
      {task?.notes && row.title.endsWith("…") ? (
        <Pressable
          onPress={() => onOpenTask(task)}
          accessibilityRole="button"
          accessibilityLabel={`Voir le texte entier de ${row.title}`}
          hitSlop={8}
          style={{ minHeight: rowHeight }}
          className="shrink-0 justify-center"
        >
          <Text className="text-primary text-xs">voir plus</Text>
        </Pressable>
      ) : null}

      {/* Le jour d'une tâche datée reste lisible sur sa ligne, comme dans
          Things 3 et Todoist ; il se change depuis le détail. */}
      {task?.dueOn ? (
        <Pressable
          onPress={() => onOpenTask(task)}
          accessibilityRole="button"
          accessibilityLabel={`${row.title} est due ${formatFullDay(
            dateOfCalendarDay(task.dueOn),
          )}. Modifier l'échéance`}
          hitSlop={8}
          style={{ minHeight: rowHeight }}
          className="justify-center"
        >
          <Text className="text-muted-foreground text-xs">
            {formatDayLabel(dateOfCalendarDay(task.dueOn))}
          </Text>
        </Pressable>
      ) : null}

      {/* Les commandes de retrait ne s'affichent que sur la ligne active :
          à demeure, elles doubleraient la hauteur de chaque rangée et
          feraient de la liste un formulaire. */}
      {showControls ? (
        <View className="flex-row items-center">
          <RowButton
            icon={ChevronsLeft}
            label={`Sortir ${row.title || "cette ligne"} de son parent`}
            disabled={row.depth === 0}
            onPress={onOutdent}
          />
          <RowButton
            icon={ChevronsRight}
            label={`Ranger ${row.title || "cette ligne"} sous la précédente`}
            disabled={!canIndentRow}
            onPress={onIndent}
          />
          <RowButton
            icon={NotebookPen}
            label={`Ouvrir le détail de ${row.title || "cette ligne"}`}
            disabled={!task}
            onPress={() => {
              if (task) onOpenTask(task);
            }}
          />
        </View>
      ) : null}

      {/* La poignée est derrière la ligne : devant, il ne reste que la case à
          cocher (demande de Yann, 12 novembre). */}
      <TaskRowGrip
        draggable={draggable}
        gripRef={gripRef}
        label={`Déplacer ${row.title || "cette ligne"}`}
      />
    </View>
  );
}

/**
 * La ligne vierge du bas reste la dernière : c'est elle qui fait de la liste
 * une zone de texte. Un dépôt « après » elle ne doit pas la remonter.
 */
function commitReorder(rows: Row[], sourceKey: string, insertBefore: number): Row[] | null {
  const moved = reorderTaskRows(rows, sourceKey, insertBefore);
  if (!moved) return null;

  const draftIndex = moved.findIndex((row) => row.key === "draft");
  const draft = draftIndex >= 0 ? moved[draftIndex] : undefined;
  const pinned =
    draft && draftIndex !== moved.length - 1
      ? [...moved.filter((row) => row.key !== "draft"), draft]
      : moved;

  if (pinned.every((row, index) => row.key === rows[index]?.key)) return null;
  return pinned;
}

/** Taille d'un bouton de commande de ligne, au plus (celle de la ligne d'origine). */
const BUTTON_SIZE = 32;

function RowButton({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: React.ComponentProps<typeof Icon>["as"];
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  // Jamais plus haut que la ligne : à un espacement resserré (Réglages › Apparence), un
  // bouton de 32 pt agrandissait la ligne au survol et toute la liste sautait.
  const size = Math.min(BUTTON_SIZE, useTaskRowHeight());
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={{ width: size, height: size }}
      className={`items-center justify-center rounded-md ${disabled ? "opacity-30" : ""}`}
    >
      <Icon as={icon} size={14} className="text-muted-foreground" />
    </Pressable>
  );
}

/**
 * Événement clavier tel que le web le transmet.
 *
 * `shiftKey` n'est pas dans le type de React Native — aucune plateforme mobile
 * ne l'émet — mais react-native-web le fait suivre, et c'est ce qui distingue
 * Tabulation de Maj+Tabulation.
 */
type KeyPressEvent = NativeSyntheticEvent<TextInputKeyPressEventData & { shiftKey?: boolean }>;

/**
 * Une ligne peut-elle descendre d'un niveau ?
 *
 * Non si elle est en tête — il n'y a personne au-dessus pour l'accueillir — ni
 * si elle est déjà au second niveau : la todoliste s'arrête à deux niveaux (§4.2).
 *
 * Une ligne qui porte des sous-tâches peut descendre : ses sous-tâches restent au second
 * niveau et deviennent celles de la ligne qui l'accueille, comme dans un traitement de texte
 * (Yann, 9 décembre : après avoir indenté la ligne 3 d'un bloc collé, la ligne 2 refusait de
 * descendre).
 */
function canIndent(rows: Row[], index: number): boolean {
  const row = rows[index];
  return row !== undefined && index > 0 && row.depth === 0;
}

/**
 * Lignes de départ : celles du serveur, plus une ligne vierge au bout.
 *
 * La ligne vierge est ce qui fait de la liste une zone de texte — il y a
 * toujours où écrire, sans avoir à viser un bouton d'ajout.
 */
/**
 * Réinsère les lignes éditées dans la liste entière.
 *
 * La vue d'un jour ne montre parfois que les tâches dues ce jour-là. Les
 * envoyer seules ferait supprimer les autres : le serveur prend la charge
 * pour le contenu complet. Elles reprennent la place du premier bloc visible,
 * les tâches d'un autre jour restent où elles étaient.
 */
type ListedItem = { id?: string; title: string; depth: 0 | 1; dueOn?: string; gapBefore?: number };

function mergeVisibleItems(
  tasks: Task[],
  visibleIds: ReadonlySet<string>,
  edited: ListedItem[],
): { items: ListedItem[] } {
  // Les lignes neuves passent en fin de liste : les glisser au milieu
  // d'une famille que ce jour ne montre pas leur donnerait un autre parent,
  // le serveur lisant la filiation dans l'ordre des profondeurs.
  const fresh = edited.filter((item) => item.id === undefined);
  const kept = edited.filter((item) => item.id !== undefined);
  const items: ListedItem[] = [];
  let inserted = false;

  for (const task of tasks) {
    if (!visibleIds.has(task.id)) {
      items.push({
        id: task.id,
        title: task.title,
        depth: task.parentId === null ? 0 : 1,
        gapBefore: task.gapBefore,
      });
      continue;
    }
    if (!inserted) {
      items.push(...kept);
      inserted = true;
    }
  }

  if (!inserted) items.push(...kept);
  items.push(...fresh);

  return { items };
}

function seed(list: TaskListWithTasks, visibleTaskIds: readonly string[] | undefined): Row[] {
  const allowed = visibleTaskIds === undefined ? null : new Set(visibleTaskIds);
  const tasks = allowed === null ? list.tasks : list.tasks.filter((task) => allowed.has(task.id));
  // Les espaces d'une tâche redeviennent des lignes vides devant elle : c'est ce que l'éditeur sait
  // montrer et que `writtenRows` replie à l'enregistrement.
  const rows: Row[] = tasks.flatMap((task) => [
    ...Array.from({ length: task.gapBefore }, (_, at) => ({
      key: `gap-${task.id}-${at}`,
      title: "",
      depth: 0 as const,
      done: false,
    })),
    {
      key: task.id,
      id: task.id,
      title: task.title,
      depth: task.parentId === null ? (0 as const) : (1 as const),
      done: task.done,
    },
  ]);

  return [...rows, { key: "draft", title: "", depth: 0, done: false }];
}

/**
 * Ce que l'éditeur compare pour ne pas réécrire une liste inchangée.
 *
 * L'identifiant y figure : deux lignes au même texte restent distinctes, et
 * les échanger doit partir au serveur. Même forme que `payloadSignature`.
 */
function contentSignature(tasks: Task[]): string {
  return tasks
    .map((task) => `${task.id}#${task.title}#${task.parentId === null ? 0 : 1}#${task.gapBefore}`)
    .join("|");
}

/**
 * Même forme que `contentSignature`, pour les lignes pas encore enregistrées.
 *
 * L'identifiant entre dans la signature : deux tâches au même texte restent
 * distinctes, et les échanger doit bien partir au serveur.
 */
function payloadSignature(
  items: { id?: string; title: string; depth: number; gapBefore?: number }[],
): string {
  return items
    .map((item) => `${item.id ?? ""}#${item.title}#${item.depth}#${item.gapBefore ?? 0}`)
    .join("|");
}

/**
 * Ce que porte la liste côté serveur, complétion comprise.
 *
 * La complétion entre ici mais pas dans `contentSignature` : l'éditeur ne
 * l'envoie pas, mais elle change bien ce qu'il doit afficher. Sans elle, une
 * tâche cochée ailleurs — depuis le calendrier, ou sur un autre appareil —
 * restait affichée dans son état d'avant, l'éditeur ne voyant aucune raison de
 * se resynchroniser.
 */
function stateSignature(tasks: Task[]): string {
  return tasks
    .map(
      (task) =>
        `${task.id}#${task.title}#${task.parentId === null ? 0 : 1}#${task.done ? 1 : 0}#${task.gapBefore}`,
    )
    .join("|");
}

function placeholder(kind: TaskListWithTasks["kind"]): string {
  return kind === "shopping" ? "Ajouter un achat" : "Ajouter une tâche";
}
