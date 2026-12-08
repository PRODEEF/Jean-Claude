/**
 * Seconde Corbeille des mails : ce qu'on supprime depuis la Corbeille y reste 30 jours (Yann,
 * 30 novembre et 8 décembre).
 *
 * C'est un dossier de la boîte, chez le fournisseur : aucune copie chez nous. Chaque jour a son
 * sous-dossier, « Corbeille 30 jours / 2026-12-08 » : la date de suppression est dans le nom, ce qui
 * dispense de table en base et de numéros de mails à suivre. Une tâche quotidienne efface les
 * sous-dossiers de plus de 30 jours (`isExpiredBinFolder`).
 */
export const MAIL_BIN_NAME = "Corbeille 30 jours";
export const MAIL_BIN_DAYS = 30;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Le jour (UTC) d'un instant, « AAAA-MM-JJ » : le nom du sous-dossier du jour. */
export function binDay(at: Date): string {
  return at.toISOString().slice(0, 10);
}

/**
 * Chemin du dossier parent, à côté de la Corbeille du fournisseur : sous le même préfixe (« INBOX. »
 * chez OVH, « [Gmail]/ » chez Gmail, rien chez d'autres), pour tomber là où le serveur accepte de
 * créer un dossier.
 */
export function binParentPath(trashPath: string, delimiter: string): string {
  const cut = delimiter ? trashPath.lastIndexOf(delimiter) : -1;
  const prefix = cut === -1 ? "" : trashPath.slice(0, cut + delimiter.length);
  return `${prefix}${MAIL_BIN_NAME}`;
}

/** Chemin du sous-dossier d'un jour. */
export function binDayPath(parentPath: string, delimiter: string, at: Date): string {
  return `${parentPath}${delimiter}${binDay(at)}`;
}

/**
 * La date d'un sous-dossier de la seconde Corbeille, ou `null` si ce chemin n'en est pas un.
 *
 * Le motif est strict : l'avant-dernier segment doit être exactement « Corbeille 30 jours » et le
 * dernier une date. Un dossier de l'utilisateur ne doit jamais être pris pour l'un des nôtres, la
 * purge est définitive.
 */
export function binFolderDay(path: string, delimiter: string): string | null {
  if (!delimiter) return null;
  const segments = path.split(delimiter);
  const day = segments[segments.length - 1];
  const parent = segments[segments.length - 2];
  if (parent !== MAIL_BIN_NAME || !day || !DAY.test(day)) return null;
  // `2026-02-31` a la forme d'une date sans en être une : on la refuse plutôt que de la décaler.
  const time = Date.parse(`${day}T00:00:00Z`);
  return Number.isNaN(time) || binDay(new Date(time)) !== day ? null : day;
}

/** Ce sous-dossier a-t-il atteint 30 jours ? Les mails y sont alors à effacer. */
export function isExpiredBinFolder(path: string, delimiter: string, now: Date): boolean {
  const day = binFolderDay(path, delimiter);
  if (day === null) return false;
  return now.getTime() - Date.parse(`${day}T00:00:00Z`) >= MAIL_BIN_DAYS * DAY_MS;
}
