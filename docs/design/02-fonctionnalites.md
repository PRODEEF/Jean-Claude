# 02 — Fonctionnalités de Jean-Claude (cartographie pour le design)

Document de travail destiné à la conception UI/UX. Il recoupe `CLAUDE.md`,
`.claude/rules/400-produit.md`, `ROADMAP.md`, `TODOLIST.md`,
`docs/SUIVI-BACKLOG.md`, `docs/ARCHITECTURE.md`, `apps/api/src` et
`packages/domain`. Rien n'a été exécuté : les statuts viennent de la lecture du
code et des documents de suivi.

Légende des états : **Livré** (code présent, testé automatiquement) · **Partiel**
(socle ou une partie seulement) · **Prévu** (rien de construit, ou décision
ouverte). La mention « non joué » signale ce que les documents de suivi disent
n'avoir jamais été essayé sur de vraies données, un vrai modèle ou un
téléphone.

Réserve de lecture : `docs/ARCHITECTURE.md` §5 est en retard sur le code (il
dit que le planificateur de rappels n'existe pas, alors que `feature/reminders`
et le minuteur Supabase toutes les 5 minutes sont livrés selon la TODOLIST).
En cas de désaccord, la TODOLIST et le code priment.

---

## 1. Cartographie des fonctionnalités par domaine

Préfixe commun des endpoints : `/api`. Toutes les routes sont authentifiées,
sauf `health` et `cron/reminders` (jeton de cron).

### 1.1 Authentification et compte

