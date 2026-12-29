import { z } from "zod";
import { rruleSchema } from "../calendar/calendar.schema";
import {
  feedbackCategorySchema,
  feedbackPlatformSchema,
  FEEDBACK_CONTENT_MAX_LENGTH,
} from "../feedback/feedback.schema";
import { folderPurposeSchema } from "../folder/folder.schema";
import { memoryContentSchema } from "../memory/memory.schema";
import { calendarDateSchema } from "../shared/search.schema";
import { isoDateTimeSchema, labelSchema, uuidSchema } from "../shared/primitives";
import { taskListKindSchema } from "../task/task.schema";

/**
 * Un titre écrit par le modèle, ramené à la borne des titres plutôt que refusé.
 *
 * Une sous-tâche de 137 caractères faisait échouer la validation de la charge
 * entière : aucune carte, juste un texte qui demandait « Cela te convient ? »
 * (retour de Yann, 27 novembre). Perdre la fin d'un titre coûte moins que perdre
 * la proposition ; la coupe se fait à un mot quand c'est possible.
 */
const modelTitleSchema = z
  .string()
  .trim()
  .min(1)
  .transform((value) => shortenTitle(value))
  .pipe(labelSchema);

const TITLE_MAX_LENGTH = 120;

/**
 * Ligne de liste écrite par le modèle : titre raccourci à 120 caractères, mais le
 * texte entier garde sa place dans la note de la tâche, où « voir plus » le
 * retrouve (Yann, 2 décembre : « soit ranger la suite dans la note de la tâche
 * avec un voir plus »). Raccourci sans plus, la fin d'une ligne dictée se perdait.
 * Une note déjà posée par le modèle l'emporte : elle dit autre chose que le titre.
 */
const modelListItemShape = {
  title: z.string().trim().min(1),
  notes: z.string().trim().max(4_000).nullable().optional().catch(undefined),
};

function fullTextInNotes<Item extends { title: string; notes?: string | null | undefined }>(
  item: Item,
): Item {
  if (item.title.length <= TITLE_MAX_LENGTH) return item;
  return {
    ...item,
    title: shortenTitle(item.title),
    notes: item.notes ?? item.title.slice(0, 4_000),
  };
}

function shortenTitle(value: string): string {
  if (value.length <= TITLE_MAX_LENGTH) return value;
  const cut = value.slice(0, TITLE_MAX_LENGTH - 1);
  const atWord = cut.replace(/\s+\S*$/, "");
  return `${atWord.length >= TITLE_MAX_LENGTH / 2 ? atWord : cut}…`;
}

/** Fréquences RRULE acceptées — le reste est inventé ou hors périmètre V1. */
const RRULE_FREQ = /(?:^|;)FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(?:;|$)/i;

/**
 * Périmètre du canal permanent Jean-Claude (A.10).
 *
 * Chaque capacité est activable indépendamment depuis les paramètres, pour que
 * l'utilisateur garde la main sur ce que l'assistant fait de sa propre initiative.
 * Une capacité désactivée n'est pas seulement masquée dans l'UI : le serveur
 * refuse de produire la suggestion correspondante.
 */
