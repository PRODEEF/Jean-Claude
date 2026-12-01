# 01 — Inventaire des écrans et de l'UI (`apps/app`)

État de l'existant, relevé par lecture du code (rien n'a été lancé en local).
Sources : `apps/app/src/app/` (routes), `apps/app/src/features/*`,
`apps/app/src/shared/{ui,providers,hooks,lib}`, `packages/design/src/`.
Les chemins sont relatifs à `apps/app/src/` sauf mention contraire.

Limites du relevé : les états (vide, chargement, erreur) et les libellés viennent
du code ; la mise en page réelle à l'écran n'a pas été vérifiée visuellement.

---

## 1. Arborescence de navigation

### 1.1 Constat structurant

Il n'y a **ni onglets ni `Tabs` Expo Router**. La navigation est une **barre
latérale unique** (`features/navigation/AppSidebar.tsx`) montée dans
`app/(app)/_layout.tsx` autour d'un `<Slot />`. Sur desktop elle est fixe (avec
une bande d'icônes de 56 pt qui reste toujours visible), sur téléphone c'est un
tiroir superposé avec voile noir à 50 %. Le chat est la page d'accueil.
`docs/ARCHITECTURE.md` §2.1 et `.claude/rules/200-app.md` parlent encore
d'« onglets + tiroir » en `compact` : c'est périmé (voir section 5).

### 1.2 Routes (Expo Router, file-based)

```
app/_layout.tsx                      Racine : SafeAreaProvider > QueryClient > AuthProvider
                                       > ThemedRoot(ThemeProvider) > StatusBar + AuthGate(<Slot/>) + PortalHost
app/index.tsx                        "/"  -> <Redirect href="/(app)/chat"> (spinner tant que le profil charge)

app/(auth)/_layout.tsx               Stack sans en-tête
  (auth)/sign-in.tsx                 /sign-in                  -> features/auth/sign-in.screen.tsx  SignInScreen

app/(app)/_layout.tsx                Coquille : AppSidebar + CenterColumn(<Slot/>) + DetailPane
  (app)/chat/_layout.tsx             Stack sans en-tête (la liste + le fil)
    chat/index.tsx                   /chat                     ChatHomeScreen (accueil, pas de conversation ouverte)
                                       ?folderId=<uuid> : conversation créée directement dans ce dossier
    chat/[id].tsx                    /chat/:id                 ConversationScreen (?draft, ?attachmentIds)
  (app)/assistant.tsx                /assistant                AssistantScreen (canal permanent, A.10)
  (app)/todo.tsx                     /todo                     features/todo/todo.screen.tsx  TodoScreen  (?list=<id>)
  (app)/calendar.tsx                 /calendar                 features/calendar/calendar.screen.tsx  CalendarScreen
  (app)/mail.tsx                     /mail                     features/mail/mail.screen.tsx  MailScreen
  (app)/settings.tsx                 /settings                 features/settings/settings.screen.tsx  SettingsScreen
  (app)/feedback.tsx                 /feedback                 features/feedback/feedback-review.screen.tsx (admin)
  (app)/workspace/[id]/index.tsx     /workspace/:id            features/workspace/workspace.screen.tsx  WorkspaceScreen
  (app)/workspace/[id]/files.tsx     /workspace/:id/files      features/workspace/files.screen.tsx  WorkspaceFilesScreen
  (app)/workspace/[id]/group/[groupId].tsx
                                     /workspace/:id/group/:groupId   features/group/group.screen.tsx  GroupScreen
  (app)/workspace/[id]/list/[listId].tsx
                                     /workspace/:id/list/:listId     features/workspace-list/workspace-list.screen.tsx
```

`AuthGate` (`app/_layout.tsx`) redirige : sans session -> `/(auth)/sign-in`,
avec session dans `(auth)` -> `/`. Un voile « Chargement de votre session » est
posé par-dessus un `Slot` toujours monté pendant la relecture de session.

### 1.3 Points d'entrée vers les écrans (barre latérale)

Source : `AppSidebar.tsx`, `navigation/utility-links.ts`.

| Zone de la barre | Contenu | Destination |
| --- | --- | --- |
| Tête (icônes) | Masquer/afficher la barre, Rechercher, Invitations (pastille) | `SearchDialog`, `InvitationsDialog` |
| Tête (liste) | « Nouvelle conversation » (pastille ronde `primary` + `+`) | `/chat` |
| | « <Nom assistant> - Canal permanent » + pastille non-lus / question en attente | `/assistant` |
| | Mes listes / Calendrier / Mails (pastille non-lus) | `/todo`, `/calendar`, `/mail` |
| | « Nouvel espace collaboratif » | `WorkspaceNameDialog` puis `/workspace/:id` |
| Section « Mes dossiers » | Arbre récursif (5 niveaux max), conversations et todolistes rangées | `/chat/:id`, `/todo?list=` |
| Section « Mes collaborations » | `WorkspaceSidebarBody` par espace (dossiers, conversations de groupe, listes) | `/workspace/:id/...` |
| Section « Récents » | Conversations perso + groupes à plat, 20 puis « Afficher plus » | `/chat/:id`, groupe |
| Pied | Avatar + nom -> menu du compte : Réglages, Signaler un problème, Retours des testeurs (admin), Se déconnecter | `/settings`, `FeedbackDialog`, `/feedback` |

Le « Fichiers » et « Membres et invitations » d'un espace ne sont atteignables
que par le menu « … » de l'espace dans la barre (`WorkspaceSidebarBody.tsx`).

---

## 2. Écrans, un par un

Convention de lecture : **Breakpoints** = `useBreakpoint()` (`shared/hooks/use-breakpoint.ts`),
`compact` < 768 pt, `expanded` >= 768 pt. Colonne de contenu centrée à 80 % de
la largeur (borne `READING_MAX_WIDTH` 900 / `GRID_MAX_WIDTH` 1100 /
`FORM_MAX_WIDTH` 640) en `expanded`, pleine largeur + 16 pt de gouttière en
`compact` (`contentColumn()` dans `shared/ui/screen-shell.tsx`).

### 2.0 Coquille applicative `(app)/_layout.tsx`

- **But** : cadre commun de toutes les pages authentifiées.
- **Zones** : bande d'icônes (desktop) | barre latérale complète redimensionnable
  (200–420 pt, 20 % de la fenêtre au départ) | `CenterColumn` (le `Slot`) |
  `DetailPane` (volet de droite).
- **Composants** : `AppSidebar` (`rail`, `railExpanded`), `DetailPane`,
  `DetailPaneProvider`, `SidebarChromeProvider`, `Button`, `Icon`.
- **Effets de bord posés ici** : `useAssistantChannel`, `useSyncDeviceTimezone`,
  `useApplyFontScale` (zoom CSS sur web uniquement), `useGroupMessageFeed`.
