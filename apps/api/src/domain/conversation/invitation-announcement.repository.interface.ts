export interface IInvitationAnnouncementRepository {
  /**
   * Réserve l'annonce de ces invitations pour `userId`, et rend celles qui ne l'étaient pas encore :
   * une invitation déjà annoncée n'est pas rendue.
   */
  claim(invitationIds: string[], userId: string, accessToken: string): Promise<string[]>;
}
