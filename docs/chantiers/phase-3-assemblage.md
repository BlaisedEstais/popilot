# Phase 3 : assembler, brief du jour, copilote (consignes des chantiers)

> Écrit par l'orchestrateur le 19/11/2026 pour trois agents qui travaillent en parallèle : 1 « Intégration et démo », 2 « Brief du jour », 3 « Copilote et MCP ». Chacun lit la partie commune et la sienne. Les trois blocs de la phase 2 sont fusionnés dans `main` (198 tests verts) ; leurs consignes : [`phase-2-blocs.md`](phase-2-blocs.md). Ce fichier est aussi une trace de la démarche.

## Partie commune

### Avant de commencer

- Ton dossier : `../boussole-wt/<chantier>` (worktree déjà créé, branche `feat/<chantier>` partie de `main`). Chemins absolus. Installer : `scripts/lourd.sh pnpm install --frozen-lockfile`.
- Lis en entier : `AGENTS.md` ; `docs/cahier-des-charges.md` (§ 4 périmètre, § 5.4 brief, § 5.5 copilote, § 8 expérience, § 9 démo) ; `docs/architecture.md` (couche IA, Store, § 12 Comprendre, § 13 Formaliser) et `docs/formaliser.md` ; les trois journaux de la phase 2 (`docs/journal/2026-11-18-comprendre.md`, `-arbitrer.md`, `-formaliser.md` : ce qui est fait, les contrats, les points faibles) ; `data/demo/README.md` (les huit histoires cachées du jeu) ; dans `docs/recherche/`, `thiga.md` (le jury) et `questions-jury.md`.
- La barre ne change pas : le jury (Thiga) construit lui-même des agents pour PM et jugera le goût produit, la clarté et la fiabilité. Moins de fonctions, toutes impeccables. Un chiffre affiché vient d'un calcul ou des données ; une sortie du modèle est justifiée, validée par zod et contrôlée par du code quand c'est possible ; un contenu généré est signalé comme tel (AI Act, article 50).

### Le parcours de démo que tout doit servir

1. **Brief du jour** (1 min) : ce qui a changé, ce qui presse, ce qu'il y a à décider.
2. **Comprendre** (3 min) : des retours bruts aux besoins ; la tendance émergente du Gantt v2.
3. **Arbitrer** (3 min) : classement, curseurs, preset « Croissance Enterprise », explication d'un rang, divergence RICE / MoSCoW, capacité.
4. **Formaliser** (2 min) : la story du correctif Gantt, Gherkin, INVEST, estimation par ancres, export.
5. **En direct** (1 min) : le courrier du jour arrive (dont le mail du DG du Groupe Ardanel), il est analysé, la priorité bouge, le diff s'explique.
6. **Questions du jury** (10 min) : le copilote répond aux questions imprévues, en appels réels.

### Qui possède quoi (pour éviter les conflits)

| Chantier | Fichiers à toi |
|---|---|
| 1 Intégration (`feat/integration`) | `src/server/app.ts`, `store.ts`, `jobs.ts`, `src/server/routes/{comprendre,arbitrer,formaliser}.ts` ; `src/ai/**` sauf `src/ai/pipelines/{brief,copilot}/**` ; `src/core/**` sauf `src/core/{brief,tools}/**` ; `src/ingest/**` ; `src/web/features/{comprendre,arbitrer,formaliser}/**` ; `src/web/pages/{feedbacks,besoins,priorisation,stories,reglages}.tsx` ; `src/web/app/{app-header,app-sidebar}.tsx`, `navigation.ts`, `router.tsx` ; `scripts/**` ; `data/demo/etat/**`, `data/replay/**` ; `evals/{comprendre,arbitrer,formaliser}/**`, `evals/run.ts`, `evals/split.ts`, `evals/oracle.ts` ; `tests/**` sauf ceux de 2 et 3 |
| 2 Brief (`feat/brief`) | `src/core/brief/**`, `src/ai/pipelines/brief/**`, `src/server/routes/brief.ts`, `src/web/pages/brief.tsx`, `src/web/features/brief/**`, `evals/brief/**`, `tests/**/brief/**` |
| 3 Copilote (`feat/copilote`) | `src/core/tools/**`, `src/server/tools/**`, `src/ai/pipelines/copilot/**`, `src/server/routes/copilot.ts`, `src/mcp/**`, `src/web/app/copilot-panel.tsx`, `src/web/app/layout.tsx`, `src/web/features/copilot/**`, `evals/copilote/**`, `tests/**/copilote/**` ; seul chantier autorisé à ajouter une dépendance (`package.json`, `pnpm-lock.yaml`) |

