-- Supprimer un espace de collaboration : réservé à ses admins.
-- Les conversations, membres et invitations de l'espace partent avec lui
-- (clés étrangères `on delete cascade`).
create policy workspaces_admin_delete on public.workspaces for delete
  using (public.is_workspace_admin(id));
