/**
 * Arithmétique de dates et libellés français.
 *
 * Aucune dépendance : `Date` couvre le besoin sur les trois cibles, et une
 * bibliothèque de dates pèserait plus lourd dans le bundle que les quelques
 * fonctions ci-dessous. `Intl` est écarté volontairement — le moteur Hermes
 * n'embarque pas toutes les locales sur Android, et une date en anglais
 * passerait inaperçue jusqu'à un test sur appareil.
 *
 * Les horodatages de l'API sont en UTC ; toutes les fonctions d'ici rendent
 * des dates dans le fuseau de l'appareil, parce que c'est celui dans lequel
 * l'utilisateur lit son agenda et sa semaine.
 *
 * Les bornes de journée, elles, vivent dans `@jc/domain` : elles décident de
 * ce qui tombe quel jour, et c'est une règle, pas un libellé. Réexportées ici
 * pour que les écrans n'aient qu'un seul endroit où chercher une date.
 */
import { addDays, isSameDay, startOfDay } from "@jc/domain";

export { addDays, isSameDay, startOfDay };

/** Lundi en tête : convention française, et celle de la maquette web. */
export const WEEKDAY_LABELS = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."] as const;

/** Les jours abrégés, en commençant par `firstDay` (1 : lundi, 0 : dimanche). */
export function weekdayLabels(firstDay: 0 | 1 = 1): string[] {
  return firstDay === 1 ? [...WEEKDAY_LABELS] : [WEEKDAY_LABELS[6], ...WEEKDAY_LABELS.slice(0, 6)];
}

const WEEKDAY_FULL = [
  "lundi",
  "mardi",
  "mercredi",
  "jeudi",
  "vendredi",
  "samedi",
  "dimanche",
] as const;

const MONTH_NAMES = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
] as const;

const MONTH_SHORT = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
] as const;

/** Mois abrégé (« janv. »), pour marquer le 1er d'un mois dans une grille qui défile. */
export function monthShort(date: Date): string {
  return MONTH_SHORT[date.getMonth()] ?? "";
}

export function addYears(date: Date, years: number): Date {
  return new Date(date.getFullYear() + years, 0, 1);
}

export function addMonths(date: Date, months: number): Date {
  // Le jour est ramené au 1er avant le décalage : sans cela, le 31 mars moins
  // un mois donnerait le 3 mars, février n'ayant pas de 31e jour.
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}

/** Premier jour (lundi par défaut, dimanche au choix) de la semaine contenant `date`. */
export function startOfWeek(date: Date, firstDay: 0 | 1 = 1): Date {
  const day = startOfDay(date);
  const offset = (day.getDay() - firstDay + 7) % 7;
  return addDays(day, -offset);
}

/**
 * Semaines couvrant le mois de `anchor`, débordant sur les mois voisins.
 *
 * Quatre à six semaines selon le mois, et jamais une de plus : une semaine
 * dont aucun jour n'appartient au mois affiché n'apprend rien et fait croire à
 * une erreur de navigation.
 */
export function monthGrid(anchor: Date, firstDay: 0 | 1 = 1): Date[] {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const daysInMonth = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate();
  const offset = (first.getDay() - firstDay + 7) % 7;
  const weeks = Math.ceil((offset + daysInMonth) / 7);
  const start = startOfWeek(first, firstDay);

  return Array.from({ length: weeks * 7 }, (_, index) => addDays(start, index));
}

/**
 * Les douze mois qui commencent au mois de `anchor`, chacun ramené à son premier
 * jour.
 *
 * Une année glissante et non civile : on ouvre la vue Année sur le mois en
 * cours, en haut à gauche, plutôt que sur janvier — passé la moitié de
 * l'année, c'est l'avenir qu'on vient regarder (demande de Yann).
 */
export function monthsOfYear(anchor: Date): Date[] {
  return Array.from(
    { length: 12 },
    (_, offset) => new Date(anchor.getFullYear(), anchor.getMonth() + offset, 1),
  );
}

/**
 * Premier et dernier jour de ces douze mois.
 *
 * Deux dates et non les 365 : seules les bornes servent, `rangeOf` ne lit que
 * les extrémités de ce qu'on lui donne.
 */
export function yearBounds(anchor: Date): Date[] {
  return [
    new Date(anchor.getFullYear(), anchor.getMonth(), 1),
    new Date(anchor.getFullYear(), anchor.getMonth() + 12, 0),
  ];
}

