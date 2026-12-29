import { z } from "zod";
import { hexColorSchema, isoDateTimeSchema, uuidSchema } from "../shared/primitives";
import { assistantScopeSchema } from "../assistant/assistant.schema";
import { DEFAULT_DAY_PART_BOUNDS, dayPartBoundsSchema } from "../task/day-part";

/** Heure du point du matin : de 5 h à 11 h, il peut partir jusqu'à midi. */
export const DEFAULT_MORNING_BRIEF_HOUR = 8;
export const MORNING_BRIEF_HOUR_CHOICES = [5, 6, 7, 8, 9, 10, 11] as const;
export const morningBriefHourSchema = z.number().int().min(5).max(11);

/** Ville de la personne, telle qu'elle l'écrit (« Lyon », « Saint-Malo »). */
export const citySchema = z.string().trim().min(1).max(80);

/** Thème de l'interface — `system` suit le réglage de l'OS. */
export const themeSchema = z.enum(["light", "dark", "system"]);
export type Theme = z.infer<typeof themeSchema>;

/** Nom de l'assistant tant que l'utilisateur n'en a pas choisi un autre. */
export const DEFAULT_ASSISTANT_NAME = "Jean-Claude";

/**
 * Éditeurs hébergeant et opérant en France/UE (§5.1, §13.4.6).
 *
 * Défini ici et non dans l'API : la mention « hébergé en Europe » s'affiche
 * dans les réglages **et** se calcule côté serveur pour `/api/health`. Deux
 * listes divergeraient — l'utilisateur lirait une promesse que le serveur ne
 * tient pas.
 *
 * La souveraineté se lit sur l'éditeur du modèle, jamais sur le routeur qui
 * l'appelle : c'est bien Mistral ou Anthropic qui traite le contenu des
 * conversations.
 */
const SOVEREIGN_CREATORS: readonly string[] = ["mistral"];

/** Vrai si l'éditeur du modèle héberge et opère en France/UE. */
export function isSovereignModel(model: string): boolean {
  return SOVEREIGN_CREATORS.includes(model.split("/")[0] ?? "");
}

/**
 * Modèles dont le support de la vision (lecture d'image) est confirmé.
 *
 * ⚠️ Liste tenue à la main — le Gateway ne l'expose pas par API. Les cinq
 * éditeurs confirment la lecture d'image en entrée dans leur documentation :
 * Ministral 14B (lecture d'image native, série Mistral 3), GPT-5.4 mini,
 * Gemini 2.5 Flash-Lite, Grok 4.6, et Sonar Reasoning Pro — ce dernier avec
 * une réserve : une image ne peut pas s'accompagner d'une sortie structurée
 * sur ce modèle, sans effet ici puisque l'assistant ne lui fait jamais
 * produire de JSON.
 * Un nouveau modèle du catalogue reste par prudence à `false` tant que son
 * support vision n'a pas été vérifié individuellement — mieux vaut refuser
 * une pièce jointe à tort que l'envoyer à un modèle qui ne la lira pas.
 */
const VISION_CAPABLE_MODELS: Record<AssistantModel, boolean> = {
  "mistral/ministral-14b": true,
  "mistral/mistral-small": true,
  "mistral/mistral-medium-3.5": true,
  "mistral/mistral-large-3": true,
  "mistral/mistral-large-4": true,
  "mistral/mistral-5-flash": true,
  "mistral/mistral-5-nano": true,
  "mistral/ministral-8b": true,
  "mistral/ministral-3b": true,
  "anthropic/claude-haiku-5.5": true,
  "anthropic/claude-sonnet-5.5": true,
  "anthropic/claude-opus-5.5": true,
  "openai/gpt-5.5": true,
  "google/gemini-3-flash": true,
  "spacexai/grok-4.6": true,
};

/** Vrai si le modèle lit les images jointes à un message. */
export function isVisionCapableModel(model: string): boolean {
  const known = toAssistantModel(model);
  return known !== null && VISION_CAPABLE_MODELS[known];
}

/**
 * Modèle qui répond à la place d'un modèle incapable de lire une image jointe.
 *
 * Mistral parce qu'il est souverain (§13.4.6) : la bascule se fait sans rien
 * demander, elle ne doit donc jamais faire sortir d'Europe des données qu'un
 * choix de l'utilisateur y aurait gardées.
 */
