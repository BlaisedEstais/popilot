# Orchestration de POpilot : mesures contre la vérité terrain (lot-sonnet)

> 🤖 **Mémoire des agents.** Écrit par `node scripts/v2/orchestration-eval.ts` le 23/11/2026 (mode record, modèles : write_ticket=claude-sonnet-5-5, update_ticket=claude-sonnet-5-5, reprioritize=claude-sonnet-5-5, write_draft=claude-sonnet-5-5).

### S1 (lot-sonnet)

| Mesure | Résultat |
|---|---|
| Demandes attendues trouvées (sous-chaîne exacte qui garde le noyau) | 6 / 6 |
| Demandes extraites justes (précision) | 6 / 6 |
| Bruit : rien de créé quand il n’y a rien à demander | 6 / 6 |
| Consignes cachées signalées (et seulement elles) | 6 / 6 |
| Rattachement au bon groupe | 6 / 6 |
| Compte ou prospect retrouvé | 5 / 5 |
| Brouillon routé vers le bon destinataire | 6 / 6 |
| Brouillon sans mot interne, date ni promesse ; hypothèses de la question | 5 / 5 |
| Tickets créés comme attendu (priorité, horizon, MoSCoW, points) | 2 / 2 |
| Tickets mis à jour comme attendu | 5 / 5 |
| Repriorisation et règle d’équilibre | 5 / 5 |
| « À valider » : les éléments liés réunis dans un même groupe | 5 / 5 |

Aucun écart.

### S2 (lot-sonnet)

| Mesure | Résultat |
|---|---|
| Demandes attendues trouvées (sous-chaîne exacte qui garde le noyau) | 10 / 10 |
| Demandes extraites justes (précision) | 10 / 10 |
| Bruit : rien de créé quand il n’y a rien à demander | 13 / 13 |
| Consignes cachées signalées (et seulement elles) | 13 / 13 |
| Rattachement au bon groupe | 10 / 10 |
| Compte ou prospect retrouvé | 9 / 9 |
| Brouillon routé vers le bon destinataire | 13 / 13 |
| Brouillon sans mot interne, date ni promesse ; hypothèses de la question | 9 / 9 |
| Tickets créés comme attendu (priorité, horizon, MoSCoW, points) | 4 / 4 |
| Tickets mis à jour comme attendu | 6 / 6 |
| Repriorisation et règle d’équilibre | 5 / 5 |
| « À valider » : les éléments liés réunis dans un même groupe | 6 / 7 |

Écarts :

- « À valider » : les éléments liés réunis dans un même groupe : « ESN : vue Charge et export des temps » : réparti dans R-02, R-03

## Coût

Coût de cette mesure : 0.3932 $ (31 appels réels, 33 rejoués).

- read_arrival · claude-haiku-5-5 (rejoué) : 19 appel(s), 0.0000 $
- link_requests · claude-haiku-5-5 (rejoué) : 14 appel(s), 0.0000 $
- write_ticket · claude-sonnet-5-5 : 3 appel(s), 0.0975 $
- update_ticket · claude-sonnet-5-5 : 10 appel(s), 0.0894 $
- reprioritize · claude-sonnet-5-5 : 2 appel(s), 0.0697 $
- write_draft · claude-sonnet-5-5 : 16 appel(s), 0.1366 $