export const assistantScopeSchema = z.object({
  /** Point du matin : la journée écrite dans le canal chaque matin. */
  morningReminders: z.boolean().default(true),
  /**
   * Point de l'après-midi (ce qu'il reste à faire) et point du soir (bilan,
   * programme du soir, aperçu de demain). Désactivés d'office, contrairement au
   * matin : on ne les écrit qu'à qui les a demandés.
   */
  afternoonBrief: z.boolean().default(false),
  eveningBrief: z.boolean().default(false),
  /** Aide au rangement : proposer un dossier, corriger un classement. */
  folderOrganization: z.boolean().default(true),
  /** Suggestions d'évolution de la structure du projet. */
  structureSuggestions: z.boolean().default(true),
  /** Détection proactive de todolistes au fil des conversations (§12.1). */
  proactiveTaskDetection: z.boolean().default(true),
  /** Création d'événements datés à partir d'échéances mentionnées (A.3). */
  proactiveScheduling: z.boolean().default(true),
  /**
   * Retenir ce que l'utilisateur laisse voir de ses goûts et de ses habitudes
   * (« Ce que Jean-Claude sait de moi »). Chaque souvenir reste une proposition
   * qu'il accepte d'un geste (§12.1).
   */
  learnsPreferences: z.boolean().default(true),
  /**
   * Lire l'agenda et les listes de l'utilisateur pour répondre et proposer juste
   * (« qu'est-ce que j'ai cette semaine ? », « où caser ça ? »). Désactivé, rien
   * de cela n'est remis au modèle.
   */
  readsAgenda: z.boolean().default(true),
  /**
   * Régler l'outil à la demande (thème, couleur, rappels…). Chaque réglage reste
   * une proposition que l'utilisateur accepte d'un geste (§12.1) ; désactivé,
   * le serveur n'en propose plus.
   */
  adjustsSettings: z.boolean().default(true),
});

export type AssistantScope = z.infer<typeof assistantScopeSchema>;

/**
 * Nature d'une suggestion proactive (§12.1, A.8).
 *
 * L'assistant *propose*, il n'exécute jamais directement : chaque suggestion
 * est persistée en attente puis acceptée ou ignorée d'un geste par l'utilisateur.
 * C'est la garantie du « suggestif et non intrusif » demandé au §12.1.
 */
export const suggestionKindSchema = z.enum([
  /** « On dirait qu'une liste de tâches se dessine, je te l'organise ? » (§12.1, A.2) */
  "create_task_list",
  /** « J'ajoute le pain et les œufs à ta liste de courses ? » (§12.1, A.2) */
  "add_task_list_items",
  /** « Tu veux qu'on prévoie un créneau ce week-end ? » (A.3) */
  "schedule_task",
  /** « Je range cette conversation dans Santé et Administratif ? » (A.1) */
  "assign_folders",
  /** « Je crée les sous-dossiers IDÉE / TODO / ACHAT / RDV pour ce projet ? » (A.4) */
  "create_project_folders",
  /** « J'ai noté kiné tous les mardis à 18h, je pose le rappel ? » (A.11) */
  "create_recurring_event",
  /** « Je te pose ces deux rendez-vous dans ton agenda ? » (A.3) */
  "create_events",
  /** « Je décale Courses à vendredi ? » (§12.1, A.2) */
  "update_task_list_due_date",
  /** « Je coche le pain et je remplace Légumes par tomates et courgettes ? » (§12.1, A.2) */
  "update_task_list_items",
  /** « On dirait un bug, je le signale ? » — ou une idée, une réclamation (A.10) */
  "report_bug",
  /** « Je retiens que tu préfères courir le matin ? » (second cerveau) */
  "remember",
  /** « Je déplace ton dentiste à jeudi 10h ? » (second cerveau) */
  "update_event",
  /** « Je supprime le rendez-vous du 3 ? » — toujours validé d'un geste (§12.1) */
  "delete_item",
  /** « Je passe l'application en thème sombre ? » (second cerveau) */
  "update_settings",
]);

export type SuggestionKind = z.infer<typeof suggestionKindSchema>;

export const suggestionStatusSchema = z.enum(["pending", "accepted", "dismissed", "expired"]);
export type SuggestionStatus = z.infer<typeof suggestionStatusSchema>;

export const suggestionSchema = z.object({
  id: uuidSchema,
  kind: suggestionKindSchema,
  status: suggestionStatusSchema,
  /** Conversation qui a déclenché la suggestion. */
  conversationId: uuidSchema.nullable(),
  /** Formulation affichée à l'utilisateur, rédigée par l'assistant. */
  message: z.string().min(1).max(500),
  /**
   * Charge utile de l'action à exécuter si l'utilisateur accepte.
   * Sa forme dépend de `kind` — validée côté serveur au moment de l'acceptation
   * plutôt qu'ici, pour que l'ajout d'un nouveau type de suggestion ne casse
   * pas la lecture des suggestions déjà stockées.
   */
  payload: z.record(z.unknown()),
  createdAt: isoDateTimeSchema,
  resolvedAt: isoDateTimeSchema.nullable(),
});

