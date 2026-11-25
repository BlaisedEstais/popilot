# Journal : chantier « recherche » (18/11/2026)

Agent : Claude Sonnet 5.5, branche `feat/recherche`, périmètre `docs/recherche/` et ce fichier.

## Mission

Cinq fichiers de recherche pour parler le langage du jury Thiga, appuyer les choix produit sur des sources et préparer les questions : `thiga.md`, `marche-outils.md`, `methodes.md`, `ia-bonnes-pratiques.md`, `questions-jury.md`.

## Ce qui est fait

- 5 fichiers rédigés et commités un par un (un commit par fichier), branche poussée sans fusion.
- Une soixantaine de recherches et de pages lues (annonce Lever, 20 pages du site et du média de Thiga, comparatifs et pages d'éditeurs d'outils, sources primaires des méthodes, docs Anthropic et OWASP, article 50 de l'AI Act, CNIL).

## Comment c'est vérifié

- Chaque affirmation porte son lien et est étiquetée fait sourcé / déduction / opinion ; les sources de vendeurs et de concurrents sont signalées comme telles.
- Les pages Anthropic (rétention, résidence des données, prix, sorties structurées, cache, embeddings) ont été **lues dans la doc officielle le 18/11/2026**, pas reprises de sites tiers.
- Les définitions de méthodes (RICE, INVEST, SPIDR, Gherkin français) viennent des pages primaires quand elles étaient accessibles (Intercom, xp123, Mountain Goat, fichier de langues de Cucumber, Agile Business Consortium). Pas de source primaire lue pour ICE, Kano (article de 1984) et la page WSJF complète.
- Aucun appel au modèle de Boussole, aucune installation, aucune commande lourde.

## Ce qui n'a pas pu être vérifié ou est contesté

- **Zeda.io « ferme en 2026 »** : une seule source (BuildBetter, concurrent), sans source primaire ; le site paraît actif dans la copie lue. Non affirmé.
- **Dates des pages du média Thiga** : la même page affiche 22/09/2025 dans la liste et « mis à jour le 22/08/2026 » en tête ; je cite la date d'écriture quand elle est vue.
- **Annonce Thiga recopiée sur un autre site** : ses conditions contredisent l'offre officielle : ignorée.
- **Zone UE d'Anthropic** : aucune sur l'API directe (inférence `us` ou `global`, stockage `us`, doc officielle). Bedrock/Vertex en région UE : piste non vérifiée.
- **Associés de Thiga** : seul Hugo Geissmann (CEO) est confirmé comme actuel ; le reste date de 2019. Les posts LinkedIn n'étaient pas indexés, aucun podcast ni livre Thiga sur l'IA trouvé.
- **Doctrine de priorisation de Thiga** : aucun article dédié ; seulement le toolkit (RICE, MoSCoW, Impact/Effort, Kano, Buy a feature).

## Écarts relevés avec le cahier des charges (à décider par l'orchestrateur)

1. **RICE : unité d'effort.** Intercom mesure l'effort en **personnes-mois**. Le cahier dit « points de la story (ou semaines) ». Convertir via la vélocité, ou étiqueter « effort en points, adaptation ».
2. **MoSCoW : attribution de la règle.** DSDM : « typiquement pas plus de 60 % d'effort en Must » et un pool de ~20 % de Could, sur l'**effort**. « Must + Should ≤ 80 % » n'est pas dans DSDM (lecture secondaire du 60/20/20). Reformuler.
3. **Données : zone et secours.** Pas de zone UE sur l'API Anthropic directe ; le secours OpenAI doit être dans un projet à résidence UE. Ajouter une section « traitement des données » dans la doc et la citer dans l'architecture.
4. **Matrice impact/effort et Time-to-Decision.** Thiga a l'Impact/Effort dans son toolkit et parle de Time-to-Decision : remonter la matrice de « Could » à « Should », et mesurer un temps avant/après sur le jeu de démo.
5. **Copilote en seconde place.** Cohérent avec « Should » (cas TheFork) : ne pas le promouvoir au détriment du diff de repriorisation.
6. **Evals : circularité.** Données et vérité terrain écrites par nous : prévoir variantes, relecture tierce, lot difficile, pass^k sur les scénarios clés, et publier les limites.
7. **Rendu des sorties.** Ne pas rendre d'images ni de liens externes produits par le modèle (canal d'exfiltration classique) : à ajouter aux règles de sécurité.

## Ce qui reste

- Mesures à produire avant la restitution (aucune n'existe encore) : temps de lecture manuelle vs Boussole ; coût réel au ledger (nos estimations : ≈ 2 $ pour l'analyse unitaire de 10 000 feedbacks en Haiku 5.5, 3 $ à 66 $ pour la consolidation selon le modèle) ; stabilité sur plusieurs exécutions ; rappel du masquage des données personnelles.
- Idéalement une relecture de 30 minutes par un vrai Product Owner (question piège Q3).
- Relire `thiga.md` § 6 pour intégrer les recommandations dans le deck et le script de démo.
