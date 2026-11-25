# apps/popilot : le front de POpilot

> 🤖 **Mémoire des agents.** Écrit par le chantier « front de POpilot » le 23/11/2026 (consigne : [`docs/chantiers/v2-vague-2.md`](../../docs/chantiers/v2-vague-2.md)). Le Worker de l'app (`worker/`) appartient au portage puis à l'orchestration ; ce dossier-ci est le front.

POpilot vu par le PO, dans l'onglet POpilot du faux navigateur (`popilot.app`), servi par le Worker `popilot-agent` sous `/popilot/` : Vite, React 19, `@popilot/ui` (le design system), TanStack Query, et le client de [`@popilot/popilot-api`](../../packages/popilot-api/README.md).

## Les écrans

La barre latérale (retour de Blaise, 25/11) : **Pilotage** (Tableau de bord, **À valider** marqué « Votre travail », Nouveaux retours, Copilote, Coûts), puis une seule section **Comprendre · Arbitrer · Formaliser** (Demandes, Priorisation, Tickets, chacune avec son bloc sous son nom), et **Réglages** épinglé en bas avec la carte « Pilote automatique ». Elle se replie d'un clic (bouton à côté du logo) et seule quand un panneau latéral s'ouvre ; le choix fait à la main l'emporte. Le travail du PO, c'est « À valider » ; le reste est pour information, tenu à jour par l'agent (le bandeau « Votre travail » du tableau de bord le dit).

| Section | Écran | Chemin (hash) | Ce qu'il montre |
|---|---|---|---|
| Pilotage | Tableau de bord | `#/tableau-de-bord` | « Votre travail : À valider » en tête, le cockpit du test en direct (Arrivés, Lus, Enrichis, Demandes, Groupes, Tickets, À valider), « Lancer un test en direct » (avec le choix du scénario), « Réinitialiser », les chiffres clés, les trois blocs Comprendre, Arbitrer, Formaliser, le fil « En direct » (chaque arrivée, ses étapes, leur modèle, durée, coût, entrée, sortie, journal), rythme, coût par étape, arrivées par canal, LLMOps, déclencheurs |
| Pilotage | À valider | `#/a-valider/<groupe>/<élément>` | le travail du PO : les groupes de mises à jour (panneaux latéraux 1/3–2/3 puis 1/5–2/5–2/5), l'explication de l'agent, les demandes rattachées, les tickets créés ou mis à jour (avant / après expliqué), les brouillons de réponse (modifiables) ; valider un élément ou tout le groupe, commenter (une suite, sans bloquer) |
| Pilotage | Nouveaux retours | `#/nouveaux-retours/<id>` | chaque élément arrivé, son texte (les citations surlignées), son compte, ce que l'agent en a tiré (demandes, groupes, ou rien pour un bruit), la consigne cachée signalée |
| Pilotage | Copilote | `#/copilote` | les questions du PO, en page ; un en-tête d'une ligne (ce qu'il lit, en infobulle) |
| Pilotage | Coûts | `#/couts` | la garde de la démo (jour, semaine, plafonds, mode, mails en attente) et les appels de ce monde |
| Comprendre | Demandes | `#/demandes/<id>?groupe=`, `#/demandes/groupes/<id>` | deux vues en onglets : **Demandes** (toutes les demandes mot pour mot, recherche et filtres, la source, l'enrichissement, les voisines du groupe) et **Groupes** (les besoins : volume, comptes, ARR, tendance sur 8 semaines, canaux, tickets, demandes et comptes). Les anciennes adresses `#/groupes/<id>` mènent à la nouvelle et la remplacent dans l'historique de l'onglet (`canonicalPath`, `src/router.ts`) : les liens des outils, du deck et des réponses enregistrées continuent de marcher |
| Arbitrer | Priorisation | `#/priorisation?vue=`, `#/priorisation/<item>` | l'arbitrage, pas les fiches : la capacité du cycle et son MoSCoW contre les plafonds DSDM (60 % et 80 %, marqués sur la barre), le cycle ligne par ligne dans l'ordre d'arbitrage (Must, Should, Could) avec le cumul des points contre la capacité, qui l'attend et le RICE en éclairage ; à côté, ce qui a bougé et pourquoi, et l'éclairage des scores ; puis moyen et long terme, et les tickets hors roadmap. `?vue=bouge` : tous les mouvements ; `?vue=eclairage` et `/<item>` : les scores de la V1 (score pondéré, RICE) et pourquoi un item est là |
| Formaliser | Tickets | `#/tickets?horizon=`, `#/tickets/<id>` | ce qui est partagé avec les devs : le backlog par horizon et rang, la charge du cycle ; un ticket : user story, critères Gherkin et leurs sources, contexte, détails techniques, INVEST et DoR, V1/V2 et leur coût (en euros via Claude Code et en dollars via l'API Claude, ci-dessous), priorité et justification notée, horizon, historique, changement en attente |
| (en bas) | Réglages | `#/reglages` | déclencheurs (la revue hebdomadaire est un rappel pour le Claude Code du PO : POpilot ne la lance pas), « Brancher Claude Code » (jeton montré une fois, commande, tuto), code d'accès, plafonds |
| | Doc | `/popilot/docs/#/…` | l'onglet Doc et présentation : la doc du dépôt rendue (README, démarche, usage de l'IA, cahier, architecture, design system, contrat d'API, démarche de la V1), le tuto Claude Code, et le deck de la restitution (`#/presentation/<n>` ; `?vue=diapo` pour l'écran projeté, `?vue=orateur` pour les notes et le chronomètre ; code : `src/docs/deck/`) |

**Le coût d'un ticket** (25/11) : « 0,94 € V1 + V2 via Claude Code (43,50 $ via l'API Claude), au barème des tickets livrés de même taille ». L'estimation reste en dollars d'API équivalents (`costEstimateUsd`) ; les euros sont ceux d'un forfait Claude à 180 € HT par mois, qui couvrait environ 1 920 $ d'API par semaine (1 920 × 52 / 12 ≈ 8 320 $ par mois, soit environ 0,0216 € par dollar). Les constantes sont à un seul endroit, `packages/popilot-api/src/claude-code.ts` (`claudeCodeEur`) ; l'écran les lit par `claudeCost` (`src/components/labels.ts`), et les textes du Worker qui disent « environ 4,50 $ avec Claude Code » sont montrés avec les deux nombres (`withClaudeEur`, à l'affichage seulement : ni le texte enregistré ni les prompts ne changent).

