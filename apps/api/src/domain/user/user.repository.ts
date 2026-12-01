import {
  assistantScopeSchema,
  toAssistantModel,
  type AssistantScope,
  type CalendarViewChoice,
  type FontScale,
  type Spacing,
  type Language,
  type Theme,
} from "@jc/domain";
import { httpError } from "../../core/http.js";
import { admin, forUser } from "../../core/supabase/supabase.js";
import type { IUserRepository, ProfilePatch, ProfileRecord } from "./user.repository.interface.js";

/** Ligne Postgres — snake_case, telle que renvoyée par Supabase. */
type ProfileRow = {
  id: string;
  display_name: string | null;
  memory: string | null;
  onboarding_completed_at: string | null;
  assistant_name: string;
  assistant_color: string;
  theme: string;
  timezone: string;
  llm_model: string | null;
  assistant_scope: AssistantScope;
  flat_banner: boolean;
  day_part_afternoon_from: number;
  day_part_evening_from: number;
  remind_in_channel: boolean;
  remind_by_email: boolean;
  calendar_default_view: CalendarViewChoice;
  font_scale: FontScale;
  conversation_spacing: Spacing;
  todo_spacing: Spacing;
  language: Language;
  morning_brief_hour: number;
  city: string | null;
  created_at: string;
  /**
   * Ligne de `admins` embarquée par PostgREST : un objet quand elle existe,
   * `null` sinon. La RLS n'en laisse voir que la sienne.
   */
  admins: { user_id: string } | { user_id: string }[] | null;
};

/**
 * Le mapping snake_case ↔ camelCase est confiné ici.
 *
 * Les préférences sont recomposées en un objet : elles vivent à plat en base —
 * une colonne par réglage se migre et s'indexe plus facilement qu'un jsonb —
 * mais le client les manipule groupées, comme le décrit `userProfileSchema`.
 */
function toEntity(row: ProfileRow): ProfileRecord {
  return {
    id: row.id,
    displayName: row.display_name,
    memory: row.memory,
    onboardingCompletedAt: row.onboarding_completed_at,
    createdAt: row.created_at,
    preferences: {
      assistantName: row.assistant_name,
      assistantColor: row.assistant_color,
      theme: row.theme as Theme,
      timezone: row.timezone,
      // Un modèle retiré du catalogue depuis le choix de l'utilisateur est relu
      // comme « celui du serveur », plutôt que de rendre le profil illisible.
      llmModel: toAssistantModel(row.llm_model),
      // Relu avec ses valeurs par défaut : un réglage ajouté depuis l'enregistrement
      // du compte (le point de l'après-midi) est absent de la colonne, et l'écran
      // l'afficherait activé alors qu'il est coupé d'office.
      scope: toScope(row.assistant_scope),
      flatBanner: row.flat_banner,
      remindInChannel: row.remind_in_channel,
      remindByEmail: row.remind_by_email,
      calendarDefaultView: row.calendar_default_view,
      fontScale: row.font_scale,
      conversationSpacing: row.conversation_spacing,
      todoSpacing: row.todo_spacing,
      language: row.language,
      morningBriefHour: row.morning_brief_hour,
      city: row.city,
      dayPartBounds: {
        afternoonFrom: row.day_part_afternoon_from,
        eveningFrom: row.day_part_evening_from,
      },
    },
    // Tableau si PostgREST ne reconnaît pas la relation un-à-un (clé primaire
    // sur la clé étrangère) : les deux formes disent la même chose.
    isAdmin: Array.isArray(row.admins) ? row.admins.length > 0 : row.admins !== null,
  };
}

const COLUMNS =
  "id, display_name, memory, onboarding_completed_at, assistant_name, assistant_color, theme, timezone, llm_model, assistant_scope, flat_banner, day_part_afternoon_from, day_part_evening_from, remind_in_channel, remind_by_email, calendar_default_view, font_scale, conversation_spacing, todo_spacing, language, morning_brief_hour, city, created_at, admins(user_id)";

