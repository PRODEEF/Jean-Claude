import { admin } from "../../core/supabase/supabase.js";
import type { BinAccount, IMailBinAccounts } from "./mail-bin.repository.interface.js";

type Row = { id: string; host: string; address: string; password_encrypted: string };

/**
 * `admin` contourne les RLS : réservé à ce traitement planifié, qui n'a pas d'utilisateur derrière.
 * Il lit les boîtes pour aller effacer, dans chacune, ses sous-dossiers de la seconde Corbeille
 * arrivés à terme — rien d'autre.
 */
export const mailBinAccounts: IMailBinAccounts = {
  async listAll() {
    const { data, error } = await admin
      .from("mail_accounts")
      .select("id, host, address, password_encrypted");
    if (error) throw new Error(error.message);
    return (data as Row[]).map((row): BinAccount => ({
      id: row.id,
      host: row.host,
      address: row.address,
      passwordEncrypted: row.password_encrypted,
    }));
  },
};
