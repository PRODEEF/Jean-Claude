import { useEffect, useRef, useState, type Ref, type RefObject } from "react";
import { Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { ChevronDown, ChevronRight } from "lucide-react-native";
import {
  duplicateOfList,
  isListDone,
  describeRrule,
  presetOfRrule,
  weekdayCodeOf,
  weekdaysOfRrule,
  RECURRENCE_CHOICES,
  type Task,
  type TaskList,
  type TaskListWithTasks,
} from "@jc/domain";
import { Button } from "@/shared/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/shared/ui/collapsible";
import { ContextMenu, type ContextMenuItem } from "@/shared/ui/context-menu";
import { Icon } from "@/shared/ui/icon";
import { Text } from "@/shared/ui/text";
import { FONT_FAMILY } from "@/shared/lib/fonts";
import { cn } from "@/shared/lib/utils";
import {
  TaskListCardBody,
  TaskListCardFrame,
  TaskListCardHeader,
  TaskRowCheckbox,
  TaskRowGrip,
} from "@/shared/ui/task-list-card";
import { formatFullDay, formatTime } from "@/shared/lib/dates";
import type { FolderChoice } from "@/shared/hooks/use-folder-choices";
import { useTaskActions } from "@/shared/hooks/use-task-lists";
import { useListOpen } from "./use-list-open";
import { ListDuePanel, useDueSave } from "./ListDuePanel";
import { timeOf, toMessage } from "./TaskListDialog";
import { InlinePicker } from "@/shared/ui/inline-picker";
import { formatDateInput } from "@/shared/lib/date-input";
import { TaskListEditor } from "./TaskListEditor";

/**
 * La carte d'une liste, la même partout : « Mes listes », le volet de droite.
 *
 * Elle porte l'en-tête (type, dossier, échéance, menu), le repli et l'éditeur
 * de tâches. Elle vivait dans « Mes listes » ; la sortir d'un seul écran est ce
 * qui fait que les autres ne la recopient pas, et que l'une ne dérive pas de
 * l'autre (demande de Yann, 11 novembre).
 */

/**
 * Ordre donné à toutes les cartes d'un coup : replier ou déplier.
 *
 * `version` change à chaque ordre, même répété : sans lui, replier deux fois de
 * suite après avoir rouvert une carte à la main ne ferait rien la seconde fois.
 */
export type FoldCommand = { open: boolean; version: number };

/** Marge laissée au-dessus de la carte mise en avant, pour ne pas la coller au bandeau. */
const HIGHLIGHT_SCROLL_MARGIN = 16;

export function ListCard({
  list,
  folders,
  highlighted = false,
  landing = false,
  flat = false,
  desktop,
  scrollRef,
  query,
  fold,
  visibleTaskIds,
  dueOnForNew,
  placeAt,
  gripRef,
  onEdit,
  onDelete,
  onOpenTask,
  onTitleEnter,
}: {
  list: TaskListWithTasks;
  folders: FolderChoice[];
  highlighted?: boolean;
  landing?: boolean;
  /** Sans contour, plus basse : la carte du calendrier, déjà située par son jour. */
  flat?: boolean;
  desktop: boolean;
  scrollRef?: RefObject<ScrollView | null>;
  query: string;
  fold?: FoldCommand;
  /** Tâches montrées, quand la carte n'est là que pour le jour de certaines d'entre elles. */
  visibleTaskIds?: readonly string[];
  /** Jour des lignes nouvelles, quand on écrit depuis un autre jour que l'échéance de la liste. */
  dueOnForNew?: string;
  /**
   * Échéance de la date affichée, quand la carte montre une date d'une série :
   * c'est là que se pose une copie, pas au début de la série.
   */
  placeAt?: Pick<TaskList, "dueAt" | "dueAllDay">;
  /** Poignée pour déplacer la liste (web) : absente, la carte ne se déplace pas. */
  gripRef?: Ref<View>;
  onEdit: () => void;
  onDelete: () => void;
  onOpenTask: (task: Task) => void;
  /**
   * Entrée dans le titre, comme dans un traitement de texte (Yann, 16 décembre) : devant le titre,
   * une ligne s'ouvre avant ; au bout du titre, une ligne s'ouvre après. Absente, Entrée enregistre.
   */
  onTitleEnter?: (side: "before" | "after") => void;
}) {
  // Retenu hors de la carte : elle est démontée quand on change de section, et
  // un chevron fermé doit le rester (demande de Yann, 24 novembre).
  // Une série partage l'identifiant de sa liste à chaque date : sans la date, replier une date
  // repliait toutes les autres (Yann, 10 décembre).
  const [open, setOpen] = useListOpen(
    list.occurrenceAt ? `${list.id}@${list.occurrenceAt}` : list.id,
    // Une liste sans sous-tâche arrive repliée : rien à montrer dedans.
    list.tasks.length > 0,
  );

  // Suit l'ordre global, y compris pour une carte apparue après lui (filtre,
  // nouvelle liste) : elle se range avec les autres.
  useEffect(() => {
    if (fold) setOpen(fold.open);
  }, [fold]);
  /** Point d'ouverture du menu, `null` s'il est fermé. */
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  /** Point d'ouverture du choix de dossier, `null` s'il est fermé. */
  const [folderMenu, setFolderMenu] = useState<{ x: number; y: number } | null>(null);
  // Date et heure se règlent dans un panneau sous le doigt, sans fenêtre.
  const [duePanel, setDuePanel] = useState<{ x: number; y: number } | null>(null);
  const [typeMenu, setTypeMenu] = useState<{ x: number; y: number } | null>(null);
  // Le titre se change sur place : un appui l'ouvre en saisie, Entrée ou la
  // sortie du champ l'enregistre, Échap l'abandonne (demande de Yann, 23 novembre).
  const [renaming, setRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState(list.title);
  const cancelRename = useRef(false);
  const titleCaret = useRef({ start: 0, end: 0 });
  const titleInput = useRef<TextInput>(null);
  /** Où tombe le curseur à l'ouverture du titre : tout sélectionné (clic sur le titre), devant ou au bout. */
  const caretMode = useRef<"all" | "start" | "end">("all");
  const startTitleEdit = (mode: "all" | "start" | "end") => {
    caretMode.current = mode;
    setDraftTitle(list.title);
    renameDone.current = false;
    setRenaming(true);
  };
  // Entrée ferme le champ : sa sortie (`onBlur`) ne doit pas enregistrer une seconde fois.
  const renameDone = useRef(false);
  const finishRename = () => {
    if (renameDone.current) return;
    renameDone.current = true;
    const next = draftTitle.trim();
    setRenaming(false);
    if (cancelRename.current) {
      cancelRename.current = false;
      setDraftTitle(list.title);
      return;
    }
    // Un titre vidé n'est pas un titre : on garde l'ancien.
    if (next === "" || next === list.title) {
      setDraftTitle(list.title);
      return;
    }
    updateList.mutate({ id: list.id, patch: { title: next } });
  };
  const { updateList, setOccurrence, setTasksDone, createList, fillList, removeList } =
    useTaskActions();
  const card = useRef<View>(null);

  // Amène la carte visée depuis la barre latérale à l'écran : la mettre en
  // avant ne suffit pas quand « Mes listes » en compte assez pour déborder
  // l'écran, la carte reste alors hors champ malgré sa bordure.
  // La liste du moment est amenée à l'écran de la même façon, une seule fois
  // (`landing` ne change plus après l'arrivée).
  const scrollTarget = highlighted || landing;
  useEffect(() => {
    if (!scrollTarget || !scrollRef) return;

    const frame = requestAnimationFrame(() => {
      // Mesurée depuis le contenu défilant, pas depuis la fenêtre visible : sinon le
      // défilement déjà fait fausse la position quand l'écran n'est pas en haut.
      // La carte peut être imbriquée sous n'importe quel nombre de vues
      // intermédiaires, `measureLayout` s'en affranchit.
      const scrollNode = scrollRef.current?.getInnerViewNode();
      if (!scrollNode) return;

      card.current?.measureLayout(scrollNode, (_x, y) => {
        scrollRef.current?.scrollTo({
          y: Math.max(0, y - HIGHLIGHT_SCROLL_MARGIN),
          // Sans animation : on arrive directement sur la carte, sans la voir
          // glisser (Yann, 17 novembre).
          animated: false,
        });
      });
    });

    return () => cancelAnimationFrame(frame);
  }, [scrollTarget, scrollRef]);

  const allDone = isListDone(list);

  // Cocher la liste coche ses tâches, la décocher les décoche : la liste n'a
  // pas d'état à elle, elle se lit dans ses tâches (aucune colonne en base).
  const toggleAll = () => {
    const done = !allDone;
    // Une liste sans tâche n'a rien à cocher : c'est elle qui porte son « fait » —
    // pour la seule date de la série, quand c'est une copie de série.
    if (list.tasks.length === 0) {
      if (list.occurrenceAt) {
        setOccurrence.mutate({ id: list.id, input: { occurrenceAt: list.occurrenceAt, done } });
      } else {
        updateList.mutate({ id: list.id, patch: { done } });
      }
      return;
    }
    setTasksDone(
      list,
      list.tasks.filter((task) => task.done !== done).map((task) => task.id),
      done,
    );
  };

  const shopping = list.kind === "shopping";
  // La date seule à droite ; l'heure passe devant le titre, en gras.
  const due = list.dueAt ? formatFullDay(new Date(list.dueAt)) : undefined;
  const time = list.dueAt && list.dueAllDay === false ? formatTime(list.dueAt) : undefined;
  const dueText = list.dueAt ? formatDateInput(new Date(list.dueAt)) : "";
  const saveDue = useDueSave(list);
  const [dueError, setDueError] = useState<string | null>(null);
  const openDuePanel = (event: unknown) => {
    const point = (event as { nativeEvent?: { pageX: number; pageY: number } }).nativeEvent;
    if (point) setDuePanel({ x: point.pageX, y: point.pageY });
  };
  const folderName = folders.find((folder) => folder.id === list.folderId)?.name;

  const chooseFolder = (folderId: string | null) => {
    setFolderMenu(null);
    if (folderId !== list.folderId) updateList.mutate({ id: list.id, patch: { folderId } });
  };

  const folderItems: ContextMenuItem[] = [
    { label: "Aucun dossier", onPress: () => chooseFolder(null) },
    ...folders.map((folder) => ({ label: folder.name, onPress: () => chooseFolder(folder.id) })),
  ];

  const chooseKind = (kind: "todo" | "shopping") => {
    setTypeMenu(null);
    if (kind !== list.kind) updateList.mutate({ id: list.id, patch: { kind } });
  };
  const typeItems: ContextMenuItem[] = [
    { label: "Liste de tâches", onPress: () => chooseKind("todo") },
    { label: "Liste d'achats", onPress: () => chooseKind("shopping") },
  ];

  // La copie se pose là où se trouve la liste (demande de Yann, 24 novembre).
  // Les règles — ce qui suit, ce qui ne suit pas — sont dans `duplicateOfList`.
  const duplicate = () => {
    setMenu(null);
    setDueError(null);
    const copy = duplicateOfList({ ...list, ...placeAt }, new Date());
    createList.mutate(copy.list, {
      onSuccess: (created) => {
        if (copy.items.length === 0) return;
        fillList.mutate(
          { listId: created.id, input: { items: copy.items } },
          {
            onError: () =>
              setDueError("La copie est créée, mais ses tâches n'ont pas pu être copiées."),
          },
        );
      },
      onError: (cause) => setDueError(toMessage(cause)),
    });
  };

  const items: ContextMenuItem[] = [
    {
      label: "Modifier la liste",
      onPress: () => {
        setMenu(null);
        onEdit();
      },
    },
    { label: "Dupliquer la liste", onPress: duplicate },
    {
      label: "Supprimer la liste",
      destructive: true,
      onPress: () => {
        setMenu(null);
        onDelete();
      },
    },
  ];

  return (
    <TaskListCardFrame
      cardRef={card}
      desktop={desktop}
      highlighted={highlighted}
      flat={flat}
      // Un liseré seulement quand une couleur a été choisie : par défaut, les grands traits bleus
      // alourdissaient la Todo (Yann, 11 décembre).
      accentColor={list.color}
    >
      <Collapsible open={open} onOpenChange={setOpen}>
        <TaskListCardHeader
          compact={flat}
          {...(flat ? { onBlankPress: () => startTitleEdit("end") } : {})}
          {...(flat && desktop && Platform.OS === "web"
            ? { onGutterPress: () => startTitleEdit("start") }
            : {})}
          revealOnHover={flat}
          quietDefaults={!flat}
          singleLine={flat && desktop}
          title={list.title}
          shopping={shopping}
          folderName={folderName}
          due={due}
          location={list.location ?? undefined}
          repeat={repeatLabel(list)}
          // Le dossier se change ici parce que la liste s'y voit aussi (A.2) :
          // c'est la même liste, pas une copie rangée ailleurs.
          onFolderPress={(event) =>
            setFolderMenu({ x: event.nativeEvent.pageX, y: event.nativeEvent.pageY })
          }
          // L'échéance se change d'un appui, sans passer par « Modifier la liste ».
          onDuePress={openDuePanel}
          dueSlot={
            <InlinePicker
              mode="date"
              value={dueText}
              onChange={(next) => saveDue(next, timeOf(list.dueAt, list.dueAllDay), setDueError)}
              onNativePress={openDuePanel}
              accessibilityLabel={`Échéance de ${list.title} : ${due ?? "aucune"}`}
            >
              <View className={cn("rounded-md px-1.5", flat ? "py-0.5" : "py-1")}>
                <Text className="text-muted-foreground text-xs" numberOfLines={1}>
                  {due ?? "Date"}
                </Text>
              </View>
            </InlinePicker>
          }
          // Une liste sans heure propose d'en poser une, comme « Dossier » et
          // « Date » le font : sans cela, aucun geste n'y mène.
          timeSlot={
            time || !list.dueAt ? undefined : (
              <InlinePicker
                mode="time"
                value=""
                onChange={(next) => saveDue(dueText, next, setDueError)}
                onNativePress={openDuePanel}
                accessibilityLabel={`Heure de ${list.title} : aucune`}
              >
                <View className={cn("rounded-md px-1.5", flat ? "py-0.5" : "py-1")}>
                  <Text className="text-muted-foreground text-xs">Heure</Text>
                </View>
              </InlinePicker>
            )
          }
          onTypePress={(event) =>
            setTypeMenu({ x: event.nativeEvent.pageX, y: event.nativeEvent.pageY })
          }
          onMenuPress={(event) =>
            setMenu({ x: event.nativeEvent.pageX, y: event.nativeEvent.pageY })
          }
          menuLabel={`Actions pour ${list.title}`}
          leading={
            <>
              <CollapsibleTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  hitSlop={8}
                  accessibilityLabel={open ? `Replier ${list.title}` : `Déplier ${list.title}`}
                  className={flat ? "-ml-1 size-7" : "-ml-1 size-8"}
                >
                  <Icon
                    as={open ? ChevronDown : ChevronRight}
                    size={16}
                    className="text-muted-foreground"
                  />
                </Button>
              </CollapsibleTrigger>

              <TaskRowCheckbox
                done={allDone}
                label={
                  allDone
                    ? `Décocher toute la liste ${list.title}`
                    : `Cocher toute la liste ${list.title}`
                }
                onPress={toggleAll}
              />

              {/* L'heure reste affichée pendant la modification du titre : le champ
                  la masquait, et on ne la retrouvait qu'après (retour de Yann,
                  26 novembre). La marge la dégage de la zone d'appui de la case. */}
              {time ? (
                <View className="ml-1">
                  <InlinePicker
                    mode="time"
                    value={timeOf(list.dueAt, list.dueAllDay)}
                    onChange={(next) => saveDue(dueText, next, setDueError)}
                    onNativePress={openDuePanel}
                    accessibilityLabel={`Heure de ${list.title} : ${time}`}
                  >
                    <Text className="text-sm font-semibold">{time}</Text>
                  </InlinePicker>
                </View>
              ) : null}

              {renaming ? (
                <TextInput
                  ref={titleInput}
                  value={draftTitle}
                  onChangeText={setDraftTitle}
                  autoFocus
                  selectTextOnFocus={caretMode.current === "all"}
                  onFocus={() => {
                    if (caretMode.current === "all") return;
                    const at = caretMode.current === "start" ? 0 : draftTitle.length;
                    requestAnimationFrame(() => {
                      // Sur le web, la référence est l'élément du navigateur, qui n'a pas `setSelection`.
                      const node: unknown = titleInput.current;
                      if (Platform.OS === "web" && node instanceof HTMLInputElement) {
                        node.setSelectionRange(at, at);
                      } else {
                        titleInput.current?.setSelection(at, at);
                      }
                    });
                  }}
                  maxLength={120}
                  accessibilityLabel={`Titre de la liste ${list.title}`}
                  onSelectionChange={(event) => {
                    titleCaret.current = event.nativeEvent.selection;
                  }}
                  onKeyPress={(event) => {
                    const key = event.nativeEvent.key;
                    if (key === "Escape") {
                      cancelRename.current = true;
                      finishRename();
                    } else if (key === "Enter" && onTitleEnter && draftTitle.trim().length > 0) {
                      // Sur le web, la position se lit dans le champ lui-même : celle que signale
                      // `onSelectionChange` peut être en retard d'un geste.
                      const target: unknown = event.target;
                      const { start, end } =
                        Platform.OS === "web" &&
                        target instanceof HTMLInputElement &&
                        target.selectionStart !== null &&
                        target.selectionEnd !== null
                          ? { start: target.selectionStart, end: target.selectionEnd }
                          : titleCaret.current;
                      const side =
                        start === 0 && end === 0
                          ? "before"
                          : start >= draftTitle.length
                            ? "after"
                            : null;
                      if (side) {
                        event.preventDefault();
                        finishRename();
                        onTitleEnter(side);
                      }
                    } else if (key === "Backspace" && draftTitle.length === 0) {
                      // Retour arrière sur un titre déjà vide : la tâche principale se supprime sur
                      // l'instant, comme une ligne vide dans un traitement de texte (Yann, 16 décembre :
                      // plus de fenêtre de confirmation). Elle ne passe par la confirmation que si elle
                      // porte des tâches ou se répète : y perdre du contenu ou une série d'un coup
                      // serait sans retour.
                      event.preventDefault();
                      cancelRename.current = true;
                      finishRename();
                      const holdsTasks = list.tasks.some((task) => task.title.trim().length > 0);
                      if (holdsTasks || list.rrule) onDelete();
                      else removeList.mutate(list.id);
                    }
                  }}
                  onSubmitEditing={finishRename}
                  onBlur={finishRename}
                  style={{ fontFamily: FONT_FAMILY, minWidth: 220 }}
                  className={cn(
                    "text-foreground border-input rounded-md border px-1.5 py-0.5 text-sm font-semibold",
                    Platform.select({ web: "outline-none" }),
                  )}
                />
              ) : (
                <>
                  <Pressable
                    onPress={() => startTitleEdit("all")}
                    accessibilityRole="button"
                    accessibilityLabel={`Renommer ${list.title}`}
                    className="shrink"
                  >
                    <Text className="shrink text-sm font-semibold" numberOfLines={1}>
                      {list.title}
                    </Text>
                  </Pressable>
                </>
              )}
              {/* Derrière le titre : devant, il ne reste que le repli. */}
              {gripRef ? (
                <TaskRowGrip
                  draggable
                  gripRef={gripRef}
                  label={`Déplacer la liste ${list.title}`}
                />
              ) : null}
            </>
          }
        />

        {dueError ? <Text className="text-destructive pl-2 pt-0.5 text-xs">{dueError}</Text> : null}

        <CollapsibleContent>
          {/* La capture ne demande rien d'autre que du texte : ni date, ni
              dossier au moment où l'on écrit (§13.4.1). Le reste se pose
              ensuite, sur la liste. */}
          <TaskListCardBody desktop={desktop}>
            <TaskListEditor
              list={list}
              query={query}
              onOpenTask={onOpenTask}
              {...(visibleTaskIds ? { visibleTaskIds } : {})}
              {...(dueOnForNew ? { dueOnForNew } : {})}
              {...(flat ? { addPlaceholder: "" } : {})}
            />
          </TaskListCardBody>
        </CollapsibleContent>
      </Collapsible>

      {/* Monté à la demande : `ContextMenu` rend une fenêtre modale dès qu'il
          existe, il n'a pas de garde interne. */}
      {menu ? (
        <ContextMenu x={menu.x} y={menu.y} items={items} onClose={() => setMenu(null)} />
      ) : null}
      {folderMenu ? (
        <ContextMenu
          x={folderMenu.x}
          y={folderMenu.y}
          items={folderItems}
          onClose={() => setFolderMenu(null)}
        />
      ) : null}
      {typeMenu ? (
        <ContextMenu
          x={typeMenu.x}
          y={typeMenu.y}
          items={typeItems}
          onClose={() => setTypeMenu(null)}
        />
      ) : null}
      {duePanel ? (
        <ListDuePanel list={list} x={duePanel.x} y={duePanel.y} onClose={() => setDuePanel(null)} />
      ) : null}
    </TaskListCardFrame>
  );
}

/**
 * Ex. « 14h30 · jeudi 4 septembre », ou rien quand la liste n'a pas d'échéance.
 *
 * L'heure ne s'affiche que si l'échéance en vise une : `dueAllDay` le dit,
 * plutôt que de le relire dans l'horloge de l'appareil.
 */
/**
 * Ce que la carte dit de la répétition : le choix (« Toutes les semaines »), ou
 * « Répétition » pour une règle de Jean-Claude que les quatre choix ne disent pas.
 */
function repeatLabel(list: Pick<TaskList, "rrule" | "dueAt">): string | undefined {
  const start = list.dueAt ? new Date(list.dueAt) : new Date();
  const preset = presetOfRrule(list.rrule, start);
  if (preset === "none") return undefined;
  // Une série du mardi et du jeudi se dit « Chaque mardi, jeudi », pas « Toutes les semaines ».
  const days = weekdaysOfRrule(list.rrule);
  if (
    preset === "weekly" &&
    (days.length > 1 || (days[0] !== undefined && days[0] !== weekdayCodeOf(start)))
  ) {
    const said = list.rrule === null ? undefined : describeRrule(list.rrule);
    if (said !== undefined) return `${said.charAt(0).toUpperCase()}${said.slice(1)}`;
  }
  if (preset === "custom") {
    const said = list.rrule === null ? undefined : describeRrule(list.rrule);
    return said === undefined ? "Répétition" : `${said.charAt(0).toUpperCase()}${said.slice(1)}`;
  }
  return RECURRENCE_CHOICES.find((choice) => choice.preset === preset)?.label;
}

export function dueLabel(list: Pick<TaskList, "dueAt" | "dueAllDay">): string | undefined {
  // `!` plutôt que `=== null` : le site et le serveur se déploient séparément, et
  // un serveur pas encore à jour ne renvoie pas `dueAt` pour une liste d'espace.
  if (!list.dueAt) return undefined;

  const due = new Date(list.dueAt);
  return list.dueAllDay === false
    ? `${formatTime(list.dueAt)} · ${formatFullDay(due)}`
    : formatFullDay(due);
}
