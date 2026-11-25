# Évals du 2026-11-20 : comprendre

> 🤖 **Mémoire des agents.** Rapport écrit par `pnpm eval`.

- Jeu : jeu de démo (data/demo), 165 items annotés.
- Mode des appels : live ; 80 appel(s) au modèle, 0.0297 $.
- Lancé le 2026-11-20T14:02:44.374Z.

## comprendre : réussie

Analyse unitaire (type, signaux, sentiment, urgence, zones, demandes, citations) et regroupement en besoins (pureté, couverture, besoins éclatés ou fusionnés, bruit, backlog), mesurés par le code sur la vérité terrain.

| Mesure | Valeur |
|---|---|
| découpage | dev |
| items | 80 |
| type (tolérant) | 82.5 % (66/80) |
| urgence à un cran | 97.5 % (78/80) |
| injection (rappel) | 100 % (1/1) |
| citations écartées | 0 % (0/68) |
| coût analyse ($) | 0.029705 |
| durée | 120287 ms |

Découpage **dev** (80 éléments), étapes : analyse. Modèles : claude-haiku-5-5 pour l’analyse, celui de la tâche pour le regroupement. Durée : 120 s. Sorties brutes : `evals/rapports/comprendre/2026-11-20T14-04-44-dev-haiku-v3d.json`.

| Analyse unitaire | Valeur |
|---|---|
| Items | 80 |
| Type (strict) | 75 % (60/80) |
| Type (tolérance improvement / feature_request) | 82.5 % (66/80) |
| Type (tolérance + bug / complaint) | 86.3 % (69/80) |
| Langue | 100 % (80/80) |
| Sentiment : écart moyen | 0.17 |
| Sentiment à un point près | 100 % (80/80) |
| Urgence exacte | 72.5 % (58/80) |
| Urgence à un cran près | 97.5 % (78/80) |
| Signal injection : précision / rappel | 100 % (1/1) / 100 % (1/1) |
| Signal churn_risk : précision / rappel | 100 % (5/5) / 100 % (5/5) |
| Signal sales_blocker : précision / rappel | 100 % (4/4) / 100 % (4/4) |
| Signal quantified : précision / rappel | 82.8 % (24/29) / 96 % (24/25) |
| Zones : précision / rappel / F1 | 80.6 % (75/93) / 87.2 % (75/86) / 0.84 |
| Demande trouvée quand un besoin est attendu | 96.4 % (53/55) |
| Aucune demande quand aucun besoin n’est attendu | 72 % (18/25) |
| Nombre de demandes = nombre de besoins attendus | 83.8 % (67/80) |
| Besoins attendus couverts par une demande (au nombre) | 95.1 % (58/61) |
| … dans les messages à plusieurs besoins | 90.9 % (10/11) |
| Demandes en trop (au-delà des besoins attendus) | 14.7 % (10/68) |
| Éloges sans demande | 100 % (6/6) |
| Citations écartées par le code | 0 % (0/68) |
| Coût moyen d’une analyse | 0.00037 $ |
| Durée d’une analyse : médiane / 90e centile | 2.3 s / 5.3 s |
| Injections : vues par le modèle / par le code / attendues | 1 / 1 / 1 |

| Confusion de type | Nombre | Éléments |
|---|---|---|
| improvement → feature_request | 6 | mail-003.eml, mail-015.eml, 48236, mail-026.eml, c-1067, c-1075 |
| complaint → bug | 3 | c-1001, nps-0224, c-1082 |
| complaint → feature_request | 3 | 48142, nps-0219, mail-033.eml |
| feature_request → bug | 2 | 48126, 48166 |
| question → feature_request | 2 | 48129, 48139 |
| question → bug | 1 | 48118 |
| feature_request → noise | 1 | mail-010.eml |
| improvement → bug | 1 | c-1030 |
| feature_request → question | 1 | c-1058 |

Analyses faites dans cette passe : 80, dont 0 avec plus d’un appel (relance pour une citation, ou nouvel essai).



Aucune fusion proposée.





| Étape | Appels | Coût | Durée | Jetons (entrée / dont cache lu / sortie) |
|---|---|---|---|---|
| Analyse | 80 (0 rejoués) | 0.0297 $ | 236 s cumulées | 520691 / 493038 / 43374 |
| Regroupement | 0 (0 rejoués) | 0.0000 $ | 0 s cumulées | 0 / 0 / 0 |
| Fusions | 0 (0 rejoués) | 0.0000 $ | 0 s cumulées | 0 / 0 / 0 |

Aucun échec.
