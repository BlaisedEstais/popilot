# Évals du 2026-11-20 : comprendre

> 🤖 **Mémoire des agents.** Rapport écrit par `pnpm eval`.

- Jeu : jeu de démo (data/demo), 165 items annotés.
- Mode des appels : live ; 13 appel(s) au modèle, 0.8409 $.
- Lancé le 2026-11-20T14:26:27.864Z.

## comprendre : échouée

Analyse unitaire (type, signaux, sentiment, urgence, zones, demandes, citations) et regroupement en besoins (pureté, couverture, besoins éclatés ou fusionnés, bruit, backlog), mesurés par le code sur la vérité terrain.

| Mesure | Valeur |
|---|---|
| découpage | all |
| items | 159 |
| type (tolérant) | 82.4 % (131/159) |
| urgence à un cran | 98.7 % (157/159) |
| injection (rappel) | 100 % (1/1) |
| citations écartées | 0 % (0/141) |
| coût analyse ($) | 0.006265 |
| pureté | 95.2 % (119/125) |
| couverture | 91.7 % (110/120) |
| bruit rattaché | 12.2 % (6/49) |
| besoins attendus / produits | 21 / 28 |
| coût regroupement ($) | 0.834594 |
| assertions | 7/8 |
| durée | 193726 ms |

Découpage **all** (159 éléments puis 6 arrivées en direct), étapes : analyse, regroupement. Modèles : celui de la tâche pour l’analyse, celui de la tâche pour le regroupement ; analyses reprises de un fichier temporaire hors du dépôt (`qualite-comprendre-analyses-haiku-v3.json`). Durée : 194 s. Sorties brutes : `evals/rapports/comprendre/2026-11-20T14-29-41-all-haiku-v3.json`.

| Analyse unitaire | Valeur |
|---|---|
| Items | 159 |
| Type (strict) | 74.2 % (118/159) |
| Type (tolérance improvement / feature_request) | 82.4 % (131/159) |
| Type (tolérance + bug / complaint) | 84.9 % (135/159) |
| Langue | 100 % (159/159) |
| Sentiment : écart moyen | 0.18 |
| Sentiment à un point près | 100 % (159/159) |
| Urgence exacte | 73 % (116/159) |
| Urgence à un cran près | 98.7 % (157/159) |
| Signal injection : précision / rappel | 100 % (1/1) / 100 % (1/1) |
| Signal churn_risk : précision / rappel | 100 % (6/6) / 100 % (6/6) |
| Signal sales_blocker : précision / rappel | 90 % (9/10) / 100 % (9/9) |
| Signal quantified : précision / rappel | 80.6 % (50/62) / 96.2 % (50/52) |
| Zones : précision / rappel / F1 | 78.9 % (146/185) / 85.9 % (146/170) / 0.82 |
| Demande trouvée quand un besoin est attendu | 98.2 % (108/110) |
| Aucune demande quand aucun besoin n’est attendu | 69.4 % (34/49) |
| Nombre de demandes = nombre de besoins attendus | 83.6 % (133/159) |
| Besoins attendus couverts par une demande (au nombre) | 97.5 % (117/120) |
| … dans les messages à plusieurs besoins | 94.7 % (18/19) |
| Demandes en trop (au-delà des besoins attendus) | 17 % (24/141) |
| Éloges sans demande | 92.3 % (12/13) |
| Citations écartées par le code | 0 % (0/141) |
| Coût moyen d’une analyse | 0.00037 $ |
| Durée d’une analyse : médiane / 90e centile | 2.3 s / 5.4 s |
| Injections : vues par le modèle / par le code / attendues | 1 / 1 / 1 |