export const VISION_FALLBACK_MODEL: AssistantModel = "mistral/ministral-14b";

/**
 * Modèle à interroger quand le fil porte une image (§13.4.1).
 *
 * Joindre une photo relève de l'application, pas d'un réglage : refuser
 * l'envoi en demandant de changer de modèle renvoyait l'utilisateur à un choix
 * technique qu'il n'a pas à connaître — signalé en usage réel. Un modèle hors
 * catalogue, dont on ne sait rien, est traité comme ne lisant pas les images.
 */
export function modelReadingImages(model: string): string {
  return isVisionCapableModel(model) ? model : VISION_FALLBACK_MODEL;
}

/**
 * Modèles proposés à l'utilisateur dans ses réglages (§5.1).
 *
 * Liste fermée, et non un champ libre : l'identifiant `éditeur/modèle` du
 * Gateway est du jargon, et le §13.4.4 tient le produit hors du vocabulaire
 * technique. Ajouter un modèle se fait ici, en deux endroits que le
 * compilateur garde synchronisés.
 *
 * Cinq éditeurs plutôt que cinq variantes d'un même : la liste se lit alors
 * comme cinq choix distincts, là où « Mistral Small » et « Mistral Medium »
 * demanderaient de savoir ce qui les sépare.
 *
 * ⚠️ Sonar cherche sur le web et raisonne avant de répondre, ce qui a deux
 * conséquences que les autres n'ont pas : la première réponse tarde davantage,
 * et les appels d'outils n'y sont pas acquis. Un modèle qui n'en produit pas
 * laisse la conversation utilisable mais l'assistant muet — plus une seule
 * proposition (§12.1). À éprouver avant de le donner à quelqu'un qui compte
 * dessus.
 *
 * Les identifiants sont ceux du catalogue du Gateway, à ne pas composer de
 * mémoire — `mistral/mistral-large` par exemple n'existe pas.
 */
const ASSISTANT_MODEL_IDS = [
  // Tous les modèles de conversation Mistral du catalogue, en tête (Yann, 18 décembre) : souverains
  // (§13.4.6). `ministral-14b` reste le premier, c'est « Mistral » tout court.
  "mistral/ministral-14b",
  "mistral/mistral-small",
  "mistral/mistral-medium-3.5",
  "mistral/mistral-large-3",
  "mistral/mistral-large-4",
  "mistral/mistral-5-flash",
  "mistral/mistral-5-nano",
  "mistral/ministral-8b",
  "mistral/ministral-3b",
  "anthropic/claude-haiku-5.5",
  "anthropic/claude-sonnet-5.5",
  "anthropic/claude-opus-5.5",
  "openai/gpt-5.5",
  "google/gemini-3-flash",
  "spacexai/grok-4.6",
] as const;

export const assistantModelSchema = z.enum(ASSISTANT_MODEL_IDS);
export type AssistantModel = z.infer<typeof assistantModelSchema>;

/**
 * Ce que les réglages affichent de chaque modèle.
 *
 * `benefit` s'adresse à quelqu'un qui ne connaît rien aux modèles de langage :
 * il dit à quoi sert ce choix, pas comment le modèle est construit. Ni taille,
 * ni éditeur, ni performance chiffrée — rien qu'on ne saurait vérifier soi-même
 * en s'en servant.
 *
 * Un `Record` et non un tableau : le compilateur refuse alors qu'un modèle
 * entre dans la liste sans qu'on ait écrit ce qu'il apporte.
 */
const ASSISTANT_MODEL_DETAILS: Record<
  AssistantModel,
  { label: string; benefit: string; free: boolean }
