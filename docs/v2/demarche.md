# La démarche : de Boussole à POpilot

*24/11/2026 · écrite par le chantier « deck et doc » de la V2 (Claude Opus 5.5), à partir du [journal de bord](../journal-de-bord.md), des journaux des chantiers ([`docs/journal/`](../journal/)) et du [cahier V2](../chantiers/v2-cahier.md). Les chiffres laissés en attente ce jour-là ont été arrêtés le 25/11, chacun avec sa source ([le journal des chiffres](../journal/2026-11-25-v2-figures.md)). Le détail de la V1 (méthode, évals, essais abandonnés) : [la démarche de la V1](../restitution/demarche.md).*

## En bref

- **Le chemin.** Le sujet arrive le 18/11 au soir. La V1, « Boussole », est construite en deux jours par vingt chantiers d'agents : elle couvre le sujet, avec des évals et une démo rejouable. Le 23/11, Blaise la regarde en entier et la rejette sur l'expérience : le nom, le design, l'absence du navigateur à onglets qu'il avait demandé, une démo qui ne tourne pas en ligne. La V2, « POpilot », reprend ses exigences une à une dans un cahier qui fait foi, et se construit en trois vagues de chantiers, sur Cloudflare, en réutilisant le cœur de la V1.
- **La méthode.** Une session Claude Code orchestre : elle découpe le travail en chantiers, écrit leurs consignes, lance des sous-agents, relit leurs journaux, fusionne et déploie. Chaque chantier a son dossier de travail (un worktree git), ses fichiers, sa définition du « fini », son budget d'appels au modèle et son journal.
- **Le contrôle repose sur le code et la mesure plus que sur la relecture** : TypeScript strict, des tests unitaires, des vérifications de bout en bout sur l'adresse déployée, des évals contre une vérité terrain jamais envoyée au modèle, chaque écran regardé en capture avant d'être dit fini, et **une revue par un agent qui joue le jury de Thiga** sur la démo en ligne : 13/20 le 24/11, puis 16/20 après les corrections (§ 6).
- **La part de Blaise** : le sujet annoté et les règles, le retour du 23/11 qui a fait la V2, deux remises en cause du modèle de lecture qui ont chacune déclenché une mesure, le choix d'Opus pour ce que lisent les clients, les budgets. Il n'a pas relu le code ligne à ligne.
- **Ce qui n'est pas prouvé** : les données et la vérité terrain sont les nôtres, aucun vrai PO n'a encore utilisé POpilot, le temps gagné n'est pas mesuré, et nos mesures notent des règles, pas la qualité d'écriture (§ 10).

## 1. Le problème, et les hypothèses de départ

Écrites le 18/11 au soir, avant toute recherche, et toujours valables :

1. Le Product Owner ne manque pas d'informations : il en a trop, dispersées sur plusieurs canaux.
2. Sa vraie difficulté est de décider vite et de pouvoir défendre ses arbitrages (« pourquoi ça avant ça ? »).
3. Le backlog bouge tous les jours : la priorisation doit être continue, pas un exercice trimestriel.
4. La rédaction des stories prend du temps mais elle est normée (INVEST, Gherkin) : un bon terrain pour un modèle, à condition de l'ancrer dans les verbatims et dans les estimations passées de l'équipe.

D'où le parti pris, qui n'a pas changé de la V1 à la V2 : un agent qui propose et justifie, jamais qui décide ; du calcul déterministe partout où c'est possible ; une démo sur des données fictives mais réalistes (Jalon, une startup française de gestion de projet, et sa PO, Camille Martin), avec des histoires cachées que l'outil doit trouver seul.

## 2. La V1, Boussole, en deux jours

Du 18/11 au soir au 20/11 : vingt chantiers d'agents, trois au plus en parallèle. Les trois blocs du sujet (comprendre, arbitrer, formaliser), puis leur assemblage (un brief du jour, un « courrier du jour » de six arrivées, un copilote et un serveur MCP en lecture), une revue par un agent qui jouait le jury, les corrections qu'elle a déclenchées, une passe qualité mesurée et le réenregistrement de la démo. Bilan : 425 tests unitaires, 25 tests de bout en bout, toute la démo rejouable sans réseau (268 appels rejoués, 0 $), 24,28 $ d'appels au modèle en tout, pour 30 $ validés par Blaise.

