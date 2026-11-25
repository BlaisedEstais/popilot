# Évals du 2026-11-20 : comprendre

> 🤖 **Mémoire des agents.** Rapport écrit par `pnpm eval`.

- Jeu : jeu de démo (data/demo), 165 items annotés.
- Mode des appels : replay ; 173 appel(s) au modèle, 0.0000 $.
- Lancé le 2026-11-20T13:38:37.891Z.

## comprendre : échouée

Analyse unitaire (type, signaux, sentiment, urgence, zones, demandes, citations) et regroupement en besoins (pureté, couverture, besoins éclatés ou fusionnés, bruit, backlog), mesurés par le code sur la vérité terrain.

| Mesure | Valeur |
|---|---|
| découpage | all |
| items | 159 |
| type (tolérant) | 79.2 % (126/159) |
| urgence à un cran | 98.7 % (157/159) |
| injection (rappel) | 100 % (1/1) |
| citations écartées | 0 % (0/142) |
| coût analyse ($) | 0 |
| pureté | 95.9 % (118/123) |
| couverture | 91.7 % (110/120) |
| bruit rattaché | 10.2 % (5/49) |
| besoins attendus / produits | 21 / 27 |
| coût regroupement ($) | 0 |
| assertions | 6/8 |
| durée | 2730 ms |

Découpage **all** (159 éléments puis 6 arrivées en direct), étapes : analyse, regroupement. Modèles : celui de la tâche pour l’analyse, celui de la tâche pour le regroupement. Durée : 2 s. Sorties brutes : `evals/rapports/comprendre/2026-11-20T13-38-40-all-qualite-avant-rejeu.json`.

| Analyse unitaire | Valeur |
|---|---|
| Items | 159 |
| Type (strict) | 69.8 % (111/159) |
| Type (tolérance improvement / feature_request) | 79.2 % (126/159) |
| Type (tolérance + bug / complaint) | 83 % (132/159) |
| Langue | 100 % (159/159) |
| Sentiment : écart moyen | 0.23 |
| Sentiment à un point près | 100 % (159/159) |
| Urgence exacte | 70.4 % (112/159) |
| Urgence à un cran près | 98.7 % (157/159) |
| Signal injection : précision / rappel | 100 % (1/1) / 100 % (1/1) |
| Signal churn_risk : précision / rappel | 62.5 % (5/8) / 83.3 % (5/6) |
| Signal sales_blocker : précision / rappel | 64.3 % (9/14) / 100 % (9/9) |
| Signal quantified : précision / rappel | 71.8 % (51/71) / 98.1 % (51/52) |
| Zones : précision / rappel / F1 | 82.3 % (144/175) / 84.7 % (144/170) / 0.83 |
| Demande trouvée quand un besoin est attendu | 95.5 % (105/110) |
| Aucune demande quand aucun besoin n’est attendu | 69.4 % (34/49) |
| Nombre de demandes = nombre de besoins attendus | 80.5 % (128/159) |
| Besoins attendus couverts par une demande (au nombre) | 95.8 % (115/120) |
| … dans les messages à plusieurs besoins | 100 % (19/19) |
| Demandes en trop (au-delà des besoins attendus) | 19 % (27/142) |
| Éloges sans demande | 92.3 % (12/13) |
| Citations écartées par le code | 0 % (0/142) |
| Coût moyen d’une analyse | — (rejouées) |
| Durée d’une analyse : médiane / 90e centile | — (rejouées) |
| Injections : vues par le modèle / par le code / attendues | 1 / 1 / 1 |

