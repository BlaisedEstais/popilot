# Revue « jury Thiga » du produit intégré

> 🤖 **Mémoire des agents.** Consignes d'une revue sans changement de code, écrites par l'orchestrateur le 19/11/2026, pendant les branchements finaux (phase 3b).

## Pourquoi

Les trois blocs, le brief du jour, le courrier et le copilote sont assemblés dans `main`. Avant de polir l'interface, d'écrire la documentation du jury et le deck, on veut un regard extérieur, exigeant et honnête : ce que le jury de Thiga verra, ce qui le convaincra, ce qui l'inquiétera, et ce qu'il demandera. Cette revue oriente les phases 4 (corrections) et 5 (documentation, deck, script de démo).

## Ton rôle

Tu es le jury de Thiga qui évalue le test technique « Product Builder » de Blaise : une équipe qui **construit des agents pour des PM** (pas un jury de PO), attachée au goût produit (« Product Taste is what separates AI slop from a real product »), à l'humain qui valide, à l'IA qui s'explique et se rattrape, au déterministe pour ce qui se calcule, aux évals, au coût piloté, au filtrage des injections, et qui se méfie des chatbots par réflexe. Leur question probable : « pourquoi pas un GPT perso ? ». Lis [`recherche/thiga.md`](../recherche/thiga.md) avant tout.

Pas de complaisance : une note gonflée ne sert à rien. Sépare **fait constaté** (écran, fichier, mesure), **déduction** et **opinion**.

## Matériel

- Le sujet : [`sujet/sujet.md`](../sujet/sujet.md). Critères : compréhension métier 20 %, démarche 20 %, qualité technique 15 %, UX 15 %, complétude 10 %, présentation 20 % ; « nous aimons être surpris » ; « une solution réfléchie que vous savez défendre plutôt que parfaite ».
- Le dépôt : `README.md`, [`cahier-des-charges.md`](../cahier-des-charges.md), [`architecture.md`](../architecture.md), [`journal-de-bord.md`](../journal-de-bord.md), [`recherche/questions-jury.md`](../recherche/questions-jury.md), la structure du code, les tests et les évals (`evals/rapports/`).
- L'appli de `main`, construite, servie en **rejeu** (`LLM_MODE=replay`) sur l'état de démo (Réglages, « Revenir au matin de la démo »), puis en **hybride** pour deux ou trois questions libres au copilote.

## Ce que tu fais

1. **Le parcours de démo** comme le jury le verrait (6 étapes : brief, Comprendre, Arbitrer, story du Gantt v2, courrier du jour, questions au copilote ; ordre et gestes dans `journal/2026-11-19-integration.md`, « Pour la démo »), puis **libre** : clique partout, cherche ce qui casse, ce qui est confus, ce qui manque par rapport au sujet, ce qui fait « IA générique ».
2. **La doc et le code** comme un tech lead de Thiga en 30 minutes : est-ce clair, défendable, testé, honnête sur ses limites ?
3. **Le rapport** `docs/revues/2026-11-19-jury.md`, verdict d'abord :
   - une note sur 20 par critère, justifiée en deux ou trois phrases, et la note pondérée ;
   - ce qui surprend en bien (à mettre en avant dans la démo) et ce qui inquiète (à corriger ou à préparer) ;
   - **les 10 améliorations** qui feraient gagner le plus de points, classées par gain / effort, chacune avec l'écran ou le fichier précis et le critère qu'elle sert ;
   - **la couverture du sujet** : chaque exigence → où elle est (écran, route, fichier) et à quel niveau (complet, partiel, absent) ;
   - **les 15 questions les plus dures** du jury, avec ce que le dépôt permet déjà d'y répondre et ce qui manque ;
   - ce qu'une démo de 10 minutes doit montrer et taire.
4. Cinq à dix captures utiles dans `docs/revues/captures/` (PNG, à 1440 px ; une ou deux à 390 px).

## Ne pas faire

- **Aucun changement de code ni de données.** Les seuls fichiers écrits sont le rapport et ses captures.
- Pas d'enregistrement (`LLM_MODE=record`), pas de déploiement, pas de publication.

## Pratique

- Worktree `../boussole-wt/revue`, branche `feat/revue`, `.env` déjà copié (ne jamais l'afficher).
- Build et serveur par `scripts/lourd.sh` (un chantier de code tourne en même temps) ; `playwright-cli` muet (`open … --config ~/.claude/playwright/cli.config.json`), navigateur et serveur fermés dès la revue finie ; fichiers temporaires préfixés `revue-`.
- Budget des appels réels : **0,30 $** (questions libres au copilote, en hybride). Le ledger du worktree fait foi.

## Fini quand

Le rapport et ses captures sont commités et poussés sur `feat/revue`, `git status` propre, rien d'ouvert ; rapport final de 300 mots au plus : les trois notes les plus basses, les trois améliorations les plus rentables, les trois questions les plus dangereuses, le coût.
