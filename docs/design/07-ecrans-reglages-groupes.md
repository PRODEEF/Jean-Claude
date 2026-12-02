# 07 — Écrans : Réglages, Mails & Groupes (Figma)

Fichier : `https://www.figma.com/design/5wBX8Puq0rUcv4HRXjJBiV`, page Screens (`5:3`),
section « Réglages, Mails & Groupes » (`37:3918`, x = 0, y = 24000, 30 800 × 2 632).
Construit le 2 décembre 2026 par la sous-session « Écrans — Réglages, Mails & Groupes ».

## Conventions

- Nom d'écran : `<Écran> · <État> · <Desktop|Tablet|Mobile> · <Clair|Sombre>`.
- Desktop 1440 × 900 (y = 400), Tablet 834 × 1112 et Mobile 390 × 844 (y = 1420,
  côte à côte). Une colonne de 1 620 par écran.
- Desktop : sidebar `Sidebar` expanded (264) + zone principale (+ volet droit 340-420
  quand l'écran en a un). Tablet : sidebar collapsed (56). Mobile : pas de sidebar,
  en-tête avec retour.
- Tout est lié aux variables `Semantic` / `Spacing` / `Radius` et aux styles `Text/*`
  (Geist, 0 police autre, audit de 1 711 textes). Auto layout partout, contenus en fill,
  colonne centrée bornée à `size/form-max` (640).
- Sombre : mode Dark de `Semantic` posé sur le cadre (`17:0`).

## Composants locaux (à promouvoir)

Cadre « Composants locaux (à promouvoir) » en haut à gauche de la section.

| Composant | Id | Rôle |
| --- | --- | --- |
| `SettingRow` (set) | `37:3937` | Ligne de réglage : Libellé, Description, Contrôle (échange d'instance). `Disposition` : Côte à côte (contrôle en fill, textes 320), Empilée (mobile), Interrupteur (contrôle à sa taille) |
| `Swatch` (set) | `37:3944` | Pastille de couleur d'assistant, `State` default / selected ; la couleur se pose sur l'ellipse de l'instance |

## Écrans

| Écran | Desktop | Tablet | Mobile | Notes |
| --- | --- | --- | --- | --- |
| Réglages · Apparence (clair) | `40:3090` | `40:3296` | `40:3442` | Thème, taille du texte, espacement des lignes (sliders), couleur (8 presets), aperçu en `MessageRow` |
| Réglages · Apparence (sombre) | `40:3556` | `40:3756` | `40:3902` | |
| Réglages · Assistant | `42:10303` | `42:10511` | `42:10665` | Nom, moteur, 6 capacités activables ; mention « propose, n'agit jamais » |
| Réglages · Calendrier | `42:10787` | `42:10962` | `42:11083` | Vue à l'ouverture, moments de la journée, rappels |
| Réglages · Langue | `42:11172` | `42:11307` | `42:11385` | Langue de l'assistant ; alerte « l'interface reste en français » |
| Réglages · Mémoire | `42:11431` | `42:11632` | `42:11767` | `SuggestionCard` Mémoire en attente, souvenirs, ajout, interrupteur |
| Réglages · Compte | `42:11870` | `42:12049` | `42:12170` | Pseudo, déconnexion, signaler, zone sensible (suppression de compte) |
| Couleur d'assistant (clair) | `47:9636` | `47:9868` | `47:10036` | 8 presets + couleur libre, teinte + code, aperçus clair et sombre, alerte contraste suffisant (5,2 : 1) |
| Couleur d'assistant (sombre) | `47:10172` | `47:10394` | `47:10562` | |
| Couleur d'assistant · Contraste insuffisant | `47:10698` | `47:10920` | `47:11088` | Teinte libre `#1D7BE6` (4,2 : 1), alerte destructive, bouton « version plus foncée » |
| Mails · Liste et lecture | `49:11412` | `49:11624` | — | 2 colonnes : liste + lecture ; proposition de rendez-vous sous le mail |
| Mails · Liste / Lecture | — | — | `49:11801` / `49:11886` | Machine à états compact : une colonne à la fois |
| Mails · Aucun mail | `49:11945` | `49:12037` | `49:12096` | État vide, « Relier une boîte » |
| Retour · Proposition de l'assistant | `51:12068` | `51:12354` | `51:12533` | `report_bug` : texte rédigé visible avant validation (volet droit en desktop : catégorie, texte modifiable, Envoyer / Ignorer) |
| Retours · Revue des retours | `51:12239` | `51:12450` | `51:12600` | Admin : synthèse + tableau (cartes en mobile) |
| Espace · Membres et invitations | `53:12414` | `53:12772` | `53:13048` | Membres, invitation à copier (aucun e-mail envoyé), quitter |
| Espace · Fichiers | `53:12608` | `53:12918` | `53:13149` | Filtre par dossier, fichiers |
| Discussion de groupe (clair) | `54:12752` | `54:12975` | `54:13094` | Volet droit en desktop : membres, « intervient seul », actions |
| Discussion de groupe (sombre) | `54:13184` | `54:13397` | `54:13516` | |
| Profil · Invitations | `54:13606` | `54:13764` | `54:13888` | Profil, raccourcis, invitations à accepter ou refuser |

## Composants existants utilisés

`Sidebar` / `Sidebar Item` / `Tabs Trigger` (navigation interne des réglages : sidebar item
en desktop, onglets en tablet et mobile), `Button`, `Input`, `Textarea`, `Select`, `Slider`,
`Switch`, `Checkbox`, `Badge`, `Avatar`, `Separator`, `Alert`, `Table Row`, `MessageRow`,
`SuggestionCard` (Mémoire, Rendez-vous, Signalement), `Composer`, `ChannelHeader`,
`ConversationListItem` (détournée en ligne de mail), `EmptyState`.

## Règles produit appliquées

- L'assistant propose : mémoire, rendez-vous tiré d'un mail, signalement, événement de
  groupe passent tous par une `SuggestionCard` « Proposition » à valider ou ignorer ;
  le signalement montre le texte rédigé avant envoi.
- Capacités désactivables : l'écran Assistant le dit (« n'est plus proposée du tout »).
- Vocabulaire : « dossier », « souvenir », « proposition » ; ni tag ni graphe.
- Invitation : aucun e-mail envoyé, le message se copie (comportement actuel).

## Écarts et points à valider

- **`SettingRow` en instance** : un échange d'instance vers `Input` a perdu son texte sur
  la ligne « Code couleur » (écran Couleur d'assistant) ; elle est faite d'une ligne
  construite à la main, avec une instance d'`Input`. Le libellé du `Switch` est masqué
  (visibilité) dans les lignes d'interrupteur.
- **Sidebar** : le modèle n'a ni Mails ni Espaces. Les écrans Mails n'ont aucun item actif ;
  les écrans d'espace relabellisent le groupe « Dossiers récents » en « Espaces » (Famille,
  Association, Voisins). Ajouter ces entrées au composant.
- **Icônes de navigation interne** : seules les icônes `Icon/*` de la sidebar existent
  (panneau, message, calendrier, maison, dossier, utilisateur). Langue et Mémoire en
  empruntent une approximative. À compléter (globe, cerveau, palette, enveloppe).
- **Contraste** : les presets de la maquette ne sont pas tous AA avec du texte blanc
  (Azur `#107FEA` : 4,0 : 1 en blanc, 4,4 : 1 en noir). L'écran « Contraste insuffisant »
  montre la règle voulue : alerte puis proposition d'une version plus foncée. Les 8 presets
  et la teinte libre sont des valeurs littérales (données utilisateur, pas des jetons).
- **Aperçus de couleur** : bouton et bulle sont recolorés sur l'instance ; le libellé est
  forcé en blanc (l'app choisit blanc ou noir selon la luminance).
- **Textes allongés dans une instance** : les textes remplacés dans `MessageRow` et
  `SuggestionCard` ont été remis en retour à la ligne à la main (bulle utilisateur écourtée).
  Les composants n'ont pas de propriété de texte.
- **Mails** : pas d'arbre de dossiers ni de rédaction (écran « Écrire » non dessiné) ;
  la liste réutilise `ConversationListItem` (pastille de dossier masquée).
- **Groupe** : le message d'un autre membre est un cadre local (avatar, nom, bulle), pas
  de composant. À promouvoir en `GroupMessageRow`. L'action « Ranger » ouvre un dialogue
  non dessiné.
- **Taille du texte** : le slider montre 4 crans, l'effet réel n'existe que sur web ;
  la mention « sur téléphone, ce réglage arrive bientôt » est dans la description.
- **Mobile, onglets de réglages** : 6 onglets, défilement horizontal ; sur Mémoire et Compte
  les premiers onglets ont été retirés pour montrer l'onglet actif (état défilé).
- 21 textes sans style `Text/*` : textes internes des composants existants (non modifiés
  ici).
- Nombre de captures : un contrôle visuel par famille d'écran ; tous les écrans mobiles et
  tablet n'ont pas été capturés un à un.
