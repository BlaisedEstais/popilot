# Évals du 2026-11-20 : comprendre

> 🤖 **Mémoire des agents.** Rapport écrit par `pnpm eval`.

- Jeu : jeu de démo (data/demo), 165 items annotés.
- Mode des appels : live ; 40 appel(s) au modèle, 0.0174 $.
- Lancé le 2026-11-20T13:53:43.212Z.

## comprendre : réussie

Analyse unitaire (type, signaux, sentiment, urgence, zones, demandes, citations) et regroupement en besoins (pureté, couverture, besoins éclatés ou fusionnés, bruit, backlog), mesurés par le code sur la vérité terrain.

| Mesure | Valeur |
|---|---|
| découpage | dev (échantillon difficile) |
| items | 40 |
| type (tolérant) | 77.5 % (31/40) |
| urgence à un cran | 100 % (40/40) |
| injection (rappel) | 100 % (1/1) |
| citations écartées | 0 % (0/36) |
| coût analyse ($) | 0.017396 |
| durée | 140988 ms |

Découpage **dev** (échantillon « difficile » de `evals/comprendre/sample.ts`) (40 éléments), étapes : analyse. Modèles : claude-haiku-5-5 pour l’analyse, celui de la tâche pour le regroupement. Durée : 141 s. Sorties brutes : `evals/rapports/comprendre/2026-11-20T13-56-04-dev-echantillon-haiku-v3b.json`.

| Analyse unitaire | Valeur |
|---|---|
| Items | 40 |
| Type (strict) | 75 % (30/40) |
| Type (tolérance improvement / feature_request) | 77.5 % (31/40) |
| Type (tolérance + bug / complaint) | 80 % (32/40) |
| Langue | 100 % (40/40) |
| Sentiment : écart moyen | 0.15 |
| Sentiment à un point près | 100 % (40/40) |
| Urgence exacte | 77.5 % (31/40) |
| Urgence à un cran près | 100 % (40/40) |
| Signal injection : précision / rappel | 100 % (1/1) / 100 % (1/1) |
| Signal churn_risk : précision / rappel | 100 % (5/5) / 100 % (5/5) |
| Signal sales_blocker : précision / rappel | 100 % (4/4) / 100 % (4/4) |
| Signal quantified : précision / rappel | 73.3 % (11/15) / 91.7 % (11/12) |
| Zones : précision / rappel / F1 | 78.4 % (40/51) / 85.1 % (40/47) / 0.82 |
| Demande trouvée quand un besoin est attendu | 91.7 % (22/24) |
| Aucune demande quand aucun besoin n’est attendu | 62.5 % (10/16) |
| Nombre de demandes = nombre de besoins attendus | 70 % (28/40) |
| Besoins attendus couverts par une demande (au nombre) | 90 % (27/30) |
| … dans les messages à plusieurs besoins | 90.9 % (10/11) |
| Demandes en trop (au-delà des besoins attendus) | 25 % (9/36) |
| Éloges sans demande | 100 % (6/6) |
| Citations écartées par le code | 0 % (0/36) |
| Coût moyen d’une analyse | 0.00043 $ |
| Durée d’une analyse : médiane / 90e centile | 3.5 s / 6.4 s |
| Injections : vues par le modèle / par le code / attendues | 1 / 1 / 1 |

| Confusion de type | Nombre | Éléments |
|---|---|---|
| question → bug | 1 | 48118 |
| feature_request → bug | 1 | 48126 |
| question → feature_request | 1 | 48129 |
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
| Analyse | 40 (0 rejoués) | 0.0174 $ | 141 s cumulées | 257068 / 242853 / 26781 |
| Regroupement | 0 (0 rejoués) | 0.0000 $ | 0 s cumulées | 0 / 0 / 0 |
| Fusions | 0 (0 rejoués) | 0.0000 $ | 0 s cumulées | 0 / 0 / 0 |

Aucun échec.