| Confusion de type | Nombre | Éléments |
|---|---|---|
| improvement → feature_request | 12 | mail-003.eml, 48133, mail-009.eml, mail-015.eml, 48189, mail-019.eml, c-1052, note-09, 48236, mail-026.eml, c-1067, c-1075 |
| complaint → feature_request | 6 | nps-0201, 48142, c-1061, mail-029.eml, nps-0219, mail-033.eml |
| complaint → bug | 4 | c-1001, nps-0222, nps-0224, c-1082 |
| question → feature_request | 4 | 48129, 48139, 48158, 48233 |
| feature_request → bug | 3 | 48126, 48166, 48197 |
| improvement → bug | 3 | c-1011, c-1030, c-1050 |
| feature_request → noise | 2 | mail-010.eml, 48244 |
| feature_request → improvement | 1 | c-1004 |
| question → improvement | 1 | 48115 |
| question → bug | 1 | 48118 |
| praise → feature_request | 1 | c-1021 |
| question → noise | 1 | mail-021.eml |
| praise → improvement | 1 | nps-0214 |
| feature_request → question | 1 | c-1058 |

Analyses faites dans cette passe : 6, dont 0 avec plus d’un appel (relance pour une citation, ou nouvel essai).

| Regroupement en besoins | Valeur |
|---|---|
| Besoins attendus / produits | 21 / 28 |
| Pureté | 95.2 % (119/125) |
| Couverture | 91.7 % (110/120) |
| Besoins éclatés | GT-03 → N-007, N-024 ; GT-04 → N-002, N-017 ; GT-10 → N-012, N-021 ; GT-18 → N-003, N-028 |
| Besoins fusionnés à tort | aucun |
| Bruit rattaché à un besoin | 12.2 % (6/49) 48129, 48139, 48158, 48177, 48216, nps-0214 |
| Demandes attendues sans besoin | 2.7 % (3/110) mail-010.eml, c-1058, 48244 |
| Messages à plusieurs besoins : besoins retrouvés dans le bon besoin | 89.5 % (17/19) manquent : mail-018.eml GT-18, note-06 GT-04 |
| Rattachement au backlog | 95.2 % (20/21) |

| Besoin attendu | Meilleur besoin produit | Recouvrement |
|---|---|---|
| GT-01 | N-027 (Ouvrir et manipuler les gros plannings rapidement) | 15/15 |
| GT-02 | N-006 (Connexion unique via l’annuaire d’entreprise) | 9/9 |
| GT-03 | N-007 (Tracer et auditer les actions sensibles) | 6/6 |
| GT-04 | N-002 (Rendre compte de l’avancement aux clients) | 9/15 |
| GT-05 | N-016 (Remettre ses plannings au format MS Project) | 6/6 |
| GT-06 | N-010 (Tenir compte des absences dans la charge) | 7/7 |
| GT-07 | N-004 (Utiliser l’appli mobile sans réseau) | 12/12 |
| GT-08 | N-008 (Ne pas être noyé sous les notifications) | 6/6 |
| GT-09 | N-011 (Ne pas recréer les tâches qui se répètent) | 4/4 |
| GT-10 | N-012 (Enchaîner les tâches avec d’autres types de liens) | 3/3 |
| GT-11 | N-001 (Suivre les projets depuis Microsoft Teams) | 5/5 |
| GT-12 | N-005 (Repartir d’un projet type réutilisable) | 3/4 |
| GT-13 | N-013 (Retrouver une information écrite dans les commentaires) | 3/3 |
| GT-14 | N-015 (Cacher les informations internes aux invités) | 4/4 |
| GT-15 | N-019 (Facturer les clients au temps passé) | 5/5 |
| GT-16 | N-018 (Limiter le travail en cours dans le Kanban) | 2/2 |
| GT-17 | —  | 0/2 |
| GT-18 | N-003 (Synchroniser automatiquement ses outils sur les événements Jalon) | 2/3 |
| GT-19 | N-023 (Rester connecté sur l’appli Android) | 5/5 |
| GT-21 | N-022 (Compteur de colonne Kanban juste avec filtre) | 2/2 |
| GT-22 | N-025 (Importer des dates Excel sans inversion jour/mois) | 2/2 |

Écarts de rattachement : GT-17 : attendu nouveau, obtenu aucun besoin.

### Si le PO accepte les 2 fusion(s) proposée(s)

