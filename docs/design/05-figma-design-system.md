# 05 — Design system Figma

Fichier : `https://www.figma.com/design/5wBX8Puq0rUcv4HRXjJBiV`
Valeurs alignées sur `04-inspirations.md` (relevé du 1er décembre 2026).
Noms de jetons : ceux de shadcn (`200-app.md`). Attention au faux ami :
`primary` = ancien `accent` de `@jc/design` ; `accent` = fond de survol.

## Plan Figma

Le fichier est passé en Professional (seat Dev) le 2026-12-02 : les deux écarts
du plan Starter (3 pages, 1 mode par collection) sont levés. Voir le journal.

## Pages

| Page | Id | Contenu |
| --- | --- | --- |
| Cover | `19:2` | Section Cover (cadre `9:3`) |
| Foundations | `0:1` | Cadre documenté `9:2` : Palettes, Typographie, Espacements, Rayons, Élévation |
| Components | `5:2` | Button (`15:698`) et suivants |
| Screens | `5:3` | Sections d'écrans |
| Voice | `19:3` | Vide : vocal (orbe, états) |

## Collections de variables

| Collection | Id | Mode | Variables | Scopes |
| --- | --- | --- | --- | --- |
| Primitives | `VariableCollectionId:7:2` | Value | 35 | `[]` (masquées) |
| Semantic | `VariableCollectionId:7:38` | Light (`7:1`), Dark (`17:0`) | 35 | selon le jeton, jamais `ALL_SCOPES` |
| Spacing | `VariableCollectionId:8:2` | Value | 13 | `GAP` (spacing), `WIDTH_HEIGHT` (size) |
| Radius | `VariableCollectionId:8:16` | Value | 5 | `CORNER_RADIUS` |

Les jetons sémantiques sont des alias vers les primitives. Syntaxe de code web :
`var(--<nom>)`.

### Primitives (35)

`white` · `paper/100` `#F8F6F3` · `paper/200` `#F3EFE8` · `paper/300` `#EFEBE4` ·
`paper/400` `#E4DFD7` · `paper/500` `#D7D2CA` · `ink/500` `#6A6762` ·
`ink/800` `#2C2C2B` · `ink/900` `#1D1C1A` · `night/900` `#121212` ·
`night/850` `#161616` · `night/800` `#1A1A1A` · `night/750` `#1E1E1E` ·
`night/700` `#2A2A2A` · `night/600` `#333333` · `night/300` `#AAAAAA` ·
`night/100` `#EDEDED` · `night/50` `#F5F5F3` · `blue/500` `#246BFE` ·
`blue/300` `#6C9BFF` · `blue/100` `#EAF0FF` · `blue/900` `#14203F` ·
`blue/950` `#0B1220` · `red/600` `#C6382E` · `red/400` `#F0716A` ·
`green/600` `#2E7D55` · `green/400` `#5CC48A` · `teal/600` `#0D9488` ·
`teal/400` `#2DD4BF` · `amber/600` `#D97706` · `amber/400` `#FBBF24` ·
`rose/600` `#DB2777` · `rose/400` `#F472B6` · `violet/500` `#8B5CF6` ·
`violet/400` `#A78BFA`

