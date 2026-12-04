import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { Modal } from "@/shared/ui/modal";

type SeriesChoice = {
  /** Titre de la liste concernée, dit dans la question. */
  title: string;
  /** Ce qu'on fait de cette seule date. */
  onThisDate: () => void;
  /** Ce qu'on fait de toute la série. */
  onAll: () => void;
};

type SeriesChoiceValue = {
  /**
   * Un geste vise une date d'une série qui se répète : demande si elle seule change ou
   * toute la série (Yann, 4 décembre : « tous les lundis à 10h, je veux déplacer celui
   * de lundi prochain mais pas les autres »). Rien ne change avant le choix.
   */
  askSeries: (choice: SeriesChoice) => void;
};

const SeriesChoiceContext = createContext<SeriesChoiceValue | null>(null);

/**
 * Une seule question pour toute l'app, au lieu d'une fenêtre par écran : la date et l'heure
 * depuis une carte, la fenêtre d'édition et le glisser dans la Todo posent la même.
 */
export function SeriesChoiceProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState<SeriesChoice | null>(null);
  const askSeries = useCallback((next: SeriesChoice) => setChoice(next), []);
  const value = useMemo(() => ({ askSeries }), [askSeries]);

  const answer = (run: () => void) => {
    setChoice(null);
    run();
  };

  return (
    <SeriesChoiceContext.Provider value={value}>
      {children}
      {choice ? (
        <Modal
          open
          onClose={() => setChoice(null)}
          variant="confirm"
          title={`Modifier « ${choice.title} » ?`}
          description="Cette tâche se répète. Modifier seulement cette date, ou toute la série ?"
          actions={[
            { label: "Annuler", onPress: () => setChoice(null) },
            { label: "Cette date seulement", onPress: () => answer(choice.onThisDate) },
            { label: "Toute la série", variant: "default", onPress: () => answer(choice.onAll) },
          ]}
        />
      ) : null}
    </SeriesChoiceContext.Provider>
  );
}

export function useSeriesChoice(): SeriesChoiceValue {
  const value = useContext(SeriesChoiceContext);
  if (!value) throw new Error("useSeriesChoice doit être appelé sous <SeriesChoiceProvider>.");
  return value;
}
