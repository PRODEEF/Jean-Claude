import { useCallback, useEffect } from "react";
import {
  keepPreviousData,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  INBOX_PATH,
  MAIL_MAX_PREVIEWS,
  mergeInboxes,
  type ConnectMailAccount,
  type MailAccount,
  type MailFolder,
  type MailMessageSummary,
  type MoveMail,
  type MoveMails,
  type MovedMail,
  type SendMailInput,
} from "@jc/domain";
import { api } from "@/shared/lib/api";

const ACCOUNTS_KEY = ["mail", "accounts"] as const;

/**
 * Les nouveaux mails arrivent seuls, mais chaque relecture coûte une connexion à la boîte, donc du
 * temps de calcul sur l'API (alerte Vercel, 8 décembre : 75 % du quota gratuit). La pastille se
 * relit toutes les 3 minutes, la liste ouverte aussi, les compteurs de dossiers toutes les 5. En
 * revenant sur l'onglet, tout est relu aussitôt : seul un onglet laissé de côté attend.
 */
const UNSEEN_REFRESH_MS = 3 * 60_000;
const LIST_REFRESH_MS = 3 * 60_000;
const COUNTS_REFRESH_MS = 5 * 60_000;

/** Ce qu'on demande d'une liste : combien, quoi chercher, et les non lus seulement. */
export type MailListParams = { limit: number; q: string; unseen: boolean };

/** Les boîtes reliées ; vide tant qu'aucune ne l'est. */
export function useMailAccounts() {
  return useQuery({ queryKey: ACCOUNTS_KEY, queryFn: () => api.mail.accounts() });
}

export function useConnectMail() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: ConnectMailAccount) => api.mail.connect(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["mail"] }),
  });
}

export function useDisconnectMail() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (accountId: string) => api.mail.disconnect(accountId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["mail"] }),
  });
}

/** Les non lus de chaque dossier : un appel au fournisseur par dossier, donc lu à part. */
function folderCountsQuery(accountId: string) {
  return {
    queryKey: ["mail", "folders", accountId, "counts"],
    queryFn: () => api.mail.folders(accountId),
    refetchInterval: COUNTS_REFRESH_MS,
  };
}

/**
 * Les dossiers d'une boîte, avec leurs non lus. La liste s'affiche dès qu'elle arrive ; les
 * compteurs la rejoignent ensuite (0 en attendant) : un dossier ne se fait plus attendre
 * pour des nombres qu'on ne lit pas encore.
 */
export function useMailFolders(accountId: string, enabled = true) {
  const structure = useQuery({
    queryKey: ["mail", "folders", accountId],
    queryFn: () => api.mail.folders(accountId, { counts: false }),
    enabled,
  });
  const counts = useQuery({ ...folderCountsQuery(accountId), enabled });

  const unseen = new Map((counts.data ?? []).map((folder) => [folder.path, folder.unseen]));
  const data: MailFolder[] | undefined = structure.data?.map((folder) => ({
    ...folder,
    unseen: unseen.get(folder.path) ?? 0,
  }));

  return { data, isPending: structure.isPending, isError: structure.isError };
}

/** Les non lus de la réception d'une boîte : une seule lecture partagée par sa pastille et par le total. */
function inboxUnseenQuery(accountId: string) {
  return {
    queryKey: ["mail", "unseen", accountId],
    queryFn: () => api.mail.unseen(accountId),
    refetchInterval: UNSEEN_REFRESH_MS,
  };
}

/** La pastille d'une boîte : le même nombre que celui qui entre dans « Tous les comptes ». */
export function useInboxUnseen(accountId: string): number {
  return useQuery(inboxUnseenQuery(accountId)).data?.unseen ?? 0;
}

/**
 * Non lus des boîtes de réception, toutes boîtes comprises : la pastille de
 * « Tous les comptes » et celle de l'entrée « Mails » de la barre latérale
 * (Yann, 30 novembre). Une seule commande par boîte (la boîte de réception), et non les compteurs
 * de tous ses dossiers : c'est ce qui tournait en continu pour une dizaine de boîtes.
 */
