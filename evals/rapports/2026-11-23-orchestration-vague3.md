# Orchestration de POpilot : mesures contre la vérité terrain (vague3)

> 🤖 **Mémoire des agents.** Écrit par `node scripts/v2/orchestration-eval.ts` le 23/11/2026 (mode record).

### S1 (vague3)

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

### S2 (vague3)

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

- « À valider » : les éléments liés réunis dans un même groupe : « ESN : vue Charge et export des temps » : réparti dans R-03, R-04

### S3 (vague3)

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
| Tickets créés comme attendu (priorité, horizon, MoSCoW, points) | 0 / 0 |
| Tickets mis à jour comme attendu | 4 / 5 |
| Repriorisation et règle d’équilibre | 3 / 3 |
| « À valider » : les éléments liés réunis dans un même groupe | 5 / 5 |

Écarts :

- Tickets mis à jour comme attendu : JAL-135 : priorité 3 (attendu 2)

## Coût

Coût de cette mesure : 0.9414 $ (27 appels réels, 58 rejoués).

- read_arrival · claude-haiku-5-5 (rejoué) : 25 appel(s), 0.0000 $
- link_requests · claude-haiku-5-5 (rejoué) : 19 appel(s), 0.0000 $
- write_ticket · claude-opus-5-5 : 2 appel(s), 0.1607 $
- update_ticket · claude-opus-5-5 : 10 appel(s), 0.2369 $
- update_ticket · claude-opus-5-5 (rejoué) : 5 appel(s), 0.0000 $
- reprioritize · claude-opus-5-5 : 3 appel(s), 0.1976 $
- write_ticket_story · claude-opus-5-5 : 1 appel(s), 0.0909 $
- write_draft · claude-opus-5-5 : 11 appel(s), 0.2553 $
- write_draft · claude-opus-5-5 (rejoué) : 8 appel(s), 0.0000 $
- write_ticket · claude-opus-5-5 (rejoué) : 1 appel(s), 0.0000 $