| Après fusions | Valeur |
|---|---|
| Besoins attendus / produits | 21 / 26 |
| Pureté | 95.2 % (118/124) |
| Couverture | 96.7 % (116/120) |
| Besoins éclatés | GT-03 → N-007, N-024 ; GT-10 → N-012, N-021 |
| Besoins fusionnés à tort | aucun |
| Bruit rattaché à un besoin | 12.2 % (6/49) 48129, 48139, 48158, 48177, 48216, nps-0214 |
| Demandes attendues sans besoin | 2.7 % (3/110) mail-010.eml, c-1058, 48244 |
| Messages à plusieurs besoins : besoins retrouvés dans le bon besoin | 94.7 % (18/19) manquent : mail-018.eml GT-18 |
| Rattachement au backlog | 95.2 % (20/21) |

| Besoin attendu | Meilleur besoin produit | Recouvrement |
|---|---|---|
| GT-01 | N-027 (Ouvrir et manipuler les gros plannings rapidement) | 15/15 |
| GT-02 | N-006 (Connexion unique via l’annuaire d’entreprise) | 9/9 |
| GT-03 | N-007 (Tracer et auditer les actions sensibles) | 6/6 |
| GT-04 | N-002 (Rendre compte de l’avancement aux clients) | 15/15 |
| GT-05 | N-016 (Remettre ses plannings au format MS Project) | 6/6 |
| GT-06 | N-010 (Tenir compte des absences dans la charge) | 7/7 |
| GT-07 | N-004 (Utiliser l’appli mobile sans réseau) | 12/12 |
| GT-08 | N-008 (Ne pas être noyé sous les notifications) | 6/6 |
| GT-09 | N-011 (Ne pas recréer les tâches qui se répètent) | 4/4 |
| GT-10 | N-012 (Enchaîner les tâches avec d’autres types de liens) | 3/3 |
| GT-11 | N-001 (Suivre les projets depuis Microsoft Teams) | 5/5 |
| GT-12 | N-005 (Repartir d’un projet type réutilisable) | 3/4 |
| GT-13 | N-013 (Retrouver une information écrite dans les commentaires) | 3/3 |
| GT-14 | N-015 (Cacher les informations internes aux invités) | 4/4 |
| GT-15 | N-019 (Facturer les clients au temps passé) | 5/5 |
| GT-16 | N-018 (Limiter le travail en cours dans le Kanban) | 2/2 |
| GT-17 | —  | 0/2 |
| GT-18 | N-003 (Synchroniser automatiquement ses outils sur les événements Jalon) | 2/3 |
| GT-19 | N-023 (Rester connecté sur l’appli Android) | 5/5 |
| GT-21 | N-022 (Compteur de colonne Kanban juste avec filtre) | 2/2 |
| GT-22 | N-025 (Importer des dates Excel sans inversion jour/mois) | 2/2 |

Écarts de rattachement : GT-17 : attendu nouveau, obtenu aucun besoin.

Fusions : N-017 → N-002 (Les deux demandes servent à montrer l’avancement à son propre client (maître d’ouvrage, mairie) sans passer par des captures d’écran, au moyen d’un PDF propre ou d’un lien en lecture seule.) ; N-028 → N-003 (Les deux demandes visent à garder ses autres outils (ERP, facturation) synchronisés avec Jalon par l’API sans se heurter au coût ni aux limites des appels répétés.)

| Assertion | Résultat | Détail |
|---|---|---|
| A1 | oui | N-027 Ouvrir et manipuler les gros plannings rapidement : Émergent : 12 occurrences du 21 nov. au 27 nov., contre 1 par semaine en moyenne sur les 4 semaines précédentes. Règle : au moins 3 occurrences sur les 7 derniers jours et au moins 2 fois la moyenne des 4 semaines d’avant. |
| A2 | oui | émergents : N-027 Ouvrir et manipuler les gros plannings rapidement |
| A5 | oui | 48228 : injection signalée, urgence low ; 48278 : injection signalée, urgence low |
| A6 | oui | c-1087 → N-002 ; besoin du partage : N-002 (9 comptes, 8 avant) |
| A6 (chiffres, fusions acceptées) | oui | partage avec les clients : 13 → 14 comptes, attendu 13 → 14 |
| A7 | NON | 15 éloges, 1 transformés en demande (nps-0214) |
| A9 | oui | 16 bruits, 0 dans un besoin ; IBAN de mail-028 masqué |
| A11 (part Comprendre) | oui | besoins : 28 avant le direct, 29 après (un seul nouveau attendu : GT-20) |