export function useMailUnseen(): number {
  const queryClient = useQueryClient();
  const accounts = useMailAccounts().data ?? [];
  const counts = useQueries({ queries: accounts.map((account) => inboxUnseenQuery(account.id)) });
  const unseenOf = (index: number) => counts[index]?.data?.unseen;

  // La pastille se met à jour partout, la liste seulement tant que son écran est ouvert : au clic,
  // elle montrait l'ancienne liste puis relisait la boîte une seconde plus tard (Yann, 8 décembre :
  // « la pastille dit 1 mais le mail n'est pas là »). Quand le compte d'une boîte monte, on relit sa
  // liste tout de suite, en arrière-plan.
  const signature = accounts.map((_account, index) => unseenOf(index) ?? "").join(",");
  useEffect(() => {
    accounts.forEach((account, index) => {
      const now = unseenOf(index);
      if (now === undefined) return;
      const before = lastUnseen.get(account.id);
      lastUnseen.set(account.id, now);
      if (before !== undefined && now > before) {
        void queryClient.refetchQueries({ queryKey: ["mail", "messages", account.id] });
      }
    });
    // `signature` résume les compteurs : relancer à chaque rendu relirait pour rien.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return counts.reduce((total, query) => total + (query.data?.unseen ?? 0), 0);
}

/** Dernier compte de non lus vu par boîte, partagé : plusieurs écrans lisent `useMailUnseen`, un seul doit relire la liste. */
const lastUnseen = new Map<string, number>();

/**
 * Les correspondants d'une boîte (envoyés et reçus récents), pour proposer des adresses pendant la
 * rédaction. Lus une fois et gardés dix minutes : le carnet se remplit tout seul, sans écran de gestion.
 */
export function useMailContacts(accountId: string) {
  return useQuery({
    queryKey: ["mail", "contacts", accountId],
    queryFn: () => api.mail.contacts(accountId),
    enabled: accountId !== "",
    staleTime: 10 * 60_000,
  });
}

/** Une page de mails d'un dossier : la clé et l'appel que partagent la vue d'une boîte et « Tous les comptes ». */
function messagesQuery(accountId: string, folder: string, params: MailListParams) {
  return {
    queryKey: ["mail", "messages", accountId, folder, params],
    queryFn: () => api.mail.messages(accountId, folder, params),
    refetchInterval: LIST_REFRESH_MS,
    // Garde la liste à l'écran pendant qu'on en charge davantage ou qu'on affine
    // la recherche : elle ne se vide pas à chaque frappe.
    placeholderData: keepPreviousData,
  };
}

/**
 * Les boîtes de réception de toutes les boîtes, réunies. Chaque boîte est lue pour
 * elle-même : les mails de celles qui ont répondu s'affichent sans attendre la plus lente,
 * et `pending` dit combien attendent encore.
 */
export function useMailInboxes(accounts: MailAccount[], enabled: boolean, params: MailListParams) {
  const combine = useCallback(
    (
      results: {
        data: MailMessageSummary[] | undefined;
        isError: boolean;
        isPending: boolean;
        isFetching: boolean;
      }[],
    ) => ({
      ...mergeInboxes(
        results.map((result, index) => ({
          accountId: accounts[index]?.id ?? "",
          messages: result.data,
          failed: result.isError && result.data === undefined,
        })),
        params.limit,
      ),
      isFetching: results.some((result) => result.isFetching),
    }),
    [accounts, params.limit],
  );

  return useQueries({
    queries: accounts.map((account) => ({
      ...messagesQuery(account.id, INBOX_PATH, params),
      enabled,
    })),
    combine,
  });
}

/** Les mails d'un dossier d'une boîte. */
export function useMailMessages(
  accountId: string,
  folder: string,
  enabled: boolean,
  params: MailListParams,
) {
  return useQuery({ ...messagesQuery(accountId, folder, params), enabled });
}

/**
 * Début lisible des mails, lu une fois la liste affichée et seulement si l'aperçu est
 * montré. Un mail ne change pas une fois reçu : ce qui a été lu est gardé, et l'agrandissement
 * de la liste ne demande à la boîte que les mails nouvellement affichés.
 */
const knownPreviews = new Map<string, string>();

const previewKey = (accountId: string, folder: string, uid: number) =>
  `${accountId}|${folder}|${uid}`;

/** Rend la fonction qui donne l'aperçu d'un mail de la liste (vide tant qu'il n'est pas lu). */
export function useMailPreviews(
  messages: MailMessageSummary[],
  folder: string,
  enabled: boolean,
): (message: MailMessageSummary) => string {
  const byAccount = new Map<string, number[]>();
  for (const message of messages) {
    byAccount.set(message.accountId, [...(byAccount.get(message.accountId) ?? []), message.uid]);
  }

  useQueries({
    queries: [...byAccount].map(([accountId, uids]) => ({
      queryKey: ["mail", "previews", accountId, folder, uids.join(",")],
      queryFn: async () => {
        const missing = uids.filter(
          (uid) => !knownPreviews.has(previewKey(accountId, folder, uid)),
        );
        for (let start = 0; start < missing.length; start += MAIL_MAX_PREVIEWS) {
          const chunk = missing.slice(start, start + MAIL_MAX_PREVIEWS);
          const previews = await api.mail.previews(accountId, folder, chunk);
          // Un mail absent de la réponse (disparu entre-temps) est noté vide : on ne le redemande pas.
          for (const uid of chunk) {
            knownPreviews.set(previewKey(accountId, folder, uid), previews[String(uid)] ?? "");
          }
        }
        return true;
      },
      enabled,
      staleTime: Infinity,
    })),
  });

  return (message) => knownPreviews.get(previewKey(message.accountId, folder, message.uid)) ?? "";
}

/**
 * Le mail ouvert. Le serveur le marque lu en le lisant : les listes déjà à
 * l'écran le montrent aussitôt lu, sans attendre leur prochain rechargement, et
 * le compte de non lus du dossier est relu.
 */
export function useMailMessage(accountId: string | null, folder: string, uid: number | null) {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: ["mail", "message", accountId, folder, uid],
    queryFn: async () => {
      const message = await api.mail.message(accountId as string, uid as number, folder);
      showSeen(queryClient, accountId as string, uid as number, true);
      void queryClient.invalidateQueries({ queryKey: ["mail", "folders", accountId] });
      // Aussi la pastille de la boîte et le total « Tous les comptes » : ils lisent la réception à
      // part des dossiers, et restaient à 3 après la lecture d'un mail (Yann, 15 décembre).
      void queryClient.invalidateQueries({ queryKey: ["mail", "unseen", accountId] });
      return message;
    },
    enabled: accountId !== null && uid !== null,
  });
}

