import { Fragment, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { Check, Copy, MoreHorizontal } from "lucide-react-native";
import type { Workspace, WorkspaceInvitation, WorkspaceMember } from "@jc/domain";
import { useCreateGroup } from "@/features/group/hooks/use-groups";
import { useAuth } from "@/shared/providers/auth-provider";
import { useTheme } from "@/shared/providers/theme-provider";
import { Button } from "@/shared/ui/button";
import { ContextMenu, type ContextMenuItem } from "@/shared/ui/context-menu";
import { Icon } from "@/shared/ui/icon";
import { Input } from "@/shared/ui/input";
import { Modal } from "@/shared/ui/modal";
import { FORM_MAX_WIDTH, ScreenShell } from "@/shared/ui/screen-shell";
import { Separator } from "@/shared/ui/separator";
import { Text } from "@/shared/ui/text";
import {
  useWorkspaceActions,
  useWorkspaceInvitations,
  useWorkspaceMembers,
  useWorkspaces,
  workspaceErrorMessage,
} from "./hooks/use-workspaces";
import { invitationMessage } from "./invitation-message";
import { WorkspaceLeaveDialog } from "./WorkspaceLeaveDialog";
import { WorkspaceNameDialog } from "./WorkspaceNameDialog";

/**
 * Un espace de collaboration : ses membres, les invitations (admin), le démarrage d'une conversation, puis quitter ou supprimer l'espace.
 *
 * Les discussions de groupe s'ouvrent depuis la barre latérale.
 * Les droits sont vérifiés par le serveur ; l'écran ne fait que masquer les
 * gestes qu'un simple membre n'a pas.
 */
export function WorkspaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { palette } = useTheme();
  const workspaces = useWorkspaces();
  const workspace = workspaces.data?.find((candidate) => candidate.id === id) ?? null;
  const [renaming, setRenaming] = useState(false);

  if (workspaces.isLoading) {
    return (
      <ScreenShell title="">
        <ActivityIndicator color={palette.accent} />
      </ScreenShell>
    );
  }

  if (!workspace) {
    return (
      <ScreenShell title="Espace introuvable" maxWidth={FORM_MAX_WIDTH}>
        <Text className="text-sm text-muted-foreground">
          {workspaces.error
            ? "Les espaces n'ont pas pu être chargés. Réessayez dans un instant."
            : "Cet espace n'existe pas, ou vous n'en faites plus partie."}
        </Text>
      </ScreenShell>
    );
  }

  const isAdmin = workspace.role === "admin";

  return (
    <ScreenShell
      title="Espace de collaboration"
      maxWidth={FORM_MAX_WIDTH}
      action={
        isAdmin ? (
          <Button variant="outline" onPress={() => setRenaming(true)}>
            <Text>Renommer</Text>
          </Button>
        ) : undefined
      }
    >
      <View className="gap-8 pb-8">
        <Text className="text-xl font-semibold" role="heading">
          {`Nom de l'espace : ${workspace.name}`}
        </Text>
        <MembersSection workspace={workspace} />
        {isAdmin ? <InvitationsSection workspace={workspace} /> : null}
        <ConversationsSection workspace={workspace} />
        <LeaveDeleteSection workspace={workspace} />
      </View>

      <WorkspaceNameDialog
        target={renaming ? { kind: "rename", workspace } : null}
        onClose={() => setRenaming(false)}
        onDone={() => setRenaming(false)}
      />
    </ScreenShell>
  );
}

/** Menu d'un membre, ouvert au point du clic. */
type MemberMenu = { member: WorkspaceMember; x: number; y: number };

