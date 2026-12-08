import { z } from "zod";
import { isoDateTimeSchema, uuidSchema } from "../shared/primitives";

/**
 * Fournisseurs de courrier reliables, avec le serveur qu'on propose par défaut.
 * OVH : MX Plan et Email Pro. Infomaniak : serveur de courrier unique. Hotmail /
 * Outlook : boîtes personnelles ; Microsoft y refuse en général le mot de passe
 * habituel et demande un mot de passe d'application (`needsAppPassword`). Gmail :
 * mot de passe d'application obligatoire (double validation activée).
 */
export const MAIL_PROVIDERS = [
  { id: "ovh", label: "OVH", host: "ssl0.ovh.net" },
  { id: "infomaniak", label: "Infomaniak", host: "mail.infomaniak.com" },
  { id: "outlook", label: "Hotmail / Outlook", host: "outlook.office365.com" },
  { id: "gmail", label: "Gmail", host: "imap.gmail.com" },
] as const;
export type MailProviderId = (typeof MAIL_PROVIDERS)[number]["id"];

export const DEFAULT_MAIL_HOST = MAIL_PROVIDERS[0].host;

/** Les fournisseurs qui demandent un mot de passe d'application plutôt que celui de la boîte. */
export const APP_PASSWORD_PROVIDERS: readonly MailProviderId[] = ["infomaniak", "outlook", "gmail"];

/**
 * Le serveur d'un fournisseur connu, et lui seul : le serveur de Jean-Claude
 * s'y connecte à la demande de l'utilisateur, un nom libre le ferait joindre
 * n'importe quelle machine du réseau (§5.3).
 */
export const mailHostSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^([a-z0-9-]+(\.[a-z0-9-]+)*\.ovh\.net|mail\.infomaniak\.com|outlook\.office365\.com|imap\.gmail\.com)$/,
    "Serveur OVH (ex. ssl0.ovh.net), Infomaniak (mail.infomaniak.com), Hotmail / Outlook (outlook.office365.com) ou Gmail (imap.gmail.com) attendu.",
  );

/** Boîte reliée : jamais le mot de passe, il ne quitte pas le serveur. */
export const mailAccountSchema = z.object({
  id: uuidSchema,
  address: z.string(),
  host: z.string(),
  createdAt: isoDateTimeSchema,
});
export type MailAccount = z.infer<typeof mailAccountSchema>;

/** Au-delà, relier une boîte de plus est refusé : un garde-fou, pas un besoin. */
export const MAX_MAIL_ACCOUNTS = 5;

export const connectMailAccountSchema = z.object({
  address: z.string().trim().toLowerCase().email("Adresse e-mail invalide.").max(200),
  // Un mot de passe d'application collé arrive souvent avec un espace ou un
  // retour à la ligne au bout : le serveur le refusait alors comme faux, sans que
  // rien le laisse deviner (Yann, 3 décembre, Infomaniak). Seuls les bords sont
  // retirés : un espace au milieu fait partie du mot de passe.
  password: z.string().trim().min(1, "Mot de passe requis.").max(200),
  host: mailHostSchema.default(DEFAULT_MAIL_HOST),
});
export type ConnectMailAccount = z.infer<typeof connectMailAccountSchema>;

export const mailMessageSummarySchema = z.object({
  /** Boîte à laquelle appartient le mail. */
  accountId: uuidSchema,
  /** Identifiant du message dans son dossier, stable d'une lecture à l'autre. */
  uid: z.number().int().positive(),
  from: z.string(),
  subject: z.string(),
  date: isoDateTimeSchema.nullable(),
  seen: z.boolean(),
  /** Début du texte du mail, sur une ligne : ce que la liste montre sous l'objet. */
  preview: z.string(),
  /** Le mail porte au moins une pièce jointe : la liste y met un trombone. */
  hasAttachments: z.boolean(),
  /** Marqué d'un drapeau (« Indicateur » chez Outlook) : à ne pas oublier. */
  flagged: z.boolean(),
});
export type MailMessageSummary = z.infer<typeof mailMessageSummarySchema>;

