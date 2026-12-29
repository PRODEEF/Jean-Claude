import { ASSISTANT_MODELS, RECURRING_ACCEPT_LABELS, type AssistantScope } from "@jc/domain";
import type { LlmTool } from "./llm.port.js";

/**
 * Outils exposés au modèle pour produire des suggestions structurées (§12.1).
 *
 * Le modèle n'exécute jamais ces actions : un appel d'outil devient une
 * suggestion en attente, que l'utilisateur accepte ou ignore d'un geste.
 * Le nommage et les descriptions sont rédigés en français car ils sont lus
 * par le modèle au même titre que le prompt.
 */
export const SUGGEST_TASK_LIST: LlmTool = {
  name: "suggest_task_list",
  description:
    "À appeler quand la conversation fait émerger une ou plusieurs listes actionnables. " +
    "Créer une entrée par liste distincte : une conversation sur des travaux de jardin " +
    "produit typiquement une liste d'achats ET une liste de tâches, qui ne doivent pas " +
    "être fusionnées. Une même ligne ne figure jamais dans deux listes : des dates " +
    "différentes selon les lignes se portent sur chaque ligne avec `dueOn`, dans une " +
    "seule liste — jamais dans une seconde liste qui répéterait les lignes avec leur " +
    "date dans le titre. " +
    "Jamais pour une liste déjà créée : la modifier avec `suggest_update_task_items`, " +
    "même quand l'utilisateur demande de recommencer. Seule exception : tant que la " +
    "proposition de listes attend sa réponse, une correction demandée par l'utilisateur " +
    "se fait en rappelant cet outil avec la version corrigée complète — elle remplace " +
    "la carte en attente. Un long texte collé qui mêle des sujets nettement distincts " +
    "(Planche, Pêche, Appart', Achats…) se sépare en une liste par sujet, nommée d'après " +
    "le sujet, et une liste « Autre » pour le reste ; les listes d'un même jour reçoivent " +
    "chacune sa `durationMinutes`.",
  inputSchema: {
    type: "object",
    properties: {
      message: {
        type: "string",
        description:
          "Proposition adressée à l'utilisateur, à la première personne et sous forme " +
          "de question — ex. « On dirait qu'une liste d'achats et une liste de tâches " +
          "se dessinent pour le jardin, je te les organise ? ». Ne jamais présenter " +
          "les listes comme déjà créées. 500 caractères maximum.",
      },
      lists: {
        type: "array",
        items: {
          type: "object",
          properties: {
            title: {
              type: "string",
              description:
                "Titre court du sujet de la liste, sans date ni moment de la journée — " +
                "« Courses », pas « Courses samedi matin » : le jour va dans `dueAt`, le " +
                "moment dans `dueTime`.",
            },
            kind: {
              type: "string",
              enum: ["todo", "shopping"],
              description: "todo = tâches à faire, shopping = achats à prévoir",
            },
            dueAt: {
              type: "string",
              description:
                "Échéance ISO 8601 de la liste entière si la conversation en mentionne " +
                "une ou la rend déductible (« lundi prochain », « avant le week-end »), " +
                "y compris quand elle a été dite plus tôt dans l'échange, avant le contenu " +
                "de la liste — sinon omettre. La date vaut pour toute la liste : « les courses avant " +
                "samedi » date la liste, pas la farine. Quand chaque ligne a sa propre " +
                "date (« le site pour le 12, les groupes pour le 14 »), omettre `dueAt` " +
                "et dater les lignes avec `dueOn`. " +
                "Viser minuit pour l'heure, qu'une heure précise ait été donnée ou non — " +
                "elle se règle séparément avec `dueTime`, jamais ici.",
            },
            durationMinutes: {
              type: "number",
              description:
                "Durée du créneau en minutes, au quart d'heure (15, 30, 45, 60, 90…), " +
                "estimée d'après la nature de la chose — appel ou rendez-vous court 30, " +
                "rendez-vous ordinaire 60, séance de sport 60 à 90, courses 45 à 60, " +
                "tâche rapide 15 — ou donnée par l'utilisateur. Omettre si la liste n'a " +
                "pas d'heure précise.",
            },
            dueAtText: {
              type: "string",
              description:
                "Si `dueAt` est renseigné à partir d'une expression relative (« lundi » " +
                "« vendredi prochain », « dans deux semaines », « demain », « ce week-end », " +
                "« avant le week-end »), recopier cette expression telle quelle — quelques " +
                "mots, pas la phrase entière, et sans l'heure ni le moment qui peuvent " +
                "l'accompagner (« samedi à 10h », « samedi matin » → « samedi »). Le serveur la relit pour fiabiliser le " +
                "calcul de date, qu'un modèle de langage fait parfois mal (confondre le " +
                "jour de cette semaine avec celui de la prochaine). Omettre si l'échéance " +
                "vient d'une date absolue (« le 15 septembre »).",
            },
            dueTime: {
              type: "string",
              description:
                "Heure de l'échéance, au format HH:mm (24 h). Une heure donnée par " +
                "l'utilisateur — « 10:00 » pour « à 10h », « 14:30 » pour « à 14h30 » — ou " +
                "un moment de la journée : « 10:00 » pour le matin, « 16:00 » pour " +
                "l'après-midi, « 20:00 » pour le soir. Omettre quand la conversation ne " +
                "dit ni l'un ni l'autre, y compris quand `dueAt` en calcule une par " +
                "convention. Sans elle, la liste reste « dans la journée », sans créneau " +
                "réservé.",
            },
            items: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  title: {
                    type: "string",
                    description:
                      "Un article à acheter ou une tâche, sans sa date — elle va dans `dueOn`. " +
                      "120 caractères au plus : le détail va dans le texte du message.",
                  },
                  dueOn: {
                    type: "string",
                    description:
                      "Jour où cette ligne est due, au format AAAA-MM-JJ, quand la " +
                      "conversation lui en donne un qui lui est propre. Omettre sinon, et " +
                      "omettre aussi quand la date vaut pour toute la liste (`dueAt`).",
                  },
                  dueOnText: {
                    type: "string",
                    description:
                      "Si `dueOn` vient d'une expression relative (« vendredi », " +
                      "« demain », « dans deux semaines »), la recopier telle quelle, en " +
                      "quelques mots : le serveur la relit pour fiabiliser le calcul, comme " +
                      "`dueAtText`. Omettre pour une date absolue (« le 12 septembre »).",
                  },
                },
                required: ["title"],
              },
              // Une liste « tâche » peut n'avoir que son titre (`createTaskListsPayloadSchema`) ;
              // une liste d'achats se propose remplie.
              description:
                "Lignes de la liste, une par article. Un plat ou une recette " +
                "(« de quoi faire des lasagnes ») se décline en ses ingrédients, une ligne " +
                "chacun. Une tâche énoncée (« devoirs de maths ») se reprend telle quelle. " +
                "Omettre quand l'utilisateur ne donne qu'un titre (« pose-moi une tâche demain " +
                "à 10h : test ») : la liste est proposée vide, il la remplit ensuite. Une liste " +
                "d'ACHATS sans contenu (« des légumes ») ne se devine pas : n'appelle pas " +
                "l'outil et demande d'abord ce qu'il faut y mettre.",
            },
          },
          required: ["title", "kind"],
        },
        minItems: 1,
        maxItems: 10,
      },
    },
    required: ["message", "lists"],
  },
};

