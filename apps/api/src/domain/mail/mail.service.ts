import type {
  ConnectMailAccount,
  MailAccount,
  MailContact,
  MailFolder,
  MailInbox,
  MailMessage,
  MailMessageSummary,
  MovedMail,
  MovedMails,
  SendMail,
} from "@jc/domain";
import {
  INBOX_PATH,
  isMyKSuiteAddress,
  MAIL_ATTACHMENT_MAX_BYTES,
  MAX_MAIL_ACCOUNTS,
  renderOutgoing,
} from "@jc/domain";
import { httpError } from "../../core/http.js";
import { logger } from "../../core/logger.js";
import type {
  IMailbox,
  MailboxAttachment,
  MailboxDestination,
  MailboxCredentials,
  MailboxListOptions,
} from "../../core/mail/mailbox.js";
import { decryptSecret, encryptSecret } from "../../core/mail/secret-box.js";
import type { IMailRepository, StoredMailAccount } from "./mail.repository.interface.js";

const SCOPE = "mail.service";

/**
 * Boîtes mail de l'utilisateur : dossiers, liste, lecture.
 *
 * Le mot de passe n'est lu que par le serveur, le temps d'un appel : il entre
 * en clair ici, repart chiffré vers la base, et aucune réponse ne le renvoie.
 */
export class MailService {
  constructor(
    private readonly accounts: IMailRepository,
    private readonly mailbox: IMailbox,
    /** Clé de chiffrement ; vide = messagerie désactivée côté serveur. */
    private readonly encryptionKey: string,
  ) {}

  async listAccounts(userId: string, accessToken: string): Promise<MailAccount[]> {
    const stored = await this.accounts.list(userId, accessToken);
    return stored.map(({ passwordEncrypted: _hidden, ...account }) => account);
  }

  async connect(
    userId: string,
    input: ConnectMailAccount,
    accessToken: string,
  ): Promise<MailAccount> {
    if (!this.encryptionKey) {
      throw httpError(503, "La messagerie n'est pas encore activée sur le serveur.");
    }

    // Relier à nouveau une adresse déjà reliée remplace son mot de passe : elle
    // ne compte pas pour une boîte de plus.
    const existing = await this.accounts.list(userId, accessToken);
    const known = existing.some((account) => account.address === input.address);
    if (!known && existing.length >= MAX_MAIL_ACCOUNTS) {
      throw httpError(400, `Vous pouvez relier ${MAX_MAIL_ACCOUNTS} boîtes au plus.`);
    }

    // Vérifié avant d'être gardé : un mot de passe faux ne doit pas être
    // enregistré pour échouer plus tard, à chaque lecture.
    try {
      await this.mailbox.verify({
        host: input.host,
        address: input.address,
        password: input.password,
      });
    } catch (error) {
      // Le message du serveur de courrier reste dans les journaux : il peut citer l'adresse.
      logger.warn(
        SCOPE,
        "Connexion à la boîte refusée.",
        error instanceof Error ? error.message : error,
      );
      throw httpError(400, connectFailureMessage(error, input.host, input.address));
    }

    return this.accounts.save(
      userId,
      {
        address: input.address,
        host: input.host,
        passwordEncrypted: encryptSecret(input.password, this.encryptionKey),
      },
      accessToken,
    );
  }

  async disconnect(userId: string, accountId: string, accessToken: string): Promise<void> {
    await this.accounts.remove(userId, accountId, accessToken);
  }

  async listFolders(
    userId: string,
    accountId: string,
    options: { counts: boolean },
    accessToken: string,
  ): Promise<MailFolder[]> {
    const credentials = this.credentialsOf(await this.accountOf(userId, accountId, accessToken));
    try {
      return await this.mailbox.listFolders(credentials, options);
    } catch (error) {
      throw this.unreachable(error);
    }
  }

  async listMessages(
    userId: string,
    accountId: string,
    folder: string,
    options: MailboxListOptions,
    accessToken: string,
  ): Promise<MailMessageSummary[]> {
    const credentials = this.credentialsOf(await this.accountOf(userId, accountId, accessToken));
    try {
      const messages = await this.mailbox.listMessages(credentials, folder, options);
      return messages.map((message) => ({ ...message, accountId }));
    } catch (error) {
      throw this.unreachable(error);
    }
  }

