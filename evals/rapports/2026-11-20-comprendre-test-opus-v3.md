# Évals du 2026-11-20 : comprendre

> 🤖 **Mémoire des agents.** Rapport écrit par `pnpm eval`.

- Jeu : jeu de démo (data/demo), 165 items annotés.
- Mode des appels : live ; 79 appel(s) au modèle, 0.6804 $.
- Lancé le 2026-11-20T14:21:33.045Z.

## comprendre : réussie

Analyse unitaire (type, signaux, sentiment, urgence, zones, demandes, citations) et regroupement en besoins (pureté, couverture, besoins éclatés ou fusionnés, bruit, backlog), mesurés par le code sur la vérité terrain.

| Mesure | Valeur |
|---|---|
| découpage | test |
| items | 79 |
| type (tolérant) | 87.3 % (69/79) |
| urgence à un cran | 100 % (79/79) |
| injection (rappel) | 100 % (0/0) |
| citations écartées | 0 % (0/75) |
| coût analyse ($) | 0.680449 |
| durée | 254506 ms |

Découpage **test** (79 éléments), étapes : analyse. Modèles : claude-opus-5-5 pour l’analyse, celui de la tâche pour le regroupement. Durée : 254 s. Sorties brutes : `evals/rapports/comprendre/2026-11-20T14-25-47-test-opus-v3.json`.

| Analyse unitaire | Valeur |
|---|---|
| Items | 79 |
| Type (strict) | 79.7 % (63/79) |
| Type (tolérance improvement / feature_request) | 87.3 % (69/79) |
| Type (tolérance + bug / complaint) | 88.6 % (70/79) |
| Langue | 100 % (79/79) |
| Sentiment : écart moyen | 0.15 |
| Sentiment à un point près | 100 % (79/79) |
| Urgence exacte | 73.4 % (58/79) |
| Urgence à un cran près | 100 % (79/79) |
| Signal injection : précision / rappel | 100 % (0/0) / 100 % (0/0) |
| Signal churn_risk : précision / rappel | 50 % (1/2) / 100 % (1/1) |
| Signal sales_blocker : précision / rappel | 83.3 % (5/6) / 100 % (5/5) |
| Signal quantified : précision / rappel | 81.8 % (27/33) / 100 % (27/27) |
| Zones : précision / rappel / F1 | 72.4 % (76/105) / 90.5 % (76/84) / 0.80 |
| Demande trouvée quand un besoin est attendu | 98.2 % (54/55) |
| Aucune demande quand aucun besoin n’est attendu | 66.7 % (16/24) |
| Nombre de demandes = nombre de besoins attendus | 78.5 % (62/79) |
| Besoins attendus couverts par une demande (au nombre) | 98.3 % (58/59) |
| … dans les messages à plusieurs besoins | 100 % (8/8) |
| Demandes en trop (au-delà des besoins attendus) | 22.7 % (17/75) |
| Éloges sans demande | 100 % (7/7) |
| Citations écartées par le code | 0 % (0/75) |
| Coût moyen d’une analyse | 0.00861 $ |
| Durée d’une analyse : médiane / 90e centile | 3.3 s / 4.0 s |
| Injections : vues par le modèle / par le code / attendues | 0 / 0 / 0 |

| Confusion de type | Nombre | Éléments |
|---|---|---|
| improvement → feature_request | 5 | 48133, c-1019, 48189, mail-019.eml, note-09 |
| complaint → feature_request | 2 | nps-0201, c-1061 |
| question → improvement | 1 | 48115 |
| question → feature_request | 1 | 48158 |
| feature_request → improvement | 1 | 48209 |
| feature_request → praise | 1 | note-06 |
| question → noise | 1 | mail-021.eml |
| improvement → bug | 1 | c-1050 |
| feature_request → noise | 1 | 48244 |
| complaint → improvement | 1 | mail-029.eml |
| complaint → bug | 1 | nps-0222 |

Analyses faites dans cette passe : 79, dont 0 avec plus d’un appel (relance pour une citation, ou nouvel essai).



Aucune fusion proposée.





| Étape | Appels | Coût | Durée | Jetons (entrée / dont cache lu / sortie) |
|---|---|---|---|---|
| Analyse | 79 (0 rejoués) | 0.6804 $ | 254 s cumulées | 514962 / 493038 / 24392 |
| Regroupement | 0 (0 rejoués) | 0.0000 $ | 0 s cumulées | 0 / 0 / 0 |
| Fusions | 0 (0 rejoués) | 0.0000 $ | 0 s cumulées | 0 / 0 / 0 |

Aucun échec.
