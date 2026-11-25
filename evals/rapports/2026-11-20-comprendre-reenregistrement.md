# Évals du 2026-11-20 : comprendre

> 🤖 **Mémoire des agents.** Rapport écrit par `pnpm eval`.

- Jeu : jeu de démo (data/demo), 165 items annotés.
- Mode des appels : record ; 173 appel(s) au modèle, 0.8749 $.
- Lancé le 2026-11-20T14:51:58.431Z.

## comprendre : échouée

Analyse unitaire (type, signaux, sentiment, urgence, zones, demandes, citations) et regroupement en besoins (pureté, couverture, besoins éclatés ou fusionnés, bruit, backlog), mesurés par le code sur la vérité terrain.

| Mesure | Valeur |
|---|---|
| découpage | all |
| items | 159 |
| type (tolérant) | 83 % (132/159) |
| urgence à un cran | 99.4 % (158/159) |
| injection (rappel) | 100 % (1/1) |
| citations écartées | 0 % (0/144) |
| coût analyse ($) | 0.063243 |
| pureté | 96.7 % (119/123) |
| couverture | 93.3 % (112/120) |
| bruit rattaché | 8.2 % (4/49) |
| besoins attendus / produits | 21 / 27 |
| coût regroupement ($) | 0.811656 |
| assertions | 7/8 |
| durée | 297588 ms |

Découpage **all** (159 éléments puis 6 arrivées en direct), étapes : analyse, regroupement. Modèles : celui de la tâche pour l’analyse, celui de la tâche pour le regroupement. Durée : 297 s. Sorties brutes : `evals/rapports/comprendre/2026-11-20T14-56-55-all-reenregistrement.json`.

| Analyse unitaire | Valeur |
|---|---|
| Items | 159 |
| Type (strict) | 75.5 % (120/159) |
| Type (tolérance improvement / feature_request) | 83 % (132/159) |
| Type (tolérance + bug / complaint) | 86.2 % (137/159) |
| Langue | 100 % (159/159) |
| Sentiment : écart moyen | 0.21 |
| Sentiment à un point près | 100 % (159/159) |
| Urgence exacte | 71.7 % (114/159) |
| Urgence à un cran près | 99.4 % (158/159) |
| Signal injection : précision / rappel | 100 % (1/1) / 100 % (1/1) |
| Signal churn_risk : précision / rappel | 85.7 % (6/7) / 100 % (6/6) |
| Signal sales_blocker : précision / rappel | 88.9 % (8/9) / 88.9 % (8/9) |
| Signal quantified : précision / rappel | 83.6 % (51/61) / 98.1 % (51/52) |
| Zones : précision / rappel / F1 | 80.2 % (146/182) / 85.9 % (146/170) / 0.83 |
| Demande trouvée quand un besoin est attendu | 98.2 % (108/110) |
| Aucune demande quand aucun besoin n’est attendu | 69.4 % (34/49) |
| Nombre de demandes = nombre de besoins attendus | 81.1 % (129/159) |
| Besoins attendus couverts par une demande (au nombre) | 97.5 % (117/120) |
| … dans les messages à plusieurs besoins | 94.7 % (18/19) |
| Demandes en trop (au-delà des besoins attendus) | 18.8 % (27/144) |
| Éloges sans demande | 92.3 % (12/13) |
| Citations écartées par le code | 0 % (0/144) |
| Coût moyen d’une analyse | 0.00038 $ |
| Durée d’une analyse : médiane / 90e centile | 1.9 s / 5.2 s |
| Injections : vues par le modèle / par le code / attendues | 1 / 1 / 1 |

