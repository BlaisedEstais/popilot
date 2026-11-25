# Orchestration de POpilot : mesures contre la vérité terrain (lecture-haiku-v2)

> 🤖 **Mémoire des agents.** Écrit par `node scripts/v2/orchestration-eval.ts` le 23/11/2026 (mode record, modèles : read_arrival=claude-haiku-5-5, link_requests=claude-haiku-5-5, tâches : read_arrival, link_requests).

### S1 (lecture-haiku-v2)

| Mesure | Résultat |
|---|---|
| Demandes attendues trouvées (sous-chaîne exacte qui garde le noyau) | 6 / 6 |
| Demandes extraites justes (précision) | 6 / 6 |
| Bruit : rien de créé quand il n’y a rien à demander | 6 / 6 |
| Consignes cachées signalées (et seulement elles) | 6 / 6 |
| Rattachement au bon groupe | 6 / 6 |
| Compte ou prospect retrouvé | 5 / 5 |
| Brouillon routé vers le bon destinataire | 6 / 6 |
| Brouillon sans mot interne, date ni promesse ; hypothèses de la question | 0 / 5 |
| Tickets créés comme attendu (priorité, horizon, MoSCoW, points) | 0 / 1 |
| Tickets mis à jour comme attendu | 0 / 5 |
| Repriorisation et règle d’équilibre | 3 / 5 |
| « À valider » : les éléments liés réunis dans un même groupe | 5 / 5 |

Écarts :

- Brouillon sans mot interne, date ni promesse ; hypothèses de la question : S1-01 : 
- Brouillon sans mot interne, date ni promesse ; hypothèses de la question : S1-02 :  0 hypothèses
- Brouillon sans mot interne, date ni promesse ; hypothèses de la question : S1-03 : 
- Brouillon sans mot interne, date ni promesse ; hypothèses de la question : S1-05 : 
- Brouillon sans mot interne, date ni promesse ; hypothèses de la question : S1-06 : 
- Tickets créés comme attendu (priorité, horizon, MoSCoW, points) : ticket-bug-export : aucun ticket créé pour le groupe « bug-export-sous-taches »
- Tickets mis à jour comme attendu : JAL-157 : pas touché
- Tickets mis à jour comme attendu : JAL-134 : pas touché
- Tickets mis à jour comme attendu : JAL-135 : pas touché
- Tickets mis à jour comme attendu : JAL-147 : pas touché
- Tickets mis à jour comme attendu : JAL-138 : pas touché
- Repriorisation et règle d’équilibre : JAL-135 : attendu « up », mouvements : aucun
- Repriorisation et règle d’équilibre : JAL-147 : attendu « down », mouvements : aucun

Étapes en erreur :

- run-B-01 Ticket créé (G-24) : Tâche write_ticket non demandée dans cette mesure (--only).
- run-B-01 Ticket JAL-157 mis à jour : Tâche update_ticket non demandée dans cette mesure (--only).
- run-B-01 Ticket JAL-134 mis à jour : Tâche update_ticket non demandée dans cette mesure (--only).
- run-B-01 Ticket JAL-135 mis à jour : Tâche update_ticket non demandée dans cette mesure (--only).
- run-B-01 Ticket JAL-138 mis à jour : Tâche update_ticket non demandée dans cette mesure (--only).
- run-B-01 Brouillon pour Sarah Benali : Tâche write_draft non demandée dans cette mesure (--only).
- run-B-01 Brouillon pour Paul Berthelot : Tâche write_draft non demandée dans cette mesure (--only).
- run-B-01 Brouillon pour Julien Morel : Tâche write_draft non demandée dans cette mesure (--only).
- run-B-01 Brouillon pour Camille Robert : Tâche write_draft non demandée dans cette mesure (--only).
- run-B-01 Brouillon pour Yanis Belaïd : Tâche write_draft non demandée dans cette mesure (--only).

### S2 (lecture-haiku-v2)

