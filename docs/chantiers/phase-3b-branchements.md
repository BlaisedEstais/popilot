# Phase 3b : branchements finaux et démo complète

> 🤖 **Mémoire des agents.** Consignes du chantier « Branchements » (un seul agent), écrites par l'orchestrateur le 19/11/2026 après la fusion des chantiers 1, 2 et 3 de la phase 3.

## Pourquoi ce chantier

Les trois chantiers de la phase 3 sont fusionnés dans `main`, mais chacun a laissé des branchements qu'il ne pouvait pas faire lui-même (fichiers d'un autre chantier). Ce chantier les fait tous, enregistre ce qui manque à la démo (le brief du matin, le brief d'après le courrier, les questions du copilote), et vérifie le parcours de démo complet, étapes 1 à 6.

## À lire d'abord

1. [`journal-de-bord.md`](../journal-de-bord.md), les entrées du 19/11.
2. Les sections « Ce qu'il faut des autres chantiers » et « Points faibles » de [`journal/2026-11-19-integration.md`](../journal/2026-11-19-integration.md), [`journal/2026-11-19-brief.md`](../journal/2026-11-19-brief.md) et [`journal/2026-11-19-copilote.md`](../journal/2026-11-19-copilote.md).
3. [`chantiers/phase-3-assemblage.md`](phase-3-assemblage.md) : le parcours de démo (6 étapes) et la définition du « fini », qui valent encore.
4. [`architecture.md`](../architecture.md) § 12 à 14 et les sections du brief et du copilote.

## Ce qu'il faut faire

1. **Brief du jour**
   - Une collection `briefs` dans `src/server/store.ts`, dans `SEEDABLE` : le service du brief y garde ses briefs (20 au plus, par empreinte des faits) au lieu de la mémoire. « Revenir au matin de la démo » remet le brief du matin ; un redémarrage du serveur ne l'oublie plus.
   - `daily_brief` en effort `low` dans `src/ai/config.ts` ; retirer `BRIEF_EFFORT` du pipeline (mesure : `journal/2026-11-19-brief.md`, « Essayé puis abandonné »).
   - Le courrier du jour envoie `{ "trigger": "courrier" }` à `POST /api/brief/regenerate`.
   - `CourrierButton` et `CourrierCard` (`src/web/features/courrier/`) aussi sur la page d'accueil : le présentateur lance le courrier depuis l'accueil, voit les six arrivées, puis le brief réécrit et le bouton « Ce qui a bougé ». La page « Feedbacks » garde les siens.
2. **Copilote** (voir `journal/2026-11-19-copilote.md`, « Ce qu'il faut des autres chantiers »)
   - Enregistrer ses questions de démo : le passage réservé de `scripts/demo-enregistrer.ts` (questions de départ de la page Priorisation, environ 0,15 $), plus une ou deux questions posées **après** le courrier (par exemple, depuis la page du Gantt v2, « Pourquoi est-il premier maintenant ? »), pour que l'étape 6 se rejoue même sans réseau.
   - Modèle : Opus 5.5 gardé (`config.ts`) ; Sonnet 5.5, mesuré équivalent, reste l'option d'une ligne (à citer dans le rapport, pas à changer).
   - Vérifier au navigateur la règle posée par le panneau ancré (les détails de feedback, de besoin et d'item s'ouvrent à sa gauche, un clic dans le copilote les ferme) sur l'accueil et la Priorisation.
3. **Démo enregistrée** (`LLM_MODE=record`), sans refaire le matin (aucun appel d'analyse, de regroupement ni de score) :
   - `pnpm demo:enregistrer --apres-midi` enregistre le brief du matin et le range dans `data/demo/etat` (collection `briefs`), puis, sur le chemin A (fusion du Gantt lisible acceptée, retour à « Équilibré », story du Gantt v2, courrier), le brief d'après le courrier et les questions de démo du copilote.
   - `pnpm demo:enregistrer --verifier` : tout se rejoue sans réseau, 0 $, état identique, `briefs` compris.
4. **E2E** : l'étape 1 (brief : `brief-points` 3 à 5, `brief-decisions`, `brief-moves`, la marque « Généré par l'IA », une preuve cliquable) et l'étape 6 (une question de démo du copilote, rejouée, avec ses citations cliquables) dans `tests/e2e/demo/parcours.spec.ts` ; `pnpm e2e` entier vert en rejeu.
5. **Petites dettes** : la variable `title` inutilisée dans `src/web/pages/stories.tsx` (annotation de la CI) ; les 21 réponses enregistrées du jeu factice de B (éval « arbitrer » sur le jeu factice) : les supprimer si plus rien ne les lit, sinon le dire dans le rapport, sans les réenregistrer.
6. **Écrans** : l'accueil avant et après le courrier, le panneau du copilote, à 1440 px et à 390 px (`playwright-cli` muet : `open … --config ~/.claude/playwright/cli.config.json`, navigateur fermé dès la vérification finie).

## Ne pas faire

- Ne pas toucher aux consignes d'analyse et de regroupement de Comprendre (`src/ai/pipelines/comprendre/**`) : l'empreinte de tout l'enregistrement du matin changerait (≈ 3,5 $). Une passe qualité est prévue à part (A6, A7).
- Ne pas refaire le matin de la démo. Pas de déploiement, pas de publication.

## Pratique

- Worktree `../boussole-wt/branchements`, branche `feat/branchements`, `.env` déjà copié (ne jamais l'afficher). Commits petits et clairs, poussés au fil de l'eau.
- Commandes lourdes (tests, build, e2e, enregistrement) par `scripts/lourd.sh` ; fichiers temporaires préfixés `branchements-` (plusieurs agents partagent le même dossier temporaire).
- Budget des appels réels : **1 $** (un brief coûte environ 0,07 $ ; une question du copilote, voir son journal). Le ledger du worktree fait foi.

## Fini quand

- `scripts/lourd.sh pnpm check` vert, `pnpm e2e` vert, `pnpm demo:enregistrer --verifier` vert ;
- `docs/journal/2026-11-19-branchements.md` écrit (fait, vérifié et comment, écarts, coût, points faibles), `docs/architecture.md` à jour ;
- branche poussée, `git status` propre, aucun serveur ni navigateur ouvert ;
- rapport final de 350 mots au plus : fait, vérifié, écarts, coût, points faibles, ce qui reste.
