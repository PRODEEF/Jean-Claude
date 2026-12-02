# 06 — Composants primitifs (shadcn A)

Fichier Figma : `5wBX8Puq0rUcv4HRXjJBiV`, page Components (`5:2`), section
« shadcn — Primitives » (`14:2`, x = 0).

**Statut : partiel.** La session s'est arrêtée au quota d'appels MCP du plan
Starter (« tool call limit »), après le Button. Seuls les éléments de la
section « Réalisé » existent dans Figma. Le Button n'a pas été vérifié
visuellement : la capture a été produite mais n'a pas pu être consultée.

**Reprise du 2 décembre 2026 : bloquée.** Après un nouveau `create_session`
(réussi), `use_figma` et `get_screenshot` refusent encore les appels (même
message de limite du plan Starter). Rien n'a été créé ni modifié depuis. La
liste « Reste à faire » est inchangée ; le passage de Button `sm` à
`size/touch-target` (44) n'a pas été appliqué : l'écart (sm = 36) reste en place.

## Réalisé

| Élément | Id | Détail |
| --- | --- | --- |
| Section `shadcn — Primitives` | `14:2` | x = 0, y = 0, 3800 × 6000 |
| Cadre `Icons (construction)` | `14:3` | Icônes lucide en composants 16 × 16, tracés liés à `foreground` |
| Composants `Icon/*` | Plus `14:6` · Minus `14:9` · Check `14:12` · Chevron-down `14:15` · X `14:18` · Info `14:22` · Circle-alert `14:26` · Loader `14:29` · Bold `14:32` · Italic `14:35` · Underline `14:38` | Servent d'icônes aux composants (échange via propriété) |
| Component set `Button` | `15:698` | 96 variantes, placé en (40, 260) |

### Button

- Axes : `Variant` (default, secondary, outline, ghost, destructive, link) ×
  `Size` (sm, default, lg, icon) × `State` (default, hover, focus, disabled).
- Propriétés : `Label` (texte), `Leading icon` et `Trailing icon` (booléens),
  `Icon` (échange d'instance, défaut Plus).
- Auto layout horizontal, texte `Text/label` (Geist Medium), couleurs liées aux
  variables `Semantic`, rayon `radius/md`, espacements `spacing/*`.
- Cibles : `default` et `icon` = `size/touch-target` (44) ; `sm` = 36 et
  `lg` = 52 (valeurs littérales, pas de jeton).
- Hover : opacité 0,9 / 0,8 sur le fond, ou fond `accent` ; `link` souligné.
  Focus : anneau absolu `ring` 3 px à 50 %, `radius/lg`. Disabled : opacité 0,5.

## Écarts

- Les couleurs sont liées à la collection `Semantic` (mode Light) : la
  collection `Semantic Dark` est séparée (limite Starter), donc les composants
  ne basculent pas en sombre tant que les deux ne sont pas fusionnées en modes.
- `sm` = 36 sous les 44 demandés (usage dense) ; à valider.
- 96 variantes dans un seul set, au-dessus du plafond de 30 conseillé.
- Anneau de focus : rayon `radius/lg` (16) au lieu de md + 3 (13), faute de jeton.
- Disposition des variantes en grille manuelle (un set n'est pas un auto layout).
- Titre `Titre Button` posé en (40, 220) dans la section.

## Reste à faire (non créé)

Input, Textarea, Label, Checkbox, Radio, Switch, Select (trigger), Slider,
Badge, Avatar (+ group), Separator, Skeleton, Progress, Kbd, Spinner, Toggle,
Toggle Group, Alert. Réutiliser les icônes `Icon/*` et le même prélude :
variables `Semantic` / `Spacing` / `Radius` par nom, styles `Text/*`, anneau de
focus absolu. Placer les familles sous le Button (y ≥ 700) dans la section.
Vérifier le Button par capture, puis chaque famille.
