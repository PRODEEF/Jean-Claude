import { useLocalSearchParams } from "expo-router";
import { meetingDocumentKindSchema } from "@jc/domain";
import { MeetingDocumentScreen } from "@/features/meeting/MeetingDocumentScreen";

/** Un des quatre documents d'une réunion, en texte modifiable. */
export default function MeetingDocumentRoute() {
  const { id, kind } = useLocalSearchParams<{ id: string; kind: string }>();
  const parsed = meetingDocumentKindSchema.safeParse(kind);
  if (!parsed.success) return null;
  // La clé remet l'écran à zéro d'un document à l'autre : le texte en cours est enregistré au départ.
  return (
    <MeetingDocumentScreen key={`${id}:${parsed.data}`} conversationId={id} kind={parsed.data} />
  );
}
