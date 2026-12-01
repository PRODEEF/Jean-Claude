import { useCallback, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "jc.mail.preview";

/** Ce que montre chaque ligne de la liste des mails (Yann, 30 novembre, comme Outlook). */
export type MailPreview = { sender: boolean; subject: boolean; excerpt: boolean };

const ALL_SHOWN: MailPreview = { sender: true, subject: true, excerpt: true };

/**
 * Aperçu des mails, retenu sur l'appareil comme les dossiers repliés : une
 * préférence d'affichage. Réglage général pour l'instant ; le réglage par boîte
 * viendra avec la refonte des Mails.
 */
export function useMailPreview(): [MailPreview, (next: MailPreview) => void] {
  const [preview, setPreview] = useState<MailPreview>(ALL_SHOWN);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (!stored) return;
        const parsed: unknown = JSON.parse(stored);
        if (typeof parsed !== "object" || parsed === null) return;
        const read = (key: keyof MailPreview): boolean =>
          key in parsed ? (parsed as Record<string, unknown>)[key] !== false : true;
        setPreview({ sender: read("sender"), subject: read("subject"), excerpt: read("excerpt") });
      })
      // Stockage indisponible (navigation privée) : tout reste affiché.
      .catch(() => undefined);
  }, []);

  const save = useCallback((next: MailPreview) => {
    setPreview(next);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => undefined);
  }, []);

  return [preview, save];
}
