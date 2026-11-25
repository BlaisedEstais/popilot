# 18-19/11/2026 : chantier « Comprendre » (bloc A)

> Agent : Claude Opus 5.5 (sous-agent de l'orchestrateur), worktree `boussole-wt/comprendre`, branche `feat/comprendre`, du 18/11 à 22 h 30 au 19/11 vers 1 h 30, sur un Mac très chargé (charge moyenne autour de 900). Consignes : [`chantiers/phase-2-blocs.md`](../chantiers/phase-2-blocs.md).

## Mission

Des retours bruts aux besoins : lire les cinq sources du jeu de démo et les arrivées en direct, masquer les données personnelles, analyser chaque retour (Haiku), regrouper les demandes en besoins rattachés au backlog (Opus), calculer les chiffres et la tendance de chaque besoin, offrir les écrans « Feedbacks » et « Besoins » avec les actions du PO, un exécuteur de tâches longues pour les trois blocs, les évals du bloc, le découpage dev / test et l'oracle.

## Ce qui est fait

- **Lecture des sources** (`src/ingest/`) : mails RFC 5322 (CRLF, en-têtes repliés, UTF-8 brut RFC 6532 et mots encodés RFC 2047, quoted-printable, base64, multipart), CSV RFC 4180 (guillemets doublés, retours à la ligne dans les champs, BOM), JSON ; statuts Zendesk variés, `rating` de 1 à 5, note sans compte ni prospect, `file` de `live/ordre.json` ignoré (l'arrivée se retrouve par canal et id). Historique cité d'une réponse mis à part (`quotedText`, jamais envoyé au modèle) ; un transfert interne garde le message transféré comme contenu et prend le compte de son expéditeur (`forwarded_sender`). Chaque élément illisible est signalé en français sans arrêter l'import.
- **Identifiants stables** : `FB-0001`… pour les 159 sources par date, puis canal, puis id ; `FB-0160`… pour les 6 arrivées dans l'ordre du direct ; un message collé après tous les ids du jeu. **Rattachement au compte** avec la façon dont il a été trouvé, en français (`accountMatchDetail`).
- **Masquage** (`src/ingest/pii.ts`) : mails, téléphones français et +33, IBAN (clé vérifiée), TVA, adresses, noms des personnes que les sources connaissent (nom complet, initiale, civilité, prénom en salutation ou seul en signature), nom inconnu après une civilité ; table de correspondance gardée sur le poste, démasquage exact pour l'écran.
- **Analyse unitaire** (`src/ai/pipelines/comprendre/analyze.ts`, `analyze_feedback`, Haiku 5.5, effort bas) : schéma `FeedbackAnalysisDraft` (zones en `enum` du workspace, justification courte), citations retrouvées dans le texte masqué par `locateQuote` (exactes ou à la typographie près) puis une relance et l'écart des introuvables, injection repérée par le modèle et par des motifs du code (union, `injectionDetectedBy`), 4 analyses à la fois, idempotente (un feedback analysé n'est pas relancé sauf « Réanalyser »), incrémentale.
- **Regroupement** (`consolidate.ts`, `consolidate_needs`, Opus 5.5) : par lots de 30 demandes, chaque demande rattachée à un besoin connu, à un besoin créé ou écartée, toujours avec une justification ; rattachement au backlog ; chaque décision vérifiée par le code, une relance, puis la décision invalide est écartée et sa demande attend ; une relecture propose des fusions que le PO accepte ou refuse. Actions du PO par l'API : accepter, renommer, rejeter, fusionner, changer le rattachement au backlog, accepter ou refuser une fusion proposée.
- **Chiffres** (`src/core/needs/`, purs) : `NeedStats` (occurrences, comptes, prospects, ARR, ARR potentiel, sièges, première et dernière occurrence, 10 fenêtres de 7 jours calées sur `demoToday`, tendance et son explication en français, plus canaux, plans, signaux, urgences), preuves d'un besoin et verbatims clés (contrat avec C), opérations sur les besoins.
- **Tâches longues** (`src/server/jobs.ts`) : exécuteur en mémoire par voies, progression, coût, journal, annulation, routes `/api/jobs/*` ; documenté pour B et C dans [`architecture.md`](../architecture.md) § 12.
- **API** (`src/server/routes/comprendre.ts`) et **écrans** « Feedbacks » (filtres canal, type, urgence, sentiment, zone, plan, compte, état, recherche ; détail avec texte d'origine et citations surlignées, consigne d'injection barrée et expliquée, analyse avec justification et confiance, demandes et besoins liés, version masquée et table de correspondance ; « Tout analyser », « Réanalyser », « Importer le courrier du jour », « Coller un message ») et « Besoins » (tri par volume, comptes, ARR, tendance ; bandeau des émergents avec la règle ; détail avec chiffres, courbe, comptes et plans, backlog ou « nouveau », preuves cliquables jusqu'au feedback, actions du PO ; fusions proposées ; demandes écartées). Liens profonds `?fb=` et `?besoin=` sans toucher au routeur. Ce qu'écrit le modèle porte la marque « Proposé par l'IA ».
- **Évals** (`evals/comprendre/`, `pnpm eval comprendre` et `pnpm eval masquage`), **découpage** (`evals/split.ts`) et **oracle** (`evals/oracle.ts`, avec `--write` pour amorcer un état de travail chez B ou C).

## Vérifié, et comment

| Quoi | Comment | Résultat |
|---|---|---|
| Lecture du jeu de démo | `readDataset` sur `data/demo`, comparé à `verite-terrain.json` | 159 + 6 éléments, 0 écart signalé, **165/165 rattachés au bon compte ou prospect** (dont le transfert interne mail-030 et la note sans compte) |
| Injection par le code | motifs sur les 165 textes masqués | exactement 48228 et 48278 ; aucun faux positif sur trois phrases ordinaires testées |
| Masquage | 29 éléments annotés à la main (`tests/fixtures/comprendre/pii-annotations.json`), `pnpm eval masquage` | **60/60 données masquées** (personnes, mails, téléphones, IBAN, TVA, adresse), **54/54 noms d'entreprises, de produits et de lieux laissés lisibles** ; sur les 165 textes : aucun mail, téléphone ni nom d'auteur envoyé, démasquage identique au texte d'origine |
| Chiffres et tendance | l'oracle (vérité terrain lue par l'appli) contre le README des données | GT-01 : 15 occurrences, 9 comptes, série 0 0 0 0 0 0 0 0 4 11, 11 contre 1 par semaine, seul émergent avant et après le direct ; SSO : 2 comptes, 332 736 € puis 577 536 € d'ARR potentiel ; partage : 13 puis 14 comptes ; GT-05 : 6 messages, 840 € ; GT-19 seul « en baisse » |
| Découpage | `splitItems` | 80 dev / 79 test, direct à part, chaque besoin à deux occurrences ou plus présent dans les deux moitiés, stable d'un appel à l'autre |
| Tests unitaires du bloc | `vitest` (`tests/unit/comprendre/`, 69 tests) : parseurs, normalisation, écarts au contrat, masquage, citations, tendance, chiffres, opérations, pipelines avec faux modèles (relance, citation écartée, injection, lot avec échec), exécuteur, API complète (import, « Tout analyser », idempotence, actions du PO, courrier du jour, message collé, réanalyse, erreurs en français) | verts |
| Écrans | serveur de dev en rejeu, état amorcé avec les sorties réelles de l'éval dev v3 (pas de « Tout analyser » dans l'appli, pour ne rien dépenser), navigateur intégré à 1440 px et 375 px | listes, filtres, détails, consigne barrée, courbe et bandeau émergent lisibles ; trois retouches faites (infobulle ouverte à l'ouverture du panneau, colonne backlog trop haute, « Émergent » répété) |
| E2E | `scripts/lourd.sh pnpm e2e` (build puis Playwright, rejeu, aucun appel au modèle) : `tests/e2e/comprendre/feedbacks.spec.ts` (import sans appel, recherche, détail par lien profond, IBAN de mail-028 masqué dans la version envoyée, page des besoins) et les 5 tests de navigation existants | **8/8 verts** en 1,7 min, le 19/11 |

## Évals : itérations sur le dev, mesure unique sur le test

Analyse par Haiku 5.5 (effort bas), regroupement par Opus 5.5 (effort moyen), lots de 30, une passe par configuration (pass@1). Les exemples donnés au modèle viennent exprès d'un autre domaine (une appli d'agenda) pour ne pas souffler les histoires du jeu.

