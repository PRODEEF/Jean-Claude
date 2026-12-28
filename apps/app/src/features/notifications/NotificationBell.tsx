import { useState } from "react";
import { View } from "react-native";
import { Mail } from "lucide-react-native";
import { InvitationsDialog } from "@/features/workspace/InvitationsDialog";
import { useReceivedInvitations } from "@/features/workspace/hooks/use-workspaces";
import { useTheme } from "@/shared/providers/theme-provider";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon";
import { Text } from "@/shared/ui/text";

/**
 * L'enveloppe des notifications, avec sa pastille rouge tant qu'une invitation attend (demande de
 * Yann, 13 décembre : la notification n'était « pas trop visible »). Elle vit en bas de la bande
 * d'icônes et en haut à droite du bandeau, et ouvre la même fenêtre. Le rouge est ici voulu par
 * Yann : c'est le seul endroit qui l'emploie pour autre chose qu'une panne.
 */
export function NotificationBell({
  rail = false,
  label,
}: {
  rail?: boolean;
  /** Bande agrandie : le nom s'affiche à côté de l'enveloppe. */
  label?: string;
}) {
  const { palette } = useTheme();
  const [open, setOpen] = useState(false);
  const invitations = useReceivedInvitations();
  const waiting = (invitations.data ?? []).filter((item) => item.status === "pending").length;

  return (
    <View className={label ? "relative px-2" : "relative"}>
      <Button
        variant="ghost"
        size="icon"
        className={label ? "w-full justify-start gap-3 px-2" : undefined}
        onPress={() => setOpen(true)}
        accessibilityLabel={waiting > 0 ? `Notifications, ${waiting} en attente` : "Notifications"}
      >
        <Icon
          as={Mail}
          size={rail ? 20 : 18}
          className={rail ? "text-primary" : "text-muted-foreground"}
        />
        {label ? (
          <Text numberOfLines={1} className="flex-1 text-sm">
            {label}
          </Text>
        ) : null}
      </Button>
      {waiting > 0 ? (
        <View
          pointerEvents="none"
          className={`absolute top-1 size-2.5 rounded-full ${label ? "left-7" : "right-1"}`}
          style={{ backgroundColor: palette.danger }}
        />
      ) : null}
      <InvitationsDialog open={open} onClose={() => setOpen(false)} />
    </View>
  );
}
