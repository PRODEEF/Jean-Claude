-- ═══════════════════════════════════════════════════════════════════════════
-- Les quatre documents d'une réunion, modifiables
--
-- Résumé court, résumé détaillé, actions à mener, transcript complet : chacun est un texte que
-- l'utilisateur relit et corrige (demande de Yann, 29 décembre). Un seul texte par type et par
-- réunion. Supprimés avec la conversation ou le compte.
--
-- Idempotent.
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists public.meeting_documents (
  conversation_id uuid        not null references public.conversations(id) on delete cascade,
  kind            text        not null check (kind in ('short', 'detailed', 'actions', 'transcript')),
  user_id         uuid        not null references auth.users(id) on delete cascade,
  content         text        not null default '' check (char_length(content) <= 200000),
  updated_at      timestamptz not null default now(),
  primary key (conversation_id, kind)
);

create index if not exists meeting_documents_user_idx
  on public.meeting_documents (user_id);

alter table public.meeting_documents enable row level security;

do $do$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'public' and tablename = 'meeting_documents'
       and policyname = 'meeting_documents_owner'
  ) then
    create policy meeting_documents_owner on public.meeting_documents
      for all to authenticated
      using (user_id = auth.uid())
      with check (user_id = auth.uid());
  end if;
end;
$do$;