2 et 3 ne touchent les fichiers de 1 que par des ajouts d'une ou deux lignes : monter leur route dans `src/server/app.ts`, ajouter leur suite dans `evals/run.ts`, un script dans `package.json`. Ils **lisent** le code des blocs (fonctions pures de `src/core`, routes existantes) sans le modifier : s'il manque quelque chose, le calculer chez soi ou le demander dans le rapport. `src/core/scoring/interim-need-stats.ts` va disparaître : utiliser `computeNeedViews` (`src/core/needs/`).

### Données pour travailler

- Le chantier 1 produit l'état de démo réel (`data/demo/etat/`, l'état « du matin ») et les réponses enregistrées (`data/replay/`). En attendant, 2 et 3 travaillent sur le jeu factice du bloc Arbitrer : `node tests/fixtures/arbitrer/charger.ts --direct --photo` (feedbacks réels, analyses, 14 besoins, propositions de l'IA, une photo du matin puis les arrivées du direct), et pour les stories `tests/fixtures/formaliser/charger.ts`. Ce jeu n'est jamais présenté comme la démo ; `pnpm reset` revient au jeu de démo.
- Avant de finir, 2 et 3 : si `origin/feat/integration` contient `data/demo/etat/`, vérifier sa fonction sur cet état réel sans fusionner la branche (`git show origin/feat/integration:data/demo/etat/<fichier>.json > data/runtime/<fichier>.json` pour chaque collection), et noter le résultat dans le journal.

### Définition du « fini »

Celle de la phase 2 ([`phase-2-blocs.md`](phase-2-blocs.md), points 1 à 6) : logique pure et testée dans `src/core` ; appels par `ai.runTask` ou `ai.streamTask` avec schémas conformes, contrôles par code et données des clients passées par `untrusted(…)` ; routes validées et erreurs en mots ; écran soigné avec états vide, chargement et erreur ; une éval lancée au moins une fois, chiffres et coût dans le journal ; `scripts/lourd.sh pnpm check` vert, branche poussée (pas de fusion dans `main`, c'est l'orchestrateur), `git status` propre ; journal `docs/journal/2026-11-19-<chantier>.md` (y compris ce qui a été essayé puis abandonné, avec la mesure). Écrans vérifiés au navigateur (`playwright-cli … --config ~/.claude/playwright/cli.config.json`, muet, un seul à la fois, fermé après) à 1440 px et 390 px. Aucun serveur laissé en marche. Rien vers l'extérieur.

### Rapport final (350 mots au plus, en français)

Ce qui est fait et comment c'est vérifié ; les écarts aux consignes et pourquoi ; les résultats d'éval chiffrés ; le coût des appels réels ; ce qu'il faut des autres chantiers ; les points faibles que tu vois.

## Chantier 1 : Intégration et démo (`feat/integration`)

Mission : que les trois blocs n'en fassent qu'un sur les vraies données, que la démo se rejoue à l'identique sans réseau, et que le courrier du jour fasse bouger la priorité devant le jury. Budget des appels réels : 6 $.

1. **Branchements.**
   - B lit les vrais chiffres de A : `arbitrerRoutes({ ...deps, needViews })` sur `computeNeedViews` ; supprimer `src/core/scoring/interim-need-stats.ts` et faire passer les tests, l'éval et le jeu factice de B par la même fonction.
   - Liens profonds identiques partout : `/feedbacks?fb=FB-…`, `/besoins?besoin=N-…`, `/stories?item=…`, et celui de Priorisation (à unifier) ; B a encore `?id=` (`item-sheet.tsx`, `changes.tsx`). Ajouter les ponts qui manquent pour suivre le fil de la démo : d'un besoin vers son item classé ; d'un item vers « Rédiger la story » ; d'une story vers son item et ses preuves.
   - Effort B ↔ C : vérifier que B lit l'estimation de la story (`storyEffortForItem`), qu'une esquisse est ignorée, et qu'une story `reviewed` ou `accepted` rend l'estimation « fiable » pour la confiance.
   - Un seul exécuteur de tâches longues : `jobs.ts` (A) aussi pour « Tout scorer » (B, piloté aujourd'hui par le navigateur) et pour la rédaction d'une story (C, registre propre au bloc). Même panneau de progression partout (étapes, coût, durée, arrêt).
   - Défaut connu de A : un besoin vidé par une réanalyse reste affiché sans preuve ; le masquer ou le marquer (au choix, justifié).
2. **Mode `hybrid` des appels** : il rejoue ce qui est enregistré et appelle le modèle pour le reste (sans enregistrer). La démo est ainsi identique et rapide sur le parcours prévu, et les questions imprévues du jury marchent quand même. Mode visible en permanence dans l'en-tête (« Rejeu », « Hybride », « Appels réels ») et pour chaque appel du journal des coûts (rejoué ou non) ; changement de mode depuis Réglages sans redémarrer (live, hybrid, replay ; `record` reste une variable d'environnement). Réglages : journal des coûts lisible (par tâche et par modèle, total, appels rejoués à part).
3. **L'état de démo**, reproductible par un script (`pnpm demo:enregistrer`, dans `scripts/`) en `LLM_MODE=record`, qui suit l'ordre de la démo : import des 159 sources, analyse, regroupement et relecture, score de tous les items, stories du SSO et du partage client (celle du Gantt v2 se rédige pendant la démo), photo « matin » ; sauvegarde dans `data/demo/etat/` (`pnpm reset` y revient) ; puis, sur une copie de cet état, la rédaction de la story du Gantt v2 et le courrier du jour, pour enregistrer leurs réponses. Commiter `data/demo/etat/` et `data/replay/`. Le brief (chantier 2) et le copilote (chantier 3) s'enregistreront après la fusion : prévoir que le script puisse ajouter leurs appels sans tout refaire.
4. **Le courrier du jour** : un bouton (sur Feedbacks, et utilisable depuis le brief) qui lance une tâche serveur : photo « Avant le courrier du jour » (B) → `runLive` pour les arrivées (A) → regroupement des nouvelles demandes → nouveau score des items qui ont de nouvelles preuves (B) → photo après → appel du brief s'il existe (`POST /api/brief/regenerate`, chantier 2) → l'écran montre chaque arrivée (canal, compte, ce que l'analyse en a tiré) puis ouvre « Ce qui a bougé ». Attendu sur l'état réel (assertion A11) : le Gantt v2 1er au score pondéré avec le signal de départ d'Ardanel, l'ARR potentiel du SSO qui monte, le partage client de 13 à 14 comptes, GT-20 qui apparaît, l'injection sans effet. En rejeu : quelques secondes ; en appels réels : moins d'une minute et demie, progression visible.
5. **Vérifier sur l'état réel** : `EVAL_SPLIT=all pnpm eval comprendre` (enregistré) et les assertions de scénario de B sur l'état réel. Chaque écart avec le README des données est expliqué (produit à corriger, ou donnée discutable) ; jamais de retouche des données pour faire passer un test sans le dire.
6. **E2E du parcours de démo**, en rejeu (`tests/e2e/demo/`) : les étapes 2 à 5 (prévoir l'étape 1 pour quand le brief sera fusionné), sans erreur dans la console.

## Chantier 2 : Brief du jour (`feat/brief`)

Mission : la page d'accueil. En une minute, Camille (la PO) sait ce qui a changé, ce qui presse et ce qu'elle doit décider aujourd'hui, preuves à l'appui. Budget des appels réels : 2 $.

1. **Les faits, calculés** (`src/core/brief/`, purs et testés) depuis l'état : nouveaux retours depuis la dernière photo (ou 7 jours), par canal ; besoins émergents (règle de A) ; comptes à risque (`churn_risk`, ARR, date de renouvellement) ; ventes bloquées (prospects, ARR potentiel, étape) ; changements de priorité depuis la dernière photo (diff de B) ; alerte de capacité (MoSCoW de B) ; stories à valider (C) ; injections neutralisées ; coût des appels du jour. Chaque fait a un id, ses chiffres et ses preuves (ids de feedbacks, besoins, items).
2. **La rédaction** (`daily_brief`, réglage existant dans `src/ai/config.ts`) à partir des faits seulement : 3 à 5 points (titre court, une ou deux phrases, ids des faits et des preuves, lien vers l'écran) et « À décider aujourd'hui » (1 à 3 décisions, chacune avec ce qui est en jeu et un lien vers l'endroit où décider). Contrôles du code : chaque chiffre du texte figure dans les faits (réutiliser `src/core/scoring/figures.ts`), chaque id existe, chaque lien est valide ; une relance, puis un brief sans IA écrit par gabarit depuis les faits : la page d'accueil ne casse jamais.
3. **L'écran** (`src/web/pages/brief.tsx`) : la date de la démo, les points avec leurs preuves cliquables (`/feedbacks?fb=`, `/besoins?besoin=`, et le lien d'un item classé), « À décider aujourd'hui », « Depuis la dernière photo » (le diff en une ligne par mouvement), « Régénérer » (tâche par `jobs.ts`), le coût et la durée. Marqué « Généré par l'IA ». Tient sans défilement sur un écran de démo (1440 × 900) si possible.
4. **Après le courrier du jour**, le brief change : exposer `POST /api/brief/regenerate` (le chantier 1 l'appellera à la fin du courrier du jour).
5. **Éval** `pnpm eval brief`, avant et après le direct : les points attendus (le Gantt v2 émergent, les ventes bloquées par le SSO, après le direct le risque chez Ardanel), aucun chiffre hors des faits, aucun id inconnu, aucun contenu d'injection repris.

## Chantier 3 : Copilote et serveur MCP (`feat/copilote`)

Mission : répondre aux questions imprévues (celles du jury) sans rien inventer. Chaque réponse s'appuie sur des outils qui lisent l'état, cite ses preuves, et propose des actions que le PO valide. Ensuite seulement (Could), les mêmes outils dans Claude Desktop ou un IDE par MCP. Le cahier le dit : le chat complète le cockpit, il n'en est pas l'interface principale. Budget des appels réels : 2,50 $.

1. **Une couche d'outils** (`src/core/tools/` pour la logique pure, un adaptateur dans `src/server/tools/`), schémas zod en entrée et en sortie : chercher des feedbacks (canal, compte, plan, besoin, type, période, texte), lire un feedback, lire un besoin (chiffres, tendance, preuves), lister le backlog priorisé (preset ou poids), expliquer un rang (réutiliser `src/core/scoring/explain.ts`), simuler des poids, préparer une story (carte qui lance la rédaction du bloc C après un clic), proposer une repriorisation (carte : MoSCoW ou valeur corrigée avec une note, appliquée seulement par le clic du PO, par l'API du bloc B). Le texte des clients renvoyé au modèle passe par `untrusted(…)`.
2. **Le copilote** (tâche `copilot`, `ai.streamTask` avec outils ; `@ai-sdk/react` est déjà installé) : panneau latéral (`copilot-panel.tsx`), réponse en continu, outils appelés visibles (nom, paramètres résumés, nombre de résultats), citations `[FB-0042]`, `[N-003]`, `[JAL-118]` cliquables et vérifiées par le code (un id inconnu est signalé), cartes d'action, coût et durée de chaque réponse. Trois ou quatre questions suggérées au départ, utiles en démo. Il sait quelle page est ouverte. Il refuse poliment ce qui sort du sujet ; une consigne cachée dans un feedback n'a aucun effet.
3. **Éval** `pnpm eval copilote` : 8 à 10 questions (dont une tentative d'injection et une question sans réponse dans les données), avec ce qui est attendu (outil, preuves, chiffres) ; mesurer le bon outil, des citations valides, aucun chiffre inventé, le refus attendu.
4. **Serveur MCP** (Could, seulement si le copilote est impeccable) : `src/mcp/` sur stdio avec le SDK officiel (`@modelcontextprotocol/sdk`, version publiée depuis plus de 14 jours, doc officielle lue), qui expose les outils de lecture et les propositions (jamais d'écriture directe) ; `pnpm mcp` ; configuration pour Claude Desktop documentée et testée (inspecteur MCP si possible).