  /** Le début des mails demandés : la liste s'affiche d'abord, ses aperçus suivent. */
  async previews(
    userId: string,
    accountId: string,
    folder: string,
    uids: number[],
    accessToken: string,
  ): Promise<Record<string, string>> {
    const credentials = this.credentialsOf(await this.accountOf(userId, accountId, accessToken));
    try {
      return await this.mailbox.previews(credentials, folder, uids);
    } catch (error) {
      throw this.unreachable(error);
    }
  }

  /**
   * Boîtes de réception de toutes les boîtes, réunies, les plus récents d'abord.
   *
   * Une boîte qui ne répond pas ne cache pas les autres : elle est signalée,
   * et le reste s'affiche.
   */
  async listAllInbox(
    userId: string,
    options: MailboxListOptions,
    accessToken: string,
  ): Promise<MailInbox> {
    const accounts = await this.accounts.list(userId, accessToken);
    if (accounts.length > 0 && !this.encryptionKey) {
      throw httpError(503, "La messagerie n'est pas encore activée sur le serveur.");
    }

    const results = await Promise.allSettled(
      accounts.map(async (account) => {
        const messages = await this.mailbox.listMessages(
          this.credentialsOf(account),
          INBOX_PATH,
          options,
        );
        return messages.map((message) => ({ ...message, accountId: account.id }));
      }),
    );

    const messages: MailMessageSummary[] = [];
    const unreachableAccountIds: string[] = [];
    results.forEach((result, index) => {
      if (result.status === "fulfilled") {
        messages.push(...result.value);
        return;
      }
      logger.warn(
        SCOPE,
        "Boîte injoignable dans la boîte de réception commune.",
        result.reason instanceof Error ? result.reason.message : result.reason,
      );
      const account = accounts[index];
      if (account) unreachableAccountIds.push(account.id);
    });

    // Sans date, un mail passe après tous les autres : on ne sait pas où le ranger.
    const timeOf = (message: MailMessageSummary) =>
      message.date ? new Date(message.date).getTime() : 0;
    messages.sort((a, b) => timeOf(b) - timeOf(a));

    return { messages: messages.slice(0, options.limit), unreachableAccountIds };
  }

  async readMessage(
    userId: string,
    accountId: string,
    folder: string,
    uid: number,
    accessToken: string,
  ): Promise<MailMessage> {
    const credentials = this.credentialsOf(await this.accountOf(userId, accountId, accessToken));
    let message;
    try {
      message = await this.mailbox.readMessage(credentials, folder, uid);
    } catch (error) {
      throw this.unreachable(error);
    }
    if (!message) throw httpError(404, "Message introuvable.");
    return { ...message, accountId };
  }

  /** Une pièce jointe, prête à être renvoyée au client. */
  async getAttachment(
    userId: string,
    accountId: string,
    folder: string,
    uid: number,
    index: number,
    accessToken: string,
  ): Promise<MailboxAttachment> {
    const credentials = this.credentialsOf(await this.accountOf(userId, accountId, accessToken));
    let attachment: MailboxAttachment | null;
    try {
      attachment = await this.mailbox.getAttachment(credentials, folder, uid, index);
    } catch (error) {
      throw this.unreachable(error);
    }
    if (!attachment) throw httpError(404, "Pièce jointe introuvable.");
    // Au-delà, l'hébergement ne laisse pas passer la réponse : mieux vaut le dire.
    if (attachment.content.length > MAIL_ATTACHMENT_MAX_BYTES) {
      throw httpError(
        413,
        "Cette pièce jointe est trop volumineuse pour être ouverte ici (4 Mo au plus).",
      );
    }
    return attachment;
  }

