# 04 — Inspirations UI et direction artistique

> **Statut des sources.** Relevé du 1er décembre 2026, sur le HTML et le CSS
> servis par `recent.design`, `wabi.ai/?ref=seesaw` et `macro.com`
> (feuilles `app-*.css`, `october-page.css`, `wabi-pages-*.css`, `main-*.css`,
> `HomepageSections-*.css`, `cream-preview-*.css`).
>
> - Les valeurs sans marque sont **mesurées** dans le CSS (fréquences,
>   variables `:root`).
> - Une valeur marquée « ~ » est **dérivée ou conservée** : conversion
>   `oklch` → hex arrondie, ou choix propre à Jean-Claude non mesuré.
> - Les trois sites compilent leur CSS en classes atomiques (StyleX pour
>   recent.design et Wabi). Les valeurs ci-dessous sont celles qui reviennent
>   dans les feuilles ; les composants précis n'ont pas été rendus dans un
>   navigateur (aucune capture), donc les **dimensions de composants** (hauteur
>   de ligne, largeur de sidebar) restent « ~ ».

Faits produit, sources : [Macro — Google Cloud](https://cloud.google.com/customers/macro?hl=id),
[Macro — Product Hunt](https://www.producthunt.com/p/macro-workspace/macro-7),
[Wabi — TechCrunch](https://techcrunch.com/2026/09/29/ai-powered-app-maker-wabi-pivots-to-a-messaging-experience/),
[Wabi — App Store](https://apps.apple.com/us/app/wabi/id6747768928).

---

## 1. Analyse par site

### 1.1 recent.design — minimalisme

Galerie « The best design inspiration on the Internet » : barre latérale
fixe (logo, section « Browse » : Design, Launch Videos, Websites, OG Images,
App Screenshots, App Icons, Resources, Tools, Skills, Jobs), filtres en
ligne (All, Web, Interface, Branding, Motion, Illustration, Posters, Print),
grille de vignettes, bloc « Design jobs » en pied de colonne.

| Axe                  | Mesuré                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------- |
| Palette              | Fond `#FFFFFF`, texte `#0B0B0B`, `oklch(15% 0 0)` (~`#1A1A1A`) en variante ; surfaces `oklch(97% 0 0)` (~`#F5F5F5`) et `oklch(94% 0 0)` (~`#EDEDED`) ; texte secondaire `oklch(0% 0 0 / .486)` ; **aucune couleur de marque** ; teintes d'état (vert `oklch(70% .27 145)`, rouge `oklch(62% .29 25)`, jaune `oklch(86% .21 95)`, bleu `oklch(66% .246 260)`) réservées aux pastilles |
| Typographie          | **Inter variable** (+ Departure Mono, une mono, pour de petits libellés : **non reprise**, Geist sans uniquement). Corps **13 px**, `line-height` 1.4 (1.35 à 1.5 selon le bloc), poids **400 et 500 seulement**, `strong` à 500. Échelle : 9, 11, 13, 16, 17, 18, 20, 28, 32, 48 px. Suivi : `-0.0175em` sur les titres |
| Espacements, densité | Pas de 4 : `gap` 2, 4, 6, 8, 16, 20, 24, 32, 40, 48 ; paddings 4, 5, 8, 16, 24, 32 ; gouttière de page 16 (mobile), 32 dès 640 px |
| Rayons               | 2, 3, 4, 8, 10, 12, 16, 18 px ; `9999px` pour les pastilles ; 50 % pour les avatars                    |
| Bordures, ombres     | **Le filet est un anneau d'ombre**, pas une bordure : `0 0 0 .5px rgb(0 0 0 / .08)`. Filets `oklch(0% 0 0 / .063 → .153)`, 1 px ou 1,5 px en `inset`. Carte : `0 1px 3px /.06, 0 4px 12px /.05, 0 0 0 1px /.04`. Popover : `0 2px 5px /.06, 0 10px 24px /.07, 0 0 0 1px /.03` |
| Blanc                | Moteur principal ; sélection de texte `#0000001F`                                        |
| Motion               | Durées `.12 s` (survol), `.15`, `.18`, `.2`, `.28`, `.3`, `.5 s` ; courbes `cubic-bezier(.2, 0, 0, 1)`, `(.4, 0, .2, 1)`, `(.16, 1, .3, 1)`, `(.65, 0, .35, 1)` ; clignotement de curseur de saisie ; tout à `0s` sous `prefers-reduced-motion` |
| Layout               | Sidebar + zone centrale ; conteneurs bornés 492, 512, 600, 660 px ; menu `max-width: min(520px, 100vw - 24px)` |
| Composants signature | Pastille « new » dans la nav ; **point actif** à droite de l'entrée courante dans la sidebar ; compteur « 10 slides » en légende de vignette ; en-têtes de section en petit libellé |
| Ton                  | Sobre, factuel, presque muet                                                             |

À retenir : le filet à 0,5 px en anneau d'ombre, le point actif dans la
sidebar, les 13 px de corps et les poids 400/500.

### 1.2 wabi.ai — collaboratif, chaleureux

Page marketing « The AI that organizes your life into one place ». Faits :
messagerie multijoueur, fils agentiques par tâche, apps générées à côté du
fil ([TechCrunch](https://techcrunch.com/2026/09/29/ai-powered-app-maker-wabi-pivots-to-a-messaging-experience/)).
La page présente des maquettes de téléphone et des widgets, avec le slogan
« More of what you want to do. Less of what you have to. »

| Axe                  | Mesuré                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------- |
| Palette              | **Neutre, pas de dégradé violet** : encre `#191919`, toile `#FFFFFF`, papier `#F0F0F0`, carte `#FAFAFA`, chaud `#FAF9F7`, gris `#737373`, `#5B5B5B` (encre 2), `#8D8D8D` (encre 3) ; sombres `#191919` / `#0F0F0F` ; seul accent franc `#246BFE` ; accents rares `#8D4854`, `#74838E`. Encre translucide : `.07`, `.14`, `.40`, `.60`, `.70` ; filets `rgba(25,25,25,.12)` et `.07` |
| Typographie          | **Selecta** (sans géométrique, titres) + **Kalice** (serif d'accent) + une cursive manuscrite ponctuelle. Titres `clamp(40px, 6.6vw, 88px)`, `line-height` .96-.99, **suivi `-0.04em`** ; corps 14 px (le plus fréquent), 15, 16 ; petits textes 10-13 px ; poids **500** (dominant), 400, 300 |
| Espacements, densité | Gouttière `clamp(20px, 4vw, 44px)` ; largeur de contenu `1180px` ; écarts de widgets 15-24 px ; tuiles 158 à 380 px |
| Rayons               | **Pilules** (`999px`, la valeur dominante) et cercles ; sinon 8, 13, 16, 20, 22 px (widgets 13/16, cartes 22) |
| Bordures, ombres     | Filet fin ; feuille : `0 1px 2px rgba(25,25,25,.04), 0 12px 28px -12px rgba(25,25,25,.14)` ; effet verre : `backdrop-filter: blur(20px) saturate(1.4)` ; boutons `rgba(25,25,25,.92)` avec reflets `inset` blancs |
| Motion               | `400 ms` en `cubic-bezier(.25, 1, .5, 1)` (courbe « wabi ») pour les changements d'état ; `360 ms` opacité + `420 ms` transformation en `(.22, 1, .36, 1)` ; fondus `180-240 ms` ; survol `140-160 ms` ; **courbe à dépassement** `cubic-bezier(.16, 1.42, .4, 1)` pour les apparitions « pop » ; mouvement coupé sous `prefers-reduced-motion` |
| Layout               | Hero centré, téléphone en maquette, sections empilées avec sélecteur de cas d'usage ; nav fixe 98-124 px |
| Composants signature | Maquette de téléphone avec dégradé blanc en bas ; widgets en tuiles ; bouton verre avec halo (`mgb-btn`) |
| Ton                  | Chaleureux, direct, un peu joueur                                                        |

Correction par rapport à l'hypothèse initiale : pas de violet, rose ou pêche
saturés. Wabi est **monochrome chaud** avec un seul bleu, et la chaleur vient
de la typographie, des pilules et du mouvement.

À retenir : le bleu unique (`#246BFE`), les rayons en pilule, le suivi serré
des titres, la courbe à dépassement pour l'orbe et les suggestions. À ne pas
reprendre : le côté réseau social, le verre flouté sur la chrome courante.

### 1.3 macro.com — interface pure

Page « A new kind of office suite. Macro replaces 27+ apps with one connected
workspace for humans and agents. » Navigation : Home, Mail, Chat, Tasks,
Calendar, Docs, CRM, Calls. Faits : un fil « Home » priorisé avec tri au
clavier, recherche instantanée, mentions croisées, chat IA central
([Product Hunt](https://www.producthunt.com/p/macro-workspace/macro-7)).

| Axe                  | Mesuré                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------- |
| Palette              | **Papier chaud**, pas un gris froid. Clair : surface 0 `#F3EFE8`, surface 1/chrome `#F8F6F3`, surface 2 `#FAF9F8`, surface 3 `#FBFAFA`, surface 4 `#FCFCFC` ; encre `#1D1C1A` ; texte `#54524F` (muted), `#6A6762` (subtle), `#8F8C86`, `#A29F98` (placeholder) ; filets `#D7D2CA` et `#E4DFD7` ; survol `#1D1C1A0A`, actif 6 % d'encre, sélection 8 % d'accent. Sombre : surfaces `oklch(17% 0 0)` (~`#121212`), 19,5 % (~`#161616`), 21,2 % (~`#1A1A1A`), 22,8 % (~`#1E1E1E`), 24,5 % (~`#222222`) ; encre `#FFFFFF`, muted `#AAAAAA`, filet `#FFFFFF14`, survol `#FFFFFF08`. Accent : clair = l'encre elle-même `oklch(20% .004 70)`, sombre `oklch(70% .12 250)` (bleu). Palette d'états OKLCH : rouge 50 %/75 % L, vert, bleu, ambre, etc. |
| Typographie          | **Inter variable** pour l'interface ; **Roboto Slab variable** (serif, poids très léger 315-320) pour les titres de la vitrine. Interface : 11, 12, 13, 14, 15, 16 px, corps **13-14 px** ; titres 28 et 40 px ; poids 370, 500, 550, 600, 700 ; suivi **`-0.035em`** sur les titres, `.08-.14em` sur les petites capitales ; `line-height` 1.4 (interface), 1.6-1.8 (texte long) |
| Espacements, densité | Dense : lignes de 20 et 24 px de `line-height`, rembourrages 14 px ; colonnes de lecture 434, 540, 660, **720**, 760, 920 px |
| Rayons               | `999px` (pilules, le plus fréquent), 50 %, 6, 8, 10, 16, 24 px                           |
| Bordures, ombres     | `inset 0 0 0 1px var(--graphic-edge)` (filet en anneau) ; panneau flottant `0 10px 40px -12px #1D1C1A26` ; le reste `none` |
| Motion               | Courbe `cubic-bezier(.22, 1, .36, 1)` (la plus utilisée), `(.2, .8, .2, 1)`, ressort `(.18, 1.15, .36, 1)` ; `transform .18s`, panneau `.22s`, variable `--transition: .5s` pour les remplissages ; beaucoup de `transition: none` : l'interface applicative est quasi immobile |
| Layout               | Chrome latérale + zone centrale ; en-tête flottant à pilule ; raccourcis clavier affichés en dock sous le chat |
| Composants signature | Pilule d'en-tête avec CTA ; dock de raccourcis du chat ; fil « Home » priorisé ; thème clair/sombre natif (`light-dark()`) |
| Ton                  | Pragmatique, technique, orienté productivité                                              |

À retenir : le **papier chaud** (`#F3EFE8` → `#F8F6F3` → `#FCFCFC`, la
couche la plus haute étant la plus claire), l'encre brune `#1D1C1A`, le
filet en anneau, les sombres neutres étagés sur 5 niveaux, l'accent qui est
l'encre en clair. À adapter : le vocabulaire (§13.4.4 de `400-produit.md`).

---

## 2. Tableau comparatif

| Critère             | recent.design          | Wabi                           | Macro                          | Jean-Claude (cible)             |
| ------------------- | ---------------------- | ------------------------------ | ------------------------------ | ------------------------------- |
| Intention           | Contempler             | Se coordonner                  | Travailler vite                | Penser, capturer, retrouver     |
| Fond clair          | `#FFFFFF`              | `#FFFFFF` / `#F0F0F0`          | `#F3EFE8` (papier chaud)       | Papier chaud                    |
| Encre               | `#0B0B0B`              | `#191919`                      | `#1D1C1A`                      | `#1D1C1A`                       |
| Couleur vive        | Aucune                 | `#246BFE`                      | Aucune en clair, bleu en sombre | Un bleu (`primary`)             |
| Police              | Inter (+ mono)         | Selecta + Kalice               | Inter (+ Roboto Slab vitrine)  | **Geist sans seule**            |
| Corps               | 13 px                  | 14 px                          | 13-14 px                       | 15 mobile, 14 desktop           |
| Poids               | 400, 500               | 500 dominant                   | 370 à 600                      | 400, 500, 600                   |
| Rayons              | 4-18, pilule           | pilule, 13-22                  | pilule, 6-24                   | 6 / 10 / 16 / 22 / pilule       |
| Filet               | Anneau .5 px           | Anneau + 1 px                  | Anneau 1 px                    | Anneau 1 px                     |
| Ombres              | Fines, 3 niveaux       | Feuille douce                  | Une seule, panneau flottant    | Presque aucune                  |
| Motion              | 120-300 ms, `(.2,0,0,1)` | 140-460 ms, `(.25,1,.5,1)`, dépassement | 180-500 ms, `(.22,1,.36,1)` | Sobre, dépassement sur l'orbe   |
| Navigation          | Sidebar                | Hero + sections                | Sidebar + pilule               | Sidebar (expanded), onglets (compact) |
| Titres              | -0.0175em              | -0.04em                        | -0.035em                       | -0.03em                         |

---

## 3. Direction artistique recommandée : « Calme actif »

Une interface **qui s'efface** (Macro), tenue par **le papier chaud, le
vide et le filet en anneau** (Macro, recent.design), avec **un seul bleu**
et des **pilules** (Wabi) concentrés sur l'assistant et le vocal. L'utilisateur
doit sentir une présence, pas un tableau de bord.

Contraintes respectées : Geist **sans** uniquement (jamais Geist Mono, y
compris pour les heures et les nombres : `tabular-nums`), Tailwind + shadcn,
thèmes clair et sombre. Les trois sites utilisent soit Inter, soit une
sans propriétaire, soit une serif : aucun n'impose de changer de famille, et
l'usage d'une mono par recent.design est volontairement écarté.

### 3.1 Palette — tokens

Noms shadcn, conformément à `200-app.md` (la palette de `useTheme()` reste la
seule source). Attention au faux ami : `primary` = la couleur de marque
(l'ancien `accent` de `@jc/design`) ; `accent` shadcn = fond de survol.
Valeurs à confronter à `@jc/design` avant intégration.

| Token                  | Clair      | Sombre       | Origine / usage                                       |
| ---------------------- | ---------- | ------------ | ----------------------------------------------------- |
| `background`           | `#F8F6F3`  | `#121212`    | Macro surface 1 ; sombre ~ Macro 17 % L                |
| `card`                 | `#FFFFFF`  | `#1A1A1A`    | Clair ~ (au-dessus du papier, comme Macro surface 4 `#FCFCFC`) ; sombre ~ Macro 21 % L |
| `foreground`           | `#1D1C1A`  | `#EDEDED`    | Macro `ink` ; sombre ~ (Macro utilise `#FFF`, adouci)  |
| `text-strong`          | `#2C2C2B`  | `#F5F5F3`    | Déjà imposé par `200-app.md`                           |
| `muted`                | `#F3EFE8`  | `#161616`    | Macro surface 0 ; sombre ~ Macro 19,5 % L              |
| `muted-foreground`     | `#6A6762`  | `#AAAAAA`    | Macro `content-2` et muted sombre (AA à vérifier sur `background`) |
| `border`               | `#E4DFD7`  | `#2A2A2A`    | Macro `edge-muted` ; sombre ~ `#FFFFFF14` sur `#121212` aplati |
| `input`                | `#D7D2CA`  | `#333333`    | Macro `edge` ; sombre ~                                |
| `accent` (survol)      | `#EFEBE4`  | `#1E1E1E`    | ~ Macro survol `#1D1C1A0A` aplati ; sombre ~ 22,8 % L  |
| `primary`              | `#246BFE`  | `#6C9BFF`    | Wabi `#246BFE` ; sombre ~ éclairci (Macro : bleu `oklch(70% .12 250)`) |
| `primary-foreground`   | `#FFFFFF`  | `#0B1220`    | ~                                                      |
| `suggestion`           | `#EAF0FF`  | `#14203F`    | ~ teinte de `primary` à 8-10 % (Macro : sélection 8 %) |
| `destructive`          | `#C6382E`  | `#F0716A`    | ~ Macro rouge 50 % / 75 % L, converti                  |
| `success`              | `#2E7D55`  | `#5CC48A`    | ~ Macro vert 46 % / 75 % L, converti                   |
| `ring`                 | `#246BFE`  | `#6C9BFF`    | Focus clavier = `primary`                              |

Changement par rapport à la première version : `primary` passe de `#3B5BDB`
(supposé) à `#246BFE` (mesuré chez Wabi), et le fond clair passe de
`#FBFAF8` à `#F8F6F3` (mesuré chez Macro). Le sombre devient **neutre**
(`#121212`), plus bruni.

Règle : une seule couleur chromatique à l'écran à la fois (`primary`). Les
dossiers se distinguent par un petit point de couleur, pas par un fond. Dans
les deux thèmes, la couche la plus haute (cartes, saisie) est la plus claire.

### 3.2 Typographie — Geist (sans)

Une seule famille, variable. Poids utilisés : 400, 500, 600 (Macro descend
jusqu'à 370 ; Geist variable le permet, mais 400 suffit au corps).

| Rôle        | Taille / interligne | Poids | Suivi    | Repère mesuré                         |
| ----------- | ------------------- | ----- | -------- | ------------------------------------- |
| `display`   | 32 / 36             | 500   | -0,035 em | Macro -0.035em, Wabi -0.04em           |
| `title`     | 22 / 28             | 500   | -0,02 em | recent.design -0.0175em                |
| `heading`   | 17 / 24             | 600   | -0,01 em | recent.design 17 px                    |
| `body`      | 15 / 22             | 400   | 0        | mobile ; 14 / 20 en `expanded`         |
| `body-chat` | 16 / 25             | 400   | 0        | Macro texte long 1.6-1.8               |
| `label`     | 13 / 18             | 500   | 0        | 13 px = corps de recent.design et Macro |
| `caption`   | 12 / 16             | 400   | +0,01 em | 11-12 px chez les trois                |

Les heures, compteurs et durées utilisent `font-variant-numeric: tabular-nums`
de Geist, pas une mono. Pas de serif : Roboto Slab (Macro) et Kalice (Wabi)
sont des polices de vitrine, pas d'application.

### 3.3 Espacement

Pas de 4 (recent.design : 2, 4, 6, 8, 16, 20, 24, 32, 40, 48). Échelle :
4, 8, 12, 16, 24, 32, 48, 64.

- Gouttière d'écran : 16 (compact, comme recent.design), 24 puis 32
  (`expanded`, recent.design passe à 32 dès 640 px)
- Rythme vertical entre blocs : 24 ; entre sections : 48
- Ligne de liste (conversation, tâche) : ~52 pt de haut, jamais sous
  `MIN_TOUCH_TARGET` (44). En `expanded`, ~36 pt (densité Macro, non mesurée)
- Colonne de lecture du chat : `maxWidth` **720** (Macro : 720 mesuré)
- Sidebar : ~264 (expanded, non mesurée)

### 3.4 Rayons

| Jeton   | Valeur | Repère mesuré                               | Usage                          |
| ------- | ------ | ------------------------------------------- | ------------------------------ |
| `sm`    | 6      | Macro 6                                     | Pastilles carrées, badges      |
| `md`    | 10     | Macro 10, recent.design 10                  | Boutons, champs                |
| `lg`    | 16     | Macro 16, Wabi 16, recent.design 16         | Cartes, suggestions            |
| `xl`    | 22     | Wabi 22, Macro 24                           | Feuilles modales, panneaux     |
| `full`  | 999    | Pilule : valeur dominante chez Wabi et Macro | Saisie du chat, boutons d'action, orbe, avatars |

`lg` passe de 14 à 16 et `xl` de 20 à 22, alignés sur les valeurs relevées.

### 3.5 Élévation

Hiérarchie par le **filet en anneau**, pas par l'ombre (les trois sites).

| Niveau | Rendu clair                                                                 | Rendu sombre                              | Usage                  |
| ------ | --------------------------------------------------------------------------- | ----------------------------------------- | ---------------------- |
| 0      | Aucun                                                                       | Aucun                                     | Fond                   |
| 1      | Anneau `0 0 0 1px` couleur `border`                                         | Idem                                      | Cartes, saisie         |
| 2      | `0 1px 3px rgb(0 0 0 / .06), 0 4px 12px rgb(0 0 0 / .05), 0 0 0 1px rgb(0 0 0 / .04)` (recent.design) | Anneau + fond `card` plus clair | Menus, popovers        |
| 3      | `0 10px 40px -12px #1D1C1A26` (Macro) ou `0 1px 2px rgba(25,25,25,.04), 0 12px 28px -12px rgba(25,25,25,.14)` (Wabi) | ~ même forme, alpha ×3 | Feuille modale, palette de commandes |

Pas de flou d'arrière-plan sur la chrome courante ; le verre
(`blur(20px) saturate(1.4)` chez Wabi) est au plus admissible sur la
surcouche vocale (~, à arbitrer).

### 3.6 Motion

- Durées : 120 ms (survol, recent.design), 180 ms (apparition), 280-320 ms
  (panneau), 400 ms (changement d'état d'un composant, Wabi)
- Courbes : `cubic-bezier(.2, 0, 0, 1)` par défaut (recent.design) ;
  `cubic-bezier(.22, 1, .36, 1)` pour les entrées de panneau (Macro, Wabi)
- **Dépassement** `cubic-bezier(.16, 1.42, .4, 1)` (Wabi, « pop »)
  réservé à l'orbe vocal et à l'arrivée d'une suggestion
- Respecter `prefers-reduced-motion` : tout à 0 s, fondu seul (les trois
  sites le font)
- L'interface applicative reste presque immobile (Macro : `transition: none`
  sur la majorité des éléments) ; le mouvement signale un changement d'état

---

## 4. Principes UI en 8 points

1. **L'interface s'efface.** Le contenu (la conversation, la tâche) est
   l'objet ; la chrome ne se remarque pas. Pas de bandeau, pas de dégradé de
   décoration.
2. **Le vide sépare, le filet délimite.** Espace et filet en anneau avant
   toute ombre, tout fond coloré.
3. **Une seule couleur vive.** `primary` signale l'assistant et l'action
   principale ; tout le reste est neutre chaud.
4. **L'assistant propose, il n'exécute pas (§12.1).** Une suggestion est une
   carte `suggestion` avec deux gestes : accepter, ignorer. Jamais un état
   « fait ».
5. **Capture sans friction (§13.4.1).** Un champ de saisie toujours présent
   (pilule), et le micro à côté ; jamais « dans quel dossier ? » à la
   création.
6. **L'artefact à côté du fil.** Sur grand écran, la todoliste ou
   l'événement proposé s'ouvre à côté de la conversation ; sur mobile, en
   feuille. Même contenu, deux dispositions (`useBreakpoint()`).
7. **Plusieurs dossiers, toujours cochables (§5.2, A.1).** Tout rangement
   affiche des cases, pas un sélecteur unique. Les dossiers se voient par un
   point de couleur.
8. **Vocabulaire courant.** « Dossier », jamais « tag » ni « graphe » ; mentions
   `@` rendues comme des pastilles lisibles, pas comme du jargon.

Un détail à reprendre de recent.design : l'entrée courante de la sidebar
porte un **point actif** à droite, plutôt qu'un fond plein.

Rappel de portée : la palette de commandes (Cmd+K), le dock de raccourcis
sous le chat (Macro) et les raccourcis clavier servent le web et le desktop ;
ils ne sont **pas** dans le périmètre du sprint, à arbitrer par une décision
`ui-decision` avant tout développement.

---

## 5. Vocal « Jarvis »

Le vocal est **une porte d'entrée, pas un mode** (`400-produit.md`, §12.3,
A.12) : la voix alimente la même conversation que le clavier, pas d'écran ni de
fil séparé. Le design ci-dessous est donc une **surcouche sur le chat**, pas une
destination.

### 5.1 L'orbe

Un cercle unique, couleur `primary` (`#246BFE` en clair), dégradé radial
interne subtil (clair → ~12 % plus sombre) et halo diffus. Il remplace
l'icône micro dans la saisie (petit, 28 pt) et grandit en surcouche plein
écran à l'activation (160-200 pt). Pas de forme anthropomorphe, pas de visage.

Le visualiseur est l'orbe lui-même : sa **taille** suit l'amplitude du signal
(échelle 1,0 à 1,25), sa **bordure** ondule légèrement. Pas de barres
d'égaliseur : l'orbe est la seule métaphore.

Matière : l'orbe est le seul endroit où l'on s'autorise des reflets internes,
dans l'esprit des boutons de Wabi (`inset` blanc en haut, `inset` sombre en
bas, halo coloré `0 1px 3px` de la teinte). Aucun autre composant n'en reçoit.

### 5.2 États

| État         | Orbe                                                            | Texte affiché            | Retour                    |
| ------------ | --------------------------------------------------------------- | ------------------------ | ------------------------- |
| Repos        | Petit, fixe, dans la saisie                                     | —                        | —                         |
| Écoute       | Grand, respire avec l'amplitude de la voix de l'utilisateur ; apparition en dépassement (`.16, 1.42, .4, 1`, ~320 ms) | Transcription en direct  | Léger tic haptique au début (mobile) |
| Réflexion    | Taille stable, halo qui pulse lentement (~1,2 s, durée d'animation relevée chez recent.design), teinte plus froide | « Je réfléchis… » discret | —                         |
| Parle        | Pulse selon l'amplitude de la synthèse vocale                   | Réponse écrite qui défile | —                         |
| Erreur       | Orbe grisé, une ligne : « Je n'ai pas bien entendu. »           | Bouton « Réessayer »     | Haptique d'erreur         |

Les transitions entre états durent 200-320 ms en `(.22, 1, .36, 1)` ; avec
`prefers-reduced-motion`, l'orbe change de teinte sans mouvement. Le
curseur de saisie qui clignote en deux temps (recent.design,
`input-caret-blink`) peut servir d'indicateur « j'écoute » sur la saisie
quand l'orbe est réduit.

### 5.3 Transcription

- Elle apparaît **dans le fil**, sous forme de bulle utilisateur qui se
  construit mot à mot (texte provisoire en `muted-foreground`, figé en
  `foreground` à la fin de la phrase).
- Le message dicté est un message comme un autre : modifiable avant envoi si
  l'utilisateur a désactivé l'envoi automatique.
- La réponse de l'assistant est écrite **et** lue : `inputMode` ne sert qu'à
  décider de la lecture à voix haute.
- Les propositions (todolistes, événements) restent des cartes de suggestion à
  accepter d'un geste : la voix ne contourne pas §12.1. Dire « oui, ajoute »
  est un geste d'acceptation valable, mais l'assistant ne l'exécute jamais
  sans suggestion préalable visible.

### 5.4 Interruption

- **Barge-in** : si l'utilisateur parle pendant que l'assistant parle, la
  synthèse s'arrête en moins de ~200 ms, l'orbe repasse en écoute, la réponse
  coupée reste visible dans le fil (marquée interrompue).
- **Geste** : toucher l'orbe interrompt ; toucher à nouveau relance l'écoute.
- **Annulation** : glisser vers le bas (mobile) ou `Échap` (desktop) ferme la
  surcouche sans rien envoyer.
- La détection de fin de parole doit tolérer les pauses de réflexion
  (~1,2 s de silence) ; à régler par test humain (§4.3).

### 5.5 Mobile et desktop

| Aspect        | Mobile (`compact`)                                              | Desktop / web (`expanded`)                              |
| ------------- | --------------------------------------------------------------- | ------------------------------------------------------- |
| Déclenchement | Appui sur le micro de la saisie ; maintien = push-to-talk        | Clic sur le micro, ou raccourci (`Espace` maintenu hors saisie) |
| Surcouche     | Feuille plein écran, orbe centré en bas du pouce                | Panneau compact ancré en bas de la colonne de chat (720 max), le fil reste visible |
| Transcription | Sous l'orbe, 2-3 lignes                                         | Dans le fil, à sa place habituelle                      |
| Retour        | Haptique à l'écoute et à l'erreur                               | Aucun, indicateur d'enregistrement visible (onglet, micro) |
| Arrière-plan  | Selon plateforme : mains libres avec écran verrouillé non prévu au sprint | Reste actif tant que l'onglet est ouvert                |
| Permissions   | Demande micro contextuelle, explication d'une phrase avant la demande système | Idem, via le navigateur                                 |

Le mode « conversation continue » (mains libres, boucle écoute/parole sans
appui) est une extension possible, **hors périmètre du sprint** : le
push-to-talk et le toucher-pour-parler suffisent à la démonstration.

---

## 6. Suites proposées

1. Confronter les tokens du § 3.1 à `@jc/design` ; ne reprendre que les écarts
   utiles (surtout `primary` `#246BFE` et le fond `#F8F6F3`).
2. Valider visuellement (captures) les « ~ » restants : largeur de sidebar,
   hauteur de ligne en `expanded`, contraste AA de `muted-foreground`,
   teintes sombres de `primary` et `suggestion`.
3. Consigner dans `docs/SUIVI-BACKLOG.md` les points non tranchés (Cmd+K,
   dock de raccourcis, mains libres, détection de fin de parole, verre sur la
   surcouche vocale) avant de les développer.
