# Évals du 2026-11-20 : formaliser, Boussole contre un prompt générique

> 🤖 **Mémoire des agents.** Rapport écrit par `node evals/formaliser/comparaison.ts` (chantier « Qualité des stories », phase 4d-2), à partir des réponses gardées dans [`evals/formaliser/comparaison/`](../formaliser/comparaison/). Protocole écrit et commité avant le premier appel : [`protocole.md`](../formaliser/comparaison/protocole.md).

- Items : 5 retenus par la règle du protocole ; 4 complets (JAL-124 Mode hors-ligne de l'appli mobile ; JAL-140 Moins de notifications : réglages par projet et résumé quotidien ; JAL-145 Vue Charge : tenir compte des absences et des temps partiels ; JAL-151 Appli Android : déconnexions à répétition) ; non lancés, faute de budget : N-005 Export des plannings au format MS Project (.mpp).
- Bras : la chaîne de Boussole (rédaction, contrôles, relecture, révision ; Opus 5.5) et un prompt générique (Opus 5.5, effort moyen comme la rédaction de Boussole, un appel, la même matière brute).
- Juges : Sonnet 5.5 et Opus 5.5, effort bas, à l’aveugle, chaque paire jugée dans les deux ordres ; une story ne gagne que si les deux ordres la désignent, sinon égalité.
- Coût : 2,42 $ au ledger du worktree pour tout le chantier (plafond 3,00 $).

## Résultat : le choix d’ensemble

| Juge | Boussole gagne | Égalités | Le générique gagne | Taux de victoires de Boussole (IC 95 % de Wilson) | Test du signe (p, bilatéral) |
|---|---|---|---|---|---|
| Sonnet 5.5 | 4 | 0 | 0 | 100 % (51 % à 100 %) | 0,125 |
| Opus 5.5 | 3 | 0 | 1 | 75 % (30 % à 95 %) | 0,625 |

| Item | Sonnet 5.5 (AB / BA → retenu) | Opus 5.5 (AB / BA → retenu) |
|---|---|---|
| JAL-124 Mode hors-ligne de l'appli mobile | Boussole / Boussole → **Boussole** | Boussole / Boussole → **Boussole** |
| JAL-140 Moins de notifications : réglages par projet et résumé quotidien | Boussole / Boussole → **Boussole** | Boussole / Boussole → **Boussole** |
| JAL-145 Vue Charge : tenir compte des absences et des temps partiels | Boussole / Boussole → **Boussole** | générique / générique → **générique** |
| JAL-151 Appli Android : déconnexions à répétition | Boussole / Boussole → **Boussole** | Boussole / Boussole → **Boussole** |

## Par critère

Victoires de Boussole / égalités / victoires du générique, sur les items complets, ordres combinés.

| Critère | Sonnet 5.5 | Opus 5.5 |
|---|---|---|
| G1 fidélité aux preuves | 2 / 2 / 0 | 2 / 2 / 0 |
| G2 rien d’inventé | 3 / 0 / 1 | 3 / 1 / 0 |
| G3 critères testables | 1 / 2 / 1 | 2 / 1 / 1 |
| G4 INVEST | 2 / 1 / 1 | 3 / 0 / 1 |
| G5 estimation justifiée | 4 / 0 / 0 | 4 / 0 / 0 |
| G6 prête pour l’affinage | 3 / 0 / 1 | 3 / 0 / 1 |
| Choix d’ensemble | 4 / 0 / 0 | 3 / 0 / 1 |

## Fiabilité du jugement

- Sonnet 5.5 : les deux ordres donnent le même verdict sur 23 questions sur 28 (82 %) ; le reste est un effet de l’ordre de présentation, compté comme égalité.
- Opus 5.5 : les deux ordres donnent le même verdict sur 26 questions sur 28 (93 %) ; le reste est un effet de l’ordre de présentation, compté comme égalité.
- Accord entre les deux juges, ordres combinés : 75 % des 28 verdicts (kappa de Cohen 0,47) ; sur le choix d’ensemble : 3 items sur 4.

## Là où le générique gagne, et pourquoi

- JAL-140, Sonnet 5.5, G2 rien d’inventé : « A ajoute un scénario de lien Slack révoqué et des cas limites non issus des sources ; B reste dans les sources, ses valeurs (8 h) étant soumises à l'équipe. » ; « A ne s'appuie que sur les sources et soumet ses choix en questions ouvertes ; B fixe quatre types d'événements non sourcés, même soumis à question. »
- JAL-140, Sonnet 5.5, G6 prête pour l’affinage : « Le périmètre de B est plus clair, avec des règles de gestion numérotées et des questions utiles ; A mêle un écart de périmètre et des cas limites sans critères. » ; « A a des règles de gestion claires, des scénarios précis et cinq questions ouvertes pertinentes ; B est discutable aussi mais ses critères sont moins précis. »
- JAL-145, Sonnet 5.5, G3 critères testables : « B a des scénarios datés, chiffrés, un cas d'erreur et un refus de droits ; A a des « Et » multiples et un seuil de 30 s inventé. » ; « A donne des scénarios chiffrés avec dates et une seule action chacun ; B reste vague (« deux semaines », « 3 lignes ») et mêle plusieurs résultats. »
- JAL-145, Sonnet 5.5, G4 INVEST : « B livre une tranche indépendante (saisie) et négociable ; A mélange saisie et import dans 8 points, même découpée en 5+3 avec import dépendant. » ; « A isole une tranche de saisie indépendante, petite et testable ; B garde 8 points dont l'import, découpés ensuite en 5 + 3, ce qui est plus couplé. »
- JAL-145, Opus 5.5, G3 critères testables : « B donne des scénarios datés, chiffrés, avec erreurs et droits ; A a moins de cas, et son seuil de 30 s est non validé. » ; « A a des scénarios datés, chiffrés, avec erreurs et droits ; B laisse des cas limites hors Gherkin et un import aux formats indéfinis. »
- JAL-145, Opus 5.5, G4 INVEST : « B isole une tranche socle petite et testable ; A regroupe saisie et import à 8 points, découpage proposé mais story plus large. » ; « A isole un socle livrable seul de 8 points ; B regroupe saisie et import dans une story qu'il redécoupe ensuite lui-même. »
- JAL-145, Opus 5.5, G6 prête pour l’affinage : « B tranche droits, confidentialité, date d'effet et pose les bonnes questions (fériés, maladie, unité) ; A laisse ces règles en questions ouvertes. » ; « A a un périmètre net, des règles de droits et RGPD tranchées et des questions pertinentes ; B laisse ouverts droits et unité de base. »
- JAL-145, Opus 5.5, Choix d’ensemble : « B est plus précise et directement discutable, avec des critères solides sur le socle de calcul. Il faudra toutefois retirer l'affirmation non étayée sur les 13 points et rattacher l'estimation aux stories de référence. » ; « A propose une tranche socle claire, testable et adaptée à l'échéance d'Altimance, avec un découpage cohérent. B est mieux ancrée en estimation mais moins précise et plus large. »

## Ce que mesure le code, sur les deux bras

| Item | Bras | Scénarios | Lignes que l’éditeur de Boussole ne lit pas (tableaux, plans de scénario ; Cucumber les lit) | Branches cachées | Scénarios à plusieurs actions | Étapes vagues | Longueur (caractères) | Coût | Durée |
|---|---|---|---|---|---|---|---|---|---|
| JAL-124 | Boussole | 5 | 0 | 0 | 0 | 0 | 6990 | 0,41 $ | 95 s |
| JAL-124 | générique | 15 | 0 | 0 | 2 | 1 | 10455 | 0,11 $ | 50 s |
| JAL-140 | Boussole | 5 | 0 | 0 | 0 | 0 | 6204 | 0,38 $ | 104 s |
| JAL-140 | générique | 10 | 0 | 0 | 1 | 2 | 7772 | 0,08 $ | 35 s |
| JAL-145 | Boussole | 4 | 0 | 0 | 0 | 0 | 6085 | 0,36 $ | 89 s |
| JAL-145 | générique | 12 | 3 | 0 | 0 | 0 | 9752 | 0,11 $ | 48 s |
| JAL-151 | Boussole | 5 | 0 | 0 | 0 | 0 | 4689 | 0,29 $ | 67 s |
| JAL-151 | générique | 7 | 0 | 0 | 0 | 1 | 6472 | 0,06 $ | 30 s |

- Contrôles de Boussole sur la version finale : aucune erreur. Contrôles réussis par les brouillons : JAL-124 22/22, JAL-140 20/22, JAL-145 21/22, JAL-151 22/22.

## Coût

- Chaîne de Boussole : 1,45 $ pour 4 stories (0,36 $ l’une).
- Prompt générique : 0,37 $ (0,09 $ l’une).
- Juges : 0,61 $ pour 16 avis.

## Limites

- **Peu d’items** : n = 4. Avec 4 victoires sur 4 pour Sonnet, l’intervalle de Wilson va de 51 % à 100 %, et le test du signe donne p = 0,125 : une mesure, pas une preuve. Le budget (3 $) a fixé n, pas le résultat (la règle d’arrêt est au protocole).
- **Des juges de la même famille** que le rédacteur des deux bras (Claude), sans calibrage sur des avis humains. Les juges de modèles de langue préfèrent les réponses longues ; ici la réponse générique est la plus longue (8613 caractères en moyenne, contre 5992 pour la story de Boussole telle que le juge la lit), ce qui joue plutôt pour elle.
- **La grille connaît les règles de Boussole** (G3 reprend la règle ajoutée par ce chantier, G5 la comparaison aux travaux de l’équipe) ; le prompt générique ne les connaît pas. C’est la différence entre les deux outils, mais un juge qui note sur nos règles nous favorise.
- **Ce n’est pas un GPT personnalisé bien configuré** (backlog, stories de référence et vélocité chargés en connaissance) : la comparaison mesure Boussole contre un assistant généraliste nourri de la même matière brute.
- **Entrées de l’oracle**, pas celles du bloc Comprendre : citation clé = première phrase du retour.
- **Écart au protocole** : coquilles du rendu de Boussole pour le juge sur le premier item, corrigées ensuite (voir le protocole) ; elles ne pouvaient jouer que contre Boussole.