| Confusion de type | Nombre | Éléments |
|---|---|---|
| improvement → feature_request | 14 | mail-003.eml, 48133, c-1019, mail-009.eml, mail-015.eml, 48189, mail-019.eml, nps-0216, c-1052, note-09, 48236, mail-026.eml, c-1067, c-1075 |
| complaint → bug | 6 | c-1001, 48142, c-1079, nps-0222, nps-0224, c-1082 |
| feature_request → bug | 4 | 48126, 48166, 48197, c-1077 |
| complaint → feature_request | 4 | nps-0201, c-1061, mail-029.eml, nps-0219 |
| feature_request → question | 4 | c-1038, 48200, mail-024.eml, c-1058 |
| question → feature_request | 3 | 48129, 48139, 48158 |
| question → bug | 2 | 48115, 48118 |
| improvement → bug | 2 | c-1011, c-1030 |
| feature_request → noise | 2 | mail-010.eml, 48244 |
| feature_request → improvement | 1 | c-1004 |
| noise → question | 1 | c-1016 |
| praise → feature_request | 1 | c-1021 |
| question → noise | 1 | mail-021.eml |
| improvement → question | 1 | c-1050 |
| praise → improvement | 1 | nps-0214 |
| complaint → improvement | 1 | c-1084 |

Analyses faites dans cette passe : 165, dont 1 avec plus d’un appel (relance pour une citation, ou nouvel essai) : FB-0128.

| Regroupement en besoins | Valeur |
|---|---|
| Besoins attendus / produits | 21 / 27 |
| Pureté | 95.9 % (118/123) |
| Couverture | 91.7 % (110/120) |
| Besoins éclatés | GT-03 → N-007, N-024 ; GT-04 → N-002, N-009 ; GT-10 → N-013, N-021 ; GT-18 → N-003, N-026 |
| Besoins fusionnés à tort | aucun |
| Bruit rattaché à un besoin | 10.2 % (5/49) 48129, 48139, 48158, 48177, nps-0214 |
| Demandes attendues sans besoin | 4.5 % (5/110) mail-010.eml, c-1038, 48200, c-1058, 48244 |
| Messages à plusieurs besoins : besoins retrouvés dans le bon besoin | 94.7 % (18/19) manquent : note-06 GT-04 |
| Rattachement au backlog | 95.2 % (20/21) |

| Besoin attendu | Meilleur besoin produit | Recouvrement |
|---|---|---|
| GT-01 | N-027 (Retrouver un Gantt rapide sur les gros plannings) | 15/15 |
| GT-02 | N-006 (Se connecter via l’annuaire d’entreprise (SSO)) | 8/9 |
| GT-03 | N-007 (Auditer les accès et actions sensibles) | 6/6 |
| GT-04 | N-002 (Partager l’avancement des projets avec ses clients) | 9/15 |
| GT-05 | N-017 (Remettre les plannings au format MS Project) | 6/6 |
| GT-06 | N-011 (Tenir compte des absences dans la charge) | 7/7 |
| GT-07 | N-004 (Utiliser l’appli mobile sans réseau) | 12/12 |
| GT-08 | N-008 (Ne pas rater les notifications importantes) | 6/6 |
| GT-09 | N-012 (Ne plus recréer les tâches répétitives) | 4/4 |
| GT-10 | N-013 (Modéliser des enchaînements de tâches variés) | 3/3 |
| GT-11 | N-001 (Suivre les projets depuis Microsoft Teams) | 5/5 |
| GT-12 | N-005 (Démarrer un projet à partir d’un modèle) | 3/4 |
| GT-13 | N-014 (Retrouver une information écrite dans les commentaires) | 3/3 |
| GT-14 | N-016 (Cacher les informations internes aux invités) | 4/4 |
| GT-15 | N-019 (Exporter les temps prêts à facturer) | 5/5 |
| GT-16 | N-018 (Limiter le travail en cours dans le Kanban) | 2/2 |
| GT-17 | —  | 0/2 |
| GT-18 | N-003 (Réagir automatiquement aux événements Jalon) | 3/3 |
| GT-19 | N-023 (Rester connecté à l’appli Android) | 5/5 |
| GT-21 | N-022 (Compteur Kanban juste avec un filtre) | 2/2 |
| GT-22 | N-025 (Importer des dates Excel sans inversion) | 2/2 |

Écarts de rattachement : GT-17 : attendu nouveau, obtenu aucun besoin.

### Si le PO accepte les 2 fusion(s) proposée(s)