- **Breakpoints** : `expanded` -> rail toujours visible + barre dépliable ;
  `compact` -> tiroir superposé fermé par défaut, bouton `PanelLeft` flottant
  en haut à gauche (`left-3 top-3`) quand fermé ; le volet de droite n'existe pas
  (`DetailPaneProvider available={expanded}`).
- **Safe area** : `paddingTop: insets.top` seulement ; pas d'`insets.bottom` ici
  (géré par le fil, voir 2.3).

### 2.1 Connexion — `features/auth/sign-in.screen.tsx`

- **But** : connexion/inscription en deux temps, e-mail puis code OTP (§6.1). Pas
  d'écran « créer un compte ».
- **Zones** : titre « Jean-Claude », sous-titre contextuel, champ (e-mail ou code),
  message d'erreur/notice, bouton principal, mention « Aucun mot de passe… ».
- **Composants** : `EmailStep`, `CodeStep` (renvoi avec compte à rebours
  `use-countdown`, « Modifier l'adresse e-mail »), `KeyboardAvoidingView`,
  `ScrollView`. Tout en `StyleSheet` + `Pressable` : n'utilise **ni `Button` ni
  `Input` ni `Text` de `shared/ui`**.
- **États** : inactif ; occupé (`ActivityIndicator` dans le bouton, opacité 0,5) ;
  erreur (`palette.danger`, `role="alert"`) ; notice (`palette.success`).
- **Actions** : « Recevoir un code » / « Se connecter » ; « Renvoyer le code »
  (désactivé pendant le délai) ; « Modifier l'adresse e-mail ».
- **Breakpoints** : aucun ; colonne de 420 pt max centrée.

### 2.2 Accueil du chat — `(app)/chat/index.tsx`

- **But** : amorcer une conversation sans rien demander (capture sans friction,
  §13.4.1). Le premier message crée le fil puis ouvre `/chat/:id` avec `draft`.
- **Zones** : version en haut à droite (`VersionLabel`), pastille `Sparkles`,
  « Bonjour {prénom}, qu'est-ce qu'on fait aujourd'hui ? », `Composer` (640 pt max),
  phrase « Ou reprenez une conversation déjà ouverte. ».
- **Composants** : `Composer` (+ `useAttachmentPicker`, `useComposerAttachments`),
  `Icon`, `Text`, `VersionLabel`. Pas de `ScreenShell` : aucun bandeau.
- **États** : création en cours (`busy`) ; erreur « La conversation n'a pas pu être
  créée. Réessayez dans un instant. » ; pas de chargement propre (le prénom vient
  de `useCurrentUser`).
- **Actions** : écrire/envoyer, joindre un fichier (dès cet écran), dicter.
- **Breakpoints** : aucun ; même rendu. Sur `compact` la seule navigation est le
  bouton flottant `PanelLeft`.

### 2.3 Conversation — `(app)/chat/[id].tsx` + `features/conversation/ConversationThread.tsx`

- **But** : fil de discussion avec l'assistant (mêmes composants que le canal).
- **Zones** : bandeau (`ScreenShell`, titre = titre de la conversation, retour en
  `compact`, « … » à droite, version) ; `FlatList` des messages ; barre d'erreur ;
  `QuestionCard` ; zone de saisie `Composer` (padding bas = `insets.bottom`).
  En-tête de liste : phrase d'intro (`DEFAULT_INTRO` « Écrivez ce que vous avez en
  tête. Le rangement viendra ensuite. ») + « Afficher les messages précédents ».
  Pied de liste : bulle utilisateur provisoire, texte en streaming (`Markdown`),
  suggestions en attente, `ThinkingIndicator`.
- **Composants** : `MessageRow`, `SuggestionCard` (ou `SuggestionPointer` si volet
  de droite disponible), `ResolvedSuggestionNote`, `SwitchAsideCard`, `QuestionCard`,
  `Composer`, `AttachmentFileCard`, `AttachmentThumbnail`, `Markdown`,
  `ConversationDialog` (renommer + ranger en dossiers + supprimer).
