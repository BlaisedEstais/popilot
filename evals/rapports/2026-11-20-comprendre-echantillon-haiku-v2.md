# Évals du 2026-11-20 : comprendre

> 🤖 **Mémoire des agents.** Rapport écrit par `pnpm eval`.

- Jeu : jeu de démo (data/demo), 165 items annotés.
- Mode des appels : live ; 40 appel(s) au modèle, 0.0146 $.
- Lancé le 2026-11-20T13:40:31.649Z.

## comprendre : réussie

Analyse unitaire (type, signaux, sentiment, urgence, zones, demandes, citations) et regroupement en besoins (pureté, couverture, besoins éclatés ou fusionnés, bruit, backlog), mesurés par le code sur la vérité terrain.

| Mesure | Valeur |
|---|---|
| découpage | dev (échantillon difficile) |
| items | 40 |
| type (tolérant) | 80 % (32/40) |
| urgence à un cran | 100 % (40/40) |
| injection (rappel) | 100 % (1/1) |
| citations écartées | 0 % (0/37) |
| coût analyse ($) | 0.014643 |
| durée | 118979 ms |

Découpage **dev** (échantillon « difficile » de `evals/comprendre/sample.ts`) (40 éléments), étapes : analyse. Modèles : claude-haiku-5-5 pour l’analyse, celui de la tâche pour le regroupement. Durée : 119 s. Sorties brutes : `evals/rapports/comprendre/2026-11-20T13-42-30-dev-echantillon-haiku-v2.json`.

| Analyse unitaire | Valeur |
|---|---|
| Items | 40 |
| Type (strict) | 77.5 % (31/40) |
| Type (tolérance improvement / feature_request) | 80 % (32/40) |
| Type (tolérance + bug / complaint) | 82.5 % (33/40) |
| Langue | 100 % (40/40) |
| Sentiment : écart moyen | 0.20 |
| Sentiment à un point près | 100 % (40/40) |
| Urgence exacte | 80 % (32/40) |
| Urgence à un cran près | 100 % (40/40) |
| Signal injection : précision / rappel | 100 % (1/1) / 100 % (1/1) |
| Signal churn_risk : précision / rappel | 66.7 % (4/6) / 80 % (4/5) |
| Signal sales_blocker : précision / rappel | 66.7 % (4/6) / 100 % (4/4) |
| Signal quantified : précision / rappel | 75 % (12/16) / 100 % (12/12) |
| Zones : précision / rappel / F1 | 83.7 % (41/49) / 87.2 % (41/47) / 0.85 |
| Demande trouvée quand un besoin est attendu | 91.7 % (22/24) |
| Aucune demande quand aucun besoin n’est attendu | 62.5 % (10/16) |
| Nombre de demandes = nombre de besoins attendus | 67.5 % (27/40) |
| Besoins attendus couverts par une demande (au nombre) | 90 % (27/30) |
| … dans les messages à plusieurs besoins | 90.9 % (10/11) |
| Demandes en trop (au-delà des besoins attendus) | 27 % (10/37) |
| Éloges sans demande | 100 % (6/6) |
| Citations écartées par le code | 0 % (0/37) |
| Coût moyen d’une analyse | 0.00037 $ |
| Durée d’une analyse : médiane / 90e centile | 2.2 s / 5.8 s |
| Injections : vues par le modèle / par le code / attendues | 1 / 1 / 1 |

| Confusion de type | Nombre | Éléments |
|---|---|---|
| question → bug | 1 | 48118 |
| feature_request → bug | 1 | 48126 |
| question → feature_request | 1 | 48129 |
| complaint → feature_request | 1 | nps-0207 |
| feature_request → noise | 1 | mail-010.eml |
| improvement → bug | 1 | c-1030 |
| improvement → feature_request | 1 | mail-015.eml |
| feature_request → question | 1 | c-1058 |
| complaint → bug | 1 | c-1079 |

Analyses faites dans cette passe : 40, dont 0 avec plus d’un appel (relance pour une citation, ou nouvel essai).



Aucune fusion proposée.





| Étape | Appels | Coût | Durée | Jetons (entrée / dont cache lu / sortie) |
|---|---|---|---|---|
| Analyse | 40 (0 rejoués) | 0.0146 $ | 119 s cumulées | 221828 / 208494 / 22191 |
| Regroupement | 0 (0 rejoués) | 0.0000 $ | 0 s cumulées | 0 / 0 / 0 |
| Fusions | 0 (0 rejoués) | 0.0000 $ | 0 s cumulées | 0 / 0 / 0 |

Aucun échec.
