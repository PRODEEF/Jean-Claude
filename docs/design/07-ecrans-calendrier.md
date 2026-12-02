# 07 — Écrans Calendrier (Figma)

Fichier : `https://www.figma.com/design/5wBX8Puq0rUcv4HRXjJBiV`.
Page Screens (`5:3`), section « Calendrier » (`37:3492`, x = 0, y = 18000,
10300 × 5900). Construit le 2 décembre 2026. Aujourd'hui = mercredi 2 décembre
2026, semaine du lundi, décembre 2026 comme mois de démonstration.

## Règles appliquées

- Geist sans uniquement (styles `Text/*`, 0 texte hors Geist, 0 texte sans
  style). Couleurs, espacements, rayons liés aux variables `Semantic`,
  `Spacing`, `Radius` ; ombres = effect styles `Elevation/2-light`,
  `Elevation/3-light`. Un seul jeu de composants : le sombre se pose par
  `setExplicitVariableModeForCollection(Semantic, Dark)` sur l'écran.
- Auto layout partout, éléments en fill. Seules exceptions : fenêtres et
  voiles posés en position absolue sur l'écran (formulaire, menu, feuille).
- Instances uniquement (≈ 1 260 dans la section) : `Button`, `Tabs Trigger`,
  `Sidebar` / `Sidebar Item`, `CalendarEventPill`, `DayHeader`, `TaskRow`,
  `TaskListCard`, `SuggestionCard`, `EmptyState`, `Input`, `Textarea`,
  `Select`, `Dropdown Menu Item` / `Separator`, `Badge`.
- L'assistant propose : le rendez-vous « Dentiste de Léa » est une
  `SuggestionCard` Rendez-vous en attente (Valider / Ignorer) dans le volet
  droit « Calendrier – Todo » (§12.1). Aucune demande de dossier à la création
  (§13.4.1) : le formulaire ne contient pas de champ dossier.

## Écrans (clair sauf mention)

| Écran | Desktop 1440 × 900 | Tablette 834 × 1112 | Mobile 390 × 844 |
| --- | --- | --- | --- |
| Todo | `46:8824` | `46:11062` | `47:11224` |
| Jour | `46:9061` | `46:11263` | `47:11403` |
| Semaine (grille horaire, pastilles empilées) | `46:9263` | `46:11435` | `47:11551` |
| Mois | `46:9554` | `46:11696` | `47:11770` |
| Année | `46:9838` | `46:11950` | `47:12007` |

Positions : desktop y = 100 (x = 100 + 1540 k), tablette y = 2100, mobile
y = 2100 à partir de x = 4900.

Écrans complémentaires :

| Écran | Id | Contenu |
| --- | --- | --- |
| Desktop – Volet Calendrier – Todo | `47:14099` | Mois + volet droit 360 (proposition, liste du jour) |
| Desktop – Nouvel événement | `47:14444` | Semaine, créneau 1 h cliqué, fenêtre décalée à droite du clic |
| Desktop – Plus d'options | `47:14780` | Idem, étendu : date, début → fin, répétition, rappel, lieu, notes |
| Desktop – Répétition | `47:15165` | Sélecteur ouvert sous le champ Répétition |
| Desktop – Todo vide | `47:15585` | Tous les moments « … » + EmptyState « Journée libre » |
| Desktop – Jour vide | `47:15745` | Grille vide + EmptyState |
| Tablette – Nouvel événement | `47:15924` | Fenêtre à côté du clic |
| Tablette – Volet (recouvre le calendrier) | `47:16230` | Volet 360 ancré à droite, par-dessus le Mois |
| Mobile – Nouvel événement / Plus d'options / Répétition | `47:13180` / `47:13375` / `47:13615` | Feuille basse sur voile |
| Mobile – Todo vide / Jour vide | `47:13801` / `47:13907` | États vides |
| Mobile – Volet Calendrier – Todo | `47:14032` | Volet en page plein écran, retour en haut |
| Sombre | `47:17681` Desktop Todo · `47:17912` Desktop Semaine · `47:18203` Tablette Mois · `47:18457` Mobile Jour · `47:18605` Mobile Todo · `47:18782` Desktop Volet | |

## Vue Todo