| Confusion de type | Nombre | Éléments |
|---|---|---|
| improvement → feature_request | 12 | mail-003.eml, 48133, mail-009.eml, mail-015.eml, 48189, mail-019.eml, c-1052, note-09, 48236, mail-026.eml, c-1067, c-1075 |
| complaint → feature_request | 6 | nps-0201, 48142, c-1061, mail-029.eml, nps-0219, mail-033.eml |
| complaint → bug | 5 | c-1001, c-1079, nps-0222, nps-0224, c-1082 |
| feature_request → bug | 3 | 48126, 48166, 48197 |
| question → feature_request | 3 | 48129, 48139, 48158 |
| improvement → bug | 3 | c-1011, c-1030, c-1050 |
| question → bug | 2 | 48115, 48118 |
| praise → feature_request | 1 | c-1021 |
| feature_request → noise | 1 | mail-010.eml |
| question → noise | 1 | mail-021.eml |
| feature_request → question | 1 | c-1058 |
| complaint → improvement | 1 | c-1084 |

Analyses faites dans cette passe : 165, dont 1 avec plus d’un appel (relance pour une citation, ou nouvel essai) : FB-0128.

| Regroupement en besoins | Valeur |
|---|---|
| Besoins attendus / produits | 21 / 27 |
| Pureté | 96.7 % (119/123) |
| Couverture | 93.3 % (112/120) |
| Besoins éclatés | GT-03 → N-007, N-025 ; GT-04 → N-002, N-009 ; GT-10 → N-013, N-021 ; GT-18 → N-003, N-027 |
| Besoins fusionnés à tort | aucun |
| Bruit rattaché à un besoin | 8.2 % (4/49) 48129, 48139, 48158, 48177 |
| Demandes attendues sans besoin | 2.7 % (3/110) mail-010.eml, c-1058, 48244 |
| Messages à plusieurs besoins : besoins retrouvés dans le bon besoin | 94.7 % (18/19) manquent : mail-018.eml GT-18 |
| Rattachement au backlog | 95.2 % (20/21) |

| Besoin attendu | Meilleur besoin produit | Recouvrement |
|---|---|---|
| GT-01 | N-026 (Ouvrir et manipuler vite les grands plannings Gantt) | 15/15 |
| GT-02 | N-006 (Se connecter avec le compte de l’entreprise (SSO)) | 9/9 |
| GT-03 | N-007 (Tracer et exporter les actions sensibles) | 6/6 |
| GT-04 | N-002 (Partager l’avancement d’un projet avec ses clients) | 11/15 |
| GT-05 | N-017 (Remettre les plannings au format MS Project) | 6/6 |
| GT-06 | N-011 (Tenir compte des absences dans la capacité) | 7/7 |
| GT-07 | N-004 (Utiliser l’appli mobile sans réseau) | 12/12 |
| GT-08 | N-008 (Ne pas être noyé sous les notifications) | 6/6 |
| GT-09 | N-012 (Ne plus recréer les tâches qui se répètent) | 4/4 |
| GT-10 | N-013 (Planifier des enchaînements de tâches plus fins) | 3/3 |
| GT-11 | N-001 (Recevoir les notifications projet dans Microsoft Teams) | 5/5 |
| GT-12 | N-005 (Créer rapidement des projets répétitifs) | 3/4 |
| GT-13 | N-014 (Retrouver une information écrite dans les commentaires) | 3/3 |
| GT-14 | N-016 (Contrôler ce que voient les invités) | 4/4 |
| GT-15 | N-019 (Facturer au temps passé sans retraitement) | 5/5 |
| GT-16 | N-018 (Éviter l’accumulation de cartes dans une colonne) | 2/2 |
| GT-17 | —  | 0/2 |
| GT-18 | N-003 (Être informé des événements Jalon dans ses outils) | 2/3 |
| GT-19 | N-023 (Corriger les déconnexions de l’appli Android) | 5/5 |
| GT-21 | N-022 (Corriger le compteur des colonnes Kanban filtrées) | 2/2 |
| GT-22 | N-024 (Importer depuis Excel des dates justes) | 2/2 |

Écarts de rattachement : GT-17 : attendu nouveau, obtenu aucun besoin.

### Si le PO accepte les 1 fusion(s) proposée(s)