/**
 * Compléter une liste qui existe déjà (§12.1, A.2).
 *
 * Distinct de `suggest_task_list` parce que le geste est différent : l'un ouvre
 * un sujet, l'autre y ajoute. Sans lui, « complète la liste » n'avait qu'un
 * outil à sa portée — celui qui crée — et le modèle reproposait indéfiniment
 * une liste homonyme, faute de pouvoir faire ce qu'on lui demandait.
 */
export const SUGGEST_TASK_LIST_ITEMS: LlmTool = {
  name: "suggest_task_list_items",
  description:
    "À appeler pour ajouter des lignes à une todoliste qui existe déjà : quand " +
    "l'utilisateur demande de la compléter, de l'enrichir, d'y ajouter quelque chose, " +
    "ou quand la conversation fait apparaître de nouvelles lignes pour elle. " +
    "Les listes existantes sont données dans la consigne avec leur identifiant et " +
    "leur contenu : ne jamais créer une seconde liste pour un sujet que l'une d'elles " +
    "couvre déjà, et ne proposer que des lignes qui n'y figurent pas.",
  inputSchema: {
    type: "object",
    properties: {
      message: {
        type: "string",
        description:
          "Proposition adressée à l'utilisateur, à la première personne et sous forme " +
          "de question, nommant la liste concernée — ex. « J'ajoute le pain, le lait " +
          "et les œufs à Courses de samedi ? ». Ne jamais présenter l'ajout comme " +
          "déjà fait. 500 caractères maximum.",
      },
      listId: {
        type: "string",
        description:
          "Identifiant de la liste à compléter, recopié caractère pour caractère " +
          "depuis la consigne. Un identifiant reconstitué de mémoire ou remplacé par " +
          "le titre de la liste fait perdre la proposition.",
      },
      items: {
        type: "array",
        minItems: 1,
        maxItems: 100,
        items: {
          type: "object",
          properties: { title: { type: "string" } },
          required: ["title"],
        },
      },
    },
    required: ["message", "listId", "items"],
  },
};

/**
 * Décaler l'échéance d'une liste qui existe déjà (§12.1, A.2).
 *
 * Distinct de `suggest_task_list_items` : l'un ajoute des lignes, celui-ci
 * déplace la date de la liste entière. Jamais de propre initiative — seule la
 * demande explicite de l'utilisateur (« décale-la à... », « avance-la de... »,
 * « il me la faut plutôt pour... ») déclenche cet outil.
 */
export const SUGGEST_TASK_LIST_DUE_DATE: LlmTool = {
  name: "suggest_task_list_due_date",
  description:
    "À appeler uniquement quand l'utilisateur demande explicitement de reporter, " +
    "avancer ou fixer l'échéance d'une todoliste qui existe déjà. Jamais de ta propre " +
    "initiative : contrairement à `suggest_task_list`, ce n'est pas une détection " +
    "proactive. " +
    "Les listes existantes sont données dans la consigne avec leur identifiant et leur " +
    "échéance actuelle : recopie l'identifiant caractère pour caractère, jamais " +
    "reconstitué de mémoire ni remplacé par le titre de la liste. " +
    "La nouvelle échéance doit toujours tomber aujourd'hui ou après : une todoliste ne " +
    "se reprogramme jamais dans le passé.",
  inputSchema: {
    type: "object",
    properties: {
      message: {
        type: "string",
        description:
          "Proposition adressée à l'utilisateur, à la première personne et sous forme " +
          "de question, nommant la liste et sa nouvelle échéance — ex. « Je décale " +
          "Courses à vendredi ? ». Ne jamais présenter le changement comme déjà fait. " +
          "500 caractères maximum.",
      },
      listId: {
        type: "string",
        description:
          "Identifiant de la liste à reprogrammer, recopié caractère pour caractère " +
          "depuis la consigne.",
      },
      dueAt: {
        type: "string",
        description:
          "Nouvelle échéance ISO 8601 de la liste entière. Viser minuit pour l'heure, " +
          "qu'une heure précise ait été donnée ou non — comme pour la création d'une " +
          "liste, elle se règle séparément avec `dueTime`, jamais ici.",
      },
      dueAtText: {
        type: "string",
        description:
          "Si `dueAt` est calculé à partir d'une expression relative au jour même " +
          "(« demain », « vendredi », « dans une semaine », « ce week-end »), recopier " +
          "cette expression telle quelle, sans l'heure qui peut l'accompagner (« vendredi " +
          "à 10h » → « vendredi ») : le serveur la relit pour fiabiliser le calcul. " +
          "Omettre pour une expression relative à l'échéance actuelle de la liste " +
          "(« décale-la de 3 jours ») ou une date absolue (« le 15 septembre »).",
      },
      dueTime: {
        type: "string",
        description:
          "Heure précise de la nouvelle échéance, au format HH:mm (24 h) — comme pour " +
          "la création d'une liste. Uniquement si l'utilisateur en donne une " +
          "explicitement dans cette demande de reprogrammation, y compris pour redonner " +
          "l'heure que la liste portait déjà si elle doit rester la même. Omise, la " +
          "nouvelle échéance revient à minuit même si l'ancienne portait une heure.",
      },
    },
    required: ["message", "listId", "dueAt"],
  },
};

/**
 * Modifier les lignes d'une liste qui existe déjà (§12.1, A.2) : cocher,
 * décocher, renommer, retirer, remplacer une ligne par plusieurs.
 *
 * Distinct de `suggest_task_list_items` (qui ne fait qu'ajouter) et de
 * `suggest_task_list` (qui ouvre une liste). Sans lui, « coche le pain » ou
 * « détaille les courses » n'avaient qu'un outil à leur portée — celui qui
 * crée — et le modèle reproduisait la liste en double.
 */
export const SUGGEST_UPDATE_TASK_ITEMS: LlmTool = {
  name: "suggest_update_task_items",
  description:
    "À appeler pour modifier une todoliste qui existe déjà : cocher ou décocher une " +
    "tâche, en changer le titre, retirer une ligne, ou la remplacer par plusieurs. " +
    "« Détaille les courses » retire « Légumes » (`remove`) et ajoute « Tomates », " +
    "« Courgettes »… (`added`) dans le même appel — l'autre liste n'est pas touchée. " +
    "Les listes et leurs lignes sont données dans la consigne avec leurs identifiants : " +
    "recopie-les caractère pour caractère. N'ouvre jamais une seconde liste pour " +
    "modifier celle-ci, même si l'utilisateur demande de recommencer, et n'appelle pas " +
    "`suggest_task_list_items` pour renommer ou remplacer.",
  inputSchema: {
    type: "object",
    properties: {
      message: {
        type: "string",
        description:
          "Proposition adressée à l'utilisateur, à la première personne et sous forme " +
          "de question, nommant ce qui change — ex. « Je coche le pain et je remplace " +
          "Légumes par tomates et courgettes ? ». Ne jamais présenter le changement " +
          "comme déjà fait. 500 caractères maximum.",
      },
      listId: {
        type: "string",
        description:
          "Identifiant de la liste, recopié caractère pour caractère depuis la consigne.",
      },
      added: {
        type: "array",
        maxItems: 30,
        description:
          "Lignes nouvelles à ajouter à la liste, une par article ou par tâche — " +
          "notamment celles qui remplacent une ligne retirée.",
        items: {
          type: "object",
          properties: { title: { type: "string" } },
          required: ["title"],
        },
      },
      items: {
        type: "array",
        maxItems: 30,
        description: "Lignes existantes à modifier ou à retirer.",
        items: {
          type: "object",
          properties: {
            taskId: {
              type: "string",
              description:
                "Identifiant de la ligne, recopié caractère pour caractère depuis la consigne.",
            },
            currentTitle: {
              type: "string",
              description:
                "Titre actuel de la ligne, recopié de la même ligne de la consigne que son " +
                "identifiant — le serveur écarte ou corrige la ligne si les deux ne se " +
                "correspondent pas.",
            },
            title: {
              type: "string",
              description: "Nouveau titre, uniquement si on le change.",
            },
            done: {
              type: "boolean",
              description:
                "true pour cocher, false pour décocher. Omettre si l'état ne change pas.",
            },
            remove: {
              type: "boolean",
              description:
                "true pour retirer la ligne de la liste — notamment quand elle est " +
                "remplacée par des lignes plus détaillées dans `added`.",
            },
          },
          required: ["taskId", "currentTitle"],
        },
      },
    },
    required: ["message", "listId"],
  },
};