- **États** : chargement (`ActivityIndicator` centré) ; erreur de chargement
  (« Réessayer ») ou d'envoi (« Fermer ») dans une barre rouge ; pas d'état vide
  dédié (l'intro fait office) ; chargement des anciens messages (spinner/échec) ;
  « question en attente » (`QuestionCard`).
- **Actions** : envoyer (Entrée sur web), arrêter la réponse (même bouton), dicter,
  joindre, commandes slash (`/todo`, `/ranger`, `/planifier`, `/bug`, `/aide`),
  mention `@assistant` (Tab sur web). Par message : Copier, Réessayer, Modifier,
  Répondre (citation), Écouter/Arrêter la lecture, Utile / Pas utile (+ commentaire
  facultatif). Par suggestion : accepter (libellé selon la nature) / « Ignorer ».
  « Basculer » (`SwitchAsideCard`) pour sortir un sujet hors périmètre du canal.
- **Breakpoints** : `compact` -> flèche retour dans le bandeau ; `expanded` -> les
  suggestions s'ouvrent dans `DetailPane` (carte `flat`) et le fil n'affiche
  qu'un `SuggestionPointer` « Voir la proposition ».
- **Natures de suggestion** (`SuggestionCard.tsx`, 1273 lignes) : `assign_folders`,
  `create_project_folders`, `create_task_list` (éditable), `add_task_list_items`,
  `schedule_task`, `create_recurring_event`, `create_events`,
  `update_task_list_due_date`, `update_task_list_items`, `report_bug`, `remember`,
  `update_event`, `delete_item`, `update_settings`. Chacune a un libellé d'accept
  et un libellé de résultat distincts.

### 2.4 Canal permanent — `(app)/assistant.tsx`

- **But** : fil unique borné à 4 sujets (rappels, rangement, projet, retours).
  Porte aussi l'accueil post-inscription (§6.3).
- **Zones** : bandeau (titre = nom de l'assistant), actions à droite
  (« Passer » seulement pendant l'onboarding ; « Donner votre avis »), `ConversationThread`
  avec `CHANNEL_INTRO` (paragraphe explicatif).
- **Composants** : `ScreenShell` (`scrolls={false}`), `ConversationThread`,
  `FeedbackDialog`. `StyleSheet` + `Pressable`, pas `Button`.
- **États** : chargement du canal (spinner) ; erreur « Canal indisponible pour le
  moment. ».
- **Breakpoints** : pas de bouton retour ; libellé « Donner votre avis » toujours
  affiché (même en `compact`, risque de débordement du titre).

### 2.5 Mes listes — `features/todo/todo.screen.tsx`

- **But** : vue centralisée de toutes les todolistes/listes d'achats, tous dossiers
  confondus, dans l'ordre du temps (A.2).
- **Zones** : bandeau (« Mes listes », bouton `+ Liste`) ; rangée de filtres
  (`FolderFilterBar` : Tous / dossiers utilisés / Sans dossier + période Passé /
  Sans date) + bouton Tout replier/déplier + loupe ; champ de recherche (sur appui) ;
  bouton « Afficher des listes plus anciennes (N) » ; `ListsBoard` (cartes `ListCard`).
- **Composants** : `ScreenShell` (maxWidth 1100), `FolderFilterBar`, `ListsBoard`,
  `ListCard` + `TaskListEditor` (édition en ligne, glisser-déposer des lignes via
  `task-row-drag.ts`), `TaskListDialog`, `TaskDialog`, `TaskListDeleteDialog`,
  `ListDueDialog`, `ListDuePanel`, `Input`, `Button`.
- **États** : chargement (« Chargement… » texte seul) ; erreur (« Les todolistes n'ont
  pas pu être chargées… ») ; vide global (message dans `ListsBoard` : « Aucune liste
  pour l'instant. Créez-en une, ou laissez Jean-Claude vous en proposer une… ») ; vide
  filtré (« Aucune liste ne correspond. » / « Aucune liste passée. » / « Aucune liste
  sans date. » / « Aucune liste dans ce dossier. »).
- **Actions** : créer une liste ; filtrer ; chercher ; cocher/ajouter/réordonner une
  tâche ; ouvrir le détail d'une tâche (titre + notes) ; menu de carte (Modifier,
  Dupliquer, Supprimer, type tâches/achats, dossier) ; changer l'échéance (panneau
  ancré ou sélecteur navigateur) ; déplacer la carte par glisser.
- **Breakpoints** : cartes `desktop={!compact}` ; échéance via `InlinePicker` (web)
  ou `ListDuePanel` (natif) ; arrivée `?list=` met la carte en surbrillance et
  relâche les filtres.

### 2.6 Calendrier — `features/calendar/calendar.screen.tsx`

- **But** : jour / semaine / mois / année + « Todo » (todolistes par jour et par
  moment de la journée).
- **Zones** : bandeau (« Calendrier », boutons `+ Tâches` outline et `+ Événement`) ;
  `CalendarToolbar` (SegmentedControl Jour/Semaine/Mois/Année/Todo, « Aujourd'hui »,
  flèches, période ; en `compact` la période passe sur sa ligne) ; corps selon la vue.
- **Composants** : `MonthGrid` (cellules 64 pt `compact` / 96 pt `expanded`,
  pastilles en `compact`), `TimeGrid` (48 pt/heure, gouttière 44 pt, 24 h, glisser des
  listes), `YearGrid` (12 vignettes), `TodoView` + `DueListsBoard`, `EventFormDialog`,
  `EventDetailDialog`, `TaskListDetailDialog`, `TaskListDialog`, `Modal` (choix
  « Cette date seulement / Toute la série »), `SegmentedControl`.
- **États** : chargement (« Chargement… ») ; la grille horaire n'apparaît qu'une fois
  les 3 lectures arrivées (`gridReady`) ; erreur « Le calendrier n'a pas pu être
  chargé… » ; échec de déplacement (texte rouge) ; pas d'état vide dédié.
- **Actions** : créer un événement (créneau libre proposé), créer une liste datée,
  cliquer une case/événement/liste, déplacer une liste (glisser), naviguer.
- **Breakpoints** : `compact` -> clic sur une liste ouvre `TaskListDetailDialog`;
  `expanded` -> ouvre le `DetailPane` (vue Todo du jour). Vue d'ouverture réglable
  (Réglages › Calendrier).
- **Code mort probable** : `calendar/DayAgenda.tsx` n'est plus rendu (seul
  `remainingLabel` en est importé par `TaskListDetailDialog.tsx`).

### 2.7 Mails — `features/mail/mail.screen.tsx` (1221 lignes)

- **But** : lire et rédiger ses mails (plusieurs boîtes IMAP).
- **Zones (connecté)** : arbre `MailFolderTree` (« Tous les comptes », boîtes, dossiers
  repliables, boutons Écrire/Réglages) | `ListPane` (recherche « Expéditeur, objet ou
  texte », filtre Tous/Non lus, `MessageRow` local avec `MailAvatar`, sélection
  multiple Maj/Ctrl, « Annuler » après suppression) | `ReadPane` (`MessageContent`,
  `AttachmentRow`, `MessageActions` : Répondre, Répondre à tous, Transférer, Archiver,
  Supprimer, Déplacer, Indicateur, Marquer comme non lu). Séparateurs redimensionnables
  (`MailColumns`, largeurs mémorisées en `localStorage`).
- **Zones (non connecté)** : `ConnectForm` (e-mail + mot de passe d'application,
  aide par fournisseur).
- **Composants** : `MailCompose` (retard d'envoi pour « annuler », brouillon
  `use-mail-draft`), `MailSettings` (boîtes reliées, « Retirer », options d'aperçu :
  expéditeur/objet/début), `MailBody.web` (HTML en `iframe` sandboxé, images
  distantes à la demande) vs `MailBody` natif (texte seul), `download-file(.web)`.
- **États** : chargement (« Chargement… » par colonne) ; erreur boîtes ; « Aucun mail
  dans ce dossier. » / « Aucun mail ne correspond. » ; boîtes injoignables en vue
  « Tous » (`unreachableAccountIds`).
- **Breakpoints** : `expanded` = 3 colonnes ; `compact` = une colonne à la fois par
  machine à états `Stage` (`folders` | `list` | `message` | `compose`) avec retour.
- **Particularités** : composants locaux au fichier qui dupliquent des noms existants
  (`MessageRow`, `ActionButton`), lisibilité et réutilisation faibles.

### 2.8 Réglages — `features/settings/settings.screen.tsx` (840 lignes)

- **But** : préférences du compte, de l'assistant et de l'affichage.
- **Zones** (`Section` / `SettingRow` / `ActionRow` / `SaveableInput` locaux) :
  Compte (pseudo, se déconnecter) · Assistant (nom, modèle, langue) · Apparence
  (thème, taille du texte, espacement conversation, espacement Todo, couleur) ·
  « Ce qu'il peut vous proposer » (9 interrupteurs : points matin/après-midi/soir,
  rangement, dossiers projet, listes, échéances, voir agenda/listes, régler l'outil,
  retenir mes goûts) · Ma journée (début après-midi, début soir) · Calendrier (vue à
  l'ouverture) · Rappels (canal, e-mail) · Jean-Claude et moi (mémoire) · Aide (avis) ·
  Supprimer mon compte.
- **Composants** : `ScreenShell` (maxWidth 640), `SegmentedControl`, `Select`, `Switch`
  (ON vert / OFF rouge), `ColorPicker`, pastilles `Pressable` (8 presets + 1 libre),
  `MemoryDialog`, `FeedbackDialog`, `AccountDeleteDialog`, `Input`.
- **États** : pas de chargement dédié (valeurs par défaut tant que le profil arrive) ;
  message si aucun modèle actif ; champs « enregistrables » (bouton visible si modifié).
- **Breakpoints** : aucun ; une colonne de 640 pt.
- **Particularité** : « Taille du texte » n'a d'effet que sur web (zoom CSS) ; l'écran
  le dit en toutes lettres (« Sur téléphone, ce réglage arrive bientôt. »).

### 2.9 Retours des testeurs — `features/feedback/feedback-review.screen.tsx`

- **But** : revue admin des signalements, un testeur par carte, synthèse « Analyser ».
- **Composants** : `ScreenShell`, `Select` (statut Nouveau / Pris en compte / Traité /
  Écarté), `Markdown`, `Button` outline.
- **États** : spinner, erreur « Les retours n'ont pas pu être chargés. », « Aucun retour
  pour l'instant. », analyse en cours. Un non-admin est renvoyé vers `/chat`.
- **Breakpoints** : aucun.

### 2.10 Espace collaboratif — `features/workspace/workspace.screen.tsx`

- **But** : membres et invitations d'un espace (admin ou membre).
- **Zones** : bandeau (nom, « Renommer » si admin) ; « Pour démarrer » (étapes tant
  qu'aucune conversation) ; Membres (retirer via menu) ; Invitations (admin :
  adresse + message à copier, aucun e-mail envoyé) ; Quitter l'espace.
- **Composants** : `ScreenShell` (640), `WorkspaceNameDialog`, `WorkspaceLeaveDialog`,
  `Modal`, `Button`, `Input`, `ContextMenu`.
- **États** : chargement (shell sans titre) ; « Espace introuvable ».
- **Breakpoints** : aucun.

### 2.11 Fichiers d'un espace — `features/workspace/files.screen.tsx`

- **But** : fichiers joints dans les conversations de l'espace, filtrables par dossier.
- **Composants** : `FolderChip` (local), `ScreenShell` (900), `Modal` de suppression.
- **États** : « Fichiers indisponibles pour le moment. » ; vide (2 messages selon filtre).
- **Breakpoints** : retour affiché en `compact`.

### 2.12 Discussion de groupe — `features/group/group.screen.tsx`

- **But** : fil à plusieurs, l'assistant répond comme un membre (Realtime en lecture).
- **Zones** : bandeau avec 3 actions ghost (Événement, Ranger, Sur mention / Intervient
  seul) ; liste des messages ; indicateur « en train d'écrire » ; `Composer` avec
  citation.
- **Composants** : `Composer`, `ThinkingIndicator`, `GroupEventSuggestionCard`,
  `GroupListSuggestionCard`, `GroupFoldersDialog`, `GroupAssistantDialog`,
  `EventFormDialog`, `GroupDropDialog`, `CreateGroupDialog`.
- **États** : chargement ; introuvable / plus membre ; « Aucun message pour l'instant.
  Lancez la discussion. ».
- **Breakpoints** : `compact` -> retour affiché et libellés des 3 boutons masqués
  (icône seule) ; `expanded` -> icône + libellé. Pas de suggestions pilotées par le
  volet de droite ici.

### 2.13 Liste partagée d'un espace — `features/workspace-list/workspace-list.screen.tsx`

- **But** : une liste que chaque membre coche, enrichit, et dont il confie les tâches.
- **Composants** : `TaskListCardFrame/Header/Body`, `TaskRowCheckbox`, `TaskRowGrip`
  (de `shared/ui/task-list-card.tsx`), `ContextMenu` (menu de liste, choix du
  responsable), `WorkspaceListDialog` (créer / renommer / ranger / supprimer).
- **États** : chargement/erreur via le shell ; ajout de tâche « Ajouter une tâche ».
- **Breakpoints** : `desktop={!compact}` sur la carte, retour en `compact`.

### 2.14 Volet de droite — `features/detail-pane/DetailPane.tsx` (599 lignes)

- **But** : « Gauche = où l'on va, milieu = ce sur quoi on travaille, droite = le
  détail » (décision Yann, 11 novembre). Contenus (`shared/providers/detail-pane.tsx`) :
  `day`, `list`, `suggestion`.
- **Comportement** : redimensionnable (min 360 pt, par défaut 480 pt, marge 48 pt),
  bouton agrandir (le centre est alors `display: none` mais reste monté), fermer.
  Se recale sur la carte visée pendant 2,5 s (`ANCHOR_WINDOW_MS`).
- **Composants** : `ListCard`, `TodoPaneBody`, `SuggestionPaneBody`, `TaskDialog`,
  `TaskListDialog`, `TaskListDeleteDialog`.
- **Breakpoints** : n'existe qu'en `expanded`. Sur téléphone, les mêmes actions ouvrent
  des `Modal`.

### 2.15 Fenêtres et menus transverses

| Composant | Fichier | Rôle |
| --- | --- | --- |
| `SearchDialog` | `features/search/SearchDialog.tsx` | Recherche de conversation (panneau 780 pt, frappe débouncée 250 ms, 6 raccourcis de période + dates précises, filtre « Archivées », filtre dossier) |
| `FeedbackDialog` | `features/feedback/FeedbackDialog.tsx` | Avis Bug / Idée / Autre, texte libre, contexte technique joint |
| `MemoryDialog` | `features/memory/MemoryDialog.tsx` | Ce que l'assistant retient : relire, corriger, supprimer, ajouter |
| `AccountDeleteDialog` | `features/settings/AccountDeleteDialog.tsx` | Confirmation `confirm`, irréversible |
| `ConversationDialog` | `features/conversation/ConversationDialog.tsx` | Renommer + cocher plusieurs dossiers + supprimer |
| `ConversationDropDialog` / `GroupDropDialog` | idem | Glisser une conversation sur un dossier : « Ajouter » ou « Déplacer ici seulement » |
| `ConversationDeleteDialog`, `FolderDeleteDialog`, `TaskListDeleteDialog`, `WorkspaceLeaveDialog` | idem | Confirmations `variant="confirm"` |
| `InvitationsDialog` | `features/workspace/InvitationsDialog.tsx` | Titre « Notifications » : invitations en attente et historique |
| `ConversationContextMenu`, `FolderContextMenu` | idem | Clic droit / « … » / appui long |
| `ConversationNameRow`, `FolderNameRow` | idem | Renommage/création **en ligne** dans la barre (Entrée valide, Échap annule) |

---

## 3. Inventaire des composants

### 3.1 `shared/ui` (24 fichiers)

| Composant | Fichier | Variantes / props clés | Origine | Notes |
| --- | --- | --- | --- | --- |
| `Button` | `button.tsx` | `variant`: default, destructive, outline, secondary, ghost, link ; `size`: default (h-10, `sm:h-9`), sm (h-9, `sm:h-8`), lg (h-11, `sm:h-10`), icon (10x10, `sm:9x9`) | react-native-reusables (cva) | Pas de variante `loading`. Les tailles tombent sous 44 pt dès `sm:` (>= 640 px) |
| `Text` | `text.tsx` | `variant`: default, h1–h4, p, blockquote, code, lead, large, small, muted | rn-reusables | Applique `#2C2C2B` à `font-semibold` + `text-foreground` |
| `Input` | `input.tsx` | surcharge `TextInput` | rn-reusables | Sert 5-6 écrans ; l'auth ne l'utilise pas |
| `Avatar` (+ `AvatarImage`, `AvatarFallback`) | `avatar.tsx` | | rn-reusables | |
| `Collapsible` | `collapsible.tsx` | | rn-reusables | |
| `Separator` | `separator.tsx` | | rn-reusables | |
| `Icon` | `icon.tsx` | `as`, `size` (14 par défaut), `className` | rn-reusables | Lucide via `cssInterop` |
| `Modal` | `modal.tsx` | `variant`: form / confirm ; `title`, `description`, `error`, `actions[]` (variant default/outline/destructive/ghost), `destructiveAction`, `headerActions[]`, `anchor` | maison, sur `@rn-primitives/dialog` | « La seule » fenêtre. Feuille basse en `compact` (max 88 %), dialogue centré en `expanded` (max 85 %, `min-w-[440px] max-w-lg`, confirm = `max-w-md`) |
| `ContextMenu` | `context-menu.tsx` | `items[]` {label, onPress, destructive, icon}, `x`, `y` | maison | Entrée = 44 pt au doigt, plus basse au curseur |
| `AnchoredPanel` | `anchored-panel.tsx` | contenu libre, ancré au point d'appui | maison | Sans titre ni bouton, enregistre aussitôt |
| `Select` | `select.tsx` | `options[]` {value, label, description}, `placeholder`, `accessibilityLabel` | maison | Liste ancrée |
| `SegmentedControl` | `segmented-control.tsx` | générique `T extends string` | maison | Sélection = `accent-soft` |
| `Switch` | `switch.tsx` | `value`, `onValueChange`, `disabled` | maison | Rail 60x30, texte ON/OFF, fonds `switchOn`/`switchOff` |
| `ColorPicker` | `color-picker.tsx` | `value`, `onChange` (hex) | maison, `react-native-svg` | Carré S/V + teinte + champ hex |
| `DateTimeField` | `date-time-field.tsx` / `.web.tsx` | `mode`: date / time, `clearable`, `placeholder` | maison | Natif = sélecteur système ; web = champ navigateur + `time-wheel.web.tsx` |
| `InlinePicker` | `inline-picker.tsx` / `.web.tsx` | `mode`, `onNativePress` | maison | Natif ouvre `ListDuePanel`, web ouvre le sélecteur navigateur sur place |
| `TimeWheel` | `time-wheel.web.tsx` | web seulement | maison | |
| `Markdown` | `Markdown.tsx` (+ `lib/markdown.ts` parseur) | `children: string` | maison | Réservé à la parole de l'assistant ; espacement piloté par Réglages |
| `ScreenShell` / `ScreenHeader` / `VersionLabel` | `screen-shell.tsx` | `title`, `action`, `onBack`, `maxWidth`, `scrolls`, `scrollRef` ; consts `READING_MAX_WIDTH` 900, `GRID_MAX_WIDTH` 1100, `FORM_MAX_WIDTH` 640, `HEADER_HEIGHT` 56 | maison | Bandeau 56 pt, titre 16 pt semi-gras, version `xs` à l'extrême droite |
| `TaskListCardFrame/Header/Body`, `TaskRowCheckbox`, `TaskRowGrip`, `TaskRowHeightProvider` | `task-list-card.tsx` | `desktop`, `flat`, `highlighted`, `shopping`, `revealOnHover`, `compact`, `singleLine` | maison | Partagée Mes listes / espace / volet |
| `NativeOnlyAnimatedView` | `native-only-animated-view.tsx` | | rn-reusables | |
| `NotBuiltYet` | `not-built-yet.tsx` | `phase`, `items[]` | maison | **Inutilisé** |

### 3.2 Composants par feature

| Feature | Composants (dossier `features/…`) |
| --- | --- |
| `auth` | `EmailStep`, `CodeStep` ; hooks `use-sign-in`, `use-countdown` |
| `navigation` | `AppSidebar` (1459 l., contient `NavRow`, `RailIcon`, `FolderGroup`, `ConversationRow`, `RecentGroupRow`, `TodoListRow`…), `SidebarSection` (`SectionLabel`, `ShowMoreRow`, `RowMenuButton`, `useSectionOpen`), `sidebar-drag.ts`, `use-sidebar-data.ts` |
| `conversation` | `Composer`, `MessageRow` (+ `QuoteBlock`, `MessageEditor`, `CopyAction`, `IconAction`, `RatingCommentBox`), `SuggestionCard` (+ `EditableTaskLists`, `FolderChoice`, `ResolvedSuggestionNote`), `SuggestionPaneBody` (+ `SuggestionPointer`), `QuestionCard` (+ `ChoiceRow`), `SwitchAsideCard`, `ThinkingIndicator` (+ `PixelWave`, `SpinningCog`), `AttachmentFileCard`, `AttachmentThumbnail`, `ConversationDialog` (+ `FolderChecklist`, `FolderCheck`), `ConversationContextMenu`, `ConversationDeleteDialog`, `ConversationDropDialog`, `ConversationNameRow` ; hooks `use-conversation-thread`, `use-suggestions`, `use-dictation`, `use-speech`, `use-attachment-picker`, `use-composer-attachments`, `use-conversation-actions` |
| `folder` | `FolderContextMenu`, `FolderDeleteDialog`, `FolderNameRow`, `use-folder-actions` |
| `todo` | `ListsBoard`, `ListCard`, `TaskListEditor` (916 l.), `TaskRow`, `FolderFilterBar`, `TaskListDialog` (558 l.), `TaskDialog`, `ListDueDialog`, `ListDuePanel`, `TaskListDeleteDialog`, `task-row-drag.ts`, `use-list-open.ts` |
| `calendar` | `CalendarToolbar`, `MonthGrid`, `TimeGrid`, `YearGrid`, `TodoView`, `DueListsBoard`, `DayAgenda` (mort), `EventFormDialog`, `EventDetailDialog`, `TaskListDetailDialog` ; `lib/pointer-drag.ts`, `list-drag.ts`, `range.ts`, `event-form.ts` |
| `mail` | `MailFolderTree`, `MailColumns`, `MailCompose`, `MailSettings`, `ConnectForm`, `MailBody(.web)`, `MailAvatar` ; hooks `use-mail`, `use-mail-draft`, `use-mail-preview`, `use-collapsed` |
| `workspace` | `WorkspaceSidebarBody`, `WorkspaceFolderTree`, `WorkspaceFolderDialog`, `WorkspaceNameDialog`, `WorkspaceLeaveDialog`, `InvitationsDialog`, `InvitationBanner` (**inutilisé**), `WorkspaceSwitcher` (**inutilisé**) |
| `group` | `CreateGroupDialog`, `GroupAssistantDialog`, `GroupDropDialog`, `GroupFoldersDialog`, `GroupEventSuggestionCard`, `GroupListSuggestionCard` ; `use-group-realtime`, `use-groups` |
| `workspace-list` | `WorkspaceListDialog` |
| `detail-pane` | `DetailPane`, `TodoPaneBody`, `pane-viewport.ts` |
| `search` | `SearchDialog` |
| `feedback` | `FeedbackDialog`, `feedback-review.screen` |
| `memory` | `MemoryDialog` |
| `settings` | `settings.screen` (sous-composants locaux), `AccountDeleteDialog` |

### 3.3 Providers et hooks transverses

- `shared/providers/theme-provider.tsx` — `useTheme()` -> `{ palette, scheme, cssVariables }`,
  publie la palette en variables CSS (`--background`, `--primary`…) via `vars()`.
- `shared/providers/auth-provider.tsx` — session Supabase (auth seulement).
- `shared/providers/detail-pane.tsx` — état du volet de droite (`content`, `width`, `expanded`).
- `shared/providers/sidebar-chrome.tsx` — indique si la barre est repliée (décale le titre).
- Hooks : `use-breakpoint` (seuil 768), `use-spacing` (facteur conversation/todo),
  `use-font-scale` (zoom web), `use-profile` (+ `useAssistantName`,
  `useCalendarDefaultView`, `useDayPartBounds`), `use-task-lists`, `use-folder-choices`,
  `use-current-user`.
- `shared/lib/fonts.ts` — `FONT_FAMILY` : « Arial, Helvetica, sans-serif » (web) /
  « Arial » (natif) ; aucune police embarquée.

### 3.4 Deux systèmes de style coexistent

- 79 fichiers utilisent `className` (NativeWind), 30 utilisent `StyleSheet.create`,
  11 les deux. Les écrans anciens (auth, assistant, `ConversationThread`, `Composer`,
  `ScreenShell`, `Modal`'s alentours) sont en `StyleSheet` ; les récents en classes.
- 42 fichiers utilisent `<Pressable>` brut, 42 utilisent `<Button>`.

---

## 4. Tokens actuels

### 4.1 `packages/design/src/tokens.ts`

**Espacement** (`spacing`, pas de 4) : xs 4 · sm 8 · md 12 · lg 16 · xl 24 · xxl 32 · xxxl 48.

**Rayons** (`radius`) : sm 6 · md 10 · lg 16 · pill 999.

**Taille de texte** (`fontSize`) : xs 12 · sm 14 · md 16 · lg 20 · xl 24 · xxl 32.

**Graisses** (`fontWeight`) : regular 400 · medium 500 · semibold 600 · bold 700.

**Cible tactile** : `MIN_TOUCH_TARGET = 44`.

**Typographie** : une seule famille Arial (voir 3.3). Pas d'échelle d'interlignes dans
les tokens (valeurs en dur : paragraphes Markdown 22, `fontSize.sm` + 20…).

**Pas de tokens** pour : ombres, élévation, durées/courbes d'animation, z-index,
opacités, bordures (épaisseur), tailles d'icônes, largeurs de colonne (les
constantes 640/900/1100 vivent dans `shared/ui/screen-shell.tsx`, le point de
rupture 768 dans `use-breakpoint.ts`).

### 4.2 Palette — thèmes clair / sombre

| Jeton | Clair | Sombre | Rôle |
| --- | --- | --- | --- |
| `background` | `#FFFFFF` | `#0B0B0F` | fond d'écran |
| `surface` | `#F7F7F8` | `#17171C` | fond secondaire, champs, `muted`, `secondary` |
| `surfaceElevated` | `#FFFFFF` | `#1F1F26` | cartes, popovers |
| `border` | `#E4E4E7` | `#2A2A33` | filets, `input` |
| `text` | `#18181B` | `#FAFAFA` | texte |
| `textStrong` | `#2C2C2B` | `#FAFAFA` | semi-gras (règle Yann) |
| `textMuted` | `#71717A` | `#A1A1AA` | texte secondaire |
| `accent` | `#107FEA` | `#818CF8` | couleur d'assistant (par défaut) |
| `accentText` | `#FFFFFF` | `#0B0B0F` | texte posé sur l'accent |
| `accentSoft` | `#E3E4FC` | `#242745` | bulle utilisateur, sélection, bannières |
| `accentSoftText` | `#18181B` | `#FAFAFA` | texte sur `accentSoft` |
| `listSoft` | `#DDF3E4` | `#1B3A2A` | listes dans le calendrier |
| `sharedSoft` | `#FCEBD0` | `#47381A` | événements d'espace |
| `danger` | `#DC2626` | `#F87171` | erreurs, destructif |
| `success` | `#16A34A` | `#4ADE80` | succès |
| `switchOn` | `#00FF88` | `#00FF88` | interrupteur ON |
| `switchOff` | `#FF0033` | `#FF0033` | interrupteur OFF |

`DEFAULT_ACCENT = #107FEA`. Remarque : le clair par défaut est bleu `#107FEA`, le
sombre par défaut est indigo `#818CF8` (`darkPalette.accent`), mais dès que le profil
est chargé `ThemedRoot` impose `assistantColor ?? DEFAULT_ACCENT` : en sombre, le
`#818CF8` n'est donc jamais visible sauf avant le chargement du profil.

### 4.3 Couleur d'assistant choisie par l'utilisateur

- Source : `profile.preferences.assistantColor` (hex), lu par `ThemedRoot`
  (`app/_layout.tsx`) puis passé à `ThemeProvider accent`.
- `buildPalette(scheme, accent)` (`packages/design/src/theme.ts`) ne remplace que :
  `accent`, `accentText` (noir `#18181B` ou blanc selon luminance WCAG, seuil 0,5),
  `accentSoft` (mélange à 82 % de blanc en clair, 72 % de noir en sombre),
  `accentSoftText` (= `text` du thème). Fonds, textes, `listSoft`, `sharedSoft`,
  `switch*` ne bougent pas.
- 8 presets (`ASSISTANT_ACCENTS`) : Azur `#107FEA`, Violet `#8B5CF6`, Bleu `#2563EB`,
  Turquoise `#0D9488`, Vert `#16A34A`, Ambre `#D97706`, Orange `#EA580C`, Rose `#DB2777`.
- Réglages : en plus des 8 presets, une 9e pastille « Couleur personnalisée » ouvre
  `ColorPicker` (teinte libre). Cela contredit le commentaire de `ASSISTANT_ACCENTS`
  (« liste fermée… une teinte prise au hasard y perd son contraste »).
- Propagation : `ThemeProvider` publie la palette en variables CSS NativeWind
  (`--primary` = `accent`, `--accent-soft`, `--list-soft`, `--shared-soft`, `--muted`…).
  Piège de nomenclature : `accent` de `@jc/design` = `primary` de shadcn ; `accent` de
  shadcn = fond de survol (`palette.surface`).
- Usage de l'accent : bandeau (flèche retour), pastille « + » de la barre, bouton
  `default`, bulle utilisateur (`accentSoft`), bouton d'envoi, sélection de la barre,
  liens, liseré de dépôt de fichier, avatars mail (via les 8 presets).

### 4.4 Thème

- `Theme = "light" | "dark" | "system"` (`packages/domain/src/user/preferences.schema.ts`).
  `system` suit `useColorScheme()`, appliqué après hydratation (`hydrated`) pour éviter
  l'éclair clair du pré-rendu web. Le thème est décidé uniquement par `ThemeProvider` ;
  la classe `dark` de Tailwind n'est jamais posée (`darkMode: "class"`), les variantes
  `dark:` de shadcn sont donc inertes.
- Taille du texte (`FONT_SCALE_FACTORS`) : small 0,9 · normal 1 · large 1,15 · xlarge
  1,3 — zoom CSS sur la racine (web uniquement).
- Espacement des lignes (`SPACING_FACTORS`) : tiny 0,7 · small 0,85 · normal 1 ·
  large 1,25 · xlarge 1,5 — deux zones (conversation, Todo du calendrier).

### 4.5 Valeurs en dur relevées hors tokens

- Couleurs : `#2C2C2B` (`text.tsx`), `#0B0B0F`/`#FFFFFF` (`switch.tsx`),
  `#FFFFFF` (`AttachmentThumbnail`, `color-picker`), `#107fea` (`MailBody.web.tsx`),
  `#000000`/`#FFFFFF` et teintes pures du sélecteur (`color-picker.tsx`), `bg-black/50`
  (voile du tiroir, `(app)/_layout.tsx`), gris de défilement en `rgba(128,128,128,.3)`
  (`global.css`), valeurs de repli de `global.css` (copie manuelle du clair).
- Tailles : `text-[10px]` (8 occurrences), `text-[11px]` (7), `text-xs` (124) et `text-sm`
  (144) dominent ; `text-base` 8, `text-lg` 4, `text-xl` 3. Le corps de lecture des
  messages utilise `fontSize.md` 16 / interligne 22.
- Dimensions : `HOUR_HEIGHT 48`, `GUTTER_WIDTH 44` (`TimeGrid`), `SIDEBAR_*` 200/256/420/56,
  `HEADER_HEIGHT 56`, `PANE_MIN_WIDTH 360`, `DETAIL_PANE_DEFAULT_WIDTH 480`,
  `PANEL_WIDTH 780` (recherche), switch 60x30, vignette pièce jointe 56, carte fichier 168.

---

## 5. Points de friction UI/UX repérés

Classés par gravité estimée pour une refonte. Tout est tiré du code ; à confirmer
visuellement.

### 5.1 Navigation et structure

1. **Un seul niveau de navigation, tout dans la barre.** Sur téléphone, atteindre
   Calendrier, Listes, Mails ou Réglages exige : ouvrir le tiroir (bouton `PanelLeft`
   flottant en haut à gauche), viser, puis le tiroir se referme. Pas de barre d'onglets
   basse, alors que le §4.5 vise des patterns natifs. L'écran d'accueil, lui, n'a pas de
   bandeau : le bouton flottant est la seule porte.
2. **La barre latérale est surchargée.** Elle empile, dans l'ordre : 3 icônes d'outil,
   « Nouvelle conversation », canal permanent, 3 raccourcis, « Nouvel espace
   collaboratif », puis 3 grandes sections (dossiers, collaborations, récents) et un
   pied de compte. « Nouvel espace collaboratif » existe deux fois (rangée de tête et
   « + » de « Mes collaborations »). Les actions rares (Fichiers, Membres) sont
   enfouies dans un menu « … ».
3. **Docs périmées.** `docs/ARCHITECTURE.md` §2.1 et `.claude/rules/200-app.md`
   annoncent « onglets + tiroir » ; `chat/_layout.tsx` parle d'« onglet Conversations » ;
   `ListCard`/`TaskListEditor` parlent d'« onglet Mes listes ». Le code est une
   sidebar. À corriger avant de baser un design dessus.
4. **Retour incohérent.** Le bouton retour du bandeau ne s'affiche qu'en `compact` et
   dit « Revenir à la liste des conversations » (`screen-shell.tsx`) quel que soit
   l'écran (Fichiers, liste d'espace, groupe, conversation).