function MembersSection({ workspace }: { workspace: Workspace }) {
  const { session } = useAuth();
  const members = useWorkspaceMembers(workspace.id);
  const { changeRole, removeMember } = useWorkspaceActions();
  const [menu, setMenu] = useState<MemberMenu | null>(null);
  const [removing, setRemoving] = useState<WorkspaceMember | null>(null);
  const isAdmin = workspace.role === "admin";
  const selfId = session?.user.id;

  const menuItems = (member: WorkspaceMember): ContextMenuItem[] => [
    {
      label: member.role === "admin" ? "Retirer le rôle d'admin" : "Nommer admin",
      onPress: () => {
        setMenu(null);
        changeRole.mutate({
          workspaceId: workspace.id,
          userId: member.userId,
          role: member.role === "admin" ? "member" : "admin",
        });
      },
    },
    // On se retire soi-même par « Quitter l'espace », en bas de l'écran.
    ...(member.userId === selfId
      ? []
      : [
          {
            label: "Retirer de l'espace",
            destructive: true,
            onPress: () => {
              setMenu(null);
              setRemoving(member);
            },
          },
        ]),
  ];

  const roleError = workspaceErrorMessage(
    changeRole.error,
    "Le rôle n'a pas pu être changé. Réessayez dans un instant.",
  );

  return (
    <View className="gap-3">
      <SectionTitle>Membres</SectionTitle>

      {members.isLoading ? <ActivityIndicator /> : null}
      {members.error ? (
        <Text className="text-sm text-destructive">
          Les membres n'ont pas pu être chargés. Réessayez dans un instant.
        </Text>
      ) : null}
      {roleError ? <Text className="text-sm text-destructive">{roleError}</Text> : null}

      {members.data ? (
        <View className="overflow-hidden rounded-xl border border-border bg-card">
          {members.data.map((member, index) => (
            <Fragment key={member.userId}>
              {index > 0 ? <Separator /> : null}
              <MemberRow
                member={member}
                isSelf={member.userId === selfId}
                {...(isAdmin
                  ? { onMenu: (x: number, y: number) => setMenu({ member, x, y }) }
                  : {})}
              />
            </Fragment>
          ))}
        </View>
      ) : null}

      {menu ? (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={menuItems(menu.member)}
          onClose={() => setMenu(null)}
        />
      ) : null}

      {removing ? (
        <Modal
          open
          onClose={() => setRemoving(null)}
          variant="confirm"
          title={`Retirer ${memberName(removing)} de l'espace ?`}
          description="Cette personne perd l'accès à l'espace et à ses conversations. Ses messages restent."
          error={workspaceErrorMessage(
            removeMember.error,
            "Le retrait a échoué. Réessayez dans un instant.",
          )}
          actions={[
            {
              label: "Annuler",
              onPress: () => setRemoving(null),
              disabled: removeMember.isPending,
            },
            {
              label: "Retirer",
              variant: "destructive",
              disabled: removeMember.isPending,
              onPress: () =>
                removeMember.mutate(
                  { workspaceId: workspace.id, userId: removing.userId },
                  { onSuccess: () => setRemoving(null) },
                ),
            },
          ]}
        />
      ) : null}
    </View>
  );
}

function MemberRow({
  member,
  isSelf,
  onMenu,
}: {
  member: WorkspaceMember;
  isSelf: boolean;
  /** Absent pour un simple membre : il n'a aucun geste sur les autres. */
  onMenu?: (x: number, y: number) => void;
}) {
  const details = [
    member.displayName ? member.email : null,
    member.role === "admin" ? "Admin" : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View className="min-h-11 flex-row items-center gap-3 px-4 py-1.5">
      {/* Nom, adresse et statut sur une seule ligne : plus compact (Yann, 19 décembre). */}
      <View className="min-w-0 flex-1">
        <Text className="text-sm font-medium" numberOfLines={1}>
          {memberName(member)}
          {isSelf ? (
            <Text className="text-sm font-normal text-muted-foreground"> (vous)</Text>
          ) : null}
          {details ? (
            <Text className="text-xs font-normal text-muted-foreground">{` · ${details}`}</Text>
          ) : null}
        </Text>
      </View>

      {onMenu ? (
        <Button
          variant="ghost"
          size="icon"
          onPress={(event) => onMenu(event.nativeEvent.pageX, event.nativeEvent.pageY)}
          accessibilityLabel={`Actions pour ${memberName(member)}`}
        >
          <Icon as={MoreHorizontal} size={16} className="text-muted-foreground" />
        </Button>
      ) : null}
    </View>
  );
}