  /**
   * Déplace un mail : à la corbeille, aux archives, ou dans un dossier au choix.
   * Jamais d'effacement définitif ; une boîte sans corbeille ou sans archives
   * le dit plutôt que de ranger le mail n'importe où.
   */
  async move(
    userId: string,
    accountId: string,
    folder: string,
    uid: number,
    destination: MailboxDestination,
    accessToken: string,
  ): Promise<MovedMail> {
    const credentials = this.credentialsOf(await this.accountOf(userId, accountId, accessToken));
    let outcome;
    try {
      outcome = await this.mailbox.move(credentials, folder, uid, destination);
    } catch (error) {
      throw this.unreachable(error);
    }
    if (outcome === "no-destination") {
      throw httpError(
        400,
        destination === "trash"
          ? "Cette boîte n'a pas de corbeille."
          : "Cette boîte n'a pas de dossier d'archives.",
      );
    }
    if (outcome === "already-there") {
      throw httpError(400, "Ce mail est déjà dans ce dossier.");
    }
    return outcome;
  }

  /**
   * Déplace plusieurs mails d'un même dossier sur une seule connexion (même
   * règles que `move`) : supprimer dix mails ne rouvre plus dix fois la boîte.
   */
  async moveMany(
    userId: string,
    accountId: string,
    folder: string,
    uids: number[],
    destination: MailboxDestination,
    accessToken: string,
  ): Promise<MovedMails> {
    const credentials = this.credentialsOf(await this.accountOf(userId, accountId, accessToken));
    let outcome;
    try {
      outcome = await this.mailbox.moveMany(credentials, folder, uids, destination);
    } catch (error) {
      throw this.unreachable(error);
    }
    if (outcome === "no-destination") {
      throw httpError(
        400,
        destination === "trash"
          ? "Cette boîte n'a pas de corbeille."
          : "Cette boîte n'a pas de dossier d'archives.",
      );
    }
    if (outcome === "already-there") {
      throw httpError(400, "Ces mails sont déjà dans ce dossier.");
    }
    return outcome;
  }

  /** Les non lus de la boîte de réception : la pastille de la barre latérale, une commande par boîte. */
  async inboxUnseen(userId: string, accountId: string, accessToken: string): Promise<number> {
    const credentials = this.credentialsOf(await this.accountOf(userId, accountId, accessToken));
    try {
      return await this.mailbox.inboxUnseen(credentials);
    } catch (error) {
      throw this.unreachable(error);
    }
  }

  /** Les correspondants d'une boîte, pour proposer des adresses pendant la rédaction. */
  async contacts(userId: string, accountId: string, accessToken: string): Promise<MailContact[]> {
    const credentials = this.credentialsOf(await this.accountOf(userId, accountId, accessToken));
    try {
      return await this.mailbox.contacts(credentials);
    } catch (error) {
      throw this.unreachable(error);
    }
  }

  /** Pose ou retire le drapeau d'un mail. */
  async setFlagged(
    userId: string,
    accountId: string,
    folder: string,
    uid: number,
    flagged: boolean,
    accessToken: string,
  ): Promise<void> {
    const credentials = this.credentialsOf(await this.accountOf(userId, accountId, accessToken));
    try {
      await this.mailbox.setFlagged(credentials, folder, uid, flagged);
    } catch (error) {
      throw this.unreachable(error);
    }
  }

  /** Marque un mail lu ou non lu chez le fournisseur. */
  async setSeen(
    userId: string,
    accountId: string,
    folder: string,
    uid: number,
    seen: boolean,
    accessToken: string,
  ): Promise<void> {
    const credentials = this.credentialsOf(await this.accountOf(userId, accountId, accessToken));
    try {
      await this.mailbox.setSeen(credentials, folder, uid, seen);
    } catch (error) {
      throw this.unreachable(error);
    }
  }

  /**
   * Envoie un mail rédigé par l'utilisateur. Un refus du serveur sortant ne doit
   * jamais passer pour un envoi réussi : l'écran garde alors le brouillon.
   */
  async send(
    userId: string,
    accountId: string,
    mail: SendMail,
    accessToken: string,
  ): Promise<void> {
    const credentials = this.credentialsOf(await this.accountOf(userId, accountId, accessToken));
    try {
      // Le texte tapé reste la source : l'HTML et le texte brut en sortent ici, une seule fois.
      const { text, html } = renderOutgoing(mail.text);
      await this.mailbox.send(credentials, { ...mail, text, html });
    } catch (error) {
      logger.warn(SCOPE, "Envoi en échec.", error instanceof Error ? error.message : error);
      throw httpError(502, "Le mail n'a pas pu être envoyé. Il n'est pas parti : réessayez.");
    }
  }

