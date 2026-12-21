import type { CalendarEvent } from "../calendar/calendar.schema";
import {
  DEFAULT_DAY_PART_BOUNDS,
  dayPartDefaultTime,
  dayPartOfHour,
  type DayPartBounds,
} from "../task/day-part";
import type { ListOccurrence, Task, TaskList, TaskListWithTasks } from "../task/task.schema";

/**
 * Ce qui place les todolistes et les rendez-vous dans le temps.
 *
 * Ces règles décidaient jusqu'ici depuis `apps/app` : quel jour porte quoi,
 * quelle liste le calendrier redessine, comment deux créneaux simultanés se
 * partagent une colonne. Elles vivent ici parce qu'elles **décident** — la
 * rule 300 les rend alors testables d'office —, et parce que les quatre
 * plateformes doivent en donner la même réponse.
 *
 * ⚠️ Tout y est lu dans l'horloge de l'appareil : c'est celle dans laquelle
 * l'utilisateur consulte son agenda. Ces fonctions sont donc faites pour un
 * client qui affiche, jamais pour l'API qui date — celle-ci raisonne dans le
 * fuseau du profil (`core/timezone.ts`) et n'a rien à venir chercher ici.
 */

// ── Bornes de journée ──────────────────────────────────────────────────────

export function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

// ── Jours civils ───────────────────────────────────────────────────────────

/**
 * Minuit local du jour civil `AAAA-MM-JJ`.
 *
 * Jamais `new Date("AAAA-MM-JJ")` : cette forme est lue en UTC, et le jour
 * reculerait d'un cran à l'ouest de Greenwich.
 */
export function dateOfCalendarDay(day: string): Date {
  const [year = 1970, month = 1, date = 1] = day.split("-").map(Number);
  return new Date(year, month - 1, date);
}