export type Suggestion = z.infer<typeof suggestionSchema>;

/** Dossier proposé par l'assistant, tel qu'il apparaît dans la carte de suggestion. */
const proposedFolderSchema = z.object({
  name: labelSchema,
  purpose: folderPurposeSchema.default("generic"),
});

/**
 * Charge utile d'une suggestion `create_project_folders` (A.4).
 *
 * Deux niveaux, là où l'arborescence en autorise `MAX_FOLDER_DEPTH` : le motif
 * de l'A.4 est un projet et ses rubriques (IDÉE, TODO, ACHAT, PRENDRE RDV), pas
 * une hiérarchie libre. Cette borne est un choix produit, pas une contrainte de
 * schéma — l'utilisateur reste libre d'imbriquer davantage à la main.
 */
export const createProjectFoldersPayloadSchema = z.object({
  folders: z
    .array(
      proposedFolderSchema.extend({
        // `strict()` sur l'enfant : un sous-dossier qui porterait lui-même des
        // enfants fait échouer la validation au lieu d'être silencieusement
        // élagué. Créer moins que ce que la proposition annonce serait pire
        // que de renoncer à la proposition.
        children: z.array(proposedFolderSchema.strict()).max(8).default([]),
      }),
    )
    .min(1)
    .max(8),
});

export type CreateProjectFoldersPayload = z.infer<typeof createProjectFoldersPayloadSchema>;

/**
 * Nouveau dossier proposé par un rangement (A.1).
 *
 * `parentId` en fait un sous-dossier d'un dossier existant plutôt qu'un
 * nouveau dossier à la racine — vérifié comme n'importe quel dossier existant
 * repris dans la proposition (identifiant et nom recopiés de la même ligne)
 * avant d'atteindre ce schéma.
 */
const newFolderSchema = z.object({
  name: labelSchema,
  parentId: uuidSchema.optional(),
});

/**
 * Charge utile d'une suggestion `assign_folders` (A.1).
 *
 * Deux listes et non une : l'assistant peut ranger dans des dossiers qui
 * existent déjà **et** en proposer de nouveaux dans le même geste. Une
 * conversation appartient à plusieurs dossiers à la fois — ce n'est pas une
 * duplication, c'est la même donnée vue de plusieurs endroits (§5.2).
 *
 * Sert aussi bien le premier rangement d'une conversation que la révision
 * d'un rangement déjà fait : dans les deux cas, la charge utile porte
 * l'ensemble complet des dossiers visés, pas un ajout au rangement actuel —
 * un dossier qui n'y figure plus en est retiré.
 */
export const assignFoldersPayloadSchema = z
  .object({
    existingFolderIds: z.array(uuidSchema).max(8).default([]),
    newFolders: z.array(newFolderSchema).max(8).default([]),
  })
  .refine(
    (payload) => payload.existingFolderIds.length + payload.newFolders.length > 0,
    "Un rangement sans dossier n'a rien à appliquer.",
  );

export type AssignFoldersPayload = z.infer<typeof assignFoldersPayloadSchema>;

/**
 * Charge utile d'une suggestion `create_task_list` (§12.1, A.2).
 *
 * Plusieurs listes et non une seule : l'exemple du jardin en produit deux —
 * les achats et les tâches — et les fusionner reviendrait à rendre une liste
 * de courses illisible au milieu du désherbage.
 *
 * `dueAt` date la liste entière, `dueOn` une ligne qui a sa propre date —
 * « le site pour le 12, les groupes pour le 14 » tient dans une seule liste.
 * Les deux retombent sur `null` au lieu de faire échouer la validation — le
 * modèle rend parfois une date inexploitable, « lundi prochain » laissé en
 * clair ou sans fuseau, et perdre la liste entière pour cela coûterait plus
 * cher que de la proposer sans échéance. `dueOn` absent — une proposition
 * enregistrée avant qu'il existe — vaut une ligne sans date.
 */
