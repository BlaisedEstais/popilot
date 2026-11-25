# Phase 4a : copilote borné, erreurs lisibles, MCP essayé

> 🤖 **Mémoire des agents.** Consignes d'un chantier de la phase 4, écrites par l'orchestrateur le 19/11/2026 d'après la revue du jury ([`revues/2026-11-19-jury.md`](../revues/2026-11-19-jury.md), § 3.4, § 3.6 et améliorations n° 5, 7 et 9). Il tourne en même temps que les branchements finaux ([`phase-3b-branchements.md`](phase-3b-branchements.md)).

## Pourquoi

La revue a mesuré une question libre au copilote à 0,26 $ et 14 s, sept fois la moyenne annoncée par [`copilote.md`](../copilote.md) (0,035 $) : seul le préfixe est en cache, et la recherche « tous les retours » renvoie à elle seule environ 9 500 jetons. Pour un jury qui défend le « coût piloté », c'est un point faible, et pendant les 10 minutes de questions, la latence se voit. La revue a aussi relevé des erreurs écrites pour un développeur (empreinte, `LLM_MODE`), un toast « terminé » après un échec, et un serveur MCP jamais essayé avec un vrai client.

## Ce qu'il faut faire

1. **Borner le coût et la latence du copilote**
   - Un point de cache sur le dernier message à chaque étape (lire la documentation à jour de l'AI SDK et du fournisseur Anthropic pour la bonne façon de le poser ; vérifier dans le ledger que les jetons lus en cache montent d'une étape à l'autre).
   - Des résultats d'outils plafonnés et resserrés (`search_feedbacks` d'abord : nombre de résultats, extraits courts, comptes agrégés), sans perdre ce qu'il faut pour répondre juste et citer mot pour mot.
   - Mesurer avant / après : l'éval de dix questions (`pnpm eval copilote`, qui doit rester à 10/10 sur ses cinq mesures) et trois questions libres, dont celle de la revue (« Quel client nous a écrit le plus de messages… »). Donner la fourchette (minimum, médiane, maximum) de coût et de durée, et la mettre dans `docs/copilote.md` à la place de la seule moyenne.
2. **Des erreurs écrites pour un PO**
   - Le manque d'enregistrement en rejeu (`replay_miss`, `src/ai/model.ts`) : « Pas de réponse enregistrée pour cette question : passez en Hybride (Réglages) pour interroger le modèle. » L'empreinte et `LLM_MODE` vont dans le détail ou le journal, pas dans le message.
   - Le collage d'un message dont l'analyse échoue : la tâche et le toast disent « échec » avec la raison en mots, pas « terminé » (`src/web/features/comprendre/api.ts`, et la tâche côté serveur si c'est elle qui se dit réussie).
3. **Le serveur MCP essayé une fois avec un vrai client** : un client MCP scripté (SDK) ou l'inspecteur en ligne de commande, dans une version de plus de 14 jours, lancé par `pnpm dlx` ; `tools/list`, deux `tools/call` réels sur l'état de démo, une erreur. Aucune modification des configurations de Blaise (Claude Desktop, Claude Code). Dire dans `docs/copilote.md` ce qui a été essayé, et proposer une démonstration de 30 secondes (ou une diapositive) avec ses étapes.

## Ne pas faire

- Ne pas enregistrer (`LLM_MODE=record`) : les mesures se font en hybride ou en direct. Les questions de démo du copilote seront réenregistrées sur `main` après les fusions.
- Ne pas toucher à `scripts/demo-enregistrer.ts`, `src/server/store.ts`, `src/server/main.ts`, aux routes et pages du brief et du courrier, ni à `data/**` : c'est le chantier des branchements, en cours.
- Pas de déploiement, pas de publication.

## Fichiers à toi

`src/ai/pipelines/copilot/**`, `src/server/tools/**`, `src/core/tools/**`, `src/server/routes/copilot.ts`, `src/web/app/copilot-panel.tsx`, `src/web/features/copilot/**`, `src/mcp/**`, `evals/copilote/**`, `docs/copilote.md`, le message `replay_miss` de `src/ai/model.ts`, le toast et l'issue de tâche du collage (`src/web/features/comprendre/api.ts` et ce qui la produit côté serveur), et les tests de tout cela.

## Pratique

- Worktree `../boussole-wt/copilote-borne`, branche `feat/copilote-borne`, `.env` déjà copié (ne jamais l'afficher).
- Commandes lourdes par `scripts/lourd.sh` ; fichiers temporaires préfixés `copilote-borne-` ; `playwright-cli` muet, navigateur et serveurs fermés à la fin ; un autre agent tourne en parallèle (branchements, port 4174 pour ses e2e) : prends un autre port pour tes essais.
- Budget des appels réels : **0,80 $**. Le ledger du worktree fait foi.

## Fini quand

`scripts/lourd.sh pnpm check` vert, e2e du copilote vert, éval à 10/10, fourchette mesurée dans `docs/copilote.md`, `docs/journal/2026-11-19-copilote-borne.md` écrit (fait, vérifié et comment, avant / après chiffrés, écarts, coût, points faibles), branche poussée, `git status` propre, rien d'ouvert. Rapport final de 300 mots au plus.
