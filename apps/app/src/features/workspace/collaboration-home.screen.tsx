import { useState } from "react";
import { useRouter } from "expo-router";
import { Users } from "lucide-react-native";
import { HomeEmptyState } from "@/features/meeting/SectionHome";
import { ScreenShell } from "@/shared/ui/screen-shell";
import { PendingInvitations } from "./PendingInvitations";
import { WorkspaceNameDialog } from "./WorkspaceNameDialog";

/**
 * Accueil de l'espace collaboratif : même écran que Réunion et Visio (Yann, 13 décembre), dont le
 * bouton ouvre la fenêtre qui nomme le nouvel espace.
 */
export function CollaborationHomeScreen() {
  const router = useRouter();
  const [creating, setCreating] = useState(false);

  return (
    <ScreenShell title="Collaboration" scrolls={false}>
      <PendingInvitations />
      <HomeEmptyState
        icon={Users}
        heading="Vos espaces collaboratifs"
        text="Un espace partagé avec d'autres personnes : des discussions et des dossiers en commun. Créez le vôtre, puis invitez qui vous voulez."
        cta="Créer un espace collaboratif"
        onCreate={() => setCreating(true)}
      />
      <WorkspaceNameDialog
        target={creating ? { kind: "create" } : null}
        onClose={() => setCreating(false)}
        onDone={(workspace) => {
          setCreating(false);
          router.push(`/workspace/${workspace.id}` as never);
        }}
      />
    </ScreenShell>
  );
}
