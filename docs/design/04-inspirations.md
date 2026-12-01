# 04 — Inspirations UI et direction artistique

> **Statut des sources, à lire d'abord.** Les trois sites (`recent.design`,
> `wabi.ai`, `macro.com`) n'ont pas pu être récupérés : le réseau de la session
> ne les résout pas (`ENOTFOUND`). Seules deux recherches web ont abouti, sur
> Macro et Wabi, et elles décrivent le produit, pas son rendu visuel. Rien n'a
> été trouvé sur `recent.design`.
>
> Conséquences :
>
> - Les faits cités avec une source sont **vérifiés**.
> - Les valeurs visuelles (hex, rayons, échelles) marquées « ~ » sont des
>   **hypothèses de travail** déduites du positionnement des produits et des
>   conventions du genre. Elles n'ont **pas** été mesurées sur les sites.
> - À refaire quand les hôtes seront autorisés : relever le CSS réel
>   (variables `:root`, `font-family`, `border-radius`, `box-shadow`) et
>   corriger les tableaux ci-dessous.

Sources vérifiées :
[Macro — Google Cloud](https://cloud.google.com/customers/macro?hl=id),
[Macro — post Product Hunt](https://www.producthunt.com/p/macro-workspace/macro-7),
[Macro — « What We Learned from Notion »](https://macro.com/posts/what-we-learned-from-notion),
[Macro — avis](https://dhruvirzala.com/?p=6055),
[Wabi — TechCrunch (pivot messagerie)](https://techcrunch.com/2026/09/29/ai-powered-app-maker-wabi-pivots-to-a-messaging-experience/),
[Wabi — App Store](https://apps.apple.com/us/app/wabi/id6747768928),
[Wabi — analyse du groupe chat](https://digidai.github.io/2026/10/25/eugenia-kuyda-shared-agent-group-chat/index.md).

---

## 1. Analyse par site

### 1.1 recent.design — minimalisme

**Non consulté, aucune source trouvée.** Ce qui suit est le profil
« minimalisme éditorial » que l'on attend d'une galerie de design, à valider.

| Axe                  | Hypothèse (~)                                                                 |
| -------------------- | ----------------------------------------------------------------------------- |
| Palette              | Fond ~`#FFFFFF` / `#FAFAFA`, texte ~`#0A0A0A`, gris secondaire ~`#737373`, un seul accent ou aucun |
| Typographie          | Une sans neutre, 2 à 3 tailles seulement, forte hiérarchie par le poids       |
| Espacements, densité | Très aérée, grille de 8 pt, grandes marges verticales (~96-128 px entre blocs) |
| Rayons               | Faibles à moyens (~6-12 px), ou nuls sur les vignettes                        |
| Bordures, ombres     | Filet 1 px ~`#E5E5E5`, ombres absentes                                        |
| Blanc                | Moteur principal : le vide sépare, pas les cadres                             |
| Motion               | Transitions discrètes (~150-200 ms), survol par variation d'opacité           |
| Navigation, layout   | Liste ou grille unique, en-tête minimal, pas de barre latérale                |
| Composants signature | Vignette sans cadre, légende sur une ligne                                    |
| Ton                  | Sobre, factuel, presque muet                                                  |

À retenir pour Jean-Claude, indépendamment de la vérification : le vide et le
filet fin plutôt que la boîte et l'ombre.

### 1.2 wabi.ai — collaboratif, « sexy »

**Page non consultée.** Faits vérifiés par recherche : Wabi est passé d'un
créateur d'apps par prompt à un **assistant personnel multijoueur, sous forme de
messagerie** ; on y garde plusieurs fils agentiques par tâche ; en groupe
(amis, famille, collègues), l'assistant coordonne des plans ; les apps générées
s'affichent **à côté de la conversation** ([TechCrunch](https://techcrunch.com/2026/09/29/ai-powered-app-maker-wabi-pivots-to-a-messaging-experience/),
[App Store](https://apps.apple.com/us/app/wabi/id6747768928)).

| Axe                  | Lecture / hypothèse (~)                                                        |
| -------------------- | ------------------------------------------------------------------------------ |
| Palette              | Fond clair chaud ou sombre profond, accents saturés et dégradés doux (~violet/rose/pêche) |
| Typographie          | Sans arrondie ou géométrique, titres larges et serrés, ton chaleureux          |
| Espacements, densité | Densité de messagerie : bulles, avatars, rythme serré, grandes zones de saisie |
| Rayons               | Généreux (~16-28 px), bulles et cartes très arrondies, saisie en pilule        |
| Bordures, ombres     | Peu de filets, ombres diffuses et colorées pour détacher les cartes            |
| Blanc                | Moins central, remplacé par de la couleur et de la matière                     |
| Motion               | Ressorts, apparition des messages, cartes d'apps qui « poussent » à côté du fil |
| Navigation, layout   | Liste de fils + fil actif ; panneau latéral d'artefact à côté de la conversation (vérifié, voir plus haut) |
| Composants signature | Bulle de message, carte d'app générée, indicateur de présence de l'assistant   |
| Ton                  | Familier, joueur, social                                                        |

À retenir : l'artefact à côté de la conversation (pour nous : la todoliste ou
l'événement proposé), et la chaleur des rayons et du mouvement. À ne pas
reprendre : le côté réseau social, étranger à un second cerveau personnel.

### 1.3 macro.com — interface pure

**Page non consultée.** Faits vérifiés : espace de travail tout-en-un
(mail, messages, docs, tâches, appels, agents, fichiers, CRM) avec mémoire IA
partagée ; interface minimaliste, navigateur de fichiers à gauche, espace
central, invite « créer quelque chose », qui « s'efface » ; 80 % des
utilisateurs passent par le chat IA ; recherche instantanée, raccourci clavier
partout ; interconnexion par `@` ; permissions d'agent héritées de
l'utilisateur ([Google Cloud](https://cloud.google.com/customers/macro?hl=id),
[Product Hunt](https://www.producthunt.com/p/macro-workspace/macro-7),
[avis](https://dhruvirzala.com/?p=6055)).

| Axe                  | Lecture / hypothèse (~)                                                        |
| -------------------- | ------------------------------------------------------------------------------ |
| Palette              | Quasi monochrome, neutres ~`#FFFFFF`/`#F5F5F5`/`#111111`, un accent sobre       |
| Typographie          | Sans de type interface, texte 13-14 px, hiérarchie par le poids et le gris     |
| Espacements, densité | Dense mais ordonnée : outil de travail, lignes de 28-32 px                     |
| Rayons               | Petits (~4-8 px)                                                               |
| Bordures, ombres     | Filets 1 px, ombres réservées aux menus et palettes de commande                |
| Blanc                | Fonctionnel : la chrome disparaît, le contenu domine                           |
| Motion               | Quasi nulle, instantanéité revendiquée (recherche, raccourcis)                 |
| Navigation, layout   | Arbre de fichiers à gauche, zone centrale, panneaux fractionnables (hypothèse) |
| Composants signature | Palette de commandes, chat IA central, mentions `@` entre objets               |
| Ton                  | Pragmatique, technique, orienté productivité                                   |

À retenir : l'interface qui s'efface, le chat comme porte d'entrée principale,
les mentions croisées entre objets (conversation ↔ dossier ↔ tâche). À adapter :
le vocabulaire (§13.4.4 de `400-produit.md`) doit rester grand public.

---

## 2. Tableau comparatif

| Critère             | recent.design (~)   | Wabi                    | Macro                      | Jean-Claude (cible)             |
| ------------------- | ------------------- | ----------------------- | -------------------------- | ------------------------------- |
| Intention           | Contempler          | Se coordonner           | Travailler vite            | Penser, capturer, retrouver     |
| Densité             | Très faible         | Moyenne                 | Élevée                     | Faible à moyenne                |
| Couleur             | Neutre              | Saturée, dégradés       | Neutre + 1 accent          | Neutre chaud + 1 accent         |
| Rayons              | Faibles à moyens    | Très généreux           | Petits                     | Moyens (10-16 px), pilule saisie |
| Ombres              | Aucune              | Diffuses                | Menus seulement            | Presque aucune, filets          |
| Motion              | Discrète            | Expressive              | Quasi nulle                | Sobre, ressort sur le vocal     |
| Navigation          | Grille              | Liste de fils + panneau | Arbre + panneaux           | Sidebar (expanded), onglets (compact) |
| Ton                 | Muet                | Joueur                  | Pragmatique                | Calme, chaleureux, direct       |
| Ce qu'on emprunte   | Vide, filets        | Artefact à côté du fil  | Chrome effacée, `@`, Cmd+K | —                               |

---

## 3. Direction artistique recommandée : « Calme actif »

Une interface **qui s'efface** (Macro), tenue par **le vide et le filet**
(recent.design), avec **une seule touche de chaleur** (Wabi) concentrée sur
l'assistant et le vocal. L'utilisateur doit sentir une présence, pas un tableau
de bord.

Contraintes respectées : Geist **sans** uniquement (jamais Geist Mono, y
compris pour les heures et les nombres : on utilise `tabular-nums`), Tailwind
+ shadcn, thèmes clair et sombre.

### 3.1 Palette — tokens

Noms shadcn, conformément à `200-app.md` (la palette de `useTheme()` reste la
seule source). Attention au faux ami : `primary` = la couleur de marque
(l'ancien `accent` de `@jc/design`) ; `accent` shadcn = fond de survol.
Valeurs à ajuster aux tokens déjà présents dans `@jc/design`.

| Token                  | Clair      | Sombre     | Usage                                   |
| ---------------------- | ---------- | ---------- | --------------------------------------- |
| `background`           | `#FBFAF8`  | `#0F0F0E`  | Fond d'écran (blanc cassé chaud)        |
| `card`                 | `#FFFFFF`  | `#171716`  | Cartes, saisie, panneaux                |
| `foreground`           | `#1A1A19`  | `#EDEDEB`  | Texte                                   |
| `text-strong`          | `#2C2C2B`  | `#F5F5F3`  | Semi-gras (déjà imposé)                 |
| `muted`                | `#F1F0ED`  | `#1F1F1E`  | Fonds discrets                          |
| `muted-foreground`     | `#6F6E6A`  | `#9A9994`  | Texte secondaire (contraste AA à vérifier) |
| `border`               | `#E7E5E0`  | `#2A2A28`  | Filets 1 px                             |
| `accent` (survol)      | `#F1F0ED`  | `#222221`  | Fond de survol, ligne sélectionnée      |
| `primary`              | `#3B5BDB`  | `#7C93F5`  | Marque, actions, orbe (choix utilisateur §5.1 l'écrase) |
| `primary-foreground`   | `#FFFFFF`  | `#0F0F0E`  | Texte sur `primary`                     |
| `suggestion`           | `#EEF1FD`  | `#1A1F38`  | Fond des suggestions en attente (§12.1) |
| `destructive`          | `#D6453D`  | `#F0716A`  | Suppression, erreur                     |
| `success`              | `#2F8F5B`  | `#5CC48A`  | Confirmation                            |
| `ring`                 | `#3B5BDB`  | `#7C93F5`  | Focus clavier                           |

Règle : une seule couleur chromatique à l'écran à la fois (`primary`). Les
dossiers se distinguent par un petit point de couleur, pas par un fond.

### 3.2 Typographie — Geist (sans)

Une seule famille. Poids utilisés : 400, 500, 600. Pas de 700+.

| Rôle        | Taille / interligne | Poids | Suivi    |
| ----------- | ------------------- | ----- | -------- |
| `display`   | 32 / 38             | 600   | -0,02 em |
| `title`     | 22 / 28             | 600   | -0,01 em |
| `heading`   | 17 / 24             | 600   | 0        |
| `body`      | 15 / 22             | 400   | 0        |
| `body-chat` | 16 / 25             | 400   | 0        |
| `label`     | 13 / 18             | 500   | 0        |
| `caption`   | 12 / 16             | 400   | +0,01 em |

Les heures, compteurs et durées utilisent `font-variant-numeric: tabular-nums`
de Geist, pas une mono.

### 3.3 Espacement

Grille de 4 pt. Échelle : 4, 8, 12, 16, 24, 32, 48, 64.

- Gouttière d'écran : 16 (compact), 24 (expanded)
- Rythme vertical entre blocs : 24 ; entre sections : 48
- Ligne de liste (conversation, tâche) : 52 pt de haut, jamais sous
  `MIN_TOUCH_TARGET` (44)
- Colonne de lecture du chat : `maxWidth` 720
- Sidebar : 264 (expanded)

### 3.4 Rayons

| Jeton   | Valeur | Usage                          |
| ------- | ------ | ------------------------------ |
| `sm`    | 6      | Pastilles, badges              |
| `md`    | 10     | Boutons, champs                |
| `lg`    | 14     | Cartes, suggestions            |
| `xl`    | 20     | Feuilles modales, panneaux     |
| `full`  | 999    | Saisie du chat, orbe, avatars  |

### 3.5 Élévation

Hiérarchie par le filet, pas par l'ombre.

| Niveau | Rendu clair                                  | Rendu sombre                           | Usage                  |
| ------ | -------------------------------------------- | -------------------------------------- | ---------------------- |
| 0      | Aucun                                        | Aucun                                  | Fond                   |
| 1      | Filet `border`                               | Filet `border`                         | Cartes, saisie         |
| 2      | Filet + ombre `0 1px 2px rgb(0 0 0 / .05)`   | Filet + fond `card` plus clair         | Menus, popovers        |
| 3      | Ombre `0 12px 32px rgb(0 0 0 / .12)`         | Ombre `0 12px 32px rgb(0 0 0 / .5)`    | Feuille modale, palette de commandes |

### 3.6 Motion

- Durées : 120 ms (survol), 200 ms (apparition), 320 ms (panneau)
- Courbe : `cubic-bezier(0.2, 0, 0, 1)`
- Ressort réservé à l'orbe vocal et à l'arrivée d'une suggestion
- Respecter `prefers-reduced-motion` : fondu seul

---

## 4. Principes UI en 8 points

1. **L'interface s'efface.** Le contenu (la conversation, la tâche) est
   l'objet ; la chrome ne se remarque pas. Pas de bandeau, pas de dégradé de
   décoration.
2. **Le vide sépare, le filet délimite.** Espace et filet 1 px avant toute
   ombre, tout fond coloré.
3. **Une seule couleur vive.** `primary` signale l'assistant et l'action
   principale ; tout le reste est neutre.
4. **L'assistant propose, il n'exécute pas (§12.1).** Une suggestion est une
   carte `suggestion` avec deux gestes : accepter, ignorer. Jamais un état
   « fait ».
5. **Capture sans friction (§13.4.1).** Un champ de saisie toujours présent, et
   le micro à côté ; jamais « dans quel dossier ? » à la création.
6. **L'artefact à côté du fil.** Sur grand écran, la todoliste ou l'événement
   proposé s'ouvre à côté de la conversation ; sur mobile, en feuille. Même
   contenu, deux dispositions (`useBreakpoint()`).
7. **Plusieurs dossiers, toujours cochables (§5.2, A.1).** Tout rangement
   affiche des cases, pas un sélecteur unique. Les dossiers se voient par un
   point de couleur.
8. **Vocabulaire courant.** « Dossier », jamais « tag » ni « graphe » ; mentions
   `@` rendues comme des pastilles lisibles, pas comme du jargon.

Rappel de portée : la palette de commandes (Cmd+K) et les raccourcis clavier
sont une idée de Macro. Ils servent le web et le desktop ; ils ne sont **pas**
dans le périmètre du sprint, à arbitrer par une décision `ui-decision` avant
tout développement.

---

## 5. Vocal « Jarvis »

Le vocal est **une porte d'entrée, pas un mode** (`400-produit.md`, §12.3,
A.12) : la voix alimente la même conversation que le clavier, pas d'écran ni de
fil séparé. Le design ci-dessous est donc une **surcouche sur le chat**, pas une
destination.

### 5.1 L'orbe

Un cercle unique, couleur `primary`, dégradé radial interne subtil (clair →
~12 % plus sombre) et halo diffus. Il remplace l'icône micro dans la saisie
(petit, 28 pt) et grandit en surcouche plein écran à l'activation (160-200 pt).
Pas de forme anthropomorphe, pas de visage.

Le visualiseur est l'orbe lui-même : sa **taille** suit l'amplitude du signal
(échelle 1,0 à 1,25), sa **bordure** ondule légèrement. Pas de barres
d'égaliseur : l'orbe est la seule métaphore.

### 5.2 États

| État         | Orbe                                                            | Texte affiché            | Retour                    |
| ------------ | --------------------------------------------------------------- | ------------------------ | ------------------------- |
| Repos        | Petit, fixe, dans la saisie                                     | —                        | —                         |
| Écoute       | Grand, respire avec l'amplitude de la voix de l'utilisateur     | Transcription en direct  | Léger tic haptique au début (mobile) |
| Réflexion    | Taille stable, halo qui pulse lentement (~1,2 s), teinte plus froide | « Je réfléchis… » discret | —                         |
| Parle        | Pulse selon l'amplitude de la synthèse vocale                   | Réponse écrite qui défile | —                         |
| Erreur       | Orbe grisé, une ligne : « Je n'ai pas bien entendu. »           | Bouton « Réessayer »     | Haptique d'erreur         |

Les transitions entre états durent 200-320 ms ; avec `prefers-reduced-motion`,
l'orbe change de teinte sans mouvement.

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
| Surcouche     | Feuille plein écran, orbe centré en bas du pouce                | Panneau compact ancré en bas de la colonne de chat, le fil reste visible |
| Transcription | Sous l'orbe, 2-3 lignes                                         | Dans le fil, à sa place habituelle                      |
| Retour        | Haptique à l'écoute et à l'erreur                               | Aucun, indicateur d'enregistrement visible (onglet, micro) |
| Arrière-plan  | Selon plateforme : mains libres avec écran verrouillé non prévu au sprint | Reste actif tant que l'onglet est ouvert                |
| Permissions   | Demande micro contextuelle, explication d'une phrase avant la demande système | Idem, via le navigateur                                 |

Le mode « conversation continue » (mains libres, boucle écoute/parole sans
appui) est une extension possible, **hors périmètre du sprint** : le
push-to-talk et le toucher-pour-parler suffisent à la démonstration.

---

## 6. Suites proposées

1. Autoriser `recent.design`, `wabi.ai` et `macro.com` dans le réseau de la
   session, puis relever le CSS réel et corriger les sections 1.x et 2.
2. Confronter les tokens du § 3.1 à `@jc/design` ; ne reprendre que les écarts
   utiles.
3. Consigner dans `docs/SUIVI-BACKLOG.md` les points non tranchés (Cmd+K,
   mains libres, détection de fin de parole) avant de les développer.