Ce qui en reste dans la V2 : le cœur de calcul (scores, capacité, contrôles, diff), la couche IA (une seule porte vers le modèle, rejeu, journal des coûts), les évals, le monde de Jalon et sa vérité terrain. Le détail : [la démarche de la V1](../restitution/demarche.md). La V1 reste jouable, à l'étiquette git `v1-boussole`.

## 3. Le retour du 23/11, et ce qu'il a changé

Le 23/11, Blaise relève que la V1 n'a pas suivi les exigences qu'il avait écrites en marge du sujet (dans le Google Doc du sujet, le texte après chaque « | ») : ces annotations n'avaient jamais été passées aux agents. Ses mots : « horrible comme design, ça fait pas du tout rêver, faut faire un truc trop beau, couleurs, cards, et side peeks en demi-page », « il est où le browser avec plusieurs onglets », « la démo doit être sur Cloudflare » ; et le nom ne lui allait pas.

La leçon : **le contexte donné aux agents est la première chose à vérifier.** Une V1 bien testée peut répondre à la mauvaise question.

Ce qui a changé :

| Exigence de Blaise | V1 | V2 |
|---|---|---|
| Le nom | Boussole | POpilot (« PO » + autopilot), « Your backlog on autopilot. » |
| Le design | une appli d'outil interne, blanc et gris | une identité « cockpit » : cyan (magenta jusqu'au 25/11) pour ce que fait l'agent, vert pour ce que valide le PO ; des cartes, des panneaux latéraux en demi-page ([design system](design-system.md)) |
| Le navigateur à onglets | une seule appli | un faux navigateur : POpilot, sa doc, Jalon, Back-office, Support, Mail, Retours clients, Analytics, chacun avec son code, sa base, son API et son MCP ; une bulle d'accueil dit qui est qui (depuis le 25/11) |
| Le mode live | six arrivées rejouées dans l'appli | un bouton « Lancer un test en direct » : les retours arrivent dans leurs outils, POpilot se déclenche sur chacun, tout se voit en temps réel |
| La validation | des corrections avec une note | « À valider » : les mises à jour groupées, avec leur avant / après expliqué, et les brouillons de réponse aux clients ; les mails internes, aux collègues, partent d'office (depuis le 25/11) |
| Le travail cher | dans l'appli | prévu pour le Claude Code du PO, par le MCP de POpilot ([le tuto](brancher-claude-code.md)) |
| En ligne | non | sur Cloudflare, un monde par visiteur, une garde des coûts de 20 $ par jour |

Et une règle de méthode : le [cahier V2](../chantiers/v2-cahier.md) reprend les annotations une à une et **fait foi** ; chaque chantier coche, dans son journal, les exigences qu'il couvre, et dit pourquoi il a laissé les autres.

## 4. La V2 en trois vagues

