# Phase 4b : passe d'interface

> 🤖 **Mémoire des agents.** Consignes d'un chantier de la phase 4, écrites par l'orchestrateur le 19/11/2026 d'après la revue du jury ([`revues/2026-11-19-jury.md`](../revues/2026-11-19-jury.md) : § 3.2, 3.5, 3.6 et améliorations n° 2, 4 et 10) et le journal des branchements ([`journal/2026-11-19-branchements.md`](../journal/2026-11-19-branchements.md), « Points faibles »). Il tourne en même temps que le chantier du copilote borné ([`phase-4a-copilote-borne.md`](phase-4a-copilote-borne.md)).

## Pourquoi

L'interface a 13 / 20 à la revue : elle est sobre et prouve tout, mais elle est dense pour un PO « submergé », le moment fort de la démo (le courrier) se lit mal, et des finitions font « IA générique ». Thiga regardera la charge cognitive. Le but : qu'un PO pressé comprenne chaque écran en quelques secondes, sans rien perdre des preuves, qui restent à un clic.

## Ce qu'il faut faire

1. **Le courrier qui se lit** (n° 2) : en tête de la carte du courrier et de « Ce qui a bougé », ce qui change une décision (le cycle qui franchit son plafond : « Must 39 / 38,4 points », l'ARR potentiel bloqué par l'absence de SSO qui passe à 577 536 €, Ardanel qui menace de partir, le nouveau besoin), chacun avec sa cause et sa preuve ; replier les « même rang » et les petits reclassements dus à l'échelle (le score pondéré rapporté au maximum de la liste) derrière « N reclassements sans changement de leurs entrées » ; la tuile du nombre de mouvements ne compte plus ces derniers.
2. **Le brief qui propose un arbitrage, pas un candidat** (§ 3.5) : « À décider aujourd'hui » ne propose plus « Repasser en Should « SSO SAML 2.0 » ? » (le dernier Must au score pondéré du moment), mais l'arbitrage : quels Must sortir pour que le cycle tienne, ce que chacun coûte (points, ARR, comptes, objectif), et sous quels poids. Les faits restent calculés par le code (`src/core/brief/`).
3. **Fiches en deux niveaux** (n° 10) : la fiche d'un item commence par son verdict en trois lignes (rang, ce qui le porte, ce qui ferait bouger), puis la formule, les entrées avec leur provenance, les seuils, les avis de l'IA et les preuves, repliés. Même principe partout où une fiche dépasse un écran. L'onglet « Comparaison » reste, avec une phrase qui dit comment le lire.
4. **Fiches non modales quand le copilote est ancré** (branchements, « Points faibles ») : la fiche d'un feedback, d'un besoin ou d'un item s'ouvre à gauche du copilote sans le masquer aux lecteurs d'écran, et une question tapée dans le copilote garde la fiche ouverte comme contexte. La règle actuelle est dans `src/web/app/layout.tsx`.
5. **Finitions** (n° 4) : « 1er » partout où l'on écrit « 1e » (`src/core/scoring/format.ts` sait le faire : `ranking-table.tsx`, `capacity.tsx`, `comparison.tsx`) ; les pluriels (« 2 points à discuter », pas « point(s) ») ; « Situation : quand j'ouvre… » sans majuscule accolée (`story-detail.tsx`) ; les canaux en mots (« note commerciale », « mail ») ; des titres du brief qui ne coupent pas un mot (libellés courts, ou coupe au dernier mot entier) ; une espace insécable avant « ? », « ! », « : » et « ; » dans les textes de l'interface ; un seul format de date dans toute l'appli (le dire dans `architecture.md`).
6. **Le moment juste avant le courrier** : sur le chemin de démo, l'accueil montre le gabarit avec « Les données ont changé » après la fusion acceptée. Le rendre intentionnel et clair pour le jury (par exemple : « Le brief se réécrira avec le courrier du jour » à côté du bouton du courrier), sans rédaction automatique à chaque geste du PO.

## Ne pas faire

- Ne pas toucher aux fichiers du chantier du copilote borné : `src/web/app/copilot-panel.tsx`, `src/web/features/copilot/**`, `src/ai/**`, `src/server/tools/**`, `src/core/tools/**`, `src/mcp/**`, `src/web/features/comprendre/api.ts`.
- Ne pas changer les consignes envoyées aux modèles, sauf les faits du brief que demande le point 2. Si les faits du brief changent, réenregistrer seulement le brief (matin et après le courrier), jamais les questions du copilote, qui seront réenregistrées après la fusion du copilote borné.
- Pas de déploiement, pas de publication.

## Pratique

- Worktree `../boussole-wt/interface`, branche `feat/interface`, `.env` déjà copié (ne jamais l'afficher).
- Commandes lourdes par `scripts/lourd.sh` (un autre agent tourne en parallèle ; à partir de 8 h 30, une seule grosse commande à la fois sur ce Mac) ; fichiers temporaires préfixés `interface-` ; `playwright-cli` muet, navigateur et serveurs fermés à la fin ; un port libre pour tes essais (pas 4174, réservé aux e2e). Jamais de `pkill` large : arrête seulement les processus que tu as lancés.
- Budget des appels réels : **0,30 $** (le brief réenregistré si ses faits changent). Le ledger du worktree fait foi.

## Fini quand

`scripts/lourd.sh pnpm check` vert, `pnpm e2e` vert (le parcours de démo compris, mis à jour s'il lit des textes changés), `pnpm demo:enregistrer --verifier` vert ; captures avant / après des écrans touchés, à 1440 et 390 px, dans `docs/revues/captures/interface/` (une dizaine au plus) ; `docs/journal/2026-11-19-interface.md` écrit (fait, vérifié et comment, écarts, coût, points faibles) ; branche poussée, `git status` propre, rien d'ouvert. Rapport final de 300 mots au plus.
