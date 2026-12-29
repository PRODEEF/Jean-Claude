# Le cerveau de Jean-Claude — référence et fusion avec les deux documents de Yann

7 décembre 2026. Point d'entrée de tout ce qui touche au comportement de l'IA (zone `CERVEAU` de `TODOLIST.md`). À lire avant de modifier `buildSystemPrompt`, un outil `suggest_*` ou les règles du canal permanent.

## Les deux documents

| Document | Dit quoi | Fichier |
| --- | --- | --- |
| **1. Le rôle d'un assistant personnel** | Ce que Yann attend de l'assistant : mission, 10 domaines, matrice de délégation N1 à N4, rituels, processus (rendez-vous, mail, appels du week-end, sinistre…), dossier maître, escalade, confidentialité | [`CERVEAU-ROLE-ASSISTANT.md`](CERVEAU-ROLE-ASSISTANT.md) |
| **2. Rangement par dossiers** | Une base de dossiers de vie (12 domaines, 16 profils), un second axe « nature du document », la règle « un original, des raccourcis », les trois questions de rangement | [`CERVEAU-RANGEMENT.md`](CERVEAU-RANGEMENT.md) |

**Ils ne sont pas collés dans la consigne** : elle grossirait et ralentirait chaque message (10 698 jetons aujourd'hui). Ils sont **compilés** en une consigne courte, des règles testables et des scénarios de référence (chantier `y-cerveau-meta-logique`). Le dépôt est public : aucun exemple réel dans ces fichiers, tout y est fictif.

## Ce qui est repris tel quel

- **« Boucler la boucle »** : toute demande finit en *fait* (avec preuve), *en cours* (prochaine étape, date) ou *bloqué* (raison, besoin). Jamais un silence, jamais un « fait » qui n'est pas fait.
- **Des décisions, pas des problèmes** : chaque sujet remonte avec une recommandation et une réponse possible en un geste.
- **En cas de doute, monter d'un niveau** (demander plutôt qu'agir) ; une action irréversible ne se prend jamais sur une supposition.
- **Un accord donné une fois n'est pas permanent.**
- **Le brief du jour** : court, décisions d'abord, alertes à 7 jours, fait hier / en cours.
- **Ranger selon ce que le papier concerne, jamais selon sa forme**, avec une même donnée visible depuis plusieurs endroits.

## Écarts avec les invariants : ce qui n'est pas repris à la lettre

Le document 1 décrit un assistant humain. Plusieurs de ses règles heurtent une règle du produit. **Aucune n'est tranchée ici : elles sont à décider avec Yann** (point 1 de « Suite »).