| Fonctionnalité | État | Module / endpoint |
| --- | --- | --- |
| Connexion par e-mail + code à usage unique (§6.1) | Livré | Supabase Auth côté client ; `packages/domain/src/auth` ; écran `(auth)/sign-in` |
| Gabarit d'e-mail avec code à 8 chiffres | Partiel | `npx supabase config push` à passer, sinon le projet hébergé envoie un lien |
| 2FA par SMS (§6.2) | Prévu | Aucun module |
| Profil et réglages du compte | Livré | `GET/PATCH /me` (`domain/user`) |
| Suppression du compte (droit à l'effacement) | Livré | `DELETE /me`, confirmation dans les réglages |
| Politique de confidentialité, comptes stores | Prévu | Hors code, obligatoire avant publication |

### 1.2 Conversations

| Fonctionnalité | État | Module / endpoint |
| --- | --- | --- |
| Lister, créer, renommer, archiver, supprimer | Livré | `/conversations` (`domain/conversation`) |
| Fil de messages, réponse en flux (SSE) | Livré | `GET/POST /conversations/:id/messages` |
| Éditer un message, relancer une réponse, changer de variante | Livré | `PUT .../messages/:messageId`, `POST .../retry`, `POST .../switch` |
| Marquer lu (pastille de non-lu) | Livré | `POST /conversations/:id/read` |
| Notation d'une réponse (pouce) | Partiel | `/feedback/messages/:messageId/rating` ; le pouce choisi n'est pas restauré après rechargement |
| Pièces jointes d'un message (image, PDF) | Livré | `/attachments` (`domain/attachment`), vision selon le modèle |
| Commandes `/todo`, `/planifier`, `/ranger`, `/bug`, `/aide` | Livré | `packages/domain/src/command` |
| Extraire une todoliste depuis une conversation | Livré | `POST /conversations/:id/extract-task-list` |
| Indicateur d'attente (« Jean-Claude réfléchit », compteur, carrés qui sautent) | Livré | `ThinkingIndicator` (V0.00.8) ; reste à choisir : raisonnement affiché ou étapes d'attente |
| Choix du modèle par l'utilisateur (catalogue de trois modèles, repère « souverain ») | Livré | `profiles.llm_model`, `/health` pour `isSovereign` |
| Modèle de repli si quota atteint | Prévu | Dette connue : un quota atteint tue le tour |
| Transformer une conversation solo en conversation collaborative | Prévu | À spécifier |
| Proposer de scinder la conversation quand le sujet change | Prévu | Rien de fait |

### 1.3 Dossiers (multi-parents)

| Fonctionnalité | État | Module / endpoint |
| --- | --- | --- |
| Arborescence de dossiers (profondeur 5, écart assumé au §3) | Livré | `/folders` (`domain/folder`) |
| Une conversation dans plusieurs dossiers (invariant 4) | Livré | `PUT /conversations/:id/folders`, table `conversation_folders`, colonne `source` (user / assistant) |
| Rangement manuel par cases à cocher, glisser-déposer (conversation sur dossier, dossier dans dossier) | Livré | Écran dossiers |
| Menus « … » uniformes (Mes dossiers, collaborations, sous-dossiers) | Livré | V0.00.2 ; reste : supprimer un espace entier, menus des conversations et listes |
| Proposition de rangement par l'assistant | Livré | Outils `suggest_folders`, `suggest_project_folders` → suggestions `assign_folders`, `create_project_folders` |
| Suppression de dossier proposée par l'assistant, avec question sur le contenu | Prévu | À faire |
| Pool de dossiers de vie (banque, santé, voiture…) | Prévu | Idée « DRIVE » |
| « Projet » et instructions par dossier | Prévu | Gros chantier de conception (dossier ou projet ?) |
| Regroupement Perso / Pro | Prévu | Colonne `category` posée, non exploitée |

### 1.4 Assistant, canal permanent et suggestions

| Fonctionnalité | État | Module / endpoint |
| --- | --- | --- |
| Canal permanent unique, borné à quatre sujets (A.10) | Livré | `GET /conversations/assistant`, bornage dans `buildSystemPrompt` |
| Suggestions en attente, acceptées ou ignorées d'un geste (§12.1) | Livré | `domain/suggestion`, `GET /assistant/suggestions`, `POST /assistant/suggestions/:id/resolve` |
| Natures de suggestion | Livré | `create_task_list`, `add_task_list_items`, `schedule_task`, `assign_folders`, `create_project_folders`, `create_recurring_event`, `create_events`, `update_task_list_due_date`, `update_task_list_items`, `report_bug`, `remember`, `update_event`, suppression d'un élément, réglages |
| Interrupteurs des capacités (le serveur refuse la suggestion si désactivée) | Livré | `assistantScope` dans les réglages ; non joué avec un vrai modèle |
| Outil de bascule vers une nouvelle conversation | Livré | `open_new_conversation` |
| Le modèle voit l'agenda des 7 jours et les listes | Livré | Contexte injecté, réglage pour le couper |
| Longue liste séparée par sujet (jusqu'à 10 listes, heures enchaînées) | Livré | V0.00.21, jamais joué avec un vrai modèle |
| Réglages commandés par l'assistant (thème, couleur, nom, vue du calendrier, rappels, horaires, taille du texte, langue) | Partiel | `suggest_update_settings` ; liste fermée, à étendre à toutes les options |
| Durée de tâche estimée au quart d'heure | Livré | Non joué avec un vrai modèle |
| Cas où le modèle redemande « Cela te convient ? » au lieu de poser la carte | Partiel | Bug CERVEAU ouvert |
| Proposition écartée annoncée à tort comme « créée » | Prévu | Le serveur doit renvoyer l'échec au modèle ou à l'utilisateur |
| L'assistant remplit le lieu d'un rendez-vous | Prévu | En stand by |
| Horloge interne partagée (date et heure exactes) | Partiel | Date et heure injectées à chaque message ; orchestration complète à finir |

### 1.5 Todolistes

| Fonctionnalité | État | Module / endpoint |
| --- | --- | --- |
| Listes et tâches : créer, cocher, dater, ranger, sous-tâches (un niveau) | Livré | `/tasks` (`domain/task`), `/tasks/:id/items` |
| Types de liste (tâches, achats), moment (matin, après-midi, soir), heure, durée | Livré | `domain/task`, `packages/domain/src/task` |
| Mes listes dans l'ordre du temps, boutons Passé / Sans date, passé par tranches de 10 | Livré | Écran `todo`, V0.00.24 à V0.00.54 |
| Cocher une liste d'un geste (état déduit des tâches) | Livré | V0.00.50 |
| Dupliquer une liste | Livré | V0.00.95 |
| Glisser-déposer des tâches | Partiel | Web livré, mobile non fait |
| Listes d'espace collaboratif au même format que Mes listes | Livré | `/workspace-lists` ; reste le clavier (Entrée, Tab) |
| « Voir plus » pour un titre trop long | Prévu | Titre limité à 120 caractères |
| Import des todos Notion | Prévu | Aucun import, piste CSV |
| Todo multi-colonnes façon Notion / ClickUp | Prévu | Idée P2 |

### 1.6 Calendrier

| Fonctionnalité | État | Module / endpoint |
| --- | --- | --- |
| Vues Jour, Semaine, Mois, Année, Todo ; vue d'ouverture réglable | Livré | Écran `calendar` ; `GET /calendar`, `GET /tasks/occurrences` |
| Rendez-vous et séries récurrentes (rrule, exceptions) dépliés en occurrences | Livré | `domain/calendar`, `occurrences.ts`, `list-occurrences.ts` |
| « Seulement cette date » ou « toute la série » | Partiel | `PUT /tasks/:id/occurrences` ; en glissant en Semaine / Jour, la série entière bouge sans question |
| Glisser une liste vers un autre jour / moment (jours passés autorisés) | Livré | Web seulement |
| Volet de droite (Calendrier – Todo, Mes listes) | Livré | `detail-pane` ; pas de volet sur téléphone |
| Fusion rendez-vous / todo (un seul objet) | Partiel | Étapes 1 à 4 côté serveur ; écrans (5) et retrait de `calendar_events` (6) à faire |
| Plus de choix de répétition (« tous les lundis », jours travaillés) | Prévu | Décision de conception ouverte |
| Synchronisation iPhone / Android / Google (flux ICS puis Google deux sens) | Prévu | Étape 5 du plan |

### 1.7 Rappels et points du jour

| Fonctionnalité | État | Module / endpoint |
| --- | --- | --- |
| Rappel dans le canal et par e-mail avant un rendez-vous | Livré | `feature/reminders`, `POST /cron/reminders` (minuteur Supabase toutes les 5 min) |
| Rappels humanisés, écrits par le modèle (tutoiement, repli sur phrase fixe) | Livré | `reminder-writer.ts` ; ton non jugé avec un vrai modèle |
| Point du matin (charge des listes comptée en base), après-midi, soir | Livré | `feature/morning-brief` ; après-midi et soir désactivés d'office |
| Pas de spam : le point attend que les messages passés soient lus | Livré | Côté serveur, à voir en vrai |
| Lien « voir le rendez-vous » dans le rappel | Prévu | À construire |
| Heure du point réglable, horaires matin / après-midi / soirée / soir | Prévu | Nouveau moment « Soirée » |
| Météo et routine sportive (dossier « Suggestions vie courante ») | Prévu | Réglage ville, Open-Meteo |
| Enveloppe de notifications répétée dans le canal | Prévu | À cadrer |

### 1.7 bis Mémoire (« Ce que Jean-Claude sait de moi »)

| Fonctionnalité | État | Module / endpoint |
| --- | --- | --- |
| Souvenirs proposés (carte Retenir / Ignorer), relire, corriger, supprimer, ajouter | Livré | `/memories` (`domain/memory`), suggestion `remember` |
| Réglage pour couper l'apprentissage | Livré | `assistantScope` |

### 1.8 Recherche

| Fonctionnalité | État | Module / endpoint |
| --- | --- | --- |
| Plein texte sur titres et contenu des messages, filtres dossiers, période, archivées | Livré | `GET /search` (`feature/search`) |

### 1.9 Groupes, espaces collaboratifs et Realtime

| Fonctionnalité | État | Module / endpoint |
| --- | --- | --- |
| Espaces : création, renommage, membres, rôles, invitations par e-mail | Livré | `/workspaces` |
| Discussions de groupe, messages, « en train d'écrire » | Livré | `/groups`, Realtime en lecture (`use-group-realtime.ts`, exception à l'invariant 3) |
| Suggestions de groupe (listes, événements partagés) | Livré | `/groups/:id/suggestions`, `/event-suggestions` |
| Listes, événements et fichiers d'un espace | Livré | `/workspace-lists`, `/workspace-events`, `/attachments` |
| Proposition de l'assistant dans le volet de droite en groupe | Partiel | Fait seul à seul (V0.00.34) ; reste groupes et jour du calendrier |
| Langue standard d'un espace | Prévu | À cadrer |
| Validation produit des espaces d'équipe | Prévu | Hors cahier des charges V1 |

### 1.10 Mails (messagerie 80/20)

| Fonctionnalité | État | Module / endpoint |
| --- | --- | --- |
| Relier jusqu'à 5 boîtes (OVH, Infomaniak, Hotmail, Gmail) | Livré | `/mail/accounts` ; jamais essayé sur de vraies boîtes Infomaniak, Gmail, Hotmail |
| Hotmail / Outlook par connexion Microsoft (OAuth) | Prévu | Probablement nécessaire |
| Lire : dossiers en arbre, liste groupée par date, recherche, non lus, HTML nettoyé, pièces jointes | Livré | `/mail/inbox`, `/accounts/:id/messages`, `/messages/:uid` ; web seulement pour HTML et pièces jointes |
| Gestes : supprimer (Corbeille), archiver, déplacer, drapeau, lu / non lu, annuler | Livré | `.../move`, `.../flag`, `.../seen` |
| Écrire, répondre, transférer, Cc / Cci, brouillon, « Annuler l'envoi » | Livré | `POST /mail/accounts/:id/send` |
| Signature, mise en forme, pièces jointes à l'envoi, destinataires suggérés | Prévu | Partiel (réponse citée seulement) |
| Gérer la pile de mails avec l'IA (sections Standby, Aujourd'hui, Demain) | Prévu | Priorité demandée le 1er décembre |
| Mail devenu tâche ou rendez-vous, rédaction sur proposition | Prévu | Dépend de la décision RGPD (que lit l'assistant ?) |

### 1.11 Retours sur l'application (feedback, report_bug)

| Fonctionnalité | État | Module / endpoint |
| --- | --- | --- |
| `report_bug` : le modèle rédige, l'utilisateur valide, puis écriture dans `feedback` | Livré | Suggestion `report_bug`, `POST /feedback` |
| Bouton et fenêtre « Signaler un problème » | Partiel | Conservés en attendant décision (retrait proposé par Clarisse) |
| Revue des retours par un testeur, analyse | Livré | `/feedback/review`, `/review/analysis` |

### 1.12 Vocal

| Fonctionnalité | État | Module / endpoint |
| --- | --- | --- |
| Dictée d'un message (même fil qu'un message tapé) | Partiel | `expo-speech-recognition`, natif, choix provisoire ; web non fiable |
| Lecture à voix haute des réponses, voix du système selon la langue | Livré | `expo-speech` |
| Onboarding à la voix | Partiel | Même `Composer` ; dictée à fiabiliser |
| Mode réunion qui enregistre | Prévu | Bloqué par le choix du service avec Antonin |
| Capture rapide (Siri, raccourci Android), montre | Prévu | Étape 5 |

