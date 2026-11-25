# Orchestration de POpilot : mesures contre la vérité terrain (lot-opus-v2)

> 🤖 **Mémoire des agents.** Écrit par `node scripts/v2/orchestration-eval.ts` le 23/11/2026 (mode record).

### S1 (lot-opus-v2)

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

## Coût

Coût de cette mesure : 0.1625 $ (4 appels réels, 19 rejoués).

- read_arrival · claude-haiku-5-5 (rejoué) : 6 appel(s), 0.0000 $
- link_requests · claude-haiku-5-5 (rejoué) : 5 appel(s), 0.0000 $
- write_ticket · claude-opus-5-5 (rejoué) : 1 appel(s), 0.0000 $
- update_ticket · claude-opus-5-5 (rejoué) : 4 appel(s), 0.0000 $
- reprioritize · claude-opus-5-5 : 1 appel(s), 0.0847 $
- write_draft · claude-opus-5-5 : 3 appel(s), 0.0777 $
- write_draft · claude-opus-5-5 (rejoué) : 3 appel(s), 0.0000 $