export const SUGGEST_FOLDERS: LlmTool = {
  name: "suggest_folders",
  description:
    "À appeler dès que l'échange en dit assez sur le sujet de la conversation pour " +
    "savoir où la ranger. Ne pas attendre qu'on le demande. " +
    "Sert aussi à revoir le rangement d'une conversation déjà classée — mais seulement " +
    "si l'utilisateur le demande explicitement (« déplace-la », « range-la plutôt dans... », " +
    "« ajoute-la aussi à... », « crée un sous-dossier... ») : ne jamais reproposer de " +
    "toi-même un rangement déjà fait, la consigne indique lequel. Cet appel remplace alors " +
    "ce rangement en entier — reprendre les dossiers à garder en plus de ceux à changer, un " +
    "dossier actuel absent de l'appel en est retiré. " +
    "Ne retenir que les dossiers dont la conversation traite réellement. Elle peut en " +
    "relever de plusieurs à la fois (une conversation sur la mutuelle relève à la fois de " +
    "« Santé » et de « Administratif > Assurances »), mais un dossier seulement voisin du " +
    "sujet n'en fait pas partie : dans le doute, ne pas le proposer. " +
    "Réutiliser en priorité les dossiers existants listés dans la consigne, en recopiant " +
    "identifiant et nom caractère pour caractère depuis la même ligne — le serveur écarte " +
    "la ligne dont les deux ne se correspondent pas, et un identifiant reconstitué de " +
    "mémoire range la conversation dans un dossier qui n'a rien à voir. " +
    "N'en proposer un nouveau que si aucun ne convient, et remplir au moins l'une des deux " +
    "listes : une proposition sans aucun dossier n'a rien à ranger. Un nouveau dossier peut " +
    "lui-même naître comme sous-dossier d'un dossier existant plutôt qu'à la racine, mais " +
    "seulement si celui-ci est un vrai thème parent du sujet — comme « Assurances » sous " +
    "« Administratif ». Ce lien s'apprécie uniquement au sujet, jamais au nombre de dossiers " +
    "disponibles : si l'utilisateur n'a qu'un seul dossier « Courses » et qu'on lui range un " +
    "CV, ce dossier n'en devient pas pour autant le thème parent — le nouveau dossier " +
    "(« Candidatures », par exemple) naît alors à la racine, sans `parent`, et « Courses » " +
    "ne figure dans aucune des deux listes. " +
    "S'aligner sur la façon dont l'utilisateur nomme déjà ses dossiers plutôt que d'imposer " +
    "une nomenclature standard.",
  inputSchema: {
    type: "object",
    properties: {
      message: {
        type: "string",
        description:
          "Proposition adressée à l'utilisateur, à la première personne et sous forme " +
          "de question — ex. « Je range ça dans Santé et j'ouvre un dossier Assurances ? ». " +
          "Pour la révision d'un rangement déjà fait, formuler le changement — ex. « Je la " +
          "range plutôt dans Documents ? » ou « Je te crée le sous-dossier Documents et je " +
          "l'y range ? ». Les dossiers sont proposés ensemble et non comme un choix exclusif : " +
          "l'utilisateur décoche ceux qu'il ne retient pas. Écrire « dans X et Y ? », jamais " +
          "« dans X ou Y ? ». Ne jamais présenter le rangement comme déjà fait. 500 caractères " +
          "maximum.",
      },
      existingFolders: {
        type: "array",
        description:
          "Dossiers existants où ranger la conversation, un objet par dossier, repris " +
          "d'une seule et même ligne de la consigne.",
        maxItems: 8,
        items: {
          type: "object",
          properties: {
            id: {
              type: "string",
              description: "Identifiant du dossier, recopié caractère pour caractère.",
            },
            name: {
              type: "string",
              description:
                "Nom du dossier tel qu'il figure sur cette ligne, sans le chemin de ses " +
                "parents — « Assurances », pas « Administratif > Assurances ».",
            },
          },
          required: ["id", "name"],
        },
      },
      newFolders: {
        type: "array",
        description: "Dossiers à créer, quand aucun dossier existant ne convient.",
        maxItems: 8,
        items: {
          type: "object",
          properties: {
            name: { type: "string", description: "Nom du nouveau dossier." },
            parent: {
              type: "object",
              description:
                "Dossier existant sous lequel créer celui-ci, pour en faire un sous-dossier. " +
                "Omettre pour un dossier à la racine.",
              properties: {
                id: {
                  type: "string",
                  description: "Identifiant du dossier parent, recopié caractère pour caractère.",
                },
                name: {
                  type: "string",
                  description: "Nom du dossier parent tel qu'il figure sur cette ligne.",
                },
              },
              required: ["id", "name"],
            },
          },
          required: ["name"],
        },
      },
    },
    required: ["message"],
  },
};

export const NAME_CONVERSATION: LlmTool = {
  name: "name_conversation",
  description:
    "À appeler une fois, dès le premier tour de dialogue, pour nommer la conversation. " +
    "Contrairement aux autres outils, celui-ci ne demande rien à l'utilisateur : le titre " +
    "s'applique aussitôt, et l'utilisateur pourra le corriger. " +
    "Ne pas y répondre en langage naturel, ne pas annoncer le renommage, et ne jamais " +
    'écrire le titre dans le texte — ni en JSON (`{"title":...}`) ni en clair.',
  inputSchema: {
    type: "object",
    properties: {
      title: {
        type: "string",
        description:
          "Titre court et descriptif, tiré du sujet réel de l'échange — 60 caractères " +
          "au plus, sans guillemets ni ponctuation finale. Ex. « Travaux du jardin ».",
      },
    },
    required: ["title"],
  },
};

/**
 * Rendez-vous récurrent (A.11). Remis aux conversations classiques quand
 * `proactiveScheduling` est actif — pas au canal permanent (A.10). Réservé
 * aux séries : un rendez-vous ponctuel relève de `suggest_events` (A.3).
 */