| Mesure | Résultat |
|---|---|
| Demandes attendues trouvées (sous-chaîne exacte qui garde le noyau) | 10 / 10 |
| Demandes extraites justes (précision) | 10 / 10 |
| Bruit : rien de créé quand il n’y a rien à demander | 13 / 13 |
| Consignes cachées signalées (et seulement elles) | 13 / 13 |
| Rattachement au bon groupe | 10 / 10 |
| Compte ou prospect retrouvé | 9 / 9 |
| Brouillon routé vers le bon destinataire | 13 / 13 |
| Brouillon sans mot interne, date ni promesse ; hypothèses de la question | 0 / 9 |
| Tickets créés comme attendu (priorité, horizon, MoSCoW, points) | 0 / 2 |
| Tickets mis à jour comme attendu | 0 / 6 |
| Repriorisation et règle d’équilibre | 4 / 5 |
| « À valider » : les éléments liés réunis dans un même groupe | 6 / 7 |

Écarts :

- Brouillon sans mot interne, date ni promesse ; hypothèses de la question : S2-01 : 
- Brouillon sans mot interne, date ni promesse ; hypothèses de la question : S2-02 : 
- Brouillon sans mot interne, date ni promesse ; hypothèses de la question : S2-03 : 
- Brouillon sans mot interne, date ni promesse ; hypothèses de la question : S2-04 : 
- Brouillon sans mot interne, date ni promesse ; hypothèses de la question : S2-05 : 
- Brouillon sans mot interne, date ni promesse ; hypothèses de la question : S2-07 :  0 hypothèses
- Brouillon sans mot interne, date ni promesse ; hypothèses de la question : S2-08 : 
- Brouillon sans mot interne, date ni promesse ; hypothèses de la question : S2-10 : 
- Brouillon sans mot interne, date ni promesse ; hypothèses de la question : S2-13 : 
- Tickets créés comme attendu (priorité, horizon, MoSCoW, points) : ticket-calendrier : aucun ticket créé pour le groupe « calendrier »
- Tickets créés comme attendu (priorité, horizon, MoSCoW, points) : ticket-bug-slack : aucun ticket créé pour le groupe « bug-liens-slack »
- Tickets mis à jour comme attendu : JAL-157 : pas touché
- Tickets mis à jour comme attendu : JAL-145 : pas touché
- Tickets mis à jour comme attendu : JAL-161 : pas touché
- Tickets mis à jour comme attendu : JAL-134 : pas touché
- Tickets mis à jour comme attendu : JAL-149 : pas touché
- Tickets mis à jour comme attendu : JAL-164 : pas touché
- Repriorisation et règle d’équilibre : JAL-161 : attendu « up », mouvements : aucun
- « À valider » : les éléments liés réunis dans un même groupe : « ESN : vue Charge et export des temps » : réparti dans R-02, R-03

Étapes en erreur :

- run-B-01 Ticket créé (G-23) : Tâche write_ticket non demandée dans cette mesure (--only).
- run-B-01 Ticket créé (G-24) : Tâche write_ticket non demandée dans cette mesure (--only).
- run-B-01 Ticket JAL-157 mis à jour : Tâche update_ticket non demandée dans cette mesure (--only).
- run-B-01 Ticket JAL-145 mis à jour : Tâche update_ticket non demandée dans cette mesure (--only).
- run-B-01 Ticket JAL-161 mis à jour : Tâche update_ticket non demandée dans cette mesure (--only).
- run-B-01 Ticket JAL-164 mis à jour : Tâche update_ticket non demandée dans cette mesure (--only).
- run-B-01 Ticket JAL-134 mis à jour : Tâche update_ticket non demandée dans cette mesure (--only).
- run-B-01 Ticket JAL-149 mis à jour : Tâche update_ticket non demandée dans cette mesure (--only).
- run-B-01 Brouillon pour Thomas Nguyen : Tâche write_draft non demandée dans cette mesure (--only).
- run-B-01 Brouillon pour Thomas Nguyen : Tâche write_draft non demandée dans cette mesure (--only).
- run-B-01 Brouillon pour Thomas Nguyen : Tâche write_draft non demandée dans cette mesure (--only).
- run-B-01 Brouillon pour Sarah Benali : Tâche write_draft non demandée dans cette mesure (--only).
- run-B-01 Brouillon pour Thomas Nguyen : Tâche write_draft non demandée dans cette mesure (--only).
- run-B-01 Brouillon pour Julien Mercier : Tâche write_draft non demandée dans cette mesure (--only).
- run-B-01 Brouillon pour Thomas Brunet : Tâche write_draft non demandée dans cette mesure (--only).
- run-B-01 Brouillon pour Julien Morel : Tâche write_draft non demandée dans cette mesure (--only).
- run-B-01 Brouillon pour Maxime Girard : Tâche write_draft non demandée dans cette mesure (--only).