/**
 * Durée d'un créneau proposée par le modèle, en minutes, ramenée au quart
 * d'heure le plus proche et bornée à 15 min – 12 h : le calendrier se lit par
 * quarts d'heure. Une valeur illisible est ignorée (la durée par défaut,
 * une heure, s'applique) plutôt que d'écarter toute la proposition.
 */
export const DURATION_STEP_MINUTES = 15;
export const durationMinutesSchema = z
  .number()
  .finite()
  .transform((value) =>
    Math.min(
      720,
      Math.max(
        DURATION_STEP_MINUTES,
        Math.round(value / DURATION_STEP_MINUTES) * DURATION_STEP_MINUTES,
      ),
    ),
  )
  .optional()
  .catch(undefined);

/**
 * Lignes qu'une proposition de liste peut porter. Une vraie liste « à faire » dépasse
 * vite 30 lignes (Yann, 29 novembre : 46 tâches d'un coup) ; au-delà de la limite la
 * proposition entière était abandonnée sans un mot, et l'assistant répondait « liste créée ».
 */
export const MAX_PROPOSED_LIST_ITEMS = 100;

/**
 * Listes d'une même proposition. Un message collé d'un bloc se sépare en autant de
 * listes qu'il a de sujets (Yann, 29 novembre : 5 à 6 sujets, plus une liste « Autre »).
 */
export const MAX_PROPOSED_LISTS = 10;

export const createTaskListsPayloadSchema = z.object({
  lists: z
    .array(
      z
        .object({
          title: modelTitleSchema,
          kind: taskListKindSchema,
          dueAt: isoDateTimeSchema.nullable().catch(null).default(null),
          /** Durée du créneau, quand la liste a une heure précise. */
          durationMinutes: durationMinutesSchema,
          // Absent : le serveur range la liste selon la conversation. Un dossier
          // choisi dans la carte avant validation l'emporte ; `null` y dit « aucun ».
          folderId: uuidSchema.nullable().optional(),
          items: z
            .array(
              z
                .object({
                  ...modelListItemShape,
                  dueOn: calendarDateSchema.nullable().catch(null).default(null),
                })
                .transform(fullTextInNotes),
            )
            // Une liste « tâche » peut arriver sans ligne : « pose-moi une tâche demain à 10h :
            // test » donne la liste « test », vide, que l'utilisateur remplit dans la Todo (Yann,
            // 17 décembre : ajouter doit rester très simple). Les achats, eux, restent remplis.
            .max(MAX_PROPOSED_LIST_ITEMS)
            .default([]),
        })
        .refine((list) => list.kind !== "shopping" || list.items.length > 0, {
          message: "Une liste d'achats se propose remplie.",
          path: ["items"],
        }),
    )
    .min(1)
    .max(MAX_PROPOSED_LISTS),
});

export type CreateTaskListsPayload = z.infer<typeof createTaskListsPayloadSchema>;

/**
 * Réponse de l'utilisateur à une proposition (§12.1).
 *
 * `folderSelection` porte les dossiers cochés dans la carte de rangement :
 * une conversation appartient à plusieurs dossiers, et l'utilisateur doit
 * pouvoir n'en retenir qu'une partie sans refuser toute la proposition
 * (§5.2, A.1). Même forme que la charge utile, parce que c'en est un
 * sous-ensemble : le serveur n'applique que ce qui avait été proposé, jamais
 * un dossier venu du client. Absente, la proposition s'applique en entier —
 * le cas des natures qui n'ont rien à cocher.
 *
 * `taskListEdits` porte les listes relues et corrigées avant validation
 * (§13.4.1, #17) : contrairement au rangement, ce n'est pas un sous-ensemble
 * de la proposition — l'utilisateur peut y corriger un titre, pas seulement
 * en écarter une partie. Le même schéma que la proposition initiale suffit à
 * le border : ce n'est ni plus ni moins que ce qu'accepterait la création
 * d'une todoliste ordinaire.
 *
 * `bugReportContext` complète une proposition `report_bug` : `platform` et
 * `screen` ne sont connus que du client, jamais du modèle, contrairement au
 * texte du signalement — comme le contexte technique déjà joint
 * automatiquement à la fenêtre d'avis général (`useFeedbackContext`).
 */
