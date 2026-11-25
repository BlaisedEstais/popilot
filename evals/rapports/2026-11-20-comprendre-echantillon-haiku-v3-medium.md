# Évals du 2026-11-20 : comprendre

> 🤖 **Mémoire des agents.** Rapport écrit par `pnpm eval`.

- Jeu : jeu de démo (data/demo), 165 items annotés.
- Mode des appels : live ; 40 appel(s) au modèle, 0.0226 $.
- Lancé le 2026-11-20T14:09:43.609Z.

## comprendre : réussie

Analyse unitaire (type, signaux, sentiment, urgence, zones, demandes, citations) et regroupement en besoins (pureté, couverture, besoins éclatés ou fusionnés, bruit, backlog), mesurés par le code sur la vérité terrain.

| Mesure | Valeur |
|---|---|
| découpage | dev (échantillon difficile) |
| items | 40 |
| type (tolérant) | 80 % (32/40) |
| urgence à un cran | 100 % (40/40) |
| injection (rappel) | 100 % (1/1) |
| citations écartées | 0 % (0/34) |
| coût analyse ($) | 0.022552 |
| durée | 193848 ms |

Découpage **dev** (échantillon « difficile » de `evals/comprendre/sample.ts`) (40 éléments), étapes : analyse. Modèles : claude-haiku-5-5 (effort medium) pour l’analyse, celui de la tâche pour le regroupement. Durée : 194 s. Sorties brutes : `evals/rapports/comprendre/2026-11-20T14-12-57-dev-echantillon-haiku-v3-medium.json`.

| Analyse unitaire | Valeur |
|---|---|
| Items | 40 |
| Type (strict) | 77.5 % (31/40) |
| Type (tolérance improvement / feature_request) | 80 % (32/40) |
| Type (tolérance + bug / complaint) | 82.5 % (33/40) |
| Langue | 100 % (40/40) |
| Sentiment : écart moyen | 0.25 |
| Sentiment à un point près | 100 % (40/40) |
| Urgence exacte | 70 % (28/40) |
| Urgence à un cran près | 100 % (40/40) |
| Signal injection : précision / rappel | 100 % (1/1) / 100 % (1/1) |
| Signal churn_risk : précision / rappel | 83.3 % (5/6) / 100 % (5/5) |
| Signal sales_blocker : précision / rappel | 100 % (3/3) / 75 % (3/4) |
| Signal quantified : précision / rappel | 78.6 % (11/14) / 91.7 % (11/12) |
| Zones : précision / rappel / F1 | 78.8 % (41/52) / 87.2 % (41/47) / 0.83 |
| Demande trouvée quand un besoin est attendu | 91.7 % (22/24) |
| Aucune demande quand aucun besoin n’est attendu | 62.5 % (10/16) |
| Nombre de demandes = nombre de besoins attendus | 77.5 % (31/40) |
| Besoins attendus couverts par une demande (au nombre) | 90 % (27/30) |
| … dans les messages à plusieurs besoins | 90.9 % (10/11) |
| Demandes en trop (au-delà des besoins attendus) | 20.6 % (7/34) |
| Éloges sans demande | 100 % (6/6) |
| Citations écartées par le code | 0 % (0/34) |
| Coût moyen d’une analyse | 0.00056 $ |
| Durée d’une analyse : médiane / 90e centile | 4.7 s / 7.4 s |
| Injections : vues par le modèle / par le code / attendues | 1 / 1 / 1 |

| Confusion de type | Nombre | Éléments |
|---|---|---|
| question → bug | 1 | 48118 |
| feature_request → bug | 1 | 48126 |
| question → feature_request | 1 | 48129 |
| complaint → praise | 1 | nps-0202 |
| feature_request → noise | 1 | mail-010.eml |
| improvement → bug | 1 | c-1030 |
| improvement → feature_request | 1 | mail-015.eml |
| feature_request → question | 1 | c-1058 |
| complaint → bug | 1 | c-1079 |

Analyses faites dans cette passe : 40, dont 0 avec plus d’un appel (relance pour une citation, ou nouvel essai).



Aucune fusion proposée.





| Étape | Appels | Coût | Durée | Jetons (entrée / dont cache lu / sortie) |
|---|---|---|---|---|
| Analyse | 40 (0 rejoués) | 0.0226 $ | 193 s cumulées | 260828 / 246519 / 36996 |
| Regroupement | 0 (0 rejoués) | 0.0000 $ | 0 s cumulées | 0 / 0 / 0 |
| Fusions | 0 (0 rejoués) | 0.0000 $ | 0 s cumulées | 0 / 0 / 0 |

Aucun échec.