> = {
  "mistral/ministral-14b": {
    label: "Mistral",
    benefit: "Bon équilibre entre vitesse et finesse, au quotidien.",
    free: true,
  },
  "mistral/mistral-small": {
    label: "Mistral Small",
    benefit: "Rapide et économe, hébergé en Europe.",
    free: true,
  },
  "mistral/mistral-medium-3.5": {
    label: "Mistral Medium",
    benefit: "Plus fin que Mistral Small, tout en restant rapide.",
    free: true,
  },
  "mistral/mistral-large-3": {
    label: "Mistral Large",
    benefit: "Le plus fin des modèles européens, un peu plus lent.",
    free: true,
  },
  "mistral/mistral-large-4": {
    label: "Mistral Large 4",
    benefit: "Le plus récent des grands modèles européens, en préversion.",
    free: false,
  },
  "mistral/mistral-5-flash": {
    label: "Mistral 5 Flash",
    benefit: "Nouvelle génération, rapide et réfléchi, en préversion.",
    free: false,
  },
  "mistral/mistral-5-nano": {
    label: "Mistral 5 Nano",
    benefit: "Nouvelle génération, très économe, en préversion.",
    free: true,
  },
  "mistral/ministral-8b": {
    label: "Ministral 8B",
    benefit: "Léger et rapide, pour les échanges courts.",
    free: true,
  },
  "mistral/ministral-3b": {
    label: "Ministral 3B",
    benefit: "Le plus léger, pour des réponses immédiates.",
    free: true,
  },
  "anthropic/claude-haiku-5.5": {
    label: "Claude Haiku",
    benefit: "Rapide et précis, pour le quotidien.",
    free: false,
  },
  "anthropic/claude-sonnet-5.5": {
    label: "Claude Sonnet",
    benefit: "Très bon pour organiser, rédiger et suivre des consignes.",
    free: false,
  },
  "anthropic/claude-opus-5.5": {
    label: "Claude Opus",
    benefit: "Le plus réfléchi, pour les demandes complexes. Plus lent.",
    free: false,
  },
  "openai/gpt-5.5": {
    label: "GPT",
    benefit: "Polyvalent : il s'en sort sur à peu près tout.",
    free: false,
  },
  "google/gemini-3-flash": {
    label: "Gemini Flash",
    benefit: "Rapide, et solide sur les longues demandes.",
    free: false,
  },
  "spacexai/grok-4.6": {
    label: "Grok",
    benefit: "Un ton plus direct, moins policé que les autres.",
    free: false,
  },
};

export type AssistantModelChoice = {
  id: AssistantModel;
  label: string;
  benefit: string;
  /**
   * Accessible sans crédit AI Gateway (palier gratuit du Gateway). Relevé le 20 décembre sur le
   * catalogue du Gateway (`availableToFreeTier`) : à revoir quand Vercel le change ou quand le
   * compte achète du crédit.
   */
  free: boolean;
  /** Hébergement et opérateur en France/UE — affiché tel quel (§13.4.6). */
  sovereign: boolean;
};

/**
 * Catalogue ordonné, tel que les réglages le présentent.
 *
 * L'ordre est celui de `ASSISTANT_MODEL_IDS` : un `Record` n'en porte aucun,
 * et l'ordre d'affichage est une décision de conception, pas un hasard
 * d'itération.
 */
export const ASSISTANT_MODELS: readonly AssistantModelChoice[] = ASSISTANT_MODEL_IDS.map((id) => ({
  id,
  ...ASSISTANT_MODEL_DETAILS[id],
  sovereign: isSovereignModel(id),
}));

/**
 * Modèle enregistré, ou `null` si la valeur ne désigne plus rien de proposé.
 *
 * Retirer un modèle du catalogue ne doit pas rendre illisible le profil de
 * ceux qui l'avaient choisi : ils retombent sur le modèle du serveur, sans
 * rien à réparer en base.
 */
