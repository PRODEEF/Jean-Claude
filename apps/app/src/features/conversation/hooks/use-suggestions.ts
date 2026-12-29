import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { updateSettingsPayloadSchema, type ResolveSuggestion, type Suggestion } from "@jc/domain";
import { api } from "@/shared/lib/api";
import { applyDeviceSettings } from "@/shared/lib/apply-device-settings";
import { PROFILE_KEY } from "@/shared/hooks/use-profile";

/**
 * Propositions de l'assistant sur ce fil (§12.1).
 *
 * Requête à part plutôt qu'événement du flux : une proposition non tranchée
 * survit au rechargement de la page, ce qu'un événement de flux, consommé une
 * seule fois, ne permettrait pas.
 *
 * Le serveur rend aussi celles qui ont déjà été tranchées : une fois acceptée,
 * une proposition a créé des dossiers ou rangé la conversation, et ce qu'elle a
 * fait se relit dans le fil plutôt que de disparaître avec la carte.
 */
export function useSuggestions(conversationId: string) {
  const queryClient = useQueryClient();

  const suggestions = useQuery({
    queryKey: ["conversation", conversationId, "suggestions"],
    queryFn: () => api.assistant.suggestions(conversationId),
  });

  const resolve = useMutation({
    mutationFn: async ({ id, ...input }: { id: string } & ResolveSuggestion) => {
      const resolved = await api.assistant.resolve(id, input);
      // Les réglages de voix sont propres à l'appareil : le serveur ne les enregistre pas, on les
      // applique ici une fois l'acceptation confirmée.
      if (input.action === "accept") {
        const accepted = suggestions.data?.find((suggestion) => suggestion.id === id);
        if (accepted?.kind === "update_settings") {
          const payload = updateSettingsPayloadSchema.safeParse(accepted.payload);
          if (payload.success) applyDeviceSettings(payload.data.device);
        }
      }
      return resolved;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["conversation", conversationId, "suggestions"],
        }),
        // Accepter crée des dossiers : c'est la clé que lit la barre latérale.
        queryClient.invalidateQueries({ queryKey: ["folders"] }),
        // Un rangement change le dossier sous lequel la conversation apparaît.
        queryClient.invalidateQueries({ queryKey: ["conversations"] }),
        // Accepter une todoliste crée des listes, et poser leurs créneaux des
        // événements : les deux onglets doivent les montrer sans rechargement.
        queryClient.invalidateQueries({ queryKey: ["taskLists"] }),
        queryClient.invalidateQueries({ queryKey: ["calendar"] }),
        // Un réglage accepté change le profil : thème, couleur et nom se lisent dedans.
        queryClient.invalidateQueries({ queryKey: PROFILE_KEY }),
      ]);
    },
  });

  // Les deux listes ne vont pas au même endroit : ce qui attend un geste se
  // pose en pied de fil, là où l'utilisateur écrit ; ce qui est tranché
  // retourne à sa place dans l'historique.
  const { pending, resolved } = useMemo(() => split(suggestions.data ?? []), [suggestions.data]);

  return { pending, resolved, resolve, loaded: suggestions.isSuccess };
}

function split(all: Suggestion[]): { pending: Suggestion[]; resolved: Suggestion[] } {
  return {
    // « Bloquer les créneaux » n'existe plus : une liste datée est déjà au
    // calendrier. Celles encore en attente ne s'affichent plus, plutôt que de
    // laisser un geste qui double ce que la liste fait déjà.
    pending: all.filter(
      (suggestion) => suggestion.status === "pending" && suggestion.kind !== "schedule_task",
    ),
    resolved: all.filter((suggestion) => suggestion.status !== "pending"),
  };
}
