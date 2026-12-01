# Jean-Claude — instructions d'agent

Assistant IA conversationnel et second cerveau personnel. Quatre plateformes
(web, iOS, Android, desktop) depuis un codebase Expo unique, servies par une API
Hono commune.

Les références `§x` et `A.x` renvoient au cahier des charges v1.8 (24 août 2026).

---

## Les 6 invariants

Ne jamais les violer, quelle que soit la tâche.

1. **Aucun SDK de modèle IA hors de `apps/api/src/core/llm/providers/`.**
   Ailleurs, importer `llm` et parler à l’interface `LlmProvider`.
   C'est ce qui rend le multi-modèle du §5.1 possible sans réécriture.

2. **Aucune logique métier dans un écran.**
   Elle vit dans `apps/api` (règles serveur) ou `packages/domain` (types et
   validation). Un écran qui décide d'une règle produit la fait diverger entre
   web et mobile.

3. **L'app cliente n'écrit jamais en base directement.**
   Supabase côté client sert uniquement à l'authentification, et à Realtime
   en lecture pour les discussions de groupe (exception consignée dans
   `docs/ARCHITECTURE.md` §2.2). Tout le reste passe par l'API (§5.3).

4. **Une conversation n'a pas de dossier parent unique.**
   Toujours passer par `conversation_folders`. Ne jamais ajouter de colonne
   `folder_id` sur `conversations` (§5.2, A.1).

5. **Aucun secret dans `apps/app`.**
   Les variables `EXPO_PUBLIC_*` sont embarquées dans le bundle, donc publiques.

6. **L'assistant propose, il n'exécute pas.**
   Un appel d'outil du modèle devient une suggestion en attente, jamais une
   action directe. L'utilisateur accepte ou ignore d'un geste (§12.1).

---

## Rules — à lire avant de coder

Fichiers dans `.claude/rules/`. **Lire celui qui correspond à la zone touchée
avant de modifier des fichiers**, pas après.

| Zone touchée                         | Fichier à lire                 |
| ------------------------------------ | ------------------------------ |
| N'importe laquelle                   | `.claude/rules/000-general.md` |
| `apps/api/`                          | `.claude/rules/100-api.md`     |
| `apps/app/`                          | `.claude/rules/200-app.md`     |
| Un service, ou ajout de tests        | `.claude/rules/300-tests.md`   |
| Toute décision de conception produit | `.claude/rules/400-produit.md` |

`400-produit.md` encode ce qui distingue Jean-Claude d'une IA conversationnelle
générique. À lire avant toute décision de conception, pas seulement de code.

## Skills

Dans `.claude/skills/`, découverts automatiquement — inutile de les charger à la
main. Catalogue et détail : `.claude/README.md`.

`api-module` · `app-feature` · `llm-provider` · `supabase-migration` ·
`ui-decision` · `daily-report`

## Design (refonte UI)

Refonte complète de l'UI, fonctionnalités inchangées. Ces règles s'appliquent à
tout travail de design, dans Figma comme dans le code. Détail et inventaires :
`docs/design/`.

- **Stack UI** : Tailwind + shadcn/ui. Reproduire les composants shadcn tels
  quels (noms, variantes, tokens) avant d'en inventer un.
- **Police** : Geist partout, **sans uniquement** — jamais Geist Mono ni aucune
  police mono.
- **Inspirations** : recent.design (minimalisme), wabi.ai (collaboratif,
  « sexy »), macro.com (interface pure).
- **Figma** : composants toujours à jour avec le code ; une page « Screens »
  où des **sections** regroupent les écrans ; **auto layout partout** ;
  **full width** (fill) sur les éléments pour que le responsive suive.
- **Design system** : le mettre à jour en continu — tout nouveau composant ou
  token créé pour un écran entre dans le design system dans la même passe.
- **Vocal** : Jean-Claude parle comme une personne (type Jarvis), mais reste
  une porte d'entrée de la même conversation, pas un mode (§12.3).
- **Orchestration** : la session principale délègue, les sous-sessions
  spécialisées travaillent en parallèle.

## Architecture

`docs/ARCHITECTURE.md` explique les quatre décisions structurantes et **pourquoi**
elles ont été prises. À lire avant toute modification structurelle.

`docs/SUIVI-BACKLOG.md` donne l'état d'avancement point par point — c'est un
livrable de fin de stage (§10), à tenir à jour.

`ROADMAP.md` (racine) porte la vision du produit, les priorités et les gros
chantiers ; `TODOLIST.md` (racine) porte la todo de Yann, avec le statut de
chaque point. À lire pour savoir quoi faire ensuite ; à tenir à jour quand une
PR avance un point. Elles pilotent, le backlog constate.

---

## Structure

```md
apps/api/ Hono — API commune · core/ → domain/ → feature/
apps/app/ Expo Router — web + iOS + Android
packages/ domain (Zod) · api-client · design — partagés des deux côtés
supabase/ Schéma Postgres + RLS
.claude/ Rules et skills du dépôt
```

Sens des dépendances côté API : `feature/` → `domain/` → `core/`. Jamais l'inverse.

---

## Vérifier avant de pousser

```bash
npm run typecheck
```

```bash
npm test
```

```bash
npm run build
```

Ce sont les trois commandes du job CI `verify`. `dev` et `main` sont protégés :
une PR dont la CI est rouge ne se merge pas, et `main` déploie sur Vercel.
Le flux complet est dans `.claude/rules/000-general.md`.

Puis mettre à jour `docs/SUIVI-BACKLOG.md`, `ROADMAP.md` et `TODOLIST.md` si un point a avancé.

## Contexte du sprint

10 jours effectifs, en solo. Le §0.1 impose un report **et** une démonstration
quotidiens à Yann — même partiels, bugués ou inachevés. Privilégier
systématiquement un périmètre réduit et stable à un périmètre large et instable
(Cible 2, §0.2).
