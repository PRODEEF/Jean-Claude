---
name: Jean-Claude
description: Assistant conversationnel et second cerveau personnel — web, iOS, Android, desktop.
colors:
  azur: "#0F76DA"
  azur-chosen: "#107FEA"
  azur-soft: "#E3E4FC"
  ink: "#18181B"
  ink-strong: "#2C2C2B"
  ink-muted: "#646874"
  paper: "#FFFFFF"
  paper-sunken: "#F2F3F7"
  paper-sidebar: "#F8F9FC"
  paper-rail: "#F2F3FA"
  line: "#E5E8F0"
  list-soft: "#DDF3E4"
  shared-soft: "#FCEBD0"
  danger: "#DC2626"
  success: "#16A34A"
  switch-on: "#00FF88"
  switch-off: "#FF0033"
  night: "#191919"
  night-surface: "#252525"
  night-sidebar: "#262626"
  night-elevated: "#2B2B2B"
  night-line: "#3B3B3B"
  night-ink: "#E6E6E6"
  night-ink-muted: "#A1A1AA"
  night-accent: "#818CF8"
  night-accent-soft: "#242745"
typography:
  display:
    fontFamily: "Arial, Helvetica, sans-serif"
    fontSize: "24px"
    fontWeight: 500
    lineHeight: 1.3
  title:
    fontFamily: "Arial, Helvetica, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "Arial, Helvetica, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  body-small:
    fontFamily: "Arial, Helvetica, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Arial, Helvetica, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.35
rounded:
  sm: "6px"
  md: "10px"
  lg: "16px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  xxl: "32px"
  xxxl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.azur}"
    textColor: "{colors.paper}"
    rounded: "{rounded.sm}"
    height: "40px"
    padding: "8px 16px"
  button-outline:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    height: "40px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    height: "40px"
  bubble-user:
    backgroundColor: "{colors.azur-soft}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "12px 16px"
  card:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.md}"
    padding: "16px"
  input:
    backgroundColor: "{colors.paper-sunken}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "44px"
  sidebar-item-active:
    backgroundColor: "{colors.azur-soft}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
---

# Design System : Jean-Claude

> État au 2 décembre 2026, relevé sur le code (`packages/design`, `apps/app`) et
> sur les captures de `design-audit/before/`. Ce fichier décrit **l'existant** :
> les évolutions proposées sont dans `design-audit/PLAN.md` et n'entrent ici
> qu'une fois validées par Yann.

## Overview

**Étoile du Nord : « Le carnet bien tenu »**

Jean-Claude est un outil qu'on ouvre dix fois par jour pour noter, retrouver et
ranger. Son interface est celle d'un carnet clair et ordonné : beaucoup de
blanc, une seule couleur vive (l'azur de l'assistant), du texte noir doux, et
aucune décoration qui ne porte pas d'information. L'utilisateur écrit, le
système range ; l'écran ne doit jamais demander d'effort de lecture.

Le produit vise le grand public sans prérequis technique (§13.4.4) : les
modèles sont ChatGPT, Claude et Perplexity pour la conversation, Things 3 et
Todoist pour les listes, Calendrier iOS pour l'agenda (§4.2). L'identité tient
dans la retenue, pas dans l'effet.

**Caractéristiques clés :**

- Fond blanc, surfaces gris très clair, une seule couleur d'accent.
- L'accent est **choisi par l'utilisateur** (8 teintes, §4.5) : rien ne doit
  dépendre de l'azur en particulier.
- Arial partout, sur les quatre plateformes.
- Clair et sombre, résolus par `ThemeProvider`.
- Densité moyenne : lisible sur téléphone, pas de tableau de bord sur desktop.

## Colors

Une palette neutre zinc, une couleur d'assistant, deux teintes d'aplat par type
d'élément d'agenda.

### Primary

- **Azur de l'assistant** (#0F76DA affiché, pour #107FEA choisi ; sombre #818CF8) : boutons principaux,
  pastille du logo, élément actif, bandeau du jour courant dans l'agenda,
  liens. Remplacé par la couleur choisie dans les réglages. En thème clair,
  `buildPalette` l'assombrit juste assez pour qu'un texte blanc s'y lise à
  4,5:1 (décision A1, 2 décembre) : −7 % pour l'azur, −18 % au plus pour l'ambre,
  rien pour le bleu et le rose. L'aplat voilé garde la teinte choisie.
