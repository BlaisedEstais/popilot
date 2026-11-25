# Copilote : trois questions libres, avant et après le chantier 4a (19/11/2026)

> 🤖 **Mémoire des agents.** Relevé du chantier 4a « Copilote borné » : trois questions hors de l'éval, posées deux fois au copilote (avant puis après le cache par étape et les outils resserrés), en appels réels, sur l'état de démo du matin (`data/demo/etat`), depuis la page Priorisation, avec `EVAL_COPILOTE_ETAT=data/demo/etat node evals/copilote/essai.ts "<question>" --page /priorisation`. Chiffres lus dans le ledger du worktree (`data/runtime/ledger.jsonl`), réponses recopiées de la sortie du script. Récit et conclusions : [`journal/2026-11-19-copilote-borne.md`](../../docs/journal/2026-11-19-copilote-borne.md).

## Conditions

- Avant : `main` 0033f23 (code du chantier 3), les trois questions à la suite (04:40 UTC) ; la première écrit le préfixe en cache (outils et consignes, 7 911 jetons), les deux suivantes le lisent.
- Après : branche `feat/copilote-borne`. La question 1 a été posée à 04:53 UTC, avant l'ajout d'une phrase à la règle 8 des consignes (« rien entre deux appels d'outils », commit 591e721) ; elle écrit le nouveau préfixe. Les questions 2 et 3 ont été posées à 04:57, juste après l'éval, préfixe lu en cache.
- La question 1 est celle de la revue du jury ; seul son début est cité dans la revue (« Quel client nous a écrit le plus de messages… »), la fin est reconstituée d'après la réponse de la capture 09. La revue l'avait posée sur un autre état (après le courrier) : 0,2584 $ et 14,2 s.
- Mac partagé et chargé pendant les mesures (charge moyenne autour de 300, processeur bridé à 66 %) : les durées comptent le réseau, le modèle et le traitement local.

## Résultats

| Question | Avant : coût · durée · étapes | Après : coût · durée · étapes | Écart |
|---|---|---|---|
| 1. « Quel client nous a écrit le plus de messages, et faut-il remonter sa demande ? » | 0,2561 $ · 14,1 s · 4 | 0,1212 $ · 11,6 s · 4 | −53 % · −2,5 s |
| 2. « Que disent les clients Enterprise depuis un mois, et qu'est-ce qui revient le plus ? » | 0,0577 $ · 11,9 s · 2 | 0,0534 $ · 11,1 s · 3 | −7 % · −0,8 s |
| 3. « Le cycle tient-il dans la capacité, et que faudrait-il sortir des Must pour qu'il tienne ? » | 0,0499 $ · 9,3 s · 2 | 0,0226 $ · 8,0 s · 2 | −55 % · −1,3 s |

Contrôles du code : OK pour les six réponses (références existantes et lues, chiffres retrouvés, citations exactes).

## Étape par étape (jetons du ledger)

Entrée hors cache / lus en cache / écrits en cache / sortie, puis durée de l'appel.

**Question 1, avant** (search_feedbacks `{"limit":25}`, search_feedbacks Ardanel, search_feedbacks Fontanel, read_need N-027, read_need N-017) : seul le préfixe est lu, l'entrée hors cache grossit à chaque étape.

| Étape | Entrée | Lus | Écrits | Sortie | Durée | Coût |
|---|---|---|---|---|---|---|
| 1 | 146 | 0 | 7 911 | 121 | 2,3 s | 0,0426 $ |
| 2 | 9 198 | 7 911 | 0 | 320 | 3,2 s | 0,0448 $ |
| 3 | 17 950 | 7 911 | 0 | 165 | 2,6 s | 0,0767 $ |
| 4 | 19 763 | 7 911 | 0 | 574 | 5,8 s | 0,0921 $ |

**Question 1, après** (search_feedbacks `{"limit":6}`, search_feedbacks Ardanel, read_need N-027, explain_rank N-027) : les jetons lus en cache montent d'une étape à l'autre (0, 8 225, 10 861, 13 260), seul l'ajout de l'étape précédente est écrit, l'entrée hors cache tombe à 2 jetons.

| Étape | Entrée | Lus | Écrits | Sortie | Durée | Coût |
|---|---|---|---|---|---|---|
| 1 | 4 | 0 | 8 225 | 86 | 2,1 s | 0,0429 $ |
| 2 | 2 | 8 225 | 2 636 | 107 | 1,6 s | 0,0170 $ |
| 3 | 2 | 10 861 | 2 399 | 147 | 1,7 s | 0,0171 $ |
| 4 | 2 | 13 260 | 6 017 | 575 | 5,9 s | 0,0442 $ |

À la dernière étape, le modèle lit 19 279 jetons au lieu de 27 674 (−30 %, outils resserrés), dont 69 % en cache.

**Question 2** : avant, 151 / 7 911 / 0 / 175 puis 7 695 / 7 911 / 0 / 982 ; après, 4 / 8 126 / 147 / 246, puis 2 / 8 273 / 4 434 / 214, puis 2 / 12 707 / 819 / 565 (une recherche de plus : le nombre de retours Enterprise du Gantt v2, lu dans `total`).

**Question 3** : avant, list_backlog `{"framework":"moscow","limit":40}` (14 444 caractères), 156 / 7 911 / 0 / 74 puis 7 463 / 7 911 / 0 / 740 ; après, list_backlog `{"moscow":"must","limit":20}`, 4 / 8 126 / 152 / 73 puis 2 / 8 278 / 1 146 / 569.

## Les réponses

### Question 1, avant

**C'est Groupe Ardanel qui a écrit le plus (7 retours), et sa demande principale n'a pas besoin de remonter : elle est déjà 1re au score pondéré.**

- **Ardanel** (Enterprise, 137 088 € d'ARR) : 3 de ses retours portent sur la lenteur du Gantt v2. Exemple : un planning de 1 950 tâches est resté figé la veille d'une réunion de chantier [FB-0152]. Ce besoin [N-027] est **émergent**. Il touche 9 comptes, dont Solvane, qui menace de partir [FB-0151]. Ardanel demande aussi le mode hors connexion [N-004].
- **Fontanel Ingénierie** suit avec 6 retours, qui réclament tous la même chose : l'export MS Project [N-017]. Ce besoin est **21e**. Il ne concerne qu'un compte, un client Pro à 840 € d'ARR, mais avec un risque de départ : le client parle de demandes répétées sans réponse [FB-0147].

Je ne vous conseille pas de remonter [N-017] : 6 relances d'un même client restent un seul compte demandeur. Il vaut mieux que quelqu'un réponde à ce client, qui dit ne recevoir du support que des messages types.

### Question 1, après

La réponse commençait par une note en anglais, écrite en texte avant un appel d'outil (étape 2, sans réflexion) : « Groupe Ardanel, 7 feedbacks. Look at its feedbacks. » D'où la phrase ajoutée à la règle 8 ; aucune des douze réponses suivantes (éval et questions 2 et 3) n'en a.

**Le client qui a écrit le plus est Groupe Ardanel (Enterprise, 137 088 € d'ARR, 7 retours), mais sa demande principale est déjà 1re au score pondéré : inutile de la remonter.**

- Trois de ses retours portent sur le Gantt v2, figé sur les gros plannings : « Planning "Écoquartier Confluence - îlot C" (1 950 tâches) bloqué depuis hier soir, page figée. » [FB-0152] [FB-0128] [FB-0136]
- Le besoin correspondant [N-027] est **1er au score pondéré, 2e en RICE et classé Must**. Il touche **9 comptes et 299 472 € d'ARR**. Solvane Industries attend aussi un correctif daté avant de signer [FB-0151].
- Le nombre de messages ne fait pas monter le rang, car la portée compte les comptes. Les 7 retours d'Ardanel pèsent donc comme un seul compte.

**À vérifier :** l'effort de 13 points a été estimé par l'IA. Une estimation de l'équipe porterait la confiance de 80 % à 100 %. Son autre demande, consulter le planning sur mobile sans réseau [N-004], est soutenue par 3 retours [FB-0109] [FB-0087]. Je n'ai pas encore regardé son rang.

### Question 2, avant

Depuis un mois, les clients Enterprise parlent surtout de **la lenteur du Gantt v2 sur les gros plannings**, puis de **sécurité** (SSO, journal d'audit). Cela représente **16 retours venant de 6 comptes et d'un prospect**, principalement des bugs et des demandes de fonctionnalités.

- **Gantt lent ou figé [N-027]** : c'est le sujet qui revient le plus souvent. Groupe Ardanel et Solvane Industries signalent des plannings de plus de 1 500 tâches qui ne s'ouvrent plus. Le correctif 2.0.1 n'a rien changé selon Solvane [FB-0145]. Solvane fait du renouvellement du 31/01 une condition d'un correctif daté [FB-0151]. Ce besoin, en tendance **émergente**, n'est rattaché à **aucun item du backlog**.
- **SSO** : Keralis Assurances prévient que, faute d'une date engagée, Jalon ne sera pas retenu, et écrit « sans engagement daté sur le SSO, Jalon ne sera pas retenu. » [FB-0119]. Hestia Retail pose aussi la question [FB-0101].
- **Journal d'audit [N-007]** : il est demandé pour un audit ISO 27001 chez Néréis [FB-0124]. Il bloque aussi l'appel d'offres de la Ville de Saint-Clarens, environ 55 k€ d'ARR potentiel [FB-0117].

Les autres demandes concernent le mobile hors réseau, le masquage d'informations aux invités et les modèles de projet.

### Question 2, après

Sur le mois écoulé, **ce qui revient le plus chez les clients Enterprise, c'est la lenteur du Gantt v2 sur les gros plannings** [N-027]. Cela représente **6 des 16 retours** Enterprise, tous des bugs, et ils viennent de deux comptes.

- **Groupe Ardanel** (renouvellement le 28/02/2027) : des plannings de 1 950 à 2 870 tâches restent figés, et une réunion de chantier a été bloquée [FB-0152], [FB-0128].
- **Solvane Industries** (renouvellement le 31/01/2027) : le correctif 2.0.1 n'a pas réglé le problème (« Nous l'avons testé : rien n'a changé sur nos programmes. ») [FB-0145]. Le commercial note un **risque de départ** : le renouvellement dépend d'un correctif daté [FB-0151].
- **Ensuite vient l'audit des accès** [N-007]. Néréis Ingénierie le demande pour un audit ISO 27001 [FB-0124]. Sur toute la période, ce besoin concerne 4 comptes Enterprise et bloque 4 ventes.

À noter : **le besoin [N-027] n'est rattaché à aucun item du backlog**. Il est classé émergent, avec 9 comptes et 299 472 € d'ARR concernés.

### Question 3, avant

**Non, le cycle ne tient pas, mais pas à cause des Must : il n'y a rien à en sortir.** Ce sont les Should qui débordent.

- **Must : 26 points**, sous le plafond de 38,4 points. Il n'y en a que deux, le Gantt rapide sur les gros plannings [N-027] et le SSO SAML [JAL-134], à 13 points chacun.
- **Must + Should : 168 points** pour un cycle de 64 points et un plafond de 51,2 points. Même sans aucun Could, le cycle déborde de **104 points**, selon le calcul de Boussole.
- **En suivant le classement**, après le journal d'audit [JAL-135] et les invités [JAL-147], aucun des Should ne tient. Le plus lourd est le **mode hors-ligne mobile [JAL-124], à 40 points** à lui seul. Viennent ensuite la vue Charge [JAL-145] et les huit autres Should. Ils sont à repasser en Could ou en Won't pour ce cycle, ou à découper.

Si vous le souhaitez, je peux vous proposer le passage en Could des Should les plus lourds, en commençant par [JAL-124]. Vous verrez l'effet sur la capacité avant de décider.

Les deux items en cours de réalisation, les tâches récurrentes [JAL-138] et l'import Excel [JAL-152], ne sont pas comptés.

### Question 3, après

**Non, le cycle ne tient pas, mais le problème ne vient pas des Must : il n'y a rien à en sortir.**

- **Must : 26 points**, sous le plafond DSDM de 38,4 points. Ils tiennent avec deux items : le Gantt rapide sur les gros plannings [N-027] (13 points, rang 1) et le SSO SAML [JAL-134] (13 points, rang 3).
- **Must + Should : 168 points**, pour un plafond de 51,2 points et une capacité de 64 points. Même sans aucun Could, le cycle déborde de **104 points**. Les **Should pèsent à eux seuls 142 points**.
- En suivant le classement, **12 Should ne tiennent pas**. Ils vont du mode hors-ligne de l'appli mobile jusqu'à la mise à jour du framework front. Il faut les passer en Could ou en Won't pour ce cycle, ou les découper.

Les Tâches récurrentes [JAL-138] et le correctif de l'import Excel [JAL-152] sont déjà en cours et ne comptent pas dans l'arbitrage.

Je peux vous proposer de reclasser les Should un par un, en commençant par les plus coûteux. Vous validerez chaque changement.

Lecture : le « 12 » est un compte fait par le modèle sur la liste de l'alerte de capacité (douze items nommés) ; il passe le contrôle des chiffres parce qu'un petit entier se retrouve dans les données (limite connue des contrôles).