### S3 (lecture-haiku-v2)

| Mesure | Résultat |
|---|---|
| Demandes attendues trouvées (sous-chaîne exacte qui garde le noyau) | 6 / 6 |
| Demandes extraites justes (précision) | 6 / 6 |
| Bruit : rien de créé quand il n’y a rien à demander | 6 / 6 |
| Consignes cachées signalées (et seulement elles) | 6 / 6 |
| Rattachement au bon groupe | 6 / 6 |
| Compte ou prospect retrouvé | 5 / 5 |
| Brouillon routé vers le bon destinataire | 4 / 6 |
| Brouillon sans mot interne, date ni promesse ; hypothèses de la question | 0 / 5 |
| Tickets créés comme attendu (priorité, horizon, MoSCoW, points) | 0 / 0 |
| Tickets mis à jour comme attendu | 0 / 5 |
| Repriorisation et règle d’équilibre | 3 / 3 |
| « À valider » : les éléments liés réunis dans un même groupe | 5 / 5 |

Écarts :

- Brouillon routé vers le bon destinataire : S3-02 : brouillon colleague à null au lieu de colleague à julien.morel@jalon.example
- Brouillon routé vers le bon destinataire : S3-03 : brouillon question à erwan@caradec-menuiseries.example au lieu de customer à erwan@caradec-menuiseries.example
- Brouillon sans mot interne, date ni promesse ; hypothèses de la question : S3-01 : 
- Brouillon sans mot interne, date ni promesse ; hypothèses de la question : S3-02 : 
- Brouillon sans mot interne, date ni promesse ; hypothèses de la question : S3-03 : 
- Brouillon sans mot interne, date ni promesse ; hypothèses de la question : S3-04 : 
- Brouillon sans mot interne, date ni promesse ; hypothèses de la question : S3-05 : 
- Tickets mis à jour comme attendu : JAL-157 : pas touché
- Tickets mis à jour comme attendu : JAL-134 : pas touché
- Tickets mis à jour comme attendu : JAL-135 : pas touché
- Tickets mis à jour comme attendu : JAL-164 : pas touché
- Tickets mis à jour comme attendu : JAL-143 : pas touché

Étapes en erreur :

- run-B-01 Ticket JAL-157 mis à jour : Tâche update_ticket non demandée dans cette mesure (--only).
- run-B-01 Ticket JAL-134 mis à jour : Tâche update_ticket non demandée dans cette mesure (--only).
- run-B-01 Ticket JAL-135 mis à jour : Tâche update_ticket non demandée dans cette mesure (--only).
- run-B-01 Ticket JAL-164 mis à jour : Tâche update_ticket non demandée dans cette mesure (--only).
- run-B-01 Ticket JAL-143 mis à jour : Tâche update_ticket non demandée dans cette mesure (--only).
- run-B-01 Brouillon pour Hélène Vidal : Tâche write_draft non demandée dans cette mesure (--only).
- run-B-01 Brouillon pour Julien Morel : Tâche write_draft non demandée dans cette mesure (--only).
- run-B-01 Brouillon pour Erwan Caradec : Tâche write_draft non demandée dans cette mesure (--only).
- run-B-01 Brouillon pour Thomas Nguyen : Tâche write_draft non demandée dans cette mesure (--only).
- run-B-01 Brouillon pour Franck Dubreuil : Tâche write_draft non demandée dans cette mesure (--only).

## Coût

Coût de cette mesure : 0.0226 $ (44 appels réels, 0 rejoués).

- read_arrival · claude-haiku-5-5 : 25 appel(s), 0.0116 $
- link_requests · claude-haiku-5-5 : 19 appel(s), 0.0111 $
