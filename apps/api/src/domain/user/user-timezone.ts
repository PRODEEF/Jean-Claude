import { userPreferencesSchema, type UserPreferences } from "@jc/domain";
import type { IUserRepository } from "./user.repository.interface.js";

/** Fuseau retenu quand le profil est illisible — celui du schéma partagé. */
const DEFAULT_TIMEZONE: UserPreferences["timezone"] =
  userPreferencesSchema.shape.timezone.parse(undefined);

/**
 * Fuseau du profil, ou celui du schéma partagé quand le profil est illisible.
 *
 * C'est dans ce fuseau que se lisent les séries : « tous les jeudis à 18h »
 * est une heure murale, pas un instant UTC.
 */
export async function timezoneOf(
  users: IUserRepository,
  userId: string,
  accessToken: string,
): Promise<string> {
  const profile = await users.findById(userId, accessToken);
  return profile?.preferences.timezone ?? DEFAULT_TIMEZONE;
}