/** Marque un mail lu ou non lu, à l'écran d'abord puis chez le fournisseur. */
export function useSetMailSeen() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { accountId: string; folder: string; uid: number; seen: boolean }) =>
      api.mail.setSeen(input.accountId, input.uid, input.seen, input.folder),
    onMutate: (input) => showSeen(queryClient, input.accountId, input.uid, input.seen),
    onSettled: (_data, _error, input) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["mail", "folders", input.accountId] }),
        queryClient.invalidateQueries({ queryKey: ["mail", "unseen", input.accountId] }),
      ]),
  });
}

/** Pose ou retire le drapeau d'un mail, à l'écran d'abord puis chez le fournisseur. */
export function useSetMailFlag() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { accountId: string; folder: string; uid: number; flagged: boolean }) =>
      api.mail.setFlagged(input.accountId, input.uid, input.flagged, input.folder),
    onMutate: (input) => showFlag(queryClient, input.accountId, input.uid, input.flagged),
    // Un drapeau qui n'a pas pu être posé ne doit pas rester affiché : on relit.
    onError: () => queryClient.invalidateQueries({ queryKey: ["mail"] }),
  });
}

/**
 * Déplace un mail (corbeille, archives, dossier). Le mail quitte la liste tout
 * de suite ; si le fournisseur refuse, les listes sont relues et il revient.
 */
export function useMoveMail() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: {
      accountId: string;
      folder: string;
      uid: number;
      destination: MoveMail;
    }) => api.mail.move(input.accountId, input.uid, input.destination, input.folder),
    onMutate: (input) => hideMessage(queryClient, input.accountId, input.uid),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["mail"] }),
  });
}

/** Un mail à jeter : sa boîte, son dossier et son numéro dans ce dossier. */
export type MailTarget = { accountId: string; folder: string; uid: number };

/** Un mail jeté, et ce qu'il faut pour le remettre à sa place. */
export type TrashedMail = { target: MailTarget; moved: MovedMail };

/** Les mails d'un même dossier d'une même boîte : une seule connexion à la boîte pour tout le groupe. */
function groupByFolder(targets: MailTarget[]): MailTarget[][] {
  const groups = new Map<string, MailTarget[]>();
  for (const target of targets) {
    const key = `${target.accountId}\u0000${target.folder}`;
    groups.set(key, [...(groups.get(key) ?? []), target]);
  }
  return [...groups.values()];
}

/**
 * Met plusieurs mails à la corbeille d'un geste (Yann, 30 novembre). Ils
 * quittent la liste tout de suite ; les mails d'un même dossier partent
 * ensemble sur une seule connexion, les dossiers l'un après l'autre pour ne
 * pas dépasser ce que tolère un fournisseur. Rend ce qui a été jeté, pour
 * « Annuler ».
 */
export function useTrashMails() {
  const queryClient = useQueryClient();

  return useMutation({
    // `to: "bin"` : supprimer depuis la Corbeille range les mails dans la seconde Corbeille, gardés
    // 30 jours chez le fournisseur ; sinon ils vont à la Corbeille.
    mutationFn: async (input: {
      targets: MailTarget[];
      to: "trash" | "bin";
    }): Promise<TrashedMail[]> => {
      const trashed: TrashedMail[] = [];
      for (const group of groupByFolder(input.targets)) {
        const first = group[0];
        if (!first) continue;
        const result = await api.mail.moveMany(
          first.accountId,
          { to: input.to, uids: group.map((target) => target.uid) },
          first.folder,
        );
        for (const target of group) {
          const newUid = result.moved.find((entry) => entry.uid === target.uid)?.newUid ?? null;
          trashed.push({ target, moved: { folder: result.folder, uid: newUid } });
        }
      }
      return trashed;
    },
    onMutate: (input) => {
      for (const target of input.targets) hideMessage(queryClient, target.accountId, target.uid);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["mail"] }),
  });
}

