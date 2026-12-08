/** Une boîte à passer en revue, avec son mot de passe chiffré (déchiffré le temps d'un appel). */
export type BinAccount = {
  id: string;
  host: string;
  address: string;
  passwordEncrypted: string;
};

/** Toutes les boîtes reliées, tous utilisateurs confondus : lecture système, jamais pour une requête HTTP. */
export interface IMailBinAccounts {
  listAll(): Promise<BinAccount[]>;
}
