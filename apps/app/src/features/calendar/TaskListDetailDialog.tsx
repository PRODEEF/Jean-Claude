import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { Pencil, Trash2 } from "lucide-react-native";
import type { TaskList, TaskListWithTasks } from "@jc/domain";
import { openTaskCount } from "@jc/domain";
import { Modal } from "@/shared/ui/modal";
import { Text } from "@/shared/ui/text";
import { TaskRow } from "@/features/todo/TaskRow";
import { TaskListDeleteDialog } from "@/features/todo/TaskListDeleteDialog";
import { remainingLabel } from "./DayAgenda";

export type TaskListDetailDialogProps = {
  /** `null` = fenêtre fermée. */
  list: TaskListWithTasks | null;
  onClose: () => void;
  /** Ouvre le formulaire de modification complet — un pas de plus, jamais le premier. */
  onEdit: (list: TaskList) => void;
};

/**
 * Détail d'une todoliste échue, au clic depuis l'agenda du jour — même geste
 * que pour un événement (§4.2) : les tâches elles-mêmes se cochent dans
 * l'onglet Mes listes, qui reste leur seul écran.
 */
export function TaskListDetailDialog({ list, onClose, onEdit }: TaskListDetailDialogProps) {
  if (!list) return null;
  return <Detail key={list.id} list={list} onClose={onClose} onEdit={onEdit} />;
}

function Detail({
  list,
  onClose,
  onEdit,
}: {
  list: TaskListWithTasks;
  onClose: () => void;
  onEdit: (list: TaskList) => void;
}) {
  const router = useRouter();
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  // Une liste qui se répète demande « cette date seulement » ou « toute la série » :
  // `occurrenceAt` est la date cliquée dans l'agenda.
  if (confirmingDelete) {
    return <TaskListDeleteDialog list={list} occurrenceAt={list.occurrenceAt} onClose={onClose} />;
  }

  return (
    <Modal
      open
      onClose={onClose}
      variant="form"
      title={list.title}
      description={remainingLabel(openTaskCount(list))}
      headerActions={[
        {
          icon: Trash2,
          label: "Supprimer la liste",
          destructive: true,
          onPress: () => setConfirmingDelete(true),
        },
        { icon: Pencil, label: "Modifier la liste", onPress: () => onEdit(list) },
      ]}
      actions={[
        {
          label: "Ouvrir la liste",
          variant: "default",
          onPress: () => {
            onClose();
            router.push(`/todo?list=${list.id}` as never);
          },
        },
      ]}
    >
      {/* Cochable ici même : le calendrier dit ce que porte la journée, mais
          n'oblige plus à changer d'onglet pour rayer ce qui est fait.
          "Ouvrir la liste" reste la voie vers l'édition complète — renommer,
          ajouter une tâche, poser une note. */}
      {list.tasks.length === 0 ? (
        <Text className="text-muted-foreground text-sm">Liste vide.</Text>
      ) : (
        <View className="gap-1">
          {list.tasks.map((task) => (
            <TaskRow key={task.id} task={task} />
          ))}
        </View>
      )}
    </Modal>
  );
}