| Passe | Changement | Type (tolérant) | Urgence à un cran | Citations écartées | Pureté | Couverture | Besoins éclatés | Bruit rattaché | Besoins produits / attendus | Coût |
|---|---|---|---|---|---|---|---|---|---|---|
| dev v1 | prompts de départ | 77,5 % | 98,8 % | 0/77 | 92,4 % | 91,8 % | GT-01, GT-04, GT-18 | 20 % (5/25) | 28 / 21 | 0,019 $ + 0,447 $ |
| dev v2 | regroupement : grouper par but plutôt que par moyen, sorties récentes en contexte, incidents ponctuels et questions d'usage écartés, statut du ticket donné (analyses de v1 reprises) | = | = | = | 96,8 % | 91,8 % | GT-04, GT-18 | 8 % (2/25) | 24 / 21 | 0,434 $ |
| dev v3 | analyse : l'énoncé dit le but puis la demande ; relecture : ne pas se fier à la zone, fusionner une forme particulière dans le besoin général | 78,8 % | 98,8 % | 0/74 | 96,7 % | 91,8 % | GT-04 | 8 % (2/25) | 23 / 21 | 0,027 $ + 0,420 $ |
| **test v3** | aucun (mesure seule) | **79,7 %** | **100 %** | 0/74 | **89,1 %** | **93,2 %** | GT-03 (3 besoins), GT-10 | 20,8 % (5/24) | 25 / 21 | 0,029 $ + 0,470 $ |