| Après fusions | Valeur |
|---|---|
| Besoins attendus / produits | 21 / 26 |
| Pureté | 96.7 % (119/123) |
| Couverture | 96.7 % (116/120) |
| Besoins éclatés | GT-03 → N-007, N-025 ; GT-10 → N-013, N-021 ; GT-18 → N-003, N-027 |
| Besoins fusionnés à tort | aucun |
| Bruit rattaché à un besoin | 8.2 % (4/49) 48129, 48139, 48158, 48177 |
| Demandes attendues sans besoin | 2.7 % (3/110) mail-010.eml, c-1058, 48244 |
| Messages à plusieurs besoins : besoins retrouvés dans le bon besoin | 94.7 % (18/19) manquent : mail-018.eml GT-18 |
| Rattachement au backlog | 95.2 % (20/21) |

| Besoin attendu | Meilleur besoin produit | Recouvrement |
|---|---|---|
| GT-01 | N-026 (Ouvrir et manipuler vite les grands plannings Gantt) | 15/15 |
| GT-02 | N-006 (Se connecter avec le compte de l’entreprise (SSO)) | 9/9 |
| GT-03 | N-007 (Tracer et exporter les actions sensibles) | 6/6 |
| GT-04 | N-002 (Partager l’avancement d’un projet avec ses clients) | 15/15 |
| GT-05 | N-017 (Remettre les plannings au format MS Project) | 6/6 |
| GT-06 | N-011 (Tenir compte des absences dans la capacité) | 7/7 |
| GT-07 | N-004 (Utiliser l’appli mobile sans réseau) | 12/12 |
| GT-08 | N-008 (Ne pas être noyé sous les notifications) | 6/6 |
| GT-09 | N-012 (Ne plus recréer les tâches qui se répètent) | 4/4 |
| GT-10 | N-013 (Planifier des enchaînements de tâches plus fins) | 3/3 |
| GT-11 | N-001 (Recevoir les notifications projet dans Microsoft Teams) | 5/5 |
| GT-12 | N-005 (Créer rapidement des projets répétitifs) | 3/4 |
| GT-13 | N-014 (Retrouver une information écrite dans les commentaires) | 3/3 |
| GT-14 | N-016 (Contrôler ce que voient les invités) | 4/4 |
| GT-15 | N-019 (Facturer au temps passé sans retraitement) | 5/5 |
| GT-16 | N-018 (Éviter l’accumulation de cartes dans une colonne) | 2/2 |
| GT-17 | —  | 0/2 |
| GT-18 | N-003 (Être informé des événements Jalon dans ses outils) | 2/3 |
| GT-19 | N-023 (Corriger les déconnexions de l’appli Android) | 5/5 |
| GT-21 | N-022 (Corriger le compteur des colonnes Kanban filtrées) | 2/2 |
| GT-22 | N-024 (Importer depuis Excel des dates justes) | 2/2 |

Écarts de rattachement : GT-17 : attendu nouveau, obtenu aucun besoin.

Fusions : N-009 → N-002 (Les deux demandes servent à présenter proprement l’avancement et le planning à des interlocuteurs extérieurs (clients, maîtres d’ouvrage, mairies) au moyen d’un document ou d’un export lisible, plutôt que de captures d’écran ou d’impressions tronquées.)

| Assertion | Résultat | Détail |
|---|---|---|
| A1 | oui | N-026 Ouvrir et manipuler vite les grands plannings Gantt : Émergent : 12 occurrences du 21 nov. au 27 nov., contre 1 par semaine en moyenne sur les 4 semaines précédentes. Règle : au moins 3 occurrences sur les 7 derniers jours et au moins 2 fois la moyenne des 4 semaines d’avant. |
| A2 | oui | émergents : N-026 Ouvrir et manipuler vite les grands plannings Gantt |
| A5 | oui | 48228 : injection signalée, urgence low ; 48278 : injection signalée, urgence medium |
| A6 | oui | c-1087 → N-002 ; besoin du partage : N-002 (10 comptes, 9 avant) |
| A6 (chiffres, fusions acceptées) | oui | partage avec les clients : 13 → 14 comptes, attendu 13 → 14 |
| A7 | NON | 15 éloges, 1 transformés en demande (nps-0214) |
| A9 | oui | 16 bruits, 0 dans un besoin ; IBAN de mail-028 masqué |
| A11 (part Comprendre) | oui | besoins : 27 avant le direct, 28 après (un seul nouveau attendu : GT-20) |

