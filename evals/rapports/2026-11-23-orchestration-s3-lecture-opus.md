# Orchestration de POpilot : mesures contre la vérité terrain (s3-lecture-opus)

> 🤖 **Mémoire des agents.** Écrit par `node scripts/v2/orchestration-eval.ts` le 23/11/2026 (mode record, modèles : read_arrival=claude-opus-5-5, link_requests=claude-opus-5-5, tâches : read_arrival, link_requests).

### S3 (s3-lecture-opus)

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

Coût de cette mesure : 0.1821 $ (11 appels réels, 0 rejoués).

- read_arrival · claude-opus-5-5 : 6 appel(s), 0.0705 $
- link_requests · claude-opus-5-5 : 5 appel(s), 0.1116 $