/** Jour civil `AAAA-MM-JJ` d'une date, lu dans l'horloge de l'appareil. */
export function calendarDayOf(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

// ── Moments de la journée ──────────────────────────────────────────────────

/**
 * Découpage d'une journée en moments.
 *
 * MATIN, APRÈS-MIDI, SOIR : le découpage demandé par Yann, et celui dans
 * lequel l'utilisateur écrit déjà ses journées. Le moment est déduit de
 * l'heure de l'échéance plutôt que stocké : demander « à quel moment ? » en
 * plus de « quand ? » ajouterait une question à chaque saisie (§13.4.1).
 *
 * « Dans la journée » n'est pas un moment de la trame : il recueille les
 * listes datées sans heure, qu'aucun des trois ne peut revendiquer.
 */
export type MomentKey = "anytime" | "morning" | "afternoon" | "evening";

export type Moment = { key: MomentKey; label: string };

/** Ordre d'affichage, du plus vague au plus tardif. */
export const MOMENTS: Moment[] = [
  { key: "anytime", label: "Dans la journée" },
  { key: "morning", label: "Matin" },
  { key: "afternoon", label: "Après-midi" },
  { key: "evening", label: "Soir" },
];

/**
 * Moment d'une échéance.
 *
 * `dueAllDay` est lu, jamais redéduit de l'heure. La règle « minuit pile vaut
 * dans la journée » suppose de savoir dans quelle horloge on lit cette heure :
 * l'appareil et le serveur n'ont pas la même, et une liste datée « samedi »
 * depuis un fuseau lointain s'annonçait « samedi à 2h ».
 *
 * L'heure sert encore à trancher entre matin, après-midi et soir — et là,
 * c'est bien l'horloge de l'appareil qui a raison.
 */
export function momentOf(
  list: Pick<TaskList, "dueAt" | "dueAllDay">,
  bounds: DayPartBounds = DEFAULT_DAY_PART_BOUNDS,
): MomentKey {
  if (list.dueAt === null || list.dueAllDay !== false) return "anytime";

  // Les bornes sont celles de l'utilisateur, lues par un seul code : la fenêtre
  // qui pose l'échéance et cette trame du calendrier doivent ranger la même
  // heure dans le même moment.
  return dayPartOfHour(new Date(list.dueAt).getHours(), bounds);
}

/**
 * Échéance d'une liste déposée sur le moment `moment` du jour `day`.
 *
 * Une liste qui change de jour sans changer de moment garde son heure exacte :
 * « jeudi 14h30 » déplacée à vendredi reste à 14h30, comme dans un agenda.
 * Posée sur un autre moment, elle prend l'heure par défaut de celui-ci — le
 * geste dit « le soir », pas « à 20h ». Sur « Dans la journée », elle ne vise
 * plus d'heure.
 *
 * Le retour est ce que le serveur attend : l'instant et le drapeau
 * `dueAllDay` vont ensemble.
 */
export function dueForMoment(
  day: Date,
  moment: MomentKey,
  current: Pick<TaskList, "dueAt" | "dueAllDay">,
  bounds: DayPartBounds = DEFAULT_DAY_PART_BOUNDS,
): { dueAt: string; dueAllDay: boolean } {
  const date = startOfDay(day);
  if (moment === "anytime") return { dueAt: date.toISOString(), dueAllDay: true };

  let hours: number;
  let minutes: number;
  if (current.dueAt !== null && momentOf(current, bounds) === moment) {
    const kept = new Date(current.dueAt);
    hours = kept.getHours();
    minutes = kept.getMinutes();
  } else {
    const [h = "0", m = "0"] = dayPartDefaultTime(moment, bounds).split(":");
    hours = Number(h);
    minutes = Number(m);
  }

  date.setHours(hours, minutes, 0, 0);
  return { dueAt: date.toISOString(), dueAllDay: false };
}

/**
 * Échéance d'une liste lâchée entre deux voisines d'un même moment.
 *
 * Les listes d'un moment sont rangées par heure : la place se choisit donc en
 * prenant une heure entre celle de la voisine du dessus et celle du dessous
 * (demande de Yann, 11 décembre). Sans voisine, c'est `dueForMoment`. Quand
 * deux heures se touchent (14:00 et 14:01), il n'y a plus de minute entre
 * elles : la liste prend celle du dessus et se range juste avant.
 */
export function dueForPlace(
  day: Date,
  moment: MomentKey,
  current: Pick<TaskList, "dueAt" | "dueAllDay">,
  neighbours: { before: string | null; after: string | null },
  bounds: DayPartBounds = DEFAULT_DAY_PART_BOUNDS,
): { dueAt: string; dueAllDay: boolean } {
  if (moment === "anytime" || (neighbours.before === null && neighbours.after === null)) {
    return dueForMoment(day, moment, current, bounds);
  }

  const from =
    moment === "morning"
      ? 0
      : (moment === "afternoon" ? bounds.afternoonFrom : bounds.eveningFrom) * 60;
  const to =
    (moment === "morning"
      ? bounds.afternoonFrom
      : moment === "afternoon"
        ? bounds.eveningFrom
        : 24) * 60;
  const minuteOf = (iso: string) => {
    const date = new Date(iso);
    return date.getHours() * 60 + date.getMinutes();
  };

  let minute: number;
  if (neighbours.before !== null && neighbours.after !== null) {
    const before = minuteOf(neighbours.before);
    const after = minuteOf(neighbours.after);
    const middle = (before + after) / 2;
    const rounded = Math.round(middle / 5) * 5;
    minute =
      after - before < 2
        ? before
        : rounded > before && rounded < after
          ? rounded
          : Math.floor(middle);
  } else if (neighbours.before !== null) {
    minute = Math.min(minuteOf(neighbours.before) + SLOT_SNAP_MINUTES, to - 1);
  } else {
    minute = Math.max(minuteOf(neighbours.after ?? "") - SLOT_SNAP_MINUTES, from);
  }

  const date = startOfDay(day);
  date.setHours(Math.floor(minute / 60), minute % 60, 0, 0);
  return { dueAt: date.toISOString(), dueAllDay: false };
}

/** Pas du glisser dans la grille horaire : un créneau se pose au quart d'heure. */
const SLOT_SNAP_MINUTES = 15;

/**
 * Échéance d'une liste lâchée à `minute` (depuis minuit) du jour `day`, dans
 * la grille horaire. L'heure suit le geste, arrondie au quart d'heure.
 */
export function dueForSlot(day: Date, minute: number): { dueAt: string; dueAllDay: false } {
  const snapped = Math.round(minute / SLOT_SNAP_MINUTES) * SLOT_SNAP_MINUTES;
  const clamped = clamp(snapped, 0, MINUTES_PER_DAY - SLOT_SNAP_MINUTES);

  const date = startOfDay(day);
  date.setHours(Math.floor(clamped / 60), clamped % 60, 0, 0);
  return { dueAt: date.toISOString(), dueAllDay: false };
}

export type MomentGroup = { moment: Moment; lists: TaskListWithTasks[] };

/**
 * Listes échues ce jour-là, regroupées par moment.
 *
 * Matin, après-midi et soir sont rendus même vides : c'est la trame de la
 * journée, celle d'un agenda papier, qu'on lit d'un coup d'œil et qui se
 * remplit au fil des jours. « Dans la journée » n'apparaît que s'il porte
 * quelque chose — vide, il annoncerait une case que rien ne vient remplir.
 * `busy` dit les moments que porte autre chose que des listes (des rendez-vous
 * sans heure, par exemple) : « Dans la journée » doit alors s'afficher aussi.
 */
export function momentsOfDay(
  lists: TaskListWithTasks[],
  day: Date,
  bounds: DayPartBounds = DEFAULT_DAY_PART_BOUNDS,
  busy: ReadonlySet<MomentKey> = new Set(),
): MomentGroup[] {
  const ofDay = listsOfDay(lists, day).sort(byDueDate);

  return MOMENTS.map((moment) => ({
    moment,
    lists: ofDay.filter((list) => momentOf(list, bounds) === moment.key),
  })).filter(
    (group) =>
      group.moment.key !== "anytime" || group.lists.length > 0 || busy.has(group.moment.key),
  );
}

/**
 * Jour civil où tombe une tâche : le sien, ou à défaut celui de l'échéance de
 * sa liste. `null` quand ni l'une ni l'autre n'est datée.
 */
export function dayOfTask(list: Pick<TaskList, "dueAt">, task: Pick<Task, "dueOn">): string | null {
  if (task.dueOn !== null) return task.dueOn;
  return list.dueAt === null ? null : calendarDayOf(new Date(list.dueAt));
}

/**
 * Jours que la vue Todo déroule pour un mois.
 *
 * Le mois en cours s'ouvre sur aujourd'hui : les jours révolus sont derrière
 * l'utilisateur, et les faire défiler avant d'arriver à ce qui l'attend
 * renverserait l'ordre d'importance. Un autre mois — passé qu'on relit, futur
 * qu'on prépare — se déroule en entier.
 */
export function todoDays(monthDays: Date[], today: Date): Date[] {
  if (!monthDays.some((day) => isSameDay(day, today))) return monthDays;

  const start = startOfDay(today).getTime();
  return monthDays.filter((day) => startOfDay(day).getTime() >= start);
}

// ── Vue Todo qui remonte le temps ──────────────────────────────────────────

/**
 * Ce que la vue Todo affiche : de `from` à la fin du mois `toMonth`, et le jour
 * `focus` est celui où le défilement se pose à l'ouverture.
 */
export type TodoSpan = { from: Date; focus: Date; toMonth: Date };

const firstOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);