export const resolveSuggestionSchema = z.object({
  action: z.enum(["accept", "dismiss"]),
  folderSelection: assignFoldersPayloadSchema.optional(),
  taskListEdits: createTaskListsPayloadSchema.optional(),
  bugReportContext: z
    .object({
      platform: feedbackPlatformSchema,
      screen: z.string().trim().min(1).max(120),
    })
    .optional(),
});

export type ResolveSuggestion = z.infer<typeof resolveSuggestionSchema>;

/**
 * Charge utile d'une suggestion `add_task_list_items` (§12.1, A.2).
 *
 * Compléter une liste plutôt qu'en ouvrir une seconde : « complète la liste »
 * désigne celle qui existe, et y répondre par une liste homonyme laisserait
 * l'utilisateur avec deux fois le même sujet. La liste est désignée par son
 * identifiant, repris de la consigne — le titre, lui, est déjà dans la phrase
 * que l'assistant adresse à l'utilisateur.
 */
export const addTaskListItemsPayloadSchema = z.object({
  listId: uuidSchema,
  items: z
    .array(z.object(modelListItemShape).transform(fullTextInNotes))
    .min(1)
    .max(MAX_PROPOSED_LIST_ITEMS),
});

export type AddTaskListItemsPayload = z.infer<typeof addTaskListItemsPayloadSchema>;

/**
 * Charge utile d'une suggestion `schedule_task` (A.3).
 *
 * Les listes y sont désignées par leur identifiant : la proposition naît après
 * la création des listes, quand elles existent déjà. Le titre est recopié pour
 * que la carte reste lisible sans avoir à recharger les todolistes.
 */
export const scheduleListsPayloadSchema = z.object({
  lists: z
    .array(
      z.object({
        listId: uuidSchema,
        title: labelSchema,
        dueAt: isoDateTimeSchema,
      }),
    )
    .min(1)
    .max(8),
});

export type ScheduleListsPayload = z.infer<typeof scheduleListsPayloadSchema>;

/**
 * Charge utile d'une suggestion `create_recurring_event` (A.11).
 *
 * Une règle RRULE plutôt qu'une liste de dates : « kiné tous les mardis »
 * n'a pas à être ressaisi. `startsAt` ancre la première occurrence ;
 * `reminderMinutesBefore` est optionnel à la capture — l'acceptation pose
 * 30 min par défaut si le modèle l'omet (A.11). Réservée aux séries : un
 * rendez-vous ponctuel relève de `create_events` (A.3).
 */
/**
 * Textes que le modèle peut choisir pour le bouton qui valide une série : celui
 * qui dit le mieux ce que la carte fait (un rendez-vous, une tâche…). Une liste
 * fermée plutôt qu'un texte libre : le bouton est de l'interface, pas de la
 * conversation.
 */
export const RECURRING_ACCEPT_LABELS = [
  "Poser le rendez-vous",
  "Enregistrer la tâche",
  "Planifier la tâche",
  "Ajouter à mon calendrier",
] as const;

export const createRecurringEventPayloadSchema = z.object({
  title: modelTitleSchema,
  /**
   * Sous-tâches de la série : une tâche répétée porte ses tâches, au lieu d'une
   * seconde proposition de liste sans date qui ne rejoindrait jamais le calendrier.
   */
  items: z.array(modelTitleSchema).max(30).optional().catch(undefined),
  acceptLabel: z.enum(RECURRING_ACCEPT_LABELS).optional().catch(undefined),
  startsAt: isoDateTimeSchema,
  rrule: rruleSchema.refine(
    (value) => RRULE_FREQ.test(value),
    "La récurrence doit porter une fréquence FREQ (DAILY, WEEKLY, MONTHLY ou YEARLY).",
  ),
  reminderMinutesBefore: z.number().int().min(0).max(10_080).optional(),
  durationMinutes: durationMinutesSchema,
});

