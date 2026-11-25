# POpilot

**L'agent IA du Product Owner.** Il lit chaque retour client, où qu'il arrive (support, mails, retours in-app, NPS, notes commerciales), en tire les demandes mot pour mot, retrouve le client, prépare les tickets et les priorités, et rédige les réponses. Le PO valide : rien ne part vers un client sans lui (les mails internes, aux collègues, partent d'office). *Your backlog on autopilot.*

Réponse au test technique « Product Builder » de Thiga (novembre 2026), par Blaise d'Estais.

**La démo en ligne : https://popilot.pages.dev** : un faux navigateur avec POpilot, sa doc et sa présentation, et les six outils de Jalon, la startup fictive de la démo. Aucun compte à créer ; chaque visiteur a son propre monde. (Sa première adresse, https://popilot.btdestais-615.workers.dev, marche toujours : la même démo, un monde à part.)

![Le tableau de bord de POpilot après un test en direct : six retours arrivés, un sans demande, quinze éléments à valider](docs/v2/captures-plan-c/03-termine.png)

## En bref

- **Ce que fait POpilot.** Les trois blocs du sujet, au fil de l'eau : *comprendre* (lire chaque retour, citer la demande, l'enrichir du contexte du client, la ranger dans un groupe), *arbitrer* (reprioriser avec RICE, MoSCoW et la capacité du cycle, chaque mouvement justifié), *formaliser* (des tickets avec user story, critères d'acceptation, découpage V1 / V2 et coût estimé). Puis il propose les brouillons de réponse aux clients.
- **Comment.** Claude Haiku lit chaque arrivée en temps réel, pour une fraction de centime ; Claude Opus écrit, au lot, ce que liront l'équipe et les clients. Le code calcule et vérifie tout ce qui se vérifie : la citation exacte, la capacité, le destinataire d'un brouillon. Tout arrive dans « À valider », avec l'avant / après expliqué.
- **Le gros du travail est prévu pour le Claude Code du PO**, branché sur POpilot par son serveur MCP : il lit ce qui attend et propose ; le PO valide.
- **Ce qui n'est pas prouvé.** Les données et leur vérité terrain sont écrites par nous, aucun vrai PO ne l'a encore utilisé, le temps gagné n'est pas mesuré, et nos mesures notent des règles, pas la qualité d'écriture ([limites](#limites)).

## Essayer la démo

1. Ouvrir https://popilot.pages.dev : l'onglet POpilot s'ouvre sur son tableau de bord ; une bulle, sous la barre d'outils, dit qui est qui (POpilot et sa doc, Jalon et son Back-office, les autres outils du PO).
2. **« Lancer un test en direct »** : six retours arrivent en une minute dans les onglets Support, Mail et Retours clients (un bug, une demande floue, un prospect, du bruit, une consigne cachée) ; le tableau de bord montre chaque étape, avec son modèle, sa durée et son coût.
3. **« À valider »** : les mises à jour groupées (tickets créés ou mis à jour, repriorisations) et les brouillons de réponse aux clients ; valider un élément, un groupe, ou commenter. Les mails internes (à l'account manager, au commercial) sont partis d'office : ils y sont pour information. Le menu « Démo » du navigateur remet tout à l'état de départ.

Le test en direct est **rejoué** : les mêmes arrivées donnent les mêmes requêtes au modèle, dont les réponses sont enregistrées ; c'est gratuit et identique à chaque fois. Les appels réels au modèle (un autre scénario, une génération libre) demandent un code d'accès et restent sous 20 $ par jour.

L'onglet **Doc et présentation** contient la doc de ce dépôt, le tuto « Brancher Claude Code » et la présentation de la restitution (plein écran, vue orateur).

## Les trois blocs du sujet

| Bloc du sujet | Dans POpilot | Ce qui se passe |
|---|---|---|
| **Comprendre** : analyser les feedbacks multicanaux | Nouveaux retours, Demandes (et ses groupes) | Chaque retour est lu à son arrivée : ses demandes, citées mot pour mot ; le client retrouvé dans le back-office (plan, ARR, AM, usage) ; le groupe rejoint ou créé ; le bruit et les consignes cachées écartés, et montrés. Les groupes donnent les tendances : volume, comptes, ARR, évolution. |
| **Arbitrer** : prioriser et justifier | Priorisation, À valider | Une demande nouvelle peut faire bouger un ticket : un cran à la fois, dans la capacité du cycle (Must ≤ 60 %, Must + Should ≤ 80 %), sans qu'une demande d'aujourd'hui passe devant les cent d'avant ; chaque mouvement a sa justification. RICE, MoSCoW et score pondéré, calculés par le code. |
| **Formaliser** : user stories, critères, estimation | Tickets, À valider | User story, critères d'acceptation (Gherkin), contexte et comptes concernés, détails techniques, découpage en versions V1 / V2 avec leur coût Claude estimé au barème des tickets livrés, horizon, priorité justifiée. |

## Lancer en local

Il faut Node 24.11 ou plus et pnpm, installé par corepack (`corepack enable pnpm`). Ni compte Cloudflare ni clé d'API : en local, tout est rejoué.

```sh
pnpm install --frozen-lockfile
pnpm v2:dev          # tous les Workers en local, un seul processus : http://localhost:8787
```

`pnpm v2:dev` construit les fronts, puis lance les huit Workers avec wrangler (leurs bases dans `.wrangler/state`) ; rien n'atteint Cloudflare. Pour des appels réels en local : une clé Anthropic dans `.env` (modèle : `.env.example`), recopiée pour le Worker par `node scripts/v2/popilot-secrets.ts keys --local`, et un code d'accès ([architecture](docs/v2/architecture.md) § 13).

| Commande | Ce qu'elle fait |
|---|---|
| `pnpm check` | les types (V1 et V2), Biome, les tests unitaires, le build de la V1 |
| `node scripts/v2/smoke.ts http://localhost:8787` | les vérifications de bout en bout du socle, en local ou sur l'adresse déployée ; d'autres pour chaque chantier dans `scripts/v2/smoke-*.ts` |
| `pnpm exec playwright test -c tests/v2/<chantier>.config.ts` | les parcours dans un navigateur (le front de POpilot, les outils, la présentation) |
| `pnpm v2:deploy [--only=<app>]` | le déploiement sur un compte Cloudflare, dans l'ordre des liaisons |

## L'architecture en bref

```mermaid
flowchart LR
  B["Navigateur du visiteur<br/>faux navigateur, un onglet par outil"]
  CC["Claude Code du PO<br/>MCP, jeton par monde"]
  GW["Passerelle<br/>la seule adresse publique"]
  PA["POpilot<br/>déclencheurs, pipelines, À valider"]
  T["Support, Mail, Retours clients,<br/>Jalon, Back-office, Analytics"]
  CG["Garde des coûts<br/>20 $ / jour, 50 $ / semaine"]
  M["Claude<br/>Haiku lit, Opus écrit"]
  B --> GW
  CC --> GW
  GW --> PA
  GW --> T
  GW -. "un outil a changé" .-> PA
  PA -- "API des outils" --> T
  PA --> CG
  PA --> M
```

- **Un faux navigateur, de vrais outils.** Chaque onglet est une application à part : son code, sa base de données, son API, son temps réel et son serveur MCP. POpilot lit le support, la boîte mail, les retours et le back-office par leurs API, comme de vraies intégrations, jamais par leur base.
- **Cloudflare Workers**, un Worker par application, derrière une passerelle qui est la seule adresse publique. Chaque visiteur a son monde (un identifiant aléatoire dans un cookie) et chaque application une base SQLite par monde (Durable Objects) : plusieurs personnes peuvent tester en même temps, et « Réinitialiser » repart de l'état de départ d'un coup.
- **Le chemin d'un retour.** Un outil écrit un changement dans son flux ; la passerelle signale POpilot, qui lit le flux. À chaque élément : lecture (Haiku), enrichissement et citation vérifiée (code), rattachement à un groupe (Haiku). Quand les N éléments d'un test sont lus, ou à l'heure : tickets, repriorisation, brouillons (Opus), puis « À valider » (code). Une étape à la fois, diffusée en direct au tableau de bord.
- **Les coûts sont bornés.** La clé d'API reste un secret du serveur ; avant chaque appel payant, son prix estimé est réservé auprès d'une garde unique ; au plafond, la démo passe en rejeu et le dit.
- **La V1 n'a pas été jetée** : son cœur de calcul, sa couche IA, ses évals et ses réponses enregistrées sont des paquets partagés par la V2.

Le détail, les choix écartés et les sources : [`docs/v2/architecture.md`](docs/v2/architecture.md) ; l'IA (quel modèle pour quoi, les mesures, ce que le code vérifie) : [`docs/v2/ia.md`](docs/v2/ia.md).

## Où est quoi

| Dossier | Ce qu'il contient |
|---|---|
| `apps/shell/` | le faux navigateur (front) et la passerelle (`worker/`) |
| `apps/popilot/` | POpilot : ses écrans, l'onglet Doc et la présentation (front), ses déclencheurs, pipelines, garde des coûts et MCP (`worker/`) |
| `apps/support/`, `apps/inbox/`, `apps/feedback/` | les outils d'où viennent les retours : Support, Mail, Retours clients |
| `apps/jalon/`, `apps/backoffice/`, `apps/analytics/` | le SaaS de la startup, son back-office et son analytics |
| `packages/ui/` | le design system : composants, couleurs, pont entre le navigateur et les apps |
| `packages/world-data/` | le monde de la démo : les données de chaque outil, les scénarios du mode live et leur vérité terrain |
| `packages/core/`, `packages/ai/`, `packages/api/`, `packages/ingest/` | le cœur de calcul, la couche IA (une seule porte vers le modèle, rejeu, coûts), l'API et la lecture des sources, hérités de la V1 |
| `packages/platform/`, `packages/popilot-api/`, `packages/tool-kit/`, `packages/worker-kit/` | la plateforme commune des Workers, le contrat d'API de POpilot, les briques des outils |
| `docs/` | la démarche, l'architecture, l'usage de l'IA, le design system, le cahier, les journaux des chantiers |
| `tests/`, `evals/`, `data/` | les tests, les évals et leurs rapports datés, les réponses enregistrées du modèle |
| `src/` | l'écran et le serveur de la V1 |

## La V1, le plan B

La première version, « Boussole », reste jouable : un seul serveur Node, sans Cloudflare, sur les mêmes paquets.

```sh
git checkout v1-boussole        # l'état exact de la V1 (facultatif : la V1 tourne aussi depuis main)
pnpm install --frozen-lockfile
pnpm build
LLM_MODE=replay pnpm start      # puis http://localhost:4173
```

Sa démarche, ses évals et ce qui a été essayé puis abandonné : [`docs/restitution/demarche.md`](docs/restitution/demarche.md).

## La démarche, en bref

- **La V1, « Boussole », en deux jours** (18 → 20/11) : vingt chantiers d'agents Claude Code, orchestrés par une session qui découpe, écrit les consignes, relit et fusionne ; les trois blocs du sujet, des évals contre une vérité terrain, une démo rejouable, 24,28 $ d'appels au modèle.
- **Le retour de Blaise, le 23/11** : il rejette la V1 sur l'expérience (« horrible comme design », « il est où le browser avec plusieurs onglets », « la démo doit être sur Cloudflare », et le nom). La cause : les exigences qu'il avait écrites en marge du sujet n'avaient pas été passées aux agents. D'où un cahier de la V2 qui les reprend une à une et fait foi ([le brief de Blaise](docs/v2/brief.md), sa version relue).
- **Le passage au faux navigateur** : chaque outil d'où viennent les retours devient une vraie application (code, base, API, MCP), POpilot les lit comme de vraies intégrations, et la démo est en ligne, un monde par visiteur. Le cœur, la couche IA et les évals de la V1 sont repris tels quels.
- **Délégué et vérifié** : les agents ont écrit le code, les données et la doc ; Blaise a fixé le cadre et les règles, fait le retour du 23/11, contesté deux fois le modèle de lecture (deux mesures ont tranché : Haiku lit, Opus écrit) et tenu les budgets ; il n'a pas relu le code ligne à ligne. Le contrôle : les types, les tests, les vérifications de bout en bout sur l'adresse en ligne, les évals, chaque écran regardé en capture, et **une revue par un agent qui joue le jury de Thiga** sur la démo en ligne : **13/20** le 24/11 ([la revue](docs/revues/2026-11-24-jury-v2.md)), cinq défauts bloquants et treize urgents, répartis entre les chantiers pour être corrigés ; **16/20** à la seconde revue, après les corrections ([la seconde revue](docs/revues/2026-11-25-jury-v2-bis.md)).
- **La V2 en chiffres** (25/11) : 24 chantiers d'agents en trois vagues ; 681 tests automatiques ; 255 vérifications de bout en bout passées sur l'adresse en ligne ; 7,20 $ d'appels au modèle pour la construire. Haiku lit une arrivée pour 0,0009 $ ; un test en direct complet coûte 0,44 $ en appels réels, 0 $ rejoué.

Le récit complet, avec ce qui a été mesuré et ce qui a été écarté : [`docs/v2/demarche.md`](docs/v2/demarche.md).

## Limites

- **Des évals sur nos propres données.** Les scénarios et leur vérité terrain sont écrits par nous : un bon score prouve que POpilot retrouve ce que nous y avons caché, pas qu'il marche sur de vrais retours. La vérité terrain n'est jamais envoyée au modèle, et un scénario sert de témoin pour la lecture.
- **Aucun vrai PO ne l'a utilisé, et le temps gagné n'est pas mesuré.** C'est la première mesure à faire.
- **Les mesures notent des règles, pas l'écriture** (le bon groupe, le bon destinataire, la capacité) ; c'est pourquoi tout passe par « À valider ».
- **De petits échantillons**, une passe par configuration.
- **Un monde fictif** : rien n'est branché sur de vrais outils, rien ne part pour de vrai. Chaque outil passe déjà par une API et un MCP.

## Pour aller plus loin

- [La démarche](docs/v2/demarche.md) : de la V1 à la V2, ce qui a été délégué à l'IA et ce qui a été vérifié, les décisions mesurées.
- [L'usage de l'IA](docs/v2/ia.md) ; [l'architecture](docs/v2/architecture.md) ; [le design system](docs/v2/design-system.md).
- [Brancher son Claude Code sur POpilot](docs/v2/brancher-claude-code.md).
- [Le brief de Blaise](docs/v2/brief.md) (la version relue du [cahier de la V2](docs/chantiers/v2-cahier.md), qui fait foi pour les agents) et [le sujet](docs/sujet/sujet.md).
- [Le journal de bord](docs/journal-de-bord.md) et [les journaux des chantiers](docs/journal/) ; les consignes données aux agents : [`docs/chantiers/`](docs/chantiers/) ; leurs règles de travail : [`AGENTS.md`](AGENTS.md).
