# 06 — Composants shadcn : Navigation & Overlays

Fichier : `https://www.figma.com/design/5wBX8Puq0rUcv4HRXjJBiV`
Page `Components` (`5:2`), section **« shadcn — Navigation & Overlays »**
(`23:582`, x = 4000, 1700 de large). Une famille par bloc (`Famille / <nom>`,
cadre auto layout à fond `background`), composants et component sets dedans.
Créée le 2026-12-02 : 23 component sets, 118 composants, 22 familles.

## Règles appliquées

- Tout est lié aux variables : fonds, traits, texte (`Semantic`), espacements,
  rayons (`Spacing`, `Radius`). Un seul jeu de composants : le mode Dark de
  `Semantic` s'applique par `setExplicitVariableModeForCollection(semantic, '17:0')`.
  Chaque famille a été vérifiée en clair (captures) et en sombre (clone passé en
  mode Dark, capture, supprimé).
- Texte : styles `Text/*` uniquement (Geist, sans mono). Aucun hex, aucun style
  de texte en dur (audit : 0 remplissage non lié, 0 texte sans style, 0 mono).
- Auto layout partout ; éléments des blocs en FILL.
- Icônes : tracés SVG (équivalents Lucide) à 16 px, traits liés aux variables.
- Boutons : instances de `Button` (`15:698`), pas de version provisoire.
- Filets plutôt qu'ombres (`00-decisions`) : seuls les menus, popovers, toasts
  (`Elevation/2-light`) et feuilles, dialogues (`Elevation/3-light`) ont une
  ombre.

## Composants et ids

| Famille | Composant | Variantes / propriétés | Id |
| --- | --- | --- | --- |
| Card | Card | booléen `Footer` | `23:616` |
| | Card/Header, Card/Content, Card/Footer | — | `23:586`, `23:589`, `23:591` |
| Dialog | Dialog | — | `23:634` |
| Alert Dialog | Alert Dialog (set) | `Variant` default, destructive | `23:708` |
| Sheet | Sheet (set) | `Side` right, left, top, bottom | `25:1563` |
| Drawer | Drawer | poignée, pied en colonne | `25:1567` |
| Popover | Popover | — | `25:1592` |
| Tooltip | Tooltip (set) | `Side` top, bottom, left, right | `25:1619` |
| Dropdown Menu | Dropdown Menu Item (set) | `Type` item, checkbox, radio, sub, destructive ; `State` default, focus, disabled ; props `Label`, `Shortcut`, `Checked` | `27:1861` |
| | Dropdown Menu Label / Separator | prop `Text` | `27:1862`, `27:1864` |
| | Dropdown Menu, Dropdown Menu Sub | menu complet, sous-menu ouvert | `27:1866`, `27:1928` |
| Context Menu | Context Menu | réutilise les items de Dropdown Menu | `27:1945` |
| Tabs | Tabs Trigger (set) | `State` default, active, hover, disabled ; prop `Label` | `29:2056` |
| | Tabs List, Tabs | liste, liste + contenu | `29:2057`, `29:2065` |
| Accordion | Accordion Item (set) | `State` closed, open ; props `Title`, `Content` | `29:2091` |
| | Accordion | 3 items | `29:2092` |
| Collapsible | Collapsible (set) | `State` closed, open | `29:2137` |
| Breadcrumb | Breadcrumb Item (set) | `Type` link, page, separator, ellipsis ; prop `Label` | `29:2151` |
| | Breadcrumb | exemple composé | `29:2152` |
| Pagination | Pagination Link (set) | `State` default, hover, active, disabled ; prop `Label` | `29:2187` |
| | Pagination Nav (set) | `Direction` previous, next | `29:2196` |
| | Pagination Ellipsis, Pagination | exemple composé | `29:2197`, `29:2200` |
| Command | Command Item (set) | `State` default, selected, disabled ; props `Label`, `Shortcut` | `30:2423` |
| | Command (set) | `Variant` default, empty | `30:2463` |
| Calendar | Calendar Day (set) | `State` default, today, selected, range-start, range-middle, range-end, outside, disabled ; prop `Label` | `30:2483` |
| | Calendar (set) | `Mode` single, range (décembre 2026, semaine du lundi) | `30:2700` |
| Date Picker | Date Picker (set) | `State` closed, open | `30:2826` |
| Table | Table Row (set) | `Type` header, body, footer ; `State` default, hover, selected | `32:2649` |
| | Table | en-tête, 4 lignes, pied | `32:2650` |
| Toast / Sonner | Toast (set) | `Type` default, success, error, info ; props `Title`, `Description`, booléen `Action` | `32:2765` |
| Scroll Area | Scroll Area (set) | `Orientation` vertical, horizontal | `32:2804` |
| Resizable | Resizable (set) | `Direction` horizontal, vertical | `32:2198` |
| Sidebar | Sidebar (set) | `State` expanded (264), collapsed (56) | `33:2419` |
| | Sidebar Item (set) | `Mode` full, icon ; `State` default, hover, active ; props `Label`, `Icon` (swap) | `33:2271` |
| | Sidebar Group Label, Sidebar Header, Sidebar Footer | `Mode` full, icon pour les deux derniers | `33:2272`, `33:2283`, `33:2293` |
| | Icon/msg, tasks, cal, folder, home, settings, user, plus, panel | composants 16 px pour le swap | `33:2218` à `33:2249` |

Cadres de famille : Card `23:583`, Dialog `23:631`, Alert Dialog `23:659`,
Sheet `25:1452`, Drawer `25:1564`, Popover `25:1589`, Tooltip `25:1604`,
Dropdown Menu `27:1798`, Context Menu `27:1942`, Tabs `29:2045`, Accordion
`29:2076`, Collapsible `29:2114`, Breadcrumb `29:2138`, Pagination `29:2176`,
Command `30:2411`, Calendar `30:2464`, Date Picker `30:2701`, Resizable
`32:2177`, Table `32:2601`, Toast `32:2701`, Scroll Area `32:2766`, Sidebar
`33:2213`.

## Écarts avec shadcn et limites connues

- **Ombres sans mode** : les effets Elevation sont des paires clair / sombre ;
  les composants utilisent la variante `-light`. Sur fond sombre l'ombre est à
  peine visible (le filet `border` porte la séparation).
- **Textes de variantes** : une propriété de texte impose sa valeur par défaut à
  toutes les variantes du set. Dans `Breadcrumb Item` le type `page` affiche donc
  « Accueil », dans `Pagination Link` tous les états affichent « 1 » : les
  instances posent le bon texte. `Table Row` n'a pas de propriété de texte
  (en-tête, corps et pied ont chacun leurs libellés), à éditer dans l'instance.
- **Date Picker** : l'icône du bouton est celle par défaut du `Button` (un « + »),
  pas un calendrier. À remplacer par l'icône voulue via la propriété `Icon` du
  bouton.
- **Dropdown / Context Menu** : pas d'icône de début d'item (non prévue au
  modèle) ; un item Type=sub ne porte que le chevron.
- **Tooltip** : fond `foreground`, texte `background` (shadcn récent), flèche en
  carré tourné de 45°, hors du cadre du composant.
- **Calendar** : mois et jours codés pour décembre 2026 ; changer de mois = poser
  les `Label` et `State` des instances.
- **Sidebar** : pas de Sheet mobile ni de rail de redimensionnement ; la bande
  collapsed est un variant, sans animation. L'identité du pied est un exemple.
- **Command** : fourni pour les sélecteurs. La palette Cmd+K n'est pas au
  produit pour l'instant (`00-decisions.md`).
- `Resizable` : poignée statique (grip centré), panneaux 50 / 50.