export type CreateRecurringEventPayload = z.infer<typeof createRecurringEventPayloadSchema>;

/**
 * Charge utile d'une suggestion `create_events` (A.3).
 *
 * Plusieurs rendez-vous ponctuels et non un seul : l'utilisateur en énumère
 * souvent plusieurs dans le même message (« pose-moi ces trois rendez-vous »),
 * et les capturer en un seul appel d'outil évite d'empiler une carte par
 * rendez-vous. Distincte de `create_recurring_event` : chaque entrée est un
 * événement indépendant, sans règle de répétition — `allDay` et `endsAt` sont
 * dérivés à l'acceptation de la présence d'une heure dans `startsAt`, comme
 * pour un rendez-vous récurrent.
 */
export const createEventsPayloadSchema = z.object({
  events: z
    .array(
      z.object({
        title: modelTitleSchema,
        startsAt: isoDateTimeSchema,
        durationMinutes: durationMinutesSchema,
        /** Lieu dit par l'utilisateur (« chez le dentiste, rue Victor Hugo ») ; omis quand il n'en dit pas. */
        location: z.string().trim().min(1).max(200).optional(),
      }),
    )
    .min(1)
    .max(8),
});

export type CreateEventsPayload = z.infer<typeof createEventsPayloadSchema>;

/**
 * Charge utile d'une suggestion `update_task_list_due_date` (§12.1, A.2).
 *
 * `dueAt` seul, sans `null` : contrairement à la création, cet outil ne sert
 * qu'à déplacer une échéance vers une nouvelle date, jamais à l'effacer — un
 * geste distinct, que l'utilisateur fait depuis la fiche de la liste, pas
 * depuis une proposition de l'assistant.
 */
export const updateTaskListDueDatePayloadSchema = z.object({
  listId: uuidSchema,
  dueAt: isoDateTimeSchema,
});

export type UpdateTaskListDueDatePayload = z.infer<typeof updateTaskListDueDatePayloadSchema>;

/**
 * Charge utile d'une suggestion `update_event` : déplacer ou renommer un
 * rendez-vous qui existe déjà.
 *
 * Au moins un des champs à changer : une proposition qui ne change rien n'a
 * rien à demander. `endsAt` accepte `null` pour retirer la fin.
 */
export const updateEventPayloadSchema = z
  .object({
    eventId: uuidSchema,
    title: modelTitleSchema.optional(),
    startsAt: isoDateTimeSchema.optional(),
    endsAt: isoDateTimeSchema.nullable().optional(),
  })
  .refine(
    (payload) =>
      payload.title !== undefined || payload.startsAt !== undefined || payload.endsAt !== undefined,
    "Un rendez-vous à modifier doit changer de titre, de début ou de fin.",
  );

export type UpdateEventPayload = z.infer<typeof updateEventPayloadSchema>;

/**
 * Charge utile d'une suggestion `delete_item` : supprimer un rendez-vous ou
 * une todoliste. Le titre est recopié pour que la carte nomme ce qui part sans
 * relire la base, et pour que l'utilisateur voie ce qu'il valide.
 */
export const deleteItemPayloadSchema = z.object({
  itemType: z.enum(["event", "list"]),
  itemId: uuidSchema,
  title: labelSchema,
  /**
   * Début de l'élément visé, quand le serveur le connaît : le volet « Calendrier – Todo » s'ouvre
   * sur ce jour et montre la tâche à sa place (Yann, 17 décembre).
   */
  at: isoDateTimeSchema.nullable().optional(),
});

export type DeleteItemPayload = z.infer<typeof deleteItemPayloadSchema>;