| Vague | Chantier | Ce qu'il a livré |
|---|---|---|
| 1 (23/11) | Socle | Le monorepo, un Worker Cloudflare par app, la passerelle, un monde par visiteur, la garde des coûts ([architecture](architecture.md) § 0 à § 5) |
| 1 | Données | Les données de chaque outil, cohérentes avec la V1, l'état « avant » de POpilot, trois scénarios du mode live et leur vérité terrain |
| 1 | Design | L'identité POpilot, le design system `@popilot/ui`, le faux navigateur, trois écrans maquettés |
| 2 (23 et 24/11) | Portage | La V1 en paquets partagés (731 imports réécrits par un script), sa base sur SQLite, la couche IA sur Workers, le rejeu, le code d'accès, le MCP |
| 2 | Outils sources | Support, Mail, Retours clients : API, flux de changements, temps réel, MCP ; le signal de la passerelle |
| 2 | Outils maison | Jalon (Gantt, kanban, widget de retour), le Back-office, l'Analytics |
| 2 | Front de POpilot | Tous les écrans, le contrat d'API, l'onglet Doc |
| 2 | Orchestration | La boîte d'arrivée, les déclencheurs, le demandeur du test en direct, les pipelines, « À valider », le MCP qui propose, les mesures |
| 3 (24/11 →) | Liens entre onglets | Une preuve de POpilot ouvre sa source dans l'onglet de son outil ; les adresses profondes et les pages introuvables |
| 3 | Revue jury | Un agent joue le jury de Thiga sur la démo en ligne, sans toucher au code : 13/20 (§ 6) |
| 3 | Corrections de la revue | Orchestration, front, outils et données, doc : les défauts de la revue répartis entre quatre chantiers ([la répartition](../chantiers/v2-vague-3-corrections.md)) ; les trois scénarios réenregistrés, l'orchestration redéployée, les cinq vérifications de bout en bout vertes sur l'adresse en ligne (24/11 au soir) |
| 3 | Deck et doc | Le deck de la restitution dans l'onglet Doc, cette démarche, l'usage de l'IA, le brief de Blaise, le README |
| 3 (25/11) | Seconde revue | Le même jury, sur la démo corrigée, pour mesurer les corrections (§ 6) |
| 3 | Chiffres du deck | Les chiffres laissés en attente, chacun relu à sa source ; les captures du plan C refaites sur la démo en ligne |
| 3 | Finitions | Les défauts de la seconde revue : les champs d'un élément, l'ordre d'« À valider », Coûts, la limite de « Réinitialiser » |
| 3 | Copilote de la V2 | Le copilote lit le monde de la V2 par onze outils, ses réponses enregistrées avant et après le test « Petit » |
| 3 | Hygiène du dépôt | Rien de personnel ni de secret dans ce qui est versionné, et un test qui le garde |
| 3 | Polissage | Les accrocs vus en jouant la démo comme Blaise la jouera : barre latérale, horloge, plan C hors réseau, MCP sur la V2 |
| 3 | Adresse courte | `popilot.pages.dev` devant la passerelle, l'ancienne adresse gardée |
| 3 | Retours de Blaise, écrans | Le cyan, la bulle d'accueil et l'ordre des onglets, la nouvelle navigation, la barre latérale qui se replie, le coût d'un ticket en euros, le bug de « Réinitialiser » |
| 3 | Retours de Blaise, agent | Les mails internes envoyés d'office ; le coût par retour et par étape, ajouté au deck |
| 3 | Rafraîchissement | Les captures, le deck et la doc remis à jour de ces retours |

En tout : 24 chantiers au 25/11 : trois en vague 1, cinq en vague 2, seize en vague 3 (les liens entre onglets, le deck et la doc, la revue jury, ses trois chantiers de corrections, la seconde revue, les chiffres du deck, les finitions, le copilote branché sur la V2, l'hygiène du dépôt, le polissage, l'adresse courte, les deux chantiers des retours de Blaise du 25/11, et le rafraîchissement des captures et de la doc).

Les règles communes à tous les chantiers ([consignes de la vague 2](../chantiers/v2-vague-2.md)) : un dossier de travail et une branche par chantier ; un outil ne lit jamais la base d'un autre, seulement son API ; tout ce qui est lourd (installation, tests, build, navigateur de test) passe par un verrou global, parce que la machine de Blaise a deux cœurs et que quatre chantiers tournent en parallèle ; un seul navigateur de test à la fois, muet ; l'orchestrateur seul fusionne dans `main` et déploie.

## 5. Ce qui a été délégué à l'IA, ce que Blaise a vérifié