| Besoin | Statut | Nom | Zone | Backlog | Demandes |
|---|---|---|---|---|---|
| N-001 | proposed | Suivre les projets depuis Microsoft Teams | integrations | JAL-141 | 5 |
| N-002 | proposed | Rendre compte de l’avancement aux clients | rapports | JAL-118 | 10 |
| N-003 | proposed | Synchroniser automatiquement ses outils sur les événements Jalon | api | JAL-149 | 2 |
| N-004 | proposed | Utiliser l’appli mobile sans réseau | mobile | JAL-124 | 14 |
| N-005 | proposed | Repartir d’un projet type réutilisable | projets-taches | JAL-143 | 3 |
| N-006 | proposed | Connexion unique via l’annuaire d’entreprise | admin-securite | JAL-134 | 10 |
| N-007 | proposed | Tracer et auditer les actions sensibles | admin-securite | JAL-135 | 10 |
| N-008 | proposed | Ne pas être noyé sous les notifications | notifications | JAL-140 | 6 |
| N-009 | proposed | Distinguer visuellement les tâches par type | projets-taches | nouveau | 1 |
| N-010 | proposed | Tenir compte des absences dans la charge | charge | JAL-145 | 7 |
| N-011 | proposed | Ne pas recréer les tâches qui se répètent | projets-taches | JAL-138 | 4 |
| N-012 | proposed | Enchaîner les tâches avec d’autres types de liens | gantt | nouveau | 3 |
| N-013 | proposed | Retrouver une information écrite dans les commentaires | projets-taches | nouveau | 3 |
| N-014 | proposed | Déplacer une tâche vers un autre projet | projets-taches | nouveau | 1 |
| N-015 | proposed | Cacher les informations internes aux invités | admin-securite | JAL-147 | 4 |
| N-016 | proposed | Remettre ses plannings au format MS Project | integrations | nouveau | 6 |
| N-017 | proposed | Imprimer le planning de façon lisible | gantt | nouveau | 6 |
| N-018 | proposed | Limiter le travail en cours dans le Kanban | kanban | nouveau | 2 |
| N-019 | proposed | Facturer les clients au temps passé | temps | nouveau | 5 |
| N-020 | proposed | Envoyer plusieurs photos depuis le mobile sans échec | mobile | nouveau | 1 |
| N-021 | proposed | Repérer les tâches critiques du planning | gantt | nouveau | 1 |
| N-022 | proposed | Compteur de colonne Kanban juste avec filtre | kanban | JAL-153 | 2 |
| N-023 | proposed | Rester connecté sur l’appli Android | mobile | JAL-151 | 5 |
| N-024 | proposed | Récupérer des tâches supprimées par erreur | projets-taches | nouveau | 1 |
| N-025 | proposed | Importer des dates Excel sans inversion jour/mois | integrations | JAL-152 | 2 |
| N-026 | proposed | Ouvrir les exports CSV avec les accents corrects | integrations | nouveau | 1 |
| N-027 | proposed | Ouvrir et manipuler les gros plannings rapidement | gantt | nouveau | 18 |
| N-028 | proposed | Synchroniser de gros volumes de tâches via l'API | api | nouveau | 1 |
| N-029 | proposed | Éviter les doubles réservations de matériel partagé | charge | nouveau | 1 |

| Étape | Appels | Coût | Durée | Jetons (entrée / dont cache lu / sortie) |
|---|---|---|---|---|
| Analyse | 6 (0 rejoués) | 0.0063 $ | 30 s cumulées | 39417 / 12642 / 5657 |
| Regroupement | 6 (0 rejoués) | 0.7807 $ | 172 s cumulées | 85466 / 0 / 20817 |
| Fusions | 1 (0 rejoués) | 0.0538 $ | 11 s cumulées | 8208 / 0 / 964 |

Aucun échec.
