-- ═══════════════════════════════════════════════════════════════════════════
-- Sous-tâches d'une série : cochées date par date
--
-- Les tâches d'une liste qui se répète appartiennent à la série, pas à une date :
-- cocher « SCRAPP » le lundi la cochait pour tous les lundis (Yann, 4 décembre :
-- « quand je clique sur une sous-tâche, cela sélectionne celles de la tâche
-- d'après »). L'état d'une tâche à UNE date se range ici, avec le reste de ce qui
-- arrive à cette date (`done_at`, `moved_to`, `cancelled`).
--
--   · `done_task_ids` : identifiants des tâches de la liste cochées à cette date.
--
-- Une tâche absente du tableau n'est pas cochée à cette date ; l'état `done` des
-- tâches de la série elle-même n'est plus lu pour une liste qui se répète.
--
-- Colonne non nulle, vide par défaut : les occurrences existantes n'ont rien de
-- coché, rien à remplir. Les RLS de `task_list_occurrences` couvrent la colonne ;
-- idempotent.
--
-- À passer AVANT de déployer l'API : elle lira `done_task_ids`, et sans la colonne
-- la lecture des occurrences échouerait.
-- ═══════════════════════════════════════════════════════════════════════════

alter table public.task_list_occurrences
  add column if not exists done_task_ids uuid[] not null default '{}';