/** Pièce jointe d'un mail ouvert, à télécharger par son rang. */
export const mailAttachmentSchema = z.object({
  /** Rang dans le message, à renvoyer tel quel pour la télécharger. */
  index: z.number().int().min(0),
  filename: z.string(),
  contentType: z.string(),
  /** Taille en octets. */
  size: z.number().int().min(0),
});
export type MailAttachment = z.infer<typeof mailAttachmentSchema>;

/** Au-delà, la réponse du serveur dépasse ce que l'hébergement laisse passer. */
export const MAIL_ATTACHMENT_MAX_BYTES = 4 * 1024 * 1024;

// L'aperçu et le trombone n'ont de sens que dans la liste : le message lu porte tout son contenu.
export const mailMessageSchema = mailMessageSummarySchema
  .omit({ preview: true, hasAttachments: true })
  .extend({
    to: z.string(),
    /** Texte brut du message ; `null` quand il n'en porte pas (courrier en images seules). */
    text: z.string().nullable(),
    /** Mise en forme du message, déjà nettoyée par le serveur ; `null` pour un mail en texte seul. */
    html: z.string().nullable(),
    attachments: z.array(mailAttachmentSchema),
    /** Identifiant du message, repris dans « En réponse à » pour que les réponses restent groupées. */
    messageId: z.string().nullable(),
    /** Adresses seules (sans les noms) : ce qu'il faut pour répondre sans retraiter `from` et `to`. */
    replyTo: z.array(z.string()),
    toList: z.array(z.string()),
    ccList: z.array(z.string()),
  });
export type MailMessage = z.infer<typeof mailMessageSchema>;

/** Dossier de la boîte (Boîte de réception, Envoyés…) : `name` est déjà celui qu'on affiche. */
export const mailFolderSchema = z.object({
  /** Chemin chez le serveur de courrier, à renvoyer tel quel pour ouvrir le dossier. */
  path: z.string(),
  name: z.string(),
  /** Niveau d'emboîtement : 0 à la racine, 1 pour un sous-dossier… */
  depth: z.number().int().min(0),
  /** Mails non lus du dossier. */
  unseen: z.number().int().min(0),
});
export type MailFolder = z.infer<typeof mailFolderSchema>;

export const INBOX_PATH = "INBOX";

/**
 * Mails montrés d'un coup, ce que « plus » en ajoute, et le plafond. Une première page courte
 * s'affiche vite ; la suite arrive par lots plus gros, la liste ne coûtant plus que les
 * en-têtes (les aperçus se demandent à part).
 */
export const MAIL_PAGE_SIZE = 15;
export const MAIL_MORE_SIZE = 30;
export const MAIL_MAX_LIMIT = 200;

export const mailFolderQuerySchema = z.object({
  folder: z.string().trim().min(1).max(200).default(INBOX_PATH),
});
export type MailFolderQuery = z.infer<typeof mailFolderQuerySchema>;

/**
 * Les dossiers d'une boîte. Les non lus se demandent dossier par dossier au fournisseur :
 * `counts=false` rend la liste seule, tout de suite, et les compteurs arrivent par un second
 * appel. `counts` s'écrit « false » dans l'adresse ; absent, les compteurs sont inclus.
 */
export const mailFoldersQuerySchema = z.object({
  counts: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value !== "false"),
});

/** Au-delà, un seul appel ferait lire trop de mails d'un coup à la boîte. */
export const MAIL_MAX_PREVIEWS = 50;

/**
 * Les aperçus de quelques mails d'un dossier, à demander une fois la liste affichée.
 * `uids` s'écrit « 12,15,18 » dans l'adresse.
 */