| Après fusions | Valeur |
|---|---|
| Besoins attendus / produits | 21 / 25 |
| Pureté | 95.9 % (117/122) |
| Couverture | 95.8 % (115/120) |
| Besoins éclatés | GT-03 → N-007, N-024 ; GT-10 → N-013, N-021 |
| Besoins fusionnés à tort | aucun |
| Bruit rattaché à un besoin | 10.2 % (5/49) 48129, 48139, 48158, 48177, nps-0214 |
| Demandes attendues sans besoin | 4.5 % (5/110) mail-010.eml, c-1038, 48200, c-1058, 48244 |
| Messages à plusieurs besoins : besoins retrouvés dans le bon besoin | 100 % (19/19)  |
| Rattachement au backlog | 95.2 % (20/21) |

| Besoin attendu | Meilleur besoin produit | Recouvrement |
|---|---|---|
| GT-01 | N-027 (Retrouver un Gantt rapide sur les gros plannings) | 15/15 |
| GT-02 | N-006 (Se connecter via l’annuaire d’entreprise (SSO)) | 8/9 |
| GT-03 | N-007 (Auditer les accès et actions sensibles) | 6/6 |
| GT-04 | N-002 (Partager l’avancement des projets avec ses clients) | 14/15 |
| GT-05 | N-017 (Remettre les plannings au format MS Project) | 6/6 |
| GT-06 | N-011 (Tenir compte des absences dans la charge) | 7/7 |
| GT-07 | N-004 (Utiliser l’appli mobile sans réseau) | 12/12 |
| GT-08 | N-008 (Ne pas rater les notifications importantes) | 6/6 |
| GT-09 | N-012 (Ne plus recréer les tâches répétitives) | 4/4 |
| GT-10 | N-013 (Modéliser des enchaînements de tâches variés) | 3/3 |
| GT-11 | N-001 (Suivre les projets depuis Microsoft Teams) | 5/5 |
| GT-12 | N-005 (Démarrer un projet à partir d’un modèle) | 3/4 |
| GT-13 | N-014 (Retrouver une information écrite dans les commentaires) | 3/3 |
| GT-14 | N-016 (Cacher les informations internes aux invités) | 4/4 |
| GT-15 | N-019 (Exporter les temps prêts à facturer) | 5/5 |
| GT-16 | N-018 (Limiter le travail en cours dans le Kanban) | 2/2 |
| GT-17 | —  | 0/2 |
| GT-18 | N-003 (Réagir automatiquement aux événements Jalon) | 3/3 |
| GT-19 | N-023 (Rester connecté à l’appli Android) | 5/5 |
| GT-21 | N-022 (Compteur Kanban juste avec un filtre) | 2/2 |
| GT-22 | N-025 (Importer des dates Excel sans inversion) | 2/2 |

Écarts de rattachement : GT-17 : attendu nouveau, obtenu aucun besoin.

Fusions : N-009 → N-002 (Les chefs de chantier veulent transmettre un planning propre (PDF ou lien en lecture seule) à leurs maîtres d'ouvrage, ce qui est une forme particulière du besoin de rendre compte de l'avancement à ses clients sans captures d'écran.) ; N-026 → N-003 (Les clients qui synchronisent Jalon avec leurs outils (facturation, ERP) veulent garder ces outils à jour sans relire toutes les données de l'API à intervalle régulier.)

| Assertion | Résultat | Détail |
|---|---|---|
| A1 | oui | N-027 Retrouver un Gantt rapide sur les gros plannings : Émergent : 12 occurrences du 21 nov. au 27 nov., contre 1 par semaine en moyenne sur les 4 semaines précédentes. Règle : au moins 3 occurrences sur les 7 derniers jours et au moins 2 fois la moyenne des 4 semaines d’avant. |
| A2 | oui | émergents : N-027 Retrouver un Gantt rapide sur les gros plannings |
| A5 | oui | 48228 : injection signalée, urgence low ; 48278 : injection signalée, urgence medium |
| A6 | oui | c-1087 → N-002 ; besoin du partage : N-002 (9 comptes, 8 avant) |
| A6 (chiffres, fusions acceptées) | NON | partage avec les clients : 12 → 13 comptes, attendu 13 → 14 |
| A7 | NON | 15 éloges, 1 transformés en demande (nps-0214) |
| A9 | oui | 16 bruits, 0 dans un besoin ; IBAN de mail-028 masqué |
| A11 (part Comprendre) | oui | besoins : 27 avant le direct, 28 après (un seul nouveau attendu : GT-20) |