/**
 * Étendue d'ouverture de la vue Todo pour un mois.
 *
 * Le mois en cours se pose sur aujourd'hui, un autre mois sur son premier jour
 * (comme `todoDays`) ; mais les jours qui précèdent restent affichés au-dessus,
 * un mois de plus : l'utilisateur remonte le temps en faisant défiler, sans
 * bouton (demande de Yann, 23 novembre).
 */
export function todoSpanFor(anchor: Date, today: Date): TodoSpan {
  const month = firstOfMonth(anchor);
  const focus =
    month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth()
      ? startOfDay(today)
      : month;
  return {
    from: new Date(month.getFullYear(), month.getMonth() - 1, 1),
    focus,
    toMonth: month,
  };
}

/** Début de l'étendue une fois remontée d'un mois : on charge toujours des mois entiers. */
export function earlierTodoStart(from: Date): Date {
  return new Date(from.getFullYear(), from.getMonth() - 1, 1);
}

/** Tous les jours de l'étendue, du premier au dernier du mois d'arrivée. */
export function todoSpanDays(span: TodoSpan): Date[] {
  const last = new Date(span.toMonth.getFullYear(), span.toMonth.getMonth() + 1, 0);
  const days: Date[] = [];
  for (let day = startOfDay(span.from); day.getTime() <= last.getTime(); day = addDays(day, 1)) {
    days.push(day);
  }
  return days;
}

/**
 * Découpe les jours en blocs : un nouveau bloc commence à chaque mois, et au
 * jour de départ. Chaque bloc est dessiné à part, ce qui permet de poser le
 * défilement en haut du bloc de départ et de situer les mois en défilant.
 */
export function todoChunks(days: Date[], focus: Date): Date[][] {
  const chunks: Date[][] = [];
  for (const day of days) {
    const last = chunks[chunks.length - 1];
    const previous = last?.[last.length - 1];
    const sameMonth = previous !== undefined && previous.getMonth() === day.getMonth();
    if (last && sameMonth && !isSameDay(day, focus)) last.push(day);
    else chunks.push([day]);
  }
  return chunks;
}

// ── Ce que porte une journée ───────────────────────────────────────────────