/**
 * Charge utile d'une suggestion `update_task_list_items` (§12.1, A.2).
 *
 * Cocher, décocher ou renommer des lignes qui existent déjà — le geste que
 * `add_task_list_items` ne couvre pas. Sans lui, « coche le pain » n'avait
 * qu'un outil à sa portée, celui qui crée, et le modèle ouvrait une seconde
 * liste. Chaque ligne est désignée par son identifiant, repris de la consigne.
 *
 * Au moins un des champs `title` / `done` / `remove` : une ligne sans rien à
 * changer n'a pas de proposition à porter.
 *
 * `remove` et `added` modifient la liste en place : « détaille les courses »
 * retire « Légumes » et ajoute les légumes un par un, dans la même carte.
 * Sans eux, le modèle n'avait que la création d'une liste pour exprimer ce
 * geste, et la liste entière était recréée en double. `items` absent — une
 * proposition enregistrée avant `added`, ou qui ne fait qu'ajouter — vaut
 * aucune ligne existante touchée.
 */
export const updateTaskListItemsPayloadSchema = z
  .object({
    listId: uuidSchema,
    items: z
      .array(
        z
          .object({
            taskId: uuidSchema,
            /** Liste de la ligne quand elle n'est pas celle de `listId` : « tout cocher » touche plusieurs listes. */
            listId: uuidSchema.optional(),
            title: modelTitleSchema.optional(),
            done: z.boolean().optional(),
            remove: z.boolean().optional(),
          })
          .refine(
            (item) => item.title !== undefined || item.done !== undefined || item.remove === true,
            "Une ligne à modifier doit au moins changer de titre ou d'état, ou être retirée.",
          ),
      )
      .max(30)
      .default([]),
    added: z
      .array(z.object({ title: modelTitleSchema }))
      .max(30)
      .default([]),
    /**
     * Listes sans tâche à cocher en entier (leur propre case) : « coche tout ce qui était à faire
     * avant maintenant » rend UNE carte, calculée par le serveur (Yann, 17 décembre).
     */
    completions: z
      .array(z.object({ listId: uuidSchema }))
      .max(50)
      .default([]),
  })
  .refine(
    (payload) => payload.items.length + payload.added.length + payload.completions.length > 0,
    "Une modification sans ligne touchée ni ajoutée n'a rien à appliquer.",
  );

export type UpdateTaskListItemsPayload = z.infer<typeof updateTaskListItemsPayloadSchema>;

/**
 * Charge utile d'une suggestion `report_bug` (A.10).
 *
 * Nature et texte à la capture : c'est tout ce que le modèle peut renseigner,
 * à partir de ce que l'utilisateur a décrit. `platform` et `screen`
 * n'arrivent qu'à l'acceptation, via `bugReportContext` — c'est alors
 * l'ensemble qui devient la charge utile stockée, dans la forme qu'attend
 * `createFeedbackSchema`.
 *
 * Le nom `report_bug` date du temps où le canal ne recueillait que les bugs ;
 * il reste, les propositions déjà stockées le portant.
 */
export const reportBugPayloadSchema = z.object({
  /**
   * Bug, idée ou réclamation (`other`). Absente des propositions antérieures
   * à l'ouverture du canal aux idées, et illisible si le modèle en invente
   * une : c'est alors un bug, plutôt que de perdre un retour que
   * l'utilisateur relira de toute façon avant de l'envoyer.
   */
  category: feedbackCategorySchema.catch("bug"),
  content: z.string().trim().min(1).max(FEEDBACK_CONTENT_MAX_LENGTH),
});

export type ReportBugPayload = z.infer<typeof reportBugPayloadSchema>;

/**
 * Charge utile d'une suggestion `remember` : ce que Jean-Claude retiendrait.
 *
 * Une phrase courte, à la troisième personne (« Préfère courir le matin »), que
 * l'utilisateur relit avant d'accepter et retrouve dans « Ce que Jean-Claude
 * sait de moi ».
 */
export const rememberPayloadSchema = z.object({
  content: memoryContentSchema,
});

export type RememberPayload = z.infer<typeof rememberPayloadSchema>;