Le chemin vit dans le hash ; `useBrowserBridge` tient la barre d'adresse et le titre de l'onglet du faux navigateur ; un lien vers un autre outil (`support.app/…`) s'ouvre dans son onglet (`ShellLink`), un lien `popilot.app/…` reste dans l'app (`SmartLink`).

## Les liens vers les outils (24/11/2026)

- **Priorisation** : un élément ouvert montre « Les retours derrière ce rang » (les six premiers, les plus récents de la fenêtre d'abord), chacun avec un lien vers sa source dans l'onglet de son outil. Les retours de la V1 gardent leur identifiant d'origine (`48253`, `mail-031.eml`, `c-1088`, `note-03`, `nps-0201`), qui sont ceux des outils de la V2 (les 159 vérifiés le 24/11) : `src/components/evidence.tsx` les traduit par `sourceUrl`.
- **Copilote** : une référence `[FB-0042]` de la réponse devient un lien vers sa source (même table, tirée de la vue de priorisation) ; `[JAL-157]` reste dans POpilot.
- Une adresse que POpilot n'a pas donne « Page introuvable » (le tableau de bord seulement pour `#/tableau-de-bord` et `#/`).

## Le client d'API

Choisi à la construction (`src/api.ts`) : HTTP par défaut (la seule pour la production), ou le jeu de démonstration avec `VITE_POPILOT_API=demo` (import dynamique : absent d'un build de production). Le temps réel (`src/live.tsx`) lit le tableau de bord, puis écoute le journal à partir de son numéro (`/popilot/ws`) ; chaque événement met à jour le tableau de bord sur place et marque les listes à relire.

## Commandes

| Commande | Ce qu'elle fait |
|---|---|
| `scripts/lourd.sh pnpm --filter @popilot/popilot build` | le build de production (`dist/`, client HTTP), servi par `popilot-agent` |
| `scripts/lourd.sh pnpm --filter @popilot/popilot dev:demo` | Vite sur http://localhost:5290/popilot/ avec le jeu de démonstration (`?vitesse=8` accélère le test en direct) |
| `scripts/lourd.sh pnpm --filter @popilot/popilot build:demo` puis `preview:demo` | le build de démonstration, hors de `dist/` (`node_modules/.cache/demo-dist`), sur le port 5294 |
| `scripts/lourd.sh pnpm exec playwright test -c tests/v2/popilot-front.config.ts` | le parcours de bout en bout (chaque écran, le test en direct, À valider, la réinitialisation, le copilote) ; `POPILOT_CAPTURES=1` refait les captures de `docs/v2/captures-popilot/` |
| `scripts/lourd.sh pnpm v2:dev` | tous les Workers en local : le faux navigateur sur http://localhost:8787, l'onglet POpilot construit et servi par `popilot-agent` |

## Servi par le Worker

`node scripts/v2/popilot-assets.ts` (lancé par `v2:dev` et `v2:deploy`) construit le front (client HTTP) puis copie `dist/` dans les fichiers statiques de `popilot-agent` (`worker/public/`, avec les fichiers privés de la V1 que le Worker ne sert jamais). Le Worker passe en premier (`run_worker_first: true`) : il sert les fichiers construits avant de vérifier le monde (la passerelle les passe sans monde), `index.html` à `/` et `docs/index.html` à `/docs/` (`frontPage` de `worker/src/index.ts`, avec les en-têtes de sécurité de la plateforme, styles en ligne permis), et garde ses routes (`/api/…`, `/ws`, `/mcp`). Sans build, les pages « bientôt » répondent. `public/_headers` porte les mêmes en-têtes pour les fichiers servis tels quels.
