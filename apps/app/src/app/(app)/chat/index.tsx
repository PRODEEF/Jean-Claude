import { useRef, useState } from "react";
import { StyleSheet, View, type TextInput } from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Sparkles } from "lucide-react-native";
import { spacing } from "@jc/design";
import { api } from "@/shared/lib/api";
import { Composer } from "@/features/conversation/Composer";
import { useAttachmentPicker } from "@/features/conversation/hooks/use-attachment-picker";
import { useComposerAttachments } from "@/features/conversation/hooks/use-composer-attachments";
import { Icon } from "@/shared/ui/icon";
import { VersionLabel } from "@/shared/ui/screen-shell";
import { Text } from "@/shared/ui/text";
import { useCurrentUser } from "@/shared/hooks/use-current-user";
import { useBreakpoint } from "@/shared/hooks/use-breakpoint";
import { cn } from "@/shared/lib/utils";

/**
 * Écran d'accueil : aucune conversation ouverte.
 *
 * La liste des conversations a rejoint la barre latérale, visible en permanence
 * sur desktop. La reproduire ici afficherait deux fois la même chose côte à
 * côte ; l'espace sert donc à amorcer l'échange, comme le font ChatGPT, Claude
 * et Perplexity (§4.2).
 *
 * La saisie remplace le bouton « Nouvelle conversation », y compris celui d'un
 * dossier vide (`folderId` en paramètre) : le premier message suffit à créer
 * le fil, et faire cliquer avant d'écrire ajoutait un geste sans rien demander
 * de plus (§13.4.1 — capture sans friction).
 */
export default function ChatHomeScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { firstName } = useCurrentUser();
  const breakpoint = useBreakpoint();
  const { folderId } = useLocalSearchParams<{ folderId?: string }>();
  const [draft, setDraft] = useState("");
  const inputRef = useRef<TextInput>(null);
  const attachments = useComposerAttachments();
  const picker = useAttachmentPicker(attachments.add, inputRef);

  // La conversation naît sans qu'on demande où la ranger ; le message part
  // avec elle et s'envoie à l'ouverture du fil, ce qui évite d'inventer un
  // second chemin d'envoi (§13.4.1). `folderId` est la seule exception : venir
  // d'un dossier vide dit déjà où ranger, pas la peine de le redemander. Le
  // trombone, lui, fonctionne dès cet écran : l'upload ne dépend que de
  // l'utilisateur authentifié, jamais d'une conversation qui n'existe pas
  // encore.
  const create = useMutation({
    mutationFn: (_input: { content: string; attachmentIds: string[] }) =>
      api.conversations.create({ folderIds: folderId ? [folderId] : [] }),
    onSuccess: async (conversation, input) => {
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      router.push({
        pathname: "/chat/[id]",
        params: {
          id: conversation.id,
          draft: input.content,
          ...(input.attachmentIds.length > 0
            ? { attachmentIds: input.attachmentIds.join(",") }
            : {}),
        },
      });
    },
  });

  const start = () => {
    const content = draft.trim();
    const attachmentIds = attachments.readyIds;
    if (
      (content.length === 0 && attachmentIds.length === 0) ||
      create.isPending ||
      attachments.uploading
    ) {
      return;
    }
    setDraft("");
    attachments.reset();
    create.mutate({ content, attachmentIds });
  };

  const composer = (
    <Composer
      value={draft}
      onChangeText={setDraft}
      onSubmit={start}
      placeholder="Écrivez ce que vous avez en tête"
      busy={create.isPending}
      autoFocus
      inputRef={inputRef}
      attachments={attachments.items}
      onRemoveAttachment={attachments.remove}
      picker={picker}
    />
  );

  const createError = create.error ? (
    <Text className="text-center text-sm text-destructive">
      La conversation n'a pas pu être créée. Réessayez dans un instant.
    </Text>
  ) : null;

  return (
    <View
      className={cn(
        "flex-1 items-center justify-center bg-background",
        breakpoint === "expanded" ? "p-6" : "p-4",
      )}
    >
      <View style={styles.version}>
        <VersionLabel />
      </View>

      {/* Le bloc remonte un peu au-dessus du milieu : centré au pixel près, il
          paraît tomber, l'œil plaçant le centre d'un écran plus haut. */}
      <View style={styles.block}>
        <View className="size-12 items-center justify-center rounded-xl bg-primary">
          <Icon as={Sparkles} size={24} className="text-primary-foreground" />
        </View>

        <Text
          className={cn(
            "mt-4 text-center font-semibold text-foreground",
            breakpoint === "expanded" ? "text-3xl leading-10" : "text-2xl leading-8",
          )}
          style={styles.greeting}
        >
          {firstName
            ? `Bonjour ${firstName}, qu'est-ce qu'on fait aujourd'hui ?`
            : "Qu'est-ce qu'on fait aujourd'hui ?"}
        </Text>

        {createError ? <View className="mt-3">{createError}</View> : null}

        {/* Bornée comme le fil : la même saisie ne doit pas s'étaler sur un écran
            large ici et rester en colonne là-bas. */}
        <View style={styles.composer}>{composer}</View>

        {/* Formulation neutre : la barre latérale est à gauche sur desktop mais
            en tiroir sur téléphone. */}
        <Text className="mt-3 text-center text-sm text-muted-foreground">
          Ou reprenez une conversation déjà ouverte.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { width: "100%", alignItems: "center", marginBottom: spacing.xxxl },
  greeting: { maxWidth: 720 },
  composer: { width: "100%", maxWidth: 640, marginTop: spacing.xl },
  version: { position: "absolute", top: spacing.md, right: spacing.md },
});