### 1.13 Réglages, capacités et apparence

| Fonctionnalité | État | Module / endpoint |
| --- | --- | --- |
| Nom de l'assistant, couleur, thème clair / sombre / système, bandeau | Livré | `PATCH /me` |
| Taille du texte (4 crans) | Partiel | Effective sur ordinateur, sans effet sur téléphone |
| Espacement des lignes (conversation, Todo du calendrier), 5 crans | Livré | `conversationSpacing`, `todoSpacing` |
| Langue de l'assistant (6 langues) | Livré | Seules réponses et voix ; interface entièrement en français |
| Moments de la journée, fuseau, rappels canal / e-mail | Livré | `dayPartBounds`, `timezone` |
| Interrupteurs des capacités de l'assistant | Livré | `assistantScope` |
| Réglages organisés par onglets (Mails, Calendrier…) | Prévu | Idée du 30 novembre |

### 1.14 Onboarding

| Fonctionnalité | État | Module / endpoint |
| --- | --- | --- |
| Accueil conversationnel dans le canal (`ask_question`, `finish_onboarding`, lien « Passer ») | Livré | `POST /me/onboarding/complete` |
| Refonte « qu'attends-tu de moi ? » avec accompagnement (mail, calendriers) | Prévu | À penser avant tout code |

### 1.15 Transverse et plateformes

