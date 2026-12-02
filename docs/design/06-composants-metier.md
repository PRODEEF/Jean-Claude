# 06 — Composants métier Jean-Claude (Figma)

Fichier : `https://www.figma.com/design/5wBX8Puq0rUcv4HRXjJBiV`.
Page Components (`5:2`), section « Jean-Claude — Composants métier » (`22:342`, x = 8000).
Construit le 2 décembre 2026, après le passage en Professional : un seul jeu de
composants, lié à la collection `Semantic` (modes Light / Dark), à `Spacing` et
`Radius`, aux styles `Text/*`. Pas de doublon clair / sombre.

## Component sets

| Composant | Id | Variantes (propriétés) | Nb |
| --- | --- | --- | --- |
| VoiceOrb | `22:484` | Etat (Repos, Écoute, Réflexion, Parle, Erreur) × Taille (S 28, M 96, L 180) | 15 |
| VoiceTranscript | `22:546` | Etat (Provisoire, Figée, Réflexion, Parle, Interrompue, Erreur) | 6 |
| VoiceControlBar | `22:639` | Etat (Écoute, Réflexion, Parle, Erreur) | 4 |
| Composer | `23:1114` | Etat (Vide, Rempli, Dictée) × Pieces jointes (Non, Oui) | 6 |
| MessageRow | `23:1248` | Role (Utilisateur, Assistant) × Etat (Défaut, Streaming, Survol, Erreur) | 8 |
| SuggestionCard | `24:1196` | Nature (Liste de tâches, Rendez-vous, Série, Rangement, Mémoire, Signalement) × Etat (En attente, Validée, Ignorée) | 18 |
| TaskRow | `25:1814` | Etat (Défaut, Cochée, Survol) × Niveau (Tâche, Sous-tâche) × Heure (Avec, Sans) | 12 |
| TaskListCard | `25:1965` | Type (Tâches, Achats) × Etat (Ouverte, Repliée, Survol) | 6 |
| FolderTreeItem | `25:2074` | Niveau (1, 2, 3) × Etat (Défaut, Survol, Actif, Cochable, Cochée) | 15 |
| FolderPicker | `25:2201` | Selection (Aucune, Un, Deux) : cases à cocher multiples | 3 |
| CalendarEventPill | `27:1609` | Vue (Mois, Semaine, Jour) × Etat (Défaut, Cochée) | 6 |
| DayHeader | `27:1630` | Aujourdhui (Non, Oui) × Taille (Semaine, Jour) | 4 |
| ConversationListItem | `27:1673` | Etat (Défaut, Survol, Actif, Non lu) | 4 |
| ChannelHeader | `27:1728` | Largeur (Compact, Expanded) × Etat (Défaut, Non lus, Question en attente) | 6 |
| EmptyState | `27:1797` | Contexte (Conversations, Listes, Calendrier, Dossiers, Canal) | 5 |

Aperçu mode sombre (instances en mode Dark explicite) : cadre `28:1651` dans la section.
Page Voice (`19:3`) : cadres `Vocal — clair` (`30:1987`) et `Vocal — sombre` (`30:2199`),
avec les 5 états de l'orbe en L et M, les transcriptions, les barres de contrôle
et une surcouche vocale assemblée (panneau 620 × 720).

## Règles produit appliquées

- SuggestionCard : l'assistant propose (« Proposition », Valider / Ignorer, fond
  `suggestion`) ; les états Validée / Ignorée sont des états de l'utilisateur,
  jamais un « c'est fait » de l'assistant (§12.1).
- Composer : aucun champ « dans quel dossier ? » (§13.4.1). Le micro alimente la
  même conversation ; l'état Dictée montre l'orbe S dans la saisie (§12.3).
- FolderPicker et FolderTreeItem : cases multiples, point de couleur par dossier,
  point actif à droite plutôt qu'un fond plein.
- Vocabulaire : « dossier » partout ; aucun tag, graphe ou entité.

## Ce qui est réutilisé

- `Button` (`15:698`) : instances pour Valider, Ignorer, Réessayer, Interrompre,
  Fermer, Terminé, Dicter (Leading icon + Icon swap quand l'icône existe).
- `Icon/*` (`14:3`) : Check, X, Circle-alert, Chevron-down, Plus en instances,
  recolorées par jeton.

## Écarts

- Icônes manquantes dans `Icon/*` (micro, envoyer, trombone, copier, relancer,
  pouce, plus, calendrier, liste, série, dossier, signet, drapeau, étincelle,
  stop, chevron droit, crayon, panier) : dessinées en SVG (traits liés aux
  jetons) dans les composants, non rangées dans `Icon/*`. À migrer dans la
  bibliothèque d'icônes.
- Boutons ronds 44 pt (micro, envoyer, fermer de la saisie) : cadres locaux, car
  `Button` icon ne propose que les icônes existantes. Actions au survol des
  messages : 32 pt (pointeur seulement, web).
- Orbe : pas de dégradé radial lié (reflet = ellipse blanche `Primitives/white`
  à 20 %, halo et anneaux `primary` en opacité). Le reflet n'est pas lié à
  `primary-foreground` : en sombre il serait devenu un trou noir.
- Opacités de peinture : `setBoundVariableForPaint` les remet à 1 ; elles sont
  réappliquées après coup sur les composants. Les instances de la page Voice et
  de l'aperçu sombre portent la valeur correcte, mais la capture prise juste
  après n'affichait pas encore le rendu mis à jour : à revérifier visuellement.
- Tailles géométriques (icônes, diamètre de l'orbe, cases) en valeurs fixes.
  Hauteurs liées à `size/touch-target` (lignes de tâche, boutons) et `size/header`
  (ChannelHeader) ; lignes de sidebar à 36 pt (densité `expanded`, sous les 44 pt).
- Pas de style de texte semi-gras de petite taille : `Text/label` (Medium) à la place.
- Pas de propriétés de composant texte : les libellés sont des exemples à
  surcharger dans les instances.
- Aucune propriété nommée avec accents évitée : `Etat`, `Pieces jointes`,
  `Aujourdhui`, `Selection` sans accent pour rester exploitables.
- Ombres : non utilisées ; les filets sont des traits liés à `border` / `input`
  (pas les effect styles `Elevation/*`, dont la couleur n'a pas de mode).
- Dans TaskListCard, seules les trois lignes d'exemple sont figées (instances de
  TaskRow) ; le nombre de lignes se règle dans l'instance.
