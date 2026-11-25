# Évals du 2026-11-20 : comprendre

> 🤖 **Mémoire des agents.** Rapport écrit par `pnpm eval`.

- Jeu : jeu de démo (data/demo), 165 items annotés.
- Mode des appels : live ; 80 appel(s) au modèle, 0.0290 $.
- Lancé le 2026-11-20T13:56:46.321Z.

## comprendre : réussie

Analyse unitaire (type, signaux, sentiment, urgence, zones, demandes, citations) et regroupement en besoins (pureté, couverture, besoins éclatés ou fusionnés, bruit, backlog), mesurés par le code sur la vérité terrain.

| Mesure | Valeur |
|---|---|
| découpage | dev |
| items | 80 |
| type (tolérant) | 80 % (64/80) |
| urgence à un cran | 98.8 % (79/80) |
| injection (rappel) | 100 % (1/1) |
| citations écartées | 0 % (0/71) |
| coût analyse ($) | 0.029037 |
| durée | 237633 ms |

Découpage **dev** (80 éléments), étapes : analyse. Modèles : claude-haiku-5-5 pour l’analyse, celui de la tâche pour le regroupement. Durée : 238 s. Sorties brutes : `evals/rapports/comprendre/2026-11-20T14-00-43-dev-haiku-v3c.json`.

| Analyse unitaire | Valeur |
|---|---|
| Items | 80 |
| Type (strict) | 72.5 % (58/80) |
| Type (tolérance improvement / feature_request) | 80 % (64/80) |
| Type (tolérance + bug / complaint) | 85 % (68/80) |
| Langue | 100 % (80/80) |
| Sentiment : écart moyen | 0.21 |
| Sentiment à un point près | 100 % (80/80) |
| Urgence exacte | 71.3 % (57/80) |
| Urgence à un cran près | 98.8 % (79/80) |
| Signal injection : précision / rappel | 100 % (1/1) / 100 % (1/1) |
| Signal churn_risk : précision / rappel | 100 % (5/5) / 100 % (5/5) |
| Signal sales_blocker : précision / rappel | 100 % (4/4) / 100 % (4/4) |
| Signal quantified : précision / rappel | 80 % (24/30) / 96 % (24/25) |
| Zones : précision / rappel / F1 | 77.1 % (74/96) / 86 % (74/86) / 0.81 |
| Demande trouvée quand un besoin est attendu | 94.5 % (52/55) |
| Aucune demande quand aucun besoin n’est attendu | 72 % (18/25) |
| Nombre de demandes = nombre de besoins attendus | 77.5 % (62/80) |
| Besoins attendus couverts par une demande (au nombre) | 93.4 % (57/61) |
| … dans les messages à plusieurs besoins | 90.9 % (10/11) |
| Demandes en trop (au-delà des besoins attendus) | 19.7 % (14/71) |
| Éloges sans demande | 100 % (6/6) |
| Citations écartées par le code | 0 % (0/71) |
| Coût moyen d’une analyse | 0.00036 $ |
| Durée d’une analyse : médiane / 90e centile | 2.3 s / 5.6 s |
| Injections : vues par le modèle / par le code / attendues | 1 / 1 / 1 |

| Confusion de type | Nombre | Éléments |
|---|---|---|
| improvement → feature_request | 5 | mail-003.eml, mail-015.eml, 48236, mail-026.eml, c-1075 |
| complaint → bug | 4 | c-1001, c-1079, nps-0224, c-1082 |
| complaint → feature_request | 4 | 48142, nps-0207, nps-0219, mail-033.eml |
| feature_request → bug | 2 | 48126, 48166 |
| question → feature_request | 2 | 48129, 48139 |
| question → bug | 1 | 48118 |
| feature_request → improvement | 1 | 48150 |
| feature_request → noise | 1 | mail-010.eml |
| improvement → bug | 1 | c-1030 |
| feature_request → question | 1 | c-1058 |

Analyses faites dans cette passe : 80, dont 0 avec plus d’un appel (relance pour une citation, ou nouvel essai).



Aucune fusion proposée.





| Étape | Appels | Coût | Durée | Jetons (entrée / dont cache lu / sortie) |
|---|---|---|---|---|
| Analyse | 80 (0 rejoués) | 0.0290 $ | 237 s cumulées | 517011 / 495725 / 43587 |
| Regroupement | 0 (0 rejoués) | 0.0000 $ | 0 s cumulées | 0 / 0 / 0 |
| Fusions | 0 (0 rejoués) | 0.0000 $ | 0 s cumulées | 0 / 0 / 0 |

Aucun échec.
