-- Prévenir une personne retirée d'un espace par un admin (demande de Yann, 18 décembre).
--
-- Un admin qui retire un membre écrit une ligne ici ; Jean-Claude le dit à cette personne dans son
-- canal permanent à sa prochaine ouverture, puis marque la ligne annoncée (`announced_at`).
--
--   · `workspace_name` est copié : l'espace peut être supprimé avant la reconnexion de la personne,
--     d'où aussi l'absence de clé étrangère sur `workspace_id`.
--   · Seul un admin de l'espace écrit (et en son nom) ; chacun ne lit et ne met à jour que ses lignes.
--
-- Idempotent. À passer AVANT de déployer l'API.
create table if not exists public.workspace_removals (
  id             uuid        primary key default gen_random_uuid(),
  user_id        uuid        not null references auth.users (id) on delete cascade,
  workspace_id   uuid        not null,
  workspace_name text        not null,
  removed_by     uuid        references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  announced_at   timestamptz
);

create index if not exists workspace_removals_pending_idx
  on public.workspace_removals (user_id) where announced_at is null;

alter table public.workspace_removals enable row level security;

drop policy if exists workspace_removals_own_read on public.workspace_removals;
create policy workspace_removals_own_read on public.workspace_removals
  for select using (user_id = (select auth.uid()));

drop policy if exists workspace_removals_own_update on public.workspace_removals;
create policy workspace_removals_own_update on public.workspace_removals
  for update using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists workspace_removals_admin_insert on public.workspace_removals;
create policy workspace_removals_admin_insert on public.workspace_removals
  for insert with check (
    removed_by = (select auth.uid()) and public.is_workspace_admin(workspace_id)
  );