- **Azur voilé** (#E3E4FC ; sombre #242745) : bulle de l'utilisateur, fond de
  l'élément sélectionné dans la barre latérale. Calculé par `softenAccent()`
  à partir de la couleur choisie.

### Secondary

- **Vert liste** (#DDF3E4) et **Sable partagé** (#FCEBD0) : aplats qui
  distinguent, dans l'agenda, une liste et un événement d'espace d'un
  rendez-vous. Fixes : la couleur d'assistant ne les change pas.

### Neutral

- **Encre** (#18181B) : texte courant.
- **Encre forte** (#2C2C2B) : texte en semi-gras (titres, intitulés de
  listes). Un cran moins dur que l'encre, qui écrase à cette graisse.
- **Encre, thème sombre** (#E6E6E6) : un gris très clair et non un blanc pur, qui
  éblouit sur fond sombre (demande de Yann, 4 décembre) ; 11:1 ou plus sur chaque
  fond, testé.
- **Encre douce** (#646874 ; sombre #A1A1AA) : textes secondaires, légendes,
  en-têtes de section. Au moins 4,5:1 sur chaque fond (testé dans `@jc/design`).
- **Papier** (#FFFFFF ; sombre #191919) : fond des écrans.
- **Papier creusé** (#F2F3F7 ; sombre #252525) : champs de saisie, bulles,
  bandes Matin / Après-midi / Soir.
- **Barre latérale** (#F8F9FC ; sombre #262626) et **bande d'icônes**
  (#F2F3FA ; sombre #262626) : en thème sombre, la barre est plus claire que
  le fond, comme dans les applis de référence (décision de Yann, 4 décembre).
- **Trait** (#E5E8F0 ; sombre #3B3B3B) : bordures de cartes et séparateurs.

### Calendrier : couleur par défaut

Un rendez-vous ou une liste sans couleur choisie prend la **couleur d'assistant**
(aplat voilé), en clair comme en sombre ; seul l'événement d'un espace partagé
garde son ambre. Le vert « liste » est abandonné (Yann, 4 décembre).

### Pastilles d'état (barre latérale)

Un point de 6 pt, sans chiffre, trois couleurs littérales (jamais celle de
l'assistant) : **bleu**, la balle est chez l'utilisateur (question sans réponse,
invitation à traiter) ; **orange**, du nouveau (messages, mails, groupe non
lus) ; **vert**, c'est fait (toutes les listes de la conversation terminées).
Le bleu l'emporte sur l'orange, qui l'emporte sur le vert ; un dossier ou une
section repliée montre la plus pressante de ce qu'elle contient. Le **rouge**
est réservé à une vraie panne. Chaque couleur tient 3:1 sur les fonds de la
barre (testé). Décision de Yann, 4 décembre.

### Fonctionnelles

- **Danger** (#DC2626), **Succès** (#16A34A).
- **Interrupteur** ON #00FF88 / OFF #FF0033 : aplats volontairement francs,
  demandés par Yann le 27 novembre pour lire l'état sans hésiter.

### Named Rules

**La règle de la couleur unique.** L'accent est la seule couleur vive d'un
écran ; tout le reste est en niveaux de gris ou en aplats voilés.

**La règle de la couleur prêtée.** L'accent appartient à l'utilisateur. Aucune
couleur ne s'écrit en dur dans un écran : tout passe par `useTheme().palette`
ou par les classes NativeWind qui pointent vers les variables CSS.

## Typography

**Police unique :** Arial (Helvetica en repli sur le web).

**Caractère :** neutre, familière, lisible à petite taille. Elle laisse le
contenu de l'utilisateur au premier plan.

### Hiérarchie observée

- **Accueil** (500, 20 px) : la phrase d'ouverture de l'écran d'accueil.
- **Titre d'écran** (600, 16–17 px) : en-tête « Mes listes », « Réglages »,
  titre de conversation.
- **Titre de carte** (600, 14–16 px) : « 19h00 Courses », sections des réglages.
- **Corps** (400, 16 px sur téléphone, 14 px au-delà de 640 px) : messages,
  tâches, champs.
- **Légende** (400–500, 12 px) : descriptions, métadonnées, en-têtes de
  section de la barre latérale.
- **Micro** (10–11 px, valeurs arbitraires) : 15 occurrences, à résorber.

### Named Rules

**La règle du texte qui ne rétrécit pas.** Les composants copiés de shadcn
réduisent le texte de 16 à 14 px au-delà de 640 px (`sm:`). Sur une tablette
tenue à la main, c'est l'inverse de ce qu'il faut : à surveiller.

## Layout

- **Breakpoint unique** : `useBreakpoint()` → `compact` (< 768 pt) ou
  `expanded`. `compact` : en-tête avec bouton de tiroir. `expanded` : rail
  d'icônes de 56 px permanent ; la barre latérale complète s'ouvre d'office à
  partir de 1024 pt, et d'un appui sur le rail en deçà (A2).
- **Colonnes bornées** : fil de conversation et saisie à 640–850 px, listes à
  ~680 px, réglages à ~500 px, centrés.
- **Volet de détail** à droite (Todo, calendrier, proposition), qui pousse le
  centre s'il reste 440 px, sinon passe par-dessus.
- **Rythme** : échelle de 4 (`spacing` de `@jc/design` : 4, 8, 12, 16, 24, 32, 48).
- **Cible tactile** : 44 pt minimum (`MIN_TOUCH_TARGET`).

## Elevation & Depth

Système plat. La profondeur vient des aplats (papier / papier creusé) et des
traits de 1 px, pas des ombres. Les seules ombres sont celles de shadcn sur les
boutons (`shadow-sm shadow-black/5`, quasi invisibles) et celles des menus et
fenêtres flottantes.

### Named Rules

**La règle du trait plutôt que l'ombre.** Une carte se détache par un trait
#E4E4E7 et un rayon de 10 px, jamais par une ombre portée.

## Shapes

- Rayons : 6 px (boutons, éléments de liste), 10 px (cartes, champs), 16 px
  (bulles, grandes cartes), pastille (avatars, segments, bouton d'envoi).
- La saisie est une gélule à bord fin ; le bouton d'envoi est un rond plein.
- La pastille du logo est un carré arrondi bleu portant l'étincelle (`Sparkles`).

## Components

- **Bouton** (`shared/ui/button.tsx`, issu de shadcn) : `default`, `outline`,
  `secondary`, `ghost`, `destructive`, `link`. Trois hauteurs, identiques sur
  toutes les largeurs : `sm` 32 (zone tactile étendue à 44), `default` 40,
  `lg` 44. Désactivé : gris creusé et texte atténué, jamais de transparence.
  Pas d'ombre.
- **Champ** (`shared/ui/input.tsx`) : 40 px, texte 16 px partout, anneau azur
  au focus.
- **Texte** (`shared/ui/text.tsx`) : applique Arial et l'encre forte au
  semi-gras.
- **Saisie de message** (`features/conversation/Composer.tsx`) : gélule grise,
  trombone à gauche, micro et envoi à droite, mention de prudence dessous.
- **Bulle utilisateur** : azur voilé, alignée à droite, rayon 16 px. Le
  message de l'assistant n'a **pas** de bulle : texte plein, à gauche.
- **Carte de proposition** (`SuggestionCard`) : carte bordée, phrase de
  l'assistant, boutons Valider (plein) / Ignorer (contour) de 32 px.
- **Liste fantôme « Proposé »** : cadre en pointillés azur, étincelle, mention
  « Proposé » — la liste que Jean-Claude écrit avant validation.
- **Carte de liste** (`task-list-card.tsx`) : chevron, case, « HHhMM Titre »,
  métadonnées (type, dossier, date), tâches à poignée de glisser.
- **Agenda** : bandeau du jour en majuscules sur aplat azur (aujourd'hui) ou
  gris, bandes Matin / Après-midi / Soir, compteur « 3 à faire ».
- **Barre latérale** (`AppSidebar`) : rail d'icônes + panneau ; sections
  « Mes dossiers », « Mes collaborations », « Récents » repliables.
- **Contrôle segmenté** : gélule grise, segment actif en azur voilé.
- **Interrupteur** : vert / rouge francs.

## Éléments signature à préserver

1. L'étincelle blanche sur carré arrondi azur.
2. La bulle utilisateur azur voilé à droite, la réponse sans bulle à gauche.
3. La couleur d'assistant choisie par l'utilisateur, propagée partout.
4. Le rail d'icônes + la barre latérale repliable.
5. Le bandeau du jour en majuscules et les bandes Matin / Après-midi / Soir.
6. La liste fantôme en pointillés « Proposé ».
7. La mention de prudence sous la saisie.
8. Les interrupteurs vert / rouge.
9. Arial.

## Jetons (phase 2, 2 décembre)

Tous dans `packages/design/src/tokens.ts`, visibles sur la page interne
`/styleguide`.

- **Texte** : `fontSize` xs 12, sm 14, md 16, lg 20, xl 24, xxl 32, chacune
  avec son `lineHeight` (16, 20, 24, 28, 32, 40). Plus de 10 ni 11 px.
- **Contrôles** : `controlHeight` compact 32, default 40, touch 44.
- **Profondeur** : `elevation.flat` (trait) et `elevation.floating` (menus,
  fenêtres, volet par-dessus).
- **Mouvement** : `duration` 150 / 200 / 250 ms, `EASE_OUT`. Le web coupe les
  transitions quand « réduire les animations » est activé.
- **Focus** : sur le web, tout élément cliquable prend un contour de 2 px dans
  la couleur d'assistant au clavier (`global.css`).

## Do's and Don'ts

**À faire**

- Prendre toute couleur dans `useTheme().palette` ou les classes sémantiques.
- Prendre espacements, rayons et tailles dans `@jc/design`.
- Diverger par taille d'écran avec `useBreakpoint()`, jamais `Platform.OS`.
- Garder 44 pt de cible tactile.
- Vérifier chaque écran en clair et en sombre.

**À ne pas faire**

- Écrire un hex, une taille en px ou un `text-[11px]` dans un écran.
- Ajouter une ombre portée pour détacher une carte.
- Introduire une seconde couleur vive.
- Employer le vocabulaire « tag », « étiquette », « entité » (§13.4.4).

## Incohérences relevées (audit du 2 décembre)

Détail et propositions dans `design-audit/PLAN.md`.

1. ~~**Contraste de l'azur**~~ : corrigé en phase 2 (A1).
2. ~~**Bouton désactivé**~~ : corrigé pour `Button` ; les boutons propres à un
   écran (« Recevoir un code », envoi) suivent en phase 3.
3. **Tablette (768 px)** : rail + barre latérale permanents laissent ~420 px au
   contenu ; les descriptions des réglages tiennent dans 80 px de large.
4. ~~**Texte plus petit sur tablette**~~ : corrigé pour `Button` et `Input`.
5. ~~**Valeurs arbitraires 10 / 11 px**~~ : ramenées à 12 px.
6. ~~**Cinq hauteurs de bouton**~~ : trois dans `Button` ; les boutons propres
   à un écran suivent en phase 3.
7. ~~**Focus invisible au clavier**~~ : règle commune sur le web.
8. **Conversation** : la phrase de l'assistant est répétée mot pour mot dans
   la carte de proposition juste en dessous ; écarts verticaux irréguliers
   entre messages (24 à 56 px).
9. **Mes listes** : la ligne « Liste de tâches · Dossier » répétée sur chaque
   carte ; tâches indentées de 56 px sur téléphone.
10. **Agenda sur téléphone** : titre tronqué en « C… » ; blanc de 40 px sous
    l'en-tête d'une liste.
11. **Connexion** : champ à bordure noire de 2 px, seul de l'app ; mention à
    11 px.
12. **Mails** : champs étirés sur toute la largeur (680 px) sur desktop.
13. ~~**Barre latérale sans icônes**~~ : voulu par Yann (1er décembre), le rail
    les porte.
14. **Version** « V0.00.xx » dans chaque en-tête, au même poids visuel que les
    actions.
