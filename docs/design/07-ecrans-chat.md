# 07 — Écrans Chat & Canal permanent (Figma)

Fichier : `https://www.figma.com/design/5wBX8Puq0rUcv4HRXjJBiV`
Page Screens (`5:3`), section « Chat & Canal permanent » (`37:3798`, x = 0,
y = 6000, 19000 × 3700). Construit le 2 décembre 2026.

Disposition : une colonne par scénario (pas de 1560), trois rangées par
breakpoint — Desktop 1440 (y = 160), Tablet 834 (y = 1240), Mobile 390
(y = 2600). Chaque écran a une étiquette de texte au-dessus.

## Écrans (id du cadre)

| Scénario | Desktop 1440 | Tablet 834 | Mobile 390 |
| --- | --- | --- | --- |
| Accueil / nouvelle conversation | `39:2470` | `39:2600` | `39:2684` |
| Conversation : échange + streaming | `40:4890` | `40:5029` | `40:5118` |
| Propositions (liste, rendez-vous, rangement) | `40:5178` (1440 × 1024, volet droit sur la liste proposée) | `40:5470` | `40:5625` |
| Erreur du modèle | `42:4099` | — | `42:4246` |
| Canal permanent (rappel, retour sur l'app) | `42:4308` | `42:4489` | `42:4613` |
| Commandes slash (Command) | `47:19127` | — | `47:19272` |
| Pièces jointes | `47:19342` | — | `47:19504` |
| Rangement multi-dossiers (FolderPicker) | `47:19591` (dialogue) | — | `47:19752` (feuille du bas) |
| Sombre : propositions + volet droit | `48:11076` | — | `48:11364` |
| Sombre : canal permanent | `48:11465` | — | `48:11639` |
| Sombre : accueil | `51:11809` | — | — |
| Tiroir de navigation ouvert | — | — | `51:11939` |

Desktop : Sidebar expanded 264 + colonne centrée de 720 (propositions :
colonne fluide, car 1440 − 264 − 480 de volet = 696). Tablet : Sidebar
collapsed 56 + colonne de 720. Mobile : pas de sidebar, barre de 56 avec bouton
`panel` (ouvre le tiroir), colonne fluide.

## Composants réutilisés (instances uniquement)

Sidebar (`33:2419`, `Sidebar Item` retitrés et icônes échangées : Nouvelle
conversation, Jean-Claude, Listes, Calendrier ; groupe « Mes dossiers »),
Composer (`23:1114`, 4 états utilisés dont Rempli + pièces jointes),
MessageRow (`23:1248` : Défaut, Streaming, Erreur), SuggestionCard
(`24:1196` : Liste de tâches, Rendez-vous, Rangement, Signalement),
TaskListCard (`25:1965`, Tâches et Achats), ChannelHeader (`27:1728`,
Expanded et Compact), ConversationListItem (`27:1673`), FolderPicker
(`25:2201`, Selection = Deux), Command + Command Item (`30:2463`), Alert
(`24:1798`, destructive), Avatar assistant lg (`23:803`), Button (`15:698` :
ghost icon / sm, default, Valider, Ignorer). Aucun composant recréé. Tout le
reste est de l'auto layout lié aux variables (`Semantic`, `Spacing`,
`Radius`) et aux styles `Text/*` ; audit : 0 texte ou remplissage non lié,
Geist seul. Le sombre se pose par le mode Dark de `Semantic` sur le cadre.

## Règles produit visibles

- L'assistant propose : chaque action passe par une SuggestionCard « Proposition »
  (Valider / Ignorer) ; les textes de l'assistant disent « je te propose »,
  « je te les organise ? », jamais « j'ai créé ». Le volet droit montre la liste
  proposée, encore modifiable avant Valider.
- Canal : rappel et retour sur l'app (signalement) en propositions, comme le
  reste (§12.1, A.10).
- Rangement : FolderPicker à cases multiples (Santé + Assurances), jamais de
  question « dans quel dossier ? » avant l'envoi (§13.4.1).
- Erreur du modèle : message d'erreur générique, message utilisateur gardé,
  aucun texte brut du fournisseur.
- Vocabulaire : « dossier », « liste », « rappel » ; pas de jargon.

## Écarts

- **MessageRow modifié** (composant source) : dans les 4 variantes Utilisateur,
  la bulle passe de fixe 440 à hug avec max 440 (la largeur max d'une instance
  n'est pas modifiable), sinon la bulle débordait de l'écran mobile. Sur mobile,
  une bulle longue est mise en fill (pleine largeur) faute de max relatif.
- Sidebar : pas d'item « Canal » ni d'icône étincelle ; « Jean-Claude » utilise
  l'icône `home`. Pas d'entrée « Récents » ni de pastille de non-lus. L'item
  actif sur les écrans de conversation est « Santé » (dossier de la conversation).
  Collapsed : état actif non réglable (icônes seules).
- Tablet : pas de volet droit (le volet exige 360 en plus des 56 de la bande) ;
  les propositions restent dans le fil (en code, `SuggestionPointer`).
- Bandeau de conversation et barre mobile : assemblés à la main (titre + Button),
  pas de composant `ScreenHeader`. Bouton « Dossiers » : texte seul (pas
  d'icône « … » dans `Icon/*`).
- Menu Command : le champ de recherche est masqué (la saisie se fait dans le
  Composer) ; 5 items pour 6 emplacements, le sixième masqué ; raccourcis vides.
- FolderPicker : fourni comme carte 340 (étiré à 420) ; le dialogue et la
  feuille mobile sont assemblés à la main (voile `foreground` 45 %, feuille
  `card` à rayons `radius/xl`) car `Dialog` / `Drawer` n'ont pas d'emplacement
  de contenu.
- Les TaskRow du volet droit sont repassées à Défaut (non cochées) : une
  proposition n'a rien de fait. Cases des cartes SuggestionCard conservées.
- Captures : les rendus pris juste après un changement de texte dans une
  instance peuvent afficher l'ancienne valeur (déjà noté dans 06-composants-metier) ;
  les valeurs ont été relues par l'API.
- Écran « Erreur du modèle » et « Pièces jointes » : pas de miniature d'image
  ni de carte fichier (puces du Composer seulement).

## Composants à promouvoir

- `ScreenHeader` (bandeau de conversation : titre + action, desktop 56 / mobile
  avec bouton tiroir).
- `SheetFolderPicker` / `ScrimDialog` (voile + dialogue ou feuille du bas
  accueillant FolderPicker) ; aujourd'hui assemblés dans l'écran.
- `SuggestionPointer` (« Voir la proposition » en `expanded`, §2.3 de
  `01-inventaire-ecrans.md`) : absent de la bibliothèque.
- `SlashMenu` (Command préconfiguré : /todo /planifier /ranger /bug /aide).
- `AttachmentCard` / miniature d'image dans MessageRow Utilisateur.
- `Icon/spark`, `Icon/mic`, `Icon/more` dans la bibliothèque `Icon/*`.
