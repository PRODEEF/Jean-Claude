import { forUser } from "../../core/supabase/supabase.js";
import type { IRemovalAnnouncementRepository } from "./removal-announcement.repository.interface.js";

export const removalAnnouncementRepository: IRemovalAnnouncementRepository = {
  async claimPending(userId, accessToken) {
    // La mise à jour ne touche que les lignes pas encore annoncées et rend celles qu'elle a
    // touchées : c'est ce qui dit exactement ce qu'il reste à annoncer.
    const { data, error } = await forUser(accessToken)
      .from("workspace_removals")
      .update({ announced_at: new Date().toISOString() })
      .eq("user_id", userId)
      .is("announced_at", null)
      .select("workspace_name");

    if (error) throw new Error(error.message);
    return (data as unknown as { workspace_name: string }[]).map((row) => ({
      workspaceName: row.workspace_name,
    }));
  },
};
