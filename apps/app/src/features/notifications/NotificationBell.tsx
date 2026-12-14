import { useState } from "react";
import { View } from "react-native";
import { Mail } from "lucide-react-native";
import { InvitationsDialog } from "@/features/workspace/InvitationsDialog";
import { useReceivedInvitations } from "@/features/workspace/hooks/use-workspaces";
import { useTheme } from "@/shared/providers/theme-provider";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon";

/**
 * L'enveloppe des notifications, avec sa pastille rouge tant qu'une invitation attend (demande de
 * Yann, 13 décembre : la notification n'était « pas trop visible »). Elle vit en bas de la bande
 * d'icônes et en haut à droite du bandeau, et ouvre la même fenêtre. Le rouge est ici voulu par
 * Yann : c'est le seul endroit qui l'emploie pour autre chose qu'une panne.
 */
export function NotificationBell({ rail = false }: { rail?: boolean }) {
  const { palette } = useTheme();
  const [open, setOpen] = useState(false);
  const invitations = useReceivedInvitations();
  const waiting = (invitations.data ?? []).filter((item) => item.status === "pending").length;

  return (
    <View className="relative">
      <Button
        variant="ghost"
        size="icon"
        onPress={() => setOpen(true)}
        accessibilityLabel={waiting > 0 ? `Notifications, ${waiting} en attente` : "Notifications"}
      >
        <Icon
          as={Mail}
          size={rail ? 20 : 18}
          className={rail ? "text-primary" : "text-muted-foreground"}
        />
      </Button>
      {waiting > 0 ? (
        <View
          pointerEvents="none"
          className="absolute right-1 top-1 size-2.5 rounded-full"
          style={{ backgroundColor: palette.danger }}
        />
      ) : null}
      <InvitationsDialog open={open} onClose={() => setOpen(false)} />
    </View>
  );
}
