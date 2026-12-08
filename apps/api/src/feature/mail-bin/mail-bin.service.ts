import { logger } from "../../core/logger.js";
import type { IMailbox } from "../../core/mail/mailbox.js";
import { decryptSecret } from "../../core/mail/secret-box.js";
import type { IMailBinAccounts } from "./mail-bin.repository.interface.js";

const SCOPE = "mail-bin";

export type BinRun = {
  /** Faux : la passe n'a fait que lister ce qui aurait été effacé. */
  live: boolean;
  accounts: number;
  /** Sous-dossiers arrivés à 30 jours. */
  expired: number;
  /** Sous-dossiers réellement effacés (0 tant que `live` est faux). */
  deleted: number;
  /** Boîtes qui n'ont pas répondu ; les autres sont passées quand même. */
  failed: number;
};

/**
 * Passage quotidien sur la seconde Corbeille des mails (`@jc/domain`, `bin.ts`) : efface, dans
 * chaque boîte, les sous-dossiers datés qui ont atteint 30 jours.
 *
 * Irréversible, donc deux garde-fous : sans `live`, rien n'est effacé, la passe ne fait que compter ;
 * et seuls les dossiers au nom exact « Corbeille 30 jours / AAAA-MM-JJ » sont jamais touchés.
 * Les journaux ne portent que des nombres et l'identifiant de la boîte, jamais une adresse ni le texte d'un fournisseur.
 */
export class MailBinService {
  constructor(
    private readonly accounts: IMailBinAccounts,
    private readonly mailbox: IMailbox,
    private readonly encryptionKey: string,
  ) {}

  async run(now: Date, live: boolean): Promise<BinRun> {
    const summary: BinRun = { live, accounts: 0, expired: 0, deleted: 0, failed: 0 };
    // Sans clé, aucun mot de passe ne se déchiffre : rien à faire, et surtout rien à deviner.
    if (!this.encryptionKey) return summary;

    const accounts = await this.accounts.listAll();
    summary.accounts = accounts.length;
    for (const account of accounts) {
      try {
        const outcome = await this.mailbox.purgeBin(
          {
            host: account.host,
            address: account.address,
            password: decryptSecret(account.passwordEncrypted, this.encryptionKey),
          },
          now,
          live,
        );
        summary.expired += outcome.expired;
        summary.deleted += outcome.deleted;
        if (outcome.expired > 0) {
          logger.warn(
            SCOPE,
            `Boîte ${account.id} : ${outcome.expired} sous-dossier(s) à effacer, ${outcome.deleted} effacé(s)${live ? "" : " (passe à blanc)"}.`,
          );
        }
      } catch (error) {
        summary.failed += 1;
        // Pas le texte du fournisseur : il peut citer l'adresse ou un mot de passe.
        logger.warn(
          SCOPE,
          `Boîte ${account.id} injoignable (${error instanceof Error ? error.name : "erreur inconnue"}).`,
        );
      }
    }
    return summary;
  }
}