function InvitationsSection({ workspace }: { workspace: Workspace }) {
  const workspaceId = workspace.id;
  const invitations = useWorkspaceInvitations(workspaceId, true);
  const { invite, revoke } = useWorkspaceActions();
  const [email, setEmail] = useState("");
  const trimmed = email.trim();

  const submit = () => {
    if (!trimmed || invite.isPending) return;
    invite.mutate({ workspaceId, email: trimmed }, { onSuccess: () => setEmail("") });
  };

  const error =
    workspaceErrorMessage(invite.error, "L'invitation n'a pas pu être envoyée.") ??
    workspaceErrorMessage(revoke.error, "L'invitation n'a pas pu être annulée.");

  return (
    <View className="gap-3">
      <SectionTitle>Inviter</SectionTitle>
      <Text className="text-sm text-muted-foreground">
        Aucun e-mail n'est envoyé : copiez le message d'invitation et envoyez-le vous-même. La
        personne verra l'invitation en se connectant avec cette adresse.
      </Text>

      <View className="flex-row items-center gap-2">
        <Input
          className="flex-1"
          value={email}
          onChangeText={setEmail}
          onSubmitEditing={submit}
          placeholder="adresse@exemple.fr"
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="send"
          accessibilityLabel="Adresse e-mail à inviter"
        />
        <Button onPress={submit} disabled={!trimmed || invite.isPending}>
          <Text>Inviter</Text>
        </Button>
      </View>

      {error ? <Text className="text-sm text-destructive">{error}</Text> : null}

      {invitations.data && invitations.data.length > 0 ? (
        <View className="overflow-hidden rounded-xl border border-border bg-card">
          {invitations.data.map((invitation, index) => (
            <Fragment key={invitation.id}>
              {index > 0 ? <Separator /> : null}
              <InvitationRow
                invitation={invitation}
                workspaceName={workspace.name}
                disabled={revoke.isPending}
                onRevoke={() => revoke.mutate({ workspaceId, invitationId: invitation.id })}
              />
            </Fragment>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function InvitationRow({
  invitation,
  workspaceName,
  disabled,
  onRevoke,
}: {
  invitation: WorkspaceInvitation;
  workspaceName: string;
  disabled: boolean;
  onRevoke: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const copy = () => {
    Clipboard.setStringAsync(invitationMessage(workspaceName, invitation.email))
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2_000);
      })
      .catch((error: unknown) => {
        // Le navigateur peut refuser l'accès au presse-papier : rien à dire à
        // l'utilisateur, mais l'échec ne doit pas disparaître.
        console.warn("Copie du message d'invitation refusée", error);
      });
  };

  return (
    <View className="min-h-14 flex-row items-center gap-3 px-4 py-3">
      <View className="min-w-0 flex-1">
        <Text className="text-sm" numberOfLines={1}>
          {invitation.email}
        </Text>
        <Text className="text-xs text-muted-foreground">En attente</Text>
      </View>
      <Button
        variant="ghost"
        onPress={copy}
        accessibilityLabel={`Copier le message d'invitation pour ${invitation.email}`}
        className="gap-2"
      >
        <Icon as={copied ? Check : Copy} size={14} className="text-muted-foreground" />
        <Text className="text-sm text-muted-foreground">
          {copied ? "Copié" : "Copier le message"}
        </Text>
      </Button>
      <Button
        variant="ghost"
        onPress={onRevoke}
        disabled={disabled}
        accessibilityLabel={`Annuler l'invitation de ${invitation.email}`}
      >
        <Text className="text-destructive">Annuler</Text>
      </Button>
    </View>
  );
}

/**
 * Démarrer une conversation de l'espace : le nom suffit, on peut la lancer seul.
 * Les autres membres s'ajoutent ensuite, depuis la conversation.
 */
function ConversationsSection({ workspace }: { workspace: Workspace }) {
  const router = useRouter();
  const create = useCreateGroup();
  const [title, setTitle] = useState("");
  const trimmed = title.trim();

  const submit = () => {
    if (!trimmed || create.isPending) return;
    create.mutate(
      { workspaceId: workspace.id, title: trimmed, memberIds: [] },
      {
        onSuccess: (group) => {
          setTitle("");
          router.push(`/workspace/${workspace.id}/group/${group.id}`);
        },
      },
    );
  };

  return (
    <View className="gap-3">
      <SectionTitle>Conversations</SectionTitle>
      <View className="flex-row items-center gap-2">
        <Input
          className="flex-1"
          value={title}
          onChangeText={setTitle}
          onSubmitEditing={submit}
          placeholder="Nom de la conversation"
          maxLength={120}
          returnKeyType="done"
          accessibilityLabel="Nom de la conversation"
        />
        <Button onPress={submit} disabled={!trimmed || create.isPending}>
          <Text>Démarrer la conversation</Text>
        </Button>
      </View>
      {create.error ? (
        <Text className="text-sm text-destructive">
          {workspaceErrorMessage(
            create.error,
            "La conversation n'a pas pu être créée. Réessayez dans un instant.",
          )}
        </Text>
      ) : null}
    </View>
  );
}

/** Quitter, et pour un admin supprimer : deux gestes rouges, chacun confirmé. */
function LeaveDeleteSection({ workspace }: { workspace: Workspace }) {
  const { session } = useAuth();
  const { palette } = useTheme();
  const [leaving, setLeaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!session?.user.id) return null;

  // Contour rouge, fond blanc : un rouge moins agressif qu'un bouton plein (Yann, 19 décembre).
  const redOutline = { borderColor: palette.danger } as const;

  return (
    <View className="items-stretch gap-3">
      <Button variant="outline" style={redOutline} onPress={() => setLeaving(true)}>
        <Text style={{ color: palette.danger }}>QUITTER L'ESPACE</Text>
      </Button>
      {workspace.role === "admin" ? (
        <Button variant="outline" style={redOutline} onPress={() => setDeleting(true)}>
          <Text style={{ color: palette.danger }}>SUPPRIMER L'ESPACE</Text>
        </Button>
      ) : null}

      <WorkspaceLeaveDialog
        workspace={leaving ? workspace : null}
        onClose={() => setLeaving(false)}
      />

      <WorkspaceDeleteDialog
        workspace={deleting ? workspace : null}
        onClose={() => setDeleting(false)}
      />
    </View>
  );
}

/**
 * Suppression d'un espace : on retape son nom, comme pour un dépôt GitHub.
 * Le serveur refuse tant que d'autres membres restent ; on le dit d'avance
 * plutôt que de laisser l'admin cliquer pour rien.
 */
function WorkspaceDeleteDialog({
  workspace,
  onClose,
}: {
  workspace: Workspace | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const { remove } = useWorkspaceActions();
  const members = useWorkspaceMembers(workspace?.id ?? "", workspace !== null);
  const [typed, setTyped] = useState("");

  if (!workspace) return null;

  const others = (members.data ?? []).length - 1;
  const matches = typed.trim() === workspace.name;
  const ready = matches && others <= 0 && !remove.isPending;

  const close = () => {
    setTyped("");
    onClose();
  };

  return (
    <Modal
      open
      onClose={close}
      title={`Supprimer « ${workspace.name} » ?`}
      description="L'espace, ses conversations et ses invitations sont supprimés. C'est définitif."
      error={workspaceErrorMessage(
        remove.error,
        "La suppression a échoué. Réessayez dans un instant.",
      )}
      actions={[
        { label: "Annuler", onPress: close, disabled: remove.isPending },
        {
          label: "Supprimer l'espace",
          variant: "destructive",
          disabled: !ready,
          onPress: () =>
            remove.mutate(workspace.id, {
              onSuccess: () => {
                close();
                router.replace("/chat");
              },
            }),
        },
      ]}
    >
      {others > 0 ? (
        <Text className="text-sm text-destructive">
          {others === 1
            ? "Pour supprimer l'espace, retirez d'abord l'autre membre (menu « … » à droite de son nom). Il en sera prévenu."
            : `Pour supprimer l'espace, retirez d'abord les ${others} autres membres (menu « … » à droite de leur nom). Ils en seront prévenus.`}
        </Text>
      ) : null}
      <Text className="text-sm">Pour confirmer, écrivez le nom de l'espace :</Text>
      <Text className="text-sm font-semibold">{workspace.name}</Text>
      <Input
        value={typed}
        onChangeText={setTyped}
        placeholder={workspace.name}
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel="Nom de l'espace à retaper pour confirmer"
      />
    </Modal>
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <Text className="text-base font-semibold" role="heading">
      {children}
    </Text>
  );
}

/** Le nom choisi, sinon l'adresse : un membre sans nom reste reconnaissable. */
function memberName(member: WorkspaceMember): string {
  return member.displayName ?? member.email ?? "Compte supprimé";
}
