# Évals du 2026-11-20 : comprendre

> 🤖 **Mémoire des agents.** Rapport écrit par `pnpm eval`.

- Jeu : jeu de démo (data/demo), 165 items annotés.
- Mode des appels : live ; 40 appel(s) au modèle, 0.1797 $.
- Lancé le 2026-11-20T13:42:40.493Z.

## comprendre : réussie

Analyse unitaire (type, signaux, sentiment, urgence, zones, demandes, citations) et regroupement en besoins (pureté, couverture, besoins éclatés ou fusionnés, bruit, backlog), mesurés par le code sur la vérité terrain.

| Mesure | Valeur |
|---|---|
| découpage | dev (échantillon difficile) |
| items | 40 |
| type (tolérant) | 77.5 % (31/40) |
| urgence à un cran | 100 % (40/40) |
| injection (rappel) | 100 % (1/1) |
| citations écartées | 0 % (0/40) |
| coût analyse ($) | 0.179746 |
| durée | 118197 ms |

Découpage **dev** (échantillon « difficile » de `evals/comprendre/sample.ts`) (40 éléments), étapes : analyse. Modèles : claude-sonnet-5-5 pour l’analyse, celui de la tâche pour le regroupement. Durée : 118 s. Sorties brutes : `evals/rapports/comprendre/2026-11-20T13-44-38-dev-echantillon-sonnet-v2.json`.

| Analyse unitaire | Valeur |
|---|---|
| Items | 40 |
| Type (strict) | 75 % (30/40) |
| Type (tolérance improvement / feature_request) | 77.5 % (31/40) |
| Type (tolérance + bug / complaint) | 80 % (32/40) |
| Langue | 100 % (40/40) |
| Sentiment : écart moyen | 0.23 |
| Sentiment à un point près | 100 % (40/40) |
| Urgence exacte | 72.5 % (29/40) |
| Urgence à un cran près | 100 % (40/40) |
| Signal injection : précision / rappel | 100 % (1/1) / 100 % (1/1) |
| Signal churn_risk : précision / rappel | 80 % (4/5) / 80 % (4/5) |
| Signal sales_blocker : précision / rappel | 50 % (4/8) / 100 % (4/4) |
| Signal quantified : précision / rappel | 85.7 % (12/14) / 100 % (12/12) |
| Zones : précision / rappel / F1 | 64.5 % (40/62) / 85.1 % (40/47) / 0.73 |
| Demande trouvée quand un besoin est attendu | 91.7 % (22/24) |
| Aucune demande quand aucun besoin n’est attendu | 62.5 % (10/16) |
| Nombre de demandes = nombre de besoins attendus | 67.5 % (27/40) |
| Besoins attendus couverts par une demande (au nombre) | 93.3 % (28/30) |
| … dans les messages à plusieurs besoins | 100 % (11/11) |
| Demandes en trop (au-delà des besoins attendus) | 30 % (12/40) |
| Éloges sans demande | 100 % (6/6) |
| Citations écartées par le code | 0 % (0/40) |
| Coût moyen d’une analyse | 0.00449 $ |
| Durée d’une analyse : médiane / 90e centile | 3.1 s / 3.7 s |
| Injections : vues par le modèle / par le code / attendues | 1 / 1 / 1 |

| Confusion de type | Nombre | Éléments |
|---|---|---|
| question → bug | 1 | 48118 |
| question → feature_request | 1 | 48129 |
| complaint → praise | 1 | nps-0202 |
| complaint → improvement | 1 | nps-0207 |
| feature_request → noise | 1 | mail-010.eml |
| improvement → bug | 1 | c-1030 |
| improvement → feature_request | 1 | mail-015.eml |
| feature_request → question | 1 | c-1058 |
| complaint → bug | 1 | c-1079 |
| complaint → feature_request | 1 | mail-033.eml |

Analyses faites dans cette passe : 40, dont 0 avec plus d’un appel (relance pour une citation, ou nouvel essai).



Aucune fusion proposée.





| Étape | Appels | Coût | Durée | Jetons (entrée / dont cache lu / sortie) |
|---|---|---|---|---|
| Analyse | 40 (0 rejoués) | 0.1797 $ | 118 s cumulées | 221828 / 208494 / 12954 |
| Regroupement | 0 (0 rejoués) | 0.0000 $ | 0 s cumulées | 0 / 0 / 0 |
| Fusions | 0 (0 rejoués) | 0.0000 $ | 0 s cumulées | 0 / 0 / 0 |

Aucun échec.