export function toAssistantModel(value: unknown): AssistantModel | null {
  const parsed = assistantModelSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/**
 * Entrée du catalogue qui représente un modèle servi, ou `null` si aucun
 * éditeur ne correspond.
 *
 * `LLM_MODEL` peut désigner un modèle hors catalogue, pour l'éprouver avant de
 * le proposer. Les réglages ne cochaient alors rien, comme si aucun modèle ne
 * répondait. Le catalogue proposant un modèle par éditeur, le modèle servi est
 * rattaché à celui de son éditeur : c'est bien « Mistral » qui répond.
 */
export function toCatalogueModel(model: string): AssistantModel | null {
  const known = toAssistantModel(model);
  if (known) return known;

  const creator = model.split("/")[0];
  return ASSISTANT_MODEL_IDS.find((id) => id.split("/")[0] === creator) ?? null;
}

/**
 * Préférences du panneau de paramètres de la maquette : nom et couleur de
 * l'assistant, thème, périmètre du mode assistant.
 */
/**
 * Fuseau que `Intl` sait manipuler.
 *
 * Une valeur inconnue ferait lever chaque datation côté serveur et emporterait
 * le tour de dialogue avec elle : on la refuse à l'écriture plutôt que de la
 * rattraper à chaque lecture.
 */
export const timezoneSchema = z
  .string()
  .min(1)
  .max(64)
  .refine(isKnownTimezone, "Fuseau horaire inconnu.");

function isKnownTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: value });
    return true;
  } catch {
    // Fuseau inconnu, ou moteur sans `Intl` — Hermes n'embarque pas toujours
    // le catalogue complet. Seul le premier cas est une erreur de saisie ; le
    // second n'a simplement rien à vérifier.
    return typeof Intl === "undefined";
  }
}

/** Vues du calendrier — `todo` déroule les listes du mois, jour après jour. */
export const calendarViewSchema = z.enum(["day", "week", "month", "year", "todo"]);
export type CalendarViewChoice = z.infer<typeof calendarViewSchema>;

/**
 * Taille du texte de l'application. Quatre crans plutôt qu'un curseur libre :
 * on choisit « plus grand », pas un pourcentage (§13.4.4).
 */
export const FONT_SCALES = ["small", "normal", "large", "xlarge"] as const;
export const fontScaleSchema = z.enum(FONT_SCALES);
export type FontScale = z.infer<typeof fontScaleSchema>;

/** Facteur appliqué à l'interface pour chaque cran. */
export const FONT_SCALE_FACTORS: Record<FontScale, number> = {
  small: 0.9,
  normal: 1,
  large: 1.15,
  xlarge: 1.3,
};

/**
 * Espacement des lignes d'une zone d'échange avec Jean-Claude (Réglages › Apparence) :
 * cinq crans, « normal » étant l'espacement d'origine de l'application. C'est l'écart
 * entre les lignes — titre, tâches, sous-tâches ; paragraphes et puces d'une réponse —
 * et non l'écart entre deux jours ni entre deux messages (Yann, 30 novembre).
 */
export const SPACING_LEVELS = ["tiny", "small", "normal", "large", "xlarge"] as const;
export const spacingSchema = z.enum(SPACING_LEVELS);
export type Spacing = z.infer<typeof spacingSchema>;

/** Facteur appliqué à l'écart entre les lignes de la zone pour chaque cran. */
export const SPACING_FACTORS: Record<Spacing, number> = {
  tiny: 0.7,
  small: 0.85,
  normal: 1,
  large: 1.25,
  xlarge: 1.5,
};

/**
 * Langues proposées pour l'assistant. Le français reste la langue de
 * l'interface tant qu'elle n'est pas traduite : aujourd'hui le réglage porte
 * sur ce que l'assistant répond.
 */
export const LANGUAGES = ["fr", "en", "es", "de", "it", "pt"] as const;
export const languageSchema = z.enum(LANGUAGES);
export type Language = z.infer<typeof languageSchema>;