| | Les agents (Claude Code) | Blaise | Le contrôle |
|---|---|---|---|
| Cadrage | Le découpage en chantiers, leurs consignes, le cahier V2 rédigé d'après ses annotations | Le sujet annoté ; le but et les règles : rien vers l'extérieur, des brouillons d'abord, la qualité d'abord | Le cahier fait foi ; chaque chantier coche ses exigences dans son journal |
| Produit et design | Les écrans, le design system, les données de démo, les règles des brouillons | Le retour du 23/11 (le nom, le design, le navigateur, Cloudflare) | Chaque écran regardé en capture (1440 × 900 et 390 de large) avant d'être dit fini |
| Code | Tout le code, en TypeScript strict | Il ne l'a pas relu ligne à ligne | Types, tests unitaires, vérifications de bout en bout en local et sur l'adresse déployée, intégration continue |
| Modèles | Les évals, les comparaisons, les rapports | « Haiku suffit-il ? » en V1, « Haiku, sûr de la qualité ? » en V2 ; Opus pour ce que lisent les clients | Une règle de décision écrite avant la mesure ; la vérité terrain jamais envoyée au modèle |
| Budget | Chaque appel compté au journal des coûts | 30 $ pour la V1 ; de 30 à 60 $ pour la V2 en développement ; 20 $ par jour et 50 $ par semaine en ligne | La garde des coûts, qui réserve avant chaque appel |
| Revue | Un agent joue le jury sur la démo en ligne et liste les défauts ; l'orchestrateur les répartit entre les chantiers | — | La note (13/20), puis les corrections, vérifiées comme le reste, et une seconde revue (16/20) |

Ce que Blaise fait et décide lui-même, d'après les journaux :

- **Le 20/11, sur la V1** : il demande si Haiku suffit pour lire un retour, ce qui déclenche la comparaison mesurée (Haiku gardé) ; il valide 30 $ d'appels pour la passe qualité et le réenregistrement, et demande aux agents de faire sans lui tout ce qui peut l'être, avec des choix par défaut ([journal de bord](../journal-de-bord.md), 20/11 ; [démarche de la V1](../restitution/demarche.md) § 4).
- **Le 23/11** : il regarde la V1 en entier et la rejette sur l'expérience (le nom, le design, le navigateur à onglets, Cloudflare) : c'est ce retour qui fait la V2 (§ 3). Puis il fixe les budgets : de 30 à 60 $ d'appels au modèle pour développer la V2, 20 $ par jour et 50 $ par semaine en ligne, un mail d'alerte à 60 % ([le brief](brief.md) § 8).
- **Pendant l'orchestration (23 et 24/11)** : sa question « Haiku, sûr de la qualité ? » déclenche la mesure de la lecture (§ 7) ; il garde Opus pour ce que lisent les clients et l'équipe.

## 6. La revue jury de la V2 : 13/20, puis 16/20 après les corrections

Le 24/11 au soir, un agent a joué le jury de Thiga et une QA exigeante, sur la démo en ligne, en rejeu, sans toucher au code : chaque écran de POpilot, les trois scénarios du test en direct, les six outils, les liens entre onglets, l'onglet Doc, et, de l'extérieur, les en-têtes, les fichiers publics, le MCP et le code d'accès. Sa revue est dans le dépôt : [`docs/revues/2026-11-24-jury-v2.md`](../revues/2026-11-24-jury-v2.md).

