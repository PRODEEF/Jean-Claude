import { useState } from "react";
import { ScrollView, View } from "react-native";
import {
  Archive,
  Flag,
  FolderInput,
  Mail,
  MailOpen,
  PenSquare,
  RefreshCw,
  Trash2,
  type LucideIcon,
} from "lucide-react-native";
import type { MailFolder } from "@jc/domain";
import { Button } from "@/shared/ui/button";
import { ContextMenu } from "@/shared/ui/context-menu";
import { Icon } from "@/shared/ui/icon";
import { SegmentedControl } from "@/shared/ui/segmented-control";
import { Text } from "@/shared/ui/text";

export type MailCommandBarProps = {
  /** « Nouveau message » : en tête de la barre, comme dans Outlook. */
  onCompose: () => void;
  /** « Tous / Non lus » filtre la liste : absent quand la liste n'est pas à l'écran (réglages). */
  showFilter: boolean;
  unseenOnly: boolean;
  onUnseenOnly: (value: boolean) => void;
  /** Les gestes sur un mail : cachés pendant la rédaction et dans les réglages. */
  showCommands: boolean;
  /** Rien n'est ouvert ni sélectionné : les gestes sur un mail n'ont pas de cible. */
  noTarget: boolean;
  /** On est dans la corbeille : jeter n'y a plus de sens. */
  inTrash: boolean;
  /** Les autres dossiers de la boîte du mail visé, pour « Déplacer ». */
  folders: MailFolder[];
  /** Tous les mails visés portent l'indicateur : le bouton propose de le retirer. */
  flagged: boolean;
  /** Au moins un mail visé n'est pas lu : le bouton propose de les marquer lus. */
  anyUnseen: boolean;
  refreshing: boolean;
  onDelete: () => void;
  onArchive: () => void;
  onMoveTo: (folderPath: string) => void;
  onToggleFlag: () => void;
  onToggleSeen: () => void;
  onRefresh: () => void;
};

/**
 * Barre d'actions au-dessus des colonnes, sur le modèle d'Outlook (Yann, 3 décembre) :
 * supprimer, archiver, déplacer, indicateur, marquer lu ou non lu, synchroniser.
 *
 * Les gestes visent la sélection s'il y en a une, sinon le mail ouvert — c'est ce
 * qui permet de marquer lus d'un coup des mails qu'on ne veut pas lire. Sur
 * téléphone, les mêmes gestes restent dans la lecture du mail, où l'écran manque
 * de place pour une barre.
 */
export function MailCommandBar({
  onCompose,
  showFilter,
  unseenOnly,
  onUnseenOnly,
  showCommands,
  noTarget,
  inTrash,
  folders,
  flagged,
  anyUnseen,
  refreshing,
  onDelete,
  onArchive,
  onMoveTo,
  onToggleFlag,
  onToggleSeen,
  onRefresh,
}: MailCommandBarProps) {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  return (
    <View className="border-border border-b">
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View className="flex-row items-center gap-1 px-3 py-1">
          <Button
            size="sm"
            onPress={onCompose}
            accessibilityRole="button"
            accessibilityLabel="Nouveau message"
          >
            <Icon as={PenSquare} className="size-4" />
            <Text>Nouveau message</Text>
          </Button>
          {showFilter ? (
            <View className="ml-2 shrink-0">
              <SegmentedControl
                options={[
                  { value: "all", label: "Tous" },
                  { value: "unseen", label: "Non lus" },
                ]}
                value={unseenOnly ? "unseen" : "all"}
                onChange={(value) => onUnseenOnly(value === "unseen")}
              />
            </View>
          ) : null}
          {showCommands ? (
            <>
              <Command
                icon={Trash2}
                label="Supprimer"
                disabled={noTarget || inTrash}
                onPress={onDelete}
              />
              <Command icon={Archive} label="Archiver" disabled={noTarget} onPress={onArchive} />
              <Command
                icon={FolderInput}
                label="Déplacer"
                disabled={noTarget || folders.length === 0}
                onPress={(x, y) => setMenu({ x, y })}
              />
              <Command
                icon={Flag}
                label={flagged ? "Retirer l'indicateur" : "Indicateur"}
                disabled={noTarget}
                onPress={onToggleFlag}
              />
              <Command
                icon={anyUnseen ? MailOpen : Mail}
                label={anyUnseen ? "Marquer comme lu" : "Marquer comme non lu"}
                disabled={noTarget}
                onPress={onToggleSeen}
              />
              {/* Synchroniser, comme Outlook : il tourne tant que la lecture dure. */}
              <Button
                variant="ghost"
                size="sm"
                onPress={onRefresh}
                disabled={refreshing}
                accessibilityRole="button"
                accessibilityLabel={refreshing ? "Synchronisation en cours" : "Synchroniser"}
                accessibilityState={{ busy: refreshing }}
              >
                {/* La rotation est posée sur un conteneur : sur l'icône elle-même, elle la faisait disparaître
                pendant toute la synchronisation (Yann, 7 décembre, vidéo). */}
                <View className={refreshing ? "animate-spin" : undefined}>
                  <Icon as={RefreshCw} className="size-4" />
                </View>
                <Text>Synchroniser</Text>
              </Button>
            </>
          ) : null}
        </View>
      </ScrollView>

      {menu ? (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={folders.map((folder) => ({
            label: folder.name,
            onPress: () => {
              setMenu(null);
              onMoveTo(folder.path);
            },
          }))}
          onClose={() => setMenu(null)}
        />
      ) : null}
    </View>
  );
}

function Command({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  disabled: boolean;
  onPress: (x: number, y: number) => void;
}) {
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={disabled}
      onPress={(event) => onPress(event.nativeEvent.pageX, event.nativeEvent.pageY)}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Icon as={icon} className="size-4" />
      <Text>{label}</Text>
    </Button>
  );
}