| Point | État | Note |
| --- | --- | --- |
| Web, iOS, Android depuis un code unique | Partiel | Web éprouvé ; « presque rien joué » sur iOS et Android |
| Desktop (Tauri) | Prévu | Phase C |
| Navigation : bande d'icônes toujours visible, barre complète à côté (ordinateur), tiroir (téléphone) | Livré | V0.00.38 |
| Limites de débit, souveraineté (UE), RLS | Livré | `core/rate-limit`, `core/supabase` |

---

## 2. Parcours utilisateurs clés

Chaque parcours indique ce que l'écran doit rendre possible, pas comment.

1. **Première connexion.** Saisie de l'e-mail, réception d'un code, saisie
   (remplissage automatique du code sur mobile), arrivée dans le canal
   Jean-Claude où l'accueil conversationnel pose quelques questions et peut
   être passé (« Passer »). Aucun formulaire de profil.
2. **Capturer une idée sans la ranger.** L'utilisateur écrit ou dicte dans le
   canal ou dans une conversation. Rien ne lui demande « dans quel dossier ? ».
   Le rangement vient ensuite, en proposition.
3. **Accepter une proposition de Jean-Claude.** Le message de l'utilisateur
   fait émerger une liste, un rendez-vous ou une série. Une carte apparaît avec
   Valider / Ignorer ; sur grand écran elle s'ouvre dans le volet de droite,
   sur téléphone elle reste dans le fil. Rien n'est créé avant le geste. Après
   validation, la chose existe partout (calendrier, Mes listes, dossier).
