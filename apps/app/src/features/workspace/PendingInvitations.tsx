import { View } from "react-native";
import { useRouter } from "expo-router";
import { useTheme } from "@/shared/providers/theme-provider";
import { Button } from "@/shared/ui/button";
import { Text } from "@/shared/ui/text";
import {
  useReceivedInvitations,
  useWorkspaceActions,
  workspaceErrorMessage,
} from "./hooks/use-workspaces";

/**
 * Les invitations en attente, en tête de l'accueil de l'espace collaboratif : une personne invitée
 * qui se connecte y arrive et les trouve là, sans chercher une notification (Yann, 13 décembre).
 */
export function PendingInvitations() {
  const router = useRouter();
  const { palette } = useTheme();
  const invitations = useReceivedInvitations();
  const { accept, decline } = useWorkspaceActions();

  const pending = (invitations.data ?? []).filter((invitation) => invitation.status === "pending");
  if (pending.length === 0) return null;

  const answering = accept.isPending || decline.isPending;
  const error = workspaceErrorMessage(
    accept.error ?? decline.error,
    "La réponse n'a pas pu être envoyée. Réessayez dans un instant.",
  );

  return (
    <View className="w-full max-w-xl gap-3 self-center px-4 pt-6">
      <Text className="text-base font-semibold text-foreground">
        {pending.length === 1
          ? "Vous avez une invitation"
          : `Vous avez ${pending.length} invitations`}
      </Text>
      {pending.map((invitation) => (
        <View
          key={invitation.id}
          className="gap-3 rounded-lg border border-border bg-card px-4 py-3"
        >
          <Text className="text-sm text-foreground">
            Vous êtes invité dans{" "}
            <Text className="text-sm font-semibold">{invitation.workspaceName}</Text>
          </Text>
          <View className="flex-row justify-end gap-2">
            <Button
              variant="outline"
              disabled={answering}
              onPress={() => decline.mutate(invitation.id)}
              accessibilityLabel={`Refuser l'invitation dans ${invitation.workspaceName}`}
            >
              <Text>Refuser</Text>
            </Button>
            <Button
              disabled={answering}
              style={{ backgroundColor: palette.accent }}
              onPress={() =>
                accept.mutate(invitation.id, {
                  onSuccess: (workspace) => router.push(`/workspace/${workspace.id}`),
                })
              }
              accessibilityLabel={`Rejoindre ${invitation.workspaceName}`}
            >
              <Text style={{ color: palette.accentText }}>Rejoindre</Text>
            </Button>
          </View>
        </View>
      ))}
      {error ? <Text className="text-xs text-destructive">{error}</Text> : null}
    </View>
  );
}
