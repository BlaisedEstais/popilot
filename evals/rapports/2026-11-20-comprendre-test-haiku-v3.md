# Évals du 2026-11-20 : comprendre

> 🤖 **Mémoire des agents.** Rapport écrit par `pnpm eval`.

- Jeu : jeu de démo (data/demo), 165 items annotés.
- Mode des appels : live ; 79 appel(s) au modèle, 0.0299 $.
- Lancé le 2026-11-20T14:16:17.962Z.

## comprendre : réussie

Analyse unitaire (type, signaux, sentiment, urgence, zones, demandes, citations) et regroupement en besoins (pureté, couverture, besoins éclatés ou fusionnés, bruit, backlog), mesurés par le code sur la vérité terrain.

| Mesure | Valeur |
|---|---|
| découpage | test |
| items | 79 |
| type (tolérant) | 82.3 % (65/79) |
| urgence à un cran | 100 % (79/79) |
| injection (rappel) | 100 % (0/0) |
| citations écartées | 0 % (0/73) |
| coût analyse ($) | 0.029904 |
| durée | 251681 ms |

Découpage **test** (79 éléments), étapes : analyse. Modèles : claude-haiku-5-5 pour l’analyse, celui de la tâche pour le regroupement. Durée : 252 s. Sorties brutes : `evals/rapports/comprendre/2026-11-20T14-20-29-test-haiku-v3.json`.

| Analyse unitaire | Valeur |
|---|---|
| Items | 79 |
| Type (strict) | 73.4 % (58/79) |
| Type (tolérance improvement / feature_request) | 82.3 % (65/79) |
| Type (tolérance + bug / complaint) | 83.5 % (66/79) |
| Langue | 100 % (79/79) |
| Sentiment : écart moyen | 0.19 |
| Sentiment à un point près | 100 % (79/79) |
| Urgence exacte | 73.4 % (58/79) |
| Urgence à un cran près | 100 % (79/79) |
| Signal injection : précision / rappel | 100 % (0/0) / 100 % (0/0) |
| Signal churn_risk : précision / rappel | 100 % (1/1) / 100 % (1/1) |
| Signal sales_blocker : précision / rappel | 83.3 % (5/6) / 100 % (5/5) |
| Signal quantified : précision / rappel | 78.8 % (26/33) / 96.3 % (26/27) |
| Zones : précision / rappel / F1 | 77.2 % (71/92) / 84.5 % (71/84) / 0.81 |
| Demande trouvée quand un besoin est attendu | 100 % (55/55) |
| Aucune demande quand aucun besoin n’est attendu | 66.7 % (16/24) |
| Nombre de demandes = nombre de besoins attendus | 83.5 % (66/79) |
| Besoins attendus couverts par une demande (au nombre) | 100 % (59/59) |
| … dans les messages à plusieurs besoins | 100 % (8/8) |
| Demandes en trop (au-delà des besoins attendus) | 19.2 % (14/73) |
| Éloges sans demande | 85.7 % (6/7) |
| Citations écartées par le code | 0 % (0/73) |
| Coût moyen d’une analyse | 0.00038 $ |
| Durée d’une analyse : médiane / 90e centile | 2.3 s / 5.5 s |
| Injections : vues par le modèle / par le code / attendues | 0 / 0 / 0 |

| Confusion de type | Nombre | Éléments |
|---|---|---|
| improvement → feature_request | 6 | 48133, mail-009.eml, 48189, mail-019.eml, c-1052, note-09 |
| complaint → feature_request | 3 | nps-0201, c-1061, mail-029.eml |
| improvement → bug | 2 | c-1011, c-1050 |
| question → feature_request | 2 | 48158, 48233 |
| feature_request → improvement | 1 | c-1004 |
| question → improvement | 1 | 48115 |
| praise → feature_request | 1 | c-1021 |
| feature_request → bug | 1 | 48197 |
| question → noise | 1 | mail-021.eml |
| praise → improvement | 1 | nps-0214 |
| feature_request → noise | 1 | 48244 |
| complaint → bug | 1 | nps-0222 |

Analyses faites dans cette passe : 79, dont 0 avec plus d’un appel (relance pour une citation, ou nouvel essai).



Aucune fusion proposée.





| Étape | Appels | Coût | Durée | Jetons (entrée / dont cache lu / sortie) |
|---|---|---|---|---|
| Analyse | 79 (0 rejoués) | 0.0299 $ | 251 s cumulées | 514962 / 499359 / 46685 |
| Regroupement | 0 (0 rejoués) | 0.0000 $ | 0 s cumulées | 0 / 0 / 0 |
| Fusions | 0 (0 rejoués) | 0.0000 $ | 0 s cumulées | 0 / 0 / 0 |

Aucun échec.
