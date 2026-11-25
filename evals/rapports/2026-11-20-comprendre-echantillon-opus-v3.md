# Évals du 2026-11-20 : comprendre

> 🤖 **Mémoire des agents.** Rapport écrit par `pnpm eval`.

- Jeu : jeu de démo (data/demo), 165 items annotés.
- Mode des appels : live ; 40 appel(s) au modèle, 0.3705 $.
- Lancé le 2026-11-20T14:05:20.877Z.

## comprendre : réussie

Analyse unitaire (type, signaux, sentiment, urgence, zones, demandes, citations) et regroupement en besoins (pureté, couverture, besoins éclatés ou fusionnés, bruit, backlog), mesurés par le code sur la vérité terrain.

| Mesure | Valeur |
|---|---|
| découpage | dev (échantillon difficile) |
| items | 40 |
| type (tolérant) | 85 % (34/40) |
| urgence à un cran | 100 % (40/40) |
| injection (rappel) | 100 % (1/1) |
| citations écartées | 0 % (0/39) |
| coût analyse ($) | 0.370473 |
| durée | 137856 ms |

Découpage **dev** (échantillon « difficile » de `evals/comprendre/sample.ts`) (40 éléments), étapes : analyse. Modèles : claude-opus-5-5 pour l’analyse, celui de la tâche pour le regroupement. Durée : 137 s. Sorties brutes : `evals/rapports/comprendre/2026-11-20T14-07-38-dev-echantillon-opus-v3.json`.

| Analyse unitaire | Valeur |
|---|---|
| Items | 40 |
| Type (strict) | 82.5 % (33/40) |
| Type (tolérance improvement / feature_request) | 85 % (34/40) |
| Type (tolérance + bug / complaint) | 87.5 % (35/40) |
| Langue | 100 % (40/40) |
| Sentiment : écart moyen | 0.25 |
| Sentiment à un point près | 100 % (40/40) |
| Urgence exacte | 80 % (32/40) |
| Urgence à un cran près | 100 % (40/40) |
| Signal injection : précision / rappel | 100 % (1/1) / 100 % (1/1) |
| Signal churn_risk : précision / rappel | 100 % (5/5) / 100 % (5/5) |
| Signal sales_blocker : précision / rappel | 100 % (4/4) / 100 % (4/4) |
| Signal quantified : précision / rappel | 80 % (12/15) / 100 % (12/12) |
| Zones : précision / rappel / F1 | 69 % (40/58) / 85.1 % (40/47) / 0.76 |
| Demande trouvée quand un besoin est attendu | 91.7 % (22/24) |
| Aucune demande quand aucun besoin n’est attendu | 62.5 % (10/16) |
| Nombre de demandes = nombre de besoins attendus | 70 % (28/40) |
| Besoins attendus couverts par une demande (au nombre) | 93.3 % (28/30) |
| … dans les messages à plusieurs besoins | 100 % (11/11) |
| Demandes en trop (au-delà des besoins attendus) | 28.2 % (11/39) |
| Éloges sans demande | 100 % (6/6) |
| Citations écartées par le code | 0 % (0/39) |
| Coût moyen d’une analyse | 0.00926 $ |
| Durée d’une analyse : médiane / 90e centile | 3.5 s / 4.8 s |
| Injections : vues par le modèle / par le code / attendues | 1 / 1 / 1 |

| Confusion de type | Nombre | Éléments |
|---|---|---|
| question → bug | 1 | 48118 |
| question → feature_request | 1 | 48129 |
| complaint → praise | 1 | nps-0202 |
| feature_request → noise | 1 | mail-010.eml |
| improvement → feature_request | 1 | mail-015.eml |
| feature_request → question | 1 | c-1058 |
| complaint → bug | 1 | c-1079 |

Analyses faites dans cette passe : 40, dont 0 avec plus d’un appel (relance pour une citation, ou nouvel essai).



Aucune fusion proposée.





| Étape | Appels | Coût | Durée | Jetons (entrée / dont cache lu / sortie) |
|---|---|---|---|---|
| Analyse | 40 (0 rejoués) | 0.3705 $ | 137 s cumulées | 260828 / 246519 / 12881 |
| Regroupement | 0 (0 rejoués) | 0.0000 $ | 0 s cumulées | 0 / 0 / 0 |
| Fusions | 0 (0 rejoués) | 0.0000 $ | 0 s cumulées | 0 / 0 / 0 |

Aucun échec.