Elle remonte le temps : lien « Remonter dans le temps » en tête, un bandeau
gris (`muted`) par jour, aujourd'hui en bandeau accent (`primary`). Sous chaque
jour, quatre moments (Matin 6 h – 12 h, Après-midi, Soirée 18 h – 21 h, Soir) ;
un moment vide affiche « … ». Les jours passés ne montrent que leurs moments
non vides, tâches cochées. Sur mobile le libellé du moment passe au-dessus du
contenu.

## Pastilles et grilles

- Semaine / Jour : créneau d'une heure (ligne de 56 pt minimum) ; deux éléments
  de la même heure sont empilés, pas côte à côte (14:00 : Appel mutuelle +
  Courses). Colonne du jour teintée en Semaine.
- Mois : `CalendarEventPill` Mois, trois au plus par case puis « + N autres » ;
  mobile : points de repère (3 au plus).
- Année : 12 vignettes (4, 3 puis 2 colonnes selon la taille), jour courant
  en pastille accent.

## Variantes A / B à arbitrer (sans décision)

Quatre cadres 860 × 780 à `y = 3400` (x = 2100 à 4980) ; chacun porte la
question et une ligne de description. Règle des 3 apps puis test humain
(§4.2, §4.3) : à consigner dans `docs/SUIVI-BACKLOG.md`.

| Question | Variante A | Variante B |
| --- | --- | --- |
| Défilement vertical ou horizontal ? (`q-calendrier-defilement`) | `47:16545` : semaines en continu vers le bas, nom de mois en séparateur, barre de défilement | `47:16802` : un mois par page, la page suivante dépasse à droite, pastilles de page |
| Jour du jour en haut à gauche en vue Mois ? (`q-calendrier-mois-jour`) | `47:17145` : numéro aligné à gauche, pastille accent pour aujourd'hui | `47:17353` : numéro centré en haut, même pastille |

## Sélecteur de répétition

Menu à choix unique (`Dropdown Menu Item` Type radio) : Ne se répète pas
(actuel), Tous les jours, **Tous les lundis** (mis en avant par l'assistant :
état focus + mot « Suggéré »), Tous les jours travaillés (lun. – ven.), Toutes
les semaines, Tous les mois, Tous les ans, séparateur, Personnaliser… (flèche).

## À promouvoir dans le design system

- **Barre de vues à 5 segments** (Jour, Semaine, Mois, Année, Todo) : cadre
  `muted` de 5 instances `Tabs Trigger`, pas de composant `Tabs List` à 5
  entrées.
- **Formulaire Nouvel événement** (compact et étendu) et **feuille basse
  mobile**, **sélecteur de répétition**, **bandeau de jour Todo**, **case de
  jour du Mois**, **ligne horaire**, **vignette de mois** : cadres locaux
  composés d'instances.
- **Repère de créneau compact** (barre `primary` à 18 %, mobile Semaine) :
  remplace la pastille illisible à 44 pt de large.
- **Icônes** (tracés SVG liés aux jetons, absents de `Icon/*`) : chevron
  gauche / droite / haut, horloge, répéter, lieu, cloche, notes, calendrier.
- Boutons carrés 44 × 44 (précédent / suivant, retour) : cadres locaux.

## Écarts et limites

- Contenu d'exemple en français ; dates codées pour décembre 2026. L'état
  « jour passé » coche les éléments (Cochée) comme dans TaskRow.
- `TaskListCard` Jardin conserve son texte d'exemple (tâches dupliquées
  « Tailler les rosiers »), seul son titre est celui du composant.
- `DayHeader` Jour : sous-titre réécrit en « Aujourd'hui » ; le composant
  affiche le numéro dans un rond, pas le nom du jour en grand.
- Le formulaire est un cadre local, pas l'instance `Dialog` / `Popover`
  (leurs zones de contenu sont des textes fixes, non remplaçables).
- Heures affichées de 08:00 à 18:00 ; pas de ligne « maintenant »
  (`y-horloge-interne-calendrier`).
- Questions mobiles `y-mobile-mois-titres` (A / B / C) non traitées : le Mois
  mobile utilise des points de repère seulement.
- Panneau droit absent des écrans tablette / mobile de base : en tablette il
  recouvre le calendrier, en mobile il devient une page (écrans dédiés).
- Les opacités de peinture liées à une variable sont réappliquées après coup
  (voir `06-composants-metier.md`) : voile de la feuille mobile à 40 %, repères
  compacts à 18 %, créneau cliqué à 15 %.
- Le tableau noir du mode sombre n'a été vérifié que sur les écrans listés ;
  l'ombre des fenêtres reste la variante `-light`.
