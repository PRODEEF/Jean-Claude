/**
 * Configuration applicative.
 *
 * Résolue une seule fois, à l'import : une variable requise manquante fait
 * échouer le démarrage plutôt que de produire une erreur 500 au premier appel.
 */

function required(key: string): string {
  const value = process.env[key];
  if (!value?.trim()) {
    throw new Error(`Variable d'environnement requise manquante : ${key}`);
  }
  return value.trim();
}

function optional(key: string, fallback: string): string {
  return process.env[key]?.trim() || fallback;
}

const corsOrigin = process.env["CORS_ORIGIN"]?.trim();
if (optional("NODE_ENV", "development") === "production" && (!corsOrigin || corsOrigin === "*")) {
  throw new Error("CORS_ORIGIN doit être défini explicitement en production.");
}

export const config = {
  port: parseInt(optional("PORT", "3000"), 10),

  /** Origines autorisées, séparées par des virgules. `*` en dev uniquement. */
  corsOrigin: corsOrigin || "*",

  // ── Supabase ─────────────────────────────────────────────────────────────
  supabaseUrl: required("SUPABASE_URL"),
  supabaseAnonKey: required("SUPABASE_ANON_KEY"),
  supabaseServiceRoleKey: required("SUPABASE_SERVICE_ROLE_KEY"),

  // ── Moteur IA (§5.1) ─────────────────────────────────────────────────────
  // Tout passe par Vercel AI Gateway : une seule clé, et `llmModel` de la forme
  // `éditeur/modèle` désigne le moteur. Passer de Claude à Mistral ou à DeepSeek
  // se fait en changeant `LLM_MODEL`, sans toucher au code.
  aiGatewayApiKey: required("AI_GATEWAY_API_KEY"),

  // Modèle servi tant que l'utilisateur n'en a pas choisi un dans ses réglages
  // (§5.1). Pris dans le catalogue de `@jc/domain` : un défaut hors catalogue
  // ne correspond à aucune option du sélecteur, qui affiche alors une liste
  // sans rien de coché.
  llmModel: optional("LLM_MODEL", "mistral/ministral-14b"),

  // Juge, dans un groupe, s'il y a lieu de prendre la parole. Appelé après
  // chaque pause de la discussion pour un simple oui ou non : un petit modèle
  // suffit, et le choix de l'utilisateur ne s'applique qu'à la réponse.
  llmDecisionModel: optional("LLM_DECISION_MODEL", "mistral/ministral-8b"),

  // ── Courrier (invitations d'espace) ──────────────────────────────────────
  // Vide : l'invitation reste dans l'application, aucun e-mail ne part.
  // `RESEND_FROM` doit être une adresse vérifiée chez Resend.
  resendApiKey: process.env["RESEND_API_KEY"]?.trim() ?? "",
  resendFrom: process.env["RESEND_FROM"]?.trim() ?? "",
  // ── Planificateur (rappels de rendez-vous) ───────────────────────────────
  // Vide : la route des rappels refuse tout appel, rien ne part. Vercel l'envoie
  // de lui-même en `Authorization: Bearer` quand cette variable existe.
  cronSecret: process.env["CRON_SECRET"]?.trim() ?? "",
  // ── Messagerie ───────────────────────────────────────────────────────────
  // Clé de 32 octets en base 64 qui chiffre le mot de passe des boîtes mail
  // reliées. Vide : la messagerie refuse de relier une boîte, rien n'est écrit.
  mailEncryptionKey: process.env["MAIL_ENCRYPTION_KEY"]?.trim() ?? "",
  // Seconde Corbeille des mails : tant que cette variable n'est pas « true », la passe quotidienne
  // se contente de compter ce qu'elle effacerait, sans rien supprimer (première semaine).
  mailBinPurgeLive: process.env["MAIL_BIN_PURGE_LIVE"]?.trim() === "true",
  /** Adresse publique de l'app, pour le lien dans l'e-mail d'invitation. */
  appUrl: (process.env["APP_URL"]?.trim() ?? "").replace(/\/$/, ""),
} as const;