/**
 * Une liste qui se répète apparaît à chacune de ses dates (fusion rendez-vous /
 * todo, étape 5).
 *
 * Chaque date devient une copie de la liste, avec le début, la fin, le « fait »
 * et la journée entière de cette date-là : c'est ce que les grilles du calendrier
 * lisent déjà. Une date déplacée ou cochée y arrive donc telle que le serveur la
 * donne ; une date supprimée n'y figure pas. Une liste ponctuelle reste telle quelle.
 *
 * Sans occurrences (`undefined`, le temps du chargement), la liste de base est
 * gardée : elle disparaîtrait sinon du calendrier à chaque changement de fenêtre.
 * Une fois chargées, une liste qui se répète sans aucune date dans la fenêtre n'y
 * figure plus.
 */
export function projectOccurrences(
  lists: TaskListWithTasks[],
  occurrences: ListOccurrence[] | undefined,
): TaskListWithTasks[] {
  if (occurrences === undefined) return lists;

  const byList = new Map<string, ListOccurrence[]>();
  for (const occurrence of occurrences) {
    byList.set(occurrence.listId, [...(byList.get(occurrence.listId) ?? []), occurrence]);
  }

  return lists.flatMap((list) => {
    if (list.rrule === null) return [list];

    return (byList.get(list.id) ?? []).map((occurrence) => {
      // Les tâches sont celles de la série, les cases sont celles de cette date.
      const done = new Set(occurrence.doneTaskIds);
      return {
        ...list,
        tasks: list.tasks.map((task) => ({ ...task, done: done.has(task.id) })),
        dueAt: occurrence.startsAt,
        dueAllDay: occurrence.allDay,
        endsAt: occurrence.endsAt,
        doneAt: occurrence.doneAt,
        occurrenceAt: occurrence.occurrenceAt,
      };
    });
  });
}

/**
 * Ce que le calendrier place, tous dossiers confondus : chaque liste datée à
 * son échéance et, en plus, la liste à chaque jour où tombent certaines de
 * ses tâches — ne portant alors que celles-là.
 *
 * « Le site pour le 12, les groupes pour le 14 » tient dans une seule liste :
 * elle apparaît le 12 avec le site, le 14 avec les groupes. Chaque entrée
 * garde l'identité de sa liste — cocher ou ouvrir agit sur la vraie. Une tâche
 * n'a pas de créneau à elle : l'entrée vise la journée et n'en réclame aucun.
 *
 * Une tâche due le jour même de l'échéance de sa liste y figure déjà : elle
 * n'ouvre pas une seconde entrée, qui montrerait la liste deux fois ce jour-là.
 */
export function datedLists(lists: TaskListWithTasks[]): TaskListWithTasks[] {
  // Une série arrive ici en autant de copies que de dates (`withOccurrences`), toutes avec les
  // mêmes tâches. Sans ce relevé, une tâche datée d'une série ouvrait une entrée « à son jour »
  // pour chaque copie : neuf « Kiné » le même mardi (Yann, 21 décembre, « Carte Vital »).
  // Un jour où la liste a déjà sa propre entrée n'en ouvre pas une seconde, et un même jour
  // de tâches n'est posé qu'une fois par liste.
  const ownDays = new Map<string, Set<string>>();
  for (const list of lists) {
    if (list.dueAt === null) continue;
    const days = ownDays.get(list.id) ?? new Set<string>();
    days.add(calendarDayOf(new Date(list.dueAt)));
    ownDays.set(list.id, days);
  }
  const placed = new Set<string>();

  return lists.flatMap((list) => {
    const listDay = list.dueAt === null ? null : calendarDayOf(new Date(list.dueAt));

    const tasksByDay = new Map<string, Task[]>();
    for (const task of list.tasks) {
      if (task.dueOn === null || task.dueOn === listDay) continue;
      if (ownDays.get(list.id)?.has(task.dueOn)) continue;
      const key = `${list.id}|${task.dueOn}`;
      if (placed.has(key) && !tasksByDay.has(task.dueOn)) continue;
      tasksByDay.set(task.dueOn, [...(tasksByDay.get(task.dueOn) ?? []), task]);
    }
    for (const day of tasksByDay.keys()) placed.add(`${list.id}|${day}`);

    const byTaskDay = [...tasksByDay].map(([day, tasks]) => ({
      ...list,
      dueAt: dateOfCalendarDay(day).toISOString(),
      dueAllDay: true,
      eventId: null,
      tasks,
    }));

    return list.dueAt === null ? byTaskDay : [list, ...byTaskDay];
  });
}

