-- Lignes vides laissées à la main devant une tâche (Todo, demande de Yann du 18 décembre).
--
-- Un espace n'est pas une tâche : stocké comme une ligne au titre vide, il serait compté
-- partout (« 5 tâches sur 5 », liste terminée, rappels). Chaque tâche retient donc le nombre
-- d'espaces placés avant elle ; il voyage avec elle quand on la déplace ou qu'on coche une voisine.
-- Idempotent. À passer AVANT de déployer l'API : elle lit cette colonne.
alter table public.tasks
  add column if not exists gap_before smallint not null default 0
  check (gap_before between 0 and 10);