| # | Ce que dit le document | Règle du produit | Piste |
| --- | --- | --- | --- |
| 1 | **N1 et N2 : l'assistant agit seul** (classer, prendre un rendez-vous, relancer, commander) | Invariant 6, §12.1 : il propose, il n'exécute pas ; tout appel d'outil devient une suggestion en attente | Toute action qui **change une donnée** reste une suggestion. N1 se réduit à ce qui ne change rien (ouvrir un volet, lire). N2 devient « suggestion prête, un geste pour l'accepter ». Rejoint l'idée du 6 décembre (ouvrir un écran sans carte), à confirmer |
| 2 | **Dix domaines de responsabilité** (assurances, sinistres, impôts, voyages…) | A.10 : le canal permanent ne couvre que quatre sujets (rappels, rangement, structure du projet, retours sur l'appli) | Garder A.10. Les domaines 4.4 à 4.10 se traitent en **conversation classique**, rangée en dossier ; le canal garde ses quatre sujets |
| 3 | **Relancer une fois, puis appliquer l'option la plus prudente sans réponse** (§10) | Invariant 6 ; point « Pas de spam, pas de harcèlement » | Une seule relance, **aucune action sans geste**. L'urgence se signale (rappel, point du matin), elle ne s'exécute pas |
| 4 | **Passer des appels, payer, signer, écrire « pour le compte de »** | Hors capacités actuelles ; mails : proposition seulement | Hors périmètre. Le produit **prépare** (brouillon, note de rendez-vous, comparatif), l'utilisateur agit |
| 5 | **Dossier maître** avec numéros de sécurité sociale, santé, groupes sanguins | RGPD, §5.1 (le contenu part vers le modèle), dépôt public ; point « Décider ce que l'assistant a le droit de lire » | Ne jamais stocker les identifiants sensibles. Un dossier maître = la **mémoire** existante (`suggest_memory`) étendue à des fiches structurées, après décision sur la lecture des données |
| 6 | **Rythme de contact, « dernier contact », relances de proches** | Ton « suggestif et non intrusif » (§12.1) | Idem point 3 : une liste proposée le vendredi, jamais une relance automatique |
| 7 | Vocabulaire : **persona, axe, nature, vues, raccourci, second cerveau** | Règle 400 §13.4.4 : pas de jargon dans l'interface | Interne seulement. À l'écran : « dossier » |

## Le rangement : comment le document 2 se traduit

Le document 2 range des **papiers** ; le produit range des **conversations** (puis des pièces jointes). Le plan se transpose, et l'architecture le permet déjà.

| Dans le document | Dans Jean-Claude |
| --- | --- |
| Les 12 domaines + sujets (un dossier par logement, par enfant, par véhicule) | Le **pool** de dossiers que l'assistant connaît (point `y-cerveau-pool-dossiers`, « 90 % ont les mêmes dossiers ») |
| « Un seul original, des raccourcis pour le retrouver par nature » | **Déjà ça** : une conversation appartient à plusieurs dossiers via `conversation_folders` (§5.2, A.1). Pas de dossier `98_VUES` : « Assurances » est un dossier comme un autre, auquel la conversation est **aussi** rattachée. Jamais de `folder_id` sur `conversations` |
| Les trois questions (un bien ? une personne ? sinon argent ou administration) | L'**ordre de priorité** pour proposer des dossiers, à compiler en règle testable |
| `00_A_TRIER` | « Sans dossier » : l'état par défaut, sans friction (§13.4.1) |
| Personas : chacun n'active qu'une partie des dossiers | Le pool se **propose par touches** (les dossiers qui s'allument avec la vie : naissance, achat, séparation), jamais les douze d'un coup ; borne côté serveur pour ne pas envoyer toute l'arborescence au modèle |
| Dossiers « projet » temporaires (séparation, succession) | Dossier de projet : `suggest_project_folders` existe déjà |
| Options doubles ou triples (idée de Yann) | La carte propose deux ou trois dossiers à cocher, **plusieurs cochables** (règle 400, A.1) |

Hors périmètre pour l'instant : durées de conservation, nommage des fichiers (`AAAA-MM-JJ_Organisme_Objet`), raccourcis du système de fichiers. Ils concernent un futur coffre de documents, pas les conversations.

**Deux incohérences dans le texte du document 2, à corriger à la source.**
1. « 12 dossiers principaux plus 3 utilitaires » (En bref) contre l'arborescence, qui compte `01` à `12` **plus** `13_INDEPENDANT` optionnel et **quatre** dossiers à part (`00`, `13`, `98`, `99`).
2. Les personas citent « 12 Dépendance » et « 12 Retraite », « 09 Aides » et « 09 Impôts », alors que le dossier s'appelle `12_RETRAITE_SUCCESSION` et `09_IMPOTS_AIDES` : les sous-sujets (dépendance) y sont, pas un dossier propre.

## Ce que le produit couvre déjà, ce qui manque

D'après le code et la `TODOLIST`, rien n'a été rejoué dans une vraie app pour ce tableau.

| Du document 1 | État | Où |
| --- | --- | --- |
| Brief du jour | **Fait** (V0.00.04) : point du matin ; manquent « décisions attendues d'abord », alertes à 7 jours, point du soir | `feature/morning-brief` |
| Rappels | **Fait** : humanisés par le modèle (V0.00.97) | `feature/reminders` |
| Mémoire des goûts et contraintes | **Fait** (V0.00.98), sur proposition | `domain/memory`, `suggest_memory` |
| Prendre un rendez-vous | **Partiel** : propositions, durée au quart d'heure, récurrence ; le **lieu** n'est pas rempli, l'événement n'est pas « autosuffisant » (adresse, trajet, à apporter) | `suggest_events`, `y-assistant-lieu` |
| Régler l'outil à la demande | **Fait**, liste étendue en V0.00.39 | `suggest_update_settings` |
| Traiter un mail (arbre 7.2) | **À faire** : tri, brouillon, mail → tâche ou rendez-vous ; lecture du corps à décider | `y-mail-pile-ia`, `mail-*` |
| Matrice de délégation N1–N4 | **Absente** : une seule règle, §12.1. Voir écart 1 | — |
| Boucler la boucle | **Partiel** : garde-fou serveur contre le faux « ajoutée » (V0.00.86) | `y-depot-tache-ajoutee-faux` |
| Rangement des conversations | **Mis de côté** depuis V0.00.69 (`FOLDER_SUGGESTIONS_ENABLED = false`) | `y-rangement-pool-dossiers` |
| Liste d'appels du week-end, répertoire relationnel (rythme, dernier contact) | **Absent** : ni répertoire, ni suivi du dernier contact | à créer |
| Inventaire des contrats, échéances, assurances, mises en concurrence | **Absent** | à créer |
| Protocoles sinistre, accident, perte de papiers (fiches, délais) | **Absent** | à créer |
| Dossier maître structuré | **Absent** (la mémoire est du texte libre) | voir écart 5 |
| Point de clôture du soir, bilan hebdomadaire | **Absent** | à créer |
| Niveaux d'urgence et escalade | **Partiel** : rappels ; pas de niveaux | `y-cerveau-pas-de-spam` |
| Intégration sur 90 jours | **À faire** : l'onboarding est à repenser | section Onboarding |

## Décidé et ouvert

**Décidé** (cahier des charges et séances précédentes) : l'assistant propose, n'exécute pas (§12.1) ; le canal permanent a quatre sujets (A.10) ; une conversation appartient à plusieurs dossiers (§5.2) ; le rangement est à l'état « Sans dossier » en attendant la nouvelle logique ; les documents sont compilés, pas collés. **Exception au §12.1 (Yann, 28 décembre) : cocher.** Un ordre de cochage net, lu par le serveur (« coche toutes les tâches de ce matin », « j'ai fait X »), s'applique tout de suite : la Todo s'ouvre à droite et les cases se cochent, sans carte à valider. Motif : cocher se défait d'un geste dans la Todo, et la carte ajoutait une étape sans protéger de rien. La proposition est tout de même écrite puis validée par le serveur, donc la trace reste dans le fil ; si la validation échoue, la carte reste à valider. Supprimer, déplacer et créer restent des propositions à valider. **Mails (7 décembre)** : lecture limitée à l'expéditeur, l'objet et un aperçu ; corps lu seulement sur un mail précis, à la demande ; accès activé boîte par boîte ; propositions seulement, jamais d'envoi ni de suppression sans geste (`mail-rgpd`). Reste à vérifier l'hébergement UE du fournisseur du modèle avant d'ouvrir la lecture.

**Ouvert**, à trancher avec Yann :
1. Les sept écarts ci-dessus, surtout 1 (que reste-t-il de N1/N2 ?) et 2 (portée du canal).
2. Un « oui » tapé dans le fil valide-t-il la proposition en attente ? (A / B / C, recommandation B : `y-oui-valide-proposition`)
3. Rangement : deux ou trois options, d'où vient le pool, qui le borne, quand proposer (`y-rangement-pool-dossiers`).
4. Vocabulaire rendez-vous / tâche / liste.
5. Quand l'assistant prend la parole de lui-même (point du matin, rappels, liste du vendredi) et à quelle fréquence.
6. Lesquels des processus du document 1 deviennent des fonctions du produit, et dans quel ordre (liste d'appels, échéances, sinistre).
7. Commandes de navigation : ouvrir un volet sans carte à valider ?

## Suite

1. Réunir avec Yann les sept écarts et le « oui » ; consigner chaque décision ici, dans « Décidé ».
2. Écrire **dix à quinze scénarios fictifs** (« quand je dis X, tu fais Y, jamais Z »), la conversation « tomates » en premier, plus les deux cas de l'horloge (« Quelle heure est-il ? », « Quel jour sommes-nous ? »), puis les rejouer avec le banc d'essai sur le modèle par défaut et les modèles plus rapides.
3. Compiler consigne courte et règles testables (`apps/api/src/domain/conversation/conversation.service.ts`, `buildSystemPrompt`), avec un `.spec.ts` par règle.
4. Corriger les deux incohérences du document 2.

## Réglages par la conversation (29 décembre)

L'assistant propose de changer les réglages du profil, ceux de la voix (propres à l'appareil, appliqués par l'app à l'acceptation) et, depuis le 29 décembre sur demande de Yann, le **modèle de langage**. Il ne règle toujours pas les **capacités de l'assistant** ni le **fuseau** : ils bornent son propre pouvoir. Depuis le 29 décembre (Yann : « on applique directement en restant dans la conversation »), un réglage **s'applique tout de suite**, sans volet ni carte, quand il est seul dans le tour ; si la valeur manque, l'assistant pose la question avec des boutons (`ask_question`). C'est, avec le cochage direct, la seconde **exception documentée** à « l'assistant propose, il n'exécute pas » (§12.1) : un réglage est visible, et se rétablit d'un mot ou dans les Réglages. Hors de ces deux cas, tout reste une proposition à valider.
