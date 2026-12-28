import { MAIL_PROVIDERS, type AppScreen } from "@jc/domain";

/**
 * Un ordre d'ouvrir un écran de l'application (« ouvre mes mails », « va dans les réglages »), lu
 * par le serveur. Ouvrir un écran ne change aucune donnée : comme pour le volet Calendrier – Todo,
 * l'ordre s'exécute tout de suite, sans carte (le §12.1 vise les actions sur les données).
 *
 * Volontairement strict : toute la phrase doit dire « verbe + écran ». « Ouvre le mail de Pierre »
 * ou « ouvre mes mails non lus » ne sont pas des ordres d'écran, c'est au modèle de répondre.
 */
export type ScreenOrder = {
  screen: AppScreen;
  message: string;
  /** « ouvre mes mails sur ma boîte Infomaniak » : le nom de la boîte dit par l'utilisateur. */
  mailbox: string | null;
  /** Le mot « boîte » ou « compte » a été dit : un nom inconnu est alors une vraie demande de boîte. */
  explicit?: boolean;
};

const FILLER_LEAD =
  /^(?:(?:ok|okay|oui|bon|alors|super|parfait|d'accord|merci|et|maintenant|euh)[\s,.!:;-]+)+/i;
const FILLER_TAIL = /[\s,.!?]*(?:(?:merci|svp|stp|s'il (?:te|vous) pla[iî]t|please)[\s,.!?]*)+$/i;
const POLITE = String.raw`(?:(?:peux-tu|peux tu|pouvez-vous|tu peux|vous pouvez|s'il te pla[iî]t|stp|svp|merci)[ ,]+)*`;
const VERB = String.raw`(?:m'|me )?(?:ouvre|ouvrir|rouvre|affiche|afficher|montre|montrer|va|aller|emm[èe]ne|(?:je (?:veux|voudrais)|fai[ts]|laisse)[- ](?:moi )?voir|voir)`;
const FILLER_WORDS = String.raw`(?:[- ]moi|[- ]les|[- ]le|[- ]la)?(?:\s+(?:à|a|au|aux|sur|dans|vers|dans le|dans la|dans les|le|la|les|l'|mon|ma|mes|un|une)\b)*\s*(?:(?:la |l')?(?:page|écran|ecran|onglet|section|rubrique)\s+(?:des |de la |du |d')?)?`;

const TARGETS: { screen: AppScreen; pattern: RegExp; message: string }[] = [
  {
    screen: "mail",
    pattern: /^(?:e-?mails?|mails?|courriers?|messagerie|bo[iî]te (?:mail|e-?mail|de réception))$/i,
    message: "Voilà, tes mails.",
  },
  {
    screen: "settings",
    pattern: /^(?:r[ée]glages?|param[èe]tres?|settings|pr[ée]f[ée]rences?)$/i,
    message: "Voilà, tes réglages.",
  },
  {
    screen: "collaboration",
    pattern:
      /^(?:espaces? collaboratifs?|collaborations?|espaces? de collaboration|espaces? partag[ée]s?)$/i,
    message: "Voilà, tes espaces de collaboration.",
  },
];

const ORDER = new RegExp(String.raw`^${POLITE}${VERB}${FILLER_WORDS}(.+?)\s*[.!?]*$`, "i");

export function parseScreenOrder(text: string): ScreenOrder | null {
  const original = text.trim().replace(FILLER_LEAD, "").replace(FILLER_TAIL, "").trim();
  if (original.length === 0 || original.length > 80 || original.includes("\n")) return null;

  const match = ORDER.exec(original);
  const name = match?.[1]?.trim();
  if (!name) return null;
  const target = TARGETS.find((candidate) => candidate.pattern.test(name));
  return target ? { screen: target.screen, message: target.message, mailbox: null } : null;
}

// « ouvre mes mails sur ma boîte ikmail », « ouvre ma boîte infomaniak », « mes mails gmail ».
const MAILBOX_ORDER = new RegExp(
  String.raw`^${POLITE}${VERB}${FILLER_WORDS}(?:(?:e-?mails?|mails?|courriers?|messagerie)\s+)?(?:(?:sur|de|dans|du|pour|chez)\s+)?(?:(?:la |ma |mon |le |l')?(?:bo[iî]te|compte)(?: (?:e-?mail|mail|de réception))?\s+)(?:(?:de |du |d'|chez |sur )?)([\p{L}0-9@._-]{2,40})\s*[.!?]*$`,
  "iu",
);

export function parseMailboxOrder(text: string): ScreenOrder | null {
  const original = text.trim().replace(FILLER_LEAD, "").replace(FILLER_TAIL, "").trim();
  if (original.length === 0 || original.length > 120 || original.includes("\n")) return null;
  const mailbox = MAILBOX_ORDER.exec(original)?.[1]?.trim();
  if (mailbox) return { screen: "mail", message: "", mailbox, explicit: true };
  // « ouvre mes mails sur ikmail » : la boîte suit « mails sur ».
  const short = new RegExp(
    String.raw`^${POLITE}${VERB}${FILLER_WORDS}(?:e-?mails?|mails?|courriers?|messagerie)\s+(?:sur|de|dans|du|chez)\s+(?:(?:la |ma |mon |le |l')?(?:bo[iî]te |compte )(?:(?:e-?mail|mail) )?)?([\p{L}0-9@._-]{2,40})\s*[.!?]*$`,
    "iu",
  ).exec(original)?.[1];
  return short ? { screen: "mail", message: "", mailbox: short, explicit: false } : null;
}

/** Les mots que chacun emploie pour dire son fournisseur, en plus de son nom. */
const PROVIDER_WORDS: Record<string, string[]> = {
  infomaniak: ["ikmail", "lkmail", "ik", "infomaniak"],
  outlook: ["hotmail", "outlook", "microsoft"],
  gmail: ["gmail", "google"],
  ovh: ["ovh"],
};

function plain(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9@]/g, "");
}

export type MailboxRef = { id: string; address: string; host: string };

/** Les boîtes que ce nom peut désigner : par l'adresse, le domaine ou le fournisseur. */
export function matchMailboxes(name: string, accounts: MailboxRef[]): MailboxRef[] {
  const wanted = plain(name);
  if (wanted.length < 2) return [];
  return accounts.filter((account) => {
    const address = plain(account.address);
    const provider = MAIL_PROVIDERS.find((candidate) => candidate.host === account.host);
    const words = [
      address,
      plain(provider?.label ?? ""),
      ...(provider ? (PROVIDER_WORDS[provider.id] ?? []) : []),
    ].filter((word) => word.length > 0);
    return words.some((word) => word === wanted || (wanted.length >= 3 && word.includes(wanted)));
  });
}