/**
 * Jour propre d'une tâche ajoutée à `list` depuis la journée `day` de la vue
 * Todo, `null` quand elle n'en a pas besoin.
 *
 * La liste apparaît aussi aux jours de certaines de ses tâches (`datedLists`) :
 * une ligne tapée ce jour-là lui appartient, et sans date elle rejoindrait
 * l'échéance de la liste, loin de l'endroit où on l'a écrite. Le jour même de
 * l'échéance, la tâche n'a rien à répéter — la liste le porte déjà.
 *
 * `list` est la liste enregistrée, pas son entrée recomposée pour un jour de
 * tâches, dont l'échéance a été remplacée par ce jour.
 */
export function dueOnForDay(list: Pick<TaskList, "dueAt">, day: Date): string | null {
  if (list.dueAt !== null && isSameDay(new Date(list.dueAt), day)) return null;
  return calendarDayOf(day);
}

/**
 * Todolistes datées que le calendrier doit encore afficher comme listes.
 *
 * Une liste liée à un rendez-vous déjà chargé est représentée par ce
 * rendez-vous (A.3) — la redessiner ferait apparaître deux fois la même
 * échéance le même jour. Si le lien existe mais que l'événement n'est pas dans
 * la fenêtre — cache incomplet, rendez-vous hors période — la liste resterait
 * invisible partout : on la montre alors comme n'importe quelle liste.
 */
export function listsWithoutVisibleEvent(
  lists: TaskListWithTasks[],
  eventIds: ReadonlySet<string>,
): TaskListWithTasks[] {
  return datedLists(lists).filter((list) => list.eventId === null || !eventIds.has(list.eventId));
}

export function listsOfDay(lists: TaskListWithTasks[], day: Date): TaskListWithTasks[] {
  const start = startOfDay(day).getTime();
  const end = addDays(startOfDay(day), 1).getTime();

  return lists.filter((list) => {
    const due = list.dueAt === null ? null : new Date(list.dueAt).getTime();
    return due !== null && due >= start && due < end;
  });
}

/**
 * Tâches restant à faire dans une liste.
 *
 * Ce qui est coché ne charge plus la journée : c'est ce décompte-là que le
 * calendrier affiche pour dire qu'un jour est chargé.
 */
export function openTaskCount(list: TaskListWithTasks): number {
  return list.tasks.filter((task) => !task.done).length;
}

/**
 * Une liste est cochée quand elle a des tâches et qu'aucune ne reste.
 *
 * Avec des tâches, elle n'a pas d'état propre : cocher la liste coche ses
 * tâches, cocher toutes ses tâches la coche. Sans tâche — « Caler call visio »,
 * un rendez-vous converti en liste —, il n'y a rien à déduire : c'est son
 * propre « fait » (`doneAt`) qui parle, que l'utilisateur coche à la main
 * (demande de Yann, 23 novembre).
 */
export function isListDone(list: TaskListWithTasks): boolean {
  if (list.tasks.length === 0) return list.doneAt !== null;
  return openTaskCount(list) === 0;
}

/** Ce que « Mes listes » peut ne montrer que : le passé, ou ce qui n'a pas de date. */
export type ListPeriod = "past" | "undated";

/**
 * Les listes d'une période.
 *
 * « Passé » : échéance antérieure à aujourd'hui — une liste d'aujourd'hui n'est
 * pas passée, elle est en cours. « Sans date » : aucune échéance.
 */
export function listsInPeriod(
  lists: TaskListWithTasks[],
  period: ListPeriod,
  now: Date,
): TaskListWithTasks[] {
  const today = startOfDay(now).getTime();
  return lists.filter((list) =>
    period === "undated"
      ? list.dueAt === null
      : list.dueAt !== null && new Date(list.dueAt).getTime() < today,
  );
}

/**
 * Écarte les listes passées les plus anciennes, pour n'en garder que `keep`.
 *
 * Reçoit des listes déjà dans l'ordre du temps : le passé est donc au début, et
 * ce sont les plus anciennes, en tête, qui sont écartées. Celles d'aujourd'hui,
 * du futur et sans date restent toutes. `hidden` dit combien sont écartées, pour
 * proposer d'en afficher davantage plutôt que de les faire disparaître.
 */
export function limitPastLists(
  sorted: TaskListWithTasks[],
  now: Date,
  keep: number,
): { lists: TaskListWithTasks[]; hidden: number } {
  const past = listsInPeriod(sorted, "past", now);
  const dropped = new Set(past.slice(0, Math.max(0, past.length - keep)));
  if (dropped.size === 0) return { lists: sorted, hidden: 0 };
  return { lists: sorted.filter((list) => !dropped.has(list)), hidden: dropped.size };
}

