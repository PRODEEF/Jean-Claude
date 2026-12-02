# Plan de rework du design — Jean-Claude

> Évolution, pas révolution : un utilisateur régulier doit reconnaître
> l'application au premier coup d'œil et se dire « c'est plus propre ».
> Référence de l'existant : `DESIGN.md`. Captures : `design-audit/before/`
> (375, 768 et 1440 px, clair ; `before-dark/` pour le sombre).

## Adaptation de la mission à la pile du projet

La mission type visait un site Next.js. Jean-Claude est une app Expo qui sert
web, iOS et Android depuis un seul code ; on transpose :

| Mission Next.js            | Ici                                                             |
| -------------------------- | --------------------------------------------------------------- |
| Tailwind v4 `@theme`       | `@jc/design` (source unique) → variables CSS → NativeWind 3/4   |
| `next/font`                | Arial, police système : rien à charger                          |
| `/components/ui`           | `apps/app/src/shared/ui/` (règle 200 : ne rien réécrire)         |
| `/styles/tokens`           | `packages/design/src/tokens.ts`                                 |
| `transform`/`opacity` CSS  | Reanimated / `Animated` côté natif, CSS côté web                |
| Page `/styleguide`         | Route interne `/styleguide` dans `apps/app`, hors navigation    |

## On garde

Tout ce que liste « Éléments signature à préserver » dans `DESIGN.md` : logo
étincelle, azur choisi par l'utilisateur, bulle voilée à droite et réponse
sans bulle, rail + barre latérale, bandeau du jour et bandes Matin / Après-midi
/ Soir, liste fantôme « Proposé », mention de prudence, interrupteurs
vert / rouge, Arial. Aucun texte n'est réécrit, aucune page déplacée, l'ordre
des sections est inchangé.

## On change — par ordre d'impact

### 1. Jetons (phase 2, après accord)
- **Typographie** : 6 tailles nommées au lieu de 9 — 12, 14, 16, 20, 24, 30 —
  avec interlignage associé ; les `text-[10px]` et `text-[11px]` passent à 12.
  *Pourquoi* : 15 valeurs hors échelle, et 10 px est illisible sur téléphone.
- **Hauteurs de contrôle** : 3 niveaux — 32 (compact, dans une carte), 40
  (défaut), 44 (tactile, téléphone). *Pourquoi* : 5 hauteurs aujourd'hui.
- **Ombres** : 2 niveaux seulement — aucune (cartes) et flottant (menus,
  fenêtres). On retire l'ombre résiduelle des boutons.
- **Durées** : 150 / 200 / 250 ms, une courbe « sortie douce » ; respect de
  « réduire les animations ».

