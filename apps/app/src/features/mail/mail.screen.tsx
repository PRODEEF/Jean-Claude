import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { publishSidebarSlot, useSidebarSlotHosted } from "@/features/navigation/sidebar-slot";
import { publishHeaderSlot, useHeaderSlotHosted } from "@/shared/ui/header-slot";
import { Platform, Pressable, ScrollView, View, type GestureResponderEvent } from "react-native";
import {
  Archive,
  ChevronLeft,
  Download,
  Flag,
  Folder,
  Forward,
  Mail,
  MailOpen,
  FolderInput,
  Paperclip,
  Reply,
  ReplyAll,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react-native";
import type {
  MailAccount,
  MailAttachment,
  MailFolder,
  MailMessage,
  MailMessageSummary,
  MoveMail,
} from "@jc/domain";
import {
  applyMailKey,
  nextAfterRemoval,
  draftFor,
  EMPTY_DRAFT,
  withSignature,
  groupByDay,
  INBOX_PATH,
  MAIL_MAX_LIMIT,
  MAIL_MORE_SIZE,
  MAIL_PAGE_SIZE,
  type ComposeKind,
  type MailDraft,
  type MailKeyAction,
} from "@jc/domain";
import { MIN_TOUCH_TARGET } from "@jc/design";
import { useBreakpoint } from "@/shared/hooks/use-breakpoint";
import { formatFullDay, formatMailDate } from "@/shared/lib/dates";
import { isTyping } from "@/shared/lib/is-typing";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { ContextMenu } from "@/shared/ui/context-menu";
import { Icon } from "@/shared/ui/icon";
import { Input } from "@/shared/ui/input";
import { READING_MAX_WIDTH, ScreenShell } from "@/shared/ui/screen-shell";
import { SegmentedControl } from "@/shared/ui/segmented-control";
import { Text } from "@/shared/ui/text";
import { api } from "@/shared/lib/api";
import { MailAvatar } from "./MailAvatar";
import { ConnectForm } from "./ConnectForm";
import { MailBody } from "./MailBody";
import { MailCommandBar } from "./MailCommandBar";
import { ColumnResizer, FOLDERS_RANGE, LIST_RANGE, useColumnWidths } from "./MailColumns";
import { MailCompose } from "./MailCompose";
import { MailSettings } from "./MailSettings";
import { loadMailDraft, type SavedDraft } from "./use-mail-draft";
import { useMailPreview, type MailPreview } from "./use-mail-preview";
import { senderAddress, useTrustedSenders } from "./use-trusted-senders";
import { CAN_DOWNLOAD, downloadFile } from "./download-file";
import { useMailDragSource } from "./mail-drag";
import { useMailSignatures } from "./use-mail-signature";
import { MailFolderTree, type MailView } from "./MailFolderTree";
import {
  useMailUnseen,
  useMailAccounts,
  useMailFolders,
  useMailInboxes,
  useMailMessage,
  useMailMessages,
  useMailPreviews,
  useMoveMail,
  useMoveMails,
  useRestoreMails,
  useSetMailFlag,
  useSetMailSeen,
  useTrashMails,
  type MailListParams,
  type MailTarget,
  type TrashedMail,
} from "./use-mail";

/**
 * Mails — lire ses boîtes.
 *
 * Disposition d'une messagerie classique (Outlook, Apple Mail, Gmail) : l'arbre
 * des boîtes et de leurs dossiers à gauche, la liste des mails au milieu, la
 * lecture à droite. Sur téléphone, une seule colonne à la fois, avec un retour.
 *
 * Plusieurs boîtes (OVH, Infomaniak…), demande de Yann du 20 novembre. Le mot de
 * passe part au serveur à la connexion et n'est plus jamais relu ici
 * (invariant 5).
 */
export function MailScreen() {
  const accounts = useMailAccounts();
  const connected = (accounts.data?.length ?? 0) > 0;
  // La fenêtre de recherche (« Mails ») arrive ici avec le texte tapé.
  const { q, account: accountParam } = useLocalSearchParams<{ q?: string; account?: string }>();
  const [search, setSearch] = useState(typeof q === "string" ? q : "");
  useEffect(() => {
    if (typeof q === "string" && q !== "") setSearch(q);
  }, [q]);

  return (
    <ScreenShell
      title="Mails"
      // La recherche vit dans le bandeau, comme Outlook : expéditeur, objet ou texte.
      search={
        connected
          ? {
              value: search,
              onChange: setSearch,
              placeholder: "Rechercher un mail (expéditeur, objet ou texte)",
              accessibilityLabel: "Chercher un mail",
            }
          : undefined
      }
      maxWidth={READING_MAX_WIDTH}
      // Une fois reliée, la boîte porte ses propres défilements, un par colonne.
      scrolls={!connected}
    >
      {accounts.isPending ? (
        <Text className="text-muted-foreground text-xs">Chargement…</Text>
      ) : accounts.isError ? (
        <Text className="text-destructive text-sm">
          Les boîtes mail n'ont pas pu être chargées. Réessayez dans un instant.
        </Text>
      ) : accounts.data.length === 0 ? (
        <ConnectForm />
      ) : (
        <Mailbox
          accounts={accounts.data}
          search={search}
          onSearch={setSearch}
          openAccountId={typeof accountParam === "string" ? accountParam : null}
        />
      )}
    </ScreenShell>
  );
}

/** Ce qu'une seule colonne montre sur téléphone. */
type Stage = "folders" | "list" | "message" | "compose";

function viewKey(view: MailView): string {
  return view.kind === "all" ? "all" : `${view.accountId}:${view.folder}`;
}

function Mailbox({
  accounts,
  search,
  onSearch,
  openAccountId,
}: {
  accounts: MailAccount[];
  search: string;
  onSearch: (value: string) => void;
  /** Une boîte demandée dans la conversation (« ouvre mes mails sur ma boîte Infomaniak »). */
  openAccountId: string | null;
}) {
  const expanded = useBreakpoint() === "expanded";
  const [chosen, setChosen] = useState<MailView | null>(null);
  useEffect(() => {
    if (openAccountId && accounts.some((account) => account.id === openAccountId)) {
      setChosen({ kind: "folder", accountId: openAccountId, folder: INBOX_PATH });
    }
    // Rejoué seulement quand la demande change : un clic ensuite sur un autre dossier l'emporte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openAccountId]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const columns = useColumnWidths();
  // Rédaction en cours ; la clé change à chaque ouverture pour repartir d'un formulaire neuf.
  const [composing, setComposing] = useState<{
    key: number;
    accountId: string;
    draft: MailDraft;
    draftKey: string;
    saved: SavedDraft | null;
  } | null>(null);
  const [stage, setStage] = useState<Stage>("list");
  const [opened, setOpened] = useState<{
    viewKey: string;
    accountId: string;
    folder: string;
    uid: number;
  } | null>(null);

  // La vue choisie peut viser une boîte qu'on vient de retirer : on revient alors
  // à la vue par défaut — toutes les boîtes s'il y en a plusieurs, sinon la seule.
  const first = accounts[0];
  const defaultView: MailView =
    accounts.length > 1 || !first
      ? { kind: "all" }
      : { kind: "folder", accountId: first.id, folder: INBOX_PATH };
  const chosenIsValid =
    chosen !== null &&
    (chosen.kind === "all"
      ? accounts.length > 1
      : accounts.some((account) => account.id === chosen.accountId));
  const view = chosen && chosenIsValid ? chosen : defaultView;

  const key = viewKey(view);

  // Recherche, filtre « non lus » et nombre de mails demandés. Chacun repart de
  // zéro quand on change de vue : « plus de mails » dans un dossier n'a pas de
  // sens dans un autre.
  const [query, setQuery] = useState("");
  const [unseenOnly, setUnseenOnly] = useState(false);
  const [more, setMore] = useState<{ scope: string; limit: number } | null>(null);
  // Une recherche ne part qu'une fois la frappe posée : un appel par lettre
  // ferait travailler la boîte pour rien.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 400);
    return () => clearTimeout(timer);
  }, [search]);
  const scope = `${key}|${query}|${unseenOnly}`;
  const limit = more?.scope === scope ? more.limit : MAIL_PAGE_SIZE;
  const params: MailListParams = { limit, q: query, unseen: unseenOnly };
  // Le mail ouvert est lié à sa vue : un numéro n'a de sens que dans le dossier
  // où il a été lu, et une autre vue en ouvrirait un autre mail.
  const current = opened?.viewKey === key ? opened : null;

  // Mails sélectionnés (Maj + clic, Ctrl ou Cmd + clic), liés à leur vue comme le
  // mail ouvert. `anchor` est le point de départ d'une plage au Maj + clic.
  const [picking, setPicking] = useState<{
    viewKey: string;
    keys: string[];
    anchor: string | null;
    /** Bout mobile de la plage : le mail que le clavier déplace. */
    cursor: string | null;
  } | null>(null);
  const picked = picking?.viewKey === key ? picking.keys : [];
  const anchor = picking?.viewKey === key ? picking.anchor : null;
  const cursor = picking?.viewKey === key ? picking.cursor : null;
  // Le dernier lot jeté, le temps de proposer « Annuler ». Le bandeau paraît dès le geste, avec le
  // compte ; `trashed` ne se remplit qu'à la réponse du serveur (il faut les nouveaux numéros pour
  // rétablir), et les 8 secondes ne courent qu'à partir de là.
  const [undo, setUndo] = useState<{
    id: number;
    count: number;
    /** Ce que dit le bandeau : « 3 mails mis à la corbeille », « Mail déplacé vers « Factures »… */
    label: string;
    trashed: TrashedMail[] | null;
  } | null>(null);
  // « Annuler » demandé avant la réponse du serveur : on rétablit dès qu'elle arrive.
  const cancelledRef = useRef<number | null>(null);
  const settled = undo?.trashed ?? null;
  useEffect(() => {
    if (!settled) return;
    const timer = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [settled]);

  const all = useMailInboxes(accounts, view.kind === "all", params);
  const single = useMailMessages(
    view.kind === "folder" ? view.accountId : "",
    view.kind === "folder" ? view.folder : INBOX_PATH,
    view.kind === "folder",
    params,
  );
  const stored = (view.kind === "all" ? all.messages : single.data) ?? [];
  const unreachable = view.kind === "all" ? all.unreachableAccountIds : [];
  // « Tous les comptes » s'affiche dès qu'une boîte a répondu : le chargement ne se montre
  // que tant qu'aucune n'a rien rendu.
  const loading = view.kind === "all" ? all.pending > 0 && stored.length === 0 : single.isPending;
  const fetching = view.kind === "all" ? all.isFetching : single.isFetching;
  const queryClient = useQueryClient();
  const refresh = () => {
    if (view.kind === "all") void queryClient.invalidateQueries({ queryKey: ["mail", "messages"] });
    else void single.refetch();
  };

  const message = useMailMessage(
    current?.accountId ?? null,
    current?.folder ?? INBOX_PATH,
    current?.uid ?? null,
  );

  const allUnseen = useMailUnseen();
  const [preview, setPreview] = useMailPreview();
  // La liste s'affiche avec ses en-têtes ; le début des mails la rejoint ensuite, et
  // seulement s'il est montré (réglage « Voir le début du mail »).
  const excerptOf = useMailPreviews(
    stored,
    view.kind === "folder" ? view.folder : INBOX_PATH,
    // Pas pendant qu'une lecture est en cours : la liste peut encore changer, et les aperçus de
    // mails qui ne s'afficheront finalement pas auraient été lus pour rien.
    preview.excerpt && !fetching,
  );
  const messages = stored.map((item) => ({ ...item, preview: excerptOf(item) }));

  const activeFolders = useMailFolders(view.kind === "folder" ? view.accountId : (first?.id ?? ""));
  const title =
    view.kind === "all"
      ? "Tous les comptes"
      : (activeFolders.data?.find((folder) => folder.path === view.folder)?.name ?? "Mails");

  const folderOfView = view.kind === "folder" ? view.folder : INBOX_PATH;
  // Dans la corbeille, « Supprimer » n'a pas encore de sens : la seconde corbeille viendra.
  const inTrashView = view.kind === "folder" && title === "Corbeille";

  const addressOf = (accountId: string) =>
    accounts.find((account) => account.id === accountId)?.address ?? "";

  // Le brouillon d'un même message (nouveau, ou réponse à tel mail) est retrouvé
  // à la réouverture : on le charge avant d'afficher le formulaire.
  const { signatureOf } = useMailSignatures();
  const startCompose = (draft: MailDraft, accountId: string, draftKey: string) => {
    void loadMailDraft(draftKey).then((saved) => {
      // La signature se glisse sous le curseur, avant le texte cité ; un brouillon retrouvé a déjà la sienne.
      const withSig = { ...draft, text: withSignature(draft.text, signatureOf(accountId)) };
      setComposing({ key: Date.now(), accountId, draft: withSig, draftKey, saved });
      setStage("compose");
    });
  };
  const closeCompose = () => {
    setComposing(null);
    if (!expanded) setStage("list");
  };

  const composeNew = () => {
    setSettingsOpen(false);
    startCompose(EMPTY_DRAFT, view.kind === "folder" ? view.accountId : (first?.id ?? ""), "new");
  };

  const foldersPane = (
    <MailFolderTree
      accounts={accounts}
      view={view}
      allUnseen={allUnseen}
      onSelect={(next) => {
        setSettingsOpen(false);
        setChosen(next);
        setStage("list");
      }}
      onSettings={() => setSettingsOpen(true)}
      // Fermeture : `dropMails` est défini plus bas, après les actions qu'il réutilise.
      onDropMails={(folder, batch) => dropMails(folder, batch)}
      onCompose={expanded ? undefined : composeNew}
    />
  );

  // L'arborescence est déposée dans la marge 2, qui dit si elle l'affiche : alors la colonne de
  // l'écran s'efface. Déposée à chaque rendu, retirée au démontage seulement.
  const hosted = useSidebarSlotHosted();
  const inMargin = expanded && hosted;
  useEffect(() => {
    if (expanded) publishSidebarSlot(foldersPane);
  });
  useEffect(() => () => publishSidebarSlot(null), []);

  const settingsPane = (
    <MailSettings
      accounts={accounts}
      preview={preview}
      onPreviewChange={setPreview}
      onClose={() => {
        setSettingsOpen(false);
        if (!expanded) setStage("folders");
      }}
    />
  );

  const openMail = (next: MailMessageSummary) => {
    const nextKey = mailKey(next);
    setPicking({ viewKey: key, keys: [], anchor: nextKey, cursor: nextKey });
    setOpened({ viewKey: key, accountId: next.accountId, folder: folderOfView, uid: next.uid });
    setStage("message");
  };

  const listPane = (
    <ListPane
      title={title}
      messages={messages}
      cursor={cursor}
      loading={loading}
      error={view.kind === "folder" && single.isError ? single.error : null}
      unreachable={unreachable.map(addressOf)}
      selected={current ? { accountId: current.accountId, uid: current.uid } : null}
      picked={picked}
      onClearPicked={() => setPicking(null)}
      onDeletePicked={() => trashTargets()}
      undo={
        undo
          ? {
              count: undo.count,
              label: undo.label,
              lost: undo.trashed ? lostCount(undo.trashed) : 0,
            }
          : null
      }
      onUndo={() => {
        if (!undo) return;
        if (undo.trashed) restore.mutate(undo.trashed);
        else cancelledRef.current = undo.id;
        setUndo(null);
      }}
      search={search}
      onSearch={onSearch}
      unseenOnly={unseenOnly}
      onUnseenOnly={setUnseenOnly}
      filtering={query !== "" || unseenOnly}
      hasMore={messages.length >= limit}
      onMore={() => setMore({ scope, limit: Math.min(limit + MAIL_MORE_SIZE, MAIL_MAX_LIMIT) })}
      showAccount={view.kind === "all"}
      preview={preview}
      addressOf={addressOf}
      onRefresh={expanded ? undefined : refresh}
      refreshing={fetching}
      onSelect={(next, mode) => {
        const nextKey = mailKey(next);
        if (mode === "toggle") {
          // Le mail ouvert fait partie de la sélection de départ : Ctrl + clic l'y ajoute.
          const start =
            picked.length > 0 ? picked : current ? [`${current.accountId}:${current.uid}`] : [];
          const keys = start.includes(nextKey)
            ? start.filter((entry) => entry !== nextKey)
            : [...start, nextKey];
          setPicking({ viewKey: key, keys, anchor: nextKey, cursor: nextKey });
          return;
        }
        if (mode === "range") {
          const from =
            anchor ?? (current ? `${current.accountId}:${current.uid}` : null) ?? nextKey;
          const order = messages.map(mailKey);
          const [a, b] = [order.indexOf(from), order.indexOf(nextKey)].sort((x, y) => x - y);
          const keys =
            a === undefined || b === undefined || a < 0 ? [nextKey] : order.slice(a, b + 1);
          setPicking({ viewKey: key, keys, anchor: from, cursor: nextKey });
          return;
        }
        openMail(next);
      }}
      onShowFolders={expanded ? undefined : () => setStage("folders")}
      dragTargetsFor={(entry) => dragTargetsFor(entry)}
      desktop={expanded}
      onRowSeen={(message) => rowSeen(message)}
      onRowFlag={(message) => rowFlag(message)}
      onRowTrash={(message) => rowTrash(message)}
    />
  );

  const trash = useTrashMails();
  const restore = useRestoreMails();
  // Ce que vise « Supprimer » : la sélection s'il y en a une, sinon le mail ouvert.
  const targets: MailTarget[] =
    picked.length > 0
      ? messages
          .filter((entry) => picked.includes(mailKey(entry)))
          .map((entry) => ({ accountId: entry.accountId, folder: folderOfView, uid: entry.uid }))
      : current
        ? [{ accountId: current.accountId, folder: current.folder, uid: current.uid }]
        : [];
  // Glisser un mail de la sélection emporte toute la sélection ; en glisser un autre n'emporte que lui.
  const dragTargetsFor = (entry: MailMessageSummary): MailTarget[] =>
    picked.includes(mailKey(entry))
      ? targets
      : [{ accountId: entry.accountId, folder: folderOfView, uid: entry.uid }];
  // Sans confirmation : la corbeille garde tout, et « Annuler » suit chaque geste.
  const trashTargets = () => trashBatch(targets);
  // `fromRow` : le bouton d'une ligne vise ce mail seul. Un autre mail est alors jeté sans toucher à
  // la lecture en cours ; seul le mail ouvert fait ouvrir son voisin.
  const trashBatch = (batch: MailTarget[], fromRow = false) => {
    if (batch.length === 0) return;
    if (
      current &&
      batch.some((entry) => entry.uid === current.uid && entry.accountId === current.accountId)
    ) {
      setOpened(null);
      if (!expanded) setStage("list");
    }
    setPicking(null);
    // Le mail qui prend la place du mail jeté s'ouvre aussitôt, comme dans Outlook : on enchaîne
    // les suppressions sans retoucher la souris (Yann, 6 décembre). Sur téléphone, la lecture
    // se referme sur la liste : il n'y a pas de mail voisin déjà à l'écran.
    const removesOpened =
      current !== null &&
      batch.some((entry) => entry.uid === current.uid && entry.accountId === current.accountId);
    const nextKey =
      expanded && (!fromRow || removesOpened)
        ? nextAfterRemoval(
            messages.map(mailKey),
            batch.map((entry) => `${entry.accountId}:${entry.uid}`),
          )
        : null;
    const next =
      nextKey === null ? undefined : messages.find((entry) => mailKey(entry) === nextKey);
    if (next) openMail(next);
    offerUndo(
      batch.length,
      inTrashView
        ? batch.length > 1
          ? `${batch.length} mails supprimés, gardés 30 jours`
          : "Mail supprimé, gardé 30 jours"
        : batch.length > 1
          ? `${batch.length} mails mis à la corbeille`
          : "Mail mis à la corbeille",
      (id) =>
        trash.mutate(
          { targets: batch, to: inTrashView ? "bin" : "trash" },
          {
            onSuccess: (done) => settleUndo(id, done),
            onError: () => dropUndo(id),
          },
        ),
    );
  };

  // Le bandeau « Annuler » paraît dès le geste ; il se remplit à la réponse du serveur.
  const offerUndo = (count: number, label: string, run: (id: number) => void) => {
    const id = Date.now();
    setUndo({ id, count, label, trashed: null });
    run(id);
  };
  const settleUndo = (id: number, done: TrashedMail[]) => {
    if (cancelledRef.current === id) {
      restore.mutate(done);
      return;
    }
    setUndo((current) => (current?.id === id ? { ...current, trashed: done } : current));
  };
  const dropUndo = (id: number) => setUndo((current) => (current?.id === id ? null : current));

  // Clavier de la liste, comme Outlook et Hotmail : Retour arrière ou Suppr jette
  // la sélection ; ↑ et ↓ changent de mail, Maj + flèche étend la plage, Ctrl ou
  // Cmd + A prend tout, Échap annule. Jamais pendant une saisie : la touche
  // servirait alors à écrire (elle effacerait une lettre ET un mail).
  const trashRef = useRef(trashTargets);
  trashRef.current = trashTargets;
  const keyboardActive = !settingsOpen && composing === null;
  const onKeyRef = useRef<(event: KeyboardEvent) => void>(() => undefined);
  onKeyRef.current = (event) => {
    if (event.defaultPrevented || isTyping(event.target)) return;
    if (event.key === "Backspace" || event.key === "Delete") {
      event.preventDefault();
      trashRef.current();
      return;
    }
    // Sur téléphone la liste se cache pendant la lecture : une flèche changerait
    // de mail sans qu'on voie rien bouger.
    if (!expanded) return;
    const action = keyAction(event, picked.length > 0);
    if (!action) return;

    const result = applyMailKey(
      messages.map(mailKey),
      { keys: picked, anchor, cursor },
      current ? `${current.accountId}:${current.uid}` : null,
      action,
    );
    if (!result) return;

    event.preventDefault();
    setPicking({ viewKey: key, keys: result.keys, anchor: result.anchor, cursor: result.cursor });
    if (result.open !== null) {
      const target = messages.find((entry) => mailKey(entry) === result.open);
      if (target) openMail(target);
    }
  };
  useEffect(() => {
    if (!keyboardActive || typeof document === "undefined") return;
    const onKey = (event: KeyboardEvent) => onKeyRef.current(event);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [keyboardActive]);

  const setSeen = useSetMailSeen();
  const move = useMoveMail();
  const setFlag = useSetMailFlag();
  // Barre d'actions (ordinateur) : les gestes visent la sélection, sinon le mail
  // ouvert — d'où « Marquer comme lu » en masse, sur des mails qu'on ne lira pas.
  const summaries = targets.map((target) =>
    messages.find((entry) => entry.accountId === target.accountId && entry.uid === target.uid),
  );
  const anyUnseen = summaries.some((entry) => entry !== undefined && !entry.seen);
  const allFlagged = targets.length > 0 && summaries.every((entry) => entry?.flagged === true);
  const targetFolders = useMailFolders(targets[0]?.accountId ?? "", targets.length > 0);
  const moveTargets = (destination: MoveMail) => {
    if (targets.length === 0) return;
    const batch = targets;
    if (current && batch.some((t) => t.uid === current.uid && t.accountId === current.accountId)) {
      setOpened(null);
    }
    setPicking(null);
    for (const target of batch) move.mutate({ ...target, destination });
  };
  const moveMany = useMoveMails();
  // Lâcher des mails sur un dossier de l'arbre. La corbeille garde son « Annuler » ; les archives et
  // la corbeille passent par leur destination propre, comme dans la lecture du mail.
  const dropMails = (folder: MailFolder, batch: MailTarget[]) => {
    if (batch.length === 0) return;
    if (folder.name === "Corbeille") {
      trashBatch(batch);
      return;
    }
    if (current && batch.some((t) => t.uid === current.uid && t.accountId === current.accountId)) {
      setOpened(null);
    }
    setPicking(null);
    const label =
      batch.length > 1
        ? `${batch.length} mails déplacés vers « ${folder.name} »`
        : `Mail déplacé vers « ${folder.name} »`;
    offerUndo(batch.length, label, (id) =>
      moveMany.mutate(
        {
          targets: batch,
          destination:
            folder.name === "Archives" ? { to: "archive" } : { to: "folder", folder: folder.path },
        },
        { onSuccess: (done) => settleUndo(id, done), onError: () => dropUndo(id) },
      ),
    );
  };
  const flagTargets = () => {
    const flagged = !allFlagged;
    for (const target of targets) setFlag.mutate({ ...target, flagged });
  };
  const seenTargets = () => {
    // Un seul non lu suffit à proposer « lu » : on vide d'abord ce qui reste à lire.
    const seen = anyUnseen;
    for (const target of targets) setSeen.mutate({ ...target, seen });
  };
  // Boutons d'une ligne au survol : chacun agit sur ce mail seul, sans l'ouvrir ni le sélectionner.
  const rowTarget = (message: MailMessageSummary): MailTarget => ({
    accountId: message.accountId,
    folder: folderOfView,
    uid: message.uid,
  });
  const rowSeen = (message: MailMessageSummary) =>
    setSeen.mutate({ ...rowTarget(message), seen: !message.seen });
  const rowFlag = (message: MailMessageSummary) =>
    setFlag.mutate({ ...rowTarget(message), flagged: !message.flagged });
  const rowTrash = (message: MailMessageSummary) => trashBatch([rowTarget(message)], true);
  const openedFolders = useMailFolders(current?.accountId ?? "", current !== null);
  const openedFolderName =
    openedFolders.data?.find((entry) => entry.path === current?.folder)?.name ?? "";
  const readPane = (
    <ReadPane
      message={message.data}
      summary={
        current
          ? messages.find(
              (entry) => entry.accountId === current.accountId && entry.uid === current.uid,
            )
          : undefined
      }
      folders={(openedFolders.data ?? []).filter((entry) => entry.path !== current?.folder)}
      inTrash={openedFolderName === "Corbeille"}
      inArchive={openedFolderName === "Archives"}
      actionError={move.isError ? move.error.message : null}
      // Sur ordinateur, supprimer, archiver, déplacer, indicateur et lu / non lu sont
      // dans la barre d'actions : ne pas les redoubler dans la lecture.
      onMove={
        expanded
          ? undefined
          : current
            ? (destination) =>
                destination.to === "trash"
                  ? trashTargets()
                  : move.mutate(
                      {
                        accountId: current.accountId,
                        folder: current.folder,
                        uid: current.uid,
                        destination,
                      },
                      {
                        // Le mail a quitté le dossier : on referme sa lecture.
                        onSuccess: () => {
                          setOpened(null);
                          if (!expanded) setStage("list");
                        },
                      },
                    )
            : undefined
      }
      onToggleFlag={
        !expanded && current && message.data
          ? () =>
              setFlag.mutate({
                accountId: current.accountId,
                folder: current.folder,
                uid: current.uid,
                flagged: !message.data?.flagged,
              })
          : undefined
      }
      folder={current?.folder ?? INBOX_PATH}
      onMarkUnread={
        !expanded && current
          ? () => {
              setSeen.mutate({
                accountId: current.accountId,
                folder: current.folder,
                uid: current.uid,
                seen: false,
              });
              if (!expanded) setStage("list");
            }
          : undefined
      }
      onCompose={(kind) => {
        if (!current || !message.data) return;
        startCompose(
          draftFor(kind, message.data, addressOf(current.accountId)),
          current.accountId,
          `${kind}:${current.accountId}:${current.folder}:${current.uid}`,
        );
      }}
      loading={current !== null && message.isPending}
      error={message.isError ? message.error : null}
      onBack={expanded ? undefined : () => setStage("list")}
    />
  );

  const composePane = composing ? (
    <MailCompose
      key={composing.key}
      accounts={accounts}
      accountId={composing.accountId}
      draft={composing.draft}
      draftKey={composing.draftKey}
      saved={composing.saved}
      onClose={closeCompose}
    />
  ) : null;

  // Les boutons de la boîte montent dans le bandeau de tête quand il a la place (Yann, 28 décembre).
  const commandBarHosted = useHeaderSlotHosted();
  const commandBar = (
    <MailCommandBar
      inHeader={commandBarHosted}
      onCompose={composeNew}
      showFilter={!settingsOpen}
      unseenOnly={unseenOnly}
      onUnseenOnly={setUnseenOnly}
      showCommands={!settingsOpen && composing === null}
      noTarget={targets.length === 0}
      folders={(targetFolders.data ?? []).filter((entry) => entry.path !== targets[0]?.folder)}
      flagged={allFlagged}
      anyUnseen={anyUnseen}
      refreshing={fetching}
      onDelete={trashTargets}
      onArchive={() => moveTargets({ to: "archive" })}
      onMoveTo={(folder) => moveTargets({ to: "folder", folder })}
      onToggleFlag={flagTargets}
      onToggleSeen={seenTargets}
      onRefresh={refresh}
    />
  );
  useEffect(() => {
    publishHeaderSlot(expanded ? commandBar : null);
  });
  // Retiré une seule fois, au départ : un retrait à chaque rendu ferait clignoter le bandeau.
  useEffect(() => () => publishHeaderSlot(null), []);

  if (!expanded) {
    return (
      <View className="flex-1">
        {settingsOpen
          ? settingsPane
          : stage === "folders"
            ? foldersPane
            : stage === "compose" && composePane
              ? composePane
              : stage === "message"
                ? readPane
                : listPane}
      </View>
    );
  }

  // Les séparateurs se glissent : la largeur choisie est retenue sur l'appareil.
  const { widths, setWidths, persist } = columns;
  return (
    <View className="flex-1">
      {commandBarHosted ? null : commandBar}
      <View className="flex-1 flex-row">
        {/* Dans la marge 2 quand elle le peut (Yann, 13 décembre) ; sinon, colonne de l'écran. */}
        {inMargin ? null : (
          <>
            <View style={{ width: widths.folders }}>{foldersPane}</View>
            <ColumnResizer
              label="Largeur de la colonne des dossiers"
              width={widths.folders}
              range={FOLDERS_RANGE}
              onResize={(folders) => setWidths({ ...widths, folders })}
              onCommit={(folders) => {
                setWidths({ ...widths, folders });
                persist({ ...widths, folders });
              }}
            />
          </>
        )}
        {settingsOpen ? (
          <View className="min-w-0 flex-1">{settingsPane}</View>
        ) : (
          <>
            <View style={{ width: widths.list }}>{listPane}</View>
            <ColumnResizer
              label="Largeur de la liste des mails"
              width={widths.list}
              range={LIST_RANGE}
              onResize={(list) => setWidths({ ...widths, list })}
              onCommit={(list) => {
                setWidths({ ...widths, list });
                persist({ ...widths, list });
              }}
            />
            <View className="min-w-0 flex-1">{composePane ?? readPane}</View>
          </>
        )}
      </View>
    </View>
  );
}

function ListPane({
  title,
  messages,
  loading,
  error,
  unreachable,
  selected,
  picked,
  cursor,
  onClearPicked,
  onDeletePicked,
  undo,
  onUndo,
  search,
  onSearch,
  unseenOnly,
  onUnseenOnly,
  filtering,
  hasMore,
  onMore,
  showAccount,
  preview,
  addressOf,
  onRefresh,
  refreshing,
  onSelect,
  onShowFolders,
  dragTargetsFor,
  desktop,
  onRowSeen,
  onRowFlag,
  onRowTrash,
}: {
  title: string;
  messages: MailMessageSummary[];
  loading: boolean;
  error: unknown;
  /** Adresses des boîtes qui n'ont pas répondu, dans la vue « Tous les comptes ». */
  unreachable: string[];
  selected: { accountId: string; uid: number } | null;
  /** Clés `boîte:numéro` des mails sélectionnés. */
  picked: string[];
  /** Mail que le clavier vient d'atteindre : la liste le ramène dans la vue. */
  cursor: string | null;
  onClearPicked: () => void;
  /** Absent là où l'on ne supprime pas (la corbeille). */
  onDeletePicked: (() => void) | undefined;
  /** Le dernier lot jeté, et combien ne pourront pas revenir. */
  undo: { count: number; label: string; lost: number } | null;
  onUndo: () => void;
  /** Même texte que la barre du bandeau : la loupe d'ici et la barre cherchent la même chose. */
  search: string;
  onSearch: (value: string) => void;
  unseenOnly: boolean;
  onUnseenOnly: (value: boolean) => void;
  /** Une recherche ou un filtre est en cours : la liste vide ne veut pas dire « dossier vide ». */
  filtering: boolean;
  /** Il y a probablement des mails plus anciens à charger. */
  hasMore: boolean;
  onMore: () => void;
  /** Montre la boîte de chaque mail : utile quand plusieurs sont réunies. */
  showAccount: boolean;
  /** Ce que montre chaque ligne : expéditeur, objet, début du mail. */
  preview: MailPreview;
  addressOf: (accountId: string) => string;
  /** Absent sur ordinateur : « Synchroniser » est dans la barre d'actions au-dessus. */
  onRefresh: (() => void) | undefined;
  /** Une lecture est en cours : le bouton tourne et ne se relance pas. */
  refreshing: boolean;
  onSelect: (message: MailMessageSummary, mode: PickMode) => void;
  /** Ce qu'emporte un mail qu'on glisse : toute la sélection s'il en fait partie, lui seul sinon. */
  dragTargetsFor: (message: MailMessageSummary) => MailTarget[];
  /** Ordinateur : le titre, la loupe et « Tous / Non lus » sont dans le bandeau et la barre d'actions. */
  desktop: boolean;
  /** Boutons d'une ligne au survol (ordinateur) : lu / non lu, drapeau, corbeille. */
  onRowSeen: (message: MailMessageSummary) => void;
  onRowFlag: (message: MailMessageSummary) => void;
  /** Absent là où l'on ne supprime pas (la corbeille). */
  onRowTrash: ((message: MailMessageSummary) => void) | undefined;
  /** Absent quand les dossiers sont déjà visibles à côté. */
  onShowFolders: (() => void) | undefined;
}) {
  const groups = groupByDay(messages);
  const [searching, setSearching] = useState(search !== "");
  // Une recherche qui arrive de la fenêtre de recherche ouvre le champ de la liste.
  useEffect(() => {
    if (search !== "") setSearching(true);
  }, [search]);

  return (
    <View className="flex-1">
      {desktop ? null : (
        <View className="border-border flex-row items-center justify-between gap-2 border-b px-3 py-2">
          <View className="min-w-0 shrink flex-row items-center gap-1">
            {onShowFolders ? (
              <Button
                variant="ghost"
                size="sm"
                onPress={onShowFolders}
                accessibilityRole="button"
                accessibilityLabel="Voir les dossiers"
              >
                <Icon as={Folder} className="size-4" />
              </Button>
            ) : null}
            <Text className="min-w-0 shrink font-semibold" numberOfLines={1}>
              {title}
            </Text>
          </View>
          <View className="flex-row items-center">
            <Button
              variant="ghost"
              size="sm"
              onPress={() => {
                if (searching) onSearch("");
                setSearching(!searching);
              }}
              accessibilityRole="button"
              accessibilityLabel={
                searching ? "Fermer la recherche dans la liste" : "Chercher dans la liste"
              }
              accessibilityState={{ expanded: searching }}
            >
              <Icon as={searching ? X : Search} className="size-4" />
            </Button>
            {/* Le bouton tourne tant que la lecture dure : immobile, on ne savait pas s'il
              travaillait (Yann, 30 novembre : « ne tourne pas, dark pattern »). */}
            {onRefresh ? (
              <Button
                variant="ghost"
                size="sm"
                onPress={onRefresh}
                disabled={refreshing}
                accessibilityRole="button"
                accessibilityLabel={refreshing ? "Actualisation en cours" : "Actualiser les mails"}
                accessibilityState={{ busy: refreshing }}
              >
                {/* La rotation est posée sur un conteneur : sur l'icône elle-même, elle la faisait disparaître
                pendant toute la synchronisation (Yann, 7 décembre, vidéo). */}
                <View className={refreshing ? "animate-spin" : undefined}>
                  <Icon as={RefreshCw} className="size-4" />
                </View>
              </Button>
            ) : null}
          </View>
        </View>
      )}

      {desktop && picked.length <= 1 && !searching ? null : (
        <View className="border-border gap-2 border-b px-3 py-2">
          {searching ? (
            <View className="flex-row items-center gap-2">
              <View className="min-w-0 flex-1">
                <Input
                  value={search}
                  onChangeText={onSearch}
                  placeholder="Expéditeur, objet ou texte"
                  autoFocus={!desktop}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="search"
                  accessibilityLabel="Chercher dans la liste"
                />
              </View>
              {/* Sur ordinateur, la recherche vient de la fenêtre de recherche : la croix la referme. */}
              {desktop ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onPress={() => {
                    onSearch("");
                    setSearching(false);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Fermer la recherche dans la liste"
                >
                  <Icon as={X} className="size-4" />
                </Button>
              ) : null}
            </View>
          ) : null}
          {/* La sélection se range sur la même ligne que « Tous / Non lus » : une ligne de
            plus décalait la liste d'un cran à chaque sélection (Yann, 4 décembre). */}
          <View className="flex-row items-center justify-between gap-2">
            {desktop ? null : (
              <View className="shrink-0">
                <SegmentedControl
                  options={[
                    { value: "all", label: "Tous" },
                    { value: "unseen", label: "Non lus" },
                  ]}
                  value={unseenOnly ? "unseen" : "all"}
                  onChange={(value) => onUnseenOnly(value === "unseen")}
                />
              </View>
            )}
            {picked.length > 1 ? (
              <View className="min-w-0 shrink flex-row items-center gap-1">
                <Text
                  className="text-muted-foreground min-w-0 shrink text-sm"
                  numberOfLines={1}
                  accessibilityLiveRegion="polite"
                >
                  {`${picked.length} sélectionnés`}
                </Text>
                {onDeletePicked ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    onPress={onDeletePicked}
                    accessibilityRole="button"
                    accessibilityLabel={`Supprimer les ${picked.length} mails sélectionnés`}
                  >
                    <Icon as={Trash2} className="size-4" />
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  size="icon"
                  onPress={onClearPicked}
                  accessibilityRole="button"
                  accessibilityLabel="Tout désélectionner"
                >
                  <Icon as={X} className="size-4" />
                </Button>
              </View>
            ) : null}
          </View>
        </View>
      )}

      {unreachable.length > 0 ? (
        <Text className="text-destructive px-3 py-2 text-xs">
          {`Boîte injoignable : ${unreachable.join(", ")}.`}
        </Text>
      ) : null}

      <ScrollView className="flex-1">
        {loading ? (
          <Text className="text-muted-foreground p-3 text-xs">Chargement…</Text>
        ) : error ? (
          <Text className="text-destructive p-3 text-sm">
            {error instanceof Error
              ? error.message
              : "Les mails n'ont pas pu être chargés. Réessayez dans un instant."}
          </Text>
        ) : messages.length === 0 ? (
          <Text className="text-muted-foreground p-3 text-sm">
            {filtering ? "Aucun mail ne correspond." : "Aucun mail dans ce dossier."}
          </Text>
        ) : (
          <>
            {groups.map((group) => (
              <View key={group.label}>
                <Text className="text-muted-foreground bg-muted/40 select-none px-3 py-1 text-xs font-semibold">
                  {group.label}
                </Text>
                {group.items.map((message) => (
                  <MessageRow
                    key={`${message.accountId}:${message.uid}`}
                    message={message}
                    account={showAccount ? addressOf(message.accountId) : undefined}
                    preview={preview}
                    active={
                      picked.length > 0
                        ? picked.includes(mailKey(message))
                        : selected?.accountId === message.accountId && selected.uid === message.uid
                    }
                    focused={cursor === mailKey(message)}
                    onOpen={(mode) => onSelect(message, mode)}
                    dragTargets={() => dragTargetsFor(message)}
                    onSeen={() => onRowSeen(message)}
                    onFlag={() => onRowFlag(message)}
                    onTrash={onRowTrash ? () => onRowTrash(message) : undefined}
                  />
                ))}
              </View>
            ))}
            {hasMore ? (
              <View className="p-3">
                <Button
                  variant="outline"
                  size="sm"
                  onPress={onMore}
                  accessibilityRole="button"
                  accessibilityLabel="Afficher des mails plus anciens"
                >
                  <Text>Afficher des mails plus anciens</Text>
                </Button>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      {undo ? (
        <View
          className="border-border bg-card flex-row items-center gap-2 border-t px-3 py-1"
          accessibilityLiveRegion="polite"
        >
          <Text className="flex-1 text-sm">
            {undo.label}
            {undo.lost > 0 ? ` (${undo.lost} ne pourra pas revenir d'ici)` : ""}
          </Text>
          {undo.lost < undo.count ? (
            <Button
              variant="ghost"
              size="sm"
              onPress={onUndo}
              accessibilityRole="button"
              accessibilityLabel="Annuler la suppression"
            >
              <Text className="text-primary font-semibold">Annuler</Text>
            </Button>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Le texte des lignes n'est pas sélectionnable : une liste de mails se manie comme
 * celle d'Outlook, au clic. Glisser la souris dessus surlignait les mots de dix
 * mails sans en choisir aucun (Yann, 3 décembre) ; Maj + clic et Ctrl + clic
 * restent les gestes pour en choisir plusieurs. Le texte d'un mail s'ouvre, lui,
 * dans le volet de lecture, où il se copie.
 */
function MessageRow({
  message,
  account,
  preview,
  active,
  focused,
  onOpen,
  dragTargets,
  onSeen,
  onFlag,
  onTrash,
}: {
  message: MailMessageSummary;
  preview: MailPreview;
  /** Adresse de la boîte, montrée quand plusieurs boîtes sont réunies. */
  account: string | undefined;
  active: boolean;
  /** Le clavier vient d'arriver sur cette ligne : elle se montre si elle était hors de vue. */
  focused: boolean;
  onOpen: (mode: PickMode) => void;
  dragTargets: () => MailTarget[];
  onSeen: () => void;
  onFlag: () => void;
  onTrash: (() => void) | undefined;
}) {
  const row = useRef<View>(null);
  // `onHoverIn` ne part jamais au doigt : sur téléphone, les boutons ne s'affichent pas.
  const [hovered, setHovered] = useState(false);
  useMailDragSource(row, true, dragTargets, (count) =>
    count > 1
      ? `${count} mails`
      : `${message.from || "(expéditeur inconnu)"}\n${message.subject || "(sans objet)"}`,
  );
  useEffect(() => {
    if (!focused || Platform.OS !== "web") return;
    // Sur le web, le ref d'une View est le nœud DOM. `nearest` ne fait défiler que si
    // la ligne est hors de vue : sans cela, la liste sautillerait à chaque flèche.
    const node = row.current as unknown as HTMLElement | null;
    node?.scrollIntoView?.({ block: "nearest" });
  }, [focused]);

  const subject = message.subject || "(sans objet)";
  const sender = message.from || "(expéditeur inconnu)";
  // La première ligne porte la date et le gras du non-lu : elle prend le premier
  // élément montré. Les réglages gardent toujours au moins une case cochée.
  const top = preview.sender ? sender : preview.subject ? subject : message.preview || subject;
  const showSubject = preview.sender && preview.subject;
  const showExcerpt = (preview.sender || preview.subject) && preview.excerpt;
  const dateOnSecondLine = showSubject || (showExcerpt && Boolean(message.preview));
  const dateLabel = message.date ? (
    <Text className="text-muted-foreground shrink-0 select-none text-xs">
      {formatMailDate(message.date)}
    </Text>
  ) : null;

  return (
    <Pressable
      ref={row}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onPress={(event) => {
        const mode = pickMode(event);
        if (mode !== "open") globalThis.getSelection?.()?.removeAllRanges();
        onOpen(mode);
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`Ouvrir le mail de ${sender} : ${subject}`}
      style={{ minHeight: MIN_TOUCH_TARGET }}
      className={cn(
        "border-border flex-row items-center gap-3 border-b px-3 py-2",
        active ? "bg-muted" : "active:bg-muted",
      )}
    >
      {preview.sender ? <MailAvatar sender={message.from} /> : null}
      <View className="min-w-0 flex-1 gap-0.5">
        <View className="flex-row items-center justify-between gap-2">
          <Text
            className={cn(
              "min-w-0 shrink select-none text-sm",
              message.seen ? "" : "font-semibold",
            )}
            numberOfLines={1}
          >
            {top}
          </Text>
          {hovered ? (
            <RowActions
              message={message}
              onSeen={onSeen}
              onFlag={onFlag}
              onTrash={onTrash}
              onHover={() => setHovered(true)}
            />
          ) : (
            <View className="shrink-0 flex-row items-center gap-1">
              {message.flagged ? <Icon as={Flag} size={12} className="text-destructive" /> : null}
              {message.hasAttachments ? (
                <Icon as={Paperclip} size={12} className="text-muted-foreground" />
              ) : null}
              {/* La date passe sur la deuxième ligne quand il y en a une : la première garde toute
                  sa largeur pour le nom ou l'objet (Yann, 28 décembre). */}
              {dateOnSecondLine ? null : dateLabel}
            </View>
          )}
        </View>
        {showSubject ? (
          <View className="flex-row items-center justify-between gap-2">
            <Text
              className={cn(
                "min-w-0 shrink select-none text-sm",
                message.seen ? "text-muted-foreground" : "font-semibold",
              )}
              numberOfLines={1}
            >
              {subject}
            </Text>
            {dateLabel}
          </View>
        ) : null}
        {showExcerpt && message.preview ? (
          showSubject ? (
            <Text className="text-muted-foreground select-none text-xs" numberOfLines={1}>
              {message.preview}
            </Text>
          ) : (
            <View className="flex-row items-center justify-between gap-2">
              <Text
                className="text-muted-foreground min-w-0 shrink select-none text-xs"
                numberOfLines={1}
              >
                {message.preview}
              </Text>
              {dateLabel}
            </View>
          )
        ) : null}
        {account ? (
          <Text className="text-muted-foreground select-none text-xs" numberOfLines={1}>
            {account}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/**
 * Les gestes d'une ligne, à la place de l'heure quand la souris est dessus (Outlook, Gmail,
 * Apple Mail : §4.2). Chacun agit sur ce mail seul. « Épingler » n'y est pas : le protocole des
 * boîtes n'a pas d'épingle, c'est à arbitrer avec Yann.
 */
function RowActions({
  message,
  onSeen,
  onFlag,
  onTrash,
  onHover,
}: {
  message: MailMessageSummary;
  onSeen: () => void;
  onFlag: () => void;
  onTrash: (() => void) | undefined;
  /** Un bouton qui reçoit la souris ferait croire à la ligne qu'elle est quittée : on le lui redit. */
  onHover: () => void;
}) {
  const buttons = [
    {
      icon: message.seen ? Mail : MailOpen,
      label: message.seen ? "Marquer comme non lu" : "Marquer comme lu",
      onPress: onSeen,
    },
    {
      icon: Flag,
      label: message.flagged ? "Retirer l'indicateur" : "Poser un indicateur",
      onPress: onFlag,
    },
    ...(onTrash ? [{ icon: Trash2, label: "Supprimer", onPress: onTrash }] : []),
  ];

  return (
    // Marges négatives : les boutons font 24 pt, la ligne de l'heure 20 — la ligne ne doit pas grandir au survol.
    <View className="-my-0.5 shrink-0 flex-row items-center">
      {buttons.map((button) => (
        <Pressable
          key={button.label}
          onPress={button.onPress}
          onHoverIn={onHover}
          accessibilityRole="button"
          accessibilityLabel={button.label}
          // Au pointeur seulement : la cible tactile de 44 pt ne vaut que pour le doigt.
          style={{ width: 28, height: 24, alignItems: "center", justifyContent: "center" }}
        >
          <Icon
            as={button.icon}
            size={16}
            className={
              button.icon === Flag && message.flagged ? "text-destructive" : "text-muted-foreground"
            }
          />
        </Pressable>
      ))}
    </View>
  );
}

function ReadPane({
  message,
  summary,
  folder,
  folders,
  inTrash,
  inArchive,
  actionError,
  onMove,
  onToggleFlag,
  loading,
  error,
  onBack,
  onMarkUnread,
  onCompose,
}: {
  message: MailMessage | undefined;
  /** Ce que la liste sait déjà du mail ouvert : montré tout de suite, avant l'arrivée du corps. */
  summary: (MailMessageSummary & { preview: string }) | undefined;
  /** Les autres dossiers de la boîte, pour « Déplacer ». */
  folders: MailFolder[];
  /** Le mail est déjà dans la corbeille ou les archives : le geste n'a plus de sens. */
  inTrash: boolean;
  inArchive: boolean;
  /** Ce que le fournisseur a répondu au dernier geste raté. */
  actionError: string | null;
  onMove: ((destination: MoveMail) => void) | undefined;
  onToggleFlag: (() => void) | undefined;
  /** Dossier où le mail est ouvert. */
  folder: string;
  /** Remet le mail ouvert en non lu ; absent quand rien n'est ouvert. */
  onMarkUnread: (() => void) | undefined;
  onCompose: (kind: Exclude<ComposeKind, "new">) => void;
  loading: boolean;
  error: unknown;
  /** Absent quand la liste est déjà visible à côté. */
  onBack: (() => void) | undefined;
}) {
  return (
    <View className="flex-1">
      {onBack ? (
        <View className="border-border border-b px-2 py-1">
          <Button
            variant="ghost"
            size="sm"
            className="self-start"
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Retour à la liste des mails"
          >
            <Icon as={ChevronLeft} className="size-4" />
            <Text>Retour</Text>
          </Button>
        </View>
      ) : null}

      <ScrollView className="flex-1" contentContainerClassName="gap-3 p-4">
        {loading ? (
          summary ? (
            // Ce que la liste a déjà : le mail s'ouvre tout de suite, le corps arrive par-dessus.
            <>
              {/* Une seule ligne, « … » au bout si l'objet déborde de la largeur du volet (Yann, 8 décembre). */}
              <Text className="text-lg font-semibold" numberOfLines={1}>
                {summary.subject || "(sans objet)"}
              </Text>
              <View className="flex-row items-center gap-3">
                <MailAvatar sender={summary.from} size={48} />
                <View className="min-w-0 flex-1 gap-0.5">
                  <Text className="font-semibold" numberOfLines={1}>
                    {summary.from || "(expéditeur inconnu)"}
                  </Text>
                  {summary.date ? (
                    <Text className="text-muted-foreground text-xs">
                      {formatFullDay(new Date(summary.date))}
                    </Text>
                  ) : null}
                </View>
              </View>
              {summary.preview ? (
                <Text className="text-muted-foreground text-sm">{summary.preview}</Text>
              ) : null}
              <Text className="text-muted-foreground text-xs">Chargement du mail…</Text>
            </>
          ) : (
            <Text className="text-muted-foreground text-xs">Chargement…</Text>
          )
        ) : error ? (
          <Text className="text-destructive text-sm">
            {error instanceof Error
              ? error.message
              : "Le mail n'a pas pu être chargé. Réessayez dans un instant."}
          </Text>
        ) : !message ? (
          <Text className="text-muted-foreground text-sm">Sélectionnez un mail pour le lire.</Text>
        ) : (
          <>
            {/* Une seule ligne, « … » au bout si l'objet déborde de la largeur du volet (Yann, 8 décembre). */}
            <Text className="text-lg font-semibold" numberOfLines={1}>
              {message.subject || "(sans objet)"}
            </Text>
            <View className="flex-row items-center gap-3">
              <MailAvatar sender={message.from} size={48} />
              <View className="min-w-0 flex-1 gap-0.5">
                <Text className="font-semibold" numberOfLines={1}>
                  {message.from || "(expéditeur inconnu)"}
                </Text>
                <Text className="text-muted-foreground text-xs" numberOfLines={2}>
                  {`À : ${message.to}`}
                </Text>
                {message.date ? (
                  <Text className="text-muted-foreground text-xs">
                    {formatFullDay(new Date(message.date))}
                  </Text>
                ) : null}
              </View>
            </View>
            <MessageActions
              flagged={message.flagged}
              folders={folders}
              inTrash={inTrash}
              inArchive={inArchive}
              error={actionError}
              onMove={onMove}
              onToggleFlag={onToggleFlag}
              onMarkUnread={onMarkUnread}
              onCompose={onCompose}
            />
            <MessageContent message={message} folder={folder} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

/** Les images distantes d'un mail sont-elles à charger ? Il y en a-t-il seulement ? */
function hasRemoteImages(html: string | null): boolean {
  return html !== null && /<img[^>]+src=["']https?:/i.test(html);
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`;
}

/**
 * Le contenu d'un mail ouvert : son texte ou sa mise en forme, puis ses pièces
 * jointes. Les images distantes ne se chargent qu'à la demande : une image
 * distante dit à l'expéditeur que le mail a été ouvert.
 */
function MessageContent({ message, folder }: { message: MailMessage; folder: string }) {
  const [shown, setShown] = useState<string | null>(null);
  const [trusted, trust] = useTrustedSenders();
  const sender = senderAddress(message.from);
  const showImages = shown === `${message.accountId}:${message.uid}` || trusted.has(sender);

  return (
    <>
      {hasRemoteImages(message.html) && !showImages ? (
        <View className="bg-muted flex-row flex-wrap items-center justify-between gap-2 rounded-md px-3 py-2">
          <Text className="text-muted-foreground min-w-[160px] flex-1 text-xs">
            Les images de ce mail ne sont pas affichées.
          </Text>
          <Button
            variant="outline"
            size="sm"
            onPress={() => setShown(`${message.accountId}:${message.uid}`)}
            accessibilityRole="button"
            accessibilityLabel="Afficher les images"
          >
            <Text>Afficher les images</Text>
          </Button>
          {sender ? (
            <Button
              variant="ghost"
              size="sm"
              onPress={() => trust(sender)}
              accessibilityRole="button"
              accessibilityLabel={`Toujours afficher les images de ${sender}`}
            >
              <Text>Toujours pour cet expéditeur</Text>
            </Button>
          ) : null}
        </View>
      ) : null}

      <MailBody html={message.html} text={message.text} showImages={showImages} />

      {message.attachments.length > 0 ? (
        <View className="border-border gap-1 border-t pt-3">
          <Text className="text-muted-foreground text-xs font-semibold">
            {message.attachments.length > 1 ? "Pièces jointes" : "Pièce jointe"}
          </Text>
          {message.attachments.map((attachment) => (
            <AttachmentRow
              key={attachment.index}
              message={message}
              folder={folder}
              attachment={attachment}
            />
          ))}
        </View>
      ) : null}
    </>
  );
}

function AttachmentRow({
  message,
  folder,
  attachment,
}: {
  message: MailMessage;
  /** Dossier où le mail a été ouvert : le serveur y cherche la pièce jointe. */
  folder: string;
  attachment: MailAttachment;
}) {
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  const download = async () => {
    if (!CAN_DOWNLOAD) {
      setState("error");
      setError("Le téléchargement n'est pas encore disponible sur téléphone.");
      return;
    }
    setState("loading");
    setError(null);
    try {
      const blob = await api.mail.attachment(
        message.accountId,
        message.uid,
        attachment.index,
        folder,
      );
      downloadFile(blob, attachment.filename);
      setState("idle");
    } catch (failure) {
      setState("error");
      setError(failure instanceof Error ? failure.message : "Le téléchargement a échoué.");
    }
  };

  return (
    <View>
      <Pressable
        onPress={() => void download()}
        disabled={state === "loading"}
        accessibilityRole="button"
        accessibilityLabel={`Télécharger ${attachment.filename}`}
        style={{ minHeight: MIN_TOUCH_TARGET - 8 }}
        className="flex-row items-center gap-2 rounded-md py-1 active:opacity-70"
      >
        <Icon as={Paperclip} size={16} className="text-muted-foreground" />
        <Text className="min-w-0 shrink text-sm" numberOfLines={1}>
          {attachment.filename}
        </Text>
        <Text className="text-muted-foreground shrink-0 text-xs">
          {state === "loading" ? "Téléchargement…" : formatSize(attachment.size)}
        </Text>
        <Icon as={Download} size={14} className="text-muted-foreground" />
      </Pressable>
      {state === "error" && error ? (
        <Text className="text-destructive text-xs">{error}</Text>
      ) : null}
    </View>
  );
}

/**
 * Les gestes sur le mail ouvert, les 20 % d'Outlook qu'on utilise le plus :
 * archiver, supprimer, déplacer, indicateur, marquer non lu.
 *
 * Supprimer envoie à la corbeille, jamais d'effacement définitif : une erreur
 * se rattrape en sortant le mail de la corbeille.
 */
function MessageActions({
  flagged,
  folders,
  inTrash,
  inArchive,
  error,
  onMove,
  onToggleFlag,
  onMarkUnread,
  onCompose,
}: {
  flagged: boolean;
  folders: MailFolder[];
  inTrash: boolean;
  inArchive: boolean;
  error: string | null;
  onMove: ((destination: MoveMail) => void) | undefined;
  onToggleFlag: (() => void) | undefined;
  onMarkUnread: (() => void) | undefined;
  onCompose: (kind: Exclude<ComposeKind, "new">) => void;
}) {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  return (
    <View className="gap-2">
      <View className="flex-row flex-wrap items-center gap-1">
        <ActionButton icon={Reply} label="Répondre" onPress={() => onCompose("reply")} />
        <ActionButton
          icon={ReplyAll}
          label="Répondre à tous"
          onPress={() => onCompose("replyAll")}
        />
        <ActionButton icon={Forward} label="Transférer" onPress={() => onCompose("forward")} />
        {onMove && !inArchive ? (
          <ActionButton icon={Archive} label="Archiver" onPress={() => onMove({ to: "archive" })} />
        ) : null}
        {onMove && !inTrash ? (
          <ActionButton icon={Trash2} label="Supprimer" onPress={() => onMove({ to: "trash" })} />
        ) : null}
        {onMove && folders.length > 0 ? (
          <ActionButton
            icon={FolderInput}
            label="Déplacer"
            onPress={(event) => setMenu({ x: event.nativeEvent.pageX, y: event.nativeEvent.pageY })}
          />
        ) : null}
        {onToggleFlag ? (
          <ActionButton
            icon={Flag}
            label={flagged ? "Retirer l'indicateur" : "Indicateur"}
            onPress={onToggleFlag}
          />
        ) : null}
        {onMarkUnread ? <ActionButton label="Marquer comme non lu" onPress={onMarkUnread} /> : null}
      </View>

      {error ? <Text className="text-destructive text-xs">{error}</Text> : null}

      {menu && onMove ? (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={folders.map((target) => ({
            label: target.name,
            onPress: () => {
              setMenu(null);
              onMove({ to: "folder", folder: target.path });
            },
          }))}
          onClose={() => setMenu(null)}
        />
      ) : null}
    </View>
  );
}

function ActionButton({
  icon,
  label,
  onPress,
}: {
  icon?: typeof Flag;
  label: string;
  onPress: (event: GestureResponderEvent) => void;
}) {
  return (
    <Button
      variant="outline"
      size="sm"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {icon ? <Icon as={icon} className="size-4" /> : null}
      <Text>{label}</Text>
    </Button>
  );
}

/** Durée de la barre « Annuler » après une suppression. */
const UNDO_MS = 8_000;

/** Ce que fait un clic sur un mail : l'ouvrir, l'ajouter à la sélection, ou étendre la plage. */
type PickMode = "open" | "toggle" | "range";

function mailKey(message: { accountId: string; uid: number }): string {
  return `${message.accountId}:${message.uid}`;
}

/** Combien de mails jetés ne se retrouveront pas : leur fournisseur ne dit pas leur nouveau numéro. */
function lostCount(trashed: TrashedMail[]): number {
  return trashed.filter((entry) => entry.moved.uid === null).length;
}

/**
 * Maj + clic étend la plage, Ctrl ou Cmd + clic ajoute ou retire un mail, comme
 * dans Outlook et Thunderbird. Sur le web, l'évènement du clic porte les touches
 * tenues ; au doigt, il n'en porte pas et le mail s'ouvre.
 */
function pickMode(event: GestureResponderEvent): PickMode {
  const held = heldKeys(event) ?? heldKeys(event.nativeEvent);
  if (held?.shiftKey) return "range";
  if (held?.metaKey || held?.ctrlKey) return "toggle";
  return "open";
}

function heldKeys(
  source: unknown,
): { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean } | null {
  if (typeof source !== "object" || source === null || !("shiftKey" in source)) return null;
  const read = (name: string) => name in source && Reflect.get(source, name) === true;
  return { shiftKey: read("shiftKey"), metaKey: read("metaKey"), ctrlKey: read("ctrlKey") };
}

/** La touche pressée, traduite en geste de sélection ; `null` pour toute autre. */
function keyAction(event: KeyboardEvent, hasPicked: boolean): MailKeyAction | null {
  if (event.altKey) return null;
  const command = event.metaKey || event.ctrlKey;
  if (command) return event.key.toLowerCase() === "a" && !event.shiftKey ? "all" : null;
  if (event.key === "ArrowDown") return event.shiftKey ? "extend-down" : "down";
  if (event.key === "ArrowUp") return event.shiftKey ? "extend-up" : "up";
  // Échap ne sert qu'à annuler une sélection : sans elle, il reste à la fenêtre ouverte.
  if (event.key === "Escape" && hasPicked) return "clear";
  return null;
}
