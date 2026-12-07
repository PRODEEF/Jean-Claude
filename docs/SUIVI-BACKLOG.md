# Suivi du backlog — Jean-Claude

Livrable du §10 du cahier des charges. Statut de chaque point de l'Annexe A et
des exigences transverses. **À mettre à jour chaque jour**, en même temps que
le report quotidien demandé au §0.1.

Légende : ✅ fait · 🟡 en cours · ⬜ non démarré · 🔵 socle posé (structure et
schéma prêts, comportement à écrire)

Dernière mise à jour : **7 décembre 2026 (contrôle global de la todo)**.
**Ce fichier n'a pas été repris en détail depuis le 1er octobre** : les sections
ci-dessous décrivent l'état de septembre et d'octobre. Pour tout ce qui s'est
passé depuis (mails, calendrier et listes fusionnés, rapidité, voix, barre
latérale, recherche), la source à jour est `TODOLIST.md` (statut de chaque
point) et `ROADMAP.md` (« Quoi de neuf »). **Au 7 décembre : 382 points dans la
todo, 195 faits et 187 ouverts ; la production affiche V0.00.04, V0.00.05 est
sur `dev`.** Une reprise ligne à ligne de ce fichier reste à faire.

**Interaction vocale (A.12), état au 7 décembre.** Jean-Claude lit ses réponses
à voix haute avec une voix du serveur (Mistral Voxtral « Marie », web et
français ; voix du système en filet et sur mobile), par morceaux, dès la
première phrase ; il peut parler à l'ouverture (message non lu du canal) et
rejouer une réponse dans une fenêtre animée. La dictée reste celle du
navigateur ou du système. **Non démarré : un choix de voix par l'utilisateur,
une voix d'homme (les voix françaises de l'API hébergée sont toutes
féminines), la voix du serveur sur téléphone, un plafond de coût.** Rien n'a
été entendu dans l'app par l'équipe de développement : seules les voix du banc
d'écoute l'ont été.

Mise à jour précédente : **1er octobre 2026 (barre latérale sans sélecteur
d'espace)** — interface seulement. Les fichiers de la barre compilent ; le
typecheck complet de l'app échoue encore sur `date-time-field` (module
`datetimepicker` absent), déjà hors de ce changement. **Non joué dans un
navigateur, ni sur iOS et Android**.

**Les espaces ne se sélectionnent plus.** L'en-tête de la barre ne garde que
le repli puis la recherche. « Mes dossiers » (une silhouette) liste les
dossiers personnels. Chaque espace collaboratif est une section du même
format, à son nom et à deux silhouettes, avec ses dossiers, ses membres et
ses fichiers. « Récents » (une horloge) mêle toutes les conversations : une
bulle pour une conversation personnelle, deux pour une conversation de
groupe. « Nouvel espace » reste sous ces sections — la création n'est plus
dans un sélecteur. Les invitations reçues restent sur la bannière.

Dernière mise à jour : **30 septembre 2026 (rendez-vous et todolistes depuis
le canal permanent)** — sur la branche `fix/jean-claude`. Vérifié par le
typecheck et les tests de l'API ; **non joué avec un vrai moteur, ni dans un
navigateur, ni sur iOS et Android**.

**Le canal permanent sait noter un rendez-vous ou une todoliste** (A.10,
§12.1). Il n'exposait au modèle que `suggest_project_folders`,
`open_new_conversation`, `report_bug` et `ask_question` : « note-moi le
dentiste jeudi » ne pouvait qu'être renvoyé vers une nouvelle conversation, ou
recevoir un « c'est noté » qui ne créait rien. `suggest_events`,
`suggest_recurring_event` et `suggest_task_list` y sont désormais ouverts, avec
les mêmes consignes qu'en conversation classique (factorisées) et les mêmes
réglages de périmètre. Toujours des propositions à valider, jamais une écriture
directe. Les rappels, premier des quatre sujets du canal, couvrent donc ce que
l'utilisateur demande de noter. Restent propres aux conversations classiques
les outils qui modifient une liste existante (compléter, cocher, décaler) : le
canal n'a pas de listes nées de lui à désigner. Retirés pendant l'accueil, qui
doit rester une conversation. `/todo` et `/planifier` fonctionnent aussi dans
le canal. La phrase d'en-tête du canal le mentionne.

**Troisième variante de navigation : « Accueil ».** Rien de commun avec les
deux premières : plus de barre latérale permanente, une barre d'onglets en
haut (Accueil, canal Jean-Claude avec sa pastille, Mes listes, Calendrier), et
l'arborescence en tiroir derrière un bouton « Dossiers ». L'écran d'accueil
n'est plus une page vide : sous la date et la salutation (« Bonsoir » après
18h), la saisie, quatre amorces qui remplissent le champ sans l'envoyer, un
bandeau quand le canal a un message ou une question en attente, la journée
(rendez-vous et listes dues, par ordre horaire), les six dernières
conversations à reprendre, et les dossiers en tuiles avec leurs dernières
conversations. Sur le modèle de l'accueil de Notion et de la vue Aujourd'hui de
Things 3 et Todoist (§4.2). Le choix de navigation passe d'un interrupteur à un
sélecteur à trois positions dans les Réglages ; le pied de l'ancienne barre et
le menu du profil proposent les deux autres variantes. Vérifié par le typecheck,
le build web et des captures Playwright (clair, sombre, 390 pt, tiroir) sur
données simulées ; **non joué contre l'API réelle, ni sur iOS et Android**.

Dernière mise à jour : **30 septembre 2026 (nouvelle navigation, historique
du fil, sélecteurs de date, délai du moteur)** — sur la branche `refonte/ui`.
Vérifié par le typecheck et les tests de l'API ; **non joué dans un navigateur,
ni sur iOS et Android**.

**La nouvelle navigation suit Claude de plus près.** Sélecteur d'espace en tête,
« Nouvelle conversation » en premier, actions rares rangées dans le menu du
profil, sections Dossiers et Récents repliables, Récents limités à 20. Détail
dans le tableau des points à tester (§4.3). L'ancienne navigation est inchangée.

**L'ancienne navigation s'allège aussi.** Les dossiers y sont repliés par
défaut, comme dans la nouvelle, et les titres « Dossiers » et « Conversations
et tâches » passent au-dessus du nom des dossiers en taille de police.
Dans les deux navigations, les noms des dossiers, conversations et listes
passent du gris à la couleur de texte pleine, plus lisible en thème sombre.

**Tout l'historique d'un fil est atteignable.** Au-delà des 50 derniers
messages, « Afficher les messages précédents » en tête du fil charge la page
d'avant. Un bouton plutôt qu'un chargement au défilement : sur web, la liste ne
sait pas garder sa position quand du contenu arrive au-dessus.

**Les dates et heures se choisissent au lieu de se taper.** Sélecteur du
système sur iOS et Android (`@react-native-community/datetimepicker`, module du
SDK Expo), champ date et heure du navigateur sur web. Formulaire d'événement,
tâche, échéance de liste et filtres de la recherche.

**Un moteur lent n'est plus annoncé en panne.** Un délai dépassé rend un 504
« le moteur IA met trop de temps à répondre », au lieu du 503 « indisponible ».

Dernière mise à jour : **29 septembre 2026 (espaces d'équipe, amorçage et
invitations)** — sur la branche `feat/collaboration`, suite de la revue de la
fonctionnalité. Vérifié par le typecheck et le build web ; **non joué dans un
navigateur, ni sur iOS et Android**. Aucune règle serveur touchée : pas de
test nouveau.

**Un espace neuf dit quoi faire.** Tant qu'il n'a aucune conversation, l'écran
de l'espace affiche « Pour démarrer » : inviter une personne, attendre qu'elle
rejoigne, lancer la première conversation. Le dernier bouton reste grisé
jusqu'à l'arrivée d'un second membre. Un simple membre ne voit que la dernière
étape. Dans la fenêtre « Nouvelle conversation », seul dans l'espace, le bouton
principal devient « Inviter quelqu'un » au lieu d'un message sans issue.

**Prévenir la personne n'est plus laborieux.** Chaque invitation en attente
porte un bouton « Copier le message », qui prépare le texte à envoyer. Sur le
web il contient le lien de l'app ; sur mobile, aucune variable n'en porte
l'adresse publique, il n'en a donc pas (une `EXPO_PUBLIC_APP_URL` le
réglerait).

**L'invitation se voit dès la connexion.** Une bannière sous celle de
l'application, sur tous les écrans : « Vous êtes invité dans… », Refuser,
Rejoindre, et une croix pour répondre plus tard (refuser est définitif). Le
point rouge du sélecteur d'espace reste.

Dernière mise à jour : **29 septembre 2026 (espaces d'équipe, clarté de
Jean-Claude dans les conversations)** — sur la branche `feat/collaboration`,
suite de la revue de la fonctionnalité. Vérifié par les tests (une dizaine de
nouveaux) et le typecheck ; **non joué dans un navigateur ni sur iOS et Android**.

