# 07 — Écrans : Dossiers, Listes & Recherche (Figma)

Fichier : `https://www.figma.com/design/5wBX8Puq0rUcv4HRXjJBiV`
Page Screens (`5:3`), section **« Dossiers, Listes & Recherche »** (`37:3493`),
y = 12000, 6800 × 4900. Construit le 2 décembre 2026 par la sous-session
« Écrans — Dossiers, Listes & Recherche ». Clair partout, sombre sur 3 écrans.

## Écrans

| Écran | Taille | Id |
| --- | --- | --- |
| Dossier · Santé (conversations + listes) | Desktop 1440 | `38:2222` |
| Mes listes (ordre du temps, filtres, repli global, volet droit) | Desktop | `39:2739` |
| Nouvelle liste (compact) | Desktop | `40:4016` |
| Modifier la liste · Plus d'options | Desktop | `40:4145` |
| Menu « ··· » uniformisé (Liste, Dossier, Conversation) | Desktop | `40:4340` |
| Recherche · palette + résultats | Desktop | `41:4743` |
| États vides et chargement | Desktop | `41:4877` |
| Fichiers d'un espace | Desktop | `41:5032` |
| Dossier · Santé · Sombre | Desktop | `42:9062` |
| Mes listes · Sombre | Desktop | `42:9116` |
| Recherche · Sombre | Desktop | `42:9174` |
| Mes listes | Tablet 834 | `42:9259` |
| Dossier · Santé | Tablet | `42:9465` |
| Arbre de dossiers (tiroir) | Mobile 390 | `43:9164` |
| Dossier · Santé | Mobile | `43:9264` |
| Mes listes | Mobile | `43:9377` |
| Nouvelle liste (feuille basse) | Mobile | `43:9560` |
| Recherche plein écran | Mobile | `43:9658` |
| Mes listes · Vide | Mobile | `43:9732` |
| Mes listes · Chargement | Mobile | `43:9785` |

Bloc « Icônes (à promouvoir) » : `37:3494`.

## Décisions de conception appliquées

- **Sidebar** : arbre de dossiers sur trois niveaux, compteurs agrégés (Santé 14 =
  Assurances 6 dont Mutuelle 3 + Rendez-vous médicaux 5 + 3 propres). Dossier actif
  en variante `Actif`. Tablet : rail replié (`Sidebar` `State=collapsed`) pour Mes
  listes, sidebar complète pour le dossier.
- **Mes listes** : s'ouvre sur « Maintenant » (ligne `primary`), le passé est
  masqué derrière « Afficher les 10 listes plus anciennes ». Filtres dossiers, puis
  Passé / Sans date. Groupes Cet après-midi, Ce soir, Demain. Bouton « Tout
  replier » (repli / dépli global). Cases à cocher sur chaque liste. Volet droit
  ouvert sur le détail d'une liste.
- **En-tête allégé** : la carte `TaskListCard` en `Survol` porte
  type · dossier · date et le menu « ··· » ; au repos, seulement case, titre,
  compteur.
- **Créer vs modifier** : « Nouvelle liste » ne demande que le nom, le type, la
  date et l'heure ; aucune question sur le dossier (capture sans friction, §13.4.1).
  « Modifier la liste » ajoute, via « Plus d'options », moment, répétition,
  rappel et dossiers en **cases multiples**.
- **Menu « ··· »** : même ordre partout (renommer ou modifier, dupliquer, ranger,
  réglage propre, filet, supprimer en dernier, `destructive`).
- **Vocabulaire** : « dossier » partout.

## Composants réutilisés (instances)

`Sidebar Header/Footer/Item/Group Label` · `FolderTreeItem` · `ConversationListItem` ·
`TaskListCard` (Ouverte, Repliée, Survol, Tâches, Achats) · `TaskRow` (dans la
carte) · `EmptyState` (Listes, Dossiers) · `Button` (default, outline, ghost, sm,
icon) · `Badge` · `Input` · `Select` (déclencheur) · `Label` · `Checkbox` ·
`Tabs Trigger` · `Command Item` · `Kbd` · `Table Row` · `Skeleton` · `Separator` ·
`Sidebar` (`collapsed`) · `Dropdown Menu Item` / `Separator`.

## Écarts et « à promouvoir »

- **Icônes locales** (`37:3494`) : search, dots, chevrons-up-down, file, arrow-left,
  calendar, filter, grip, menu, chevron-right, folder, clock, copy, trash, pencil,
  créées comme composants `Icon/*` (traits liés à `foreground`) ; à migrer dans
  `Icon/*` (`14:3`). Servent d'icône échangeable des `Button`.
- **Dialog sans emplacement de contenu** : `Dialog` (`23:634`) n'a qu'un texte
  « Zone de contenu ». Les dialogues Nouvelle / Modifier la liste et la feuille
  mobile sont des cadres auto layout reprenant ses tokens (card, bordure, `radius/xl`,
  `Elevation/3-light`), pas une instance. À promouvoir : `Dialog` à slot,
  `Sheet` basse, menu « ··· » (cadre `Menu` du `40:4340`), palette de recherche
  (cadre `Palette de recherche` de `41:4743`), barre d'onglets mobile, sidebar avec
  arbre de dossiers.
- **Palette de recherche** : `00-decisions.md` écarte la palette Cmd+K pour
  l'instant. L'écran montre la recherche existante (`SearchDialog`) au format
  palette ; à arbitrer avec Yann. Pas de surlignage des termes trouvés.
- **Survol de carte** : seul `TaskListCard` `Survol` montre le « ··· » ; les lignes
  d'exemple de la variante sont figées (3 lignes).
- **Glisser-déposer** : poignée `grip` créée mais pas posée sur les lignes (pas de
  variante de `TaskRow` avec poignée) ; l'état de dépôt n'est pas dessiné.
- **Filtres** : `Badge` (26 pt) enveloppé dans une zone de 44 pt sur mobile ; sur
  desktop 26 pt (pointeur).
- **Fichiers** : `Table Row` a des colonnes fixes (120/240/120/100) ; la première
  colonne passe à la ligne. Pas de variante « vide » ni de suppression dessinées.
- **Barre d'onglets mobile** : instances de `Sidebar Item` mode icône (pas de
  composant dédié).
- Menus : variantes `sub` utilisées pour « Type » et « Couleur » sans sous-menu ouvert.
- Rendu : les scrims (voile à 40 %) ont leur opacité réappliquée après liaison
  (`setBoundVariableForPaint` la remet à 1) ; la capture peut retarder.
- Le panneau droit de la palette sombre est sous un voile `background` à 70 %.
- Pas de capture de la vue « Mes listes » avec le passé déplié ni du glisser sur mobile.