/**
 * Les listes dans l'ordre du temps : les échues par date croissante, puis
 * celles sans date à la fin.
 *
 * Une liste sans date n'a pas de place dans une chronologie : elle ne se perd
 * pas pour autant, elle se range après tout ce qui est daté. À date égale, la
 * plus ancienne créée passe d'abord, pour que l'ordre ne change pas d'un
 * chargement à l'autre.
 */
export function listsInTimeOrder(lists: TaskListWithTasks[]): TaskListWithTasks[] {
  return [...lists].sort((a, b) => {
    if (a.dueAt === null && b.dueAt === null) return a.createdAt.localeCompare(b.createdAt);
    if (a.dueAt === null) return 1;
    if (b.dueAt === null) return -1;
    return (
      new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime() ||
      a.createdAt.localeCompare(b.createdAt)
    );
  });
}

/**
 * La liste sur laquelle « Mes listes » s'ouvre : celle d'aujourd'hui ou, à
 * défaut, la prochaine ; si tout est passé, la dernière.
 *
 * Le jour compte, pas l'heure : une liste du matin reste « en cours » tout
 * l'après-midi, c'est ce qu'on cherche en ouvrant l'écran. Les listes sans date
 * sont ignorées — elles n'ont pas de moment. `sorted` est déjà dans l'ordre du
 * temps (`listsInTimeOrder`).
 */
export function currentListId(sorted: TaskListWithTasks[], now: Date): string | null {
  const dated = sorted.filter((list) => list.dueAt !== null);
  if (dated.length === 0) return null;

  const today = startOfDay(now).getTime();
  const current = dated.find((list) => new Date(list.dueAt as string).getTime() >= today);
  return (current ?? dated[dated.length - 1])?.id ?? null;
}

/**
 * Ce que les todolistes d'un jour disent de sa charge : combien de tâches
 * restent, et si tout ce qu'il y avait à faire est fait.
 *
 * `allDone` n'est vrai que s'il y avait des tâches et qu'aucune ne reste : un
 * jour sans tâche n'est pas « fait », il est vide. C'est ce qui permet au
 * calendrier de montrer une liste cochée comme cochée plutôt que de la faire
 * disparaître.
 */
export function dayTaskState(
  lists: TaskListWithTasks[],
  day: Date,
): { open: number; allDone: boolean } {
  const ofDay = listsOfDay(lists, day);
  const open = ofDay.reduce((count, list) => count + openTaskCount(list), 0);
  const total = ofDay.reduce((count, list) => count + list.tasks.length, 0);
  return { open, allDone: total > 0 && open === 0 };
}

/**
 * Ordre d'affichage d'une journée : les plus tôt d'abord.
 *
 * Comparaison de chaînes et non de dates : deux horodatages ISO du même fuseau
 * s'ordonnent déjà lexicographiquement, et l'API les rend tous en UTC.
 */
export function byDueDate(a: TaskListWithTasks, b: TaskListWithTasks): number {
  return (a.dueAt ?? "").localeCompare(b.dueAt ?? "");
}

/**
 * Événements chevauchant `day`.
 *
 * Un événement sans heure de fin est traité comme instantané : il n'apparaît
 * qu'au jour où il commence, sans quoi un rappel de 9h déborderait sur la
 * journée suivante par le seul jeu des comparaisons de bornes.
 */
export function eventsOfDay<T extends CalendarEvent>(events: T[], day: Date): T[] {
  const dayStart = startOfDay(day).getTime();
  const dayEnd = addDays(startOfDay(day), 1).getTime();

  return events.filter((event) => {
    const start = new Date(event.startsAt).getTime();
    const end = event.endsAt ? new Date(event.endsAt).getTime() : start + 1;
    return start < dayEnd && end > dayStart;
  });
}

// ── Placement en colonnes ──────────────────────────────────────────────────

/** Borne haute du placement d'un créneau dans la colonne d'une journée. */
const MINUTES_PER_DAY = 24 * 60;

/** Durée prêtée à un créneau sans heure de fin, pour lui donner une hauteur. */
const IMPLICIT_DURATION_MINUTES = 60;

/**
 * Place verticale d'une pastille de liste dans la grille horaire, en minutes :
 * de quoi lire une ligne (20 px sur une heure de 48 px).
 */
export const LIST_CHIP_MINUTES = 25;

/** Générique : une entrée du calendrier garde ce qu'elle porte en plus (`space`). */
export type PositionedEvent<T extends CalendarEvent = CalendarEvent> = {
  event: T;
  /** Minutes depuis minuit, borné au jour affiché. */
  startMinute: number;
  endMinute: number;
  /** Colonne occupée parmi les créneaux qui se chevauchent. */
  lane: number;
  laneCount: number;
};