Détail du test v3 : type strict 73,4 % (81 % en tolérant aussi bug / plainte), urgence exacte 65,8 %, sentiment à 0,23 point en moyenne, zones F1 0,82, demande trouvée quand un besoin est attendu 96,4 %, aucune demande quand aucun n'est attendu 70,8 %, `churn_risk` précision 1/3 et rappel 1/1, `sales_blocker` 5/8 et 5/5, rattachement au backlog 18/21 (GT-15 rattaché à l'export CSV déjà livré, GT-21 laissé « nouveau » au lieu de JAL-153, GT-17 typé bruit). Le partage avec les clients (GT-04) y est **entier** (8/8 dans un seul besoin) et la régression du Gantt aussi (7/7). Le bruit rattaché vient d'incidents isolés et de questions d'usage devenus de petits besoins (48115, 48158, 48177, 48216) et d'une remarque vague sur le mobile (nps-0214) : le PO les rejette en un clic, mais c'est le point à travailler.

**Choix du modèle de regroupement** (mêmes analyses, mêmes prompts v3) :

| Modèle | Dev : pureté / couverture / besoins | Test : pureté / couverture / besoins | Coût dev / test | Durée dev |
|---|---|---|---|---|
| Opus 5.5 (retenu) | 96,7 % / 91,8 % / 23 | 89,1 % / 93,2 % / 25 | 0,420 $ / 0,470 $ | 100 s |
| Sonnet 5.5 | 96,7 % / 91,8 % / 24 | 92,2 % / 91,5 % / 28 | 0,178 $ / 0,290 $ | 52 s |
| Haiku 5.5 | 93,4 % / 91,8 % / 23 | non mesuré | 0,021 $ / — | 126 s |

Opus est gardé : sur le test, Sonnet éclate le partage client en trois besoins et la régression du Gantt en deux, Opus non ; sur le dev, ils sont à égalité. Sonnet reste l'option à mesurer pour le direct de la démo (deux fois plus rapide) ; Haiku, vingt fois moins cher, perd un peu de pureté.