5. **Invitations et notifications** : l'icône enveloppe de la barre (`Mail`) ouvre une
   fenêtre « Notifications » alors qu'un raccourci voisin « Mails » mène à la messagerie :
   même icône, deux sens.
6. **Canal permanent très mis en avant mais mal expliqué** : `CHANNEL_INTRO` est un
   paragraphe dense en tête de fil ; « Canal permanent » est du jargon produit ; le
   libellé de barre `Nom - Canal permanent` mêle graisses.

### 5.2 Cohérence visuelle

7. **Deux systèmes de style** (NativeWind vs `StyleSheet`, section 3.4), et deux
   familles de boutons (`Button` vs `Pressable` maison). Résultat : `SignInScreen` et
   `assistant.tsx` sont visuellement hors système (bouton plein `radius.md` 48 pt vs
   `Button` `rounded-md` 40/36 pt).
8. **Aucune échelle de texte réelle.** `fontSize` va de 12 à 32 mais l'UI vit à 12–14 px
   (`text-xs` 124 usages, `text-sm` 144) avec des `text-[10px]` / `text-[11px]` en
   dur. Pas de hiérarchie titre/sous-titre définie ; `Text variant="h1…"` (4xl, 3xl…)
   existe mais n'est pas utilisé pour les titres d'écran (bandeau en `fontSize.md` 16).
