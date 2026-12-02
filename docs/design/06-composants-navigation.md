# 06 — Composants shadcn : Navigation & Overlays

Fichier Figma : `https://www.figma.com/design/5wBX8Puq0rUcv4HRXjJBiV`
Page `Components` (`5:2`), section « shadcn — Navigation & Overlays » (x = 4000).

## État : non réalisé (quota Figma)

Aucun composant n'a été créé. À la reprise, le premier appel `use_figma`
(lecture de la page `Components`) a été refusé par Figma :
« You've reached the Figma MCP tool call limit on the Starter plan ».
Un seul appel de lecture avait abouti avant (page vide, pas de `Button`,
styles de texte et d'effet présents, Geist `SemiBold` disponible).
La section x = 4000 n'a pas été créée.

## Périmètre à construire (inchangé)

Card (header / content / footer), Dialog, Alert Dialog, Sheet (4 côtés),
Drawer, Popover, Tooltip, Dropdown Menu (items, check, radio, sous-menu,
séparateurs, raccourcis), Context Menu, Tabs, Accordion, Collapsible,
Breadcrumb, Pagination, Command, Calendar (mois, jour sélectionné, today,
range), Date Picker, Table, Toast / Sonner, Sidebar (expanded 264, bande
d'icônes 56, groupes, items actif / hover, header, footer), Scroll Area,
Resizable.

## Méthode prévue

- Fond, bordure, texte : variables `Semantic` (`card`, `popover`, `border`,
  `muted-foreground`, `sidebar-*`…) ; espacements et rayons : `Spacing` et
  `Radius` ; texte : styles `Text/*` (Geist, `SemiBold` sans espace) ;
  élévation des menus et popovers : `Elevation/2-light` ; feuilles :
  `Elevation/3-light`.
- Auto layout partout, blocs en FILL, variantes par component sets.
- `Button` : absent à ce stade ; version provisoire à prévoir, à remplacer par
  celle de l'agent A.

## Reprise

Relancer quand le quota ou le plan le permet : inspecter d'abord la section
x = 4000 pour ne pas refaire l'existant, puis construire famille par famille
(un appel `use_figma` par famille, vérification par capture).
