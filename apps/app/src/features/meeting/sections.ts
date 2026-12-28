import { Mic, Video, type LucideIcon } from "lucide-react-native";
import type { UserConversationKind } from "@jc/domain";

/** Les deux sections de la barre latérale dont les conversations ont un type propre. */
export type SectionKind = Exclude<UserConversationKind, "chat">;

export type SectionConfig = {
  kind: SectionKind;
  /** Route de l'écran d'accueil de la section. */
  href: "/meeting" | "/visio";
  /** Nom de la section dans la barre latérale. */
  label: string;
  /** Titre de la sous-section qui range ses conversations. */
  listLabel: string;
  /** Le bouton du haut de la barre, comme « Nouvelle conversation ». */
  newLabel: string;
  icon: LucideIcon;
  /** Écran d'accueil : titre, phrase et bouton (§4.2, modèle « connecter sa messagerie »). */
  heading: string;
  text: string;
  cta: string;
};

export const SECTIONS: Record<SectionKind, SectionConfig> = {
  meeting: {
    kind: "meeting",
    href: "/meeting",
    label: "Réunion",
    listLabel: "Mes réunions",
    newLabel: "Nouvelle réunion",
    icon: Mic,
    heading: "Vos réunions",
    text: "Une conversation dédiée à chaque réunion : vous y notez ce qui se dit, et vous le retrouvez ici.",
    cta: "Commencer l'enregistrement de ma réunion",
  },
  visio: {
    kind: "visio",
    href: "/visio",
    label: "Visio",
    listLabel: "Mes visios",
    newLabel: "Nouvelle visio",
    icon: Video,
    heading: "Vos visios",
    text: "Une conversation dédiée à chaque visio : vous y préparez le point, et vous le retrouvez ici.",
    cta: "Démarrer une visio",
  },
};