/** Nom de la langue, écrit dans la langue elle-même — celui que l'utilisateur reconnaît. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  fr: "Français",
  en: "English",
  es: "Español",
  de: "Deutsch",
  it: "Italiano",
  pt: "Português",
};

export const userPreferencesSchema = z.object({
  /** L'assistant est renommable — « Jean-Claude » n'est que la valeur par défaut. */
  assistantName: z.string().trim().min(1).max(40).default(DEFAULT_ASSISTANT_NAME),
  assistantColor: hexColorSchema.default("#107FEA"),
  theme: themeSchema.default("system"),
  scope: assistantScopeSchema,
  /**
   * Fuseau IANA — indispensable au calcul des rappels du matin (A.10), et à
   * toute datation côté serveur : c'est dans cette horloge qu'il décide si une
   * échéance est déjà passée, et qu'il rend les dates au modèle.
   *
   * Permissif en lecture, contrairement à `updateUserProfileSchema` : un fuseau
   * écrit par une version antérieure ne doit pas rendre le profil illisible.
   */
  timezone: z.string().default("Europe/Paris"),
  /**
   * Modèle choisi par l'utilisateur (§5.1). `null` — le cas au premier
   * démarrage — laisse répondre celui que le serveur a retenu, ce qui permet
   * d'en changer par configuration sans réécrire les profils existants.
   */
  llmModel: assistantModelSchema.nullable().default(null),
  /** Bandeau du haut sur fond neutre plutôt que la couleur d'assistant adoucie. */
  flatBanner: z.boolean().default(true),
  /** Heures où l'après-midi et le soir commencent : le matin, le reste de la journée en découle. */
  dayPartBounds: dayPartBoundsSchema.default(DEFAULT_DAY_PART_BOUNDS),
  /**
   * Jean-Claude écrit dans son canal à l'heure d'un rappel. Vrai par défaut : un
   * rappel n'existe que si l'utilisateur en a demandé un.
   */
  remindInChannel: z.boolean().default(true),
  /** Un e-mail à l'heure d'un rappel, en plus du canal. La notification viendra à part. */
  remindByEmail: z.boolean().default(true),
  /** Vue sur laquelle le calendrier s'ouvre à chaque arrivée. */
  calendarDefaultView: calendarViewSchema.default("todo"),
  /** Taille du texte de l'application. */
  fontScale: fontScaleSchema.default("normal"),
  /** Espacement de la partie conversationnelle. */
  conversationSpacing: spacingSchema.default("normal"),
  /** Espacement de la Todo du calendrier. */
  todoSpacing: spacingSchema.default("normal"),
  /** Langue dans laquelle l'assistant répond. */
  language: languageSchema.default("fr"),
  /** Heure locale du point du matin. */
  morningBriefHour: morningBriefHourSchema.default(DEFAULT_MORNING_BRIEF_HOUR),
  /** Ville de la personne, pour la météo du point du matin ; vide tant qu'elle ne l'a pas donnée. */
  city: citySchema.nullable().default(null),
});

export type UserPreferences = z.infer<typeof userPreferencesSchema>;

/**
 * Contexte stable retenu sur l'utilisateur (§13.4.2).
 *
 * Sert à valider ce que l'assistant produit au terme de l'accueil (§6.3) ;
 * `userProfileSchema` reste plus permissif en lecture, pour qu'une mémoire
 * écrite par une version antérieure ne rende pas le profil illisible.
 */
export const userMemorySchema = z.string().trim().min(1).max(8_000);

export const userProfileSchema = z.object({
  id: uuidSchema,
  email: z.string().email(),
  displayName: z.string().trim().max(80).nullable(),
  /**
   * Contexte stable appris pendant l'onboarding conversationnel (§6.3, A.13)
   * puis enrichi au fil des échanges. Distinct du contexte ponctuel, qui vit
   * dans les conversations — cf. §13.4.2.
   */
  memory: z.string().max(8_000).nullable(),
  onboardingCompletedAt: isoDateTimeSchema.nullable(),
  preferences: userPreferencesSchema,
  /**
   * Membre de l'équipe, habilité à lire les retours des testeurs. Attribué à
   * la main en base, jamais depuis l'application.
   */
  isAdmin: z.boolean(),
  createdAt: isoDateTimeSchema,
});

export type UserProfile = z.infer<typeof userProfileSchema>;

/**
 * Ce que la page de réglages sait modifier aujourd'hui.
 *
 * Volontairement plus étroit que `userPreferencesSchema` : accepter des champs
 * que le serveur ignorerait ferait croire au client qu'ils ont été enregistrés.
 * `timezone` en reste dehors tant qu'aucun écran ne le pilote.
 *
 * `memory` et `onboardingCompletedAt` n'y entreront jamais : ils sont écrits
 * par le serveur au terme de la conversation d'accueil (§6.3), pas saisis.
 */