### 2. Contraste (phase 2)
- Bouton plein et bandeau du jour : texte blanc sur azur = 4,0:1. Proposition :
  `buildPalette` calcule un **azur de remplissage** assombri juste assez pour
  atteindre 4,5:1 (#107FEA → #0F76DA, -7 % de luminosité, teinte inchangée),
  valable pour les 8 couleurs d'assistant. **Validé (A1).**
- Bouton désactivé : fond gris creusé + texte encre douce au lieu de l'azur à
  50 % (1,9:1 aujourd'hui).
- Focus clavier visible (anneau azur 2 px) sur tous les `Pressable`.

### 3. Mise en page
- **Tablette** : de 768 à 1024 px, la barre latérale se replie sur le rail
  (elle s'ouvre au clic, comme aujourd'hui sur téléphone) ; elle reste
  permanente au-delà. Le contenu passe de ~420 à ~700 px. **Validé (A2)**,
  c'est un changement de comportement.
- Le texte ne rétrécit plus au-delà de 640 px : 16 px partout pour le corps.
- Colonnes bornées homogènes : 720 px (fil, listes, mails), 560 px (réglages,
  formulaires).

### 4. Écran par écran
- **Accueil** : hiérarchie plus nette (titre 24 → 30 px sur grand écran,
  semi-gras, en encre forte), pastille du logo agrandie à 48 px, bloc centré
  optiquement un peu au-dessus du milieu, espacements sur l'échelle.
  → *fait pour le point de validation, voir plus bas.*
- **Conversation** : rythme vertical régulier (24 px entre deux messages d'un
  même auteur, 32 entre deux auteurs) ; carte de proposition sans répéter la
  phrase déjà écrite au-dessus (**A3 validé**, changement de contenu
  affiché).
- **Mes listes / Todo** : métadonnées « Liste de tâches · Dossier » montrées
  au survol ou dans le menu « … » plutôt que sur chaque carte (**A4 validé**) ;
  indentation des tâches 56 → 32 px sur téléphone.
- **Agenda** : titre non tronqué sur téléphone (« Décembre 2026 » passe sous
  l'en-tête) ; suppression du blanc sous l'en-tête de liste.
- **Barre latérale** : ~~icônes devant Mails, Calendrier, Mes listes~~ —
  abandonné : Yann a demandé le 1er décembre de retirer les icônes de la barre
  complète, le rail les porte déjà. Reste A2 (repliée sur tablette).
- **Réglages** : sur tablette, description sous l'intitulé (et non dans une
  colonne de 80 px).
- **Mails** : formulaire borné à 560 px.
- **Connexion** : champ au même style que les autres (bord 1 px, anneau azur
  au focus), mention à 12 px, logo étincelle au-dessus du nom.
- **Version « V0.00.xx »** : 12 px, encre douce, sans fond — présente mais
  plus discrète. **Validé (A5)** : la garder dans chaque en-tête ou la
  déplacer dans Réglages.

### 5. États
Pour chaque composant de base : survol, focus, appui, désactivé, chargement,
vide, erreur — présentés sur la page `/styleguide`.

## Décisions — toutes validées par Yann le 2 décembre

| #  | Question                                                                 | Recommandation              |
| -- | ------------------------------------------------------------------------ | --------------------------- |
| A1 | Assombrir légèrement l'azur sous texte blanc pour atteindre 4,5:1 ?      | Oui (#0F76DA, -7 %)         |
| A2 | Barre latérale repliée sur le rail entre 768 et 1024 px ?                | Oui                         |
| A3 | Ne plus répéter la phrase de l'assistant dans la carte de proposition ?  | Oui                         |
| A4 | Masquer « Liste de tâches · Dossier » sur chaque carte de liste ?        | Oui, au survol / dans « … » |
| A5 | Où mettre le numéro de version ?                                         | Discret, en place           |

## Coquilles relevées (textes non modifiés)

- « Jean-Claude comme tout non-humain peut faire des erreurs. » : virgules
  manquantes (« Jean-Claude, comme tout non-humain, peut… »).
- « Nouvel espace collaboratif » est tronqué en « Nouvel espace collabo… » à
  768 px.

## Avancement

- **Phase 1** — audit, `DESIGN.md`, plan, accueil : fait.
- **Phase 2** — fait le 2 décembre : jetons (interlignages, hauteurs de
  contrôle, profondeur, durées), A1 (contraste de l'accent, testé sur les huit
  couleurs), `Button` (3 hauteurs fixes, désactivé lisible, sans ombre),
  `Input` (16 px partout), focus clavier commun, sélection et curseur dans les
  couleurs de l'app, « réduire les animations », 10 / 11 px → 12 px, page
  `/styleguide`. Captures : `design-audit/after/styleguide-*`.
- **Phase 3** — en cours. Conversation faite (V0.00.48) : A3, rythme vertical, carte de liste pleine largeur sur téléphone, bouton d'envoi gris au repos, marges de l'accueil sur téléphone. A5 : la version reste en place, déjà en 12 px gris. Barre latérale, Mes listes et agenda faits (V0.00.49) : A2, A4 (mentions par défaut au survol, date gardée), agenda sur téléphone (titre, vues, trou sous les listes). Le retrait de 56 pt des tâches est gardé : il aligne les cases sous le titre, c'est voulu. Connexion et formulaire mail faits (V0.00.50). Canal permanent fait (V0.00.51) ; « retours » est l'accueil. Reste : la liste des mails (avec la refonte des mails).

## Ordre de travail

1. Phase 2 : jetons dans `@jc/design`, composants de base et leurs états,
   page `/styleguide`.
2. Phase 3, un écran à la fois, captures après + comparaison + audit à chaque
   fois : Conversation → Barre latérale et rail → Todo et agenda → Connexion
   et réglages → Mails, Retours, Canal permanent.