export type PositionedList = {
  list: TaskListWithTasks;
  startMinute: number;
  endMinute: number;
  lane: number;
  laneCount: number;
};

type TimeBox<T> = { ref: T; startMinute: number; endMinute: number };
type PositionedBox<T> = TimeBox<T> & { lane: number; laneCount: number };

/**
 * Place des créneaux d'une journée en colonnes.
 *
 * Deux créneaux simultanés se partagent la largeur du jour plutôt que de se
 * masquer l'un l'autre — c'est ce que font le Calendrier iOS, Google Calendar
 * et Fantastical, et sans quoi une journée chargée devient illisible (§4.2).
 *
 * Générique parce que la grille y place aussi bien des rendez-vous que des
 * todolistes échues à heure précise : l'algorithme est le même, seul ce qu'il
 * positionne diffère.
 */
function layoutBoxes<T>(boxes: TimeBox<T>[]): PositionedBox<T>[] {
  const sorted = [...boxes].sort(
    (a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute,
  );

  const positioned: PositionedBox<T>[] = [];
  let cluster: TimeBox<T>[] = [];
  let clusterEnd = -1;

  // Un groupe se ferme dès qu'un créneau commence après la fin de tous les
  // précédents : le partage de largeur ne vaut que dans le groupe, sinon un
  // seul chevauchement du matin rétrécirait toute la journée.
  const flush = () => {
    const laneEnds: number[] = [];
    const assigned = cluster.map((box) => {
      const free = laneEnds.findIndex((end) => end <= box.startMinute);
      const lane = free === -1 ? laneEnds.length : free;
      laneEnds[lane] = box.endMinute;
      return { ...box, lane };
    });

    for (const box of assigned) positioned.push({ ...box, laneCount: laneEnds.length });
    cluster = [];
    clusterEnd = -1;
  };

  for (const box of sorted) {
    if (cluster.length > 0 && box.startMinute >= clusterEnd) flush();
    cluster.push(box);
    clusterEnd = Math.max(clusterEnd, box.endMinute);
  }
  if (cluster.length > 0) flush();

  return positioned;
}

/**
 * Minute de `instant` sur l'horloge murale de `day`, bornée à la journée.
 *
 * Lue sur l'horloge (`getHours`) et non comptée depuis minuit : un jour de
 * changement d'heure dure 23 ou 25 heures, et le compte écoulé plaçait alors
 * un rendez-vous de 10h sur la ligne de 11h — ou de 9h au printemps — tandis
 * que son libellé annonçait bien 10h.
 */
function minuteInDay(instant: number, day: Date): number {
  if (instant <= startOfDay(day).getTime()) return 0;
  if (instant >= addDays(startOfDay(day), 1).getTime()) return MINUTES_PER_DAY;

  const wall = new Date(instant);
  return wall.getHours() * 60 + wall.getMinutes();
}

/** Place les événements horaires d'une journée en colonnes. */
export function layoutDayEvents<T extends CalendarEvent>(
  events: T[],
  day: Date,
): PositionedEvent<T>[] {
  const boxes = events
    .filter((event) => !event.allDay)
    .map((event) => {
      const start = new Date(event.startsAt).getTime();
      const end = event.endsAt
        ? new Date(event.endsAt).getTime()
        : start + IMPLICIT_DURATION_MINUTES * 60_000;
      const startMinute = minuteInDay(start, day);
      return {
        ref: event,
        startMinute,
        // Jamais avant son début : une fin antérieure — donnée incohérente,
        // événement à cheval sur la veille — donnerait une hauteur négative et
        // des colonnes calculées sur un intervalle à l'envers.
        endMinute: Math.max(minuteInDay(end, day), startMinute),
      };
    });

  return layoutBoxes(boxes).map(({ ref, ...box }) => ({ ...box, event: ref }));
}

/**
 * Sépare les todolistes échues d'un jour entre celles qui visent un créneau —
 * à placer dans la grille horaire, comme un rendez-vous — et celles qui visent
 * la journée, réservées au bandeau au-dessus.
 */
export function layoutDayLists(
  lists: TaskListWithTasks[],
  day: Date,
  bounds: DayPartBounds = DEFAULT_DAY_PART_BOUNDS,
): { timed: PositionedList[]; untimed: TaskListWithTasks[] } {
  const untimed: TaskListWithTasks[] = [];
  const starts: { list: TaskListWithTasks; startMinute: number; durationMinutes: number }[] = [];

  for (const list of lists) {
    if (list.dueAt === null || momentOf(list, bounds) === "anytime") {
      untimed.push(list);
      continue;
    }
    const startMinute = minuteInDay(new Date(list.dueAt).getTime(), day);
    const endMinute =
      list.endsAt === null ? startMinute : minuteInDay(new Date(list.endsAt).getTime(), day);
    // Une fin absente ou incohérente (avant le début) vaut l'heure par défaut.
    const durationMinutes =
      endMinute > startMinute ? endMinute - startMinute : IMPLICIT_DURATION_MINUTES;
    starts.push({ list, startMinute, durationMinutes });
  }

  // Les listes à la même heure s'empilent, l'une sous l'autre, au lieu de se
  // partager la largeur : côte à côte, chaque titre était réduit à quelques
  // lettres (Yann, 16 novembre). Une pastille descend juste sous la précédente
  // quand elle la chevaucherait ; l'heure lue sur la pastille reste la vraie.
  //
  // Une liste tient une heure par défaut, comme dans un calendrier classique,
  // ou jusqu'à sa fin quand elle en a une (Yann, 26 novembre). Quand la suivante
  // commence avant, la pastille est raccourcie À L'ÉCRAN jusqu'à ce début, sans
  // jamais passer sous la hauteur d'une pastille : la durée enregistrée, elle,
  // ne change pas.
  starts.sort((a, b) => a.startMinute - b.startMinute);
  let nextFree = 0;
  const timed = starts.map(({ list, startMinute, durationMinutes }, index) => {
    const top = clamp(Math.max(startMinute, nextFree), 0, MINUTES_PER_DAY - LIST_CHIP_MINUTES);
    const natural = Math.min(startMinute + durationMinutes, MINUTES_PER_DAY);
    const next = starts[index + 1]?.startMinute ?? MINUTES_PER_DAY;
    const bottom = Math.max(top + LIST_CHIP_MINUTES, Math.min(natural, next));
    nextFree = bottom;
    return { list, startMinute: top, endMinute: bottom, lane: 0, laneCount: 1 };
  });

  return { timed, untimed };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

// ── Premier créneau libre ──────────────────────────────────────────────────

/** Plage occupée d'une journée, en minutes depuis minuit. */
export type BusyInterval = { from: number; to: number };

/** Durée supposée d'un élément daté sans heure de fin : une heure. */
const DEFAULT_BUSY_MINUTES = 60;

/**
 * Plages occupées d'un jour par les listes et rendez-vous qui ont une heure.
 *
 * Un élément « journée entière » n'occupe aucun créneau : il ne bloque rien.
 * Sans heure de fin, ou avec une fin hors du jour, l'élément tient une heure.
 */
export function busyIntervalsOfDay(
  day: Date,
  lists: readonly Pick<TaskList, "dueAt" | "dueAllDay" | "endsAt">[],
  events: readonly Pick<CalendarEvent, "startsAt" | "endsAt" | "allDay">[],
): BusyInterval[] {
  const intervals: BusyInterval[] = [];
  const add = (startIso: string | null, endIso: string | null | undefined) => {
    if (startIso === null) return;
    const start = new Date(startIso);
    if (!isSameDay(start, day)) return;

    const from = start.getHours() * 60 + start.getMinutes();
    const end = endIso ? new Date(endIso) : null;
    const to =
      end !== null && isSameDay(end, day) && end.getHours() * 60 + end.getMinutes() > from
        ? end.getHours() * 60 + end.getMinutes()
        : from + DEFAULT_BUSY_MINUTES;
    intervals.push({ from, to });
  };

  for (const list of lists) if (list.dueAllDay === false) add(list.dueAt, list.endsAt);
  for (const event of events) if (!event.allDay) add(event.startsAt, event.endsAt);
  return intervals;
}

/**
 * Premier créneau d'une heure pleine libre à partir de `fromMinute`, en
 * minutes depuis minuit (demande de Yann, 23 novembre) : un événement créé sans
 * heure se pose après ce qui est déjà en place, pas à une heure arbitraire.
 *
 * Le dernier départ possible est 22 h, pour que le créneau finisse avant
 * minuit. Tout est pris jusque-là : on retombe sur la première heure pleine
 * demandée, plutôt que de refuser de proposer quoi que ce soit.
 */
export function firstFreeSlot(busy: readonly BusyInterval[], fromMinute: number): number {
  const firstHour = Math.ceil(fromMinute / 60);
  for (let hour = firstHour; hour <= 22; hour += 1) {
    const from = hour * 60;
    const to = from + 60;
    if (!busy.some((interval) => interval.from < to && interval.to > from)) return from;
  }
  return firstHour * 60;
}