9. **Une seule famille de police (Arial)**, non embarquée : rendu différent
   iOS/Android/web (Roboto sur Android). Aucune identité typographique.
10. **Un seul bandeau d'écran très pauvre** : titre à gauche, une action à droite, plus
    une version (`v…`) affichée en permanence sur chaque écran et en coin de l'accueil.
11. **Couleurs fonctionnelles saturées** : `switchOn #00FF88` / `switchOff #FF0033`
    (demande Yann), vert/rouge purs dont le contraste avec le fond blanc est faible ;
    ils détonnent avec la palette douce et le rouge OFF se lit comme une erreur sur des
    réglages simplement désactivés. 9 interrupteurs côte à côte dans « Ce qu'il peut
    vous proposer ».
12. **Couleur d'assistant libre** (`ColorPicker`) : `buildPalette` ne recalcule que
    `accent*`. Une teinte claire/jaune donne un bouton `default` lisible (texte noir)
    mais `accentSoft` est un simple mélange : aucun contrôle de contraste de l'accent
    sur `background` (liens, flèche retour, icônes) — risque en clair comme en sombre.
13. **Dark mode partiel.** `listSoft`/`sharedSoft` sont définis, mais les teintes
    `MailAvatar` viennent des 8 presets sans variante sombre ; le sélecteur de couleur
    et le voile du tiroir sont littéraux ; variantes `dark:` de `Button` inertes
    (la classe `dark` n'est jamais posée, section 4.4).
14. **Valeurs de repli copiées à la main** (`global.css` vs `tokens.ts`) : deux sources
    pour le clair avant hydratation.

### 5.3 Accessibilité et ergonomie tactile

15. **Cibles sous 44 pt.** `Button` : `h-10 sm:h-9` (36 pt dès 640 px), `sm` = 32 pt,
    `icon` = 36 pt ; alors que `MIN_TOUCH_TARGET` est un invariant de la rule 200. Des
    contournements existent (`style={{ minWidth: MIN_TOUCH_TARGET … }}` dans `todo.screen`),
    ce qui confirme l'écart. Boutons d'envoi/micro du `Composer` : 32 pt visibles + `hitSlop`.
    `Switch` : rail 30 pt + `hitSlop` 7. Rangées de la barre à hauteur d'un curseur.
16. **`Select` et `SegmentedControl`** : usage à 5 options (calendrier) sur 360 pt de
    large = segments serrés (Jour/Semaine/Mois/Année/Todo) ; `Toolbar` doit replier la
    période sur une 2e ligne en `compact`.
17. **Réglage « Taille du texte » inopérant sur mobile** (zoom CSS web uniquement) —
    l'écran l'avoue, mais c'est un réglage d'accessibilité central absent du natif.
18. **Libellés d'action par icône seule** nombreux (`MoreHorizontal`, « … » au survol
    seulement sur desktop via `revealOnHover`) : découvrabilité faible au clavier/tactile ;
    les actions de message (Copier, Modifier, Répondre, Écouter, Utile…) n'apparaissent
    qu'au survol côté web (`HOVER_GRACE_MS`) — comment s'affichent-elles sur mobile ?
    À vérifier visuellement.