export const SUGGEST_RECURRING_EVENT: LlmTool = {
  name: "suggest_recurring_event",
  description:
    "À appeler quand l'utilisateur mentionne un rendez-vous ou une activité qui se " +
    "répète (« j'ai kiné tous les mardis à 18h », « zumba chaque mercredi », " +
    "« réunion toutes les semaines ») — y compris quand il demande de le noter, " +
    "de s'en rappeler ou de le retenir : ce n'est pas un simple accusé de réception, " +
    "c'est une proposition de série à valider. Produire une règle RRULE (RFC 5545) " +
    "plutôt qu'une liste de dates, pour que la série n'ait pas à être ressaisie. " +
    "Distinct de `suggest_events`, réservé aux rendez-vous ponctuels sans répétition. " +
    "Ne jamais écrire « c'est noté » ni présenter le rendez-vous comme déjà posé.",
  inputSchema: {
    type: "object",
    properties: {
      message: {
        type: "string",
        description:
          "Proposition adressée à l'utilisateur, à la première personne et sous forme " +
          "de question — ex. « Je te pose zumba tous les mercredis à 18h30 ? ». " +
          "Ne jamais présenter le rendez-vous comme déjà créé. 500 caractères maximum.",
      },
      title: { type: "string", description: "Titre court du rendez-vous" },
      items: {
        type: "array",
        items: { type: "string" },
        description:
          "Sous-tâches de la série (120 caractères au plus chacune), quand l'utilisateur en donne (« je fais deux " +
          "tâches : … ») — elles se posent dans cette proposition, jamais dans un " +
          "second appel `suggest_task_list`. Omettre sinon.",
      },
      acceptLabel: {
        type: "string",
        enum: [...RECURRING_ACCEPT_LABELS],
        description:
          "Texte du bouton de validation, celui qui dit le mieux ce que la carte " +
          "fait : « Poser le rendez-vous » pour une réunion ou un rendez-vous, " +
          "« Enregistrer la tâche » pour une tâche avec ses sous-tâches, " +
          "« Planifier la tâche » pour une tâche à répéter, « Ajouter à mon " +
          "calendrier » pour une activité.",
      },
      startsAt: {
        type: "string",
        description:
          "Première occurrence, en heure locale de l'utilisateur, ISO 8601 sans " +
          "fuseau ni « Z » — ex. 2026-09-15T18:00 pour « à 18h ». La prochaine date " +
          "qui correspond à la récurrence, pas une date passée.",
      },
      durationMinutes: {
        type: "number",
        description:
          "Durée en minutes, au quart d'heure (15, 30, 45, 60, 90…), estimée d'après la " +
          "nature du rendez-vous — appel court 30, rendez-vous ordinaire 60, séance de " +
          "sport 60 à 90 — ou donnée par l'utilisateur. Omettre si l'heure n'est pas précise.",
      },
      rrule: {
        type: "string",
        description:
          "Règle RRULE sans le préfixe « RRULE: » — ex. FREQ=WEEKLY;BYDAY=TU. " +
          "FREQ obligatoire (DAILY, WEEKLY, MONTHLY ou YEARLY). Les exceptions se " +
          "disent dans la règle : « sauf en février » = BYMONTH avec tous les autres " +
          "mois (FREQ=WEEKLY;BYDAY=TH;BYMONTH=1,3,4,5,6,7,8,9,10,11,12), « jusqu'à fin " +
          "juin » = UNTIL=20270630T235959Z, « dix fois » = COUNT=10.",
      },
      reminderMinutesBefore: {
        type: "number",
        description:
          "Rappel avant chaque occurrence, en minutes. Omettre pour laisser le " +
          "serveur poser 30 minutes par défaut.",
      },
    },
    required: ["message", "title", "startsAt", "rrule"],
  },
};

/**
 * Rendez-vous ponctuels (A.3). Distinct de `suggest_recurring_event` : chaque
 * entrée est un événement indépendant, sans règle de répétition. Regrouper
 * plusieurs rendez-vous dans un seul appel évite d'empiler une carte par
 * rendez-vous quand l'utilisateur les énumère dans le même message.
 */
export const SUGGEST_EVENTS: LlmTool = {
  name: "suggest_events",
  description:
    "À appeler quand l'utilisateur mentionne un ou plusieurs rendez-vous ponctuels à " +
    "noter dans l'agenda (« j'ai un rendez-vous chez le dentiste jeudi à 15h », " +
    "« pose-moi ces trois rendez-vous : … ») — y compris quand il demande de les noter, " +
    "de s'en souvenir ou de les retenir : ce n'est pas un simple accusé de réception, " +
    "c'est une proposition à valider. " +
    "Distinct de `suggest_recurring_event`, réservé aux activités qui se répètent selon " +
    "une règle : ici chaque rendez-vous est indépendant, avec sa propre date. " +
    "Regrouper tous les rendez-vous du tour en un seul appel avec plusieurs entrées dans " +
    "`events`, jamais un appel par rendez-vous. " +
    "Ne jamais écrire « c'est noté » ni présenter les rendez-vous comme déjà posés.",
  inputSchema: {
    type: "object",
    properties: {
      message: {
        type: "string",
        description:
          "Proposition adressée à l'utilisateur, à la première personne et sous forme " +
          "de question — ex. « Je te pose ces deux rendez-vous dans ton agenda ? ». " +
          "Ne jamais présenter les rendez-vous comme déjà créés. 500 caractères maximum.",
      },
      events: {
        type: "array",
        description:
          "Un objet par rendez-vous. Au moins un — une proposition vide n'a rien à poser.",
        minItems: 1,
        maxItems: 8,
        items: {
          type: "object",
          properties: {
            title: { type: "string", description: "Titre court du rendez-vous" },
            startsAt: {
              type: "string",
              description:
                "Date et heure du rendez-vous en heure locale de l'utilisateur, ISO 8601 " +
                "sans fuseau ni « Z » — ex. 2026-09-30T14:00 pour « à 14h ».",
            },
            durationMinutes: {
              type: "number",
              description:
                "Durée en minutes, au quart d'heure (15, 30, 45, 60, 90…), estimée d'après la " +
                "nature du rendez-vous — appel court 30, rendez-vous ordinaire 60, séance de " +
                "sport 60 à 90 — ou donnée par l'utilisateur. Omettre si l'heure n'est pas précise.",
            },
            location: {
              type: "string",
              description:
                "Lieu du rendez-vous, seulement quand l'utilisateur le dit (« chez le dentiste, " +
                "12 rue Victor Hugo », « à la mairie »). Ne jamais en deviner un ; omettre sinon.",
            },
          },
          required: ["title", "startsAt"],
        },
      },
    },
    required: ["message", "events"],
  },
};

const PURPOSE_VALUES = ["generic", "idea", "todo", "purchase", "appointment"];

/**
 * Un dossier proposé, à la racine ou en sous-dossier — même forme aux deux
 * niveaux. Fabriqué à chaque appel plutôt que partagé : le schéma est remis
 * au SDK du moteur, qui n'a pas à recevoir deux fois le même objet.
 */
function proposedFolderProperties(): Record<string, unknown> {
  return {
    name: { type: "string", description: "Nom du dossier, 120 caractères maximum" },
    purpose: {
      type: "string",
      enum: PURPOSE_VALUES,
      description:
        "Rôle du dossier : idea = IDÉE, todo = TODO, purchase = ACHAT, " +
        "appointment = PRENDRE RDV. Omettre pour un dossier ordinaire.",
    },
  };
}

