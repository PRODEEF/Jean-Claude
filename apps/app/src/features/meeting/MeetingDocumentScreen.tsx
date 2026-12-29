import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { StyleSheet, Text, TextInput, View } from "react-native";
import {
  MEETING_DOCUMENT_KINDS,
  MEETING_DOCUMENT_TITLES,
  type MeetingDocument,
  type MeetingDocumentKind,
} from "@jc/domain";
import { fontSize, radius, spacing } from "@jc/design";
import { api } from "@/shared/lib/api";
import { FONT_FAMILY } from "@/shared/lib/fonts";
import { useTheme } from "@/shared/providers/theme-provider";
import { Button } from "@/shared/ui/button";
import { Text as UiText } from "@/shared/ui/text";
import { ScreenShell } from "@/shared/ui/screen-shell";
import { meetingDocumentHref, useMeetingDocuments } from "./use-meeting-documents";

/** Pause après la dernière frappe avant d'enregistrer : assez courte pour ne rien perdre en fermant l'onglet. */
const SAVE_DELAY_MS = 800;

type SaveState = "idle" | "saving" | "saved" | "failed";

const SAVE_LABELS: Record<SaveState, string> = {
  idle: "",
  saving: "Enregistrement…",
  saved: "Enregistré",
  failed: "L'enregistrement a échoué. Réessayez en modifiant le texte.",
};

/**
 * Un document de réunion en traitement de texte simple : une zone de texte qui s'enregistre toute
 * seule. Sur le transcript, des boutons mènent aux trois autres documents (Yann, 29 décembre).
 */
export function MeetingDocumentScreen({
  conversationId,
  kind,
}: {
  conversationId: string;
  kind: MeetingDocumentKind;
}) {
  const { palette } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const documents = useMeetingDocuments(conversationId);
  const conversation = useQuery({
    queryKey: ["conversation", conversationId],
    queryFn: () => api.conversations.get(conversationId),
  });
  const saved = documents.data?.find((document) => document.kind === kind);

  // `null` : l'utilisateur n'a rien tapé, on montre le texte du serveur.
  const [draft, setDraft] = useState<string | null>(null);
  const [state, setState] = useState<SaveState>("idle");
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const save = useMutation({
    mutationFn: (content: string) => api.meetings.updateDocument(conversationId, kind, content),
    onSuccess: (document) => {
      queryClient.setQueryData<MeetingDocument[]>(["meeting-documents", conversationId], (list) =>
        list?.map((item) => (item.kind === document.kind ? document : item)),
      );
      setState("saved");
    },
    onError: () => setState("failed"),
  });

  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const content = pending.current;
    if (content === null) return;
    pending.current = null;
    setState("saving");
    save.mutate(content);
  };
  // Quitter la page enregistre ce qui n'est pas encore parti.
  const flushOnLeave = useRef(flush);
  flushOnLeave.current = flush;
  useEffect(() => () => flushOnLeave.current(), []);

  const onChange = (text: string) => {
    setDraft(text);
    pending.current = text;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DELAY_MS);
  };

  return (
    <ScreenShell title={MEETING_DOCUMENT_TITLES[kind]} scrolls={false}>
      <View style={styles.page}>
        {conversation.data ? (
          <Text style={[styles.meeting, { color: palette.textMuted }]} numberOfLines={1}>
            {conversation.data.title}
          </Text>
        ) : null}

        {kind === "transcript" ? (
          <View style={styles.links}>
            {MEETING_DOCUMENT_KINDS.filter((other) => other !== kind).map((other) => (
              <Button
                key={other}
                variant="outline"
                size="sm"
                accessibilityLabel={`Ouvrir ${MEETING_DOCUMENT_TITLES[other]}`}
                onPress={() => router.push(meetingDocumentHref(conversationId, other) as never)}
              >
                <UiText>{MEETING_DOCUMENT_TITLES[other]}</UiText>
              </Button>
            ))}
          </View>
        ) : null}

        {documents.isLoading ? null : saved ? (
          <TextInput
            value={draft ?? saved.content}
            onChangeText={onChange}
            onBlur={flush}
            multiline
            textAlignVertical="top"
            accessibilityLabel={MEETING_DOCUMENT_TITLES[kind]}
            style={[
              styles.input,
              {
                color: palette.text,
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          />
        ) : (
          <Text style={[styles.meeting, { color: palette.textMuted }]}>
            Ce document n'existe pas encore : il s'écrit à la fin de l'enregistrement.
          </Text>
        )}

        <Text
          style={[
            styles.status,
            { color: state === "failed" ? palette.danger : palette.textMuted },
          ]}
          accessibilityLiveRegion="polite"
        >
          {SAVE_LABELS[state]}
        </Text>
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    width: "100%",
    maxWidth: 900,
    alignSelf: "center",
    padding: spacing.lg,
    gap: spacing.md,
  },
  meeting: { fontFamily: FONT_FAMILY, fontSize: fontSize.sm },
  links: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    fontFamily: FONT_FAMILY,
    fontSize: fontSize.md,
    lineHeight: 24,
  },
  status: { fontFamily: FONT_FAMILY, fontSize: fontSize.xs, minHeight: 16 },
});
