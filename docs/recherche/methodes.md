# Méthodes : définitions exactes, sources, limites

> Recherche du 18/11/2026. Légende : **[F]** fait sourcé, **[D]** déduction, **[O]** opinion. Quand un site secondaire répète une règle, je le dis ; quand je n'ai pu lire que la page d'un tiers, je le dis aussi. « Pour Boussole » = ce que cela implique dans le produit.

## Verdict

1. **Quatre divergences structurelles expliquent presque tous les désaccords entre frameworks** : (a) ce qu'ils mesurent (portée et valeur par personne pour RICE ; criticité pour MoSCoW ; coût du retard pour WSJF ; ressenti du client pour Kano) ; (b) ce qu'ils ignorent (le chiffre d'affaires, l'urgence, les dépendances, la stratégie) ; (c) leur échelle (multiplicative, ordinale, relative) ; (d) la place de l'effort (au dénominateur pour RICE, WSJF ; dans la capacité pour MoSCoW). Le tableau du § 13 sert à expliquer chaque divergence **dans l'outil**.
2. **Trois écarts entre le cahier des charges et les sources d'origine sont à corriger** : (i) RICE d'origine mesure l'effort en **personnes-mois** (Intercom), pas en points de story : si on utilise des points, le dire et convertir via la vélocité ; (ii) la règle « Must ≤ 60 % » de DSDM porte sur l'**effort estimé**, pas sur le nombre d'items, et DSDM n'écrit pas « Must + Should ≤ 80 % » (c'est la lecture « 60/20/20 » reprise par des sources secondaires) ; (iii) les mots-clés Gherkin français officiels sont `Fonctionnalité`, `Contexte`, `Scénario` (ou `Exemple`), `Plan du scénario`, `Exemples`, `Étant donné…`, `Quand` / `Lorsque`, `Alors`, `Et`, `Mais`, et l'en-tête `# language: fr`.
3. **Aucune méthode n'est « la bonne »** : le premier mouvement d'un bon PO est de comparer plusieurs lectures et de dire pourquoi il en choisit une. C'est le sens de la comparaison des frameworks de Boussole. [O]

## 1. RICE (Intercom)

- **Source primaire** : Sean McBride, « RICE: Simple prioritization for product managers », Intercom, 5 janvier 2018 ([lien](https://www.intercom.com/blog/rice-simple-prioritization-for-product-managers/), lu le 18/11/2026). [F]
- **Reach** : nombre de personnes touchées par période (ex. « clients par trimestre », « transactions par mois »). Conseil de l'auteur : s'appuyer sur des mesures réelles.
- **Impact** : effet par personne, échelle multiplicative : **Massive = 3, High = 2, Medium = 1, Low = 0,5, Minimal = 0,25**.
- **Confidence** : **High = 100 %, Medium = 80 %, Low = 50 %** ; en dessous : « total moonshot ».
- **Effort** : en **personnes-mois** (entiers, ou 0,5 pour moins d'un mois), seul facteur qui divise.
- **Score** = (Reach × Impact × Confidence) / Effort. Exemple de l'article (mes calculs) : 450 × 3 × 100 % / 2 = 675 ; 2 000 × 1 × 80 % / 4 = 400 ; 800 × 2 × 50 % / 1 = 800.
- **Limites avouées par l'auteur** : le score n'est pas une règle absolue (une dépendance ou une fonction « table stakes » peut passer devant) ; travailler « hors ordre » est normal si l'on explicite l'arbitrage ; l'Impact est difficile à mesurer mais l'échelle vaut mieux qu'une intuition floue ; l'effort reste approximatif.
- **Limites générales** [D] : ignore l'urgence, les dépendances et le chiffre d'affaires ; favorise les petites choses à forte portée ; la Confidence ne mesure pas la qualité de l'évaluation de chaque facteur mais un seul degré de doute.
- **Pour Boussole** : conserver l'échelle d'Impact et de Confidence d'origine (déjà au cahier). **Corriger l'effort** : unité = personnes-semaines ou personnes-mois (convertir les points via la vélocité du workspace) ; si on garde les points, afficher « Effort en points (non standard) ». Reach = comptes distincts sur 90 jours est une adaptation raisonnable (période explicite, comme demande l'article) ; la nommer « adaptation ».

## 2. MoSCoW (DSDM)

- **Source** : Agile Business Consortium, page MoSCoW ([lien](https://www.agilebusiness.org/?p=1907), lue le 18/11/2026) + Handbook DSDM cité par [University of St Andrews](https://digitalcommunications.wp.st-andrews.ac.uk/2016/08/05/moscow-prioritisation-is-on-effort/). [F]
- **Quatre classes** : **Must Have** (minimum utilisable garanti), **Should Have** (important mais pas vital : une solution de contournement, même pénible, existe), **Could Have** (souhaitable, premiers sacrifiés si le délai est menacé), **Won't Have this time** (exclu de *cette* échéance, consigné pour clarifier le périmètre).
- **Test d'un Must** : « que se passe-t-il si ce besoin n'est pas satisfait ? » Si la réponse est d'abandonner le projet, ou si la solution n'est pas légale, sûre ou viable, c'est un Must ; **s'il existe un contournement, même manuel, ce n'est pas un Must**.
- **Règle des 60 %** : « typiquement pas plus de 60 % d'effort en Must », au-delà le risque d'échec augmente ; un **pool de Could d'environ 20 %** sert de contingence. La répartition exacte Should/Could est laissée à l'équipe ; **« 60 / 20 / 20 » est une lecture de sources secondaires**. Le pourcentage porte sur l'**effort estimé**, pas sur le nombre d'exigences.
- **Limites** [D] : qualitatif ; la tentation d'inflation des Must (tout est critique) ; une classe ne dit pas dans quel ordre traiter l'intérieur d'une classe ; sensible au choix du « délai » (le Must d'un trimestre n'est pas celui d'un autre).
- **Pour Boussole** : le contrôle de capacité sur l'effort (« Must ≤ 60 % de la capacité ») est conforme ; remplacer « règle DSDM » pour « Must + Should ≤ 80 % » par « lecture 60/20/20 courante » ; afficher le test « que se passe-t-il sans ? » dans la justification de chaque Must proposé (et le contournement connu).

## 3. Kano

- **Source** : N. Kano et collègues, « Attractive Quality and Must-Be Quality », *Journal of the Japanese Society for Quality Control*, 14(2), 1984, pp. 39-48 (cité par [Wikipédia](https://en.wikipedia.org/wiki/Kano_model) et des guides ; je n'ai pas lu l'article original). [F pour la référence ; le contenu vient de synthèses]
- **Catégories** : *must-be* (ne satisfait pas quand présent, mécontente quand absent), *one-dimensional / performance* (satisfaction proportionnelle), *attractive / delighters* (ravit quand présent, ne gêne pas quand absent), *indifferent*, *reverse* (mécontente quand présent) ; certains ajoutent *questionable*.
- **Méthode** : questionnaire à **paires de questions** (fonctionnelle : « si cette fonction existe, que ressentez-vous ? » ; dysfonctionnelle : « si elle n'existe pas ? ») classées par une table d'évaluation.
- **Limites** : un instantané (un attrait devient attendu avec le temps) ; varie par **segment** (un ravissement pour l'un est indifférent pour l'autre) ; demande un questionnaire dédié.
- **Pour Boussole** [D] : on ne peut pas calculer honnêtement une catégorie Kano à partir de messages spontanés (pas de paires de questions). Si Kano est ajouté (« Could »), le présenter comme **heuristique à confirmer par questionnaire** : par exemple, « bug bloquant récurrent » ~ must-be, « demande de gain de temps » ~ performance, « idée jamais demandée » ~ attractive/indifferent, en le disant. Thiga a Kano dans son toolkit : le jury peut le citer.

## 4. ICE

- **Origine** : attribué à Sean Ellis (growth hacking), popularisé avec Morgan Brown (*Hacking Growth*). Impact, Confidence, Ease, notés (souvent de 1 à 10). **La formule diffère selon les sources** : produit des trois, ou moyenne. [F : plusieurs glossaires, p. ex. [ProductPlan](https://www.productplan.com/?p=8439), [ProdPad](https://www.prodpad.com/glossary/ice-scoring/) ; aucune source primaire lue]
- **Limites citées** : subjectivité (des évaluateurs différents donnent des notes très différentes), **Confidence souvent « fabriquée »** (elle devrait refléter des preuves), un seul objectif.
- **Pour Boussole** : ICE est de fait un RICE sans Reach et avec « Ease » à la place de l'effort ; non prévu au cahier, inutile de l'ajouter. Utile à mentionner pour montrer pourquoi RICE a un Reach (et pourquoi le Reach est calculé à partir des preuves, donc pas « fabriqué »).

## 5. WSJF (bref)

- **Source** : SAFe, [WSJF](https://framework.scaledagile.com/wsjf). **WSJF = Coût du retard / Durée du travail (valeurs relatives)** ; **coût du retard = valeur utilisateur-business + criticité temporelle + réduction du risque et/ou création d'opportunité**. [F]
- Je n'ai pas pu confirmer, sur la page lue, l'usage de l'échelle de Fibonacci (page partiellement masquée) : [D] c'est l'usage courant, à ne pas affirmer comme règle.
- **Intérêt** : la seule méthode de la liste qui traite *explicitement* l'urgence (« time criticality »), ce qui est précisément ce que RICE ne voit pas (régression Gantt v2 : le coût du retard est élevé). **Pour Boussole** : si le jury demande « et le coût du retard ? », la réponse est « notre critère d'urgence dans le score pondéré en tient lieu ; WSJF serait l'étape suivante ».

## 6. Format des user stories : Connextra, 3C, job stories

- **Gabarit** : « En tant que [rôle], je veux [fonction] afin de [bénéfice] ». Né en 2001 chez **Connextra** (Londres), attribué à **Rachel Davies** (qui en crédite l'équipe), diffusé par Mike Cohn (*User Stories Applied*, *Agile Estimating and Planning*) ; Cohn juge la clause « afin de / so that » utile mais optionnelle. [F : [Mountain Goat](https://www.mountaingoatsoftware.com/blog/why-the-three-part-user-story-template-works-so-well), [Cucumber](https://cucumber.io/blog/user-stories-are-not-the-same-as-features), recherche du 18/11/2026 ; paternité contestée]
- **Définition (Mountain Goat)** : une story est « une courte description d'une fonctionnalité souhaitée » du point de vue de celui qui en bénéficie ; gabarit : « As a [type of user], I [need/want/am required] to [do something], so that [reason or benefit] » ; il doit servir la conversation, pas devenir un rituel. [F : [guide](https://www.mountaingoatsoftware.com/agile/user-stories)]
- **Les 3C** (Ron Jeffries) : *Card* (la description courte), *Conversation*, *Confirmation* (critères d'acceptation, exemples, tests). [F, même source]
- **Job story** (Intercom, 2013, Paul Adams et Alan Klement) : « When [situation], I want to [motivation], so I can [outcome] » : centrée sur la situation plutôt que sur le rôle, elle présume moins la solution. [F : [Mountain Goat](https://mountaingoatsoftware.com/blog/job-stories-offer-a-viable-alternative-to-user-stories), [Flinders](https://blogs.flinders.edu.au/digital-research-services/2018/03/02/job-story-versus-user-story/) ; le lien avec Bob Moesta n'est pas vérifié]
- **Critique du gabarit** : met l'accent sur la fonction avant la valeur ; il peut déguiser une solution en besoin. [F : [Marcano](https://antonymarcano.com/blog/?p=167), non lu en détail]
- **Pour Boussole** : gabarit Connextra français comme sortie standard (le sujet dit « selon les standards »), plus un champ « situation » (job story) dans le contexte, pour rappeler que le besoin ≠ la solution demandée par le client.

## 7. INVEST (Bill Wake)

- **Source** : Bill Wake, « INVEST in Good Stories, and SMART Tasks », xp123.com, 17/08/2003 ([lien](https://xp123.com/invest-in-good-stories-and-smart-tasks/), lu le 18/11/2026). [F]
- **I – Independent** : pas de chevauchement, planifiable dans n'importe quel ordre (« nous ne pouvons pas toujours y arriver »). **N – Negotiable** : pas un contrat explicite, détails co-construits. **V – Valuable** : de valeur *pour le client* ; découper en tranches verticales à travers toutes les couches. **E – Estimable** : assez pour classer et planifier, pas exact ; un *spike* borné dans le temps aide. **S – Small** : au plus quelques personnes-semaines (parfois quelques jours). **T – Testable** : la promesse qu'on pourra écrire un test ; vaut aussi pour les exigences non fonctionnelles.
- **Limites** [D] : critères de qualité, pas des règles automatisables (on ne peut pas « calculer » Negotiable) ; une story peut être INVEST et inutile ; Wake dit lui-même avoir construit l'acronyme pour la mémorisation (postscriptum de 2011).
- **Pour Boussole** : le contrôle INVEST « lettre par lettre » doit afficher, pour chaque lettre, un verdict **et** la raison, et signaler que les lettres N et V sont des jugements. Les validateurs déterministes couvrent seulement S (points) et T (présence de critères).

## 8. Critères d'acceptation et Gherkin

- **Rôle** : définir les conditions exactes pour que la story soit validée ; en Gherkin, ce sont des scénarios exécutables en langage naturel. [F : [Cucumber Gherkin reference](https://cucumber.io/docs/gherkin/reference/)]
- **Structure Gherkin** : `Feature` (un par fichier) ; `Rule` (Gherkin 6+, regroupe des scénarios d'une même règle métier) ; `Example` ou `Scenario` ; `Given` (contexte initial, état connu), `When` (action ou événement), `Then` (résultat **observable de l'extérieur**), `And`, `But`, `*` ; `Background` (étapes communes, un bloc par Feature ou Rule) ; `Scenario Outline` + `Examples` (table, paramètres `<…>`). Commentaires `#` en début de ligne seulement. Cucumber **ignore le mot-clé** pour rapprocher une étape (« Given X » et « Then X » sont doublons).
- **Mots-clés français officiels** (fichier `gherkin-languages.json` de Cucumber, [lien](https://raw.githubusercontent.com/cucumber/gherkin/main/gherkin-languages.json), lu le 18/11/2026) : **Fonctionnalité**, **Contexte**, **Scénario** (ou **Exemple**), **Plan du scénario** (ou « Plan du Scénario »), **Exemples**, **Règle** ; étapes : **Soit**, **Sachant que / qu' / Sachant**, **Etant donné (que / qu')**, **Étant donné (que / qu')** (+ accord : donnée, donnés, données) ; **Quand**, **Lorsque**, **Lorsqu'** ; **Alors**, **Donc** ; **Et**, **Et que / qu'** ; **Mais**, **Mais que / qu'**. En-tête `# language: fr` en première ligne.
- **Bonnes pratiques** (guides de la communauté, [Avenue Code](https://blog.avenuecode.com/gherkin-best-practices), [AM Digital playbook](https://playbook.platformdev.amdigital.co.uk/Ways-of-Working/Toolkit/Test-Engineering/Best-Practices/BDD-best-practices-for-writing-test-scenarios/)) : scénarios **déclaratifs** (comportement, pas clics), indépendants entre eux, `Given` = mise en état connu, un seul `When` par scénario. [F, sources secondaires]
- **Chez Thiga** : l'article « Gherkin Language: Your Ally for Writing User Stories » présente GIVEN/WHEN/THEN comme critères d'acceptation et propose des ateliers **Three Amigos** ([lien](https://www.media.thiga.co/en/gherkin-language-ally-for-writing-user-stories)). [F]
- **Pour Boussole** : sortie en français (`Étant donné que`, `Quand`, `Alors`, `Et`), validateur déterministe : un `Quand` par scénario, un `Alors` observable, aucun détail d'interface (mots interdits : « clique », « bouton », sauf si l'UI est le sujet), au moins un scénario de cas limite et un d'erreur. Le cahier écrit « Étant donné / Quand / Alors / Et » : conforme.

## 9. Definition of Ready (DoR)

- **Statut** : le **Scrum Guide ne contient pas** la Definition of Ready ; Scrum.org la présente comme « pratique complémentaire », ni exigée ni interdite, et plusieurs praticiens la critiquent comme un « sas » façon cascade qui retarde la valeur. Scrum Alliance la décrit comme des « roues d'appoint » pour équipes récentes, optionnelle. [F : [Scrum.org](https://www.scrum.org/resources/blog/why-isnt-definition-ready-described-scrum-guide), [Scrum Alliance](https://resources.scrumalliance.org/Article/pros-cons-definition-ready), [Serious Scrum](https://medium.com/serious-scrum/its-time-to-ditch-your-definition-of-ready-31d7aa024a66) ; avis de praticiens, pas de consensus]
- **Chez Thiga** : « Definition of Ready » figure dans leur toolkit (modèle n° 11) comme liste de critères qu'une story doit remplir avant le développement. [F]
- **Pour Boussole** : présenter la DoR comme **aide à la discussion**, jamais comme barrière : un indicateur « prête / à discuter » avec les critères manquants, et ne pas écrire « conforme Scrum ». Le jury Thiga l'utilise, d'autres écoles la rejettent : savoir dire les deux.

## 10. Estimation relative

- **Points de story** : unités sans dimension ; seule la taille relative compte (Cohn : « 5 points = moitié de 10 ») ; influencés par la difficulté et la quantité de travail. [F : [Mountain Goat, présentations](https://www.mountaingoatsoftware.com/uploads/presentations/Agile-Estimating-Planning-Software-Development-West-2006.pdf)]
- **Fibonacci** : selon Mike Cohn, l'intérêt est la **loi de Weber** (on distingue des écarts relatifs, pas absolus : chaque valeur ~60 % plus grande que la précédente) et l'évitement de la fausse précision ; il a lui-même remplacé 21 par 20 et propose **1, 2, 3, 5, 8, 13, 20, 40, 100**. Il reconnaît ne pas pouvoir mesurer l'effet sur les discussions d'équipe. [F : [Mountain Goat](https://www.mountaingoatsoftware.com/blog/why-the-fibonacci-sequence-works-well-for-estimating)]
- **Stories de référence et triangulation** : ancrer l'échelle sur des stories connues (exemple de Cohn : un écran de connexion = 2, une fonction de recherche = 8 ; un guide Microsoft fondé sur son approche prend une story à 2 et une à 5) et **comparer la story à plusieurs références**, pas une seule « étalon » ; écarter les références dont on doute. [F : présentations Mountain Goat, [MSDN](https://msdn.microsoft.com/en-us/library/hh273055), [triangulation](https://www.mountaingoatsoftware.com/blog/automatically-triangulating-estimates-in-planning-poker)]
- **Limites** [D] : une estimation par un modèle n'est pas une estimation d'équipe (le planning poker sert aussi à *découvrir* des désaccords) ; les points ne se convertissent en durée que via la vélocité d'une équipe donnée.
- **Pour Boussole** : l'estimation du modèle est présentée comme **proposition ancrée** (« comparable à REF-03 qui vaut 5, mais plus complexe sur… ») avec confiance ; le PO ou l'équipe tranche. Échelle : 1, 2, 3, 5, 8, 13 (le cahier découpe à ≥ 13 : cohérent avec « trop gros »).

## 11. Découpage des stories

- **SPIDR** (Mike Cohn, [lien](https://www.mountaingoatsoftware.com/blog/five-simple-but-powerful-ways-to-split-user-stories), lu le 18/11/2026) : **S**pike (recherche bornée), **P**aths (les différents chemins pour un même but), **I**nterfaces (navigateur, matériel, ou interface de plus en plus élaborée), **D**ata (restreindre d'abord les données prises en charge), **R**ules (relâcher temporairement des règles). [F]
- **Neuf motifs de Richard Lawrence** (guide Humanizing Work, [lien](https://www.humanizingwork.com/the-humanizing-work-guide-to-splitting-user-stories/)) : étapes du workflow ; opérations (CRUD) ; variations de règles métier ; variations de données ; modes de saisie ; effort majeur ; simple / complexe ; reporter la performance ; **spike en dernier recours**. Étape préalable : vérifier INVEST sauf « Small » (le problème le plus fréquent : pas de valeur visible, donc ce n'est pas une story). Repère : 6 à 10 stories de cette taille dans un sprint. [F]
- **Pour Boussole** : le découpage proposé nomme le motif utilisé (« Chemins : lien lecture seule d'abord, PDF ensuite ») ; chaque tranche reste verticale et livrable. Exemple tiré de nos données : « partager un rapport avec ses clients » se découpe par chemins (lien en lecture seule → PDF → envoi par mail). [D]

## 12. Bonnes pratiques d'analyse des retours

Toutes les sources ci-dessous sont des textes de praticiens ou de vendeurs, convergents mais non validés scientifiquement. [F pour la convergence ; D pour l'application]

- **Un retour est souvent une solution, pas le problème** : regrouper en **thèmes (problèmes)** et laisser la solution ouverte ([Perspective](https://getperspective.ai/blog/feature-requests-are-not-product-feedback), [Enterpret](https://www.enterpret.com/guides/how-do-i-use-customer-feedback-to-prioritize-our-product-roadmap)). Teresa Torres insiste sur des histoires de **comportements passés** plutôt que sur des hypothèses, et sur la séparation des besoins et des solutions (Product Talk ; la phrase « les demandes sont des solutions » n'a pas été retrouvée telle quelle). [F, partiel]
- **Le client qui crie le plus fort n'est pas représentatif** : les utilisateurs les plus actifs et les plans gratuits écrivent davantage ; compter par **comptes distincts** et non par messages ([Mind the Product](https://www.mindtheproduct.com/why-you-should-ignore-your-loudest-customers/), [ProdPad](https://www.prodpad.com/blog/feedback-voting-bias-in-product-decisions/)). [F]
- **Pondérer par segment, sans piège** : 200 demandes de comptes gratuits ne valent pas 5 comptes Enterprise à 40 % de l'ARR ; mais **ne pondérer que par ARR** réinstalle les mêmes voix et peut affamer la base PME qui porte la rétention ; compte de comptes et ARR répondent à deux questions (étendue de la rétention, expansion). Le bon poids dépend de l'objectif du trimestre (BuildBetter, Enterpret ; vendeurs). [F + D]
- **Jobs To Be Done** : un retour décrit un « travail » à accomplir dans une situation ; Thiga a JTBD dans son toolkit. [F]
- **Diversité des canaux et récence** : un besoin signalé par plusieurs canaux (ticket + mail + note commerciale) et récemment est plus fiable ; c'est la base de la Confidence calculée de Boussole. [D]
- **Signaux faibles** : tendance émergente = croissance relative rapide d'un thème ; **attention aux petits nombres** (3 occurrences ne font pas une tendance statistique : la règle de Boussole « ≥ 3 sur 7 jours et ≥ 2× la moyenne » est une heuristique, à présenter comme telle). [D]
- **Biais de non-réponse** : les retours spontanés ne représentent pas les clients silencieux (ceux qui churnent sans écrire). Dire que Boussole voit ce qui est écrit, pas ce qui est tu. [D]

## 13. Tableau des divergences entre frameworks (à reprendre dans l'outil)

| Framework | Mesure | Ignore | Place de l'effort | Divergence typique dans nos données |
|---|---|---|---|---|
| **RICE** | portée × intensité × certitude / effort | urgence, dépendances, CA des comptes, objectifs | dénominateur | **SSO/SAML** : peu de comptes (Reach faible) donc RICE bas, alors que MoSCoW le met en Must (signatures bloquées, objectif Enterprise) |
| **MoSCoW** | criticité pour atteindre l'objectif du cycle | l'ordre dans une classe, les nuances de valeur | capacité (60 %) | **Mode hors-ligne** : « Won't » ou « Could » pour ce cycle selon l'objectif ; effort élevé donc RICE bas aussi ; divergence sur le *pourquoi* |
| **Score pondéré** | somme de critères normalisés et pondérés | tout ce qu'on n'a pas mis en critère | critère « facilité » | **Client qui crie** : demande élevée mais un seul compte ; le preset « Quick wins » peut le monter, « Rétention » non |
| **WSJF** (référence) | coût du retard / durée | la certitude de l'estimation | dénominateur (durée) | **Gantt v2** : urgence élevée donc WSJF haut ; RICE moyen car Reach limité aux comptes touchés |
| **Kano** (référence) | satisfaction vs présence | coût, effort | aucune | **Kanban apprécié** : « performance/must-be » ; ne devient jamais une demande |
| **ICE** (référence) | impact, confiance, facilité | portée | « Ease » | proche de RICE sans Reach |

[D, calqué sur l'histoire des données du cahier] À afficher : quand deux frameworks classent un item à plus de N rangs d'écart, une phrase en clair (« RICE le place 9e car 3 comptes seulement ; MoSCoW le place Must car 410 k€ d'ARR bloqués »), avec les chiffres.

## 14. Limites de cette recherche

- Pas de source primaire lue pour ICE (Ellis), Kano (1984) et WSJF complet (page SAFe partiellement masquée).
- Origine Connextra : récits concordants mais paternité contestée.
- Les pratiques d'analyse de feedback viennent de blogs de praticiens et de vendeurs : à présenter comme « pratiques courantes », pas comme des faits démontrés.
