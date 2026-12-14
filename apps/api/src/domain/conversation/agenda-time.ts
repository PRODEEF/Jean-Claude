/**
 * Repère de temps d'une ligne d'agenda, par rapport à maintenant.
 *
 * Calculé ici plutôt que laissé au modèle : à « il est 16h, que reste-t-il ? » il comptait les
 * listes de la journée entière (Yann, 14 décembre : 46 tâches « à cocher » alors que la moitié
 * était passée). Une ligne marquée « passé » ou « dans 48 min » ne se prête plus à l'erreur.
 */
export function describeDelay(minutes: number): string {
  const abs = Math.abs(Math.round(minutes));
  const hours = Math.floor(abs / 60);
  const rest = abs % 60;
  const span =
    hours === 0
      ? `${rest} min`
      : rest === 0
        ? `${hours} h`
        : `${hours} h ${String(rest).padStart(2, "0")}`;
  if (abs === 0) return "maintenant";
  return minutes > 0 ? `dans ${span}` : `passé depuis ${span}`;
}
