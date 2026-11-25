# Orchestration de POpilot : mesures contre la vérité terrain (lot-opus-v2-s2)

> 🤖 **Mémoire des agents.** Écrit par `node scripts/v2/orchestration-eval.ts` le 23/11/2026 (mode record).

### S2 (lot-opus-v2-s2)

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

Coût de cette mesure : 0.1997 $ (7 appels réels, 33 rejoués).

- read_arrival · claude-haiku-5-5 (rejoué) : 13 appel(s), 0.0000 $
- link_requests · claude-haiku-5-5 (rejoué) : 9 appel(s), 0.0000 $
- write_ticket · claude-opus-5-5 (rejoué) : 2 appel(s), 0.0000 $
- update_ticket · claude-opus-5-5 (rejoué) : 6 appel(s), 0.0000 $
- reprioritize · claude-opus-5-5 : 1 appel(s), 0.0666 $
- write_draft · claude-opus-5-5 : 6 appel(s), 0.1331 $
- write_draft · claude-opus-5-5 (rejoué) : 3 appel(s), 0.0000 $
