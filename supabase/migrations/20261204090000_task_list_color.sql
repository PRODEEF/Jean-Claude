-- ═══════════════════════════════════════════════════════════════════════════
-- Couleur d'un rendez-vous ou d'une liste
--
-- L'utilisateur peut donner une couleur à une liste datée (un rendez-vous, depuis
-- la fusion rendez-vous / todo), comme dans Google Agenda (demande de Yann,
-- 3 décembre). `null` veut dire « Par défaut » : la couleur d'assistant choisie
-- dans les réglages, sans qu'on la recopie ici — si l'utilisateur change de
-- couleur d'assistant, tout ce qui est « par défaut » suit.
--
-- Une couleur hexadécimale sur 6 chiffres (« #16A34A ») : l'app propose une palette
-- fixe, mais la base n'a pas à la connaître, ce qui laisse la palette évoluer sans
-- migration. Les anciens rendez-vous de `calendar_events` ne sont pas concernés :
-- ils deviennent des listes au basculement (`supabase/cutover`).
--
-- Colonne nullable : les listes existantes restent « par défaut », rien à remplir.
-- Les RLS de `task_lists` couvrent la colonne ; idempotent.
--
-- À passer AVANT de déployer l'API : elle lira `color`, et sans la colonne la
-- lecture des listes échouerait.
-- ═══════════════════════════════════════════════════════════════════════════

alter table public.task_lists
  add column if not exists color text;

do $do$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'task_lists_color_hex'
       and conrelid = 'public.task_lists'::regclass
  ) then
    alter table public.task_lists
      add constraint task_lists_color_hex
      check (color is null or color ~ '^#[0-9A-Fa-f]{6}$');
  end if;
end;
$do$;