export const userRepository: IUserRepository = {
  async findById(userId, accessToken) {
    const { data, error } = await forUser(accessToken)
      .from("profiles")
      .select(COLUMNS)
      .eq("id", userId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    return data ? toEntity(data as unknown as ProfileRow) : null;
  },

  async update(userId, patch: ProfilePatch, accessToken) {
    // Un `undefined` doit laisser la colonne intacte ; on ne construit donc le
    // payload qu'à partir des clés fournies.
    const payload: Record<string, unknown> = {};
    if (patch.displayName !== undefined) payload["display_name"] = patch.displayName;
    if (patch.theme !== undefined) payload["theme"] = patch.theme;
    if (patch.assistantName !== undefined) payload["assistant_name"] = patch.assistantName;
    if (patch.assistantColor !== undefined) payload["assistant_color"] = patch.assistantColor;
    if (patch.timezone !== undefined) payload["timezone"] = patch.timezone;
    // `null` est ici une valeur choisie — « rends la main au serveur » — et non
    // l'absence de réglage : elle doit donc bien être écrite.
    if (patch.llmModel !== undefined) payload["llm_model"] = patch.llmModel;
    // Le périmètre arrive complet du Service : l'écrire remplace le `jsonb`
    // entier, ce qui est la sémantique attendue ici.
    if (patch.scope !== undefined) payload["assistant_scope"] = patch.scope;
    if (patch.flatBanner !== undefined) payload["flat_banner"] = patch.flatBanner;
    if (patch.remindInChannel !== undefined) payload["remind_in_channel"] = patch.remindInChannel;
    if (patch.remindByEmail !== undefined) payload["remind_by_email"] = patch.remindByEmail;
    if (patch.calendarDefaultView !== undefined)
      payload["calendar_default_view"] = patch.calendarDefaultView;
    if (patch.fontScale !== undefined) payload["font_scale"] = patch.fontScale;
    if (patch.conversationSpacing !== undefined)
      payload["conversation_spacing"] = patch.conversationSpacing;
    if (patch.todoSpacing !== undefined) payload["todo_spacing"] = patch.todoSpacing;
    if (patch.language !== undefined) payload["language"] = patch.language;
    if (patch.morningBriefHour !== undefined)
      payload["morning_brief_hour"] = patch.morningBriefHour;
    if (patch.city !== undefined) payload["city"] = patch.city;
    if (patch.dayPartBounds !== undefined) {
      payload["day_part_afternoon_from"] = patch.dayPartBounds.afternoonFrom;
      payload["day_part_evening_from"] = patch.dayPartBounds.eveningFrom;
    }

    return write(userId, payload, accessToken);
  },

  async completeOnboarding(userId, memory, accessToken) {
    const payload: Record<string, unknown> = { onboarding_completed_at: new Date().toISOString() };
    if (memory !== null) payload["memory"] = memory;

    return write(userId, payload, accessToken);
  },

  /**
   * **Exception documentée** à la règle 100-api / `core/supabase/supabase.ts`
   * (« `admin` contourne les RLS, réservé aux traitements système, jamais
   * dans un chemin déclenché par une requête HTTP ») : GoTrue n'expose la
   * suppression d'un compte que via l'API Admin (clé service_role), et
   * `auth.users` n'a pas de policy RLS à respecter — `forUser` n'a ici aucune
   * prise possible, il n'existe pas d'alternative respectant la règle à la
   * lettre.
   *
   * Isolée à cette seule méthode plutôt que laissée comme un simple
   * commentaire : `userId` est toujours `owner.id`, posé par le middleware
   * depuis le token vérifié, jamais un `:id` de route (voir user.routes.ts) —
   * pas de fuite possible entre comptes malgré le contournement des RLS.
   *
   * Rien d'autre à supprimer ici : la cascade du schéma SQL sur
   * `auth.users(id) on delete cascade` efface profil, dossiers,
   * conversations, messages, todolistes, calendrier, suggestions et feedback.
   */
  async deleteAccount(userId) {
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) throw new Error(error.message);
  },
};

/** Écriture partielle sur `profiles`, commune aux deux mises à jour. */
async function write(
  userId: string,
  payload: Record<string, unknown>,
  accessToken: string,
): Promise<ProfileRecord> {
  const { data, error } = await forUser(accessToken)
    .from("profiles")
    .update(payload)
    .eq("id", userId)
    .select(COLUMNS)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw httpError(404, "Profil introuvable.");
  return toEntity(data as unknown as ProfileRow);
}

/** Le périmètre enregistré, complété de ses défauts ; illisible, il retombe sur les défauts. */
function toScope(stored: unknown): AssistantScope {
  const parsed = assistantScopeSchema.safeParse(stored ?? {});
  return parsed.success ? parsed.data : assistantScopeSchema.parse({});
}
