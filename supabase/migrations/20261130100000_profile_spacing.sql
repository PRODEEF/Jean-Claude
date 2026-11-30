-- ═══════════════════════════════════════════════════════════════════════════
-- Apparence : espacement des zones d'échange avec Jean-Claude
--
-- `profiles.conversation_spacing` : espacement de la partie conversationnelle.
-- `profiles.todo_spacing`         : espacement de la Todo du calendrier.
-- Cinq crans, « normal » étant l'espacement d'origine. Idempotent.
-- ═══════════════════════════════════════════════════════════════════════════

alter table public.profiles
  add column if not exists conversation_spacing text not null default 'normal'
  check (conversation_spacing in ('tiny', 'small', 'normal', 'large', 'xlarge'));

alter table public.profiles
  add column if not exists todo_spacing text not null default 'normal'
  check (todo_spacing in ('tiny', 'small', 'normal', 'large', 'xlarge'));
