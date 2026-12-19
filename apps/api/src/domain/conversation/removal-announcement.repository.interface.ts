export interface IRemovalAnnouncementRepository {
  /**
   * Les espaces dont `userId` a été retiré et que Jean-Claude ne lui a pas encore dits, marqués
   * comme annoncés dans le même geste : deux ouvertures du canal en même temps ne le disent
   * pas deux fois.
   */
  claimPending(userId: string, accessToken: string): Promise<{ workspaceName: string }[]>;
}