Les teintes `teal`, `amber`, `rose`, `violet` (et leurs variantes sombres) ne
viennent pas de `04` : elles servent uniquement à `chart-2..5` (dérivées des
presets d'assistant de `@jc/design`). À valider.

### Semantic (35 jetons, modes Light / Dark)

`background` · `foreground` · `card` · `card-foreground` · `popover` ·
`popover-foreground` · `primary` · `primary-foreground` · `secondary` ·
`secondary-foreground` · `muted` · `muted-foreground` · `accent` ·
`accent-foreground` · `destructive` · `border` · `input` · `ring` ·
`chart-1` · `chart-2` · `chart-3` · `chart-4` · `chart-5` · `sidebar` ·
`sidebar-foreground` · `sidebar-primary` · `sidebar-primary-foreground` ·
`sidebar-accent` · `sidebar-accent-foreground` · `sidebar-border` ·
`sidebar-ring` · `text-strong` · `suggestion` · `success` ·
`jean-claude-assistant`

Valeurs clair / sombre des jetons de `04` §3.1 : `background` `#F8F6F3` /
`#121212`, `card` `#FFFFFF` / `#1A1A1A`, `foreground` `#1D1C1A` / `#EDEDED`,
`primary` `#246BFE` / `#6C9BFF`, `border` `#E4DFD7` / `#2A2A2A`, etc.
Choix propres à cette session, non fixés par `04` : `secondary`, `popover`,
`chart-*`, `sidebar-*` (reprennent `muted`, `card`, `accent`, `primary`).
`jean-claude-assistant` vaut `primary` par défaut ; l'app le remplace par la
couleur choisie par l'utilisateur (§5.1).

### Spacing (13)

`spacing/xs` 4 · `spacing/sm` 8 · `spacing/md` 12 · `spacing/lg` 16 ·
`spacing/xl` 24 · `spacing/2xl` 32 · `spacing/3xl` 48 · `spacing/4xl` 64 ·
`size/touch-target` 44 · `size/header` 56 · `size/sidebar` 264 ·
`size/form-max` 640 · `size/reading-max` 720

### Radius (5)

`radius/sm` 6 · `radius/md` 10 · `radius/lg` 16 · `radius/xl` 22 ·
`radius/full` 999

## Text styles (Geist, sans uniquement)

| Style | Taille / interligne | Poids | Suivi |
| --- | --- | --- | --- |
| `Text/display` | 32 / 36 | Medium | -3,5 % |
| `Text/title` | 22 / 28 | Medium | -2 % |
| `Text/heading` | 17 / 24 | SemiBold | -1 % |
| `Text/body` | 15 / 22 | Regular | 0 |
| `Text/body-desktop` | 14 / 20 | Regular | 0 |
| `Text/body-chat` | 16 / 25 | Regular | 0 |
| `Text/label` | 13 / 18 | Medium | 0 |
| `Text/caption` | 12 / 16 | Regular | +1 % |

`tabular-nums` n'est pas posable par l'API Figma : à appliquer dans le code.

## Effect styles

`Elevation/1-ring` (anneau 1 px, couleur liée à la variable `border`) ·
`Elevation/2-light` · `Elevation/2-dark` (menus, popovers) ·
`Elevation/3-light` · `Elevation/3-dark` (feuilles). Niveau 0 : aucun effet.
Les effets n'ont pas de mode : d'où les paires clair / sombre (sauf
`Elevation/1-ring`, dont la couleur suit le mode de `border`).

## Basculer en sombre

Poser le mode Dark de `Semantic` sur un cadre :
`frame.setExplicitVariableModeForCollection(semantic, '17:0')`. Les panneaux
sombres de Foundations (`Semantic — Dark`, `Élévation — Dark`) fonctionnent
ainsi : leurs jetons sont ceux de `Semantic`, plus aucun lien vers une collection
séparée.

## Journal de mise à jour

| Date | Changement |
| --- | --- |
| 2026-12-01 | Création : pages, 5 collections, 8 text styles, 5 effect styles, page Foundations documentée. Tokens créés directement sur les valeurs mesurées de `04` (`primary` `#246BFE`, fond clair `#F8F6F3`, sombre neutre `#121212` étagé, `radius/lg` 16, `radius/xl` 22, titres -3,5 %) : aucune valeur ancienne (`#3B5BDB`, `#FBFAF8`) n'a été créée, donc aucune correction en place. |
| 2026-12-01 | Écarts du plan Starter (3 pages, 1 mode par collection) consignés (levés le 2026-12-02, voir ci-dessous). |
| 2026-12-02 | Plan Professional : `Semantic Dark` fusionnée dans `Semantic` (second mode Dark `17:0`, 35 valeurs copiées, ids et noms de variables conservés). Les 156 liaisons (fills, strokes) de la page Foundations ont été reliées aux variables `Semantic` et les deux panneaux sombres passés en mode Dark explicite ; aucune liaison restante vers `Semantic Dark` (Components et styles vérifiés), puis collection supprimée. Button `15:698` (lié à `Semantic`) vérifié en capture : bascule correctement en Dark. |
| 2026-12-02 | Pages `Cover` (`19:2`, section Cover déplacée depuis Foundations, fond lié à `background`) et `Voice` (`19:3`, vide) créées ; Cover placée en premier. |