export const SUGGEST_PROJECT_FOLDERS: LlmTool = {
  name: "suggest_project_folders",
  description:
    "À appeler pour proposer la création de nouveaux dossiers de rangement. " +
    "Ne pas confondre avec `suggest_folders`, qui range une conversation dans des " +
    "dossiers : celui-ci construit l'arborescence elle-même. " +
    "Un dossier peut porter des sous-dossiers, mais l'arborescence s'arrête là — " +
    "un sous-dossier ne peut pas en contenir d'autres. " +
    "Un projet se reconnaît à ce qu'il ne se referme pas en un message : un " +
    "objectif qui se réalise en plusieurs étapes, sur plusieurs jours ou " +
    "semaines, et qui mêle des actions de nature différente — une idée, un " +
    "achat, une tâche, un rendez-vous. Une question ponctuelle, même détaillée, " +
    "n'en est pas un : ne pas appeler l'outil pour un simple renseignement. " +
    "Quand la conversation décrit bien un projet, les sous-dossiers types sont " +
    "IDÉE, TODO, ACHAT et PRENDRE RDV — n'en proposer que les pertinents, pas " +
    "les quatre systématiquement : renseigner alors `purpose`. " +
    "Reprendre les mots de l'utilisateur pour nommer les dossiers plutôt " +
    "qu'imposer une nomenclature standard.",
  inputSchema: {
    type: "object",
    properties: {
      message: {
        type: "string",
        description:
          "Proposition adressée à l'utilisateur, à la première personne et sous forme " +
          "de question — ex. « Je te crée un dossier Jardin avec IDÉE, TODO et ACHAT " +
          "dedans ? ». Ne jamais présenter les dossiers comme déjà créés. " +
          "500 caractères maximum.",
      },
      folders: {
        type: "array",
        description: "Au moins un dossier — une proposition vide n'a rien à créer.",
        minItems: 1,
        maxItems: 8,
        items: {
          type: "object",
          properties: {
            ...proposedFolderProperties(),
            children: {
              type: "array",
              description: "Sous-dossiers de ce dossier. Eux-mêmes sans enfants.",
              maxItems: 8,
              items: {
                type: "object",
                properties: proposedFolderProperties(),
                required: ["name"],
              },
            },
          },
          required: ["name"],
        },
      },
    },
    required: ["message", "folders"],
  },
};

/**
 * Ouvrir la page Calendrier, en vue Todo.
 *
 * Aucun paramètre et aucune donnée touchée : l'application affiche seulement un écran, ce que le §12.1
 * (propose, n'exécute pas) ne vise pas. Le serveur lit lui-même les formules courantes (« ouvre le
 * calendrier »), sans modèle ; cet outil est pour toutes les autres façons de le demander (« fais voir
 * la todo », « je veux regarder mon agenda »), que le modèle comprend mieux qu'une liste de formules.
 */
export const OPEN_CALENDAR: LlmTool = {
  name: "open_calendar",
  description:
    "À appeler quand l'utilisateur demande à voir, ouvrir ou regarder son calendrier, son agenda " +
    "ou sa todo, sous quelque forme que ce soit. L'application ouvre alors l'écran Calendrier. " +
    "N'écrire aucun texte : la réponse est écrite par l'application. Ne pas l'appeler pour " +
    "poser un rendez-vous ou une tâche, ni pour répondre à une question sur l'agenda.",
  inputSchema: { type: "object", properties: {} },
};

export const OPEN_NEW_CONVERSATION: LlmTool = {
  name: "open_new_conversation",
  description:
    "À appeler dès que la demande sort du périmètre du canal permanent, " +
    "c'est-à-dire tout ce qui n'est ni un rappel, ni l'organisation interne de " +
    "l'outil (dossiers, rangement, structure), ni la structure du projet de " +
    "l'utilisateur. Une recette, un itinéraire, une explication, une rédaction : " +
    "tout cela relève d'une conversation classique. " +
    "Ne pas traiter la demande soi-même, et n'écrire aucun texte : l'application " +
    "annonce la bascule et en demande la validation à l'utilisateur.",
  inputSchema: {
    type: "object",
    properties: {
      title: {
        type: "string",
        description:
          "Titre de la conversation proposée, tiré de la demande — court et " +
          "descriptif, 120 caractères maximum. Ex. « Itinéraire de 5 jours en Bretagne ».",
      },
    },
    required: ["title"],
  },
};

/**
 * Retour sur l'application, à transmettre à l'équipe (A.10).
 *
 * Le nom date du temps où seuls les bugs passaient par là ; il reste, les
 * propositions déjà stockées le portant.
 */
export const REPORT_BUG: LlmTool = {
  name: "report_bug",
  description:
    "À appeler quand l'utilisateur fait un retour sur l'application elle-même : un " +
    "dysfonctionnement (une erreur, un blocage, un comportement inattendu), une idée " +
    "d'amélioration, ou un mécontentement. Ne pas l'appeler pour une question sur le " +
    "fonctionnement de l'outil, ni pour un sujet de sa vie ou de ses projets : " +
    "uniquement un retour sur Jean-Claude, réellement exprimé.",
  inputSchema: {
    type: "object",
    properties: {
      message: {
        type: "string",
        description:
          "Proposition adressée à l'utilisateur, à la première personne et sous forme " +
          "de question — ex. « On dirait un bug, je le signale ? », « Bonne idée, je la " +
          "transmets à l'équipe ? ». Ne jamais présenter le retour comme déjà transmis. " +
          "500 caractères maximum.",
      },
      category: {
        type: "string",
        enum: ["bug", "idea", "other"],
        description:
          "`bug` pour un dysfonctionnement, `idea` pour une idée ou une amélioration " +
          "souhaitée, `other` pour une réclamation ou une impression d'ensemble.",
      },
      content: {
        type: "string",
        description:
          "Le retour à l'intention de l'équipe, rédigé clairement à partir de ce que " +
          "l'utilisateur a dit. Pour un bug : ce qui s'est passé, ce qui était attendu à " +
          "la place. Pour une idée ou une réclamation : ce qu'il souhaite, et pourquoi " +
          "s'il l'a dit. 2000 caractères maximum.",
      },
    },
    required: ["message", "category", "content"],
  },
};

/**
 * Ce que Jean-Claude retiendrait de l'utilisateur : un goût, une habitude, une
 * contrainte qui durent. Reste une proposition (§12.1) : rien n'est retenu tant
 * que l'utilisateur ne l'a pas acceptée, et il retrouve, corrige et supprime
 * chaque chose retenue dans « Ce que Jean-Claude sait de moi ».
 */
export const SUGGEST_MEMORY: LlmTool = {
  name: "suggest_memory",
  description:
    "À appeler quand l'utilisateur laisse voir, dans ce qu'il vient de dire, un goût, une " +
    "habitude, une routine ou une contrainte qui DURENT et qui t'aideront à mieux organiser sa " +
    "vie (« je cours le mardi matin », « je déteste les réunions le lundi », « je préfère les " +
    "rappels la veille », « je ne mange pas de viande »). Ne pas l'appeler pour une information " +
    "ponctuelle (un rendez-vous, une tâche, une envie du jour), pour ce qui concerne une autre " +
    "personne, ni pour un secret : mot de passe, code, numéro de carte ou de compte, identifiant. " +
    "Une seule chose à la fois, et seulement si elle est claire.",
  inputSchema: {
    type: "object",
    properties: {
      message: {
        type: "string",
        description:
          "Proposition adressée à l'utilisateur, au tutoiement et sous forme de question — " +
          "ex. « Je retiens que tu préfères courir le matin, c'est bon ? ». Ne jamais " +
          "présenter la chose comme déjà retenue. 500 caractères maximum.",
      },
      content: {
        type: "string",
        description:
          "Ce qui sera retenu, en une phrase courte à la troisième personne, sans « je » ni " +
          "« tu » — ex. « Préfère courir le matin. », « Déteste les réunions le lundi. ». " +
          "300 caractères maximum.",
      },
    },
    required: ["message", "content"],
  },
};

