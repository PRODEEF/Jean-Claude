# 06 — Composants métier Jean-Claude (Figma)

Fichier : `https://www.figma.com/design/5wBX8Puq0rUcv4HRXjJBiV`, page Components
(`5:2`), section « Jean-Claude — Composants métier » (x = 8000).

## Statut au 2 décembre 2026 : BLOQUÉ, rien n'est construit

Aucun composant n'a été créé dans Figma. Chaque appel `use_figma` est refusé :
« You've reached the Figma MCP tool call limit on the Starter plan ». La limite
n'est donc pas levée côté Figma, contrairement à ce qui était annoncé. Aucune
vérification de l'état de la section x = 8000, du Button `15:698` ni des
icônes `Icon/*` n'a pu être faite. À relancer dès que le quota ou le plan change.

Ids de component sets : aucun (rien créé).

## Périmètre prévu et choix de conception arrêtés

Tous les composants : auto layout, blocs en FILL, couleurs / espacements /
rayons liés aux variables (`Semantic`, `Spacing`, `Radius`), styles `Text/*`,
Geist sans. Clair et sombre : les modes étant dans deux collections
(`Semantic` / `Semantic Dark`), chaque famille est construite deux fois
(`Nom` et `Nom — sombre`), l'une liée à chaque collection.

| Composant | Variantes prévues |
| --- | --- |
| VoiceOrb | État (repos, écoute, réflexion, parle, erreur) × Taille (S 28, M 96, L 180) ; halo, anneaux, reflet interne (seul composant avec reflets) |
| VoiceTranscript | provisoire, figée, réflexion, parle, interrompue, erreur |
| VoiceControlBar | écoute, réflexion, parle, erreur (micro, interrompre, fermer, réessayer) |
| MessageRow | Rôle (utilisateur, assistant) × État (défaut, streaming, survol avec actions, erreur) |
| Composer | État (vide, rempli, dictée) × pièces jointes (non, oui) ; jamais de question « quel dossier ? » |
| SuggestionCard | Nature (liste de tâches, rendez-vous, série, rangement, mémoire, signalement) × État (en attente, validée, ignorée) ; boutons Valider / Ignorer ; fond `suggestion` |
| TaskRow | État (défaut, cochée, survol) × niveau (tâche, sous-tâche) × heure |
| TaskListCard | Type (tâches, achats) × État (ouverte, repliée, survol : type · dossier · date) ; contient des instances de TaskRow |
| FolderTreeItem | Niveau (1 à 3) × État (défaut, survol, actif avec point à droite, cochable, cochée) ; compteur agrégé |
| FolderPicker | Sélection (aucune, un, deux) ; cases MULTIPLES, jamais un choix unique |
| CalendarEventPill | Vue (mois, semaine, jour) × État (défaut, cochée) |
| DayHeader | Aujourd'hui (non, oui : accent `primary`) × taille (semaine, jour) |
| ConversationListItem | État (défaut, survol, actif, non lu), pastilles de dossiers |
| ChannelHeader | État (défaut, non lus, question en attente) × largeur (compact, expanded) |
| EmptyState | Contexte (conversations, listes, calendrier, dossiers, canal) |

## Écarts déjà identifiés (à confirmer à la construction)

- Si le Button `15:698` et les `Icon/*` sont utilisables, les instancier ; sinon
  construire simple et le noter ici.
- Tailles géométriques (icônes, diamètre de l'orbe) en valeurs fixes : pas de
  variable de taille correspondante.
- Reflet de l'orbe : forme à opacité liée à `primary-foreground`, pas de dégradé lié.
- Pas de style de texte semi-gras de petite taille : `Text/label` (Medium) en repli.
- Lignes de sidebar à 36 pt (densité `expanded` de `04`), sous les 44 pt de cible tactile.
