# 07 — Écrans Connexion & Onboarding (Figma)

Fichier : `https://www.figma.com/design/5wBX8Puq0rUcv4HRXjJBiV`, page Screens
(`5:3`), section « Connexion & Onboarding » (`32:2587`, x = 0, y = 0,
26 200 × 3 500 ; rien en dessous de y = 3 400, la zone des autres sections
commence à y = 4 000).

## Organisation

Une colonne par écran-état, trois rangées par taille de cadre : Desktop 1440 × 900
(y = 300), Tablet 834 × 1112 (y = 1320), Mobile 390 × 844 (y = 2552). Les 17
colonnes se suivent dans l'ordre ci-dessous (x = 100 + n × (largeur + 80)). En
haut à gauche (100, 100) : le composant local Stepper. 51 cadres au total.

Chaque cadre : auto layout vertical, fond lié à `background`, en-tête, contenu
centré (colonne 400 / 440 / 640 en largeur fixe sur Desktop et Tablet, fill sur
Mobile), pied. Le mode sombre est posé par
`setExplicitVariableModeForCollection(Semantic, '17:0')` sur le cadre.

## Écrans et ids (Desktop · Tablet · Mobile)

| Col. | Écran | Thème | Desktop | Tablet | Mobile |
| --- | --- | --- | --- | --- | --- |
| 0 | Connexion, e-mail vide | clair | `32:2969` | `32:3000` | `32:3027` |
| 1 | Connexion, e-mail saisi | clair | `32:3054` | `32:3081` | `32:3108` |
| 2 | Connexion, e-mail invalide (Alert destructive) | clair | `32:3135` | `32:3171` | `32:3207` |
| 3 | Connexion, envoi en cours (Spinner) | clair | `32:3243` | `32:3279` | `32:3311` |
| 4 | Connexion, e-mail vide | sombre | `32:3343` | `32:3370` | `32:3397` |
| 5 | Vérification du code, vide (renvoi à 30 s) | clair | `32:3631` | `32:3682` | `32:3725` |
| 6 | Vérification du code, code incorrect | clair | `32:3768` | `32:3824` | `32:3876` |
| 7 | Vérification du code, vérification en cours | clair | `32:3928` | `32:3960` | `32:3992` |
| 8 | Vérification du code, code saisi | sombre | `32:4024` | `32:4067` | `32:4110` |
| 9 | Onboarding 1/3, présentation | clair | `34:316` | `34:376` | `34:428` |
| 10 | Onboarding 2/3, couleur d'assistant | clair | `34:480` | `34:538` | `34:592` |
| 11 | Onboarding 3/3, langue | clair | `34:646` | `34:697` | `34:748` |
| 12 | Onboarding 2/3, couleur d'assistant | sombre | `34:799` | `34:853` | `34:907` |
| 13 | Bienvenue, première conversation vide | clair | `35:726` | `35:773` | `35:812` |
| 14 | Bienvenue, première conversation vide | sombre | `35:851` | `35:890` | `35:929` |
| 15 | Suppression du compte, confirmation (case non cochée, bouton inactif) | clair | `35:499` | `35:541` | `35:575` |
| 16 | Suppression du compte, confirmation (case cochée, bouton actif) | sombre | `35:609` | `35:652` | `35:689` |

Parcours couverts (`02-fonctionnalites.md` §2.1) : e-mail, code (champ unique,
remplissage automatique sur mobile), arrivée sur l'accueil du chat. Pas d'écran
« créer un compte » : le pied de l'écran e-mail le dit. Onboarding avec
« Passer » toujours visible, « Retour » dès l'étape 2.

## Composants du design system utilisés (instances uniquement)

| Composant | Id | Où |
| --- | --- | --- |
| Button | `15:698` | CTA (default), Passer / Renvoyer / Retour (ghost), Modifier l'adresse (link), Annuler (outline), Supprimer (destructive), Envoyer (sm), joindre (ghost, icon) |
| Input | `20:64` | états default, filled, error |
| Label | `20:154` | champs e-mail et code |
| Alert | `24:1798` | destructive : e-mail invalide, code incorrect, avertissement de suppression |
| Spinner | `24:1233` | états de chargement (primary, default) |
| Avatar | `23:803` | assistant sm (en-tête), lg (présentation, accueil) |
| Checkbox | `21:168` | confirmation de suppression |
| Radio | `21:368` | choix de la langue |
| Separator | `23:897` | entre les langues |
| Badge | `22:986` | pistes de départ sur l'accueil (outline) |
| Icon/Check | `14:12` | points de la présentation, recolorés en `primary` |

