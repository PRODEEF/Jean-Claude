import { forUser } from "../../core/supabase/supabase.js";
import type { IInvitationAnnouncementRepository } from "./invitation-announcement.repository.interface.js";

export const invitationAnnouncementRepository: IInvitationAnnouncementRepository = {
  async claim(invitationIds, userId, accessToken) {
    if (invitationIds.length === 0) return [];

    // `ignoreDuplicates` : une invitation déjà annoncée est écartée et ne revient pas dans la
    // réponse, ce qui dit exactement celles qui sont à annoncer maintenant.
    const { data, error } = await forUser(accessToken)
      .from("invitation_announcements")
      .upsert(
        invitationIds.map((invitationId) => ({ invitation_id: invitationId, user_id: userId })),
        { onConflict: "invitation_id", ignoreDuplicates: true },
      )
      .select("invitation_id");

    if (error) throw new Error(error.message);
    return (data as unknown as { invitation_id: string }[]).map((row) => row.invitation_id);
  },
};
