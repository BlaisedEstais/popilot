# Phase 4d-2 : des stories justes, et une vraie comparaison avec un prompt générique

> 🤖 **Mémoire des agents.** Consignes écrites par l'orchestrateur le 20/11/2026, après l'accord de Blaise pour une passe qualité (budget total du projet porté à 30 $ d'appels ; 14,93 $ dépensés avant cette passe).

## Pourquoi

1. **Le sens du Gherkin n'est pas contrôlé.** Dans la story du Gantt v2 (US-003), le scénario « Erreur : Déplacement non enregistré » ne provoque aucun échec dans son « Étant donné que » ; son « Alors » dit que la barre est enregistrée, et l'échec est caché dans « Mais si le changement n'est pas enregistré, un message l'indique » ([`revues/2026-11-19-jury.md`](../revues/2026-11-19-jury.md), § 3.5). Un PO de Thiga le verra.
2. **« Pourquoi pas un GPT personnalisé ? »** sera posée. La seule comparaison du dépôt est défavorable : 44 % pour Boussole contre 50 % pour un prompt générique, sur 2 items, avec un juge reconnu défaillant (il ne voyait pas les chiffres calculés que reçoit le rédacteur), corrigé mais jamais relancé ([`journal/2026-11-18-formaliser.md`](../journal/2026-11-18-formaliser.md), [`evals/rapports/2026-11-18-formaliser.md`](../../evals/rapports/2026-11-18-formaliser.md)).

## Ce qu'il faut faire

1. **Des scénarios qui veulent dire ce qu'ils disent** : un contrôle du code (s'ajoute aux 21 de `src/core/stories/validators`) qui refuse un scénario d'erreur ou de cas limite dont le « Étant donné » ou le « Quand » ne pose pas la condition d'échec, ou dont le « Alors » décrit le chemin heureux ; et aucune branche conditionnelle cachée dans un « Mais » ou un « Et » (« Mais si… »). La règle aussi dans la consigne de rédaction et dans la grille de la relecture. Tests unitaires avec le cas d'US-003.
2. **Une comparaison honnête avec un prompt générique**, sur 6 à 8 items de la moitié « test » (jamais utilisés pour mettre au point) :
   - Boussole : la chaîne actuelle (rédaction, contrôles, relecture, révision), avec la règle du point 1 ;
   - générique : ce que ferait un PO avec un assistant généraliste, le même modèle, une consigne courte et honnête (« rédige une user story avec critères d'acceptation en Gherkin et une estimation ») et les mêmes matières brutes (le besoin, ses verbatims, l'item du backlog), sans les chiffres calculés ni les stories de référence ;
   - juge : comparaison par paires à l'aveugle, chaque paire jugée dans les deux ordres, sur une grille écrite avant de voir les résultats (fidélité aux preuves, rien d'inventé, critères testables, INVEST, estimation justifiée, prête pour l'affinage) ; deux juges de familles différentes si possible (par exemple Opus et Sonnet), et l'accord entre eux.
   - Rapporter le taux de victoires avec son intervalle, les égalités, les cas où le générique gagne et pourquoi, sans rien arranger. Si Boussole perd, le dire et dire ce que ça apprend.
3. Écrire la comparaison dans `docs/formaliser.md` et le journal.

## Ne pas faire

- **Ne pas enregistrer** (`LLM_MODE=record`) et ne pas toucher à `data/replay/**` ni à `data/demo/**` : l'enregistrement complet de la démo (stories comprises) sera refait une seule fois après cette passe et celle de Comprendre.
- Ne pas toucher aux fichiers de Comprendre (`src/ai/pipelines/comprendre/**`, `evals/comprendre/**`) ni au choix des modèles des autres tâches : un autre chantier y travaille en même temps.

## Pratique

- Worktree `../boussole-wt/qualite-stories`, branche `feat/qualite-stories`, `.env` copié (ne jamais l'afficher).
- Commandes lourdes par `scripts/lourd.sh` (il attend aussi les gros travaux des autres projets du Mac) ; fichiers temporaires préfixés `qualite-stories-` ; jamais de `pkill` large.
- **Budget : 3 $ d'appels réels, plafond strict** (une story Boussole coûte 0,35 à 0,45 $). Le ledger du worktree fait foi ; estimer chaque passe avant de la lancer, s'arrêter et le dire si le reste ne suffit pas.

## Fini quand

`scripts/lourd.sh pnpm check` vert ; rapport d'éval daté dans `evals/rapports/` ; `docs/journal/2026-11-20-qualite-stories.md` écrit (le contrôle ajouté, la méthode de comparaison, les résultats avec leurs limites, le coût) ; branche poussée, `git status` propre, rien d'ouvert. Rapport final de 300 mots au plus, qui commence par le résultat de la comparaison.
