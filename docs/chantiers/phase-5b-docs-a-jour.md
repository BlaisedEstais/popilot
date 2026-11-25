# Phase 5b : documents à jour, script de démo joué pour de vrai, captures finales

> 🤖 **Mémoire des agents.** Consignes d'un chantier sans code, écrites par l'orchestrateur le 19/11/2026, après la fusion des branchements (3b), du copilote borné (4a) et de la passe d'interface (4b).

## Pourquoi

Le dossier du jury et la préparation de Blaise ont été écrits avant ces trois fusions (premier jet, chantier 5a). Les chiffres, l'interface et le parcours ont changé. Blaise va bientôt jouer la démo avec le script (tâche 1 de son kit) : le script doit correspondre geste par geste à l'appli d'aujourd'hui, et chaque chiffre des documents doit être juste.

## Ce qu'il faut faire

1. **Jouer la démo en suivant le script, pour de vrai.** Appli de `main` construite et servie en **rejeu** (`LLM_MODE=replay`), fenêtre de 1440 × 900, en partant de Réglages, « Revenir au matin de la démo ». Suivre `script-demo.md` (dépôt de préparation) geste par geste, sur le chemin enregistré (voir `journal/2026-11-19-integration.md`, « Pour la démo », et `tests/e2e/demo/parcours.spec.ts`). Corriger le script partout où l'appli diffère (libellés, clics, ordre, ce qui est replié, ce qu'on voit après le courrier), noter les durées réelles, et mettre à jour les phrases à dire si l'écran dit autre chose. Un défaut de l'appli trouvé en route ne se corrige pas ici : le noter dans le rapport (écran, geste, ce qui se passe).
2. **Les captures finales** pour le deck et le README, à 1440 × 900, dans `docs/restitution/captures/` : le brief du matin, la consigne cachée barrée, les besoins et la règle d'émergence, la priorisation avec « Croissance Enterprise », le verdict d'une fiche d'item, la story du Gantt v2, la carte du courrier, « Ce qui a bougé », le brief d'après le courrier, le copilote avec son pied « Vérifié ». Une douzaine au plus, PNG compressés, nommés dans l'ordre du parcours.
3. **Boussole, documents du jury** : `README.md`, `docs/restitution/demarche.md` et `docs/restitution/couverture.md` mis à jour : chiffres (tests, e2e, `--verifier`, fourchette de coût du copilote dans `docs/copilote.md`, coût total des appels dans `journal-de-bord.md`), parcours en six étapes tel qu'il se joue maintenant, limites (retirer ce qui est corrigé : horloge, coût du copilote, erreurs en jargon, 390 px ; garder ce qui reste : A6, A7, sens du Gantt non contrôlé, aucun essai par un vrai PO, éval des stories à relancer), et les phases 3b, 4a et 4b dans la démarche. Les captures du point 2 remplacent les liens vers celles de la revue.
4. **Le dépôt de préparation de Blaise** : `script-demo.md` (point 1), `questions-reponses.md` (les réponses touchées par les trois fusions), `deck-plan.md` (les captures du point 2, et ce qui a changé dans le parcours), `kit-blaise.md` (les prérequis de la tâche 1 sont remplis ; vérifier que chaque commande et chaque geste du protocole marchent).

## Ne pas faire

- **Aucun appel au modèle** (budget : 0 $) : jamais `LLM_MODE=hybrid` ni `record`. Un geste qui demanderait un appel est un écart au chemin enregistré : le noter, revenir au matin, reprendre.
- Aucun changement de code, de tests ou de données. Pas de publication, pas de message à qui que ce soit.
- Ne rien inventer sur Blaise : ses lignes restent « à compléter ».

## Pratique

- Worktree `../boussole-wt/docs-a-jour`, branche `feat/docs-a-jour` ; fichiers temporaires préfixés `docs-a-jour-`.
- Build et serveur par `scripts/lourd.sh` pour le build ; serveur sur un port libre (pas 4174), arrêté à la fin ; `playwright-cli` muet (`open … --config ~/.claude/playwright/cli.config.json`), navigateur fermé dès la vérification finie ; jamais de `pkill` large. Après 8 h 30, une seule grosse commande à la fois sur ce Mac.
- Le dépôt de préparation (dépôt privé de Blaise, synchronisé toutes les 2 à 4 minutes) : lire son `AGENTS.md` ; dossier principal, branche principale, sans branche, `stash`, `reset`, `checkout` ni `rebase` à la main ; `git add` de tes seuls fichiers, commit, `git push` (refusé : `git pull --rebase` puis `git push`) ; ne pas toucher à `LOG-AGENTS.md`.
- Écriture : français, clair, verdict d'abord ; aucun retour à la ligne en dur au milieu d'un paragraphe ; chaque chiffre retrouvé dans le dépôt.

## Fini quand

Le script a été joué en entier en rejeu et corrigé ; les captures sont faites ; les sept documents sont à jour, relus une fois en entier, commités et poussés (Boussole sur `feat/docs-a-jour`, le dépôt de préparation sur sa branche principale) ; rien d'ouvert. Rapport final de 300 mots au plus : durée réelle de la démo par étape, défauts de l'appli trouvés, ce qui a changé dans les documents, ce qui attend encore Blaise.