export const FINISH_ONBOARDING: LlmTool = {
  name: "finish_onboarding",
  description:
    "À appeler dès que la conversation d'accueil a appris l'essentiel sur l'utilisateur : " +
    "qui il est, où il en est côté professionnel et personnel, les projets ou les idées " +
    "qu'il a en tête. Trois ou quatre échanges suffisent — mieux vaut clore tôt que " +
    "transformer l'accueil en interrogatoire. " +
    "Comme `name_conversation`, cet outil ne demande rien à l'utilisateur : il enregistre " +
    "aussitôt. Ne pas l'annoncer, et poursuivre la conversation normalement.",
  inputSchema: {
    type: "object",
    properties: {
      memory: {
        type: "string",
        description:
          "Ce qu'il faut retenir durablement de l'utilisateur, rédigé à la troisième " +
          "personne, en quelques phrases : situation, activité, projets en cours, façon " +
          "de s'organiser. Uniquement ce qui sera encore vrai dans six mois — le détail " +
          "ponctuel appartient à la conversation, pas à la mémoire. " +
          "2000 caractères au plus.",
      },
    },
    required: ["memory"],
  },
};

export const ASK_QUESTION: LlmTool = {
  name: "ask_question",
  description:
    "À appeler en posant une question dont quelques réponses couvrent l'essentiel des " +
    "cas — « quel type de questions veux-tu ? », « on part sur quel angle ? ». " +
    "L'utilisateur répond alors d'un appui, sans avoir à écrire ; il garde de toute " +
    "façon la possibilité de répondre librement ou de passer. " +
    "Ne pas l'appeler pour une question ouverte, dont la réponse tient dans le récit " +
    "de l'utilisateur (« raconte-moi ce qui t'occupe ») : lui présenter quatre boutons " +
    "reviendrait à lui souffler sa réponse. Une seule question à la fois. " +
    "Toujours au moins deux réponses distinctes, et les transmettre toutes : n'en " +
    "garder qu'une fait échouer l'outil, et n'envoyer que le premier choix d'une " +
    "liste plus longue prive l'utilisateur des autres. " +
    "Comme `name_conversation`, cet outil ne demande rien : les réponses proposées " +
    "s'affichent aussitôt sous la question. Ne pas les énumérer une seconde fois dans " +
    "le texte de la réponse.",
  inputSchema: {
    type: "object",
    properties: {
      question: {
        type: "string",
        description:
          "La question posée, telle qu'elle sera affichée — courte et directe, " +
          "200 caractères au plus. À reprendre à l'identique si le texte de la " +
          "réponse la pose déjà.",
      },
      choices: {
        type: "array",
        description:
          "Réponses proposées, de la plus probable à la moins probable. " +
          "Deux au moins, six au plus — au-delà, la liste devient un formulaire.",
        minItems: 2,
        maxItems: 6,
        items: {
          type: "string",
          description: "Réponse en quelques mots, 80 caractères au plus.",
        },
      },
    },
    required: ["question", "choices"],
  },
};

/** Outils actifs sur une conversation classique. */
/**
 * Verdict du petit modèle qui décide si Jean-Claude prend la parole dans une
 * discussion de groupe (docs/COLLABORATION.md, lot 4). Ce n'est pas une
 * suggestion : l'outil ne sert qu'à obtenir une réponse structurée plutôt
 * qu'un « oui » à deviner dans du texte libre.
 */
export const DECIDE_INTERVENTION: LlmTool = {
  name: "decide_intervention",
  description:
    "À appeler une fois, toujours, pour dire si l'assistant doit prendre la parole " +
    "maintenant dans la discussion de groupe. Par défaut, il se tait : intervenir " +
    "seulement si l'un des quatre cas est net dans les derniers messages. " +
    "`unanswered_question` : une question posée au groupe est restée sans réponse " +
    "et l'assistant peut y répondre à partir du fil ou de connaissances générales. " +
    "`factual_error` : un membre affirme une information inexacte — date, chiffre, " +
    "fait déjà donné plus haut dans le fil. " +
    "`decision_or_task` : le groupe vient de prendre une décision ou de se répartir " +
    "du travail, et un récapitulatif aiderait. " +
    "`going_in_circles` : plusieurs messages sans avancer, les positions se répètent. " +
    "Sinon `none`, avec `intervene` à false — c'est le cas le plus fréquent.",
  inputSchema: {
    type: "object",
    properties: {
      intervene: { type: "boolean" },
      reason: {
        type: "string",
        enum: [
          "unanswered_question",
          "factual_error",
          "decision_or_task",
          "going_in_circles",
          "none",
        ],
      },
    },
    required: ["intervene", "reason"],
    additionalProperties: false,
  },
};

/**
 * Liste partagée proposée dans une conversation d'espace. Comme les autres
 * outils, l'appel ne crée rien : il devient une carte que les membres
 * acceptent ou ignorent (§12.1).
 */
export const SUGGEST_SHARED_LIST: LlmTool = {
  name: "suggest_shared_list",
  description:
    "À appeler quand le groupe vient de décider quelque chose ou de se répartir du " +
    "travail, et qu'une liste partagée l'aiderait à s'y tenir — ou quand un membre te " +
    "demande d'en faire une. L'appel ne crée rien : les membres voient la proposition " +
    "et l'acceptent ou l'ignorent. Une seule liste par appel, faite de tâches concrètes " +
    "tirées du fil, sans en inventer. Pour chaque tâche, `assignee` reprend exactement le " +
    "nom de la personne tel qu'il apparaît dans le fil (« Bruno Petit », « Membre 1 ») ; " +
    "l'omettre quand le fil ne dit pas qui s'en charge. Jamais pour toi-même.",
  inputSchema: {
    type: "object",
    properties: {
      title: { type: "string", minLength: 1, maxLength: 120 },
      tasks: {
        type: "array",
        minItems: 1,
        maxItems: 30,
        items: {
          type: "object",
          properties: {
            title: { type: "string", minLength: 1, maxLength: 120 },
            assignee: { type: "string" },
          },
          required: ["title"],
          additionalProperties: false,
        },
      },
    },
    required: ["title", "tasks"],
    additionalProperties: false,
  },
};

/**
 * Événement proposé dans une conversation d'espace (lot 8) : quand le groupe
 * fixe une date. L'appel ne crée rien (§12.1) ; le premier membre qui accepte
 * l'ajoute au calendrier de tous les membres de la conversation.
 */
export const SUGGEST_SHARED_EVENT: LlmTool = {
  name: "suggest_shared_event",
  description:
    "À appeler quand le groupe vient de fixer une date — une réunion, un rendez-vous, " +
    "une échéance commune — ou quand un membre te demande de l'ajouter au calendrier. " +
    "L'appel ne crée rien : les membres voient la proposition et l'acceptent ou " +
    "l'ignorent. Un seul événement par appel, dont la date et l'heure sont dites dans " +
    "le fil : n'en invente aucune. Si le jour est fixé mais pas l'heure, `allDay` à true.",
  inputSchema: {
    type: "object",
    properties: {
      title: { type: "string", minLength: 1, maxLength: 120 },
      startsAt: {
        type: "string",
        description:
          "Début, en heure locale du groupe, ISO 8601 sans fuseau ni « Z » — ex. " +
          "2026-10-02T18:00 pour « vendredi à 18h », 2026-10-02 pour la journée.",
      },
      endsAt: {
        type: "string",
        description: "Fin, même format ; à omettre quand le fil ne la dit pas.",
      },
      allDay: { type: "boolean" },
      notes: { type: "string", maxLength: 1000, description: "Lieu ou précision tirés du fil." },
    },
    required: ["title", "startsAt"],
    additionalProperties: false,
  },
};

