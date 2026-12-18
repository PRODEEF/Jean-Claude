import { z } from "zod";
import { rruleSchema } from "../calendar/calendar.schema";
import { calendarDateSchema } from "../shared/search.schema";
import { hexColorSchema, isoDateTimeSchema, labelSchema, uuidSchema } from "../shared/primitives";

/** Lieu d'un rendez-vous : texte libre, rogné, 200 caractères au plus (`task_lists_location_length`). */
const locationSchema = z.string().trim().max(200);

/**
 * Nature d'une liste (§12.1).
 *
 * L'exemple du jardin le montre : une même conversation produit deux listes
 * de natures différentes — une liste d'achats et une liste de tâches. Elles
 * doivent rester distinctes plutôt que fusionnées dans une todoliste unique.
 */
export const taskListKindSchema = z.enum(["todo", "shopping"]);
export type TaskListKind = z.infer<typeof taskListKindSchema>;

/**
 * Profondeur maximale d'une todoliste : une tâche, et ses sous-tâches.
 *
 * Deux niveaux, comme Things 3 et Todoist (§4.2). Au-delà, une todoliste
 * devient un plan de projet, ce que le §13.4.4 écarte explicitement.
 */
export const MAX_TASK_DEPTH = 1;

/** Lignes vides de suite qu'on peut laisser devant une tâche. */
export const MAX_TASK_GAP = 10;

