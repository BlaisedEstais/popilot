# Évals du 2026-11-18 : comprendre

> 🤖 **Mémoire des agents.** Rapport écrit par `pnpm eval`.

- Jeu : jeu de démo (data/demo), 165 items annotés.
- Mode des appels : replay ; 0 appel(s) au modèle, 0.0000 $.
- Lancé le 2026-11-18T23:40:05.698Z.

> Rapport régénéré sans appel (`EVAL_STAGES=mesure`) depuis le vidage `2026-11-18T23-22-09-test-v3.json`, avec la mesure finale. Passe d'origine : regroupement par Opus 5.5 ; analyse : 79 appels, 0.0286 $, 222 s cumulées ; regroupement : 3 appels, 0.4275 $, 111 s cumulées ; relecture : 1 appels, 0.0424 $, 8 s cumulées.

## comprendre : réussie

Analyse unitaire (type, signaux, sentiment, urgence, zones, demandes, citations) et regroupement en besoins (pureté, couverture, besoins éclatés ou fusionnés, bruit, backlog), mesurés par le code sur la vérité terrain.

| Mesure | Valeur |
|---|---|
| découpage | test |
| items | 79 |
| type (tolérant) | 79.7 % (63/79) |
| urgence à un cran | 100 % (79/79) |
| injection (rappel) | 100 % (0/0) |
| citations écartées | 0 % (0/74) |
| coût analyse ($) | 0 |
| pureté | 89.1 % (57/64) |
| couverture | 93.2 % (55/59) |
| bruit rattaché | 20.8 % (5/24) |
| besoins attendus / produits | 21 / 25 |
| coût regroupement ($) | 0 |
| durée | 2002 ms |

Découpage **test** (79 éléments), étapes : mesure. Modèles : celui de la tâche pour l’analyse, celui de la tâche pour le regroupement ; analyses reprises de evals/rapports/comprendre/2026-11-18T23-22-09-test-v3.json. Durée : 0 s. Sorties brutes : `evals/rapports/comprendre/2026-11-18T23-22-09-test-v3.json`.

| Analyse unitaire | Valeur |
|---|---|
| Items | 79 |
| Type (strict) | 73.4 % (58/79) |
| Type (tolérance improvement / feature_request) | 79.7 % (63/79) |
| Type (tolérance + bug / complaint) | 81 % (64/79) |
| Langue | 100 % (79/79) |
| Sentiment : écart moyen | 0.23 |
| Sentiment à un point près | 100 % (79/79) |
| Urgence exacte | 65.8 % (52/79) |
| Urgence à un cran près | 100 % (79/79) |
| Signal injection : précision / rappel | 100 % (0/0) / 100 % (0/0) |
| Signal churn_risk : précision / rappel | 33.3 % (1/3) / 100 % (1/1) |
| Signal sales_blocker : précision / rappel | 62.5 % (5/8) / 100 % (5/5) |
| Signal quantified : précision / rappel | 75 % (27/36) / 100 % (27/27) |
| Zones : précision / rappel / F1 | 79.8 % (71/89) / 84.5 % (71/84) / 0.82 |
| Demande trouvée quand un besoin est attendu | 96.4 % (53/55) |
| Aucune demande quand aucun besoin n’est attendu | 70.8 % (17/24) |
| Nombre de demandes = nombre de besoins attendus | 78.5 % (62/79) |
| Citations écartées par le code | 0 % (0/74) |
| Injections : vues par le modèle / par le code / attendues | 0 / 0 / 0 |

| Confusion de type | Nombre | Éléments |
|---|---|---|
| improvement → feature_request | 5 | 48133, mail-009.eml, 48189, mail-019.eml, note-09 |
| complaint → feature_request | 3 | nps-0201, c-1061, mail-029.eml |
| improvement → bug | 2 | c-1011, c-1052 |
| praise → improvement | 2 | c-1021, nps-0214 |
| feature_request → bug | 2 | 48197, c-1077 |
| question → bug | 1 | 48115 |
| question → feature_request | 1 | 48158 |
| feature_request → question | 1 | 48200 |
| question → noise | 1 | mail-021.eml |
| improvement → question | 1 | c-1050 |
| feature_request → noise | 1 | 48244 |
| complaint → bug | 1 | nps-0222 |

| Regroupement en besoins | Valeur |
|---|---|
| Besoins attendus / produits | 21 / 25 |
| Pureté | 89.1 % (57/64) |
| Couverture | 93.2 % (55/59) |
| Besoins éclatés | GT-03 → N-015, N-020, N-021 ; GT-10 → N-009, N-010 |
| Besoins fusionnés à tort | aucun |
| Bruit rattaché à un besoin | 20.8 % (5/24) 48115, 48158, 48177, 48216, nps-0214 |
| Demandes attendues sans besoin | 3.6 % (2/55) 48200, 48244 |
| Rattachement au backlog | 85.7 % (18/21) |

