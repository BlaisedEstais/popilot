# Phase 4e : réenregistrer toute la démo, une seule fois, avec les choix finaux

> 🤖 **Mémoire des agents.** Consignes écrites par l'orchestrateur le 20/11/2026, après la fusion des deux chantiers qualité (Comprendre et stories) dans le commit e14fa4a.

## Pourquoi

Les deux chantiers qualité ont changé ce qui part au modèle : la consigne d'analyse (`analyse-v3`, règle des demandes posées en question, Haiku 5.5 gardé après comparaison avec Sonnet et Opus) et les consignes de rédaction, de relecture et de révision des stories (22e contrôle, `scenario-meaning`). Les empreintes de presque toutes les réponses enregistrées changent : la démo ne se rejoue plus (l'étape 4 et l'étape 5 du parcours e2e échouent en rejeu). Il faut tout réenregistrer, une seule fois, puis revérifier que la démo raconte toujours la même histoire, et le dire honnêtement si ce n'est pas le cas. Détail : [`journal/2026-11-20-qualite-comprendre.md`](../journal/2026-11-20-qualite-comprendre.md), [`journal/2026-11-20-qualite-stories.md`](../journal/2026-11-20-qualite-stories.md).

## Ce qu'il faut faire

1. `scripts/lourd.sh pnpm check` sur la fusion (doit être vert avant tout appel).
2. Retirer les réponses périmées (`git rm -r` des dossiers `data/replay/` d'`analyze_feedback`, `consolidate_needs`, `score_item`, `write_story`, `critique_story`, `daily_brief`, `copilot` et des autres tâches de rédaction des stories s'il y en a ; garder `healthcheck`), puis `LLM_MODE=record pnpm demo:enregistrer` (le matin et les après-midi, brief et copilote compris). Lire d'abord le script et son `--help` : s'il faut plusieurs passes (matin, puis `--apres-midi`), les faire dans l'ordre.
3. **Revérifier l'histoire de la démo** sur l'état enregistré :
   - les assertions de scénario d'Arbitrer (A1 à A12) sur le matin et après le courrier : le Gantt v2 émergent et seul émergent, le client qui crie hors du top 5, le SSO qui monte avec « Croissance Enterprise », les injections sans effet, le partage qui gagne un compte, le Gantt v2 1er après le courrier avec le signal de départ d'Ardanel, le cycle qui déborde ;
   - `EVAL_SPLIT=all pnpm eval comprendre` en rejeu (A6 doit passer ; A7 est une limite connue et assumée : Haiku gardé) ;
   - les stories du matin et celle du Gantt v2 : 22 contrôles sur 22 ;
   - la fusion proposée sur le chemin de démo existe toujours (son nom peut changer).
   Si un moment clé ne tient plus, chercher la cause dans le produit ; ne jamais retoucher la vérité terrain ni les données. Une étape non déterministe (le regroupement) peut être relancée une fois si la première passe est atypique, en le disant dans le journal avec les deux résultats.
4. `LLM_MODE=replay pnpm demo:enregistrer --verifier` : tout rejoué, 0 $, état identique (les manques connus des chemins B et C exceptés, s'ils sont toujours là).
5. Les e2e : mettre à jour ce qui lit un nom de besoin ou un chiffre qui a changé, sans affaiblir ce qu'ils vérifient ; `pnpm e2e` vert.
6. Écrire dans `docs/journal/2026-11-20-reenregistrement.md` ce qui a changé dans la démo (noms des besoins, chiffres, ordre), pour le chantier suivant, qui mettra à jour le script, les captures et les documents.

## Ne pas faire

- Ne pas changer les consignes, les modèles ni le code des pipelines : ce chantier enregistre et vérifie. Un défaut trouvé se note, avec sa cause.
- Ne pas mettre à jour le script de démo, les captures ni les documents du jury : c'est le chantier suivant.
- Pas de déploiement, pas de publication.

## Pratique

- Worktree `../boussole-wt/qualite-comprendre` (tête détachée sur e14fa4a, la fusion des deux chantiers qualité) : créer la branche `feat/reenregistrement` dessus avant le premier commit. `.env` présent (ne jamais l'afficher).
- Commandes lourdes par `scripts/lourd.sh` (il attend aussi les gros travaux des autres projets du Mac) ; fichiers temporaires préfixés `reenregistrement-` ; `playwright-cli` muet si besoin ; jamais de `pkill` large.
- **Budget : 6 $ d'appels réels, plafond strict** (le premier enregistrement complet a coûté 3,49 $ pour le matin, plus environ 0,6 $ pour l'après-midi, le brief et le copilote). Le ledger du worktree fait foi ; s'arrêter et le dire si le reste ne suffit pas.

## Fini quand

`pnpm check`, `pnpm e2e` et `--verifier` verts ; journal écrit ; branche poussée, `git status` propre, rien d'ouvert. Rapport final de 300 mots au plus : coût, assertions avant / après, ce qui a changé dans la démo, défauts trouvés.
