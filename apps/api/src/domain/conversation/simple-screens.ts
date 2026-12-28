import type { AppScreen } from "@jc/domain";

/**
 * Un ordre d'ouvrir un écran de l'application (« ouvre mes mails », « va dans les réglages »), lu
 * par le serveur. Ouvrir un écran ne change aucune donnée : comme pour le volet Calendrier – Todo,
 * l'ordre s'exécute tout de suite, sans carte (le §12.1 vise les actions sur les données).
 *
 * Volontairement strict : toute la phrase doit dire « verbe + écran ». « Ouvre le mail de Pierre »
 * ou « ouvre mes mails non lus » ne sont pas des ordres d'écran, c'est au modèle de répondre.
 */
export type ScreenOrder = { screen: AppScreen; message: string };

const FILLER_LEAD =
  /^(?:(?:ok|okay|oui|bon|alors|super|parfait|d'accord|merci|et|maintenant|euh)[\s,.!:;-]+)+/i;
const FILLER_TAIL = /[\s,.!?]*(?:(?:merci|svp|stp|s'il (?:te|vous) pla[iî]t|please)[\s,.!?]*)+$/i;
const POLITE = String.raw`(?:(?:peux-tu|peux tu|pouvez-vous|tu peux|vous pouvez|s'il te pla[iî]t|stp|svp|merci)[ ,]+)*`;
const VERB = String.raw`(?:ouvre|ouvrir|rouvre|affiche|afficher|montre|montrer|va|aller|emm[èe]ne|(?:je (?:veux|voudrais)|fai[ts]|laisse)[- ](?:moi )?voir|voir)`;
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
  return target ? { screen: target.screen, message: target.message } : null;
}