4. **Ranger une conversation dans plusieurs dossiers.** Soit sur proposition
   (cases cochées d'avance, modifiables), soit à la main avec des cases à cocher
   multiples ou un glisser-déposer qui demande « ajouter ou déplacer ».
5. **Planifier sa journée.** Ouverture du calendrier sur la vue Todo : jours
   avec Matin / Après-midi / Soir, lignes de saisie par moment, cocher une
   liste d'un geste, glisser vers un autre moment, clic sur une liste pour
   ouvrir le détail dans le volet. Modifier une occurrence d'une série pose la
   question « cette date » ou « toute la série ».
6. **Recevoir le point du matin et un rappel.** Jean-Claude écrit dans son
   canal (phrase chaleureuse + faits chiffrés de l'agenda), puis un rappel
   avant chaque rendez-vous, aussi par e-mail. Les messages non lus ne
   s'empilent pas.
7. **Retrouver une information.** Recherche plein texte avec filtres dossiers
   et période, y compris dans les conversations archivées.
8. **Travailler à plusieurs.** Création d'un espace, invitation par e-mail,
   discussion de groupe en temps réel avec « en train d'écrire », listes et
   événements partagés, propositions de l'assistant dans le groupe.
9. **Gérer ses mails.** Relier une boîte (message qui dit la cause d'un échec),
   lire en trois colonnes, ranger ou supprimer avec « Annuler », répondre,
   écrire.
10. **Régler l'outil.** Soit dans Réglages, soit en le demandant à Jean-Claude
    (« mets le thème sombre »), qui propose et attend le geste.
11. **Voir et corriger ce que Jean-Claude sait de moi.** Écran de mémoire :
    relire, corriger, supprimer, ajouter, couper l'apprentissage.
12. **Signaler un problème ou une idée.** Dans le canal : le modèle rédige le
    retour, l'utilisateur lit le texte puis valide.
13. **Supprimer son compte.** Depuis les réglages, avec confirmation,
    immédiat.

---

## 3. NOTE SPÉCIALE — tout ce qui implique du design, de l'UI ou de l'UX

Extraction de `TODOLIST.md` (T), `ROADMAP.md` (R) et `docs/SUIVI-BACKLOG.md`
(S). Les identifiants entre crochets sont ceux de la TODOLIST.

**Priorité** : ce qui n'a pas d'échelle P1 à P5 dans la source est classé par
moi, selon ces repères : **Haute** = demande récente de Yann, qui bloque ou
conditionne d'autres écrans (ou marquée « urgent », « prioritaire », « très
important ») ; **Moyenne** = demande ferme, non bloquante ; **Basse** = idée,
« plus tard » ou phase C. Quand la source donne un P (P1 à P5, priorité
initiale), il est repris tel quel entre parenthèses. Attention : dans la
TODOLIST, P2 et P3 désignent des « idées » et P4 / P5 des priorités initiales ;
l'échelle n'est pas documentée, je ne l'interprète pas.

La colonne « À concevoir » dit ce qu'il faut dessiner ; « décision » signale
une question que la source demande de trancher avant de dessiner (règle des 3
apps §4.2, puis test humain §4.3).

### 3.1 Nouveaux écrans et refontes majeures

| Point | Source | Écran(s) à concevoir | Priorité |
| --- | --- | --- | --- |
| Redessiner le site (méthode de Nicolas : canal design dédié, captures, shadcn / react-native-reusables) ; portée à décider : tous les écrans ou un parcours pilote | T `y-design-refonte-site`, R plan du 25 nov. (« design en parallèle ») | Système visuel global, puis écran par écran ; test visuel par Yann (§4.3) | Haute |
| Refonte du design de la partie Mails : organisation générale et par boîte (liste seule ou liste + volet de lecture, couleurs, densité) ; réf. Outlook, Thunderbird, Apple Mail | T `y-mail-refonte-design` | Disposition des trois colonnes, variantes à tester, réglages généraux vs par boîte | Haute |
| Gérer la pile de mails avec l'IA : sections Standby, À traiter aujourd'hui, Demain, Après-demain ; axes perso / pro et urgent / pas urgent ; gestes par lot proposés | T `y-mail-pile-ia` (« PRIORITAIRE ») | Vue de tri par sections temporelles, cartes de propositions par lot, mise en attente d'un mail ; décision : dossiers de la boîte ou classement propre | Haute |
| Repenser l'onboarding « qu'attends-tu de moi ? » : accueil, accompagnement pour brancher mail et calendriers, champ qui « clignote » pour le mot de passe, retour périodique « mes services vous conviennent ? » | T section Onboarding (`y-onboarding-*`), R plan du 25 nov., S §6.3 / A.13 | Parcours d'accueil (texte et voix), ouverture guidée du volet de réglages de la boîte, point « tout se passe bien ? », écran « Passer » et retour ; décision : vie privée avant l'accès à une boîte | Haute (marqué « ⭐ ») |
| Vocal « Jarvis » : Jean-Claude parle comme une personne (messages vocaux le matin, voix personnalisable, voix au choix dont « imitation », assistant renommable) ; potentiellement pack payant | T « Vocaux le matin + voix personnalisable » (P4), R « Vocaux le matin » ; base existante : lecture à voix haute (A.12) | Choix et prévisualisation de la voix, lecture du point du matin, états écoute / parole / lecture en cours, réglages de voix. Le mot « Jarvis » n'apparaît dans aucun document : c'est la formulation de la demande, non un terme de la source | Moyenne (P4) |
| Tout l'onboarding à la voix, dictée fiable sur le web | T `y-vocal-onboarding`, `y-vocal-dictee-web` | États de dictée (écoute, transcription, erreur), retour visuel du micro dans le même `Composer` | Haute (étape 5 du plan) |
| Capture vocale rapide (Siri, raccourci Android), montre connectée | T `y-vocal-capture-rapide`, `y-vocal-montre` | Confirmation de capture, entrée dans le canal ; montre seulement si le besoin se confirme | Moyenne / Basse |
| Mode réunion qui enregistre à la voix | T `y-mode-reunion-vocal` (P5), R chantier 4 | Écran d'enregistrement, restitution de la réunion ; bloqué par le choix du service | Basse (P5) |
| Interface en 3 parties : dossiers à gauche, centre, volet droit ; étape 4 : volet en page plein écran sur téléphone ; étape 5 : la conversation s'en sert | T `y-vue-laterale-droite` (P4) | Volet générique (liste / rendez-vous), page plein écran avec retour sur compact | Haute (en cours) |
| Proposition dans le volet de droite : groupes, jour du calendrier pour un élément daté | T `y-proposition-dans-le-volet` (« URGENT ») | Carte de proposition en groupe, ouverture du calendrier sur le jour | Haute |
| « Mes listes » partout, déjà positionnée sur l'élément, sans animation de défilement ; proposition de rendez-vous, de série, de rangement dans cette vue | T `y-clic-calendrier-mes-listes` | Variantes de la carte de proposition pour rendez-vous, séries, rangement ; repositionnement de la date | Moyenne |
| Une action, plusieurs dimensions : le fil de conversation devient le journal d'une chose (« Tu as déplacé ton rendez-vous… ») | R Vision, gros chantier 5 | Ligne de trace dans la conversation, lien chose ↔ conversation d'origine ; décisions ouvertes sur la forme de la trace | Haute (réflexion globale) |
| Fusion rendez-vous / todo, étape 5 : le calendrier montre des todos, « Nouvel événement » crée un todo | R gros chantier 6 | Formulaire unique de création et de modification | Haute |
| Formulaire de création complet (« Plus d'options » : heure de fin, répétition, rappel, lieu, notes) ; fenêtres plus compactes ; « Modifier la liste » reste à faire | T `cal-fenetres-compactes` | Pop-ups de création et de modification, variantes à montrer à Yann | Haute |
| Plus de choix de répétition (« tous les lundis », « sauf week-end », « Personnaliser ») ; l'assistant peut mettre en avant des choix | T `cal-repetition-plus-de-choix` | Sélecteur de répétition ; décision : réf. Google Agenda, Calendrier iOS, Fantastical | Moyenne |
| Heures du matin, après-midi, soirée, soir réglables ; nouveau moment « Soirée » | T `y-horaires-moments-soiree` | Bloc de réglages, nouvelle ligne dans la vue Todo, choix « Moment » | Moyenne |
| Réglages organisés par onglets (un par partie) ; onglet « Mail » dans le compte | T `y-reglages-par-partie`, `comptes-onglet-mail` | Structure des réglages ; décision : onglets ou pages | Moyenne |
| Réglages de la messagerie : adresse principale, ordre des boîtes, option « ordonner automatiquement », aperçu par boîte, couleur de pastille | T `y-mail-ouverture-boite`, `y-mail-pastille-nonlus` | Écran Paramètres de Mails | Moyenne |
| Mails : seconde Corbeille de 30 jours, sélection multiple sur téléphone, signature, mise en forme, destinataires suggérés, pièces jointes à l'envoi, favoris | T `y-mail-suppression-multiple`, `mail-reponse-signature`, `mail-destinataires`, `mail-pieces-envoi`, `mail-favoris` | Composeur enrichi, barre de sélection mobile | Moyenne / Basse |
| Mails sur téléphone : HTML et pièces jointes (texte seul aujourd'hui) | T `mail-html`, `mail-pieces-jointes` | Lecture mobile d'un mail mis en forme | Moyenne |
| Hotmail / Outlook par connexion Microsoft | T `y-mail-hotmail` | Écran d'autorisation, états de connexion | Moyenne |
| Écran « Ce que Jean-Claude sait de moi » : limites fixes de ce qu'il retient | T `y-cerveau-qui-suis-je` | Formulation des limites, intégration à l'onboarding | Moyenne |
| Écran de décision sur la suppression de dossier par l'assistant (garder sans dossier ou déplacer) | T `y-assistant-gere-dossiers` | Carte de suggestion avec question sur le contenu | Moyenne |
| Pool de dossiers de vie proposé à la création | T pool « DRIVE » | Sélecteur de dossiers prédéfinis, premières propositions de noms | Moyenne |
| « Projet » et instructions par dossier | T `idea-projet-collaboratif-chantier`, S points à arbitrer | Écran de projet (mémoire, instructions, structure) ; décision : dossier ou projet | Basse (P4, gros chantier) |
| Outils de l'assistant lisibles (équivalent de la commande « / ») | T `idea-outils-flous` (P4) | Menu des capacités, aide | Moyenne (P4) |
| Instructions perso globales, onglet « Ma relation » (intrusivité, longueur, cadence) | T `idea-pas-instructions-perso` (P3) | Onglet de réglages | Basse (P3) |
| Choix du modèle dès la question (détection automatique, suggestion de changer) | T `y-choix-modele-question` (P3), `y-parler-choix-modele` (P5) | Sélecteur dans la conversation | Basse |
| Design des conversations façon chat, statut lu / non lu en marge (WhatsApp) | T `idea-design-conversations` (P2) | Mise en page du fil | Basse (P2) |
| Todo multi-colonnes façon Notion / ClickUp | T `idea-todo-multicolonnes` (P2) | Vue tableau | Basse (P2) |
| Interface qui se métamorphose sur demande, versions de design retrouvables | T `idea-interface-metamorphose` (P1) | Mécanisme de thèmes d'interface | Basse (P1) |
| Business intelligence pédagogique (astuces, bonnes pratiques) ; business model (pack payant) | T `idea-business-intelligence`, `idea-business-model` (P2) | Écrans d'astuces, de comparaison d'offres | Basse (P2) |
| Messages groupés à tous les utilisateurs via Jean-Claude | T `idea-messages-groupes` (P3) | Écran d'administration | Basse (P3) |
| Desktop (Tauri) | T `phase-c-desktop` | Adaptation du build web | Basse (phase C) |
| Regroupement Perso / Pro | T `phase-c-perso-pro` | Bascule d'affichage | Basse (phase C) |
| Traduire toute l'application dans la langue choisie ; langue standard d'un espace | T `y-traduire-application`, `y-langue-espace` | Tous les libellés ; réglage d'espace | Moyenne |
| Fiches de store (icônes, captures, description), politique de confidentialité | T `comptes-apple-google`, `comptes-confidentialite`, S §7 | Pages et visuels de publication | Moyenne (obligatoire avant publication) |
| Décider du sort du bouton « Signaler un problème » et du canal PROBLÈME | T `support-signaler-probleme`, `y-canal-probleme` (P3) | Point d'entrée du retour, fenêtre d'avis | Moyenne |

### 3.2 États, retours visuels et finitions

| Point | Source | Écran(s) à concevoir | Priorité |
| --- | --- | --- | --- |
| États vides : moment vide de la vue Todo (« … »), liste vide, point du matin sur journée vide (« matinée calme »), dossiers sans contenu | T `y-todo-moments-vides` (déjà en partie livré V0.00.23), `y-param-*`, TODOLIST « Point de l'après-midi » | Libellés et visuels des états vides, phrase de calme | Moyenne |
| Indicateur de patience : animation à ajuster au goût de Yann (forme, vitesse, couleur) ; choix entre raisonnement affiché et étapes d'attente | T `y-animation-attente`, `y-attente-reflexion` | Animation « Jean-Claude réfléchit » | Moyenne |
| Lenteurs : toute attente doit être visible et se sentir instantanée (mises à jour optimistes, bouton qui tourne) | T section Lenteurs, `y-cerveau-rapidite` | États de chargement et squelettes pour boîtes mail, listes, calendrier | Haute (exigence transversale) |
| Lien « voir le rendez-vous » dans les rappels (bouton dans le canal et dans l'e-mail) | T `y-rappel-bouton-voir-rdv` | Bouton de rappel, gabarit d'e-mail | Moyenne |
| Alléger l'en-tête d'une liste (type · dossier · date) : que garder, montrer au survol, ranger dans « ··· » | T `y-allegement-entete-liste` | Carte de liste ; réf. Things 3, Todoist, TickTick | Moyenne |
| Survol de la Todo : éléments aussi au survol du titre ? | T `y-survol-titre` | Comportement au survol | Basse |
| Fenêtres plus compactes, volet qui recouvre le calendrier (largeur fixe ancrée à gauche ; en Mois centré sur le jour ouvert) ; largeur maximale du volet à relever | T `cal-fenetres-compactes`, `y-idee-calendrier-largeur-fixe-volet`, R V0.00.24 | Volet de droite, pop-ups | Moyenne |
| Un seul style bleu, un picto et une couleur par type (rendez-vous, liste, autre) : à étendre | T « Un seul style bleu » | Pastilles de tous les écrans du calendrier | Moyenne |
| Bande d'icônes : garder ou retirer les boutons du haut qui la doublent (masquer, chercher) | T `y-nav-bande-icones` | Barre latérale ouverte | Moyenne |
| Lisibilité de la barre au 5e niveau de dossiers | S A/B testing, T `front-lisibilite-5e-niveau` | Barre latérale avec vrai volume | Moyenne |
| Pastille rouge de non-lu en thème clair et sombre, avec une couleur d'assistant différente du rouge | T `y-test-pastille-non-lu` | Pastilles | Basse |
| Pouce sélectionné restauré après rechargement | T `front-pouce-reload`, S dette | Indicateur de notation | Basse |
| Espacement de l'en-tête de liste, de Mes listes, des mails : pas encore réglés par les crans d'espacement | R V0.00.27 | Réglages Apparence | Basse |
| Titre trop long : « voir plus » sur plusieurs lignes (pas le bouton façon Notion) | T `y-voir-plus-titre-long` | Titre de tâche, comportement de coupe | Moyenne |
| Heure d'une liste cliquable partout ; sélecteur d'heure à confirmer dans le navigateur de Yann | T `y-heure-liste-clic` | Champ d'heure | Moyenne |

### 3.3 Décisions de conception à arbitrer avant de dessiner

| Point | Source | Écran(s) concerné(s) | Priorité |
| --- | --- | --- | --- |
| Le calendrier doit-il défiler vers le bas ou vers la droite comme Google Agenda ? | T `q-calendrier-defilement` | Toutes les vues du calendrier ; règle des 3 apps puis test humain | Haute (« à ne pas coder tant que ce n'est pas tranché ») |
| Jour du jour en haut à gauche de la vue Mois ? | T `q-calendrier-mois-jour` | Vue Mois | Moyenne |
| Calendrier Mois sur téléphone : titre des listes dans une case étroite (A : barre colorée, B : première liste + « 2 autres », C : repère seul) ; recommandation : B | T `y-mobile-mois-titres` | Mois compact | Haute (mobile) |
| Glisser « cette date seulement » ou « toute la série » en Semaine / Jour | T `y-serie-glisser-semaine-jour` | Grilles Semaine et Jour | Basse (stand by) |
| Une horloge interne qui positionne les calendriers (ligne « maintenant », défilement vers l'heure en cours) | T `y-horloge-interne-calendrier`, `y-fil-de-leau` | Jour, Semaine, Todo | Moyenne |
| Modeler le calendrier à la demande, filtrer par critère (couleur dédiée aux rdv « standby ») | T `y-modeler-calendrier` (P3) | Filtres du calendrier | Basse (P3) |
| Chaque tâche créée doit-elle avoir sa conversation avec Jean-Claude, visible ? | T `y-cerveau-conversation-par-tache` ; « Plus tard » : la conversation est-elle le nœud unique ? | Lien chose ↔ conversation | Moyenne |
| Idées et réflexions sans date : où les ranger, comment les faire revenir (statut « idée », liste « Idées », rappel doux) | T `Décider comment traiter une idée` | Écran des idées | Moyenne |
| Passer l'accueil et y revenir ; fréquence du point « mes services » | T `y-onboarding-questions`, `y-param-frequence-services` | Onboarding, réglages | Moyenne |
| Tous les rendez-vous deviennent des todos : forme de la trace dans la conversation | R Vision | Conversation | Haute |
| Variantes à tester par un humain (§4.3) : actions d'un dossier ou d'une conversation (menu contextuel et « … » cohabitent) ; lisibilité au 5e niveau | S A/B testing | Menus de dossier et de conversation | Moyenne |

### 3.4 Mobile (téléphone et tablette)

| Point | Source | Écran(s) à concevoir | Priorité |
| --- | --- | --- | --- |
| Soulever un élément par un appui long pour le déplacer (réf. Things 3, Todoist, Rappels) | T « Soulever un élément » | Geste de déplacement, retour vibrant, dépôt sur les cases du mois | Moyenne |
| Volet de droite en page plein écran | T `y-vue-laterale-droite` étape 4 | Page de détail avec retour | Haute |
| Taille du texte sur téléphone (sans effet aujourd'hui) | T `y-taille-texte-mobile` | Texte de tous les écrans natifs | Moyenne |
| Bouton qui fait apparaître la marge gauche à retester ; glisser-déposer mobile | T `mobile-marge`, `y-glisse-depose` | Tiroir, glisser des tâches | Moyenne (stand by) |
| Essais à faire sur appareil : connexion avec code, rappels, Mes listes, carte de liste, sous-tâches, espaces, calendrier, propositions, zones de 44 pt, thème sombre, rotation, clavier | T section Mobile (`m-essai-*`) | Tous les écrans compacts | Haute (presque rien joué) |

---

## 4. Règles produit de `400-produit.md` qui contraignent l'UI

Ces règles se vérifient à la relecture d'une fonctionnalité, pas au linter.

### 4.1 L'assistant propose, il n'exécute pas (§12.1)

- Tout appel d'outil du modèle devient une **suggestion en attente**
  (`assistant_suggestions`). L'UI présente une carte avec un geste d'acceptation
  et un geste d'ignorance, **d'un seul geste chacun**. Jamais d'action directe.
- Formulation : au conditionnel et sous forme de question (« je te les organise
  ? »), jamais au passé accompli (« j'ai créé ta liste »).
- Cela vaut pour tous les sujets du canal, y compris `report_bug` : l'utilisateur
  **voit le texte rédigé par le modèle avant de valider**. Idem pour les
  souvenirs (Retenir / Ignorer), les changements de réglages et les
  suppressions.
- Une capacité désactivée n'est pas seulement masquée : le serveur refuse la
  suggestion. L'UI n'a donc pas à gérer le cas, mais l'écran de réglages doit
  exposer les interrupteurs (cinq capacités plus mémoire et agenda).
- Une suggestion tranchée laisse une trace dans le fil (acceptée, ignorée).

### 4.2 Le canal permanent est borné (A.10)

- Quatre sujets seulement : rappels, organisation interne de l'outil, structure
  du projet, retours sur l'application (problème, idée, réclamation).
- Hors périmètre : l'UI propose d'ouvrir une **nouvelle conversation
  classique** rangée en dossier ; le bornage est côté serveur, pas dans l'UI.

### 4.3 Une conversation appartient à plusieurs dossiers (§5.2, A.1)

- Toute UI de rangement permet de cocher **plusieurs** dossiers, jamais d'en
  choisir un seul. Ce n'est pas une duplication : la même donnée est visible
  depuis chaque dossier.
- Aucun libellé ne doit suggérer un parent unique (« déplacer vers » est
  ambigu ; le glisser-déposer demande « ajouter ou déplacer »).

### 4.4 Vocabulaire interdit (§13.4.4)

| Interdit dans l'interface | À la place |
| --- | --- |
| tag, étiquette | dossier |
| graphe, base relationnelle | ne pas exposer |
| Zettelkasten, second cerveau | ne pas exposer (positionnement interne) |
| entité, instance, requête | vocabulaire courant |

Public visé : grand public sans prérequis technique. Chaque fonction ajoutée
est questionnée à l'aune de sa simplicité d'usage.

### 4.5 Capture sans friction (§13.4.1)

- L'utilisateur ne choisit **jamais** où ranger une information à la création.
  Tout écran de création qui demande « dans quel dossier ? » avant
  d'enregistrer viole la règle ; le classement vient après, par le système.
- Tension déjà relevée dans la TODOLIST : le formulaire de création du
  calendrier est volontairement pauvre à cause de cette règle, mais il en
  devient trop pauvre. La piste « Plus d'options » replié respecte la règle
  (options atteignables, jamais obligatoires).

### 4.6 Vocal : une porte d'entrée, pas un mode (§12.3, A.12)

- Un message dicté alimente la **même conversation** qu'un message tapé : pas
  d'écran vocal séparé, pas de fil distinct, même `Composer`.
- `inputMode` ne sert qu'à décider si la réponse est lue à voix haute.
- Conséquence pour le vocal « Jarvis » et l'onboarding à la voix : concevoir des
  **états du composeur** (écoute, transcription, lecture), pas des écrans.

### 4.7 Règle des 3 apps pour toute décision de placement (§4.2)

| Domaine | Références |
| --- | --- |
| Conversationnel | ChatGPT, Claude, Perplexity |
| Todolistes | Things 3, Todoist, TickTick |
| Calendrier | Calendrier iOS, Google Calendar, Fantastical |
| Dossiers | Notion, Apple Notes |

Doute persistant : 2 ou 3 variantes arbitrées par un test humain (§4.3), et le
point consigné dans `docs/SUIVI-BACKLOG.md`.

### 4.8 Contraintes techniques d'UI issues de `200-app.md` et du CLAUDE.md

- Aucune logique métier dans un écran ; aucune écriture directe en base.
- Un seul code pour quatre plateformes : divergence par `useBreakpoint()`
  (`compact` sous 768 pt, `expanded` au-dessus), jamais par `Platform.OS` pour
  une taille.
- Couleurs uniquement via `useTheme().palette` (la couleur d'assistant choisie
  se propage) ; texte noir semi-gras `#2C2C2B`; jetons de `@jc/design` ;
  zones cliquables d'au moins 44 pt ; largeur de contenu bornée ; thème clair
  **et** sombre à tester.
- Composants : chercher dans `shared/ui/`, puis react-native-reusables, puis une
  primitive React Native. shadcn/ui lui-même est inutilisable.
- Accessibilité : `accessibilityRole` partout, libellés explicites, champs de
  saisie avec `autoComplete` et `textContentType` (remplissage du code).
- Sprint de 10 jours : périmètre réduit et stable plutôt que large et instable ;
  une démonstration quotidienne.