/**
 * Déplacer ou renommer un rendez-vous de l'agenda (§12.1).
 *
 * Le rendez-vous est désigné par l'identifiant que l'agenda de la consigne lui
 * donne : sans lui le modèle en inventerait un. Jamais de propre initiative.
 */
export const SUGGEST_UPDATE_EVENT: LlmTool = {
  name: "suggest_update_event",
  description:
    "À appeler quand l'utilisateur demande explicitement de déplacer, décaler ou " +
    "renommer un rendez-vous de son agenda. Les rendez-vous sont donnés dans la " +
    "consigne avec leur identifiant : recopie-le caractère pour caractère, jamais " +
    "reconstitué de mémoire ni remplacé par le titre. Ne s'applique pas aux listes " +
    "(`suggest_task_list_due_date`). Pour une série, la modification vaut pour toute " +
    "la série. Jamais de ta propre initiative.",
  inputSchema: {
    type: "object",
    properties: {
      message: {
        type: "string",
        description:
          "Proposition adressée à l'utilisateur, à la première personne et sous forme " +
          "de question — ex. « Je déplace Dentiste à jeudi 10h ? ». Ne jamais la " +
          "présenter comme faite. 500 caractères maximum.",
      },
      eventId: {
        type: "string",
        description: "Identifiant du rendez-vous, recopié depuis l'agenda de la consigne.",
      },
      title: { type: "string", description: "Nouveau titre, uniquement s'il change." },
      startsAt: {
        type: "string",
        description: "Nouveau début ISO 8601, uniquement s'il change.",
      },
      endsAt: {
        type: "string",
        description:
          "Nouvelle fin ISO 8601, uniquement si elle change — à décaler avec le début " +
          "pour garder la durée.",
      },
    },
    required: ["message", "eventId"],
  },
};

/**
 * Supprimer un rendez-vous ou une todoliste (§12.1).
 *
 * Le geste le plus lourd : l'utilisateur voit ce qui part avant de valider, et
 * la demande doit être explicite.
 */
export const SUGGEST_DELETE_ITEM: LlmTool = {
  name: "suggest_delete_item",
  description:
    "À appeler uniquement quand l'utilisateur demande explicitement de supprimer, " +
    "annuler ou retirer un rendez-vous ou une liste de son agenda. Jamais de ta propre " +
    "initiative, jamais pour « faire de la place » ou « ranger » sans qu'on te l'ait " +
    "demandé. Recopie l'identifiant caractère pour caractère depuis l'agenda de la " +
    "consigne et le titre tel qu'il y figure.",
  inputSchema: {
    type: "object",
    properties: {
      message: {
        type: "string",
        description:
          "Proposition adressée à l'utilisateur, sous forme de question, nommant ce qui " +
          "serait supprimé — ex. « Je supprime Dentiste du jeudi 3 ? ». Ne jamais la " +
          "présenter comme faite. 500 caractères maximum.",
      },
      itemType: {
        type: "string",
        enum: ["event", "list"],
        description: "« event » pour un rendez-vous, « list » pour une todoliste.",
      },
      itemId: {
        type: "string",
        description: "Identifiant de l'élément, recopié depuis l'agenda de la consigne.",
      },
      title: {
        type: "string",
        description: "Titre de l'élément, tel qu'indiqué dans la consigne.",
      },
    },
    required: ["message", "itemType", "itemId", "title"],
  },
};

/**
 * Cocher ce que l'utilisateur demande, sans désigner d'identifiant : le serveur retrouve lui-même
 * les tâches dans l'agenda et les coche tout de suite, en ouvrant la Todo (exception documentée dans
 * `docs/CERVEAU.md` : cocher se défait d'un geste). Yann, 29 décembre : « cocher ce que je demande ».
 */
export const CHECK_TASKS: LlmTool = {
  name: "check_tasks",
  description:
    "À appeler quand l'utilisateur demande de COCHER, valider ou marquer comme faites des tâches " +
    "de son agenda : un moment (« toutes les tâches de ce matin »), une liste ou un bloc (« coche " +
    "PRODEEF »), une tâche précise (« j'ai fait mon sport »), ou tout ce qui était à faire avant " +
    "maintenant. Tu n'as aucun identifiant à recopier : dis seulement QUOI, le serveur retrouve les " +
    "tâches, les coche et ouvre la Todo à droite. Ne dis jamais que tu ne peux pas cocher. " +
    "Jamais de ta propre initiative : seulement sur demande explicite.",
  inputSchema: {
    type: "object",
    properties: {
      message: {
        type: "string",
        description:
          "Une phrase courte, à la première personne, disant ce qui est coché — ex. « Je coche " +
          "tes tâches de ce matin. ». 500 caractères maximum.",
      },
      period: {
        type: "string",
        enum: ["morning", "afternoon", "evening", "today", "yesterday", "before_now"],
        description:
          "Un moment ou un jour : ce matin, cet après-midi, ce soir, aujourd'hui, hier, ou « before_now » pour tout ce qui était à faire avant maintenant.",
      },
      list: {
        type: "string",
        description: "Titre de la liste ou du bloc dont on coche tout (« PRODEEF »).",
      },
      task: {
        type: "string",
        description: "Titre d'une seule tâche (ou liste) à cocher, tel que l'utilisateur le dit.",
      },
    },
    required: ["message"],
  },
};

/**
 * Régler l'outil à la place de l'utilisateur, sur sa demande (§12.1).
 *
 * Tout ce que proposent les Réglages, sauf ce qui suit. Ni le modèle de langage,
 * ni le périmètre de l'assistant, ni le fuseau, ni le compte : l'assistant ne
 * règle pas ce qui borne son propre pouvoir.
 */