19. **Glisser-déposer au cœur des gestes** (conversations -> dossiers, lignes de tâches,
    listes -> jours) : pas d'équivalent clavier ni, côté tactile, de signal clair
    (poignée `TaskRowGrip` seulement dans les listes).

### 5.4 Écrans et flux

20. **Conversation : concentration de comportements dans un seul fil.** Messages,
    streaming, suggestions (14 natures), question en attente, bascule de sujet,
    citation, notation, dictée, lecture vocale, commandes slash, pièces jointes. Le
    `Composer` porte tout (`/commandes`, `@mention`, dictée, trombone, envoi/stop), sans
    état vide pédagogique : l'intro est une ligne grise `textMuted`.
21. **Suggestions : deux modèles de présentation** — carte en fin de fil (`compact`),
    renvoi « Voir la proposition » vers le volet de droite (`expanded`). Le geste
    d'acceptation n'est donc pas au même endroit selon la taille.
22. **Calendrier : double création et double détail.** « + Tâches » / « + Événement » ;
    cliquer une liste ouvre le volet (`expanded`) ou une modale (`compact`) ; la vue Todo
    existe en onglet du calendrier **et** dans le volet. Vocabulaire « Todo » (anglais) vs
    « Mes listes » / « todoliste » ailleurs.
23. **Vocabulaire non unifié** : « Mes listes » / « Todo » / « todoliste » / « liste de
    tâches » ; « Récents » / « Conversations » ; « espace collaboratif » / « équipe » /
    « collaborations » ; « Retours des testeurs » / « Donner votre avis » / « Signaler un
    problème ». « Canal permanent » est du jargon.
