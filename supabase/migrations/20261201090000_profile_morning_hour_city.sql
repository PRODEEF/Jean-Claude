-- ═══════════════════════════════════════════════════════════════════════════
-- Point du matin : son heure, et la ville de la personne
--
-- `profiles.morning_brief_hour` : heure locale où part le point du matin (8 h
-- jusqu'ici, en dur). De 5 h à 11 h : il peut partir jusqu'à midi.
-- `profiles.city` : ville de la personne, pour la météo du point du matin à
-- venir. Vide tant qu'elle ne l'a pas donnée. Idempotent.
-- ═══════════════════════════════════════════════════════════════════════════

alter table public.profiles
  add column if not exists morning_brief_hour smallint not null default 8
  check (morning_brief_hour between 5 and 11);

alter table public.profiles
  add column if not exists city text
  check (city is null or char_length(city) between 1 and 80);