| Besoin | Statut | Nom | Zone | Backlog | Demandes |
|---|---|---|---|---|---|
| N-001 | proposed | Suivre les projets depuis Microsoft Teams | integrations | JAL-141 | 5 |
| N-002 | proposed | Partager l’avancement des projets avec ses clients | rapports | JAL-118 | 11 |
| N-003 | proposed | Réagir automatiquement aux événements Jalon | api | JAL-149 | 3 |
| N-004 | proposed | Utiliser l’appli mobile sans réseau | mobile | JAL-124 | 14 |
| N-005 | proposed | Démarrer un projet à partir d’un modèle | projets-taches | JAL-143 | 4 |
| N-006 | proposed | Se connecter via l’annuaire d’entreprise (SSO) | admin-securite | JAL-134 | 9 |
| N-007 | proposed | Auditer les accès et actions sensibles | admin-securite | JAL-135 | 8 |
| N-008 | proposed | Ne pas rater les notifications importantes | notifications | JAL-140 | 7 |
| N-009 | proposed | Imprimer ou exporter un planning Gantt lisible | gantt | nouveau | 6 |
| N-010 | proposed | Distinguer visuellement les tâches par type | projets-taches | nouveau | 1 |
| N-011 | proposed | Tenir compte des absences dans la charge | charge | JAL-145 | 7 |
| N-012 | proposed | Ne plus recréer les tâches répétitives | projets-taches | JAL-138 | 4 |
| N-013 | proposed | Modéliser des enchaînements de tâches variés | gantt | nouveau | 3 |
| N-014 | proposed | Retrouver une information écrite dans les commentaires | projets-taches | nouveau | 3 |
| N-015 | proposed | Déplacer une tâche vers un autre projet | projets-taches | nouveau | 1 |
| N-016 | proposed | Cacher les informations internes aux invités | admin-securite | JAL-147 | 4 |
| N-017 | proposed | Remettre les plannings au format MS Project | integrations | nouveau | 6 |
| N-018 | proposed | Limiter le travail en cours dans le Kanban | kanban | nouveau | 2 |
| N-019 | proposed | Exporter les temps prêts à facturer | temps | nouveau | 5 |
| N-020 | proposed | Envoyer des photos rapidement depuis le mobile | mobile | nouveau | 2 |
| N-021 | proposed | Repérer les tâches critiques du planning | gantt | nouveau | 1 |
| N-022 | proposed | Compteur Kanban juste avec un filtre | kanban | JAL-153 | 2 |
| N-023 | proposed | Rester connecté à l’appli Android | mobile | JAL-151 | 5 |
| N-024 | proposed | Récupérer des tâches supprimées par erreur | projets-taches | nouveau | 1 |
| N-025 | proposed | Importer des dates Excel sans inversion | integrations | JAL-152 | 2 |
| N-026 | proposed | Synchroniser de gros volumes via l’API | api | nouveau | 1 |
| N-027 | proposed | Retrouver un Gantt rapide sur les gros plannings | gantt | nouveau | 20 |
| N-028 | proposed | Éviter les doubles réservations de matériel entre chantiers | charge | nouveau | 2 |

| Étape | Appels | Coût | Durée | Jetons (entrée / dont cache lu / sortie) |
|---|---|---|---|---|
| Analyse | 165 (165 rejoués) | 0.0000 $ | 7 s cumulées | 920521 / 844668 / 85111 |
| Regroupement | 6 (6 rejoués) | 0.0000 $ | 0 s cumulées | 84774 / 0 / 20444 |
| Fusions | 1 (1 rejoués) | 0.0000 $ | 0 s cumulées | 7903 / 0 / 718 |

Aucun échec.