export const taskListSchema = z.object({
  id: uuidSchema,
  title: labelSchema,
  kind: taskListKindSchema,
  /**
   * Échéance de la liste entière.
   *
   * « Les courses avant samedi » date la liste, pas le paquet de farine. Une
   * ligne qui a sa propre date la porte elle-même (`Task.dueOn`).
   */
  dueAt: isoDateTimeSchema.nullable(),
  /**
   * L'échéance vise-t-elle la journée, ou un créneau ?
   *
   * Enregistré plutôt que redéduit de l'heure de `dueAt`. La règle « minuit
   * pile vaut dans la journée » suppose de savoir dans quelle horloge on lit
   * cette heure, et l'API comme les quatre plateformes n'ont pas la même : le
   * serveur date dans le fuseau du profil, l'appareil dans le sien. Hors
   * d'Europe/Paris, « samedi sans heure » redevenait « samedi à 2h ».
   *
   * `null` quand la liste n'a pas d'échéance — les deux champs vont ensemble,
   * et la base le vérifie (`task_lists_due_all_day_pairing`).
   */
  dueAllDay: z.boolean().nullable(),
  /**
   * Fin du créneau, quand la liste tient lieu de rendez-vous : `dueAt` en est le
   * début. `null` pour une échéance sans durée (fusion rendez-vous / todo).
   */
  endsAt: isoDateTimeSchema.nullable(),
  /** Répétition au format RRULE, comme `calendar_events` ; `null` pour une liste ponctuelle. */
  rrule: rruleSchema.nullable(),
  /** Rappel avant chaque occurrence, en minutes (A.11) ; `null` sans rappel. */
  reminderMinutesBefore: z.number().int().min(0).max(10_080).nullable(),
  /** « Fait » propre à la liste : une liste sans tâche n'a rien dont le déduire. */
  doneAt: isoDateTimeSchema.nullable(),
  /** Texte libre, repris des rendez-vous. */
  notes: z.string().max(4_000).nullable(),
  /** Lieu du rendez-vous, en texte libre (demande de Yann, 18 novembre) ; `null` sans lieu. */
  location: locationSchema.nullable().optional(),
  /**
   * Couleur choisie par l'utilisateur (`#RRGGBB`) ; `null` = « Par défaut »,
   * l'apparence habituelle de la liste (demande de Yann, 3 décembre).
   */
  color: hexColorSchema.nullable().optional(),
  /** Créneau posé dans l'agenda pour cette liste, le cas échéant (A.3, A.8). */
  eventId: uuidSchema.nullable(),
  /**
   * Rendez-vous dont cette liste est la conversion (fusion rendez-vous / todo).
   * Le calendrier s'en sert pour ne montrer qu'une fois un rendez-vous encore en
   * base : par sa liste, pas par l'original.
   */
  sourceEventId: uuidSchema.nullable().optional(),
  /** Conversation d'origine, quand la liste vient d'une conversion (A.2). */
  conversationId: uuidSchema.nullable(),
  /** Dossier thématique de rattachement — la liste y reste visible (A.2). */
  folderId: uuidSchema.nullable(),
  createdByAssistant: z.boolean(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export type TaskList = z.infer<typeof taskListSchema>;

export const taskSchema = z.object({
  id: uuidSchema,
  listId: uuidSchema,
  title: labelSchema,
  notes: z.string().max(4_000).nullable(),
  done: z.boolean(),
  completedAt: isoDateTimeSchema.nullable(),
  /** Tâche dont celle-ci est une sous-tâche. `null` au premier niveau. */
  parentId: uuidSchema.nullable(),
  /**
   * Jour où la tâche est due, indépendamment de l'échéance de sa liste.
   *
   * « Le site pour le 12, les groupes pour le 14 » : des lignes d'une même
   * liste qui n'ont pas la même date. Sans elle, le modèle recopiait la liste
   * une seconde fois pour écrire les dates dans les titres. Un jour et non un
   * instant — voir `calendarDateSchema`.
   */
  dueOn: calendarDateSchema.nullable(),
  position: z.number().int().nonnegative(),
  /**
   * Lignes vides posées à la main devant cette tâche.
   *
   * Un espace n'est pas une tâche : il ne se compte pas, ne se coche pas, et
   * déplacer ou cocher une voisine ne le touche pas. Il voyage avec la tâche
   * qui le suit.
   */
  gapBefore: z.number().int().min(0).max(MAX_TASK_GAP),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export type Task = z.infer<typeof taskSchema>;

export const createTaskSchema = z.object({
  title: labelSchema,
  notes: z.string().max(4_000).nullable().optional(),
  parentId: uuidSchema.nullable().optional(),
  dueOn: calendarDateSchema.nullable().optional(),
});

export type CreateTask = z.infer<typeof createTaskSchema>;

export const updateTaskSchema = createTaskSchema.partial().extend({
  done: z.boolean().optional(),
  position: z.number().int().nonnegative().optional(),
});

export type UpdateTask = z.infer<typeof updateTaskSchema>;

/**
 * Contenu complet d'une liste, tel que l'éditeur l'envoie (§13.4.1).
 *
 * L'éditeur se tient comme une zone de texte : une ligne vaut une tâche, et
 * l'indentation vaut la filiation. Il envoie donc l'état entier plutôt qu'un
 * geste à la fois — insérer une ligne au milieu décale toutes les suivantes,
 * ce qu'une suite d'appels unitaires ne saurait rendre sans laisser la liste
 * dans un état intermédiaire incohérent.
 *
 * `depth` et non `parentId` : c'est ce que l'éditeur manipule, et le serveur
 * en déduit la filiation à partir de la ligne de premier niveau qui précède.
 * L'`id` est absent des lignes qui viennent d'être tapées.
 *
 * `dueOn` ne concerne que ces lignes nouvelles, quand on les écrit depuis un
 * jour qui n'est pas l'échéance de la liste — sans lui, elles rejoindraient
 * cette échéance et disparaîtraient de l'endroit où on les a tapées. Une
 * ligne déjà enregistrée le garde, le serveur ne relit pas ce champ.
 */
export const replaceTasksSchema = z.object({
  items: z
    .array(
      z.object({
        id: uuidSchema.optional(),
        title: labelSchema,
        depth: z.number().int().min(0).max(MAX_TASK_DEPTH),
        dueOn: calendarDateSchema.nullable().optional(),
        /** Absent, la ligne garde les espaces qu'elle avait. */
        gapBefore: z.number().int().min(0).max(MAX_TASK_GAP).optional(),
      }),
    )
    .max(200),
});

export type ReplaceTasks = z.infer<typeof replaceTasksSchema>;

/**
 * Une liste et ses tâches.
 *
 * `occurrenceAt` n'existe que sur la copie d'une liste qui se répète (voir
 * `projectOccurrences`) : le début, tel que la série le calcule, de la date que
 * cette copie représente. C'est la clé d'une date — celle qu'attend le serveur
 * pour agir sur cette date seulement.
 */
export type TaskListWithTasks = TaskList & { tasks: Task[]; occurrenceAt?: string };

/**
 * Création d'une liste.
 *
 * `folderId` est facultatif et le restera : l'utilisateur ne choisit jamais où
 * ranger au moment où il crée (§13.4.1). Le champ n'est renseigné que lorsque
 * la liste naît depuis un dossier, où le rangement est déjà exprimé.
 *
 * `dueAt`, lui, est bien de la saisie initiale : une liste ouverte depuis le
 * calendrier naît sur le jour affiché, et l'assistant date la liste qu'il
 * propose quand la conversation dit quand.
 *
 * `dueAllDay` accompagne `dueAt` sans être obligatoire : un appelant qui
 * connaît l'intention de saisie la dit — le formulaire sait si l'utilisateur a
 * tapé une heure — et le serveur la déduit de l'heure murale du profil pour
 * les autres, l'assistant au premier chef.
 */
export const createTaskListSchema = z.object({
  title: labelSchema,
  kind: taskListKindSchema.default("todo"),
  folderId: uuidSchema.nullable().optional(),
  dueAt: isoDateTimeSchema.nullable().optional(),
  dueAllDay: z.boolean().optional(),
  endsAt: isoDateTimeSchema.nullable().optional(),
  rrule: rruleSchema.nullable().optional(),
  reminderMinutesBefore: z.number().int().min(0).max(10_080).nullable().optional(),
  notes: z.string().max(4_000).nullable().optional(),
  location: locationSchema.nullable().optional(),
  color: hexColorSchema.nullable().optional(),
});

export type CreateTaskList = z.infer<typeof createTaskListSchema>;

/**
 * Modification d'une liste.
 *
 * `done` ne vaut que pour une liste sans tâche, qui n'a rien dont déduire son
 * « fait » (`doneAt`) : l'utilisateur la coche à la main. Une liste qui a des
 * tâches se lit dans ses tâches, et ce champ n'y change rien d'affiché.
 */
export const updateTaskListSchema = createTaskListSchema
  .partial()
  .extend({ done: z.boolean().optional() });

export type UpdateTaskList = z.infer<typeof updateTaskListSchema>;

/**
 * Une occurrence d'une liste, telle que la vue la lit.
 *
 * `occurrenceAt` est la clé : le début que la série calcule, qui ne change
 * jamais même si l'occurrence est déplacée (`startsAt` dit alors où elle est
 * vraiment). Une liste ponctuelle n'a qu'une occurrence, à son échéance.
 */
export const listOccurrenceSchema = z.object({
  listId: uuidSchema,
  occurrenceAt: isoDateTimeSchema,
  startsAt: isoDateTimeSchema,
  endsAt: isoDateTimeSchema.nullable(),
  allDay: z.boolean(),
  doneAt: isoDateTimeSchema.nullable(),
  /**
   * Les sous-tâches cochées à CETTE date (série seulement). Les tâches sont celles de la
   * série, mais chaque date a ses propres cases : cocher celle du lundi ne coche pas le
   * lundi suivant.
   */
  doneTaskIds: z.array(uuidSchema),
});

export type ListOccurrence = z.infer<typeof listOccurrenceSchema>;

/**
 * Ce qu'on peut faire à UNE date d'une série : la cocher, la déplacer, la
 * supprimer. Un champ absent laisse l'état de cette date intact.
 */
export const setOccurrenceSchema = z.object({
  occurrenceAt: isoDateTimeSchema,
  done: z.boolean().optional(),
  movedTo: isoDateTimeSchema.nullable().optional(),
  cancelled: z.boolean().optional(),
  /** Les sous-tâches cochées à cette date, en entier : la liste remplace celle d'avant. */
  doneTaskIds: z.array(uuidSchema).max(500).optional(),
});

export type SetOccurrence = z.infer<typeof setOccurrenceSchema>;