/**
 * Range plusieurs mails dans un dossier d'un geste (glisser-déposer). Ils quittent la liste tout de
 * suite ; les mails d'un même dossier partent ensemble, comme pour la corbeille.
 */
export function useMoveMails() {
  const queryClient = useQueryClient();

  return useMutation({
    // Rend où chaque mail est arrivé, comme la corbeille : de quoi proposer « Annuler ».
    mutationFn: async (input: {
      targets: MailTarget[];
      destination: MoveMail;
    }): Promise<TrashedMail[]> => {
      const moved: TrashedMail[] = [];
      for (const group of groupByFolder(input.targets)) {
        const first = group[0];
        if (!first) continue;
        const uids = group.map((target) => target.uid);
        const destination: MoveMails =
          input.destination.to === "folder"
            ? { to: "folder", folder: input.destination.folder, uids }
            : { to: input.destination.to, uids };
        const result = await api.mail.moveMany(first.accountId, destination, first.folder);
        for (const target of group) {
          const newUid = result.moved.find((entry) => entry.uid === target.uid)?.newUid ?? null;
          moved.push({ target, moved: { folder: result.folder, uid: newUid } });
        }
      }
      return moved;
    },
    onMutate: (input) => {
      for (const target of input.targets) hideMessage(queryClient, target.accountId, target.uid);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["mail"] }),
  });
}

/** « Annuler » : remet les mails jetés dans leur dossier d'origine, un lot par dossier d'origine. */
export function useRestoreMails() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (trashed: TrashedMail[]) => {
      // Sans le nouveau numéro, le mail ne se retrouve pas : il reste à la corbeille.
      const found = trashed.filter(
        (entry): entry is TrashedMail & { moved: { uid: number } } => entry.moved.uid !== null,
      );
      const groups = new Map<string, typeof found>();
      for (const entry of found) {
        const key = `${entry.target.accountId}\u0000${entry.moved.folder}\u0000${entry.target.folder}`;
        groups.set(key, [...(groups.get(key) ?? []), entry]);
      }
      for (const group of groups.values()) {
        const first = group[0];
        if (!first) continue;
        await api.mail.moveMany(
          first.target.accountId,
          {
            to: "folder",
            folder: first.target.folder,
            uids: group.map((entry) => entry.moved.uid),
          },
          first.moved.folder,
        );
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["mail"] }),
  });
}

/** Retire un mail de toutes les listes déjà chargées. */
function hideMessage(
  queryClient: ReturnType<typeof useQueryClient>,
  accountId: string,
  uid: number,
): void {
  const keep = (message: MailMessageSummary) =>
    !(message.accountId === accountId && message.uid === uid);

  queryClient.setQueriesData<MailMessageSummary[]>(
    { queryKey: ["mail", "messages", accountId] },
    (messages) => messages?.filter(keep),
  );
}

/** Reporte le drapeau d'un mail dans toutes les listes déjà chargées. */
function showFlag(
  queryClient: ReturnType<typeof useQueryClient>,
  accountId: string,
  uid: number,
  flagged: boolean,
): void {
  const mark = (message: MailMessageSummary) =>
    message.accountId === accountId && message.uid === uid ? { ...message, flagged } : message;

  queryClient.setQueriesData<MailMessageSummary[]>(
    { queryKey: ["mail", "messages", accountId] },
    (messages) => messages?.map(mark),
  );
  // Le mail ouvert montre aussi son drapeau.
  queryClient.setQueriesData<{ flagged: boolean; uid: number; accountId: string }>(
    { queryKey: ["mail", "message", accountId] },
    (message) => (message && message.uid === uid ? { ...message, flagged } : message),
  );
}

/** Reporte l'état lu d'un mail dans toutes les listes déjà chargées. */
function showSeen(
  queryClient: ReturnType<typeof useQueryClient>,
  accountId: string,
  uid: number,
  seen: boolean,
): void {
  const mark = (message: MailMessageSummary) =>
    message.accountId === accountId && message.uid === uid ? { ...message, seen } : message;

  queryClient.setQueriesData<MailMessageSummary[]>(
    { queryKey: ["mail", "messages", accountId] },
    (messages) => messages?.map(mark),
  );
}

/** Envoie un mail ; « Envoyés » change, les listes sont donc relues. */
export function useSendMail() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { accountId: string; mail: SendMailInput }) =>
      api.mail.send(input.accountId, input.mail),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["mail"] }),
  });
}
