# 06 — Composants primitifs (shadcn A)

Fichier Figma : `5wBX8Puq0rUcv4HRXjJBiV`, page Components (`5:2`), section
« shadcn — Primitives » (`14:2`, x = 0, 3800 × 7338).

**Statut : les 20 familles du périmètre existent** (Button, Input, Textarea,
Label, Checkbox, Radio, Switch, Select, Slider, Badge, Avatar + Avatar Group,
Separator, Skeleton, Progress, Kbd, Spinner, Toggle, Toggle Group, Alert).
Chaque famille a un cadre `Aperçu — <nom>` à droite de son component set, avec
deux panneaux (Clair / Sombre). Le mode se pose par
`setExplicitVariableModeForCollection(Semantic, <mode>)` sur le panneau ;
les composants eux-mêmes sont liés à `Semantic` uniquement (un seul jeu).

Toutes les familles ont été vérifiées par capture, en clair et en sombre.

## Conventions

- Geist sans uniquement, styles `Text/*` (label 13 Medium pour les contrôles,
  body 15 pour les champs, body-desktop 14 pour les descriptions).
- Auto layout partout ; blocs à largeur 320 (champs) ou 420 (Alert) fixes dans
  le composant, à passer en fill dans l'instance.
- Couleurs, rayons, espacements, tailles de touche liés aux variables
  (`Semantic`, `Spacing`, `Radius`). Aucune couleur ni style de texte en dur.
- Contrôles principaux à 44 (`size/touch-target`) : Button (sm, default, icon),
  Input, Select, Slider, lignes Checkbox / Radio / Switch, Toggle.
- États : default, hover, focus (anneau absolu `ring` 3 px à 50 %), disabled
  (opacité 0,5), error (`destructive`) selon la famille.
- Les icônes sont des instances `Icon/*` (cadre `14:3`), recolorées par variable.
- Les variantes sont rangées en grille manuelle dans le component set.

## Ids

Pour chaque famille : component set, puis cadre d'aperçu.

| Famille | Set | Aperçu | Axes de variantes | Propriétés |
| --- | --- | --- | --- | --- |
| Icônes | cadre `14:3` | — | — | Plus `14:6`, Minus `14:9`, Check `14:12`, Chevron-down `14:15`, X `14:18`, Info `14:22`, Circle-alert `14:26`, Loader `14:29`, Bold `14:32`, Italic `14:35`, Underline `14:38` |
| Button | `15:698` | `25:1231` (sm et icon, default et focus) | Variant 6 × Size 4 × State 4 (96) | Label, Leading icon, Trailing icon, Icon (échange) |
| Input | `20:64` | `20:66` | State : default, hover, focus, filled, disabled, error | Texte |
| Textarea | `20:113` | `20:115` | idem | Texte |
| Label | `20:154` | `20:156` | State : default, disabled | Texte, Requis |
| Checkbox | `21:168` | `21:170` | Checked 3 × State 5 | Texte |
| Radio | `21:368` | `21:370` | Selected 2 × State 5 | Texte |
| Switch | `21:483` | `21:485` | Checked 2 × State 4 | Texte |
| Select (trigger) | `22:694` | `22:696` | Value 2 × State 5 | Texte |
| Slider | `22:859` | `22:861` | Value 0 / 50 / 100 × State 4 | — |
| Badge | `22:986` | `22:988` | Variant : default, secondary, destructive, outline | Texte, Icône |
| Avatar | `23:803` | `23:805` | Type : initials, assistant × Size : sm 32, default 40, lg 56 | Initiales |
| Avatar Group | `23:852` | `23:854` | Size : sm, default | — |
| Separator | `23:897` | `23:899` | Orientation : horizontal, vertical | — |
| Skeleton | `23:911` | `23:913` | Shape : line, block, circle | — |
| Progress | `23:933` | `23:935` | Value : 0, 25, 50, 75, 100 | — |
| Kbd | composant `24:1197` | `24:1200` | — | Touche |
| Spinner | `24:1233` | `24:1235` | Color : default, primary × Size : sm, default, lg | — |
| Toggle | `24:1340` | `24:1342` | Variant 2 × State : off, on, hover, focus, disabled | Texte, Afficher le texte, Icône (échange) |
| Toggle Group | `24:1583` | `24:1585` | Variant : default, outline × Selected : none, first, second | — (3 instances de Toggle) |
| Alert | `24:1798` | `24:1800` | Variant : default, destructive | Titre, Description, Icône |

Le Button `sm` est désormais à 44 : `minHeight` lié à `size/touch-target`
(24 variantes corrigées). `lg` reste à 52 (valeur littérale).

## Écarts et limites

- **Pas d'image dans Avatar** : seulement `initials` et `assistant` (couleur
  `jean-claude-assistant`). Pas de variante photo, faute de ressource.
- **Select** : seul le déclencheur est fait ; le menu ouvert (SelectContent,
  Popover) relève de la famille Overlays d'une autre sous-session.
- **Slider** : la valeur est une variante (0 / 50 / 100), pas un paramètre
  continu ; la position du pouce est dessinée par variante.
- **Spinner** : icône Loader fixe, la rotation relève du code.
- **Kbd** : une touche à la fois (propriété Touche), pas de groupe de touches.
- **Disabled** : opacité 0,5 sur tout le composant (comme shadcn), contraste
  volontairement réduit.
- **Checkbox / Radio / Switch** : anneau de focus sur la case ou la piste
  seulement, pas sur la ligne ; sur Switch `on` + `focus` l'anneau (bleu) se
  confond avec la piste bleue.
- **Hover** : pas de hover sur Checkbox `unchecked` au-delà du filet ; le
  survol de Slider est un halo `primary` à 20 %.
- **Toggle Group outline** : items joints par un espacement de -1 et rayons
  intérieurs à 0 écrasés sur les instances (valeurs littérales).
- **Avatar Group** : chevauchement -8 / -10 en valeurs littérales (une variable
  ne peut pas être négative).
- **Anneau de focus** : rayon `radius/lg` (16) au lieu de « rayon + 3 », faute
  de jeton.
- **Button** : 96 variantes dans un seul set (au-dessus du plafond de 30
  conseillé), voulu par le cahier des charges du design system.
- **Aperçu Button** : placé en (2340, 900) de la section, à droite de l'aperçu
  Input, faute de place sous le set ; il ne montre que Size `sm` et `icon`,
  états default et focus.
- Les cadres `Aperçu` ne sont pas des composants : ils servent de contrôle
  visuel clair / sombre et peuvent être supprimés sans effet.

## Suite

- Overlays et menus (Select ouvert, Dropdown, Popover, Dialog, Tooltip) :
  autres sous-sessions.
- Brancher Code Connect quand les composants React Native Reusables
  correspondants existent dans `apps/app/src/shared/ui/`.
- Valider le contraste AA de `muted-foreground` sur `card` (placeholders) et des
  états disabled.