export const mailPreviewsQuerySchema = mailFolderQuerySchema.extend({
  uids: z
    .string()
    .regex(/^\d+(,\d+)*$/, "Numéros de mails invalides.")
    .transform((value) => value.split(",").map(Number))
    .pipe(z.array(z.number().int().positive()).min(1).max(MAIL_MAX_PREVIEWS)),
});
export type MailPreviewsQuery = z.infer<typeof mailPreviewsQuerySchema>;

/** Les aperçus rendus, par numéro de mail : un mail illisible y figure avec un aperçu vide. */
export type MailPreviews = Record<string, string>;

/**
 * Ce qu'on demande d'une liste de mails : combien, quoi chercher, et si l'on
 * ne veut que les non lus. `unseen` s'écrit « true » dans l'adresse.
 */
export const mailListQuerySchema = mailFolderQuerySchema.extend({
  limit: z.coerce.number().int().min(1).max(MAIL_MAX_LIMIT).default(MAIL_PAGE_SIZE),
  q: z.string().trim().max(100).optional(),
  unseen: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
});
export type MailListQuery = z.infer<typeof mailListQuerySchema>;

/** Même demande sans dossier : la boîte de réception commune lit toujours les boîtes de réception. */
export const mailInboxQuerySchema = mailListQuerySchema.omit({ folder: true });

export const setMailSeenSchema = z.object({ seen: z.boolean() });
export type SetMailSeen = z.infer<typeof setMailSeenSchema>;

export const setMailFlagSchema = z.object({ flagged: z.boolean() });
export type SetMailFlag = z.infer<typeof setMailFlagSchema>;

/**
 * Où va un mail qu'on déplace : la corbeille, les archives, ou un dossier au
 * choix. « Supprimer » est « aller à la corbeille » : un mail n'est jamais
 * effacé pour de bon d'ici, une erreur se rattrape en le sortant de la corbeille.
 */
export const moveMailSchema = z.discriminatedUnion("to", [
  z.object({ to: z.literal("trash") }),
  // Seconde Corbeille : supprimer depuis la Corbeille, mails gardés 30 jours (`bin.ts`).
  z.object({ to: z.literal("bin") }),
  z.object({ to: z.literal("archive") }),
  z.object({ to: z.literal("folder"), folder: z.string().trim().min(1).max(200) }),
]);
export type MoveMail = z.infer<typeof moveMailSchema>;

/**
 * Où un mail déplacé est arrivé : de quoi le remettre à sa place (« Annuler »).
 * `uid` est `null` quand le fournisseur ne dit pas le nouvel identifiant.
 */
export const movedMailSchema = z.object({
  folder: z.string(),
  uid: z.number().int().positive().nullable(),
});
export type MovedMail = z.infer<typeof movedMailSchema>;

/**
 * Déplacer plusieurs mails d'un même dossier d'un coup : une seule connexion à
 * la boîte au lieu d'une par mail. Mêmes destinations que `moveMailSchema`.
 */
const MOVE_MANY_MAX = 200;
const uidsSchema = z.array(z.number().int().positive()).min(1).max(MOVE_MANY_MAX);
export const moveMailsSchema = z.discriminatedUnion("to", [
  z.object({ to: z.literal("trash"), uids: uidsSchema }),
  z.object({ to: z.literal("bin"), uids: uidsSchema }),
  z.object({ to: z.literal("archive"), uids: uidsSchema }),
  z.object({
    to: z.literal("folder"),
    folder: z.string().trim().min(1).max(200),
    uids: uidsSchema,
  }),
]);
export type MoveMails = z.infer<typeof moveMailsSchema>;

/** Où chaque mail d'un lot est arrivé (`newUid` : `null` si le fournisseur ne le dit pas). */
export const movedMailsSchema = z.object({
  folder: z.string(),
  moved: z.array(
    z.object({ uid: z.number().int().positive(), newUid: z.number().int().positive().nullable() }),
  ),
});
export type MovedMails = z.infer<typeof movedMailsSchema>;