- **Le verdict : 13/20**, et 16 à 17 si cinq défauts bloquants sont corrigés.
- **Au niveau, d'après lui** : les brouillons de réponse et leur routage (account manager, collègue, client, question ouverte avec hypothèses), l'arbitrage chiffré sous capacité, l'avant / après en mots changés, la résistance aux consignes cachées, la sécurité vue de l'extérieur, un faux navigateur crédible.
- **Les cinq défauts bloquants** : l'écran Priorisation calculait encore sur les données de la V1 et contredisait le reste ; le rejeu cassait hors du chemin enregistré, avec un message faux ; le résumé d'un groupe d'« À valider » s'affichait en Markdown brut ; « Réinitialiser » ne remettait pas les autres onglets à zéro ; la doc racontait encore la V1.
- **Treize défauts urgents**, dont : des coûts et des durées à zéro en rejeu, un compteur d'erreurs faux, des comptes et un ARR qui changeaient d'un écran à l'autre, une résiliation lue comme un éloge, et des notes internes publiées dans l'onglet Doc (d'où le [brief de Blaise](brief.md), relu, à la place du cahier brut).
- **Les corrections** ont été réparties entre quatre chantiers (orchestration, front, outils et données, doc), avec un ordre pour ne pas casser le rejeu : les données d'abord, le réenregistrement en dernier. Le résultat, mesuré par une seconde revue sur la démo corrigée, dans la nuit du 24 au 25/11 ([`2026-11-25-jury-v2-bis.md`](../revues/2026-11-25-jury-v2-bis.md)) : **16/20** (15,8), les cinq bloquants levés ; sur les 37 défauts de la première revue, 29 réglés, 7 en partie, aucun laissé tel quel (un non revu). Elle en trouve de nouveaux, dont des captures du plan C qui contredisaient la démo et la phrase de Blaise qui manquait ici, réglées le 25/11 par le chantier des chiffres.

Ce que la revue dit de la méthode : un agent qui teste comme un utilisateur, hors du chemin prévu, trouve ce que les tests de bout en bout laissent passer. La V1 avait déjà eu sa revue « jury » (un vrai bug trouvé : deux horloges dans la démo) ; la V2 a la sienne, sur la démo en ligne cette fois.

## 7. Les décisions qui ont été mesurées

**Le modèle qui lit les retours, deux fois contesté.**

- *V1, 20/11.* Blaise demande si Haiku, le plus petit modèle, suffit. Haiku, Sonnet et Opus sont comparés sur 40 retours difficiles, puis Haiku et Opus une fois sur 79 retours jamais vus pendant la mise au point, avec une règle de décision écrite avant : Opus lit le type un peu mieux (87 % contre 82 %, p = 0,22), l'urgence pareil (73 %), pour 23 fois le prix ; Sonnet n'est meilleur sur rien. Haiku est gardé.
- *V2, 24/11.* Même question pour lire une arrivée et la rattacher à un groupe. Sur 25 arrivées des scénarios, dont un témoin jamais vu pendant la mise au point, et après une consigne resserrée, Haiku trouve 22 demandes sur 22, repère 25 bruits et consignes cachées sur 25 et range 22 demandes sur 22 dans le bon groupe, comme Opus, pour 0,0009 $ par arrivée contre 0,030 $ (environ 33 fois moins). Haiku est gardé.

**Le modèle qui écrit.** Pour les tickets, la repriorisation et les brouillons, Sonnet obtient les mêmes scores qu'Opus sur nos mesures (S1 et S2), pour moitié prix (0,39 $ contre 0,81 $ pour le lot des deux scénarios). Opus est gardé, sur décision de Blaise : nos mesures notent la structure et les règles (le destinataire, les mots interdits, la capacité), pas la qualité d'écriture, et ces textes partent chez des clients et dans l'équipe. Passer une tâche à Sonnet tient en une ligne de configuration.

**Ce que la mesure a corrigé** (journal de l'orchestration) : une question sur la date d'un correctif comptée comme une demande de plus (consigne de lecture resserrée) ; une repriorisation qui montait un ticket de deux crans d'un coup (règle « d'un cran à la fois ») ; un client simplement agacé envoyé à la responsable du support (seule une menace de départ rend un client sensible) ; et deux défauts du code, trouvés en rejouant les scénarios contre leur vérité terrain.

## 8. Les choix d'architecture, et ce qui a été écarté

| Choix | Pourquoi | Écarté |
|---|---|---|
| Cloudflare Workers, un Worker par app, une base SQLite par monde (Durable Objects) | Un outil = son code et sa base, comme le demande le cahier ; un compte déjà en place, rien à acheter | Une base partagée par tous les mondes (D1), un seul Worker pour tout |
| Une seule adresse publique, la passerelle ; les apps derrière elle | Même origine : un cookie, des onglets lisibles, ni CORS ni cookie tiers | Une adresse par app (cookies tiers bloqués par plusieurs navigateurs) |
| Un monde par visiteur ; « Réinitialiser » = génération suivante | Plusieurs testeurs à la fois sans mélange ; une remise à zéro atomique, sans rien effacer | Effacer les bases de chaque app |
| Le flux de changements de chaque outil fait foi, un signal réveille POpilot | Rien ne se perd, l'ordre est stable (donc rejouable), aucun outil ne connaît POpilot | Une file de messages (ordre non garanti), des webhooks (dépendance circulaire), sonder à intervalle |
| Une étape par alarme, au plus un appel au modèle | Chaque étape visible au tableau de bord, reprise après une coupure, dans les limites du plan gratuit | Un moteur de workflows à part (le journal des étapes vivrait hors de nos tables) |
| « À valider » écrit par le code depuis le lot | Gratuit, et aucun écart possible entre l'explication et ce qui a changé | Le faire écrire par le modèle |
| La couche IA de la V1 en paquet partagé | Mêmes pipelines, mêmes évals, mêmes empreintes : une réponse enregistrée se rejoue sous Node comme sur Workers | La réécrire, ou la copier |
| MCP distant, sans état, un jeton par monde | Le Claude Code du PO s'y branche en une commande | Des sessions et un OAuth complet, plus qu'il n'en faut |

Le détail, avec les sources lues : [l'architecture](architecture.md).

## 9. Les coûts

- **Appels au modèle** : 24,28 $ pour la V1 ; 7,20 $ pour la V2 au 25/11 (le portage 0,07 $, l'orchestration et ses mesures 2,65 $, les corrections et le réenregistrement 3,12 $, les finitions 0,53 $, le copilote de la V2 0,75 $, la réponse du copilote réenregistrée après l'envoi d'office 0,08 $ ; les autres chantiers n'ont fait aucun appel) ; chaque appel a sa ligne au journal des coûts.
- **Les agents qui écrivent le code** (Claude Code) tournent sur un forfait : leur coût n'est pas dans ces chiffres.
- **La démo en ligne** : la garde des coûts plafonne les appels réels à 20 $ par jour et 50 $ par semaine, avec un mail à 60 % ; au-delà, rejeu. Un test en direct complet (« Petit », six arrivées puis le lot) coûte 0,44 $ en appels réels, le prix d'origine de ses 23 réponses que le tableau de bord affiche ; rejoué, 0 $.
- **L'hébergement** : le plan gratuit de Cloudflare suffit en volume, mais le calcul des écrans dépasse sa limite de temps processeur ; d'où le plan payant (5 $ par mois, 30 s de processeur par requête), pris pour la démo (constaté le 25/11).

## 10. Les limites, et ce qui reste

- **Des données fictives et une vérité terrain écrites par nous.** Un bon score prouve que POpilot retrouve ce que nous avons caché dans les scénarios, pas qu'il marche sur de vrais retours. Pour la lecture, un scénario sert de témoin, jamais vu pendant la mise au point.
- **Aucun vrai PO ne l'a utilisé, et le temps gagné n'est pas mesuré.** C'est la première chose à mesurer : un pilote de deux semaines avec un PO, sur ses retours, avec des indicateurs fixés d'avance (le temps de décision d'abord, puis la part des propositions validées sans retouche).
- **Les mesures notent des règles, pas l'écriture.** D'où « À valider » : rien ne s'applique ni ne part vers un client sans le PO (seuls les mails internes, aux collègues, partent d'office). Une relecture humaine des brouillons et des tickets est la suite naturelle.
- **De petits échantillons, une passe par configuration** : des tendances, présentées comme telles.
- **Une sortie enregistrée a été choisie, une fois, et c'est dit.** Au dernier réenregistrement (25/11), la repriorisation de S1 a sorti JAL-138 et JAL-153 du cycle au lieu de JAL-147 : un arbitrage défendable, mais contraire à la vérité terrain et au récit de la démo. Elle a été relancée une fois, avec les deux brouillons qui en dépendent (0,14 $), et c'est cette seconde sortie que la démo rejoue. En usage réel, il n'y a pas de rejeu : le PO voit la proposition du moment et la valide ou la refuse dans « À valider ». Le détail est au journal des finitions.
- **Les scores de la V1 restent un éclairage** : depuis la vague 3, l'écran Priorisation lit la capacité, le MoSCoW et « ce qui a bougé » sur les tickets et la roadmap de la V2, qui font foi ; les scores RICE et pondéré de la V1 y restent dans un onglet « Éclairage », calculés sur les retours de la V1. Les recalculer sur les demandes de la V2 est laissé en suite : plus d'une journée, et les réponses enregistrées du score à refaire.
- **Rien n'est branché sur de vrais outils** : le monde est fictif, et rien ne part pour de vrai. Chaque outil passe déjà par une API et un MCP : brancher un vrai support ou une vraie boîte mail, c'est changer l'adresse que lit POpilot.
