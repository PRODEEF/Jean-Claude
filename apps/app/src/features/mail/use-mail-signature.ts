import { useCallback, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "jc.mail.signatures";

/**
 * Signature de chaque boîte, retenue sur l'appareil comme l'aperçu des mails : une préférence de
 * rédaction, sans table en base. Elle se glisse sous le curseur à l'ouverture d'un message
 * (`withSignature` du domaine).
 */
export function useMailSignatures(): {
  signatureOf: (accountId: string) => string;
  setSignature: (accountId: string, text: string) => void;
} {
  const [signatures, setSignatures] = useState<Record<string, string>>({});

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (!stored) return;
        const parsed: unknown = JSON.parse(stored);
        if (typeof parsed !== "object" || parsed === null) return;
        const known: Record<string, string> = {};
        for (const [key, value] of Object.entries(parsed)) {
          if (typeof value === "string") known[key] = value;
        }
        setSignatures(known);
      })
      // Stockage indisponible (navigation privée) : pas de signature.
      .catch(() => undefined);
  }, []);

  const setSignature = useCallback((accountId: string, text: string) => {
    setSignatures((current) => {
      const next = { ...current, [accountId]: text };
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  }, []);

  return { signatureOf: (accountId) => signatures[accountId] ?? "", setSignature };
}