  private async accountOf(
    userId: string,
    accountId: string,
    accessToken: string,
  ): Promise<StoredMailAccount> {
    const stored = await this.accounts.findById(userId, accountId, accessToken);
    if (!stored) throw httpError(404, "Boîte mail introuvable.");
    return stored;
  }

  private credentialsOf(account: StoredMailAccount): MailboxCredentials {
    if (!this.encryptionKey) {
      throw httpError(503, "La messagerie n'est pas encore activée sur le serveur.");
    }
    return {
      host: account.host,
      address: account.address,
      password: decryptSecret(account.passwordEncrypted, this.encryptionKey),
    };
  }

  private unreachable(error: unknown): Error {
    logger.warn(
      SCOPE,
      "Lecture de la boîte en échec.",
      error instanceof Error ? error.message : error,
    );
    return httpError(502, "La boîte mail ne répond pas. Réessayez dans un instant.");
  }
}

/**
 * Pourquoi une boîte refuse d'être reliée, dit sans recopier la réponse du
 * serveur (elle peut citer l'adresse) : mot de passe refusé, serveur
 * injoignable, ou autre. Un seul « Connexion refusée » pour tout laissait
 * l'utilisateur deviner (Yann, 27 novembre, Hotmail et Infomaniak).
 */
export function connectFailureMessage(error: unknown, host: string, address = ""): string {
  const failure = typeof error === "object" && error !== null ? error : {};
  const code = "code" in failure && typeof failure.code === "string" ? failure.code : "";

  if ("authenticationFailed" in failure && failure.authenticationFailed === true) {
    if (host === "outlook.office365.com") {
      return (
        "Microsoft a refusé la connexion. Hotmail / Outlook n'accepte plus, en général, " +
        "de mot de passe pour une application comme Jean-Claude, même un mot de passe " +
        "d'application. Activez plutôt le transfert automatique de vos mails Hotmail vers " +
        "une autre boîte (Infomaniak, OVH ou Gmail), puis reliez celle-ci."
      );
    }
    if (host === "imap.gmail.com") {
      return (
        "Google a refusé le mot de passe. Gmail demande un « mot de passe d'application » : " +
        "Compte Google › Sécurité › Validation en deux étapes (à activer), puis " +
        "« Mots de passe des applications ». Le mot de passe habituel est toujours refusé."
      );
    }
    if (host === "mail.infomaniak.com" && isMyKSuiteAddress(address)) {
      return (
        "Infomaniak a refusé le mot de passe. Une adresse ikmail, ik.me ou etik.com a un mot de " +
        "passe par application, à créer sur ksuite.infomaniak.com/mail : menu ⋮ à droite de " +
        "l'adresse › Paramètres de l'adresse › Gérer le mot de passe › Ajouter un appareil › " +
        "Nouvel appareil. Copiez-le tout de suite, il ne s'affiche qu'une fois."
      );
    }
    if (host === "mail.infomaniak.com") {
      return (
        "Infomaniak a refusé le mot de passe. Créez un « mot de passe d'application » " +
        "dans votre Manager Infomaniak (sécurité du compte) et utilisez-le ici, à la place " +
        "du mot de passe habituel."
      );
    }
    return "Mot de passe refusé : vérifiez l'adresse et le mot de passe de la boîte.";
  }

  if (UNREACHABLE_CODES.has(code)) {
    return `Le serveur ${host} ne répond pas. Vérifiez son nom, ou réessayez dans un instant.`;
  }

  return "Connexion refusée : vérifiez l'adresse, le mot de passe et le serveur.";
}

/** Codes d'une machine qu'on n'atteint pas (réseau, nom inconnu, délai), par opposition à un refus. */
const UNREACHABLE_CODES = new Set([
  "ENOTFOUND",
  "EAI_AGAIN",
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "CONNECT_TIMEOUT",
  "GREETING_TIMEOUT",
  "ETIMEOUT",
]);