/**
 * Boîte de réception de toutes les boîtes réunies, les plus récents d'abord.
 * Une boîte qui ne répond pas n'empêche pas de lire les autres : elle est
 * signalée à part.
 */
export const mailInboxSchema = z.object({
  messages: z.array(mailMessageSummarySchema),
  unreachableAccountIds: z.array(uuidSchema),
});
export type MailInbox = z.infer<typeof mailInboxSchema>;

/** Au-delà, un envoi n'est plus un message : une boîte refuserait de toute façon. */
export const MAIL_MAX_RECIPIENTS = 50;
const recipientSchema = z.string().trim().toLowerCase().email("Adresse invalide.").max(254);

/**
 * Mail à envoyer, rédigé par l'utilisateur lui-même : jamais par l'assistant
 * (§12.1). Texte seul pour l'instant ; pas de pièce jointe à l'envoi.
 */
/**
 * Pièces jointes à l'envoi : au plus 3 Mo en tout. Le corps de la requête voyage en base64 (un tiers
 * de plus) et l'hébergeur de l'API refuse au-delà de 4,5 Mo.
 */
export const MAIL_MAX_ATTACHMENTS = 10;
export const MAIL_MAX_ATTACHMENTS_BYTES = 3 * 1024 * 1024;
const MAIL_MAX_ATTACHMENTS_BASE64 = Math.ceil((MAIL_MAX_ATTACHMENTS_BYTES * 4) / 3) + 4;

export const outgoingAttachmentSchema = z.object({
  filename: z.string().trim().min(1).max(255),
  contentType: z.string().trim().max(200).default("application/octet-stream"),
  /** Le contenu du fichier, en base64. */
  content: z
    .string()
    .max(MAIL_MAX_ATTACHMENTS_BASE64)
    .regex(/^[A-Za-z0-9+/]*={0,2}$/),
});
export type OutgoingAttachment = z.infer<typeof outgoingAttachmentSchema>;

/**
 * Les non lus de la seule boîte de réception d'une boîte : une commande, là où les compteurs de tous
 * les dossiers en demandent une par dossier. C'est ce que relit la pastille de la barre latérale.
 */
export const mailUnseenSchema = z.object({ unseen: z.number().int().nonnegative() });
export type MailUnseen = z.infer<typeof mailUnseenSchema>;

/**
 * Un correspondant déjà rencontré : adresse et nom, lus dans les mails envoyés et reçus. Pas de
 * carnet d'adresses à tenir : il se remplit tout seul (Yann, 8 décembre).
 */
export const mailContactSchema = z.object({ address: z.string(), name: z.string() });
export type MailContact = z.infer<typeof mailContactSchema>;

export const sendMailSchema = z
  .object({
    to: z.array(recipientSchema).max(MAIL_MAX_RECIPIENTS).default([]),
    cc: z.array(recipientSchema).max(MAIL_MAX_RECIPIENTS).default([]),
    bcc: z.array(recipientSchema).max(MAIL_MAX_RECIPIENTS).default([]),
    subject: z.string().trim().max(500),
    text: z.string().max(200_000),
    /** Réponse : identifiant du mail auquel on répond. */
    inReplyTo: z.string().max(998).optional(),
    attachments: z.array(outgoingAttachmentSchema).max(MAIL_MAX_ATTACHMENTS).default([]),
  })
  .refine(
    (mail) =>
      mail.attachments.reduce((total, file) => total + file.content.length, 0) <=
      MAIL_MAX_ATTACHMENTS_BASE64,
    { message: "Les pièces jointes dépassent 3 Mo en tout.", path: ["attachments"] },
  )
  .refine((mail) => mail.to.length + mail.cc.length + mail.bcc.length > 0, {
    message: "Ajoutez au moins un destinataire.",
    path: ["to"],
  });
export type SendMail = z.infer<typeof sendMailSchema>;
/** Ce que l'écran envoie : cc et cci peuvent manquer, le serveur les remplit. */
export type SendMailInput = z.input<typeof sendMailSchema>;