Jetons : tout est lié (fonds, traits, texte, espacements, rayons) à `Semantic`,
`Spacing` et `Radius`. Styles de texte `Text/*` (display, title, heading, body,
body-desktop, body-chat, label, caption), Geist Regular / Medium / SemiBold,
aucune mono. Élévation de la confirmation : `Elevation/3-light` ou
`Elevation/3-dark` selon le thème.

## À promouvoir dans le design system

| Élément | Où | Remarque |
| --- | --- | --- |
| **Stepper** (component set `32:2600`, propriété `Étape` 1 à 3) | section, (100, 100) | Seul vrai composant créé ; 3 barres `primary` / `border`, utilisé par les 12 cadres d'onboarding |
| **Composer** (cadre « Composer (à promouvoir) ») | écrans Bienvenue | Le composant métier `Composer` n'existe pas (`06-composants-metier.md` : bloqué). Construit simple : zone de texte, joindre, envoyer. Pas de bouton dictée ni de pièces jointes |
| **Pastille de couleur** (cadres « Pastille … ») | Onboarding 2/3 | Cinq pastilles 52 pt, anneau `foreground` sur la sélection. Liées à `primary` et `chart-2` à `chart-5` |
| **Carte de confirmation** (cadre « Confirmation ») | Suppression du compte | `Dialog` / `Alert Dialog` absents (`06-composants-navigation.md` : non réalisé). Carte `card` + `radius/xl` + `Elevation/3`, sans scrim ni fond de réglages |

## Écarts et points à valider

- **Code à 6 cases** : un seul `Input` (comme `CodeStep` dans le code actuel,
  autoComplete `one-time-code`), pas de six cases séparées.
- **Chargement sur Button** : le Button n'a pas d'état « chargement » ; il passe
  en `disabled` et le Spinner est posé sous le bouton, pas dedans.
- **Couleurs d'assistant** : cinq pastilles tirées des jetons existants
  (`primary` et `chart-2..5`). La liste réelle des presets de `@jc/design` n'a
  pas été relue ; le libellé « Bleu, la couleur par défaut » est figé sur la
  première. Pas de sélecteur libre (`ColorPicker`, §5.1).
- **Langues** : seulement Français et English (aucune liste de langues
  supportées n'a été trouvée dans `docs/design/`). À confirmer.
- **Mention « Vos données restent hébergées en Europe »** : reprise de la
  souveraineté UE de `02-fonctionnalites.md` §1.15 ; formulation à valider.
- **Onboarding en pas-à-pas** : l'app livre aujourd'hui un accueil
  conversationnel dans le canal (`finish_onboarding`, « Passer »). Ces trois
  étapes (présentation, couleur, langue) sont la proposition de design demandée ;
  la refonte « qu'attends-tu de moi ? » (mail, calendriers) reste à penser.
- **Cinq passages d'état seulement** en sombre (e-mail vide, code saisi,
  onboarding 2, bienvenue, suppression) ; les autres états ne sont qu'en clair.
- **Tablet** : même mise en page que Desktop (colonne centrée bornée), sans
  sidebar. Les écrans Bienvenue n'ont ni sidebar ni bande d'icônes : le composant
  Sidebar n'existe pas encore.
- **Texte sans style** : 12 textes internes (dans des instances) ne portent
  pas de style `Text/*` propre ; ils viennent des composants.
- **Aperçu à l'API** : une capture directe via curl d'une capture Figma est
  refusée par le proxy (403) ; les vérifications visuelles ont été faites en
  base64 (`enableBase64Response`).
- Vérifiés par capture : e-mail invalide (Tablet), code vide (Desktop), code
  saisi sombre (Mobile), onboarding 1 Mobile, 2 sombre Tablet, 3 Desktop,
  bienvenue Mobile, suppression sombre Desktop et clair Mobile.