export function weekDays(anchor: Date, firstDay: 0 | 1 = 1): Date[] {
  const first = startOfWeek(anchor, firstDay);
  return Array.from({ length: 7 }, (_, index) => addDays(first, index));
}

/**
 * Les semaines pleines des mois de `from` à `to` inclus : la fenêtre du Mois qui défile.
 * Chaque semaine commence à `firstDay`, et la première comme la dernière débordent
 * sur les mois voisins.
 */
export function weeksBetweenMonths(from: Date, to: Date, firstDay: 0 | 1 = 1): Date[][] {
  const start = startOfWeek(new Date(from.getFullYear(), from.getMonth(), 1), firstDay);
  const end = new Date(to.getFullYear(), to.getMonth() + 1, 0);
  const weeks: Date[][] = [];
  for (let monday = start; monday <= end; monday = addDays(monday, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, index) => addDays(monday, index)));
  }
  return weeks;
}

export function monthLabel(anchor: Date): string {
  return `${MONTH_NAMES[anchor.getMonth()] ?? ""} ${anchor.getFullYear()}`;
}

/** Nom du mois seul, pour l'en-tête d'une vignette de la vue année. */
export function monthName(anchor: Date): string {
  return MONTH_NAMES[anchor.getMonth()] ?? "";
}

export function yearLabel(anchor: Date): string {
  const [start = anchor, end = anchor] = yearBounds(anchor);
  const short = (date: Date) =>
    `${(MONTH_NAMES[date.getMonth()] ?? "").slice(0, 3)} ${date.getFullYear()}`;
  return `${short(start)} – ${short(end)}`;
}

/**
 * Date d'un mail dans une liste : l'heure aujourd'hui, « Hier », puis la date.
 * Ex. « 14h30 », « Hier », « 18/11/2026 ».
 */
export function formatMailDate(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (isSameDay(date, now)) return formatTime(iso);
  if (isSameDay(date, addDays(now, -1))) return "Hier";

  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${date.getFullYear()}`;
}

/** Ex. « mercredi 2 septembre 2026 » — la période affichée en vue jour. */
export function dayLabel(date: Date): string {
  return `${formatFullDay(date)} ${date.getFullYear()}`;
}

/**
 * Ex. « 15h00 », « 15h30 » : format parlé plutôt que « 15:30 », comme la maquette. Les minutes sont toujours écrites, même à l'heure pleine
 * (Yann, 27 novembre : « 15h » se lisait comme une heure approximative, et le
 * libellé gagne en largeur — donc en zone d'appui).
 */
export function formatTime(iso: string): string {
  const date = new Date(iso);
  return `${date.getHours()}h${String(date.getMinutes()).padStart(2, "0")}`;
}

export function formatDayLabel(date: Date): string {
  return `${WEEKDAY_LABELS[(date.getDay() + 6) % 7] ?? ""} ${date.getDate()}`;
}

/** Ex. « lundi 7 septembre ». */
export function formatFullDay(date: Date): string {
  const weekday = WEEKDAY_FULL[(date.getDay() + 6) % 7] ?? "";
  const month = (MONTH_NAMES[date.getMonth()] ?? "").toLowerCase();
  return `${weekday} ${date.getDate()} ${month}`;
}

/**
 * Ancienneté d'un horodatage, telle qu'on la lit sous un message.
 *
 * Les paliers suivent ce que fait ChatGPT : la minute près tant que l'échange
 * est vivant, puis l'heure, puis le jour. Au-delà d'une semaine, un décompte
 * en jours ne dit plus rien — c'est la date qui parle.
 *
 * `now` est un paramètre pour que l'appelant puisse figer l'instant ; sans
 * cela, deux messages du même tour pourraient s'afficher à une minute d'écart
 * selon l'ordre de rendu.
 */
export function formatRelativeTime(iso: string, now: Date = new Date()): string {
  const elapsed = now.getTime() - new Date(iso).getTime();
  const minutes = Math.floor(elapsed / 60_000);

  if (minutes < 1) return "À l'instant";
  if (minutes < 60) return `Il y a ${minutes} ${plural(minutes, "minute")}`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Il y a ${hours} ${plural(hours, "heure")}`;

  const days = Math.floor(hours / 24);
  if (days === 1) return "Hier";
  if (days < 7) return `Il y a ${days} jours`;

  const date = new Date(iso);
  return `Le ${date.getDate()} ${(MONTH_NAMES[date.getMonth()] ?? "").toLowerCase()}`;
}

function plural(count: number, word: string): string {
  return count > 1 ? `${word}s` : word;
}
