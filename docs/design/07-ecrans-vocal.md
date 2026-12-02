# 07 — Écrans vocal « Jarvis » (Figma)

Fichier : `https://www.figma.com/design/5wBX8Puq0rUcv4HRXjJBiV`, page Voice (`19:3`).
Construit le 2 décembre 2026. Complète les cadres `Vocal — clair` (`30:1987`) et
`Vocal — sombre` (`30:2199`) (orbes, transcriptions, barres, panneau), sans les
modifier, sauf la correction d'opacité de l'orbe (voir Écarts).

Principes : l'orbe `primary` est l'unique métaphore ; le vocal est une porte
d'entrée de la **même conversation** (§12.3, A.12), jamais un mode ; la voix ne
déclenche aucune action : toute action devient une `SuggestionCard` à valider
(§12.1). Tout est en auto layout, `FILL` sur les largeurs, lié à `Semantic`
(Light `7:1` / Dark `17:0`), `Spacing`, `Radius` et aux styles `Text/*` (Geist).
Chaque écran existe en clair et en sombre (mode posé sur le cadre racine).

## Écrans

| Section | Id section | Clair | Sombre | Contenu |
| --- | --- | --- | --- | --- |
| Parcours | `36:3312` | `36:3320` | `36:3480` | 7 étapes fléchées : Repos, Écoute, Réflexion, Parle, Interruption (barge-in), Erreur micro, Erreur réseau |
| Desktop | `36:3314` | `37:3554` | `37:3676` | 1440 × 900 : sidebar 264 visible, fil de la conversation (720), proposition de rendez-vous en attente, transcription live, surcouche (orbe M + barre de contrôle) ancrée en bas |
| Mobile | `36:3316` | `38:1964` | `38:2093` | 4 écrans 390 × 844 : micro dans le Composer, permission micro, écoute plein écran, mains libres |
| Variantes | `36:3318` | `40:975` | `40:1110` | A voix personnalisable, B vocal du matin, C lecture à voix haute d'un message |

### Parcours
Chaque étape : carte (`card`, filet `border`), `VoiceOrb` M, `VoiceTranscript`
quand il y a du texte, légende de comportement. Interruption = orbe Écoute +
transcription `Interrompue` (réponse coupée conservée dans le fil). Erreur micro
et Erreur réseau = orbe Erreur + transcription Erreur (bouton Réessayer déjà
dans le composant) ; la phrase dictée est gardée dans la saisie.

### Desktop
Surcouche ancrée en bas de la colonne de chat, fil toujours visible (`04` §5.5).
La transcription live est dans le fil, à sa place habituelle. La proposition
(`SuggestionCard` Rendez-vous, En attente) reste à valider d'un clic : la phrase
« plutôt vendredi matin » ne modifie rien tant que l'utilisateur n'a pas répondu.

### Mobile
1. Composer `Vide` avec le micro (appui = surcouche, maintien = push-to-talk).
2. Permission micro : une phrase d'explication avant la demande système,
   `Button` default « Autoriser le micro » + ghost « Plus tard ».
3. Plein écran sobre : orbe L, sous-titres (`VoiceTranscript`), `VoiceControlBar`,
   indication « Glisse vers le bas pour fermer ».
4. Mains libres : orbe Parle L + barre Parle (Interrompre). **Hors périmètre du
   sprint** (`04` §5.5), conçu pour cadrer la suite.

### Variantes
- A. Voix personnalisable : trois voix (liste à sélection unique, point `primary`,
  bouton « Écouter »), langue de la voix qui suit la langue de l'assistant
  (réglage hors interface, `02-fonctionnalites.md`).
- B. Vocal du matin : orbe Parle S, `VoiceTranscript` Parle (point du jour lu),
  carte de résumé (fond `suggestion`, 3 `TaskRow`, « Ouvrir le point » /
  « Plus tard »). Le texte est aussi écrit dans le canal Jean-Claude.
- C. Lecture à voix haute : `MessageRow` Assistant Survol + lecteur compact
  (orbe S, « Lecture en cours », « Arrêter »). Le message reste écrit, le micro
  n'est pas ouvert.

