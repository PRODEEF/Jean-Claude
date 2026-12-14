-- ═══════════════════════════════════════════════════════════════════════════
-- Invitations annoncées par Jean-Claude dans le canal permanent
--
-- Quand une personne a une invitation en attente, Jean-Claude le lui dit dans son canal
-- (demande de Yann, 13 décembre). Cette table retient les invitations déjà annoncées : une
-- invitation n'est dite qu'une fois, même si le canal est rouvert dix fois.
--
--   · `invitation_id` : clé primaire — l'insertion échoue (ou est ignorée) si l'invitation a déjà
--     été annoncée, ce qui sert aussi de verrou entre deux ouvertures simultanées.
--   · `user_id` : la personne à qui l'annonce a été faite.
--
-- RLS : chacun ne lit et n'écrit que ses propres annonces. Idempotent.
-- À passer AVANT de déployer l'API.
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists public.invitation_announcements (
  invitation_id uuid primary key references public.workspace_invitations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.invitation_announcements enable row level security;

drop policy if exists invitation_announcements_own_read on public.invitation_announcements;
create policy invitation_announcements_own_read on public.invitation_announcements
  for select using (user_id = (select auth.uid()));

drop policy if exists invitation_announcements_own_insert on public.invitation_announcements;
create policy invitation_announcements_own_insert on public.invitation_announcements
  for insert with check (user_id = (select auth.uid()));
