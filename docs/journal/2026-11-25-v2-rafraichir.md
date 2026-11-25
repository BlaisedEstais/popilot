# 25/11/2026 : rafraîchissement final (captures, deck, doc) après les retours de Blaise

> 🤖 **Mémoire des agents.** Agent : Claude Opus 5.5 (sous-agent de l'orchestrateur), worktree `../boussole-wt/v2-rafraichir`, branche `feat/v2-rafraichir` partie de `main` bc12c04 (tout déployé), le 25/11 au soir. Mission : remettre les captures du plan C, le deck, le README et `docs/v2/` d'accord avec l'interface du 25/11 (le cyan, la bulle d'accueil et l'ordre des onglets, la nouvelle navigation, la barre qui se replie, le coût d'un ticket en euros, les mails internes envoyés d'office, la diapositive des coûts par étape, l'adresse https://popilot.pages.dev). Aucun appel payant, rien déployé, `docs/journal-de-bord.md` pas touché. Mac très chargé tout du long (charge moyenne de 60 à 90, 4 à 19 % de processeur libre, d'autres projets en parallèle) : tout ce qui est lourd sous `scripts/lourd.sh`.

## Ce qui est fait

| Quoi | Détail | Où |
|---|---|---|
| Captures du plan C | `captures-plan-c.ts` ouvre le faux navigateur avec `?bienvenue=0` (la bulle n'est pas photographiée) ; refaites sur https://popilot.pages.dev (main bc12c04 déployé), monde neuf, « Petit » rejoué en 52 s, 1 440 × 900, Chromium muet, aucune erreur JavaScript. Les huit regardées une à une : cyan, barre latérale en deux sections (et repliée quand un panneau est ouvert : 04 à 07), « Votre travail : 15 éléments attendent votre feu vert (6 groupes, dont 3 brouillons) », cockpit « 3 brouillons · 2 mails internes envoyés d'office », groupes du SSO et du Gantt à « 1 sur 3 » (le mail interne parti), JAL-157 « 0,94 € V1 + V2 via Claude Code (43,50 $ via l'API Claude) » | `scripts/v2/captures-plan-c.ts`, `docs/v2/captures-plan-c/`, `deck/captures.ts` (texte de remplacement, commentaire de date) |
| Diapositives 5 à 12 (plan C) | 7 : « quinze éléments attendent Camille ; deux mails internes sont déjà partis », points et notes (trois réponses aux clients à valider, deux mails internes envoyés d'office, le bandeau « Votre travail ») ; 9 : tri par enjeu, « 1 sur 3 » d'un groupe dont le mail est parti ; 12 : le coût en euros et en dollars | `slides-demo.tsx` |
| L'histoire de la démo (3 et 4) | 3 : Néréis et Mutuelle Varenne, « un mail à son AM / au commercial, parti d'office » ; notes : « seuls les mails aux collègues partent d'office ; ceux aux clients l'attendent ». 4 : étapes « un par onglet », « Demandes et leurs groupes », « les réponses aux clients » ; notes : les mails internes déjà partis, pour information. Minutage inchangé (9 min 30) | `slides-demo.tsx` |
| « Rien ne part sans lui » | Devenu « rien ne part vers un client sans lui » partout où l'envoi d'office le rendait faux : diapositive 1 (notes), 22 (limites, et notes), 15 (le chemin d'un retour : « un mail interne part d'office »), 28 (« aucune réponse ne part vers un client sans le PO »), README, `demarche.md` § 10 | deck, `README.md`, `docs/v2/demarche.md` |
| Plan Workers Paid | Pris (constaté par Blaise le 25/11 : son abonnement à 5 $ par mois est ce plan, limite de processeur de 30 s acceptée) : `figures.workersPaid` « Il est pris pour la démo (25/11). », diapositive 29 (passage à l'échelle) et ses notes, `demarche.md` § 9, `architecture.md` § 14 et § 16 | `figures.ts`, `slides-reserve.tsx`, docs |
| Magenta | Les deux commentaires du kit du deck disent cyan ; plus aucun « magenta » hors des mentions datées (« magenta jusqu'au 25/11 ») | `kit.tsx` |
| Onglets et navigation | `demarche.md` : l'ordre des onglets et la bulle ; la validation avec l'envoi d'office ; README : la bulle à l'ouverture, « À valider » (réponses aux clients ; mails internes pour information), « Demandes (et ses groupes) » | docs |
| Chantiers | 24 au 25/11 (3 + 5 + 16), dont ce chantier : les branches `feat/v2-*` ; `demarche.md` § 4 a les lignes qui manquaient (finitions, copilote, hygiène, polissage, adresse, deux chantiers des retours de Blaise, rafraîchissement) | `figures.ts`, `demarche.md` |
| Coût de la V2 | 7,20 $ : 7,12 $ (portage 0,07, orchestration 2,65, corrections 3,12, finitions 0,53, copilote 0,75) + 0,08 $ (la réponse du copilote réenregistrée après l'envoi d'office, journal des retours de l'agent : 0,0818 $). Les autres journaux du 25/11 (adresse, hygiène, polissage, retours sur les écrans, chiffres) : aucun appel payant | `figures.ts`, `demarche.md` § 9, README |
| Tests, vérifications | 681 tests (615 à la racine, 9 + 46 + 3 + 8 dans les paquets) ; 255 vérifications de bout en bout | `figures.ts`, README |
| Deck rendu, regardé en entier | Six planches des 32 diapositives à 1920 × 1080, regardées : trois textes encore faux, corrigés puis rendus de nouveau : diapositive 13 (les cartes et la barre d'onglets dans l'ancien ordre : remises dans l'ordre des onglets du 25/11), 17 (« + les outils de la V1, en lecture » : faux depuis le polissage, le MCP expose les onze outils de lecture du copilote sur la V2), 20 (« le plan payant reste recommandé » : pris), 23 (« Il ne fait pas : … ni envoyer quoi que ce soit » : faux avec l'envoi d'office, et ses notes) | `slides-architecture.tsx`, `slides-demarche.tsx` |
| Rendus du deck | `docs/v2/captures-deck/` refait (`DECK_CAPTURES=1`) : 32 diapositives, les six anciens rendus de la réserve aux numéros décalés retirés (la 26 nouvelle, « coût par retour et par étape ») | `docs/v2/captures-deck/` |

## Les vérifications de bout en bout, sur https://popilot.pages.dev

Le 25/11 au soir, `node scripts/v2/<smoke>.ts https://popilot.pages.dev`, l'un après l'autre, aucun appel payant :

| Vérification | Résultat |
|---|---|
| `smoke` | 27 ✓ |
| `smoke-portage` | 27 ✓ |
| `smoke-outils-sources` | 48 ✓ |
| `smoke-outils-jalon` | 50 ✓ |
| `smoke-copilote` | 21 ✓ |
| `smoke-adresse` (les deux adresses ; sans `--apercu`, d'où 40 et non 41) | 40 ✓ |
| `smoke-orchestration --scenarios=S2,S3` | 42 ✓ : S1 en 52 s, 23 / 23 rejoués ; S2 13 / 13 lus en 184 s, 41 / 41 rejoués ; S3 6 / 6 en 53 s, 22 / 22 rejoués ; l'envoi d'office vérifié |
| **Total** | **255 sur 255**, 0 ✗ |

`figures.smokeChecks` passe de 213 (six smokes) à 255 (sept : `smoke-adresse` compris, et l'orchestration a deux contrôles de plus pour l'envoi d'office).

## Vérifié, et comment

| Quoi | Comment | Résultat |
|---|---|---|
| Le dépôt | `scripts/lourd.sh pnpm check` (types, Biome, tests, build) | vert : 615 tests (74 fichiers) à la racine, puis 9, 46, 3 et 8 dans les paquets. Le premier passage a buté sur le format Biome de trois fichiers du deck (`biome format --write`), le second était vert, le dernier (après les derniers textes) vert aussi |
| Le deck | `DECK_CAPTURES=1 scripts/lourd.sh pnpm exec playwright test -c tests/v2/deck.config.ts` | 6 sur 6, deux fois (avant et après les dernières retouches) ; chaque diapositive tient à 1920 × 1080, les citations mot pour mot, le plan C hors réseau, rien de personnel publié |
| Les captures du plan C | regardées une à une (ci-dessus) | conformes à l'écran du soir |
| Rien de faux restant | `grep` de « magenta », « dix-sept », « 17 éléments », « btdestais-615 », « 213 », « 670 », « 18 chantiers », « 7,12 », « rien ne part sans » dans le deck, le README et `docs/v2/` | seulement les mentions datées voulues (« magenta jusqu'au 25/11 », l'ancienne adresse donnée comme seconde adresse, le « 17 éléments, 15 à valider » qu'affiche l'écran) |
| Le rejeu | aucun fichier de `data/replay/`, aucun prompt touché | 0 $ |

## Défauts vus (signalés, pas corrigés : hors de ce chantier)

Vus le 25/11 au soir en rejouant le script de la démo de Blaise sur https://popilot.pages.dev (Chromium muet, 1440 × 900, trois mondes ; aucune erreur JavaScript) :

- **« Brouillons de réponse » compte 5 dans « À valider »**, quand le tableau de bord, le cockpit et le bandeau disent « 3 brouillons » : l'onglet compte aussi les deux mails partis d'office. Défendable (ils y sont pour information), mais les deux nombres se contredisent à l'écran.
- **« Enregistrer » sans changer le texte d'un brouillon affiche « Retouché par vous »** (vu deux fois, sur la réponse à Justine Robert) : la marque ne compare pas le texte enregistré à celui de l'agent.
- **Après « Valider le brouillon », le bouton « Annuler » de la barre du bas est rogné à droite** (« Annule|r ») à 1 440 px.
- **Les deux bulles d'un refus** (« Refusé », « Le cycle dépasse sa capacité » avec « Refuser aussi JAL-135 ») couvrent le bas du panneau de l'élément (rang de la version, zone de commentaire) tant qu'elles sont là ; la barre d'action reste libre (le polissage l'avait voulu ainsi).
- Typographie, mineur : « Pro, 1920 € » dans le texte « Ce qui arrive » d'un groupe (Ateliers Berthelot) et « 1560 € » (Mistral Com) sans espace des milliers, alors que les cartes de Groupes écrivent « 1 920 € ». Le texte vient du Worker (`euros()`), que le polissage n'a pas touché exprès (il entre dans les prompts).

## Le kit de Blaise (dépôt de préparation)

Le script de la démo rejoué exactement comme écrit sur https://popilot.pages.dev (1 440 × 900, Chromium muet sous `scripts/lourd.sh`, fermé à la fin), puis réécrit pour l'interface du 25/11 (la bulle d'accueil pour présenter les onglets puis fermée, la barre latérale en deux sections et repliée par les panneaux, « Groupes » dans Demandes, 15 éléments dont 3 brouillons, le mail parti d'office à Julien Morel montré avant les réponses aux clients) et rechronométré : **7 min 51 s** pour 10 min (930 mots dits à 140 mots par minute, une seconde par clic, le temps des captures retiré ; 7 min 27 s avant les changements). Les questions du jury (coût par retour et par étape, envoi d'office, adresse, numéros de diapositives) et le document de relecture de Blaise mis à jour dans le dépôt de préparation. Rien envoyé.

## Ce qui reste

- **Orchestrateur** : fusionner `feat/v2-rafraichir`, puis déployer `popilot` (`--only=popilot`) pour que l'onglet Doc montre le deck à jour (les captures du plan C, les textes, les chiffres).
- Les accrocs vus en rejouant (ci-dessus), à trancher par l'orchestrateur ou Blaise.
