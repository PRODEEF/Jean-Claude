import { useCallback, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "jc.mail.trusted-senders";

/**
 * Expéditeurs dont les images s'affichent d'office, comme « Toujours afficher le
 * contenu de cet expéditeur » d'Outlook (Yann, 1er décembre). Retenu sur
 * l'appareil : une préférence d'affichage, pas une donnée à partager.
 */
export function useTrustedSenders(): [Set<string>, (address: string) => void] {
  const [trusted, setTrusted] = useState<Set<string>>(new Set());

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (!stored) return;
        const parsed: unknown = JSON.parse(stored);
        if (Array.isArray(parsed))
          setTrusted(new Set(parsed.filter((entry) => typeof entry === "string")));
      })
      // Stockage indisponible (navigation privée) : les images restent bloquées.
      .catch(() => undefined);
  }, []);

  const trust = useCallback((address: string) => {
    setTrusted((current) => {
      const next = new Set(current).add(address);
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify([...next])).catch(() => undefined);
      return next;
    });
  }, []);

  return [trusted, trust];
}

/** L'adresse d'un expéditeur, « Nom <adresse> » ou adresse seule, en minuscules. */
export function senderAddress(from: string): string {
  const match = /<([^>]+)>/.exec(from);
  return (match?.[1] ?? from).trim().toLowerCase();
}