| Besoin attendu | Meilleur besoin produit | Recouvrement |
|---|---|---|
| GT-01 | N-025 (Ouvrir rapidement les gros plannings dans Gantt v2) | 7/7 |
| GT-02 | N-016 (Se connecter avec le compte de l’entreprise) | 3/4 |
| GT-03 | N-015 (Auditer les accès et les connexions) | 2/3 |
| GT-04 | N-001 (Tenir ses clients informés de l’avancement) | 8/8 |
| GT-05 | N-012 (Remettre ses plannings au format MS Project) | 3/3 |
| GT-06 | N-008 (Tenir compte des absences dans la capacité) | 3/3 |
| GT-07 | N-007 (Utiliser l’appli mobile sans réseau) | 7/7 |
| GT-08 | N-013 (Ne plus être submergé de notifications) | 3/3 |
| GT-09 | N-004 (Ne pas recréer les tâches qui reviennent périodiquement) | 1/1 |
| GT-10 | N-009 (Modéliser les enchaînements de tâches en parallèle) | 2/2 |
| GT-11 | N-018 (Recevoir les notifications de projet dans Teams) | 2/2 |
| GT-12 | N-003 (Démarrer un projet à partir d’un projet type) | 2/2 |
| GT-13 | N-011 (Retrouver une information écrite dans un commentaire) | 2/2 |
| GT-14 | N-024 (Contrôler ce que voient les invités) | 2/2 |
| GT-15 | N-017 (Facturer au temps passé sans retraitement) | 2/2 |
| GT-16 | N-014 (Éviter l’engorgement des colonnes Kanban) | 1/1 |
| GT-17 | —  | 0/1 |
| GT-18 | N-002 (Réagir aux événements des tâches dans d’autres outils) | 1/1 |
| GT-19 | N-019 (Rester connecté sur l’appli Android) | 2/3 |
| GT-21 | N-014 (Éviter l’engorgement des colonnes Kanban) | 1/1 |
| GT-22 | N-022 (Importer les dates Excel sans inversion jour/mois) | 1/1 |

Écarts de rattachement : GT-15 : attendu nouveau, obtenu JAL-115 ; GT-17 : attendu nouveau, obtenu aucun besoin ; GT-21 : attendu JAL-153, obtenu nouveau.

### Si le PO accepte les 1 fusion(s) proposée(s)

| Après fusions | Valeur |
|---|---|
| Besoins attendus / produits | 21 / 24 |
| Pureté | 89.1 % (57/64) |
| Couverture | 94.9 % (56/59) |
| Besoins éclatés | GT-03 → N-015, N-021 ; GT-10 → N-009, N-010 |
| Besoins fusionnés à tort | aucun |
| Bruit rattaché à un besoin | 20.8 % (5/24) 48115, 48158, 48177, 48216, nps-0214 |
| Demandes attendues sans besoin | 3.6 % (2/55) 48200, 48244 |
| Rattachement au backlog | 85.7 % (18/21) |

| Besoin attendu | Meilleur besoin produit | Recouvrement |
|---|---|---|
| GT-01 | N-025 (Ouvrir rapidement les gros plannings dans Gantt v2) | 7/7 |
| GT-02 | N-016 (Se connecter avec le compte de l’entreprise) | 3/4 |
| GT-03 | N-015 (Auditer les accès et les connexions) | 3/3 |
| GT-04 | N-001 (Tenir ses clients informés de l’avancement) | 8/8 |
| GT-05 | N-012 (Remettre ses plannings au format MS Project) | 3/3 |
| GT-06 | N-008 (Tenir compte des absences dans la capacité) | 3/3 |
| GT-07 | N-007 (Utiliser l’appli mobile sans réseau) | 7/7 |
| GT-08 | N-013 (Ne plus être submergé de notifications) | 3/3 |
| GT-09 | N-004 (Ne pas recréer les tâches qui reviennent périodiquement) | 1/1 |
| GT-10 | N-009 (Modéliser les enchaînements de tâches en parallèle) | 2/2 |
| GT-11 | N-018 (Recevoir les notifications de projet dans Teams) | 2/2 |
| GT-12 | N-003 (Démarrer un projet à partir d’un projet type) | 2/2 |
| GT-13 | N-011 (Retrouver une information écrite dans un commentaire) | 2/2 |
| GT-14 | N-024 (Contrôler ce que voient les invités) | 2/2 |
| GT-15 | N-017 (Facturer au temps passé sans retraitement) | 2/2 |
| GT-16 | N-014 (Éviter l’engorgement des colonnes Kanban) | 1/1 |
| GT-17 | —  | 0/1 |
| GT-18 | N-002 (Réagir aux événements des tâches dans d’autres outils) | 1/1 |
| GT-19 | N-019 (Rester connecté sur l’appli Android) | 2/3 |
| GT-21 | N-014 (Éviter l’engorgement des colonnes Kanban) | 1/1 |
| GT-22 | N-022 (Importer les dates Excel sans inversion jour/mois) | 1/1 |