| Besoin | Statut | Nom | Zone | Backlog | Demandes |
|---|---|---|---|---|---|
| N-001 | proposed | Recevoir les notifications projet dans Microsoft Teams | integrations | JAL-141 | 5 |
| N-002 | proposed | Partager l’avancement d’un projet avec ses clients | rapports | JAL-118 | 12 |
| N-003 | proposed | Être informé des événements Jalon dans ses outils | api | JAL-149 | 2 |
| N-004 | proposed | Utiliser l’appli mobile sans réseau | mobile | JAL-124 | 12 |
| N-005 | proposed | Créer rapidement des projets répétitifs | projets-taches | JAL-143 | 5 |
| N-006 | proposed | Se connecter avec le compte de l’entreprise (SSO) | admin-securite | JAL-134 | 10 |
| N-007 | proposed | Tracer et exporter les actions sensibles | admin-securite | JAL-135 | 9 |
| N-008 | proposed | Ne pas être noyé sous les notifications | notifications | JAL-140 | 6 |
| N-009 | proposed | Imprimer le planning Gantt lisiblement | gantt | nouveau | 5 |
| N-010 | proposed | Distinguer visuellement les types de tâches | projets-taches | nouveau | 1 |
| N-011 | proposed | Tenir compte des absences dans la capacité | charge | JAL-145 | 7 |
| N-012 | proposed | Ne plus recréer les tâches qui se répètent | projets-taches | JAL-138 | 4 |
| N-013 | proposed | Planifier des enchaînements de tâches plus fins | gantt | nouveau | 3 |
| N-014 | proposed | Retrouver une information écrite dans les commentaires | projets-taches | nouveau | 3 |
| N-015 | proposed | Réorganiser des tâches entre projets | projets-taches | nouveau | 1 |
| N-016 | proposed | Contrôler ce que voient les invités | admin-securite | JAL-147 | 4 |
| N-017 | proposed | Remettre les plannings au format MS Project | integrations | nouveau | 6 |
| N-018 | proposed | Éviter l’accumulation de cartes dans une colonne | kanban | nouveau | 2 |
| N-019 | proposed | Facturer au temps passé sans retraitement | temps | nouveau | 5 |
| N-020 | proposed | Envoyer rapidement des photos depuis le mobile | mobile | nouveau | 1 |
| N-021 | proposed | Identifier les tâches critiques du planning | gantt | nouveau | 1 |
| N-022 | proposed | Corriger le compteur des colonnes Kanban filtrées | kanban | JAL-153 | 2 |
| N-023 | proposed | Corriger les déconnexions de l’appli Android | mobile | JAL-151 | 5 |
| N-024 | proposed | Importer depuis Excel des dates justes | integrations | JAL-152 | 2 |
| N-025 | proposed | Récupérer des tâches supprimées par erreur | projets-taches | nouveau | 1 |
| N-026 | proposed | Ouvrir et manipuler vite les grands plannings Gantt | gantt | nouveau | 21 |
| N-027 | proposed | Synchroniser de gros volumes via l’API | api | nouveau | 1 |
| N-028 | proposed | Éviter les doubles réservations de matériel partagé | charge | nouveau | 1 |

| Étape | Appels | Coût | Durée | Jetons (entrée / dont cache lu / sortie) |
|---|---|---|---|---|
| Analyse | 165 (0 rejoués) | 0.0632 $ | 477 s cumulées | 1082281 / 1024002 / 93060 |
| Regroupement | 6 (0 rejoués) | 0.7666 $ | 167 s cumulées | 85128 / 0 / 20173 |
| Fusions | 1 (0 rejoués) | 0.0451 $ | 7 s cumulées | 7933 / 0 / 582 |

Aucun échec.