**Jean-Claude se présente.** Toute nouvelle conversation s'ouvre sur un mot
d'accueil : comment l'appeler, dans quels cas il parle de lui-même, ce qu'il ne
voit pas. Le bouton de l'en-tête ouvre un choix à deux options décrites
(« Il intervient de lui-même » / « Seulement si on l'appelle ») ; chaque
changement est annoncé dans le fil avec le nom de son auteur. Une ligne
centrée en tête du fil, qui défile avec lui, dit qui lit la conversation et que Jean-Claude ne voit jamais
les échanges privés — elle couvre aussi les conversations créées avant le mot
d'accueil.

**On sait quand Jean-Claude répond.** Après une mention, « Jean-Claude
réfléchit… » s'affiche chez tous les membres jusqu'à sa réponse (60 s au plus).
Si le quota de la personne qui l'a appelé est atteint, ou si le moteur échoue,
le fil l'écrit au lieu de rester muet. Une intervention spontanée manquée ne
l'annonce pas.

**À vérifier en usage.** L'indicateur passe par le canal Realtime : à éprouver
sur un vrai Supabase avec deux comptes. Le nom du bouton et le texte du mot
d'accueil restent à faire relire par Clarisse.
Dernière mise à jour : **30 septembre 2026 (espaces d'équipe, lot 8 :
événements)** — sur la branche `feat/collaboration`. Vérifié par un scénario
d'accès sur Postgres 16, les requêtes jouées contre PostgREST en local, les
tests, le typecheck, et dans Chromium sur une fausse API, en clair et en
sombre, grand écran et 390 pt. **Aucun appel à un vrai modèle.**

**Les conversations d'espace ont leurs événements.** Un membre ajoute un
événement depuis la conversation ; il s'affiche au calendrier de chacun de ses
membres, marqué de l'espace, et tous peuvent le modifier. Chaque geste laisse
une ligne dans le fil. Quand le groupe fixe une date, Jean-Claude propose
l'événement ; le premier membre qui accepte l'ajoute pour tous (§12.1).

**Migration `20260930120000_workspace_events.sql`** à appliquer.

Dernière mise à jour : **30 septembre 2026 (espaces d'équipe, lot 7 :
fichiers)** — sur la branche `feat/collaboration`. Vérifié par un scénario
d'accès sur Postgres 16, les requêtes jouées contre PostgREST en local, les
tests, le typecheck, et dans Chromium sur une fausse API, en clair et en
sombre, grand écran et 390 pt. **Ni vrai Storage, ni vrai modèle.**

**On partage des fichiers dans une conversation d'espace.** Le trombone y
joint images, PDF et fichiers texte, lus des seuls membres de la conversation.
Une page « Fichiers » les rassemble, filtrable par dossier ; l'auteur ou un
admin supprime un fichier, et le message indique « Fichier supprimé ».
Jean-Claude lit le texte des fichiers du fil.

**Migration `20260930110000_workspace_attachments.sql`** à appliquer.

Dernière mise à jour : **30 septembre 2026 (espaces d'équipe, lot 6 :
réponse citée)** — sur la branche `feat/collaboration`. Vérifié par la
migration rejouée sur Postgres 16 avec un scénario dédié, les tests, le
typecheck, et dans Chromium sur une fausse API, en clair et en sombre, grand
écran et 390 pt. **Aucun appel à un vrai modèle.**

**On répond à un message précis dans une conversation d'espace.** La commande
« Répondre » (survol sur web, appui long sur téléphone) pose un bandeau
au-dessus du champ ; le message envoyé rappelle en tête de bulle l'auteur et le
début du message cité. Répondre à Jean-Claude le fait intervenir, même en
silence. Spécification des lots 6 à 8 (réponse, fichiers, événements d'espace)
au §10 de `docs/COLLABORATION.md`.

**Migration `20260930100000_message_reply.sql`** à appliquer.

Dernière mise à jour : **29 septembre 2026 (espaces d'équipe, listes
proposées)** — sur la branche `feat/collaboration`. Vérifié par la migration
rejouée sur Postgres 16, les tests, le typecheck, et dans Chromium sur une
fausse API, en clair et en sombre, grand écran et 390 pt. **Aucun appel à un
vrai modèle.**

**Jean-Claude propose des listes dans les conversations d'espace.** Quand le
groupe se répartit le travail, ou qu'on le lui demande, il propose une liste
avec un responsable par tâche ; une carte s'affiche sous son message, et
n'importe quel membre la crée pour l'espace ou l'ignore (§12.1). Tranche la
question ouverte n°1 de `docs/COLLABORATION.md`.

**Migration `20260929200000_workspace_list_suggestions.sql`** à appliquer
après celle des listes.

Dernière mise à jour : **29 septembre 2026 (espaces d'équipe, listes)** —
sur la branche `feat/collaboration`. Vérifié par la migration rejouée sur
Postgres 16 avec un scénario RLS dédié, les tests, le typecheck, et dans
Chromium sur une fausse API, en clair et en sombre, grand écran et 390 pt.

**Un espace a ses listes partagées.** Tout membre crée une liste, y ajoute des
tâches, les coche et les confie à un membre ; chaque tâche s'enregistre à
part, sans écraser le geste d'un autre. Une liste se range dans un dossier de
l'espace. Plus simples que les todolistes personnelles : ni échéance ni
calendrier.

**Migration `20260929190000_workspace_task_lists.sql`** à appliquer.

Dernière mise à jour : **29 septembre 2026 (espaces d'équipe, dossiers)** —
sur la branche `feat/collaboration`. Vérifié par la migration rejouée sur
Postgres 16 avec un scénario RLS dédié, les tests, le typecheck, et dans
Chromium sur une fausse API, en clair et en sombre, grand écran et 390 pt.

**Un espace a ses dossiers, communs à tous ses membres.** On les crée, renomme
et supprime depuis la barre latérale de l'espace, et on y range les
conversations de l'espace — plusieurs dossiers par conversation, comme en
personnel (A.1). Un dossier d'espace ne se mêle jamais aux dossiers
personnels, dans un sens comme dans l'autre. Dans l'interface, « groupe » a
disparu au profit de « conversation » (demande de Clarisse).

**Migration `20260929180000_workspace_folders.sql`** à appliquer ; elle touche
la contrainte d'unicité des noms de dossiers existants, sans effet sur les
données personnelles.

Dernière mise à jour : **29 septembre 2026 (espaces d'équipe, lot 4)** —
Jean-Claude dans les groupes, sur la branche `feat/collaboration`. Vérifié
par les tests (38 nouveaux ou repris), le typecheck, et dans Chromium sur une
fausse API, en clair et en sombre, grand écran et 390 pt. **Aucun appel à un
vrai modèle, et `waitUntil` non observé sur Vercel.**

**Jean-Claude parle dans les groupes.** Mentionné (`@Jean-Claude`), il répond
toujours. Sinon, sauf bouton silence, il attend une pause de 6 secondes, puis
un petit modèle Mistral juge s'il y a une question sans réponse, une erreur
factuelle, une décision à récapituler ou une discussion qui tourne en rond.
La réponse est rédigée par le modèle que le membre qui l'a déclenchée a choisi
dans ses réglages (§5.1). Jean-Claude ne voit que le fil du groupe, jamais les
données personnelles des membres, et ne fait que proposer (§12.1).

**Migration `20260929160000_group_realtime.sql` appliquée** au projet
Supabase Jean-Claude le 29 septembre : `messages` publiée pour Realtime, canal
privé réservé aux membres. Le schéma des espaces (`20260929150000`) était déjà
en place, sans trace dans l'historique des migrations.

Dernière mise à jour : **29 septembre 2026 (espaces d'équipe, lot 3)** —
discussions de groupe, sur la branche `feat/collaboration`. Vérifié par les
tests (dont 12 nouveaux pour les groupes), le typecheck, les migrations
rejouées sur Postgres 16, et dans Chromium sur une fausse API, en clair et en
sombre, grand écran et 390 pt. **Le temps réel n'est pas vérifié** : il
demande un vrai Supabase et deux comptes.

**Les membres d'un espace discutent en groupe.** On crée un groupe depuis la
barre latérale de l'espace en cochant les personnes ; le fil signe les
messages de chacun, les pastilles comptent les non-lus par personne, et
« Bruno écrit… » s'affiche pendant la saisie. Les messages des autres arrivent
par Supabase Realtime — première exception à l'invariant 3, en lecture
seulement, consignée dans `docs/ARCHITECTURE.md` §2.2. Jean-Claude ne parle pas
encore dans les groupes : c'est le lot 4.

**Au passage, les routes personnelles refusent un groupe.** Sans cette garde,
un membre aurait pu écrire dans un groupe par le tour personnel, qui remet au
modèle son contexte privé.

**Migration `20260929160000_group_realtime.sql`** à appliquer après celle des
espaces. Sans effet sur un Postgres sans Supabase.

Dernière mise à jour : **29 septembre 2026 (modales en thème sombre)** —
correctif sur la branche `feat/collaboration`. Vérifié par le typecheck, et
dans Chromium sur un build web, en clair et en sombre, grand écran et 390 pt :
fenêtre de formulaire, feuille mobile et confirmation.

**Les fenêtres modales suivent enfin le thème sombre sur le web.** Elles
s'affichaient sur fond blanc, texte sombre, au milieu d'un écran noir —
toutes, confirmation standard comprise. Sur web, `@rn-primitives/dialog` rend
la fenêtre dans `document.body`, hors de la vue où `ThemeProvider` pose les
variables CSS de la palette : `bg-background` retombait sur le blanc par
défaut. Le fournisseur expose désormais ces variables par `useTheme()`, et
`Modal` les repose sur son contenu. Le rendu en clair est inchangé.

Dernière mise à jour : **29 septembre 2026 (espaces d'équipe, lot 5
partiel)** — interface des espaces, sur la branche `feat/collaboration`.
Vérifié par le typecheck, et dans Chromium sur un build web branché sur une
fausse API, en clair et en sombre, grand écran et 390 pt. **Non vérifié sur
iOS ni Android.**

**Les espaces se voient et se gèrent dans l'app.** Un sélecteur en tête de la
barre latérale bascule entre l'espace personnel et les espaces d'équipe, et
porte les invitations reçues. L'écran d'un espace liste ses membres ; l'admin
y invite, nomme un autre admin, retire un membre, renomme l'espace. Chacun
peut le quitter. Le lot 5 a été avancé avant le lot 3 à la demande de
Clarisse : le fil de groupe, qui dépend de l'API des groupes, reste à faire.
Démonstration possible dès que la migration est appliquée sur un Supabase.

**Constaté, hors de ce lot** : en thème sombre sur web, les fenêtres modales
restaient blanches. Corrigé dans l'entrée suivante.

Dernière mise à jour : **29 septembre 2026 (espaces d'équipe, lot 2)** —
API des espaces, invitations et membres, sur la branche `feat/collaboration`.
Vérifié par 29 tests du service, le typecheck et les 620 tests du dépôt, et
le scénario RLS rejoué. **Pas d'écran : la démonstration passe par des appels
HTTP, et les requêtes du Repository n'ont pas été jouées contre un vrai
Supabase.**

**On crée un espace, on invite, on accepte.** Douze routes sous
`/api/workspaces`, et la section `workspaces` de `@jc/api-client`. Le service
vérifie les droits avant la RLS pour rendre un message clair, et tient la
règle que la base ne voit pas : un espace garde toujours un admin. Un
non-membre reçoit un 404, pas un 403. Détail des routes dans
`docs/COLLABORATION.md`.

**Deux écarts à la spécification, à confirmer.** Les membres voient l'adresse
de leurs collègues — sans elle, on ne peut ni refuser d'inviter un membre
existant ni reconnaître un membre sans nom. L'admin peut annuler une
invitation, seul recours après une faute de frappe. La fonction
`workspace_member_profiles` a été modifiée en conséquence dans la migration
du lot 1, appliquée nulle part à ce jour.

Dernière mise à jour : **29 septembre 2026 (espaces d'équipe)** — lot 1 des
espaces d'équipe et discussions de groupe (demande de Clarisse, hors cahier
des charges — le §1 fixe une V1 mono-utilisateur), sur la branche
`feat/collaboration`. Spécification et décisions dans `docs/COLLABORATION.md`.
Vérifié en rejouant toutes les migrations sur un Postgres 16 vierge, avec un
scénario RLS à trois comptes (46 vérifications). **Aucun code applicatif :
rien à démontrer à l'écran à ce stade.**

**Le schéma accueille plusieurs comptes dans un même espace.** Nouvelles
tables `workspaces`, `workspace_members` (admin ou membre),
`workspace_invitations` (par adresse, sans e-mail envoyé en V1) et
`conversation_members`. Un groupe est une conversation `kind = 'group'`
rattachée à un espace. Il garde le fil, la recherche et le rangement en
dossiers des conversations, et ses non-lus sont comptés par membre. Les
données personnelles gardent leurs policies : deux policies restrictives
bornent l'ensemble. Au passage, écrire dans la conversation d'un autre compte
n'est plus possible — l'ancienne policy de `messages` ne vérifiait que
l'auteur.

**Migration `20260929150000_workspaces.sql` sans effet sur le code en
ligne** : sur une conversation personnelle, création avec relecture, envoi
de message et compteur de non-lus se comportent comme avant — le scénario le
vérifie. Aucun groupe ne peut exister tant que l'API des lots 2 et 3 n'est
pas écrite.

Dernière mise à jour : **29 septembre 2026 (suite)** — revue des retours
réservée aux admins de bout en bout, et analyse des nouveaux retours depuis le
bandeau (demandes de Clarisse), sur la branche `feat/zen-allen-ch2smh`.
Vérifié par les tests et le typecheck, la migration rejouée sur Postgres 16,
et l'écran dans Chromium sur un build web branché sur une fausse API — grand
écran et 390 pt, admin et non-admin.

**Un testeur ne relit plus ses propres retours.** La policy de lecture du
propriétaire disparaît de `feedback` : seuls les admins lisent les retours.
L'envoi reste possible, mais la ligne n'est plus relue après insertion — le
Repository compose le retour renvoyé. Les notations gardent leur lecture
propriétaire, sans quoi renoter un message échouerait ; aucun écran ne les
montre à leur auteur.

**« Retours des testeurs » n'existe que pour les admins.** L'entrée de la
barre latérale leur était déjà réservée ; l'adresse `/feedback` tapée à la
main renvoie désormais un non-admin aux conversations, au lieu d'afficher un
message.

**« Analyser » passe dans le bandeau, à droite du titre, et n'existe plus
que là.** Il ne synthétise plus un testeur, mais les retours au statut
« Nouveau » de tous les testeurs : problèmes à traiter en priorité, regroupés
avec le nombre de testeurs concernés, idées, réclamations. Chaque testeur y
est un numéro — ni nom ni adresse ne partent au modèle. Les notations n'y
entrent pas : elles n'ont pas de statut. Le bouton est grisé quand rien n'est
nouveau.

**Migration `20260929120000_feedback_admin_only_read.sql` à appliquer en
production APRÈS le déploiement de ce code sur `main`**, jamais avant : le
code aujourd'hui en ligne relit la ligne qu'il insère, et l'envoi d'un avis
échouerait. Vérifié sur Postgres 16 : après la migration, un envoi avec
relecture est refusé, un envoi sans relecture passe.

Dernière mise à jour : **29 septembre 2026** — revue des retours testeurs
par l'équipe, et canal permanent ouvert aux idées et réclamations, sur la
branche `feat/zen-allen-ch2smh`. Vérifié par les tests (API et domaine), le
typecheck, et les 30 migrations rejouées sur un Postgres 16 vierge, RLS
éprouvées sous les rôles testeur, admin et anonyme. **Écran non vérifié dans
un navigateur.**

**L'accès aux retours est tranché : un rôle admin restreint** (décision de
Clarisse, parmi les trois pistes : se connecter au canal du testeur, un accès
admin, la lecture en base). Se connecter au canal aurait exposé les rappels
et l'organisation personnelle du testeur (§8) ; la lecture en base restait
réservée à qui sait écrire du SQL. Un compte inscrit à la main dans
`public.admins` lit `feedback` et `message_ratings` — et rien d'autre : ni
conversation, ni mémoire, ni réglages. L'accès passe par des policies RLS et
non par la clé service_role, que la règle 100-api réserve aux traitements
système. Le nom et l'adresse des auteurs viennent d'une fonction SQL
(`feedback_authors`) qui ne rend que ces deux colonnes, et à un admin
seulement. Donner l'accès : voir le skill `daily-report`.

**« Retours des testeurs », en bas de la barre latérale, pour les seuls
admins.** Un testeur par carte, le plus récemment actif en tête : ses retours
du plus récent au plus ancien, chacun avec un statut (nouveau, pris en compte,
traité, écarté) que l'admin change d'un menu, et ses notations de réponses —
comptées, avec leurs commentaires. Le statut est la seule colonne qu'un admin
peut modifier : ce que le testeur a écrit reste tel qu'il l'a envoyé, et le
testeur, lui, ne touche plus au statut de ses propres retours.

**« Analyser » produit une synthèse du testeur par le modèle** (port
`LlmProvider`, modèle du serveur) : en bref, problèmes ouverts à traiter en
priorité — regroupés quand ils décrivent la même chose —, idées et attentes,
ce qui est déjà traité. Produite à la demande et non conservée : une synthèse
stockée vieillirait dès le retour suivant. Soumise à la même limite de débit
que les messages.

**Le canal permanent recueille désormais idées et réclamations, en plus des
bugs (A.10 amendé).** `report_bug` prend une catégorie (bug, idée, autre) ; la
carte de proposition adapte son bouton (« Signaler le bug », « Transmettre
l'idée », « Transmettre ») et l'utilisateur relit toujours le texte avant
envoi (§12.1). Une proposition stockée avant ce changement, ou une catégorie
inventée par le modèle, reste un bug plutôt que d'être perdue. Le nom de
l'outil ne change pas : les propositions déjà stockées le portent. C'est ce
qui permettra de retirer le bouton « Signaler un problème » quand ce sera
décidé — **il reste en place pour l'instant**, comme la fenêtre d'avis.

**Migration `20260929090000_feedback_review.sql` appliquée en production le
29 septembre**, avant tout déploiement : le nouveau code lit le droit admin à
chaque chargement du profil, et ne démarre pas sans elle. Elle reste
compatible avec le code déjà déployé, qui n'écrit jamais de statut. Droits
vérifiés sur la base réelle : Clarisse, inscrite comme admin, voit les 10
retours des 3 testeurs ; un testeur ordinaire ne voit que les siens, ni
auteurs ni admins.

**Non fait :** pas de filtre « à traiter seulement » dans la revue ; la revue
plafonne à 500 retours et 500 notations, sans pagination.

Dernière mise à jour : **28 septembre 2026 (soir)** — todolistes de la conversation « Organisation samedi » (voir plus bas), et refonte de la page
Réglages, sur la branche `refonte/ui`. Vérifiée dans Chromium sur le serveur de
développement web branché sur une fausse API, en thème clair et en thème
sombre, sur grand écran et à 390 pt de large, puis validée sur captures par
Clarisse.

**La page Réglages se lit par groupes.** Chaque section porte un vrai titre, et
ses réglages sont rangés dans une carte, une ligne par réglage : libellé et
phrase d'aide à gauche, contrôle à droite — sous le libellé sur téléphone pour
un champ ou un menu. C'est la présentation d'iOS, de ChatGPT et de Claude
(§4.2). Trois cartes : Compte (avatar, adresse, pseudo, déconnexion),
Assistant (nom, couleur, bandeau uni, thème, modèle) et « Ce qu'il peut vous
proposer ». Viennent ensuite l'avis et, isolée en fin de page, la suppression du
compte. La déconnexion quitte le bandeau pour la carte Compte, en neutre : elle
n'a rien de destructeur. « Enregistrer » n'apparaît qu'une fois un champ
modifié, et disparaît à l'enregistrement. Le thème reprend le sélecteur
segmenté du calendrier. Sous « Modèle », une phrase dit ce que fait le modèle
actif et s'il est hébergé en Europe.

**Le sélecteur de modèle coche « Mistral » par défaut.** `LLM_MODEL` vaut
`mistral/ministral-14b` en production, absent du catalogue : tant que
l'utilisateur n'avait rien choisi, les réglages n'affichaient que « Choisir un
modèle ». `toCatalogueModel` (`@jc/domain`, testée) rattache le modèle servi à
l'entrée de son éditeur.

**« Mistral » désigne désormais `mistral/ministral-14b`** (demande de Clarisse),
à la place de `mistral-medium-3.5` : choisir « Mistral » dans le menu donne bien
le modèle servi en production. Le défaut du code (`LLM_MODEL`, `.env.example`)
le suit, puisqu'il doit rester dans le catalogue. Ministral 14B lit les images
(fiche du Gateway Vercel et documentation Mistral) : il devient aussi le modèle
de secours des tours avec image. Un profil qui avait retenu
`mistral-medium-3.5` retombe sur le modèle du serveur, sans migration. **Non
revu :** la phrase d'aide « Bon équilibre entre vitesse et finesse, au
quotidien » a été écrite pour Medium 3.5.

Plus tôt le même jour : les points de priorité 4 de la todo de Yann, sur la
branche `feat/inspiring-newton-ht83qq` (#135, puis un correctif). Vérifiés dans
Chromium sur un build web branché sur une fausse API qui simule les délais du
modèle et du serveur, en thème clair et en thème sombre.

**L'attente tourne, et dure jusqu'à la fin du tour.** Le compteur
« <assistant> réfléchit… N s » existait depuis le 3 septembre, en texte
immobile : une roue dentée tourne désormais devant lui (immobile si l'appareil
demande de réduire les animations). L'indicateur ne s'efface plus au premier
jeton : il reste sous le texte, puis sous la carte, jusqu'à la fin du tour. Il
couvre ainsi le temps mort où le modèle prépare une proposition (création de
dossiers, liste…) après avoir fini d'écrire, et où rien ne bougeait avant
l'arrivée de la carte. Relevé toutes les 100 ms, le compteur monte sans
interruption à travers le premier jeton, la fin du texte et l'arrivée de la
carte.

**Accepter une proposition ne fait plus seulement griser la carte.** Le bouton
d'acceptation affiche la même roue et « En cours… N s » jusqu'à ce que le fil
ait relu la proposition tranchée ; « Ignorer » reste grisé. C'est le même
bouton pour toutes les propositions : listes, rangement et rendez-vous en
profitent aussi.

**Corrigé dans la foulée :** sur un fil qui défile, la ligne de l'indicateur
passait à moitié sous la zone de saisie. Sur web, `scrollToEnd` de
react-native-web s'arrête 28 pt avant la fin (il ignore le `gap` et le
`padding` de la liste) ; la bulle qui entourait l'ancien indicateur absorbait
cet écart, sa marge lui est rendue.

**Relevés, non traités :** le même défilement trop court laisse le bas de la
carte de proposition sous la saisie en fin de tour — antérieur à ce
changement. La roue tourne encore un aller-retour après l'arrivée de la carte :
en fin de tour, `invalidateQueries(["conversation", id])` relit une seconde
fois messages et propositions. Le libellé blanc des boutons d'accent est à
4,0:1 de contraste sur le bleu de la vérification (`#107FEA`), sous le seuil AA
de 4,5:1 — couleurs inchangées ici.

**Mis en attente :** le sort du bouton « Signaler un problème » (décision de
Clarisse). Le canal permanent, lui, est remonté en haut de la barre, juste
au-dessus de « Nouvelle conversation » et hors de la liste qui défile ; il
n'apparaît plus sous « Discussions et tâches ». **Hors code :** le test
d'import des TODO Notion de Clarisse, à mener avec elle.

Plus tôt le même jour : les points de priorité 5 de la todo de Yann, sur la
branche `feat/amazing-maxwell-embsbu`. Chaque point a été vérifié dans Chromium
sur un build web branché sur une fausse API, et comparé au même scénario joué
sur `dev`.

**La vue Todo du calendrier suit le découpage demandé.** Chaque jour se lit en
MATIN / APRÈS-MIDI / SOIR (avant 12h, 12h–18h, après 18h), bandeaux gris sur
toute la largeur, en corps plus grand que les tâches, et affichés même vides :
c'est la trame d'un agenda papier. Les anciens moments « Soirée » et « Soir »
sont fondus dans « Soir ». « Dans la journée » ne subsiste que pour les listes
datées sans heure, et seulement s'il en porte. Le mois en cours s'ouvre sur
aujourd'hui (`todoDays`, `@jc/domain`, testée) ; un autre mois se déroule en
entier. Les jours sans liste sont affichés par défaut. L'heure d'une liste
passe avant son titre, en gras. Un « + » par liste ajoute une tâche à cocher
sans quitter le calendrier — Entrée enregistre et rouvre une ligne. Sur une
liste qui n'apparaît ce jour-là que par certaines de ses tâches (jour propre
d'une tâche, arrivé le même jour sur `dev`), la tâche ajoutée prend ce jour au
lieu de repartir sur l'échéance de la liste (`dueOnForDay`, testée). Arbitrage
du jour : **pas de puce non cochable**, une ligne ajoutée est toujours une
tâche (aucune migration). En bas de la vue, deux boutons changent de mois et
ramènent en haut de page.

**Heures et positionnement dans le calendrier : trois défauts corrigés.**
Un rendez-vous proposé par l'assistant à « 14h » s'affichait à 16h : le modèle
écrit une heure sans fuseau, que le serveur lisait en UTC. Elle est désormais
posée dans le fuseau du profil (heure d'hiver comprise), une valeur portant son
décalage restant prise telle quelle ; la consigne des outils `suggest_events`
et `suggest_recurring_event` demande l'heure locale sans fuseau. Deux tests qui
figeaient l'ancienne lecture sont corrigés, quatre ajoutés. Sur le web, cliquer
un créneau libre en vue Jour ou Semaine préremplissait « NaN:00 » (reproduit
sur `dev`) : react-native-web ne transmet pas `locationY` au clic. Le créneau
de 23h préremplissait 23:00–23:00, refusé à l'enregistrement ; il finit
désormais à 23h59. Enfin, le jour d'un changement d'heure, la grille plaçait
tout une heure trop bas (10h sur la ligne de 11h le 25 octobre) et faisait
disparaître ce qui suivait 23h : les minutes se lisent maintenant sur
l'horloge murale. Les tests du paquet `domain` tournent en Europe/Paris
(`jest.global-setup.js`) — en UTC, ceux du changement d'heure ne vérifiaient
rien.

**Relevés et non traités :** modifier un rendez-vous à cheval sur minuit ou sur
plusieurs jours échoue ou le raccourcit en silence (le formulaire n'a qu'une
date), et changer l'heure de début ne déplace pas la fin. Un rendez-vous et une
todoliste à la même heure se superposent dans la grille au lieu de se partager
la colonne.

**Barre latérale.** La conversation ouverte est surlignée de la teinte
atténuée de l'assistant. La correction du même jour (remarque 12 de Nicolas,
ci-dessous) rendait déjà la rangée active visible, mais dans le gris du
survol : la conversation ouverte s'en distingue désormais. Même traitement
pour le canal permanent, Mes listes et Calendrier quand ils sont ouverts.

**« Dossiers créés » se lit comme une réponse.** La trace d'une proposition
acceptée n'est plus une pastille encadrée en petit corps, mais une ligne dans
la typographie des réponses de l'assistant, précédée de la coche.

**Non reproduits :** le bouton « + Nouvelle conversation » reste en place après
défilement de 60 conversations (il est hors de la zone défilante), et le bouton
de la barre latérale ouvre et referme le tiroir en largeur téléphone, au doigt
comme au voile, en thème clair et sombre — sur `dev` comme sur cette branche.
Reste à essayer sur l'application native et sur un vrai téléphone : aucune
cause n'a été trouvée dans le code.

Plus tôt le même jour : traitement des retours de
Nicolas (prise en main de la bêta web, 11 septembre : 6 écrans, 13 remarques),
sur la branche `feat/serene-tesla-8l1m5z`. Les corrections d'affichage ont été
vérifiées dans Chromium sur un build web branché sur une fausse API, en thème
clair et en thème sombre.

**Le contraste jugé trop fort était un bug de thème, pas un choix (02, 04,
11).** Nicolas était en thème sombre. Le web est pré-rendu en clair à la
construction (`web.output: "static"`) ; à l'hydratation, React adoptait les
variables CSS claires posées sur la racine du thème sans les corriger, alors
que la palette JS passait en sombre. Résultat : barre latérale et accueil
(classes NativeWind) clairs, fil, composer et calendrier (palette JS) noirs —
ses captures reproduites à l'identique. `ThemeProvider` rejoue désormais le
rendu du serveur avant de suivre le réglage de l'appareil. Le thème sombre est
cohérent, et le clair donne le fond blanc et la barre gris léger qu'il
suggérait.

**La rangée active de la barre latérale se voit (12).** Elle prenait le fond de
survol de shadcn (`accent`), qui valait le gris de la barre elle-même. Le jeton
est foncé pour la barre seulement, ce qui rend aussi le survol visible.

**Une tâche porte sa propre échéance (06, 10, 13).** Une seule cause pour trois
remarques : l'échéance n'existait que sur la liste depuis le 3 septembre. Pour
« le site pour le 12, les groupes pour le 14, l'onboarding pour le 20 », le
modèle a proposé la même liste deux fois — une sans dates, une avec la date
dans le titre de chaque ligne —, l'acceptation a créé les tâches en double, et
le calendrier a tout posé sur le 12. `tasks.due_on` (un jour civil, facultatif)
s'ajoute à l'échéance de la liste, comme dans Things 3, Todoist et TickTick
(§4.2). `suggest_task_list` date chaque ligne et interdit de répéter une ligne
dans une seconde liste ; le filet de dates relatives s'applique aux lignes
(`dueOnText`). Le calendrier montre une liste à chaque jour où tombent
certaines de ses tâches (`datedLists`, `@jc/domain`, testée) ; le jour se
règle dans le détail de la tâche et s'affiche sur sa ligne comme sur la carte
de proposition. Migration `20260928120000_task_due_on.sql`, rejouée avec les 28
autres sur un Postgres 16 vierge, **à appliquer en production avant le
déploiement** : le code lit la colonne à chaque chargement de liste. Au passage,
`calendarDateSchema` refuse un jour qui n'existe pas (31 février) — la
recherche par période en bénéficie aussi. Hors périmètre, à faire ensuite :
`suggest_task_list_items` et `suggest_update_task_items` ne savent pas encore
dater une ligne.

**Le canal permanent dit à quoi il sert (03).** Sa phrase d'en-tête était celle
d'une conversation classique. Elle annonce désormais ses quatre sujets (A.10)
et renvoie le reste vers une nouvelle conversation.

**Erreur après l'envoi d'une photo (05) — non résolu.** Le message « Trop de
requêtes d'affilée » traduisait un 429 renvoyé par le fournisseur via le
Gateway, sur le tour texte : la photo était encore dans le composer. Il laissait
croire à l'utilisateur qu'il avait envoyé trop de messages ; il désigne
désormais le moteur saturé. La cause du 429 n'est pas établie : la base n'en
garde pas trace, et les journaux Vercel du 11 septembre seraient nécessaires. Même situation que les deux messages sans réponse du 19
septembre, plus bas.

**Remarque positive (08) :** la création de listes groupées depuis la
conversation.

**Pistes consignées, non implémentées :**

- **Instructions par dossier (01)**, comme les projets de Claude : un contexte
  saisi sur un dossier et remis au modèle pour ses conversations. Une
  conversation appartenant à plusieurs dossiers (§5.2), les instructions de
  chacun devraient s'additionner — à borner en longueur. Migration, API et
  écran d'édition. Recoupe la piste « Distinguer dossier et projet » (A.4/A.5).
- **Aperçu du calendrier ou des listes à côté de la conversation (07)**, pendant
  une proposition. Mise en page en trois colonnes, écran large seulement ; le
  plus lourd des trois.
- **Glisser-déposer des tâches dans le calendrier (09)** pour en changer le
  jour. Web d'abord, comme le glisser-déposer des dossiers ; porte désormais
  aussi sur le jour propre d'une tâche.

Plus tôt le même jour : traitement des retours remontés
par le formulaire de signalement (table `feedback`, 14 et 19 septembre), sur la
branche `fix/bugs`. Chaque cause a été établie sur les données réelles avant
d'être corrigée, puis vérifiée dans Chromium sur un build web branché sur une
fausse API.

**`ask_question` s'écrivait au milieu des réponses.** Mistral recopiait ses
appels d'outils en texte en fin de réponse, en plus ou à la place des vrais
appels : une ligne `` `ask_question` ``, un bloc `<ask_question>` qui déroulait
les réponses en liste, ou une section « Outils appelés » décrivant
`name_conversation` et `suggest_folders` avec leur JSON (la conversation
« Recherche remorque all road »). Le filtre existant ne regardait que le début
du flux. La réponse est désormais coupée à la première ligne qui s'ouvre sur le
nom d'un outil, en flux comme à l'enregistrement, et un bloc `<ask_question>`
redevient une question à réponses proposées. Complété le même jour : ministral
écrivait `*ask_question*` en italique, suivi de la question et d'une liste
numérotée (la réponse sur les impôts), forme que le filtre ne reconnaissait
pas. Il reconnaît désormais le nom nu, en italique ou en gras, et la liste
numérotée redevient elle aussi une question à réponses proposées.

Toujours le 28 septembre, sur la conversation « courses samedi matin, devoirs
l'après-midi » rejouée contre ministral-14b avec la vraie consigne : le modèle
appelle bien `suggest_task_list`, mais avec des listes sans lignes (rien n'a
encore été listé), que le serveur écarte. Le service relance alors le modèle
sans outils, et c'est cette relance qui recopiait `ask_question` : son texte ne
passait par aucun filtre. Il passe désormais par le même filtre ; une question
recopiée qui ne tient pas en boutons (réponse de plus de 80 caractères) reste
affichée en texte, sans le nom de l'outil. Une ligne entière en italique qui
annonce ce que le modèle va faire (« _Je vais proposer la création de ces
listes…_ ») est retirée : dix relances sur dix l'écrivaient, avec ou sans
consigne contraire. Enfin, un tour dont la seule proposition est écartée
signale l'échec au lieu de se clore sans rien afficher.

**Une todoliste se propose remplie** (décision de Clarisse, même jour) : pas
de liste sans ligne, le contenu se demande avant la proposition. La définition
de l'outil et la consigne le disent au modèle ; au premier message, ministral
n'a plus proposé de liste vide (0 sur 3, contre 4 sur 4 avant). Quand il le
fait malgré tout sans écrire un mot, le serveur rédige lui-même la question —
« Qu'est-ce qu'on met dans « Courses samedi matin » et « Devoirs samedi
après-midi » ? » — au lieu de relancer le modèle, qui proposait des listes
« types » à la place (3 sur 3). Rejoué de bout en bout deux fois : une fois le
contenu donné, la carte de listes remplies s'affiche.

**La suite de la même conversation, en usage réel** (« Organisation samedi »,
relue en base) : listes sans échéance, date recopiée dans le titre (« Courses
samedi matin »), texte qui détaillait des légumes absents de la carte,
« détaille les courses » sans rien proposer, « Tout recommencer » qui recréait
les deux listes en double, et les devoirs rangés dans le dossier Courses.
Décisions de Clarisse, et ce qui a changé :

- **Échéance dans la plage du moment dit** : matin 10h, après-midi 16h, soir
  20h, par le champ `dueTime` qui existait déjà — pas de nouveau champ ni de
  plage stockée. Le créneau garde sa durée d'une heure. Le titre ne porte plus
  de date, et un jour dit avant le contenu de la liste vaut pour elle.
- **Une ligne par article** : une recette se décline en ingrédients ; une
  catégorie vague (« des légumes ») se demande avant de proposer.
- **Modifier en place** : `update_task_list_items` sait retirer et ajouter des
  lignes (`remove`, `added`) — même nature de suggestion, pas de migration. La
  carte montre « Salade (retirée) », « Roquette (ajoutée) ». Une correction
  demandée pendant que la carte des listes attend remplace cette carte (l'ancienne
  passe « Proposition remplacée ») au lieu d'en empiler une seconde. Une liste
  reproposée sous le titre d'une liste déjà née du fil est écartée ; si toutes le
  sont, le serveur répond « Ces listes existent déjà. Dis-moi ce que tu veux y
  changer… ».
- **Chaque liste dans le dossier de son sujet** quand la conversation en a
  plusieurs : le nom du dossier, retrouvé mot pour mot dans le titre de la
  liste, le désigne.

Filets ajoutés après rejeu contre ministral-14b : la relance qui écrit la
réponse reçoit le contenu exact des listes de la carte (elle en recopiait
d'autres) ; un identifiant de liste inconnu est rétabli d'après les lignes
désignées, pour l'ajout, la modification et le report d'échéance (« ajoute du
parmesan » visait la ligne « Légumes », relevé en usage réel) ; une ligne à modifier porte aussi son titre actuel, et un
identifiant qui ne lui correspond pas est corrigé par le titre (« remplace la
salade » retirait le beurre) ; une modification de lignes sans phrase reçoit
« Je mets la liste à jour ? » (omise 2 fois sur 2). Rejoué ensuite : la salade
est retirée, la roquette ajoutée, l'autre liste intacte. **Reste imparfait :** ministral propose encore
parfois « Légumes » sans demander lesquels, et la relance recopie encore les
listes en texte — désormais les mêmes que la carte.

**Une réponse semblait écrite par l'utilisateur.** Seules les réponses d'un
`ask_question` étaient enregistrées ; le texte entier du message tenait lieu de
question. Quand elle closait une longue réponse, la bulle de l'utilisateur qui
répondait d'un appui recopiait toute la réponse de l'assistant après « Q : »,
et la carte de question en affichait le début. La question est enregistrée à
part (`messages.question`, migration `20260928090000_message_question.sql`,
**appliquée en production le 28 septembre**, avant tout déploiement du code
qui lit la colonne). Les messages antérieurs n'affichent plus de « Q : ».

**La pastille de non-lu ne s'allumait jamais pour une réponse arrivée
ailleurs.** En fin de tour, le fil marquait sa conversation comme lue même
quand l'utilisateur l'avait quittée pendant la génération. Il ne la marque plus
lue qu'à l'écran — au passage au premier plan, retour sur un fil resté monté
compris. Rejoué avant et après correction : compteur à 0 avant, à 1 après.

**Une photo jointe était refusée.** Le serveur refusait l'envoi quand le modèle
actif ne lisait pas les images, en renvoyant l'utilisateur à ses réglages. Les
cinq modèles du catalogue lisant les images, seul un `LLM_MODEL` hors catalogue
peut produire ce refus — valeur à vérifier sur Vercel, non consultable d'ici.
Le tour est désormais confié à Mistral Medium 3.5, souverain, dès que le fil
remis au modèle porte une image que le modèle actif ne sait pas lire
(`modelReadingImages`, `@jc/domain`, testée).

**Le texte « remontait » d'un coup en fin de réponse.** Mesuré : la carte de
proposition ou de question qui arrive après le flux faisait sauter le texte de
311 à 344 points en une image, sur une fenêtre de 592. Le fil glisse désormais
jusqu'en bas une fois le tour terminé ; pendant le flux, il suit toujours la
réponse sans animation. Écartée pour ce sprint : ne plus suivre le flux du
tout, à la manière de ChatGPT, qui remonte la question en haut de l'écran.

**Chevron des dossiers visible en permanence.** Il ne remplaçait l'icône de
dossier qu'au survol de la souris, donc jamais au doigt ; il la précède
désormais.

**Non résolu :** les deux messages envoyés dans le canal le 19 septembre
(11 h 49 et 11 h 50) n'ont reçu aucune réponse, sans que la base en dise la
cause — ni la limite de débit (compteur à 2), ni une pièce jointe. Les journaux
de l'API sur Vercel sont nécessaires pour conclure.

Dernière mise à jour : **11 septembre 2026** — relecture complète des domaines
Todo et Calendrier, puis traitement de ses trois causes racines : trois pertes
de données de l'éditeur de todoliste, quatre autres points corrigés dans la
foulée, et le lien todoliste ↔ rendez-vous refondu. Plus tôt dans la journée,
un message dicté puis envoyé revenait se poser dans le champ suivant, et deux
autres correctifs sur la dictée.

Les **trois causes racines** que cette relecture désignait sont traitées — les
sept correctifs ci-dessous n'en étaient que les symptômes.

**Le créneau d'agenda est devenu la projection de sa todoliste (cause n°1).**
Le lien `task_lists.event_id` était tenu par deux répercussions partielles qui
ne se parlaient pas : la modification d'une liste ne poussait que sa date,
celle d'un rendez-vous ne remontait que la sienne, le titre n'était jamais
projeté, et supprimer une liste laissait son créneau orphelin dans l'agenda.
D'où trois correctifs successifs en quatre jours, tous sur des symptômes —
et une rustine côté application qui recomposait les rendez-vous à l'affichage,
masquant la divergence au lieu de la corriger (en cassant au passage la hauteur
de ceux dont elle réécrivait le début sans toucher à la fin). La règle est
désormais posée une fois, dans `slotForList` (`packages/domain`, testée) : la
liste est la source, le rendez-vous en est la projection, et les trois chemins
qui posent ou déplacent un créneau s'en servent. Ce que la liste ne dit pas —
notes, rappel — reste au rendez-vous. Effacer l'échéance libère le créneau au
lieu d'être refusé ; supprimer la liste l'emporte ; renommer ou déplacer le
rendez-vous renomme et déplace la liste. Une migration remet en accord les
créneaux déjà écrits.

**L'intention de l'échéance est enregistrée, plus devinée (cause n°2).** La
convention « minuit pile = dans la journée » était redérivée à six endroits,
dans deux horloges : le serveur date dans le fuseau du profil, l'application
dans celui de l'appareil. Hors d'Europe/Paris, « samedi sans heure » redevenait
« samedi à 2h » à la traversée, et le créneau posé pour cette liste naissait à
heure fixe. `task_lists.due_all_day` retient l'intention : le formulaire la dit
— il sait si l'utilisateur a tapé une heure —, le serveur la déduit pour les
appelants qui ne produisent qu'un instant, l'assistant au premier chef. Le
fuseau lui-même valait « Europe/Paris » pour tout le monde faute d'écran pour
le régler, et il n'en faut pas (§13.4.4) : l'appareil l'envoie désormais au
profil à l'ouverture. **Reste volontairement en place** : la carte de
suggestion lit encore l'heure pour décider d'afficher un horaire. Elle formate
un instant que le modèle vient de produire, avant tout enregistrement — il n'y
a pas encore d'intention à lire, et les deux horloges concordent maintenant.

**Les règles qui placent dans le temps ont rejoint `@jc/domain` (cause n°3).**
Quel jour porte quoi, ce qui reste à faire, quelle todoliste le calendrier
redessine, comment deux créneaux simultanés se partagent une colonne :
ces règles décidaient depuis `apps/app`, donc hors de l'obligation de test de
la rule 300 (« écran : non testé ») — et c'est là que se logeaient les défauts
remontés en usage réel. Elles vivent dans `packages/domain/src/planning`, avec
26 tests. Le placement en colonnes borne au passage la fin d'un créneau à son
début. `features/calendar/lib/` disparaît.

**Les quatre migrations ont été rejouées** sur un Postgres 16 vierge — les 27
dans l'ordre — puis sur une base ensemencée, qui est le chemin réel : le
rattrapage de `due_all_day` suit bien le fuseau de chaque profil (minuit à
Montréal reste « dans la journée », 9h à Paris reste un créneau), le
réalignement corrige titre, horaire et fin d'un créneau divergent, la
contrainte de solidarité refuse un couple dépareillé, et la nouvelle policy
refuse le dossier d'autrui tout en acceptant le sien, sur les deux tables.
Elles ne sont pas appliquées : **elles doivent l'être avant le déploiement du
code**, qui lit `due_all_day` et échouerait sur toute lecture de todoliste.

Au passage, une incertitude levée : le garde-fou `tasks_depth_guard` ne voit
pas les états intermédiaires d'un `upsert` multi-lignes. Échanger une tâche et
sa sous-tâche en une passe — ce que `replaceTasks` peut produire — passe donc
sans erreur, et le garde-fou continue de refuser un vrai 3ᵉ niveau.

**Le parcours a été joué de bout en bout**, sur une stack Supabase locale
complète (GoTrue, PostgREST, Postgres 17), API et web lancés, navigateur piloté
et réglé sur `America/Montreal` pendant que le profil naissait sur
`Europe/Paris` — le décalage exact que la cause n°2 devait corriger. Dix
vérifications, toutes passantes : le profil prend le fuseau de l'appareil ;
une échéance saisie sans heure s'enregistre « dans la journée » et tombe bien
à minuit heure de Montréal ; la carte n'affiche aucun horaire ; un créneau
volontairement désaccordé reprend le titre, la date et le caractère « journée
entière » de sa liste dès que celle-ci est renommée ; supprimer la liste
emporte le créneau, sans orphelin.

**Reste ouvert, par choix :** l'écriture et la suppression de `replaceTasks`
sont toujours deux instructions (atomicité : demanderait une fonction SQL, que
le skill `supabase-migration` écarte) et le curseur de pagination des listes ne
départage pas deux `updated_at` identiques — cas non atteignable aujourd'hui,
chaque insertion ayant sa propre transaction, et le corriger toucherait la
pagination des conversations.

**Réécrire une ligne de todoliste pouvait la perdre en route.** Relevé à la
relecture du domaine. L'éditeur envoie la liste entière et le serveur efface ce
qui n'y figure plus : une ligne vidée pour être retapée disparaissait donc dès
que l'enregistrement automatique tombait dans l'intervalle — 700 ms de pause
suffisaient. En finissant de taper, l'utilisateur ne retrouvait pas sa ligne
mais une ligne neuve, sans ses notes ni sa complétion. Une ligne déjà
enregistrée qu'on vient de vider est désormais lue comme une ligne en cours de
réécriture, et l'enregistrement automatique attend le caractère suivant. Seul
l'enregistrement automatique attend : sortir du champ tranche comme avant, une
ligne laissée vide restant bien une ligne supprimée.

**Deux enregistrements d'une même todoliste pouvaient se croiser.** Même
relecture. Rien ne sérialisait `replaceTasks` : une frappe enregistrée
automatiquement et une sortie de champ partaient ensemble, et la seconde
ignorait les identifiants que la première était en train d'attribuer. Le
serveur recréait alors les lignes concernées au lieu de les modifier, en
perdant leur complétion et leurs notes — et leur case à cocher restait inerte,
faute d'identifiant. La mutation porte maintenant une portée par liste
(`useReplaceTasks`), ce qui interdit deux réécritures simultanées de la même
liste, et la reprise des identifiants se fait par clé de ligne plutôt que par
identité du tableau : elle aboutit même quand l'utilisateur a continué d'écrire
pendant l'aller-retour, ce que l'ancienne version abandonnait.

**Une case cochée dont l'enregistrement échoue ne reste plus cochée.**
`TaskListEditor` cochait la case localement sans rien prévoir en cas d'échec, et
la signature qui décide de se resynchroniser sur le serveur ne comparait que le
texte et l'indentation, jamais la complétion : rien ne venait donc corriger une
case cochée à tort, et une tâche cochée depuis le calendrier restait affichée
dans son état d'avant. Deux signatures distinctes désormais — ce que l'éditeur
transporte, et ce que porte le serveur — et un retour en arrière si le serveur
refuse. Dans `TaskRow`, où l'affichage suit le cache et ne ment donc jamais, un
échec passe la bordure de la case en rouge : sans ce signal, rien ne
distinguait « ça n'a pas marché » de « je n'ai pas appuyé au bon endroit ».

**Réécrire une todoliste ne demande plus quatre requêtes mais deux.** Le
Repository relisait la liste pour savoir ce qu'il devait conserver et ce qu'il
devait effacer, alors que le service venait de la charger pour résoudre la
filiation, puis la relisait une troisième fois pour rendre le résultat — à
chaque pause de frappe. Ce qui est conservé quand une ligne est renommée (la
complétion, les notes) est une règle métier et remonte donc dans le service,
avec la liste des lignes retirées ; le Repository écrit ce qu'on lui donne et
efface ce qu'on lui désigne. Trois tests de service ajoutés sur cette règle,
qui n'en avait aucun tant qu'elle vivait dans le Repository. **Reste non
traité** : l'écriture et la suppression sont toujours deux instructions, une
suppression qui échoue après une écriture réussie laisse donc des lignes
fantômes jusqu'à la modification suivante. Les rendre atomiques demanderait une
fonction SQL, que le skill `supabase-migration` écarte — à arbitrer.

**Une journée chargée débordait de sa cellule dans la grille du mois.** La
cellule fait trois lignes de haut et pouvait en afficher cinq : trois
rendez-vous, un « +N » qui ne se comptait pas lui-même, et la pastille de
tâches ajoutée en tête sans entrer dans le budget. Les trois occupants
partagent désormais le même décompte, et le « +N » dit ce qui est réellement
masqué.

**Le lien todoliste → rendez-vous est indexé.** `findByEventId` s'exécute à
chaque modification d'un rendez-vous, pour lui répercuter sa date sur la
todoliste qu'il représente (A.3) : sans index, chaque déplacement balayait
toutes les listes du compte, le plus souvent pour conclure qu'aucune n'est
liée. Index partiel — la colonne est nulle pour toutes les listes dont le
créneau n'a pas été posé.

**Une todoliste et un rendez-vous ne se rangent plus que dans un dossier à
soi.** `conversation_folders` vérifie déjà la possession des deux côtés, mais
`task_lists` et `calendar_events` portent un `folder_id` renseigné directement
par le client sans que rien ne le vérifie : leur policy ne regarde que
`user_id`, et la contrainte de clé étrangère s'applique hors RLS. Un appel
forgé pouvait ranger sa propre liste dans le dossier d'un tiers — le contenu du
dossier restait hors de portée, mais la donnée devenait incohérente et
l'existence d'un identifiant de dossier, éprouvable. Vérification en
`with check` seulement : en `using`, une ligne déjà écrite avec un dossier
étranger deviendrait invisible à son propre propriétaire, donc impossible à
corriger ; la migration la détache plutôt.

**Enchaîner deux messages dictés reposait le premier dans le champ.** Relecture
de la dictée, dans la foulée de celle de la lecture à voix haute. `sendDraft`
vide le brouillon (`ConversationThread.tsx`) sans que `useDictation` en sache
rien : `committed` gardait le texte envoyé et la reconnaissance continuait
d'écouter, `continuous` ne s'arrêtant jamais d'elle-même. Dicter « Bonjour »,
envoyer, puis continuer à parler produisait donc « Bonjour la suite » dans un
champ censé être vide. Le hook expose désormais une clôture de session,
appelée à l'envoi depuis `handleSubmit`. `abort` et non `stop` : `stop`
réclame un dernier résultat définitif, qui serait arrivé après coup et aurait
reposé le même texte — remettre `committed` à zéro n'aurait pas suffi. Comme
cet `abort` survient maintenant à chaque message envoyé, le code `aborted`
n'est plus journalisé : il signalait une panne à chaque dictée réussie.

**Le bouton s'annonçait en écoute avant que le micro soit autorisé.** `start`
passait `listening` à vrai avant d'appeler `requestPermissionsAsync` : à la
toute première dictée — le moment qui compte — le bouton pulsait et se disait
« Arrêter la dictée » pendant que l'utilisateur lisait la demande
d'autorisation du système, sans que rien soit enregistré. L'état d'écoute
n'est plus posé qu'une fois la permission obtenue.

**Les messages de panne parlaient de « navigateur » sur iOS et Android.** « La
dictée n'est pas disponible sur ce navigateur » et « Autorisez le microphone
pour ce site dans les réglages de votre navigateur » sont justes sur le web et
faux partout ailleurs, où l'autorisation se donne dans les réglages du
système : un utilisateur d'iPhone envoyé chercher les réglages de son
navigateur ne trouve rien (§13.4.4). Les deux messages sont désormais formulés
selon la plateforme.

Relevés sans être traités, faute d'avoir été reproduits ou jugés prioritaires :
taper au clavier pendant une dictée est écrasé par le fragment suivant,
`committed` étant figé au démarrage ; et `useSpeechRecognitionEvent` écoute le
module globalement, si bien que deux `Composer` montés en même temps —
plausible si Expo Router garde `/chat` sous `/chat/[id]`, non vérifié à
l'exécution — recevraient les mêmes résultats, le démontage de l'un coupant la
dictée de l'autre.

Dernière mise à jour : **11 septembre 2026** — trois correctifs sur la lecture
à voix haute, et le retrait d'un réglage qui ne pilotait rien.

**La lecture à voix haute pouvait rester bloquée toute une session sur la voix
par défaut du navigateur.** Relecture de l'existant, à la faveur d'une question
sur la personnalisation de la voix. `bestFrenchVoice` (`use-speech.ts`)
mémorisait sa résolution au niveau du module, y compris quand celle-ci ne
donnait rien. Or sur web, `speechSynthesis.getVoices()` rend classiquement une
liste vide au premier appel : les voix se chargent de façon asynchrone, le
navigateur le signale ensuite par un événement `voiceschanged`. Un premier clic
sur le haut-parleur tombant dans cette fenêtre figeait donc `null` pour toute la
session, et chaque lecture suivante repartait sur la voix par défaut du
navigateur — souvent anglaise — sans jamais réessayer. Une liste vide est
désormais traitée comme l'état transitoire qu'elle est : elle n'est pas retenue,
le prochain appel réinterroge le système. Une liste non vide sans voix française
reste, elle, une réponse définitive. Risque identifié par lecture du code et non
reproduit en conditions réelles — le premier clic arrive en général bien après
le chargement de la page.

**Les échecs de synthèse ne laissaient aucune trace.** Quatre `catch` vides dans
`use-speech.ts`, plus un `onError` qui se contentait de remettre l'icône en
place : la règle `000-general.md` les interdit, et le voisin direct —
`CopyAction`, dans `MessageRow.tsx` — faisait déjà les choses correctement. Ils
passent par un avertissement commun, sans message à l'écran : l'utilisateur n'a
rien demandé d'autre que d'écouter une réponse, et la lecture s'arrête d'elle-même.

**Un bloc de code n'est plus énoncé caractère par caractère.**
`markdownToSpeech` le donnait tel quel à la synthèse, ponctuation et indentation
comprises. Sa présence est maintenant annoncée d'un « Bloc de code », plutôt que
passée sous silence — une réponse qui n'en contient qu'un resterait sinon muette
sans qu'on sache pourquoi.

**Le réglage `speakResponses` est retiré (migration `20260911090000`).** La
colonne existait depuis le schéma initial, le Repository la mappait, le schéma
Zod la transportait jusqu'au client — et aucune ligne de `apps/app` ne la
lisait. Un réglage persisté mais inopérant, qu'une prochaine lecture du profil
aurait fini par faire passer pour actif. La lecture à voix haute reste
déclenchée au geste, par le bouton haut-parleur de chaque réponse : le besoin
est couvert, et une lecture automatique par défaut serait de toute façon
intrusive.

Écartée au passage : la pause et la reprise d'une lecture en cours.
`expo-speech` ne les expose que sur iOS et le web — `Speech.pause()` n'existe
pas sur Android, l'API `TextToSpeech` du système ne la proposant pas. Les câbler
ferait diverger le comportement d'un même bouton d'une plateforme à l'autre, ce
que le codebase unique cherche précisément à éviter. Interrompre une lecture la
reprend donc toujours du début.

Dernière mise à jour : **9 septembre 2026** — l'assistant peut désormais
proposer plusieurs rendez-vous ponctuels dans une seule carte, au lieu d'un
geste par rendez-vous.

**L'assistant peut poser plusieurs rendez-vous ponctuels en une seule
proposition (A.3, A.8).** Demande explicite. Jusqu'ici, seul
`suggest_recurring_event` posait un rendez-vous — une série portée par une
règle RRULE — et rien ne couvrait plusieurs rendez-vous indépendants
énumérés dans le même message (« pose-moi ces trois rendez-vous ») : le
modèle devait soit forcer une fausse récurrence, soit répéter l'appel un par
un et empiler une carte par rendez-vous, ce que le « non intrusif » du
§12.1 exclut. Nouvel outil `suggest_events` (nouvelle nature `create_events`),
sur le même principe que `suggest_task_list` pour les todolistes : une
entrée par rendez-vous dans un seul appel. `allDay` et la fin du créneau sont
dérivés à l'acceptation de la présence d'une heure dans `startsAt`, comme
pour un rendez-vous récurrent ou un créneau posé depuis une todoliste — le
modèle n'a donc à fournir qu'un titre et une date par rendez-vous. Filet de
robustesse identique à celui de `suggest_recurring_event` : une date sans
secondes ni fuseau est reformatée avant validation plutôt que de faire
perdre la proposition. Migration `20260909140000` pour la nouvelle valeur de
`kind`.

Dernière mise à jour : **9 septembre 2026** — `suggest_folders` pouvait
rattacher une conversation sans rapport à l'unique dossier existant de
l'utilisateur.

**`suggest_folders` pouvait rattacher une conversation à un dossier
existant sans le moindre rapport, quand c'était le seul disponible (branche
`fix/attachments`).** Signalé en usage réel, reproductible : un CV envoyé
en pièce jointe à un compte dont l'unique dossier est « Courses » se voyait
proposer aussi bien « Courses » lui-même que le parent du nouveau sous-dossier
« CV / Candidatures ». Le garde-fou déjà en place (`withVerifiedFolders`)
fonctionnait comme prévu — identifiant et nom recopiés depuis une même ligne
réelle, aucun dossier halluciné — ce n'était donc pas un identifiant mal
recopié mais un vrai choix du modèle, qui rattachait apparemment un nouveau
dossier au premier existant venu plutôt qu'à la racine dès qu'aucun dossier
pertinent n'existait. Le CV lui-même ne contient rien évoquant des courses :
le contenu n'explique pas le choix. La consigne (description de l'outil et
`buildSystemPrompt`) précise désormais explicitement, avec ce cas concret en
exemple négatif, que le rattachement à un dossier existant s'apprécie au
sujet et jamais au nombre de dossiers disponibles — sans dossier pertinent,
le nouveau dossier naît à la racine, sans `parent`. Correctif de prompt, non
déterministe par nature : à revérifier à l'usage plutôt que tenu pour
définitivement réglé.

Dernière mise à jour : **9 septembre 2026** — le tiroir de navigation mobile
ne se refermait toujours pas au second appui sur le bouton, cette fois
seulement sur le web.

**Le tiroir de navigation ne se refermait toujours pas sur mobile, mais sur
le web seulement (branche `fix/attachments`, malgré le nom).** Un premier
correctif (8 septembre, ci-dessous) avait déjà diagnostiqué que la `View`
plein écran posée par-dessus le contenu une fois le tiroir ouvert captait le
second appui (fermeture) au lieu de le laisser atteindre le bouton, et
posé `pointerEvents: "box-none"` dans son `style` pour l'en empêcher. Ce
correctif est complet pour React Native natif, mais incomplet pour le web :
`react-native-web` ne sait traduire `pointerEvents` en CSS que si l'objet
`style` entier est statique, or il partage cet objet avec `paddingTop:
insets.top + 56`, calculé à l'exécution — l'ensemble bascule alors en style
inline brut, où `pointerEvents` finit écrit tel quel dans l'attribut HTML
`style`, une valeur invalide que le navigateur ignore silencieusement.
`pointerEvents="box-none"` est donc désormais posé en prop du composant,
seule forme que `react-native-web` traduit de façon fiable quel que soit le
reste du style (`apps/app/src/app/(app)/_layout.tsx`). Les autres usages du
même mécanisme dans l'app (calendrier, recherche) ne mélangent jamais
`pointerEvents` à une valeur dynamique dans le même objet — non concernés.

**Le contenu d'une pièce jointe pouvait ne pas atteindre le modèle au
premier tour, sans erreur visible (branche `fix/attachments`).** Signalé en
usage réel : un PDF joint à « tu penses quoi de mon CV ? » a produit une
réponse qui ne voyait aucun fichier, alors que son texte avait bien été
extrait à l'upload et restait consultable depuis la pièce jointe elle-même.
En cause, une course dans `streamMessage` (`conversation.service.ts`) : la
liaison de la pièce jointe au message (`linkToMessage`) partait en tâche de
fond, sans être attendue, juste avant que `generate` relise le fil depuis la
base pour construire la requête au modèle — `message_attachments` ne
rejoint son message que par `message_id`, donc une relecture trop rapide
renvoyait un message sans pièce jointe. Le `await` manquant a été ajouté ;
l'échec de la liaison reste best-effort et journalisé, comme avant.

Dernière mise à jour : **9 septembre 2026** — l'assistant lit désormais les
images, les PDF et les fichiers texte joints à un message, nouveau domaine
API `attachment` et port LLM étendu au contenu multimodal ; Jean-Claude peut
signaler un bug de sa propre initiative depuis le canal permanent, retenu
comme n'importe quelle suggestion jusqu'à validation ; une échéance de
todoliste qui porte une heure explicite (« à 10h ») n'est plus
systématiquement ramenée à minuit, et le créneau posé dans l'agenda pour une
échéance ainsi précisée devient un rendez-vous à heure fixe plutôt qu'une
journée entière ; un tour de dialogue sans texte ni proposition l'annonce
désormais plutôt que de se refermer en silence ; supprimer ou déplacer un
rendez-vous lié à une todoliste répercute enfin le changement dans Mes
listes et la barre latérale sans recharger la page ; modifier l'échéance
d'une todoliste déjà liée à un rendez-vous répercute désormais l'heure sur
ce rendez-vous ; le pied d'action d'une fenêtre modale ne se retrouve plus
rogné sur le web, et son corps défilant reçoit une marge de sécurité
supplémentaire ; et la fenêtre d'avis général est plus simple à remplir.

**L'assistant lit les images jointes à un message.** Nouveau geste de capture
(§13.2.1, §13.4.1 : « quel que soit son format — texte, voix, image, lien »),
absent jusqu'ici et sans point d'Annexe A dédié (contrairement au vocal, A.12).
Un trombone dans le Composer permet de joindre jusqu'à 4 images par message,
10 Mo chacune, JPEG/PNG/WebP : sélecteur de fichier, glisser-déposer et collage
d'une capture d'écran côté web, galerie ou appareil photo côté natif.
L'upload part dès la sélection, avant l'envoi du message — ce qui laisse le
trombone utilisable depuis l'écran d'accueil, sans conversation encore ouverte
— vers un nouveau domaine `attachment` (`POST /api/attachments`, bucket
Storage privé, URLs signées à la lecture, jamais publiques). Le port
`LlmProvider` (`core/llm/llm.port.ts`) accepte désormais un contenu
multi-parties (texte + images) en plus de la simple chaîne d'avant ; les cinq
modèles du catalogue (`preferences.schema.ts`) lisent tous les images d'après
leur documentation — un modèle qui ne le ferait pas verrait le serveur refuser
l'envoi (422) plutôt que de l'expédier dans le vide (§12.1, le serveur fait
respecter la règle). Pièces jointes affichées dans le fil, aperçu plein écran
à l'appui.

**L'assistant lit aussi les PDF joints.** Même trombone, même limite de 10 Mo,
mais un mécanisme différent : un PDF ne devient jamais un contenu image envoyé
au modèle — son texte est extrait côté serveur à l'upload (`core/pdf-text.ts`,
bibliothèque `unpdf`) et stocké une fois pour toutes sur la pièce jointe
(`extractedText`), plutôt que reparsé à chaque tour du fil. Décision prise
après vérification que la lecture native de PDF par le Vercel AI Gateway est
documentée comme instable (issue vercel/ai sur les « file content parts »),
contournée ainsi sur les cinq modèles à l'identique. Un PDF scanné, sans
couche de texte, est refusé à l'upload (422, message explicite) — pas d'OCR,
hors périmètre. Le texte extrait rejoint le texte du message dans le contexte
donné au modèle, avant les images ; `assertVisionCapable` ne compte que les
images, un PDF seul passe donc avec n'importe quel modèle. Sélecteur de
document natif (`expo-document-picker`) en plus de la photothèque et de
l'appareil photo côté mobile ; web reste au sélecteur de fichier, sans
glisser-déposer ni collage pour ce type.

**L'assistant lit aussi les fichiers texte joints (.txt, .md, .csv).** Même
mécanisme que le PDF, plus direct : le contenu est déjà du texte, il est lu
tel quel (`file.text()`) sans bibliothèque d'extraction, puis rejoint le
contexte donné au modèle exactement comme un PDF — jamais une image, jamais
besoin d'un modèle qui lit la vision. Un fichier vide une fois les espaces
retirés est refusé à l'upload (422), même logique que le PDF sans texte
exploitable. Le sélecteur de document natif accepte désormais ces trois types
en plus du PDF ; côté carte et aperçu, le critère de bascule entre vignette
image et carte de fichier est devenu « est-ce une image ? » plutôt que « est-ce
un PDF ? », pour ne pas avoir à réénumérer chaque nouveau type non-image.

Auparavant le même jour : **Jean-Claude peut signaler un bug depuis le canal
permanent, retenu comme suggestion à valider (A.10).** Jusqu'ici, remonter
un avis passait uniquement par la fenêtre d'avis général (posée le 4
septembre) — un geste
direct, jamais soumis au modèle. Le signalement conversationnel est un canal
supplémentaire, pas un remplacement : un nouveau kind `report_bug` rejoint
les six déjà connus d'`assistant_suggestions` (migration du jour), et le
canal permanent passe de trois à quatre sujets autorisés — les trois
premiers restent inchangés, `buildSystemPrompt` et
`.claude/rules/400-produit.md` (A.10) documentent désormais ce quatrième.
L'invariant du §12.1 tient sans exception : le modèle rédige un message de
confirmation et le texte du signalement, l'utilisateur voit ce texte dans la
carte de proposition et valide ou ignore, et ce n'est qu'à l'acceptation que
le serveur écrit dans `feedback` (catégorie « bug »), via le service déjà
existant — jamais depuis le tool_call lui-même. Ceci amende la doctrine
posée le 4 septembre, qui tenait `feedback` volontairement hors de portée du
modèle pour préserver le bornage du canal : la table elle-même ne change
pas, seule la façon d'y écrire depuis le canal permanent s'ouvre, sous
condition de validation. `platform` et `screen` — que le modèle ne peut pas
connaître — sont fournis par le client au moment de l'acceptation plutôt
qu'à la capture, en réutilisant le même contexte technique déjà joint à la
fenêtre d'avis général.

Auparavant le même jour : **une échéance de todoliste qui porte une heure
explicite n'est plus systématiquement ramenée à minuit, et le créneau
bloqué dans l'agenda pour elle devient un rendez-vous à heure fixe (A.3,
#18).** Signalé en usage
réel : « crée une liste de courses pour samedi à 10h » produisait une liste
échue le samedi mais sans l'heure, et un « Bloquer le créneau » accepté sur
cette liste posait un événement journée entière plutôt qu'un rendez-vous à
10h — l'heure donnée disparaissait purement et simplement. En cause, deux
mécanismes distincts, tous deux volontaires à l'origine (points du 7
septembre) : `withCorrectedDueDates` ramenait _toujours_ l'heure du modèle à
minuit, y compris une heure explicitement demandée ; et `scheduleTasks`
posait _toujours_ un créneau journée entière (`allDay: true`), sans jamais
regarder l'échéance de la liste.

Plutôt que de déduire une « heure volontaire » depuis le calcul de date du
modèle (`dueAt`), risqué — un modèle qui se trompe de fuseau y pose parfois
une heure qui n'est ni minuit ni une heure demandée, un cas déjà couvert par
un test existant sur une correction de date — un nouveau champ explicite,
`dueTime` (« HH:mm », `suggest_task_list` et `suggest_task_list_due_date`),
porte l'heure uniquement quand l'utilisateur en a donné une. `resolveDueAt`
(`conversation.service.ts`) combine désormais le jour (filet de date relative
ou calcul du modèle, inchangé) et cette heure (`dueTime`, nouveau) ; sans
elle, l'échéance reste à minuit exactement comme avant ce champ — aucun des
tests existants sur la correction de dates n'a dû changer. Côté agenda,
`AssistantService.scheduleTasks` reçoit `IUserRepository` (même pattern que
`TaskService.syncLinkedEvent` pour le sens inverse) et pose `allDay` selon
`hasWallTime`, désormais partagée depuis `core/timezone.ts` plutôt que
dupliquée. Le créneau à heure fixe dure une heure par défaut, même
convention que celle déjà simulée à l'affichage pour un événement sans fin.

**Un tour de dialogue qui ne produit ni texte ni proposition l'annonce
désormais, plutôt que de se refermer en silence.** Un modèle qui répond sans
erreur technique mais sans le moindre appel d'outil — Sonar (§5.1) peut le
faire — laissait jusqu'ici la conversation utilisable mais l'assistant muet,
sans aucun signal : ni carte, ni message, ni bannière, le mécanisme d'erreur
déjà en place (`llm-error.ts` : 429 quota, 402 crédit épuisé, 503 panne) ne
couvrant que les échecs techniques du moteur, pas une réponse vide et
techniquement réussie. `ConversationService.generate` lève désormais une
erreur (502) quand le tour se referme sans message d'assistant ni suggestion
capturée, empruntant le même canal `type: "error"` du flux déjà affiché au
fil. Le message de l'utilisateur, lui, reste acquis : seule la réponse
manque. Reste hors périmètre, dette déjà consignée : aucun repli automatique
sur un second moteur si celui choisi refuse ou reste muet, l'utilisateur doit
encore aller en changer lui-même dans Réglages.

**Supprimer ou déplacer un rendez-vous lié à une todoliste répercute enfin le
changement dans Mes listes, la barre latérale et la vue Todo, sans recharger
la page (A.3).** Le serveur détachait déjà `task_lists.event_id` à la
suppression (contrainte `on delete set null`, posée le 3 septembre) et
mettait déjà à jour l'échéance au déplacement (`CalendarService.
syncLinkedTaskList`, point du 7 septembre) : la donnée était cohérente en
base dès ce jour-là. Ce qui ne suivait pas, c'est le cache : `useCalendarActions()`
n'invalidait que la clé `["calendar"]`, jamais `["taskLists"]`, que
partagent pourtant les trois écrans qui affichent les todolistes
(`use-task-lists.ts`) — la liste continuait donc de s'afficher à sa date ou
son créneau d'origine jusqu'à ce qu'un autre geste déclenche un rechargement.
`update` et `remove` invalident désormais `["taskLists"]` en plus du
calendrier. Le point noté le 7 septembre comme dette (« la suppression d'un
rendez-vous lié... ne détache pas encore task_lists.event_id ») décrivait en
réalité ce trou de cache, pas une incohérence en base.

**Modifier l'échéance d'une todoliste déjà liée à un rendez-vous répercute
désormais l'heure sur ce rendez-vous (A.3).** Signalé en usage réel,
prolongement direct du point d'hier sur le calendrier Jour/Semaine : une
todoliste dont le créneau avait déjà été posé (« Bloquer le créneau »
accepté) restait affichée toute la journée dans le calendrier même après
avoir précisé une heure sur la liste, la modification ne portant que sur
`task_lists.due_at`. `CalendarService.syncLinkedTaskList` faisait déjà ce
travail dans l'autre sens (déplacer le rendez-vous met à jour la liste) ;
`TaskService.updateList` fait maintenant de même vers le rendez-vous quand
`eventId` est renseigné, `allDay` étant dérivé de l'heure murale du profil —
minuit vaut « dans la journée », comme partout ailleurs dans le produit.
`TaskService` reçoit à cette occasion `ICalendarRepository` et
`IUserRepository` en plus de son Repository propre, symétriquement à
`CalendarService`, qui consultait déjà `ITaskRepository` — deuxième et non
plus seul endroit du projet où un service `domain/` en consulte un autre
directement plutôt que de passer par `feature/`.

**Le pied d'action d'une fenêtre modale ne se retrouve plus rogné sur le
web.** Signalé en usage réel, urgent, sur la confirmation de suppression de
compte — mais affectait potentiellement toute `Modal` dont le contenu
dépassait une certaine hauteur. En cause, `@rn-primitives/dialog` insère sur
le web un `<div>` intermédiaire (le `Dialog.Content` de Radix) sans hauteur
explicitement posée : `max-h-[85%]`/`max-h-[88%]` n'avait alors plus de bloc
englobant défini pour se résoudre, et Chromium le calculait contre la
hauteur intrinsèque du dialogue lui-même — toujours plus petite que son
contenu réel, d'où la troncature silencieuse par `overflow-hidden`. Remplacé
par `max-h-[85vh]`/`max-h-[88vh]` sur le web uniquement (`Platform.select`),
qui se résout contre la fenêtre sans dépendre de cette chaîne ; le natif
n'était pas concerné.

**Le corps défilant d'une fenêtre modale reçoit `min-h-0`, en renfort du
correctif précédent.** Un enfant flex garde par défaut pour hauteur minimale
celle de son contenu (`min-height: auto`) et refuse de s'y réduire — sur
certains moteurs de rendu, cela suffit à repousser le pied hors de
`max-h-[85vh]`/`[88vh]` même une fois la cause initiale ci-dessus corrigée.
Repéré en creusant un nouveau signalement sur la fenêtre d'avis général, sans
qu'aucune combinaison de taille de fenêtre ne le reproduise ici (testé sur
Chromium jusqu'à 480 px de haut, fix précédent inclus ou non) : traité par
prudence plutôt que laissé en l'état, faute de pouvoir tester tous les
moteurs de rendu depuis cet environnement.

**La fenêtre d'avis général (bug, idée, autre) gagne trois détails
d'ergonomie.** Le champ de texte affiche une piste selon la catégorie choisie
plutôt qu'un seul texte générique (« Que s'est-il passé ? Qu'attendiez-vous à
la place ? » pour un bug, par exemple) ; il reçoit le focus dès l'ouverture,
comme les autres formulaires courts de l'app ; et l'envoi affiche désormais
une confirmation avant de se refermer — jusque-là la fenêtre se contentait de
disparaître, sans rien dire de l'issue de l'envoi.

Dernière mise à jour : **8 septembre 2026** — une todoliste à heure précise
s'affiche enfin à son heure dans la grille Jour/Semaine du calendrier, une
suggestion de l'assistant ne peut plus en faire disparaître une autre du même
tour, la todoliste se lit plus dense, et le tiroir de navigation se referme
correctement sur mobile.

**Une todoliste à heure précise s'affiche enfin à son heure, pas comme
« toute la journée ».** Signalé en usage réel. En cause, `TimeGrid` (vues
Jour et Semaine) plaçait systématiquement les todolistes échues dans un
bandeau plat au-dessus de la grille horaire, sans jamais regarder si leur
`dueAt` portait une heure précise — à la différence des rendez-vous, où seuls
ceux marqués `allDay` y échappent. `layoutDayLists` (`calendar-dates.ts`)
sépare désormais les deux cas avec la même convention que `momentOf` :
minuit pile vaut « dans la journée », une heure précise se place dans la
grille comme un rendez-vous.

**Une suggestion de l'assistant ne peut plus en faire disparaître une autre
du même tour.** Signalé en usage réel (« l'IA ne propose parfois que le
1er choix »). Deux causes cumulées. D'abord, la contrainte CHECK de
`assistant_suggestions.kind` n'avait jamais été mise à jour pour
`update_task_list_due_date`, introduit plus tôt dans la journée : toute
reprogrammation de todoliste échouait donc en base — et comme la boucle qui
capture les suggestions d'un tour n'isolait pas ses erreurs, cet échec
interrompait aussi la capture de toutes celles qui suivaient dans le même
tour. La migration ajoute le kind manquant, et chaque capture est désormais
isolée dans son propre `try`/`catch` (`conversation.service.ts`). Ensuite,
plus étroit : le geste explicite « Extraire la todoliste » ne gardait que le
premier appel d'outil (`toolCalls.find`) quand le modèle répondait par
plusieurs appels `suggest_task_list` séparés plutôt qu'un seul groupé —
`mergeTaskListCalls` les regroupe désormais avant capture.

**La todoliste se lit plus dense.** Demandé directement. Les lignes de
`TaskListEditor` et de `TaskRow` se rapprochent et la case à cocher rétrécit
(`TASK_ROW_HEIGHT` : 32 pt, `TASK_CHECKBOX_SIZE` : 16 px) — sous
`MIN_TOUCH_TARGET` (44 pt) par dérogation explicite à la règle
d'accessibilité du projet (200-app.md), acceptée pour cette liste en
particulier.

**Le tiroir de navigation se referme correctement sur mobile.** Signalé en
usage réel : le bouton l'ouvrait mais ne le refermait pas. En cause, la `View`
plein écran posée par-dessus le contenu une fois le tiroir ouvert couvrait
aussi la bannière, sans y porter aucun enfant — le second appui (fermeture)
était capté par cette zone vide avant d'atteindre le bouton, qui ne pouvait
donc qu'ouvrir le tiroir, jamais le refermer. Il lui manquait
`pointerEvents: "box-none"`, déjà en usage ailleurs dans le calendrier pour
le même besoin.

Dernière mise à jour : **8 septembre 2026** — le bandeau du calendrier reprend
la disposition de Google Agenda sur desktop.

**Le bandeau du calendrier reprend la disposition de Google Agenda, sur
desktop (§4.2).** Demande explicite, clarifiée point par point avant
implémentation. Une seule ligne, packée à gauche : bascule de vue, « Aujourd'hui »,
période affichée, puis les deux flèches — remplace la disposition à trois
zones (grand titre séparé au-dessus, bascule centrée, navigation à droite) et
fusionne ce grand titre avec le texte qui vivait jusque-là entre les flèches.
Un seul texte de période subsiste ; en vue Semaine, il affiche le mois plutôt
que la plage complète (« Semaine du 7 au 13 septembre »), qui ne tenait plus à
côté des autres commandes. `weekLabel` et `weekdayLabel` (`shared/lib/dates.ts`)
sont retirées, devenues inutilisées. Le mode compact (téléphone) garde son
organisation actuelle en deux lignes, déjà pensée pour cette largeur — seul le
layout ≥768pt change.

Dernière mise à jour : **8 septembre 2026** — la moitié sombre des pastilles
de couleur des réglages n'était plus qu'un aplat noir, le modèle IA par
défaut sort du catalogue de test pour rejoindre celui des réglages, cliquer
une todoliste échue depuis les vues Jour/Semaine/Mois ouvre enfin son détail
au lieu d'une fiche de rendez-vous vide, la vue Todo du calendrier se coche
directement, et le texte entre les flèches de navigation varie selon la vue.

**La moitié sombre des pastilles de couleur, en réglages, n'était plus
qu'un aplat noir.** Signalé en usage réel : les huit pastilles de « Sa
couleur » devenaient indiscernables les unes des autres côté thème sombre.
En cause, `softenAccent(couleur, "dark")` mélange 72 % de noir — le bon aplat
pour une grande surface (bulles, calendrier), mais qui écrase toute teinte
sur un disque de 20 px. Un aperçu propre à cet écran (`previewDarkHalf`,
réglages.screen.tsx, mélange à 55 %) remplace ce demi-cercle ; l'aplat réel
utilisé ailleurs dans l'app (bulles de conversation, calendrier en thème
sombre) n'a volontairement pas changé.

**Le modèle IA par défaut sort du catalogue de test pour rejoindre celui
des réglages (§5.1).** Signalé en usage réel : à l'inscription comme pour
tout profil n'ayant encore rien choisi, le sélecteur de « Modèle » n'affichait
rien de coché. En cause, `LLM_MODEL` par défaut (`anthropic/claude-opus-5`)
n'appartenait pas aux cinq modèles du catalogue de `@jc/domain` — geste
délibéré à l'origine (« éprouver un moteur avant de le proposer »), mais qui
laisse un profil neuf sans rien coché ni expliqué. Le défaut serveur passe à
`mistral/mistral-medium-3.5`, dans le catalogue. Une variable d'environnement
`LLM_MODEL` déjà positionnée explicitement sur un déploiement (Vercel) prime
toujours sur ce défaut de code et reste à mettre à jour séparément si besoin.

**Cliquer une todoliste échue depuis les vues Jour/Semaine/Mois ouvre enfin
son détail, cochable.** Signalé en usage réel : une todoliste dont le
créneau est représenté par un rendez-vous (« Bloquer le créneau » accepté)
ouvrait, au clic, la fiche générique d'un événement — sans la liste, rien à
cocher, et un bouton « Fermer » qui doublonnait la croix de fermeture du
bandeau. En cause, la grille route tout clic sur un événement vers
`EventDetailDialog`, qu'il représente une todoliste ou non. `calendar.screen`
cherche désormais la todoliste que l'événement représente (`list.eventId`)
et ouvre `TaskListDetailDialog` à sa place ; celle-ci embarque la liste,
cochable via `TaskRow` (déjà écrit, jamais branché nulle part), plutôt que de
renvoyer systématiquement vers Mes listes. Le bouton « Fermer » superflu est
retiré de `EventDetailDialog`, et `Modal` n'affiche plus de pied vide quand
il ne reste aucune action.

**La vue Todo du calendrier se coche directement.** Jusqu'ici en lecture
seule par choix assumé (« on coche dans Mes listes, qui en reste l'écran »).
`DueListsBoard` sépare désormais l'en-tête de chaque carte (icône, titre,
heure — toujours pressable, toujours vers Mes listes) du contenu, rendu par
`TaskRow` au lieu d'un simple texte barré.

**Le texte entre les flèches de navigation du calendrier varie selon la
vue.** Avant, toujours l'année — y compris en vue Jour ou Semaine, où ça ne
dit rien de la période affichée et double le titre en vue Mois. Vue Jour : le
jour de la semaine seul (« lundi »). Semaine et Mois : mois et année. Année :
inchangé.

Dernière mise à jour : **8 septembre 2026** — l'assistant sait reprogrammer
une todoliste existante et ne peut plus lui en proposer une dans le passé, la
vue Todo du calendrier retrouve les listes déjà liées à un rendez-vous,
déplacer un rendez-vous lié à une todoliste met désormais à jour son
échéance, sélectionner une liste depuis la barre latérale y fait désormais
défiler l'écran, et Mes listes comme la vue Todo du calendrier se resserrent
sur grand écran.

**L'assistant sait reprogrammer une todoliste existante (§12.1, A.2).**
Jusqu'ici, seule la création portait une échéance : « décale les courses à
vendredi » n'avait aucun outil à sa portée. Un nouvel outil,
`suggest_task_list_due_date`, et une nouvelle nature de suggestion,
`update_task_list_due_date`, suivent exactement le même principe que le
reste — une proposition en attente, jamais une écriture directe (§12.1). Il
n'est offert que si le fil a déjà produit au moins une liste, et jamais deux
fois de suite pour la même reprogrammation en attente, comme
`suggest_task_list_items`. La consigne système porte désormais l'échéance
actuelle de chaque liste du fil, pas seulement son contenu : sans elle,
« décale-la de 3 jours » n'aurait rien à décaler _depuis_. Même filet
déterministe que la création (`dueAtText`, `parseRelativeDateFr`) pour les
tournures relatives au jour même.

**Une todoliste proposée par l'assistant ne peut plus tomber dans le
passé.** Signalé en relecture : rien n'empêchait le modèle de proposer une
échéance déjà passée, ni à la création ni à la reprogrammation. Le calcul
d'une date reste faillible (arithmétique de jours de semaine, fuseau), et le
filet `withCorrectedDueDates` ne couvrait que la mise à minuit, pas la
question du jour. Une échéance de création qui retombe dans le passé est
désormais effacée plutôt que gardée — même philosophie qu'une date illisible,
la liste vaut mieux sans échéance que pas de liste du tout. Une
reprogrammation dans le passé, elle, n'a rien d'autre à proposer : la
suggestion entière est abandonnée plutôt que persistée.

**La vue Todo du calendrier retrouve les listes déjà liées à un
rendez-vous.** Signalé en usage réel : une todoliste dont le créneau avait
été posé dans l'agenda (proposition « Bloquer le créneau » acceptée)
disparaissait purement et simplement de l'onglet Todo. En cause,
`unscheduledLists` exclut à raison les listes déjà représentées par un
rendez-vous — pour ne pas doubler la même échéance dans les vues Jour/
Semaine/Mois, qui affichent les deux ensemble. Mais la vue Todo, elle,
n'affiche aucun rendez-vous : une liste ainsi exclue n'avait donc plus nulle
part où apparaître. Le calendrier calcule maintenant deux ensembles distincts
— les listes non représentées par un événement pour les grilles, toutes les
listes datées pour l'onglet Todo, qui n'a rien avec quoi faire double emploi.

**Sélectionner une todoliste depuis la barre latérale y fait défiler
l'écran.** La liste visée était déjà mise en avant d'une bordure à
l'arrivée sur Mes listes, mais rien ne l'amenait à l'écran : sur une liste de
todolistes assez longue pour déborder, la carte mise en avant restait hors
champ. `ListsBoard` mesure désormais la carte visée par rapport au
défilement de l'écran (`measureLayout`, indépendant du nombre de vues
intermédiaires) et y défile une fois, à l'arrivée.

**Mes listes et la vue Todo du calendrier se resserrent, sur grand écran
seulement.** Paddings de carte et espacements entre listes diminuent d'un
cran quand `useBreakpoint()` rend `"expanded"`. Les rangées cochables
(`TaskRow`, `TaskListEditor`) gardent leur hauteur plancher de 44 pt partout
— c'est l'invariant tactile du projet (200-app.md), pas un simple choix de
densité — le resserrement ne touche donc qu'à ce qui les entoure. Sur
téléphone, l'espacement ne change pas : la marge au doigt reste ce qu'elle
était.

**Déplacer un rendez-vous lié à une todoliste met à jour son échéance.**
Signalé en usage réel : « la date d'une todoliste ne se met pas à jour quand
on la modifie depuis le calendrier ». Le circuit direct
(`TaskListDetailDialog` → « Modifier » → `TaskListDialog`) a été relu de bout
en bout sans y trouver de défaut — le geste en cause était en réalité la
fiche du _rendez-vous_ d'une liste déjà pourvue d'un créneau (« Bloquer le
créneau » accepté, cf. point précédent) : `domain/calendar` ne touchait
jamais `task_lists`, les deux dates vivaient donc de façon indépendante dès
qu'on déplaçait l'une des deux depuis sa propre fiche. `CalendarService`
reçoit désormais aussi `ITaskRepository` — geste délibérément signalé plutôt
que tranché seul, c'est le seul endroit du projet où un service `domain/` en
consulte directement un autre plutôt que de passer par `feature/`, la
composition résidant normalement là. `update()` retrouve, après avoir écrit
le rendez-vous, la todoliste dont `event_id` le désigne (`findByEventId`,
au plus une par rendez-vous) et lui applique la même date — silencieusement
quand aucune liste n'y est rattachée, ce qui couvre l'immense majorité des
événements. Reste délibérément hors périmètre : le sens inverse (modifier la
liste déplacerait le rendez-vous) n'a pas été demandé et n'est pas construit
ici ; la suppression d'un rendez-vous lié, elle, ne détache pas encore
`task_lists.event_id`, dette préexistante et distincte de ce point.

Dernière mise à jour : **7 septembre 2026** — un message peut désormais se
dicter dans la conversation, les réponses de l'assistant peuvent s'écouter à
voix haute, une todoliste datée pose désormais un créneau journée entière
plutôt qu'un rendez-vous à heure fixe, pastille de non-lu sur les
conversations, réglage « bandeau uni », section « Discussions et tâches »
dans la barre latérale, trois ajustements du calendrier (clic sur un jour,
détail d'un événement, détail d'une todoliste), et les issues #17, #18 et
#20 qui se referment.

**Un message peut désormais se dicter dans la conversation, au même titre
qu'un message tapé.** Second étage de l'issue #25 (§12.3, A.12), après la
lecture à voix haute des réponses. Un bouton micro dans `Composer` démarre
une reconnaissance vocale (`expo-speech-recognition`, service natif du
téléphone ou du navigateur — choix provisoire, l'arbitrage formel avec
Antonin reste ouvert) et complète le brouillon au fil de ce qui est reconnu,
sans effacer ce qui était déjà tapé. `inputMode` — jusqu'ici figé à `"text"`
dans `use-conversation-thread.ts` — porte enfin l'origine réelle du message
envoyé, jusqu'en base ; un caractère retapé au clavier y ramène aussitôt, un
message qu'on a soi-même corrigé n'étant plus fidèlement ce qui a été dit.
Le geste est disponible partout où `Composer` l'est déjà, canal permanent et
onboarding compris — c'est la même saisie (§12.3, « une porte d'entrée, pas
un mode »). Reste hors de portée : le tout premier message envoyé depuis
l'écran d'accueil (avant l'ouverture du fil) part toujours en `"text"`,
faute de faire voyager `inputMode` jusqu'à la conversation qui naît avec lui.

**Les réponses de l'assistant peuvent désormais s'écouter à voix haute.**
Premier étage de l'issue #25 (§12.3, A.12) : un bouton « Écouter » apparaît au
survol de chaque réponse dans `MessageRow`, à côté de Copier — le geste manuel
plutôt qu'une lecture automatique, pour rester sur le périmètre le plus simple
avant d'attaquer la dictée. `useSpeech` (`features/conversation/hooks`) pilote
`expo-speech` : un seul message se lit à la fois, démarrer une lecture coupe la
précédente au lieu de l'empiler en file. Le Markdown est aplati en texte
continu avant d'être donné à la synthèse (`markdownToSpeech`, dans
`shared/lib/markdown.ts`) — lu tel quel, il ferait prononcer les astérisques
d'un gras et l'URL entière d'un lien. Reste la dictée (STT) : le service
(natif ou tiers) n'est pas tranché avec Antonin, et le natif sert de défaut
pour ne pas bloquer la suite.

Dernière mise à jour : **7 septembre 2026** — une todoliste datée pose
désormais un créneau journée entière plutôt qu'un rendez-vous à heure fixe,
pastille de non-lu sur les conversations, réglage « bandeau uni », section
« Discussions et tâches » dans la barre latérale, trois ajustements du
calendrier (clic sur un jour, détail d'un événement, détail d'une todoliste),
et les issues #17, #18 et #20 qui se referment.

**Une todoliste datée pose désormais un créneau journée entière, jamais un
rendez-vous à heure fixe.** Signalé en usage réel : un événement créé par
l'assistant n'était jamais journée entière et semblait commencer à 23h59.
`scheduleTasks` (`feature/assistant`) forçait `allDay: false` sur tout
événement né d'une todoliste acceptée — la seule voie par laquelle l'assistant
pose un rendez-vous, `suggest_recurring_event` restant sans module pour
l'exécuter (A.11). Il pose maintenant systématiquement un créneau journée
entière (`allDay: true`, `endsAt: null`), la même convention que la création
manuelle d'un événement journée entière (`event-form.ts`) : une todoliste date
un jour, jamais un horaire. En cause aussi, `dueAt` n'atterrissait pas
toujours à minuit : le filet déterministe (`parseRelativeDateFr`) ne corrige
que les tournures qu'il reconnaît (« lundi prochain », « dans 3 jours »...),
et pour le reste — dates absolues, tournures non couvertes — le calcul du
modèle restait tel quel ; un LLM laissé libre retombe souvent sur une
convention de « fin de journée » (23h59) plutôt que sur minuit, malgré la
consigne qui le demande. `withCorrectedDueDates` ramène désormais
systématiquement l'heure à minuit dans le fuseau du profil, que l'expression
source soit reconnue ou non ; `extractTaskList` (geste explicite
« convertis en todoliste ») passe maintenant par ce même filet, qu'il
court-circuitait jusqu'ici.
Dernière mise à jour : **7 septembre 2026** — le rangement d'une conversation
peut désormais être revu après coup et un nouveau dossier peut naître en
sous-dossier d'un dossier existant, pastille de non-lu sur les conversations,
réglage « bandeau uni », section « Discussions et tâches » dans la barre
latérale, trois ajustements du calendrier (clic sur un jour, détail d'un
événement, détail d'une todoliste), et les issues #17, #18 et #20 qui se
referment.

**Le rangement d'une conversation peut être revu après coup, et un nouveau
dossier peut naître comme sous-dossier d'un dossier existant.** Signalé en
retour d'un rangement fait en conditions réelles : demander explicitement un
sous-dossier ou un déplacement n'aboutissait qu'à une promesse non tenue de
l'assistant. En cause, `suggest_folders` disparaissait du jeu d'outils dès la
conversation classée une première fois — l'outil reste désormais disponible
tant que `folderOrganization` est actif, mais la consigne l'engage à ne s'en
resservir que si l'utilisateur le demande explicitement (proposer de soi-même
de revoir un rangement déjà fait resterait intrusif, §12.1) et lui indique le
rangement actuel, puisque l'appel remplace l'ensemble plutôt que d'y ajouter
(§5.2, A.1). Le nouveau dossier proposé (`newFolders`, qui remplace
`newFolderNames`) porte en outre un `parent` optionnel, vérifié comme
n'importe quel dossier repris dans la proposition (identifiant et nom
recopiés de la même ligne), pour se poser en sous-dossier plutôt qu'à la
racine — un parent halluciné ou supprimé entre-temps n'empêche pas la
création, le dossier naît alors à la racine.

**Pastille de non-lu sur les conversations**, hors cahier des charges. Un
compteur de messages assistant reçus depuis la dernière ouverture s'affiche à
droite de chaque conversation — canal Jean-Claude compris — et un « ? »
remplace le chiffre quand une question de l'assistant reste sans réponse
malgré une ouverture déjà faite (0 message non lu au sens strict). Maintenu
par trigger Postgres sur l'insertion d'un message plutôt que recalculé à la
lecture : la liste des conversations se recharge à chaque ouverture de la
barre latérale, un agrégat par conversation y coûterait une jointure. Limite
connue et consignée dans la migration : une correction ou une reprise de tour
supprime des messages assistant déjà comptés sans décrémenter le compteur, le
trigger ne réagissant qu'à l'insertion — sans conséquence en pratique, les
deux gestes supposant la conversation déjà ouverte, et `markRead` la remet
alors à zéro dans le même geste.

**Réglage « bandeau uni »**, hors cahier des charges, demandé directement.
Une option dans Réglages > Apparence bascule le bandeau du haut sur un fond
neutre plutôt que la couleur d'assistant adoucie ; les autres usages de cette
teinte (bulles de conversation, carte de question, événements du calendrier)
ne sont pas concernés.

**La section « Discussions et tâches » regroupe le canal Jean-Claude et
toutes les conversations, dossiers ou non.** Le canal passe à une ligne,
cadre et icône réduits ; il restait déjà non déplaçable. La liste à plat
n'est pas une duplication : une conversation déjà rangée dans un dossier
reste visible à la fois ici et sous « Dossiers », même principe que le
rangement multi-dossiers du §5.2. Point relevé au passage : un commit poussé
directement sur `dev` juste avant cette demande avait renommé la section
« Sans dossier » en « Discussions et tâches » sans en changer le contenu —
elle retrouve ici son nom, qui distingue toujours les conversations non
classées sous « Dossiers ».

**Trois ajustements du calendrier, à la manière de Google Calendar (§4.2).**
Un clic sur un jour en vue mois ouvre directement la création d'un
événement, jusque-là réservée aux créneaux vides des vues jour et semaine.
Point non tranché, à surveiller : la sélection du jour, qui alimente aussi
l'agenda affiché sous la grille, se fait toujours au même geste — sur
téléphone, un simple survol de plusieurs jours sans intention de créer ouvre
donc désormais une modale à chaque fois, un usage que la vue mois `compact`
permettait jusqu'ici. Un clic sur un événement ou sur une todoliste échue
ouvre par ailleurs un **détail** — titre, date, notes, icônes supprimer et
modifier — avant tout formulaire de modification, qui reste un pas de plus.
`Modal` (`shared/ui`) gagne au passage un slot d'icônes de bandeau
(`headerActions`), qu'un futur usage pourra réemployer.

Auparavant le même jour : l'issue #18 se referme à son tour : le parsing des
dates relatives passe d'un calcul confié au seul modèle à un filet de
sécurité déterministe sur les tournures les plus sujettes à erreur.

**#18 est close.** `chrono-node`, la bibliothèque candidate évidente pour ce
point, a été testée et rejetée : son support français calcule un jour de la
semaine déjà passé au lieu du prochain (« vendredi » un lundi y renvoie le
vendredi précédent), et ne reconnaît aucun week-end — moins fiable que le
modèle lui-même sur exactement les cas qui comptent.

`core/relative-date.ts` couvre à la place un nombre restreint de tournures
fréquentes et non ambiguës (jours de semaine — toujours la prochaine
occurrence, jamais celle déjà passée —, demain/après-demain, dans N
jours/semaines, ce/le week-end, avant le week-end), en filet de sécurité et
non en remplacement : `suggest_task_list` gagne un champ `dueAtText` où le
modèle recopie l'expression source, et le serveur ne corrige `dueAt` que si
le motif est reconnu avec certitude — sinon le calcul du modèle reste
inchangé, sans régression possible sur ce qu'il faisait déjà correctement.
Les conversions de fuseau horaire (DST compris) sortent au passage de
`feature/search/date-range.ts`, qui en avait besoin seul jusqu'ici, vers
`core/timezone.ts` — un second appelant justifiait de ne plus les dupliquer.

Auparavant le même jour : les issues #17 et #20 se referment également —
conversion d'une conversation en todoliste à la demande, avec édition avant
validation ; et l'assistant sait prendre les devants même hors sujet
actionnable explicite. La durée par défaut sur les créneaux nés d'une
échéance, elle, faisait partie du premier lot de #18 — le point qui restait
ouvert ce jour-là.

**#17 est close.** Deux points restaient ouverts depuis le suivi du 2
septembre : la conversion à la demande, et l'édition avant validation. Le
premier prend la forme d'une entrée « Convertir en todoliste » dans le menu
contextuel d'une conversation (`POST /conversations/:id/extract-task-list`) :
un appel dédié au modèle, hors du tour de dialogue ordinaire, où un seul outil
(`suggest_task_list`) lui est proposé sur l'historique du fil — rien n'est
écrit dans la conversation, seule la carte de proposition apparaît, comme pour
n'importe quelle suggestion spontanée. La consigne système reçoit en
complément une phrase dédiée : une demande tapée explicitement (« convertis ça
en todoliste ») doit être honorée tout de suite plutôt que décrite en texte.

Le second point ouvre l'édition dans la carte elle-même — titres de liste et
lignes deviennent des champs de texte, chacun avec sa croix de suppression —
sans reprendre l'éditeur complet des todolistes réelles (`TaskListEditor`), qui
suppose une liste déjà en base. Le brouillon reste local à la carte, comme le
veut le §12.1 : rien n'est créé avant validation, et `ResolveSuggestion` porte
désormais `taskListEdits`, du même schéma que la proposition d'origine — ici,
contrairement au rangement, ce n'est pas un sous-ensemble de ce qui a été
proposé : l'utilisateur corrige un titre, il ne se contente pas d'en écarter
une partie.

Auparavant le même jour : **#20 est close.** Le mécanisme technique — outils
de suggestion déjà exposés sur les conversations classiques, périmètre
`assistant_scope` déjà appliqué aux deux registres — existait depuis les
premières suggestions proactives. Le trou tenait à la consigne : hors du canal
permanent, elle ne poussait qu'à repérer un contenu déjà actionnable (une
liste, une échéance), jamais à déduire une suite après une réponse sur un
sujet qui n'en a lui-même rien — l'exemple des assureurs de l'issue. Une
instruction complète désormais le prompt classique, calibrée pour rester
suggestive (§12.1) : réservée aux suites concrètes et nettes, silencieuse dans
le doute plutôt que systématique à chaque réponse.

Auparavant le même jour : **#18 avance** sur la durée des créneaux, son point
resté ouvert depuis le 3 septembre. Un créneau né d'une todoliste datée posait
jusqu'ici `endsAt: null` — choix assumé à l'époque, pour ne pas prêter à
l'utilisateur une durée qu'il n'avait jamais donnée. Il prend désormais la
même durée que celle que le calendrier simulait déjà à l'affichage pour un
événement sans fin (une heure) : rien ne change à ce qui se voit, mais le
créneau porte enfin une fin exploitable. Le parsing des dates relatives, lui,
reste volontairement confié au modèle plutôt qu'à un parseur déterministe —
fonctionnel d'après ce suivi, et le sprint ne justifie pas la charge d'un
second mécanisme pour un gain marginal ; ce point reste donc consigné comme
dette assumée plutôt que traité.

Auparavant le 4 septembre 2026 : l'onglet Todoliste devient Mes listes, sa vue
Semaine rejoint le calendrier comme cinquième vue « Todo » (mois complet), et
un raccourci direct vers l'avis général rejoint la barre latérale.

**Mes listes perd sa vue Semaine, reprise dans le calendrier.** L'onglet
Todoliste s'appelle désormais Mes listes, et n'a plus qu'une lecture — la
liste, tous dossiers confondus, loupe désormais alignée sur la même ligne que
les dossiers plutôt que reléguée au-dessus. Sa vue Semaine (un bloc par jour,
par moment, pour les todolistes échues) faisait doublon avec celle du
calendrier : elle est retirée d'ici. Le segment « Todo » du calendrier, qui
n'était jusque-là qu'un raccourci vers cet onglet, en devient la cinquième vue
à part entière — élargie au mois entier plutôt que bornée à sept jours, avec
une bascule qui masque par défaut les jours sans liste (sur un mois complet,
les afficher tous aurait noyé ceux qui comptent). Comme le reste du
calendrier, cette vue reste en lecture seule : l'appui sur une liste ouvre Mes
listes, qui en reste l'écran d'édition (même principe déjà posé par
`DayAgenda`).

**Un raccourci direct vers l'avis général rejoint la barre latérale.** Le
bouton « PROBLÈME », sous le canal permanent Jean-Claude, en reprend le
traitement visuel en rouge et ouvre la même fenêtre d'avis général déjà
accessible depuis le canal et les Réglages — un troisième point d'entrée,
pas un nouveau mécanisme.

Auparavant le même jour : un moyen de remonter un avis utilisateur (hors
cahier des charges), et deux points d'A.1 et A.4 vérifiés et complétés : le
classement matriciel multi-dossiers (#16) et les sous-dossiers automatiques de
projet (#19).

**Un moyen de remonter un avis existe, hors cahier des charges.** Deux formes :
un avis général (bug, idée, autre) accessible depuis le canal Jean-Claude et
depuis les Réglages, et un pouce haut/bas sous chaque réponse de l'assistant,
sur toutes les conversations — le pouce bas propose un commentaire facultatif.
Aucune des deux ne passe par le modèle : ce sont des gestes directs, comme
`PATCH /api/me`, le canal permanent reste borné à ses trois sujets (§12.1,
A.10). Restitution choisie délibérément minimale pour le sprint : les deux
tables (`feedback`, `message_ratings`) se lisent à la main dans Supabase
Studio pour composer le report quotidien — une route de lecture aurait exigé
un premier accès privilégié, qu'aucune RLS ne prévoit aujourd'hui. Le skill
`daily-report` porte désormais les requêtes prêtes à l'emploi.

**#16 est vérifiée, pas reconstruite.** Le rattachement manuel à plusieurs dossiers,
la proposition de rangement par l'assistant et l'affichage de la conversation sous
chacun des dossiers concernés existaient déjà, posés par #7 et #8 — seul manquait un
test sur le cas limite du détachement complet (`folderIds: []`), désormais couvert,
ainsi qu'un test sur la conversation introuvable. Point relevé au passage et non
corrigé ici, hors périmètre de l'issue : le rattachement manuel
(`PUT /conversations/:id/folders`) n'écarte pas les identifiants de dossier
inexistants avant de les écrire, contrairement au rangement proposé par l'assistant,
qui les vérifie déjà.

**#19 avance sur deux fronts.** La détection du « projet » ne reposait que sur le
jugement du modèle, sans qu'aucune consigne ne dise ce qui la caractérise : la
description de `suggest_project_folders` et le prompt du canal permanent portent
désormais un critère explicite — plusieurs actions de nature différente (idée, achat,
tâche, rendez-vous) sur plusieurs jours ou semaines, pas une question qui se referme
en un message. Et une todoliste acceptée depuis une conversation rangée sous un
dossier de projet rejoint maintenant son sous-dossier typé (ACHAT pour une liste de
courses, TODO pour une liste de tâches) plutôt que le dossier du projet lui-même,
quand ce sous-dossier existe — sinon le comportement d'origine s'applique. PRENDRE RDV
en reste exclu : les événements de `calendar_events` ne portent aucun dossier,
l'ajouter suppose une migration, écartée pour cette itération (dette consignée plus
bas). IDÉE reste un sous-dossier ordinaire, sans mécanisme de rattachement : aucun
concept de note n'existe dans le produit aujourd'hui pour y déposer quoi que ce soit
automatiquement — voir le point consigné plus bas sur la distinction dossier / projet.

Auparavant le même jour : corrections après relecture : fil de conversation,
calendrier, bannière et réglages.

**Fil de conversation** : la phrase d'accroche (« Écrivez ce que vous avez en
tête. Le rangement viendra ensuite. ») passe d'un état vide à un en-tête de
liste — elle ne restait affichée que tant qu'aucun message n'existait, et
disparaissait dès le premier échange plutôt que de rester au-dessus du fil.
Le message de l'assistant clignotait aussi en toute fin de réponse : la bulle
de streaming n'était effacée qu'après plusieurs invalidations de cache
indépendantes de son affichage (liste des conversations, titre, propositions,
profil), et restait donc visible en double le temps de leurs allers-retours
réseau.

**Calendrier** : la page ne recadre plus sur les heures ouvrées au
changement de vue (Jour/Semaine). Ce cadrage, posé le 3 septembre pour éviter
d'ouvrir sur des heures de nuit vides, masquait aussi le haut de page —
bandeau et barre d'outils — juste après avoir cliqué dessus. Retiré à la
demande ; la grille peut désormais s'ouvrir sur des heures vides.

**Bannière** : les onglets Calendrier et Todoliste n'avaient aucun style
actif — seul le survol s'affichait, sans rien indiquer quel onglet restait
ouvert une fois le geste terminé. Ils prennent maintenant le fond plein de la
couleur d'assistant tant que leur route est active.

**Réglages** : le choix du modèle passe en menu déroulant, à la place de la
liste de lignes cochables. Point relevé et non tranché ici : cette liste
suivait la règle des 3 apps (§4.2) — ChatGPT, Claude et Perplexity présentent
ce réglage en lignes plutôt qu'en menu déroulant — et le changement demandé
s'en écarte.

Auparavant le même jour : couleur brute pour l'assistant.

**La couleur de l'assistant admet désormais une teinte libre**, en plus des
huit pastilles de #12. Une neuvième option « Personnalisée » ouvre un
sélecteur (carré teinte/saturation, bande de teinte, champ hexadécimal) et se
coche d'elle-même quand la couleur active n'est déjà aucun des huit presets.
Le contraste n'est pas le problème que redoutait #12 : `buildPalette` calcule
déjà `accentText` et `accentSoft` dynamiquement pour n'importe quelle couleur
(luminance WCAG, mélange vers le blanc ou le noir selon le thème) — les huit
presets n'étaient qu'un raccourci, pas une garantie que seules elles
offraient.

Auparavant le 3 septembre 2026 : l'assistant sait compléter une todoliste
existante, et non plus seulement en créer. Auparavant le même jour : le contexte remis au
modèle a été repris — une proposition ne fait plus taire la réponse, et un dossier hors
sujet ne se glisse plus dans un rangement ; l'échéance est passée de la tâche à la liste,
les todolistes s'écrivent comme un texte, et le calendrier sait ouvrir une liste sur le
jour affiché.

**Une carte ne remplace plus la réponse.** Un tour où le modèle s'en tenait à son appel
d'outil n'écrivait aucun message : la carte s'affichait seule et la question posée restait
sans réponse. La consigne le dit maintenant explicitement — l'outil n'affiche qu'une carte,
il ne dispense pas de répondre — et le serveur rattrape le cas restant par un second appel,
sans outils, où la proposition déjà captée est rappelée pour qu'il ne la reformule pas. Deux
appels d'outils échappent au rattrapage : `open_new_conversation`, qui exige justement le
silence, et `ask_question`, dont la question fait déjà le texte du message.

**Un dossier proposé se vérifie avant d'être affiché.** Le modèle rendait un identifiant
seul ; recopié de travers, il tombait sur un autre dossier réel de l'utilisateur — la
proposition paraissait sensée tout en rangeant la conversation dans un dossier étranger au
sujet. `suggest_folders` réclame désormais l'identifiant **et** le nom lus sur la même
ligne de la consigne, et le serveur écarte la ligne dont les deux ne se correspondent pas.
La charge utile persistée, elle, ne bouge pas : les cartes déjà en base restent lisibles.
La consigne demande en outre de ne retenir que les dossiers dont la conversation traite
réellement — la règle du §5.2 vaut toujours (une conversation relève de plusieurs dossiers),
mais le voisinage thématique n'en est pas un.

**L'attente dit combien de temps elle dure.** La roue d'attente est remplacée par
« <assistant> réfléchit… 4 s », le compteur montant tant qu'aucun jeton n'est arrivé — le
repère qu'affichent ChatGPT et Claude (§4.2). Côté serveur, les lectures qui précèdent
l'appel au modèle (fil, profil, propositions, arborescence, agenda) partent désormais
ensemble : deux allers-retours de base en moins avant le premier mot.

**La carte de réponses proposées se voit.** Elle reste au-dessus de la saisie, là où
ChatGPT, Claude et Perplexity posent les leurs (§4.2), mais porte la couleur d'accent et
non le gris des bordures ordinaires : discrète, elle se lisait comme un pied d'écran et se
traversait sans être vue.

**L'échéance appartient à la liste, plus à ses lignes** (A.2, A.3). « Les courses avant
samedi » date la liste, pas le paquet de farine : `due_at` quitte `tasks` pour
`task_lists`, et `event_id` suit le même déplacement — le créneau posé dans l'agenda vaut
désormais pour la liste entière. La migration ne perd rien : chaque liste hérite de la
plus proche des échéances que portaient ses tâches. Conséquence en cascade — la semaine
pose des listes sur leurs jours plutôt que des tâches éparpillées, le calendrier compte
ce qu'il reste à faire dans les listes échues, et l'assistant date la liste qu'il propose
puis n'offre plus qu'un créneau par liste au lieu d'un par ligne.

**Les todolistes s'écrivent comme on écrit un texte** (§13.4.1). Chaque ligne est un
champ : Entrée ouvre la suivante, Retour arrière sur une ligne vide la referme,
Tabulation la range sous la précédente — le modèle de Things 3, de Todoist et de Notion
(§4.2). Deux niveaux, pas trois : `tasks.parent_id` et une règle tenue par le service,
une tâche qui a un parent ne peut pas en être un. La liste part au serveur en un appel
(`PUT /api/tasks/:id/items`) plutôt qu'un geste à la fois : insérer une ligne au milieu
décale toutes les suivantes, et une suite d'appels unitaires laisserait la liste
incohérente entre deux d'entre eux. Le mode « supprimer des éléments » disparaît, devenu
redondant avec Retour arrière.

**L'assistant sait compléter une liste, plus seulement en créer** (§12.1, A.2). Le défaut
était net à l'usage : « complète la liste » faisait reproposer indéfiniment une liste
homonyme, avec une ligne bouche-trou « À compléter ». Trois causes cumulées — aucun outil
ne permettait d'ajouter à une liste existante, la consigne système ne disait rien des
todolistes du fil ni de leur contenu, et le garde-fou anti-répétition ne couvrait que les
propositions _en attente_, pas celles déjà acceptées. `suggest_task_list_items` et la
nature de suggestion `add_task_list_items` répondent au premier point ; la consigne reçoit
désormais les listes nées de la conversation avec leur identifiant et leurs lignes ; et la
phrase anti-répétition mentionne l'accepté. L'outil est retiré du jeu quand le fil n'a
produit aucune liste — sans identifiant à recevoir, le modèle en inventerait un.

**Un `<button>` dans un `<button>` corrigé dans la grille mensuelle.** La cellule de jour
était pressable et portait des pastilles de rendez-vous pressables : HTML invalide, et
React l'avertissait à chaque rendu. Le sélecteur de jour passe en fond
(`StyleSheet.absoluteFill`, comme le fait déjà la grille horaire), le contenu inerte laisse
passer l'appui (`pointerEvents`), les pastilles restent des boutons. Aucun changement
d'usage. Le défaut préexistait à la refonte.

**Trois ajustements d'interface.** « Mes listes » passe devant « Semaine » — c'est la
lecture complète, la semaine n'en est qu'un filtre daté — et une loupe s'ouvre à
l'extrême droite, qui filtre listes et tâches sur ce qui est déjà chargé, sans aller au
serveur. L'icône de dossier qui coiffait une todoliste est remplacée par celle de la
barre latérale : une liste n'est pas un dossier. Dans le calendrier, un bouton
« + Tâches » ouvre une liste datée sur le jour affiché puis conduit à son éditeur —
plutôt que d'y reproduire une seconde saisie.

**Le choix du modèle passe à l'utilisateur** (§5.1). Cinq modèles sont proposés dans les
réglages — un par éditeur, chacun présenté par ce qu'il apporte plutôt que par ce qu'il
est : la page ne demande pas de savoir ce qu'est un modèle de langage pour en changer
(§13.4.4). Mistral porte la mention « hébergé en Europe », déduite de l'éditeur et non
écrite à la main, pour que la promesse affichée soit exactement celle que `/api/health`
calcule (§13.4.6).

Deux réserves sur la liste retenue. Sonar cherche sur le web et raisonne avant de répondre :
la première réponse tarde davantage, et rien ne garantit qu'il produise des appels d'outils —
un modèle qui n'en produit pas laisse la conversation utilisable mais l'assistant muet, plus
une seule proposition (§12.1). Et l'éligibilité au palier gratuit du Gateway n'a pas pu être
vérifiée : seuls les identifiants l'ont été, contre le catalogue que le SDK embarque.

La préférence vit sur le profil (`profiles.llm_model`), et `LLM_MODEL` devient le repli :
`null` n'est pas une absence de réglage mais la valeur « celui que le serveur a retenu »,
ce qui permet d'en changer par configuration sans réécrire les profils. Un modèle retiré du
catalogue est relu comme `null` plutôt que de rendre le profil illisible. Côté moteur, le
modèle voyage désormais sur la requête et non sur l'adaptateur — une instance par
utilisateur aurait reconstruit le port à chaque message — et l'éditeur remonté avec la
réponse est celui qui a réellement répondu, puisqu'il peut changer en cours de fil.

Rien n'est tenté sur un second moteur en cas de refus : un quota atteint reste un quota
atteint, et l'utilisateur en change dans ses réglages. La dette « aucun modèle de repli »
reste donc ouverte.

**Un dossier se glisse dans un autre**, à la souris, et sa branche entière le suit —
sous-dossiers, conversations et todolistes gardent leur rangement relatif. L'en-tête de
section « Dossiers » sert de zone racine : sans elle, le geste n'aurait su que ranger, jamais
ressortir. Rien de nouveau côté serveur, `PATCH /folders/:id` faisait déjà office de
déplacement, garde-fous d'acyclicité et de profondeur compris. Un seul défaut que le geste
exposait : deux dossiers homonymes sous le même parent ressortaient en 500 générique, ils
rendent maintenant un 409 qui dit ce qui s'est passé.

**Les rangées de la barre latérale portent un « … » au survol** (web), qui ouvre exactement
le menu du clic droit. Le clic droit reste le geste, mais rien n'indiquait qu'il existait.
Au doigt, où il n'y a pas de survol, l'appui long continue de tenir ce rôle et le bouton
n'est pas rendu. Au passage, la graisse des rangées non sélectionnées disparaît : le
`Button` de react-native-reusables publie `font-medium` par son contexte de texte, dont
toute rangée héritait — l'arborescence entière paraissait sélectionnée.

**La carte d'une todoliste se replie et se resserre.** Les rangées se touchaient à 8 pt
d'écart pour rien, la hauteur tactile de 44 pt les séparant déjà. Le crayon cède la place à
un « … » portant trois actions — modifier, supprimer des éléments, supprimer la liste — et
les corbeilles quittent les rangées : elles ne reviennent que le temps du mode suppression.
Cocher est le geste courant, supprimer l'exception, et les deux se touchaient du doigt. Un
chevron replie la liste, dépliée par défaut.

**Les todos se lisent et se filtrent par dossier.** Dans l'agenda du jour du calendrier,
elles sont groupées sous l'intitulé de leur dossier — une journée mêle le jardin et les
impôts, l'intitulé dit de quoi relève ce qui suit ; le groupe unique n'en porte pas, il ne
distinguerait rien. Dans l'onglet Todoliste, une rangée de boutons filtre par dossier, et
elle agit sur les deux vues d'un coup, la semaine n'étant qu'une autre lecture des mêmes
tâches. Seuls les dossiers portant au moins une liste sont proposés. Arriver depuis la barre
latérale sur une liste précise relâche le filtre : on a demandé celle-là.

**Le sélecteur de vue du calendrier porte un cinquième segment, « Todo »**, qui n'est pas
une période mais un passage vers l'onglet Todoliste — c'est là que l'œil cherche les autres
lectures du temps. Sur téléphone, la bascule défile plutôt que de déborder : cinq segments
et les trois commandes de navigation ne tiennent pas sur 375 pt, et c'est la navigation qui
doit rester entière.

**Toute l'interface passe en Arial.** Elle tournait jusqu'ici sur la police système, qui
diffère d'une plateforme à l'autre. Un jeton unique, appliqué en `style` et non en classe
utilitaire : la moitié des vues — menus contextuels, fenêtres, écrans d'authentification —
est rendue par `StyleSheet`, hors de portée de NativeWind. Le monospace du code reste
monospace. Sur Android, où Arial n'existe pas, le système retombe sur Roboto : écart assumé,
aucune police n'est embarquée dans le bundle.

Auparavant le 2 septembre : la conversation se reprend, se corrige
et se range au geste ; et l'assistant sait proposer une todoliste.

**Un message n'est plus figé.** Au survol, chaque message porte son ancienneté et ses
commandes, comme dans ChatGPT et Claude (§4.2) : copier, redemander une réponse, et — sur
sa propre parole — corriger le texte. Corriger rejoue le tour à partir de là et emporte ce
qui suivait, puisque cela répondait à un texte qui n'existe plus ; redemander une réponse la
remplace au lieu de la doubler. Deux routes s'ajoutent pour cela
(`PUT /conversations/:id/messages/:messageId` et `.../retry`), toutes deux en flux : la
génération est extraite du tour d'envoi et partagée par les trois gestes, plutôt que
recopiée trois fois.

**La bascule hors périmètre du canal permanent demande désormais son accord** (A.10). Le
serveur n'ouvre plus la conversation dédiée de lui-même : il pose une annonce générique — la
même à chaque fois, c'est elle qui porte le geste — et attend le bouton « Basculer ».
L'assistant propose, il n'exécute pas (§12.1) ; au passage, une bascule que l'utilisateur
laisse venir ne laisse plus derrière elle une conversation vide. Une fois validée, l'échange
sort du contexte du canal : la demande et son annonce cessent d'être relues à chaque tour,
faute de quoi le canal reviendrait sur un sujet dont il vient justement de se dessaisir.
Deux colonnes portent cela sur `messages`, pas une table de plus : la proposition naît et
meurt avec le message qui l'annonce.

**Une réponse choisie d'un appui se relit.** Sous une carte de questions, « Oui » seul ne
disait plus à quoi il répondait une fois le fil remonté : la bulle affiche maintenant la
question puis la réponse. Reconstitué à l'affichage, pas enregistré — c'est bien la réponse
seule que l'utilisateur a envoyée. Les réponses proposées s'éclairent par ailleurs au survol,
qu'aucun retour ne distinguait jusqu'ici d'une liste à puces.

**L'écran d'accueil ouvre sur une saisie** et non plus sur un bouton « Nouvelle
conversation » : le premier message suffit à créer le fil, et faire cliquer avant d'écrire
ajoutait un geste sans rien demander de plus (§13.4.1). La saisie est le composant du fil,
partagé.

**Le rangement se fait au geste dans la barre latérale.** Clic droit sur une conversation —
appui long au doigt — pour la renommer sur place, la ranger ou la supprimer ; et, à la
souris, glisser-déposer sur un dossier. Le dépôt pose la question plutôt que de trancher :
ajouter le dossier aux autres, ou n'y laisser que celui-là. Les deux sont légitimes — une
conversation appartient à plusieurs dossiers à la fois (§5.2, A.1) alors que le geste dit
« déplacer » dans tout explorateur de fichiers. Le glisser-déposer est web seulement : au
doigt, un glissement se confondrait avec le défilement de la barre, et le menu contextuel
couvre le même besoin. Le menu contextuel des dossiers et celui des conversations partagent
désormais une même coque dans `shared/ui`.

Auparavant le même jour : les premières suggestions de todolistes.

**L'assistant sait enfin proposer une todoliste (#13).** `suggest_task_list` était exposé au
modèle depuis le début, mais son appel partait en `console.warn` : le modèle était invité à
proposer des listes et aucune carte n'apparaissait. Le tuyau est raccordé de bout en bout —
l'appel devient une proposition en attente, l'acceptation crée les listes et leurs tâches.
L'exemple du jardin du §12.1 fonctionne : les achats et le travail à faire arrivent en deux
listes distinctes, jamais fusionnées.

Les listes héritent du dossier de la conversation quand elle en a un. C'est le §13.4.1 tenu à la
lettre : on ne demande jamais où ranger au moment de créer, mais le rangement que la conversation
exprime déjà vaut pour ce qui en sort (A.2).

**Le second temps du §12.1 est là aussi** — « puis proposer d'y associer des dates ». Accepter des
listes dont certaines tâches portent une échéance fait naître une seconde proposition, qui pose un
créneau par tâche datée. Elle est écrite par le serveur et non par le modèle : à ce stade il n'y a
plus rien à interpréter, et un second appel au moteur n'ajouterait qu'une latence et le risque
qu'il réponde autre chose qu'une question. La tâche est rattachée à son créneau
(`tasks.event_id`), sans quoi le calendrier montrerait deux fois la même échéance — la tâche
datée et l'événement posé pour elle.

Auparavant le même jour : le contexte remis au modèle, et la robustesse du tour de dialogue.

**Ce que le modèle ignorait.** La consigne système ne portait ni date, ni heure, ni fuseau :
le modèle datait au jugé une échéance déduite de « lundi prochain », alors même que le canal
annonce comme premier sujet ce qui est important _aujourd'hui_. Elle porte désormais l'instant
du tour dans le fuseau du profil, le nom sous lequel s'adresser à l'utilisateur, et un cadre de
rédaction — la même réponse se lit sur un téléphone.

**Le canal savait promettre les rappels, pas les tenir.** Il reçoit maintenant l'agenda des
sept prochains jours, lu par `CalendarService` : « qu'est-ce que j'ai cette semaine ? » ne peut
plus produire qu'une invention. Choix assumé du contexte injecté plutôt que d'outils de lecture
— ces derniers imposeraient une boucle outil → résultat → second appel, donc une évolution du
port `LlmProvider`, hors du périmètre du sprint. Limite consignée : les séries récurrentes n'y
figurent qu'à leur première occurrence, faute d'expansion (A.11) ; la consigne le dit au modèle
plutôt que de le lui laisser deviner.

Il reçoit aussi les dossiers déjà créés. Il proposait jusqu'ici « je te crée un dossier Jardin ? »
alors que Jardin existait : le service ne le dupliquait pas, mais la phrase affichée était
fausse, ce que le §12.1 interdit précisément.

**Les propositions déjà faites** sur un fil, et leur sort, sont rappelées au modèle. Sans elles,
il reformulait au tour suivant une proposition que l'utilisateur venait d'écarter — l'inverse du
« suggestif et non intrusif ». Le garde-fou « une proposition en attente retire l'outil du jeu »
vaut désormais aussi pour le canal. Et un identifiant de dossier inventé n'emporte plus tout le
rangement : la ligne fautive est écartée, comme l'acceptation savait déjà le faire.

**Le tour de dialogue côté client** cesse d'être sans recours. Le bouton d'envoi devient un
bouton d'arrêt pendant la génération — l'`AbortSignal` était plombé de bout en bout depuis le
début, il n'était simplement pas branché ; rien n'est perdu, le serveur conserve le texte déjà
produit. Un message qui n'a pas atteint le serveur est rendu au champ de saisie au lieu de
disparaître avec l'erreur (et seulement celui-là : après enregistrement, le renvoyer le
dupliquerait). Une réponse tronquée ne se présente plus comme une réponse complète : le flux se
conclut par `done`, son absence après du texte est signalée. Enfin, un 401 passager n'éjecte
plus vers l'écran de connexion — la session est renouvelée et la requête rejouée une fois — et
le renouvellement automatique reprend au retour au premier plan, comme la documentation Supabase
React Native le demande.

Auparavant le même jour : ossature commune des écrans.

Conversation, canal permanent, todoliste et calendrier partagent désormais le même
`ScreenShell` : un bandeau de tête de hauteur fixe, pleine largeur, titre à gauche et
commande à droite, puis une colonne centrée à 80 % de la largeur disponible — c'est elle
qui défile, le bandeau reste en place. La colonne est plafonnée à 900 pt là où on lit du
texte et à 1100 pt là où on lit une grille : au-delà, l'œil perd sa ligne au retour ;
en deçà du point de rupture, elle prend toute la largeur moins 16 pt de marge. Le fil de
conversation garde son propre défilement — une `FlatList` dans un `ScrollView` perdrait sa
virtualisation — mais suit la même colonne, exportée par le shell.

Auparavant le même jour : issue #10 : les todolistes.

Le module `domain/task` et `/api/tasks` ouvrent les tables `task_lists` / `tasks`,
restées sans route jusqu'ici : une seule lecture rend **toutes les listes avec leurs
tâches**, et la ressource est la liste, les tâches vivant sous elle en `/items`. Deux
règles vivent dans le service et sont testées : cocher horodate la complétion et décocher
l'efface, une tâche ajoutée prend la position suivant celles déjà prises.

L'onglet **TODOLISTE** offre deux lectures de la même donnée. La **semaine** montre les
tâches datées, un bloc par jour découpé en moments — MATIN, APRÈM, SOIRÉE, SOIR, comme la
maquette. Le moment est déduit de l'heure de l'échéance plutôt que stocké : demander « à
quel moment ? » en plus de « quand ? » aurait ajouté une question à chaque saisie. Une date
sans heure vaut « dans la journée ». **Mes listes** montre tout, y compris ce qui n'a pas
d'échéance — une liste d'achats n'en a jamais, et la cantonner à la semaine la rendrait
introuvable. Les deux vues se partagent un seul chargement : basculer ne redemande rien.

La capture ne réclame qu'un titre, tapé au bas d'une liste (§13.4.1) ; la date, les notes
et le dossier se posent ensuite. Une todoliste se lit aussi **dans son dossier thématique**,
sous ses conversations dans la barre latérale, et le menu contextuel d'un dossier permet
d'en créer une déjà rangée (A.2).

Enfin, une journée chargée de tâches **se voit depuis le calendrier** : compte dans la
cellule du mois, bandeau de titres au-dessus de la grille jour et semaine, et liste sous
les rendez-vous du jour sélectionné. Seul ce qui reste à faire compte — une journée
entièrement cochée cesse de se signaler. Les tâches y sont en lecture seule : on les coche
dans l'onglet Todoliste, qui reste leur écran.

Deux remontées dans `shared/lib` au passage, l'arithmétique de dates (`dates.ts`) et la
lecture des dates tapées (`date-input.ts`) : le calendrier et la todoliste s'appuient
désormais sur les mêmes semaines, les mêmes libellés et les mêmes formats de saisie.

Auparavant le même jour : questions à réponses proposées, et couleur
des interrupteurs.

L'assistant peut désormais **poser une question avec quelques réponses à choisir** :
l'outil `ask_question` attache les réponses au message qui porte la question (colonne
`messages.choices`), et le fil les rend au-dessus de la saisie, numérotées, avec « Autre
chose » qui rend la main au clavier et « Passer » qui referme. Réservé aux questions dont
quelques réponses couvrent l'essentiel des cas : la consigne système écarte explicitement
les questions ouvertes, où souffler quatre réponses priverait l'utilisateur de la sienne.
C'est d'abord l'accueil (§6.3) qui en profite.

⚠️ La migration `20260902160000_message_choices.sql` doit être appliquée
(`npx supabase db push` puis `npm run db:types`) **avant** de déployer : sans la colonne,
la lecture des messages échoue.

Les interrupteurs des réglages prennent la couleur de l'assistant (bouton) sur son aplat
atténué (rail) : sans `thumbColor`, React Native posait son vert par défaut, étranger à la
palette et à la couleur choisie (§4.5). Même correction sur l'interrupteur « journée
entière » du calendrier.

Auparavant le même jour : corrections après relecture : calendrier,
canal permanent, bannière et historique des propositions.

Le calendrier passe à **quatre vues — jour, semaine, mois (par défaut) et année**, la
bascule au centre de la barre d'outils comme dans les trois références du §4.2. La vue jour
est la grille horaire à une colonne, la vue année douze vignettes où un jour occupé est mis
en avant et où un appui ouvre le mois. La vue mois n'affiche plus six semaines fixes mais
seulement celles qui touchent le mois affiché : une semaine entièrement dans le mois voisin
n'apprenait rien et faisait croire à une erreur de navigation. Le défilement est celui de la
page et non plus celui de la grille — c'est ce décalage qui désalignait les colonnes de la
vue semaine de leurs en-têtes, la barre de défilement étant prise sur leur largeur ; les
deux vues horaires s'ouvrent toujours sur le matin, en cadrant la page.

**Canal permanent** : le bandeau de tête est désormais celui des conversations classiques,
partagé et non recopié — les deux avaient divergé de hauteur et de taille de titre. Le
message d'accueil est posé dès qu'un accueil reste à faire et que le fil est vide, et non
plus seulement à la création du canal : un canal ouvert avant que l'accueil n'existe restait
muet alors que l'écran annonçait des questions.

**Bannière** : « <nom>, ton assistant perso » ouvre le canal permanent. La fenêtre de
recherche s'élargit à 780 pt et ses filtres de période passent à la ligne au lieu de défiler
latéralement — un raccourci sorti du cadre ne se devine pas.

**Historique des propositions** : `GET /assistant/suggestions` rend aussi celles qui ont été
tranchées, et le fil les replace à leur date sous forme d'une ligne « Dossiers créés — … »
ou « Proposition ignorée ». Sans elle, des dossiers apparaissaient dans la barre latérale
sans que rien dans la conversation n'explique d'où ils venaient.

Auparavant le même jour : issue #9 : le calendrier, vues mois et semaine.
Le module `domain/calendar` et `/api/calendar` ouvrent la table `calendar_events`, restée
sans route jusqu'ici : lecture sur une fenêtre bornée par l'appelant, création, modification
et suppression. Les deux vues n'appellent pas deux routes différentes — elles demandent deux
fenêtres à la même, ce qui fait revenir du cache un mois déjà consulté.

La vue mois reprend la grille de la maquette web (six semaines fixes, débords atténués sur
les mois voisins). La vue semaine est une grille horaire à sept colonnes, forme commune au
Calendrier iOS, à Google Calendar et à Fantastical (§4.2) : les rendez-vous simultanés se
partagent la largeur du jour au lieu de se masquer, la journée entière sort de l'échelle
dans un bandeau, et un appui sur un créneau libre ouvre la création à l'heure visée. Sur
téléphone, la cellule du mois ne porte que des pastilles et le détail passe dans la liste
du jour sélectionné, comme le font ces mêmes références à cette largeur.

Non traité et consigné : l'**expansion des séries récurrentes**. Une ligne portant une
`rrule` n'apparaît qu'à la date de son premier créneau — déployer les occurrences et poser
les rappels relève d'A.11, qui est le point où les deux se tiennent.

Auparavant le même jour : issues #12 et #14 : le paramétrage complet
et l'accueil conversationnel.

**#12 est close.** La page Réglages porte désormais le nom de l'assistant, sa couleur et
les cinq interrupteurs du périmètre (A.10), qui se branchent sur la règle serveur posée par
#8. Le nom choisi se propage partout — bannière, barre latérale, titre du canal — et
jusque dans la consigne système : sans cela, l'assistant aurait continué de se présenter
comme Jean-Claude. La couleur alimente `buildPalette`, donc aussi bien les `StyleSheet`
que les classes NativeWind. Elle se choisit parmi huit pastilles et non dans un sélecteur
libre : la teinte est posée sur des aplats clairs **et** sombres, et une couleur prise au
hasard y perd son contraste. Chaque pastille montre pour cette raison les deux rendus.

Cinq interrupteurs et non les trois de la maquette : le serveur applique déjà les cinq
capacités, et en cacher deux aurait laissé l'assistant proposer des todolistes et des
créneaux sans moyen de l'en empêcher.

**#14 : l'accueil se déroule dans le canal permanent**, pas dans un écran dédié. Le
compte qui vient d'être créé y est redirigé et y trouve une question plutôt qu'un fil
vide ; l'assistant mène trois ou quatre échanges ouverts, puis appelle `finish_onboarding`,
qui écrit ce qu'il a retenu dans `profiles.memory` et horodate l'accueil. Cette mémoire est
ensuite rappelée au modèle à chaque tour, dans les deux registres de conversation. Le
bornage du canal est suspendu le temps de l'accueil : appliqué, il aurait ouvert une
conversation dédiée au premier projet évoqué, alors qu'on cherche justement à en entendre
parler. Un lien « Passer » clôt l'étape sans rien retenir.

L'amorce proactive demandée par l'issue tombe d'elle-même : `suggest_project_folders` reste
exposé pendant l'accueil, donc un projet mentionné devient une proposition de dossiers à
valider d'un geste (§12.1).

Reste ouvert sur #14 : le **vocal**. Aucune brique STT n'existe encore dans l'application —
le point est traité par l'issue #25, et `inputMode` est déjà au contrat pour l'accueillir.

Auparavant le 2 septembre : issue #11 : la recherche par filtres (A.6).
Le bouton de recherche cherche désormais **dans le contenu des messages** et plus seulement
dans les titres, côté serveur, via les index plein texte français — un fil se retrouve sans
qu'on se rappelle comment il s'appelait, et le passage trouvé est affiché sous le titre.
S'y ajoutent les filtres attendus par A.6 : six raccourcis de période, une plage de dates
saisie, un ou plusieurs dossiers, et l'inclusion des conversations archivées. Les périodes
sont résolues côté serveur dans le fuseau du profil : « le mois dernier » ne peut pas se
calculer sur quatre plateformes sans risquer quatre résultats. Une migration remplace la
configuration de recherche `french` par `french_unaccent`, sans quoi « sante » ne trouvait
pas « santé ».

Le même jour : issue #8 terminée, le périmètre du mode assistant (A.10) devient une règle
appliquée par le serveur. Chaque capacité de `assistant_scope` — détection de todolistes,
planification, aide au rangement, suggestions de structure — commande l'outil
correspondant : coupée, l'outil n'entre plus dans le jeu remis au modèle, la consigne cesse
de le réclamer, et un appel qui arriverait malgré tout est écarté avant de devenir une
proposition. Deux capacités échappent au réglage et c'est volontaire : nommer une
conversation, et basculer une demande hors périmètre vers une conversation classique —
désactiver la seconde reviendrait à supprimer A.10.

Le réglage vit donc côté serveur avant d'exister dans l'interface : les interrupteurs de
la page Réglages restent à l'issue #12, qui n'aura qu'à les brancher sur une règle déjà
en vigueur sur les quatre plateformes.

Non traité ici, et consigné : les **rappels du matin**. La capacité `morningReminders`
existe et se lit, mais aucun planificateur n'existe dans le projet. Faire proposer par
l'assistant un rappel qu'on ne saurait pas délivrer contredirait le §12.1 — la mise en
œuvre relève des issues #26 et #20.

Auparavant le 1er septembre : issue #8, les appels d'outils du modèle
deviennent des propositions en attente (`feature/assistant`) au lieu d'être perdus, et le
§12.1 est appliqué de bout en bout pour la première fois. Depuis le canal permanent,
Jean-Claude propose une arborescence de dossiers que l'utilisateur crée d'un geste ; une
demande étrangère à son périmètre ouvre une conversation classique où la question est
reposée ; et une conversation sans dossier se nomme à partir de son contenu (§5.2) puis
propose où se ranger (A.1).

Plus tôt le 1er septembre : la page Réglages basique (issue #12,
partielle). L'utilisateur voit son adresse e-mail (non modifiable), change son pseudo et
son thème (clair / sombre / système) ; le modèle IA y figure, affiché mais désactivé.
Côté serveur, cela ouvre le module `domain/user` et `/api/me` — jusqu'ici la table
`profiles` existait sans qu'aucune route n'y donne accès. Aucune migration : les colonnes
`display_name` et `theme` étaient déjà là. Le pseudo enregistré remplace partout le nom
dérivé de l'adresse e-mail. Restaient alors ouverts dans #12 : nom et couleur de
l'assistant, périmètre du mode assistant (A.10) — clos le 2 septembre.

Le même jour, avant cela : issues #5 et #7 terminées. #5 était déjà
couverte par le socle (table de liaison `conversation_folders`, colonne `source`, garde-fou
de profondeur) : vérifiée point par point puis clôturée. #7 rend les dossiers manipulables :
création, renommage et suppression, sous-dossiers visibles dans la barre latérale, et
rangement d'une conversation dans **plusieurs** dossiers à la fois (A.1).

Dans la foulée, la profondeur d'arborescence passe de 2 à **5 niveaux** — écart assumé au
§3 Phase A, à valider avec Yann. Conséquence non évidente : à 2 niveaux aucune boucle
n'était formable, à 5 un déplacement peut ranger un dossier sous l'un de ses propres
sous-dossiers. Le garde-fou de profondeur vérifie donc désormais aussi l'acyclicité, en
base comme dans le service.

Avant cela, le 31 août : issues #3 et #4 — abstraction IA via Vercel AI Gateway, fil de
conversation en flux, timeouts et quotas. API migrée de NestJS vers Hono en vue du
déploiement Vercel : périmètre fonctionnel inchangé, démarrage ramené de 2,4 s à 0,7 s.

---

## Exigences transverses

| Réf.         | Exigence                                                | Statut | Note                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------ | ------------------------------------------------------- | :----: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| §5.1         | Moteur IA Claude en V1                                  |   ✅   | Défaut serveur ramené à `mistral/mistral-medium-3.5` (8 sept.), puis à `mistral/ministral-14b` (28 sept.) : `anthropic/claude-opus-5`, hors catalogue utilisateur, laissait le sélecteur des réglages sans rien coché tant que rien n'était choisi. Claude reste joignable via `LLM_MODEL`, hors défaut                                                                                   |
| §5.1         | Abstraction multi-modèle                                |   ✅   | Port `LlmProvider` + Vercel AI Gateway. **Changer de modèle = changer `LLM_MODEL`**, zéro ligne de code                                                                                                                                                                                                                                                                                   |
| §5.1         | Timeouts, quotas et erreurs                             |   ✅   | Timeout de 60 s (15 s au premier jeton en flux) ; 429 et 402 distingués d'une panne, testés                                                                                                                                                                                                                                                                                               |
| §5.1         | Choix du modèle par l'utilisateur                       |   ✅   | Catalogue de trois modèles dans `@jc/domain`, choisi dans les réglages et porté par `profiles.llm_model`. `LLM_MODEL` devient le repli, servi tant que rien n'est choisi                                                                                                                                                                                                                  |
| §5.1         | Indication « souverain » ou non                         |   ✅   | `isSovereign` déduit de l'éditeur du modèle, exposé par `/api/health`                                                                                                                                                                                                                                                                                                                     |
| §5.2         | Relation conversation ↔ dossiers plusieurs-à-plusieurs  |   ✅   | Table `conversation_folders`                                                                                                                                                                                                                                                                                                                                                              |
| §5.3         | API commune web + mobile                                |   ✅   | REST sur Hono, arbitrage consigné dans `docs/ARCHITECTURE.md` ; client `@jc/api-client` partagé, l'app ne touche jamais la base directement                                                                                                                                                                                                                                               |
| §4.1         | Design responsive, priorité mobile                      |   🟡   | Fil de conversation borné en largeur, cibles tactiles 44 pt, thèmes clair et sombre — ce dernier désormais choisi par l'utilisateur. Réponses du modèle rendues en Markdown (titres, listes, tableaux, liens) ; barre latérale redimensionnable au geste ; calendrier divergent par point de rupture, pastilles et liste du jour en `compact`, barre d'outils sur deux lignes sous 768 pt |
| §4.4         | React Native                                            |   ✅   | Expo SDK 57, Expo Router, React 19                                                                                                                                                                                                                                                                                                                                                        |
| §8           | Postgres portable, migration UE possible                |   ✅   | Aucune extension propriétaire                                                                                                                                                                                                                                                                                                                                                             |
| §8 / §13.4.6 | Droit à l'effacement — suppression de son propre compte |   ✅   | `DELETE /api/me`, confirmation dans les réglages. `admin.auth.admin.deleteUser` sur `auth.users` ; la cascade SQL déjà en place efface profil, dossiers, conversations, messages, todolistes, calendrier, suggestions et feedback. Immédiat, sans délai de grâce                                                                                                                          |
| §8           | **Créer le projet Supabase en région UE**               |   ⬜   | **À faire avant tout remplissage de données**                                                                                                                                                                                                                                                                                                                                             |
| §10          | Repo structuré et documenté                             |   ✅   | `README.md`, `docs/ARCHITECTURE.md`, ce fichier                                                                                                                                                                                                                                                                                                                                           |

---

## Authentification (§6)

| Réf.        | Point                                            | Statut | Note                                                                                                                                                                                                                                                                                  |
| ----------- | ------------------------------------------------ | :----: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| §6.1        | E-mail + code à usage unique                     |   ✅   | Parcours complet : envoi, saisie, vérification automatique, renvoi avec délai d'attente, erreurs traduites. Gabarit d'e-mail forcé sur `{{ .Token }}`                                                                                                                                 |
| §6.1        | Règles de validation partagées                   |   ✅   | `packages/domain/src/auth/auth.schema.ts`, 14 tests. Plus aucune règle de saisie dans l'écran                                                                                                                                                                                         |
| §6.1        | Gabarit d'e-mail à pousser sur le projet hébergé |   ⬜   | `npx supabase config push` — **tant que ce n'est pas fait, le projet hébergé envoie un lien et non un code**                                                                                                                                                                          |
| §6.2        | 2FA par SMS                                      |   ⬜   | Étape 2. Si non fait dans le sprint → priorité immédiate du backlog restant                                                                                                                                                                                                           |
| §6.3 / A.13 | Onboarding conversationnel                       |   🟡   | Accueil mené dans le canal permanent au premier accès : questions ouvertes ou à réponses proposées (`ask_question`), mémoire écrite par `finish_onboarding`, lien « Passer ». Vocal compris, même `Composer` que le reste (#25) ; reste à arbitrer le service de dictée avec Antonin. |

---

## Annexe A — backlog fonctionnel

| Réf. | Point                                                 | Statut | Note                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ---- | ----------------------------------------------------- | :----: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A.0  | Regroupement Perso / Pro                              |   🔵   | Colonne `category` posée, non exploitée — volontaire (option à activer plus tard)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| A.1  | Conversations multi-dossiers, rangement matriciel     |   ✅   | Schéma, `PUT /conversations/:id/folders`, rangement manuel par cases à cocher multiples, glisser-déposer d'une conversation sur un dossier (ajouter ou déplacer, au choix) **et d'un dossier dans un autre**, et proposition de rangement par l'assistant pour un fil non classé                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| A.2  | Conversion conversation → todoliste                   |   ✅   | `domain/task` et `/api/tasks` écrits : listes et tâches se créent, se cochent, se datent et se rangent. Onglet Mes listes (une seule lecture, filtrable par dossier, cherchable à la loupe ; la lecture par semaine vit désormais dans le calendrier, vue Todo — mois complet), todolistes visibles dans leur dossier, cartes repliables portant leurs actions dans un menu. Le contenu s'édite comme un texte — une ligne par tâche, deux niveaux d'indentation, réécrit en un appel. L'ordre des lignes se change en les glissant (web ; une tâche emporte ses sous-tâches). La vue Todo du calendrier édite de la même façon, sous les bandeaux matin, après-midi et soir. Listes groupées par dossier dans l'agenda du calendrier, où « + Tâches » en ouvre une sur le jour affiché. L'assistant propose les listes de lui-même et les crée d'un geste, rangées dans le dossier de la conversation ; l'utilisateur peut aussi la demander (menu contextuel ou message tapé) et corriger les tâches extraites avant validation (#17) |
| A.3  | Détection de tâches datées                            |   ✅   | `dueAt` se saisit et se lit de bout en bout — semaine, calendrier — et se déduit de la conversation. L'échéance porte sur la **liste**, et une tâche peut en outre porter son propre jour (`due_on`, 28 septembre) : le modèle date la liste ou chacune de ses lignes, puis une seconde proposition bloque un créneau d'agenda par liste datée, avec une durée par défaut plutôt que sans fin. Le calcul de date relative du modèle est doublé d'un filet de sécurité déterministe sur les tournures les plus sujettes à erreur — jours de semaine, demain/après-demain, dans N jours/semaines, week-end (#18)                                                                                                                                                                                                                                   |
| A.4  | Sous-dossiers automatiques de projet                  |   🟡   | L'assistant propose une arborescence (`suggest_project_folders`), l'utilisateur la crée d'un geste — consigne de détection reprise, avec un critère explicite (#19). Une todoliste acceptée rejoint son sous-dossier typé (ACHAT, TODO) quand il existe, au lieu du dossier de projet. Restent PRENDRE RDV — `calendar_events` ne porte aucun dossier — et IDÉE, faute de concept de note dans le produit                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| A.5  | Gestion multi-dimensionnelle d'un projet              |   ⬜   | Phase C ou au-delà                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| A.6  | Recherche avancée par filtres                         |   ✅   | `feature/search` et `GET /api/search` : mot-clé plein texte sur les titres **et** le contenu des messages, filtres par dossiers, par période (6 raccourcis) ou par dates saisies, conversations archivées incluses au choix                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| A.7  | Adaptation à la logique de rangement de l'utilisateur |   🔵   | Colonne `source` désormais réellement alimentée par les rangements acceptés — la matière première est capturée, rien ne l'exploite encore                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| A.8  | Assistant proactif                                    |   🟡   | `feature/assistant` écrit : les appels d'outils deviennent des propositions acceptées ou ignorées d'un geste, dont le fil garde la trace une fois tranchées — et que le modèle relit au tour suivant, pour ne reproposer ni ce qui a été écarté ni ce qui a été accepté. Natures branchées : dossiers de projet, rangement, todolistes, complétion **et modification** d'une todoliste existante (cocher, renommer), créneaux, échéance, rendez-vous récurrent (`suggest_recurring_event` → `create_recurring_event`), **plusieurs rendez-vous ponctuels en un seul geste** (`suggest_events` → `create_events`). Reste l'expansion des occurrences (A.11)                                                                                                                                                                                       |
| A.9  | Multi-plateforme                                      |   🟡   | Web / iOS / Android depuis un codebase, fil de conversation en flux compris. Desktop (Tauri) en Phase C                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| A.10 | Bornage du mode assistant                             |   ✅   | Canal unique, jeu d'outils propre au canal, bascule hors périmètre proposée puis validée par l'utilisateur (et retirée du contexte une fois faite), et périmètre `assistant_scope` appliqué côté serveur. Interrupteurs des cinq capacités dans la page Réglages. Le canal reçoit l'agenda des 7 jours et les dossiers existants — il peut enfin répondre sur le premier de ses trois sujets ; délivrance des rappels → #26                                                                                                                                                                                                                                                                                                                                                                                                                      |
| A.11 | Rendez-vous récurrents + alerte                       |   🔵   | `domain/calendar` et les quatre vues écrits : `rrule` et `reminder_minutes_before` se saisissent et se stockent. Restent l'expansion des occurrences et la délivrance des rappels                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| A.12 | Interaction vocale bout en bout                       |   🟡   | Réponses lues à voix haute avec une voix du serveur (Mistral Voxtral « Marie », web et français, par morceaux dès la première phrase, voix du système en filet et sur mobile), parole à l'ouverture, fenêtre animée « Assistant vocal » ; dictée d'un message sur `expo-speech-recognition` (natif). Reste : choix du service de dictée (Antonin), voix d'homme, voix serveur sur téléphone, plafond de coût, réconcilier la règle « pas d'écran vocal séparé » avec la fenêtre animée. |
| A.13 | Onboarding conversationnel                            |   🟡   | Voir §6.3 — fait en texte et en vocal, le même `Composer` que le reste de la conversation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

---

## Déploiement stores (§7)

| Point                                        | Statut | Note                                                    |
| -------------------------------------------- | :----: | ------------------------------------------------------- |
| Identifiants de bundle réservés              |   ✅   | `fr.prodeef.jeanclaude` (iOS + Android) dans `app.json` |
| Permissions micro déclarées                  |   ✅   | `NSMicrophoneUsageDescription`, `RECORD_AUDIO`          |
| Compte Apple Developer                       |   ⬜   | À voir avec Nicolas                                     |
| Compte Google Play Console                   |   ⬜   | À voir avec Nicolas                                     |
| Fiches store (icônes, captures, description) |   ⬜   | Phase C                                                 |
| Politique de confidentialité                 |   ⬜   | **Obligatoire** — données de santé et administratives   |
| Processus de review documenté                |   ⬜   | Phase C                                                 |

---

## Points à arbitrer

| Sujet                                             | Réf.    | Interlocuteur                                                                                                                                                                                                        |
| ------------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Région d'hébergement Supabase (UE recommandé)     | §8      | Antonin                                                                                                                                                                                                              |
| Service de reconnaissance vocale (natif ou tiers) | §12.3   | Antonin — choix provisoire du natif en attendant, budget / latence à trancher                                                                                                                                        |
| Date réelle du rendez-vous de cadrage             | §0      | Yann — le document signale l'incohérence du « 31 septembre »                                                                                                                                                         |
| **Profondeur d'arborescence portée de 2 à 5**     | §3      | Yann — écart assumé au cahier des charges, à valider                                                                                                                                                                 |
| Jeu d'icônes de la navigation                     | §4.2    | — lucide-react-native en place (défaut react-native-reusables)                                                                                                                                                       |
| Distinguer dossier et « projet »                  | A.4/A.5 | Yann — un projet gagnerait à être un format de dossier à part, avec mémoire globale et structure propre, plutôt qu'un dossier ordinaire portant des sous-dossiers typés. Piste soulevée pendant #19, non implémentée |
| Instructions par dossier (retour de Nicolas, 01)  | A.1/A.4 | Yann — contexte de projet remis au modèle, cumulé sur les dossiers d'une conversation. Non implémenté, voir l'entrée du 28 septembre                                                                                 |
| Aperçu calendrier / listes en conversation (07)   | A.2/A.3 | Yann — panneau latéral pendant une proposition, écran large seulement. Non implémenté                                                                                                                                |
| Glisser-déposer des tâches au calendrier (09)     | A.3     | Yann — changer le jour d'une liste ou d'une tâche au geste, web d'abord. Non implémenté                                                                                                                              |
| **Espaces d'équipe et discussions de groupe**     | §1      | Yann — hors cahier des charges (V1 mono-utilisateur), à valider avant le lot 2. Spécification et questions ouvertes dans `docs/COLLABORATION.md`                                                                     |
| Retrait du bouton « Signaler un problème »        | A.10    | Clarisse — le canal permanent recueille désormais bugs, idées et réclamations ; le bouton et la fenêtre d'avis restent en attendant la décision                                                                      |

## Points nécessitant un A/B testing humain (§4.3)

| Sujet                                      | Ce qui a été tranché, faute de mieux                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Actions d'un dossier et d'une conversation | Les deux chemins cohabitent : menu contextuel au clic droit (appui long au doigt) **et** bouton « … » au survol sur web, ouvrant le même menu. Les applications de référence ne convergent pas — ChatGPT et Claude posent un menu au survol, Notion et Apple Notes un menu contextuel (§4.2 non concluant) — mais ni le survol ni le clic droit n'existant au doigt, il fallait de toute façon les deux                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Lisibilité de la barre au 5e niveau        | Chaque niveau ajoute un retrait et un filet vertical. Au 5e, la barre est très entamée à gauche et les libellés se tronquent. L'aplatissement a été écarté — il perdrait la filiation — mais le point demande à être vu avec un vrai volume de dossiers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Présentation de la navigation              | Tranché : seule la variante latérale (modèle Claude) est conservée. Classique (bannière en haut) et Accueil (onglets + page journée) ont été retirées, ainsi que le sélecteur dans les réglages. |
| Créer une conversation dans un espace      | Tranché : rangée « Nouvelle conversation » dans la section de l'espace, avant ses dossiers. |

## Dette technique connue

| Point                                                    | Détail                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rappels du matin non délivrés                            | La capacité `morningReminders` est réglable et lue, mais aucun planificateur n'existe : l'assistant ne peut rien proposer qu'on saurait délivrer (→ #26)                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| RDV de projet non rattaché à PRENDRE RDV                 | `calendar_events` ne porte aucun `folder_id`, contrairement à `task_lists` : un rendez-vous créé depuis un projet ne peut pas rejoindre son sous-dossier typé comme le font déjà les todolistes vers ACHAT et TODO (A.4). Demanderait une migration, écartée pour l'itération de #19                                                                                                                                                                                                                                                                                                                                             |
| Sauvegarde de liste en écrasement                        | `PUT /tasks/:id/items` réécrit la liste entière depuis ce que l'éditeur tient. Deux appareils ouverts sur la même liste se recouvrent donc l'un l'autre — le dernier à écrire gagne. Sans effet à un seul utilisateur, à revoir si l'édition partagée arrive                                                                                                                                                                                                                                                                                                                                                                     |
| Séries récurrentes non déployées                         | Une `rrule` se saisit et se stocke, mais les occurrences ne sont pas calculées : l'événement n'apparaît qu'à son premier créneau. La dépendance `rrule` est déjà au `package.json` de l'API (A.11)                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Node ≥ 22.12 requis                                      | Le SDK `ai` est ESM-only et l'API compile en CommonJS : `require(esm)` n'est natif qu'à partir de Node 22.12. `engines` a été relevé en conséquence                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Aucun modèle de repli                                    | `llm-error.ts` distingue proprement 429 et 402, mais il n'y a qu'un `LLM_MODEL` : un quota atteint tue le tour au lieu de basculer sur un second moteur                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Historique ouvert par un tour assistant                  | Le canal commence par le message d'accueil, donc l'historique remis au modèle débute par un tour `assistant`. Toléré ou refusé selon le moteur routé par le Gateway — à couvrir avant de changer `LLM_MODEL`                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Rattrapage de réponse au prix d'un tour                  | Un modèle qui s'en tient à son appel d'outil déclenche un second appel : la réponse arrive, mais l'attente double. La consigne cherche à rendre ce cas rare — reste à mesurer sa fréquence par moteur                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `suggest_events` parfois incomplet sur plusieurs rdv     | Signalé en usage réel : un message citant plusieurs rendez-vous ponctuels distincts peut ne produire qu'une entrée dans `events` au lieu d'une par rendez-vous, malgré la consigne « un seul appel, une entrée par rendez-vous ». La chaîne outil → suggestion → acceptation gère déjà un tableau de 1 à 8 (testé), donc la perte se joue au moment où le modèle construit l'appel. Consigne renforcée le 10 septembre (comptage explicite + exemple à deux rendez-vous dans `buildSystemPrompt`), sans garantie de correction totale — dépend du moteur routé par le Gateway. À surveiller par moteur, comme la ligne ci-dessus |
| `listPending` sans appelant                              | `ConversationService` lit `listForConversation` et en déduit les propositions en attente. La méthode du Repository n'a plus d'appelant : à retirer, ou à consommer là où la déduction se fait                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| État visuel de la notation par message                   | Le pouce sélectionné n'est pas restauré après un rechargement : la notation n'est pas renvoyée avec les messages aujourd'hui. La donnée est bien persistée (`message_ratings`), seul l'indicateur visuel est local à la session                                                                                                                                                                                                                                                                                                                                                                                                  |
| Pagination des dossiers absente, décision assumée        | `GET /api/folders` rend toujours l'arborescence complète, contrairement aux tâches et aux conversations. `FolderService.getTree()` doit de toute façon recharger tous les dossiers en mémoire pour vérifier profondeur et acyclicité, y compris à l'écriture (`create`/`update`) : paginer la réponse réduirait la taille du JSON renvoyé, pas la charge réelle du serveur, pour un coût de développement réel (reprendre l'agrégation des compteurs par dossier). Aucun compte n'approche aujourd'hui un volume de dossiers qui le justifie — à revisiter si un vrai volume apparaît                                            |
| Compteur de non-lu sur-compte après édition ou reprise   | `unread_count` est incrémenté par trigger à l'insertion d'un message assistant, jamais décrémenté à la suppression. Une correction de message ou une reprise de tour supprime des messages déjà comptés puis en insère de nouveaux : le compteur peut monter sans qu'aucun message ne reste réellement non lu. Sans conséquence observée — ces deux gestes supposent la conversation déjà ouverte, et `markRead` la remet à zéro dans le même geste                                                                                                                                                                              |
| `--experimental-vm-modules` requis pour `npm test` (API) | `unpdf` charge son moteur PDF.js par un `import()` dynamique interne, y compris depuis son propre build CommonJS — sans ce flag Node, Jest échoue avec `ERR_VM_DYNAMIC_IMPORT_CALLBACK_MISSING_FLAG` dès qu'un test touche réellement `core/pdf-text.ts`. Ajouté au script `test` de `apps/api/package.json`, pas seulement en local : sans lui la CI casserait aussi                                                                                                                                                                                                                                                            |

Le `.env` racine est chargé par l'API (`ConfigModule`) et par Expo
(`app.config.js` / `metro.config.js`).

## Éléments du cahier des charges non disponibles

Aucun. Les deux maquettes annoncées aux §1 et §4.5 sont dans `models/` —
`maquette-interface-ia.html` (web) et `maquette-interface-mobile.html`. La
barre latérale en reprend la structure : entrée Jean-Claude en tête, bouton
« Nouvelle conversation », « + » d'ajout de dossier sur l'en-tête de section,
groupes de dossiers repliables, « … » dans l'en-tête de conversation.