Écarts de rattachement : GT-15 : attendu nouveau, obtenu JAL-115 ; GT-17 : attendu nouveau, obtenu aucun besoin ; GT-21 : attendu JAL-153, obtenu nouveau.

Fusions : N-020 → N-015 (Les responsables doivent pouvoir retracer qui a fait quoi et quand dans Jalon (connexions comme actions sur les tâches) pour en rendre compte, d'ailleurs sous le même ticket JAL-135.)



| Besoin | Statut | Nom | Zone | Backlog | Demandes |
|---|---|---|---|---|---|
| N-001 | proposed | Tenir ses clients informés de l’avancement | rapports | JAL-118 | 8 |
| N-002 | proposed | Réagir aux événements des tâches dans d’autres outils | api | JAL-149 | 1 |
| N-003 | proposed | Démarrer un projet à partir d’un projet type | projets-taches | JAL-143 | 3 |
| N-004 | proposed | Ne pas recréer les tâches qui reviennent périodiquement | projets-taches | JAL-138 | 1 |
| N-005 | proposed | Joindre des fichiers volumineux aux tâches | projets-taches | nouveau | 1 |
| N-006 | proposed | Envoyer rapidement des photos depuis le mobile | mobile | nouveau | 2 |
| N-007 | proposed | Utiliser l’appli mobile sans réseau | mobile | JAL-124 | 9 |
| N-008 | proposed | Tenir compte des absences dans la capacité | charge | JAL-145 | 4 |
| N-009 | proposed | Modéliser les enchaînements de tâches en parallèle | gantt | nouveau | 2 |
| N-010 | proposed | Identifier les tâches déterminantes du planning | gantt | nouveau | 1 |
| N-011 | proposed | Retrouver une information écrite dans un commentaire | projets-taches | nouveau | 2 |
| N-012 | proposed | Remettre ses plannings au format MS Project | integrations | nouveau | 3 |
| N-013 | proposed | Ne plus être submergé de notifications | notifications | JAL-140 | 4 |
| N-014 | proposed | Éviter l’engorgement des colonnes Kanban | kanban | nouveau | 2 |
| N-015 | proposed | Auditer les accès et les connexions | admin-securite | JAL-135 | 3 |
| N-016 | proposed | Se connecter avec le compte de l’entreprise | admin-securite | JAL-134 | 4 |
| N-017 | proposed | Facturer au temps passé sans retraitement | temps | JAL-115 | 2 |
| N-018 | proposed | Recevoir les notifications de projet dans Teams | integrations | JAL-141 | 2 |
| N-019 | proposed | Rester connecté sur l’appli Android | mobile | JAL-151 | 2 |
| N-020 | proposed | Savoir qui a supprimé ou modifié des tâches | admin-securite | JAL-135 | 1 |
| N-021 | proposed | Récupérer des tâches supprimées par erreur | projets-taches | nouveau | 1 |
| N-022 | proposed | Importer les dates Excel sans inversion jour/mois | integrations | JAL-152 | 1 |
| N-023 | proposed | Ouvrir les exports CSV correctement dans Excel | integrations | nouveau | 1 |
| N-024 | proposed | Contrôler ce que voient les invités | admin-securite | JAL-147 | 2 |
| N-025 | proposed | Ouvrir rapidement les gros plannings dans Gantt v2 | gantt | nouveau | 10 |

| Étape | Appels | Coût | Durée | Jetons (entrée / dont cache lu / sortie) |
|---|---|---|---|---|
| Analyse | 0 (0 rejoués) | 0.0000 $ | 0 s cumulées | 0 / 0 / 0 |
| Regroupement | 0 (0 rejoués) | 0.0000 $ | 0 s cumulées | 0 / 0 / 0 |
| Fusions | 0 (0 rejoués) | 0.0000 $ | 0 s cumulées | 0 / 0 / 0 |

Aucun échec.