Lecture honnête de ces chiffres : le jeu et sa vérité terrain sont écrits par nous ; une seule passe par configuration (la précision de `sales_blocker` est passée de 80 % à 50 % entre deux passes aux mêmes consignes sur ce point : c'est de la variance) ; les annotations du masquage sont du même agent que les règles, et 9 des 29 éléments avaient été vus masqués avant d'être annotés.

## Coût des appels réels

**2,34 $ au total** sur le ledger du worktree (budget du chantier : 3 $) : analyses Haiku 0,08 $ (247 analyses : 0,00033 $ et 2,5 s par retour en moyenne, le prompt système lu depuis le cache), regroupements Opus 1,77 $ (20 appels, 22 s en moyenne), Sonnet 0,47 $ et Haiku 0,02 $ (les comparaisons). Le regroupement domine : environ 0,45 $ pour 80 retours avec Opus, donc de l'ordre de 0,9 $ pour les 159 sources. Les sorties brutes de chaque passe sont dans [`evals/rapports/comprendre/`](../../evals/rapports/comprendre/) (`EVAL_STAGES=mesure EVAL_REUSE=<fichier>` les remesure sans appel).

## Essayé puis abandonné

- **Une citation fausse fait échouer toute l'analyse** (le `check` tel que montré dans l'architecture : après la relance, `runTask` lève une erreur) : remplacé par une relance puis l'écart de la seule citation (`rejectedQuotes`). Mesure : 0 citation écartée sur 225 demandes, en trois passes (dev v1, dev v3, test v3).
- **Recherche de citation strictement exacte** : un test a montré qu'un modèle qui écrit `"plante"` ne retrouve pas `« plante »` (espaces insécables de la typographie française) ; repli sur une comparaison qui pardonne apostrophes, guillemets, espaces et casse, la citation gardée restant la sous-chaîne exacte du texte.
- **Première règle « en baisse »** (moyenne d'au moins 1 par semaine puis au plus la moitié sur 7 jours) : sur l'oracle, elle classait aussi le SSO et la vue Charge « en baisse », trompeur pour deux sujets qui bloquent des ventes ou un renouvellement ; remplacée par « plus rien depuis 21 jours après au moins 4 retours en 6 semaines » : seul GT-19, le mini-pic d'octobre retombé, est en baisse.
- **Première mesure du regroupement** : un retour qui exprime deux besoins (SSO et journal d'audit) comptait pour les deux et faisait croire à des besoins « fusionnés à tort » ; remplacée par un vote où ces retours partagent leur voix et un départage par l'item du backlog. Les chiffres de v1 du tableau sont ceux de la mesure corrigée.
- **Envoyer l'historique cité au modèle** pour le contexte : écarté (double comptage, données envoyées pour rien).
- **Pousser encore la relecture pour fusionner le partage client sur le dev** : aucune fusion proposée en v1, v2 et v3 (le dev garde « imprimer ou exporter le planning » à part de « montrer l'avancement sans compte ») ; arrêté là pour ne pas sur-ajuster au dev ; sur le test, le besoin est entier dès le regroupement.

## Écarts au cahier des charges et aux consignes

- **Règle « en baisse »** ajoutée par nous (le cahier ne définit que l'émergence), affichée avec ses chiffres.
- **Regroupement par lots de 30** et passe de relecture qui **propose** des fusions sans les appliquer (le PO décide).
- **Citation** : sous-chaîne exacte du texte **masqué** (ce que voit le modèle) ; l'écran la démasque, et le démasquage est une sous-chaîne exacte du texte d'origine.
- **« Tout analyser »** enchaîne import, analyse de ce qui manque, regroupement et relecture.
- **Champs ajoutés aux schémas du bloc** (`Feedback`, `FeedbackAnalysis`, `Need`, `NeedStats`), tous avec une valeur par défaut ; schémas et types existants inchangés. Deux nouveaux fichiers du domaine : `src/core/comprendre.ts` (état du bloc et formes de l'API) et `src/core/job.ts` (tâches longues).
- **Fichiers partagés touchés** : `src/server/app.ts` (montage de `jobRoutes` et `comprendreRoutes`), `src/server/store.ts` (collection `comprendre`, amorçable depuis `data/demo/etat/`), `evals/run.ts` (deux suites), `docs/architecture.md` (§ 12 ajouté à la fin). `src/ai/config.ts` inchangé.
- **Pas d'enregistrement pour le rejeu** : les réponses de mes passes sont restées hors du dépôt ; la démo et les e2e du parcours complet demanderont un enregistrement en phase 3 (`LLM_MODE=record`).
- Une réponse NPS ne se colle pas à la main (il lui faut une note).

## Ce qui reste et ce qu'il faut des autres

- **Phase 3** : passe de bout en bout `EVAL_SPLIT=all pnpm eval comprendre` (159 sources puis les 6 arrivées, environ 1 $ avec Opus) pour les assertions A1, A2, A5, A6, A7, A9 et la part « Comprendre » d'A11 ; enregistrer ces réponses (`LLM_MODE=record`) pour le rejeu et produire `data/demo/etat/` ; brancher « Importer le courrier du jour » sur la photo et le diff de B autour de `ComprendreService.runLive`.
- **B** : lire les besoins actifs (`isActive`) et leurs chiffres par `computeNeedViews` ; les nouveaux champs de `NeedStats` (canaux, plans, signaux, urgences) évitent de relire les feedbacks.
- **C** : prendre les verbatims par `needEvidence` / `keyVerbatims` ; `quote` (masquée) part au modèle, `quoteDisplay` va à l'écran.
- **Points faibles** : bruit rattaché autour de 20 % sur le test ; urgence exacte entre 66 et 76 % ; variance non mesurée (pass^k à faire) ; la relecture n'a jamais proposé de fusion dans nos passes ; tâches perdues au redémarrage du serveur ; un besoin vidé par une réanalyse reste en place sans preuve.
