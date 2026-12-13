-- Réunion et Visio : deux sections de la barre latérale, chacune rangeant des conversations
-- (demande de Yann, 13 décembre). Une réunion ou une visio est une conversation comme les
-- autres, d'un type propre pour qu'elle ne se mêle pas aux conversations classiques.
alter table public.conversations drop constraint conversations_kind_check;
alter table public.conversations
  add constraint conversations_kind_check
  check (kind in ('chat', 'assistant', 'group', 'meeting', 'visio'));
