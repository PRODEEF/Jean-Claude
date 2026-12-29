import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { MoreHorizontal } from "lucide-react-native";
import { Pressable, StyleSheet } from "react-native";
import { api } from "@/shared/lib/api";
import { ConversationDialog } from "@/features/conversation/ConversationDialog";
import { ConversationThread } from "@/features/conversation/ConversationThread";
import { MeetingRecorderBar } from "@/features/meeting/MeetingRecorderBar";
import { ScreenShell } from "@/shared/ui/screen-shell";
import { useBreakpoint } from "@/shared/hooks/use-breakpoint";
import { useTheme } from "@/shared/providers/theme-provider";

/** Fil d'une conversation classique. */
export default function ConversationScreen() {
  const { id, draft, attachmentIds } = useLocalSearchParams<{
    id: string;
    draft?: string;
    attachmentIds?: string;
  }>();
  const { palette } = useTheme();
  const breakpoint = useBreakpoint();
  const router = useRouter();
  const [actionsOpen, setActionsOpen] = useState(false);

  const conversation = useQuery({
    queryKey: ["conversation", id],
    queryFn: () => api.conversations.get(id),
  });

  return (
    <ScreenShell
      title={conversation.data?.title ?? ""}
      // Le retour n'a de sens que lorsque la barre latérale est escamotée :
      // au-delà du point de rupture, elle reste visible à gauche et le lien
      // ferait double emploi.
      onBack={breakpoint === "compact" ? () => router.back() : undefined}
      // Le « … » de la maquette. Il n'apparaît qu'une fois la conversation
      // chargée : sans elle, la fenêtre n'aurait ni titre ni rangement à
      // présenter.
      action={
        conversation.data ? (
          <Pressable
            onPress={() => setActionsOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Renommer, ranger ou supprimer la conversation"
            hitSlop={8}
            style={styles.actions}
          >
            <MoreHorizontal size={20} color={palette.textMuted} />
          </Pressable>
        ) : null
      }
      // Le fil porte son propre défilement : sa `FlatList` perdrait sa
      // virtualisation dans le `ScrollView` du shell.
      scrolls={false}
    >
      {/* La réunion enregistrée montre son bandeau : point rouge, temps, ligne audio qui défile. */}
      {conversation.data?.kind === "meeting" ? <MeetingRecorderBar conversationId={id} /> : null}

      <ConversationThread
        conversationId={id}
        initialDraft={draft}
        initialAttachmentIds={attachmentIds ? attachmentIds.split(",") : undefined}
      />

      <ConversationDialog
        conversation={actionsOpen ? (conversation.data ?? null) : null}
        onClose={() => setActionsOpen(false)}
        onDeleted={() => {
          setActionsOpen(false);
          // `replace` et non `push` : la conversation supprimée ne doit pas
          // rester dans l'historique de navigation.
          // Une réunion ou une visio supprimée ramène à sa section (la barre garde son onglet).
          const kind = conversation.data?.kind;
          router.replace(kind === "meeting" ? "/meeting" : kind === "visio" ? "/visio" : "/chat");
        }}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  actions: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
});
