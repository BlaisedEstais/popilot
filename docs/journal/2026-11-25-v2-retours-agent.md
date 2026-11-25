# 25/11/2026 : retours de Blaise, agent et deck (envoi d'office, coûts par étape)

> 🤖 **Mémoire des agents.** Agent : Claude Opus 5.5 (sous-agent de l'orchestrateur), worktree `boussole-wt/v2-retours-agent`, branche `feat/v2-retours-agent` (partie de `main` a9a556e, puis `main` 085fcda fusionné). Mission : deux retours de Blaise du 25/11. (1) « les mails internes (pour les AM etc) j'ai dit tu peux auto-send il me semble, pas besoin de valider manuellement » (cahier § 4 : canal interne non sensible → réponse directe). (2) « tu peux me redire les coûts moyens par demande et par étape vite fait (et les mettre dans la prése si pas là) ». Règles : [`../chantiers/v2-vague-2.md`](../chantiers/v2-vague-2.md), [`../chantiers/v2-vague-3-corrections.md`](../chantiers/v2-vague-3-corrections.md). Pas de déploiement depuis cette branche (consigne de l'orchestrateur, en cours de chantier : il déploie depuis `main`).

## 1. Les mails internes partent d'office

**La règle, une fonction** : `autoSend(draft)` dans le contrat (`packages/popilot-api/src/views.ts`), partagée par le Worker et le jeu de démonstration. Un brouillon part seul à la consolidation quand (a) il va à un collègue (`mode` `colleague` : le collègue qui a écrit ou transféré, le commercial d'un prospect ; `am` : l'AM d'un client suivi ; `support` : la responsable du support pour un client sensible), (b) par mail interne (`via.tool` `inbox`), et (c) le contrôle du code n'y trouve rien (`problems` vide). Tout le reste attend le PO : réponses aux clients (`customer`), questions ouvertes (`question`), mentions publiques (`public`, même si c'est le marketing qui valide : la réponse est publique), et un mail interne que le code trouve faux (choix de prudence, à dire à Blaise s'il veut l'enlever).

**Ce que ça fait** : à la fin du lot (`reviewPhase`, `batch.ts`), « À valider » est écrit comme avant, puis `sendAutoDrafts` (`review.ts`) envoie chaque mail interne : un brouillon créé puis envoyé dans la Boîte mail (`POST /api/drafts` puis `/api/drafts/:id/send`, API déjà là : aucun outil à redéployer), dans le fil du collègue quand il y en a un. L'élément reste dans son groupe, validé à l'heure du lot, avec le drapeau « Envoyé d’office à Sarah Benali, AM » (`flagKind` `info` : rien à décider), `draft.auto = true`, `delivery` « Envoyé d’office : mail envoyé ». Il ne se reprend, ne se refuse ni ne se retouche (409 `auto_sent`) ; valider ou dévalider un groupe le saute. Si l'envoi échoue, le brouillon créé est retiré et l'élément revient à valider, signalé « À regarder : l’envoi d’office a échoué ». L'explication du groupe dit « **Envoyé d’office** à … : … Mail interne : il part sans attendre la validation », son résumé « 1 brouillon · 1 mail interne envoyé ». L'étape « À valider » du lot dit « …, 2 mails internes envoyés d’office ».

**Le contrat** (chaque champ avec une valeur par défaut, une réponse d'avant se lit encore) : `Draft.auto`, `Dashboard.review.autoSent`, `LiveEvent` `review.counts.autoSent`, `ReviewGroup.stats.autoSent` ; `stats.drafts` ne compte plus que les brouillons à valider. `INTERNAL_DRAFT_MODES`, `autoSend`, `autoSentFlag`. Documenté dans [`../../packages/popilot-api/README.md`](../../packages/popilot-api/README.md).

**L'écran** (après la fusion de `main` 085fcda, qui a refait « À valider ») : un mail parti d'office porte le badge « Envoyé » au lieu du bouton « Valider », « Envoyé d’office » dans sa ligne, et son panneau dit « Mail interne envoyé d’office à la consolidation : rien à valider. » sans « Valider » ni « Refuser » (`AValider.tsx`, `isAutoSent`). Sans ça, le bouton « Validé » proposait d'annuler la validation, refusée par l'API.

**Avant / après sur S1** (vraies réponses rejouées) : 5 brouillons, dont 2 internes (à Sarah Benali, AM de Néréis, et à Julien Morel, commercial de Mutuelle Varenne) ; « À valider » passe de **17 éléments en attente à 15**, et de **5 brouillons à valider à 3** (Paul Berthelot, Justine Robert, Yanis Belaïd). S2 et S3 : chaque mail interne part aussi (aucun n'a de défaut pour le code).

**Le rejeu** : l'orchestration ne change pas (code après la rédaction, aucune requête au modèle ne bouge) : S1, S2, S3 rejoués sans étape en erreur ni « pas de réponse enregistrée ». **Mais le copilote, si** : sa réponse à « Qu’a apporté le dernier test en direct, et que dois-je valider en premier ? » dans l'état S1 lit `list_review`, qui dit maintenant 15 éléments et deux mails « validés ». Le test du copilote l'a vu (la question n'était plus proposée). Réenregistrée (0,0818 $, un appel réel), l'ancienne cassette retirée (`data/replay/copilot/eaa1ae9a…`), manifeste `recorded.json` à jour. Les quatre autres questions de l'état S1 ne lisent pas « À valider » : inchangées.

**Mis à jour** : `smoke-orchestration` (les deux mails partis, trois réponses à valider, tableau de bord « 3 brouillons, 2 envoyés d’office », les mails dans les Envoyés de la Boîte mail au lieu de ses brouillons ; il imprime aussi le coût d'origine par étape), `orchestration.test.ts` (les mails internes envoyés), `popilot-front.spec.ts` (« Valider les 3 restants » : le mail à Julien est parti), le jeu de démonstration (même règle). Doc : [`../v2/ia.md`](../v2/ia.md) § 1 et § 3, [`../v2/brief.md`](../v2/brief.md) § 4 et § 6 (publié dans l'onglet Doc), README du Worker. Les règles des brouillons de `world-data` (`docs/regles-brouillons.md`) ne sont pas touchées : elles disent à qui va le brouillon, pas s'il part.

## 2. Les coûts par étape et par retour

Vérifiés sur S1, S2 et S3 rejoués à 0 $, au prix d'origine de chaque réponse : `node scripts/v2/couts-par-etape.ts` (nouveau) joue chaque scénario sous Node avec les réponses de `data/replay` et regroupe les étapes comme le tableau de bord (`charts.originalCostByStep`), dont il recalcule aussi le total (identique). Les chiffres de l'orchestrateur sur S1 sont exacts.

| | S1 (6 retours) | S2 (13) | S3 (6) | Ensemble (25) |
|---|---|---|---|---|
| Coût d'origine | 0,4396 $ | 0,4907 $ | 0,2596 $ | 1,1899 $ |
| Par retour | 0,073 $ | 0,038 $ | 0,043 $ | **0,048 $** |

| Étape | Modèle | Appels | Un appel (écart) | Par retour |
|---|---|---|---|---|
| Lecture | Haiku | 25 | 0,0005 $ (0,0002 à 0,0018) | 0,0005 $ |
| Rattachement et typologie | Haiku | 19 | 0,0006 $ (0,0005 à 0,0010) | 0,0005 $ |
| Ticket créé | Opus | 3 | 0,074 $ (0,054 à 0,094) | 0,009 $ |
| Ticket mis à jour | Opus | 15 | 0,020 $ (0,006 à 0,033) | 0,012 $ |
| User story | Opus | 1 | 0,091 $ | 0,004 $ |
| Repriorisation | Opus | 3 (une par lot) | 0,064 $ (0,063 à 0,066) | 0,008 $ |
| Brouillon | Opus | 19 | 0,019 $ (0,008 à 0,057) | 0,015 $ |

Haiku fait 2 % du prix, Opus 98 %. Le prix par retour baisse quand le lot grossit (la repriorisation est payée une fois par lot). 100 retours par semaine : 4,76 $, soit environ 21 $ par mois (× 52 / 12) au prix de l'API ; par le forfait Claude Code (× 0,0216 € par dollar : 180 € HT par mois pour environ 8 320 $ d'équivalent API, chiffres de Blaise) : 0,10 € par semaine, 0,45 € par mois.

**La diapositive** : « Et par retour, étape par étape ? », dans la réserve juste après « Coûts » (n° 26 sur 32), ajoutée au sommaire de la réserve. Titre : « Un retour coûte environ 5 centimes d’API, tout compris : Haiku lit pour presque rien, Opus écrit 98 % du prix. » Le tableau par étape (modèle, un appel, par retour), le total 0,048 $, puis 100 retours par semaine et l'équivalent par le forfait ; sources et notes de l'orateur. Rendue et regardée (capture du parcours du deck à 1920 × 1080 : tout tient) ; les captures régénérées du deck n'ont pas été commitées (elles décalent toute la numérotation, au chantier du deck de les refaire). Les mêmes chiffres dans [`../v2/ia.md`](../v2/ia.md) § 4.

## Vérifié, et comment

| Quoi | Comment | Résultat |
|---|---|---|
| La règle, puis chaque brouillon de S1, S2, S3 | `apps/popilot/worker/test/envoi-office.test.ts` (nouveau) : la règle sur les six modes et trois canaux, l'exception d'un défaut ; puis S1, S2, S3 rejoués avec les vraies réponses enregistrées : aucune étape en erreur ni réponse manquante, chaque brouillon suit `autoSend`, les mails partis sont validés, livrés, signalés « Envoyé d’office à … » (`info`), envoyés dans la Boîte mail simulée, comptés au tableau de bord et dans les groupes ; ni reprise, ni refus, ni retouche ; S1 : Sarah Benali et Julien Morel, 3 brouillons à valider | vert |
| Le dépôt | `scripts/lourd.sh pnpm check` (après la fusion de `main` 085fcda) | vert : 615 tests (74 fichiers) et ceux des paquets, types, Biome, build |
| La V1 | `scripts/lourd.sh pnpm e2e` | 25 sur 25 |
| Le deck | `tests/v2/deck.spec.ts` (`DECK_CAPTURES=1`) : chaque diapositive tient à 1920 × 1080 ; la diapositive nouvelle et le sommaire de la réserve regardés | 6 sur 6 |
| Bout en bout, local (`pnpm v2:dev`, port 8797, après la fusion de `main`) | `smoke`, `smoke-outils-sources`, `smoke-outils-jalon`, `smoke-copilote` (dont la réponse réenregistrée sur le test), `smoke-orchestration --scenarios=S2,S3` | tous verts ; orchestration 42 ✓, 0 ✗ : « envoi d’office : les deux mails internes partis, les trois réponses aux clients à valider », « tableau de bord : 15 à valider, 3 brouillons, 2 envoyés d’office », mails dans les Envoyés de la Boîte mail, S1 23 / 23 rejoués, S2 et S3 rejoués, coût d'origine de S1 par étape = 0,4396 $ |
| | `smoke-portage` | un seul ✗, sans rapport : « with the code, the calls are hybride » ; le `.dev.vars` local (copié d'un autre worktree) n'a pas de clé d'API, le Worker se dit donc en rejeu même avec le code (`index.ts`, `env.ANTHROPIC_API_KEY ? 'hybrid' : 'replay'`) |
| Le parcours des finitions sur le vrai Worker | `tests/v2/finitions.spec.ts` (« Petit », « À valider », un refus qui déborde, Coûts) | 2 sur 2 |
| À l'écran, après la fusion de la nouvelle « À valider » | `node scripts/v2/captures-envoi-office.ts` (nouveau) : S1 rejoué, « À valider », puis le mail à Julien Morel ouvert ; captures regardées : [`../v2/captures-envoi-office/`](../v2/captures-envoi-office/) | « 6 groupes, 17 éléments, 15 à valider » ; cartes « 1 ticket · 1 mail interne envoyé », « 1 sur 3 » ; panneau : « Mail interne envoyé d’office à la consolidation : rien à valider », ni « Valider » ni « Refuser », le groupe propose « Valider les 2 restants » |

Corrigé en route : le panneau disait « Par Brouillon dans le fil de Julien Morel » pour un mail parti ; l'écran dit maintenant « Mail envoyé dans le fil de … » (`sentLabel`, `AValider.tsx`). Essayé d'abord dans la vue du Worker, puis retiré : le libellé du canal entre dans ce que lit le copilote (`list_review`), donc dans l'empreinte de sa réponse enregistrée.

## Coût API du chantier

**0,0818 $** : la réponse du copilote réenregistrée. Tout le reste en rejeu (0 $).

## Ce qui reste

- **Orchestrateur** : déployer `popilot` depuis `main` après la fusion (aucun autre outil à redéployer : la Boîte mail savait déjà envoyer un brouillon), puis `smoke-orchestration` en ligne.
- **Blaise** : garder ou non l'exception « un mail interne que le code trouve faux attend le PO » (aucun cas dans S1, S2, S3).
- Les captures du deck (`docs/v2/captures-deck/`) sont à refaire avec la diapositive nouvelle.