export const updateUserProfileSchema = z
  .object({
    displayName: z.string().trim().min(1).max(80),
    /**
     * Envoyé par l'appareil, pas saisi (§13.4.4 : rien à régler ici).
     *
     * Le serveur datait tout le monde en Europe/Paris faute de mieux ; un
     * appareil ailleurs voyait donc ses échéances basculer de jour et ses
     * listes « sans heure » devenir des rendez-vous nocturnes.
     */
    timezone: timezoneSchema,
    theme: themeSchema,
    assistantName: userPreferencesSchema.shape.assistantName,
    assistantColor: hexColorSchema,
    /**
     * Périmètre partiel : la page bascule un interrupteur à la fois, et les
     * capacités absentes du patch gardent la valeur enregistrée (A.10).
     */
    scope: assistantScopeSchema.partial(),
    /** `null` rend la main au modèle retenu par le serveur (§5.1). */
    llmModel: assistantModelSchema.nullable(),
    /** Bandeau du haut sur fond neutre plutôt que la couleur d'assistant adoucie. */
    flatBanner: z.boolean(),
    /** Toujours les deux bornes ensemble : le client les envoie telles qu'il les affiche. */
    dayPartBounds: dayPartBoundsSchema,
    /** Un rappel de rendez-vous arrive, ou non, dans le canal Jean-Claude. */
    remindInChannel: z.boolean(),
    /** Un rappel de rendez-vous arrive, ou non, par e-mail. */
    remindByEmail: z.boolean(),
    /** Vue sur laquelle le calendrier s'ouvre à chaque arrivée. */
    calendarDefaultView: calendarViewSchema,
    /** Taille du texte de l'application. */
    fontScale: fontScaleSchema,
    /** Espacement de la partie conversationnelle. */
    conversationSpacing: spacingSchema,
    /** Espacement de la Todo du calendrier. */
    todoSpacing: spacingSchema,
    /** Langue dans laquelle l'assistant répond. */
    language: languageSchema,
    /** Heure locale du point du matin. */
    morningBriefHour: morningBriefHourSchema,
    /** `null` efface la ville. */
    city: citySchema.nullable(),
  })
  .partial();

export type UpdateUserProfile = z.infer<typeof updateUserProfileSchema>;

/**
 * Charge utile d'une suggestion `update_settings` : les réglages que l'assistant
 * a le droit de proposer de changer.
 *
 * Liste fermée, tirée de `updateUserProfileSchema` : tout ce que les Réglages
 * proposent (Yann, 30 novembre : « le cerveau peut tout commander »), sauf ce
 * qui suit.
 * Le périmètre de l'assistant, le fuseau et l'identité n'y figurent jamais —
 * l'assistant ne règle pas lui-même ce qui borne son pouvoir. Le modèle y est
 * depuis le 29 décembre (Yann : « tout ») : toujours une proposition que
 * l'utilisateur voit et valide.
 *
 * Au moins un champ : une proposition qui ne change rien n'a rien à demander.
 */
/**
 * Réglages propres à l'appareil (voix), absents du profil : le serveur ne les enregistre pas, c'est
 * l'app qui les applique une fois la proposition acceptée (Yann, 29 décembre : « tu peux accélérer la
 * voix ? »). Les crans de vitesse sont ceux des Réglages › Voix.
 */
export const SPEECH_SPEED_IDS = ["slow", "normal", "fast", "faster"] as const;
export const deviceSettingsSchema = z
  .object({
    speechSpeed: z.enum(SPEECH_SPEED_IDS),
    /** Lire les réponses à voix haute. */
    voiceReply: z.boolean(),
    /** Me parler à l'ouverture de l'application. */
    voiceGreeting: z.boolean(),
  })
  .partial();
export type DeviceSettings = z.infer<typeof deviceSettingsSchema>;

export const updateSettingsPayloadSchema = updateUserProfileSchema
  .pick({
    llmModel: true,
    assistantName: true,
    assistantColor: true,
    theme: true,
    calendarDefaultView: true,
    fontScale: true,
    language: true,
    remindInChannel: true,
    remindByEmail: true,
    dayPartBounds: true,
    flatBanner: true,
    conversationSpacing: true,
    todoSpacing: true,
    morningBriefHour: true,
    city: true,
  })
  .extend({ device: deviceSettingsSchema.optional() })
  .refine(
    (payload) =>
      Object.entries(payload).some(([key, value]) =>
        key === "device"
          ? Object.values((value as DeviceSettings | undefined) ?? {}).some((v) => v !== undefined)
          : value !== undefined,
      ),
    "Au moins un réglage à changer.",
  );

export type UpdateSettingsPayload = z.infer<typeof updateSettingsPayloadSchema>;