24. **Chargement sommaire.** Beaucoup d'écrans affichent un simple texte « Chargement… »
    en `text-xs` (Mes listes, Calendrier, Mails, Mémoire, Recherche) ; aucun
    squelette, une seule animation (`ThinkingIndicator` : pixels + roue dentée + compteur).
25. **États vides discrets** : messages `text-muted-foreground text-sm` sans icône ni
    action (« Aucune liste pour l'instant… », « Aucun mail… », « Aucun fichier… ») ; seul
    le canal et l'espace neuf (« Pour démarrer ») guident.
26. **Erreurs : toutes en texte rouge court**, sans bouton « Réessayer » sauf le fil de
    conversation. Mails : écran racine `ScreenShell` hérite d'un `scrolls={!connected}`,
    le comportement de défilement change selon l'état de connexion.
27. **Mail : écran géant (1221 lignes)** avec composants locaux homonymes
    (`MessageRow`, `ActionButton`) ; sur natif le corps est en texte seul (`MailBody.tsx`),
    asymétrie web/natif assumée mais visible.
28. **Réglages : page de ~25 lignes de réglages** sur une colonne ; les 9 capacités de
    « Ce qu'il peut vous proposer » sont des interrupteurs ON/OFF sans regroupement
    explicatif ; trois réglages d'espacement/taille voisins ; actions dangereuses
    (« Supprimer mon compte ») en pied de page sans séparation forte.
29. **Fenêtres modales étroites en `expanded`** : `min-w-[440px] max-w-lg` ; formulaires
    d'événement/liste très longs (11 champs pour `TaskListDialog` : titre, tâches, nature,
    échéance, heure, heure de fin, répétition, rappel, lieu, notes, dossier) alors que
    la règle produit §13.4.1 exige une capture sans friction.
30. **Rangement : cohérent avec A.1** (cases à cocher, plusieurs dossiers) mais exposé
    par 4 chemins (menu « … », ConversationDialog, glisser sur un dossier,
    `/ranger`) — surface d'apprentissage élevée.

### 5.5 Dette et code mort à signaler (hors périmètre de cette mission)

- Inutilisés : `shared/ui/not-built-yet.tsx`, `features/workspace/WorkspaceSwitcher.tsx`,
  `features/workspace/InvitationBanner.tsx` ; `features/calendar/DayAgenda.tsx` (sauf
  `remainingLabel`).
- Fichiers très longs à découper avant toute refonte : `AppSidebar.tsx` 1459 l.,
  `SuggestionCard.tsx` 1273 l., `mail.screen.tsx` 1221 l., `TaskListEditor.tsx` 916 l.,
  `settings.screen.tsx` 840 l., `MessageRow.tsx` 770 l.
- Pas de tests d'écran (cohérent avec `300-tests.md`) : toute refonte visuelle se
  vérifie à la main sur 4 plateformes x 2 thèmes x 2 breakpoints.