## Composants utilisés (aucun nouveau composant)
`VoiceOrb` `22:484`, `VoiceTranscript` `22:546`, `VoiceControlBar` `22:639`,
`Composer` `23:1114`, `MessageRow` `23:1248`, `SuggestionCard` `24:1196`,
`ConversationListItem` `27:1673`, `TaskRow` `25:1814`, `Button` `15:698`.
Locaux aux écrans (cadres, non composants) : sidebar desktop, en-têtes,
lignes de voix (radio), carte de résumé, lecteur compact, cartes d'étape.

## Motion de l'orbe (à implémenter en code, non animable dans Figma)

Source : `04-inspirations.md` §5.1-5.4. Les états sont statiques dans Figma.

| Transition / état | Durée | Courbe | Détail |
| --- | --- | --- | --- |
| Apparition (Repos vers Écoute) | ~320 ms | `(.16, 1.42, .4, 1)` (dépassement) | Le S dans la saisie grandit en M ou L ; haptique léger au début (mobile) |
| Entre deux états | 200-320 ms | `(.22, 1, .36, 1)` | Teinte, anneaux, taille |
| Écoute | continu | suit l'amplitude du micro | Échelle 1,0 à 1,25 ; bordure qui ondule légèrement ; anneaux `primary` |
| Réflexion | cycle ~1,2 s | ease-in-out | Taille stable, halo qui pulse, teinte plus froide, anneau pointillé, trois points |
| Parle | continu | suit l'amplitude de la synthèse | Même échelle 1,0 à 1,25 |
| Barge-in | < 200 ms | linéaire | Synthèse coupée, orbe repasse en Écoute, réponse marquée Interrompue |
| Erreur | 200 ms | `(.22, 1, .36, 1)` | Orbe grisé, haptique d'erreur, « Réessayer » |

`prefers-reduced-motion` : changement de teinte seul, aucune échelle ni pulsation.
Gestes : toucher l'orbe interrompt, un second toucher relance l'écoute ; `Échap`
(desktop) ou glisser vers le bas (mobile) ferme sans rien envoyer. Fin de parole :
tolérer ~1,2 s de silence (à régler par test humain, §4.3).

À implémenter en code : animations de l'orbe (Reanimated), amplitude micro et
synthèse, haptique, détection de fin de parole, push-to-talk, barge-in, permission
micro, sélecteur de voix et lecture (`expo-speech`), planification et lecture du
point du matin, bouton « lire à voix haute » sur un message. Côté serveur : bornage
et suggestions inchangés (§12.1), l'API reste seule source des règles.

## Écarts et points à valider

- **Rendu de l'orbe en instance** : les instances créées sur la page Voice
  affichaient halo et reflet à 100 % (opacité des peintures liées remise à 1,
  voir `06`). Corrigé en réappliquant les opacités du composant principal sur
  toutes les instances de l'orbe de la page Voice, y compris les cadres
  existants `30:1987` et `30:2199`. Le component set `22:484` était déjà correct
  (halo 22 %, reflet 20 %). Si une capture montre encore l'ancien rendu, c'est le
  cache. Toute nouvelle instance de l'orbe est à repasser par cette correction.
- Pas de sidebar réutilisable dans la bibliothèque : celle du Desktop est un
  cadre local (`AppSidebar` n'existe pas encore comme composant).
- Les icônes manquantes (micro, etc.) restent celles dessinées dans les
  composants (voir `06`) ; aucune icône nouvelle ici. Les flèches du Parcours sont
  des vecteurs importés (`Icon/arrow-right`), non rangés dans `Icon/*`.
- Textes des instances (`TaskRow`, `MessageRow`, `ConversationListItem`)
  surchargés à la main : pas de propriétés de composant texte.
- Mobile : pas de barre d'état ni de zone sûre dessinées (marge haute de 48 pt).
- Mains libres et choix de voix multiples (Camille, Louis, Léa : noms d'exemple)
  ne sont pas au périmètre du sprint ; à arbitrer avant développement.
- Le vocal du matin existe côté serveur en texte (`feature/morning-brief`) ; la
  lecture vocale planifiée est une nouveauté à cadrer (`TODOLIST.md`).
- Orbe : reflet et halo en opacité, pas de dégradé radial lié (voir `06`).