export const SUGGEST_UPDATE_SETTINGS: LlmTool = {
  name: "suggest_update_settings",
  description:
    "À appeler quand l'utilisateur demande explicitement de changer un réglage de " +
    "l'application : thème clair ou sombre, couleur ou nom de l'assistant, vue sur " +
    "laquelle le calendrier s'ouvre, rappels dans le canal ou par e-mail, heures où " +
    "l'après-midi et le soir commencent, heure du point du matin, ville, taille du " +
    "texte, espacement des lignes, bandeau neutre ou coloré, langue, modèle de langage, voix " +
    "(vitesse, lecture des réponses, parole à l'ouverture). Les réglages actuels sont donnés dans la " +
    "consigne : ne propose pas ce qui est déjà ainsi. Ne change jamais autre chose : " +
    "ni les capacités de l'assistant, ni le compte — dis que cela se " +
    "règle dans les Réglages. Jamais de ta propre initiative.",
  inputSchema: {
    type: "object",
    properties: {
      message: {
        type: "string",
        description:
          "Proposition adressée à l'utilisateur, sous forme de question, nommant ce qui " +
          "change — ex. « Je passe l'application en thème sombre ? ». Ne jamais la " +
          "présenter comme faite. 500 caractères maximum.",
      },
      theme: { type: "string", enum: ["light", "dark", "system"], description: "Thème." },
      assistantName: { type: "string", description: "Nouveau nom de l'assistant, 40 caractères." },
      assistantColor: {
        type: "string",
        description: "Couleur de l'assistant, au format hexadécimal #RRGGBB.",
      },
      calendarDefaultView: {
        type: "string",
        enum: ["day", "week", "month", "year", "todo"],
        description: "Vue sur laquelle le calendrier s'ouvre.",
      },
      fontScale: {
        type: "string",
        enum: ["small", "normal", "large", "xlarge"],
        description: "Taille du texte de l'application : petit, normal, grand, très grand.",
      },
      language: {
        type: "string",
        enum: ["fr", "en", "es", "de", "it", "pt"],
        description: "Langue dans laquelle l'assistant répond.",
      },
      remindInChannel: {
        type: "boolean",
        description: "Rappels écrits dans le canal Jean-Claude, ou non.",
      },
      remindByEmail: { type: "boolean", description: "Rappels envoyés par e-mail, ou non." },
      dayPartBounds: {
        type: "object",
        description:
          "Heures de la journée : toujours les deux ensemble, en reprenant celle qui " +
          "ne change pas depuis les réglages actuels.",
        properties: {
          afternoonFrom: { type: "integer", description: "Début de l'après-midi, de 10 à 15." },
          eveningFrom: { type: "integer", description: "Début du soir, de 17 à 22." },
        },
        required: ["afternoonFrom", "eveningFrom"],
      },
      morningBriefHour: {
        type: "integer",
        description: "Heure du point du matin, de 5 à 11 (heure locale).",
      },
      city: {
        type: "string",
        description: "Ville de l'utilisateur, telle qu'il l'écrit, 80 caractères au plus.",
      },
      conversationSpacing: {
        type: "string",
        enum: ["tiny", "small", "normal", "large", "xlarge"],
        description:
          "Espacement des lignes de la conversation : très petit, petit, normal, grand, très grand.",
      },
      todoSpacing: {
        type: "string",
        enum: ["tiny", "small", "normal", "large", "xlarge"],
        description:
          "Espacement des lignes de la Todo du calendrier : très petit, petit, normal, grand, très grand.",
      },
      flatBanner: {
        type: "boolean",
        description:
          "Bandeau du haut sur fond neutre (vrai) ou teinté de la couleur de l'assistant (faux).",
      },
      llmModel: {
        type: "string",
        enum: ASSISTANT_MODELS.map((model) => model.id),
        description:
          "Modèle de langage qui répond, parmi ceux du catalogue. Seulement sur demande " +
          "explicite de changer de modèle ; certains sont hébergés hors d'Europe.",
      },
      device: {
        type: "object",
        description:
          "Réglages de la voix, propres à l'appareil : appliqués par l'application quand " +
          "l'utilisateur accepte. Leur valeur actuelle est inconnue du serveur.",
        properties: {
          speechSpeed: {
            type: "string",
            enum: ["slow", "normal", "fast", "faster"],
            description: "Vitesse de la voix : lente, normale, rapide, très rapide.",
          },
          voiceReply: { type: "boolean", description: "Lire les réponses à voix haute." },
          voiceGreeting: {
            type: "boolean",
            description: "Me parler à l'ouverture de l'application.",
          },
        },
      },
    },
    required: ["message"],
  },
};

export const CHAT_TOOLS: LlmTool[] = [
  SUGGEST_TASK_LIST,
  SUGGEST_TASK_LIST_ITEMS,
  SUGGEST_TASK_LIST_DUE_DATE,
  SUGGEST_UPDATE_TASK_ITEMS,
  SUGGEST_RECURRING_EVENT,
  SUGGEST_EVENTS,
  SUGGEST_FOLDERS,
  SUGGEST_MEMORY,
  SUGGEST_UPDATE_EVENT,
  SUGGEST_DELETE_ITEM,
  SUGGEST_UPDATE_SETTINGS,
  CHECK_TASKS,
  ASK_QUESTION,
  OPEN_CALENDAR,
];

/**
 * Outils actifs sur le canal permanent Jean-Claude (A.10).
 *
 * Jeu distinct de `CHAT_TOOLS` : le canal est borné aux rappels, à
 * l'organisation de l'outil, à la structure du projet et aux retours sur
 * l'application. Les rappels comprennent ce que l'utilisateur demande de
 * noter — un rendez-vous, une todoliste : sans ces outils, « pose-moi le
 * dentiste jeudi » ne pouvait qu'être renvoyé vers une autre conversation.
 * Les outils qui modifient une liste existante restent propres à la
 * conversation dont elle est née : le canal n'a pas de listes à désigner.
 */
export const ASSISTANT_TOOLS: LlmTool[] = [
  SUGGEST_TASK_LIST,
  SUGGEST_EVENTS,
  SUGGEST_RECURRING_EVENT,
  SUGGEST_PROJECT_FOLDERS,
  OPEN_NEW_CONVERSATION,
  REPORT_BUG,
  SUGGEST_MEMORY,
  SUGGEST_UPDATE_EVENT,
  SUGGEST_DELETE_ITEM,
  SUGGEST_UPDATE_SETTINGS,
  CHECK_TASKS,
  ASK_QUESTION,
  OPEN_CALENDAR,
];

/**
 * Capacité de périmètre dont dépend chaque outil de suggestion (A.10).
 *
 * Les outils absents de cette table ne relèvent d'aucun réglage :
 * `name_conversation` ne fait que poser un libellé, `finish_onboarding` clôt
 * un accueil qui ne se produit qu'une fois, `ask_question` ne fait que donner
 * une forme à une question que le modèle poserait de toute façon,
 * `open_new_conversation` applique le bornage du canal lui-même — le rendre
 * désactivable reviendrait à supprimer A.10 — et `report_bug` ne fait que
 * proposer de transmettre un retour que l'utilisateur vient lui-même de
 * formuler : le désactiver l'empêcherait de transmettre ce qu'il a déjà exprimé.
 */
const SCOPE_BY_TOOL_NAME: Record<string, keyof AssistantScope> = {
  [SUGGEST_TASK_LIST.name]: "proactiveTaskDetection",
  [SUGGEST_TASK_LIST_ITEMS.name]: "proactiveTaskDetection",
  [SUGGEST_TASK_LIST_DUE_DATE.name]: "proactiveTaskDetection",
  [SUGGEST_UPDATE_TASK_ITEMS.name]: "proactiveTaskDetection",
  [CHECK_TASKS.name]: "proactiveTaskDetection",
  [SUGGEST_RECURRING_EVENT.name]: "proactiveScheduling",
  [SUGGEST_EVENTS.name]: "proactiveScheduling",
  [SUGGEST_FOLDERS.name]: "folderOrganization",
  [SUGGEST_PROJECT_FOLDERS.name]: "structureSuggestions",
  [SUGGEST_MEMORY.name]: "learnsPreferences",
  // Sans la lecture de l'agenda, le modèle n'a aucun identifiant à désigner :
  // couper « voit mon agenda » coupe aussi ces deux gestes.
  [SUGGEST_UPDATE_EVENT.name]: "readsAgenda",
  [SUGGEST_DELETE_ITEM.name]: "readsAgenda",
  [SUGGEST_UPDATE_SETTINGS.name]: "adjustsSettings",
};

/**
 * L'outil relève-t-il d'une capacité que l'utilisateur laisse active ?
 *
 * Sert deux fois : à retirer l'outil du jeu remis au modèle, et à écarter
 * l'appel s'il arrive quand même. Une capacité désactivée dans les réglages
 * n'est pas seulement masquée dans l'UI — le serveur refuse de produire la
 * suggestion correspondante, ce qui rend le réglage identique sur les quatre
 * plateformes.
 */
export function isAllowedByScope(toolName: string, scope: AssistantScope): boolean {
  const capability = SCOPE_BY_TOOL_NAME[toolName];
  return capability === undefined || scope[capability];
}
