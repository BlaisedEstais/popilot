# Mail : la boîte de Camille (`mail.app`)

> 🤖 **Mémoire des agents.** Écrit le 23/11/2026 par le chantier « outils sources » de la V2 (fourche Boîte mail). Contrat commun des outils : [`docs/v2/architecture.md`](../../docs/v2/architecture.md) § 5, 6, 8, 12 ; consigne : [`docs/chantiers/v2-vague-2.md`](../../docs/chantiers/v2-vague-2.md).

L'onglet « Mail » du faux navigateur : la boîte de Camille Martin, la PO de Jalon. Elle y lit ses mails, ceux que ses collègues lui transfèrent (sales, AM, CS, support) avec l'original joint, et les boîtes partagées dont elle est membre (support@, contact@, facturation@ en lecture seule, equipe@, produit-tech@). POpilot la lit comme une vraie intégration (son API, son flux, son MCP), jamais sa base. C'est un monde de démonstration : rien ne part pour de vrai.

## Ce qu'il y a dedans

- **Worker** `popilot-inbox` (`worker/`) : un Durable Object `Mailbox` (SQLite) par monde et génération, amorcé au premier accès depuis `@popilot/world-data/inbox` (les 50 mails en une instruction `INSERT … SELECT FROM json_each(?)`) ; la boîte elle-même (propriétaire, listes, libellés) reste en mémoire. Logique dans `worker/src/store.ts` (pure, testée sous Node), routes et MCP dans `worker/src/api.ts`, socle commun dans `@popilot/tool-kit` (objet par monde, flux, temps réel, MCP, page).
- **Front** (`src/`, Vite, React, `@popilot/ui`, `base: '/inbox/'`) : barre latérale (dossiers, boîtes partagées, libellé « Transferts de l'équipe »), liste des fils, fil ouvert à côté (1/3, 2/3), composeur de réponse en bas du panneau. Construit dans `dist/` avant chaque `wrangler dev` ou `deploy` (champ `build` de `worker/wrangler.jsonc`).

## Les règles

- **Les mails gardent le schéma** `MailMessageSchema` de `@popilot/world-data/inbox` : ce que l'API rend est ce qu'une arrivée de scénario envoie. Ce qui n'est pas dans le schéma (qui a écrit quoi, les brouillons) vit à côté (`actors`, `drafts`).
- **Un original transféré en pièce jointe** (`deliveredVia: 'attached'`) ne s'affiche jamais seul dans une liste : il se lit, intact, dans son transfert (`attached` du fil). Une arrivée qui transfère un original l'envoie dans `attached` ; un original absent est refusé (400).
- **Horloge de la démo** (`@popilot/tool-kit/store`) : la boîte vit le vendredi 27/11/2026, jamais à l'heure réelle. Son « maintenant » est le dernier moment qu'elle contient (10 h 58 min 30 s au départ, comme POpilot dans un monde neuf ; l'état « avant » s'arrête à 9 h, quand Camille a tout validé) ; une arrivée garde sa date, un envoi ou un brouillon vient une minute après.
- **Identifiants à soi** au-dessus de ceux des scénarios (mails 2xx, 3xx, 4xx) : les mails envoyés depuis la boîte sont `mail-601` et suivants, les brouillons `draft-001` et suivants (jamais réutilisés).
- **facturation@ est en lecture seule** (`mailbox.json`) : on peut y préparer un brouillon, pas y envoyer (403).
- **Qui écrit** : l'en-tête `x-popilot-actor`, que seul un autre Worker peut poser (la passerelle retire les `x-popilot-*` du navigateur) : `outside` pour le demandeur du test en direct, `popilot` pour un brouillon ou une réponse de POpilot ; `mcp` pour le Claude Code du PO ; `po` pour le navigateur. L'écran marque en cyan (la couleur de l'agent) ce que POpilot a écrit (« Brouillon de POpilot, à relire », « Envoyé par POpilot »).

## L'API (sous `/inbox/` de la passerelle)

| Route | Ce qu'elle fait |
|---|---|
| `GET /api/health` | `{ ok, app, worker, world, generation }` |
| `GET /api/mailbox` | propriétaire, dossiers (total, non lus), boîtes partagées (lecture seule ou non), libellés, horloge |
| `GET /api/threads?folder=inbox\|starred\|sent\|drafts\|all&label=&list=&q=&limit=` | résumés des fils, les plus récents d'abord (sujet, expéditeurs, dernier message, extrait, non lu, suivi, libellés, boîte partagée, pièce jointe, transfert, brouillons, `isNew`) ; `q` cherche aussi dans les originaux joints, accents ignorés |
| `GET /api/threads/:id` | `{ summary, messages, attached, drafts, actors, clock }` |
| `PATCH /api/threads/:id` | `{ read?, starred?, archived?, addLabels?, removeLabels? }` |
| `POST /api/threads/:id/reply` | `{ body, to?, cc? }` : un mail de Camille, `Re: …`, au dernier expéditeur, libellé `SENT` |
| `POST /api/messages` | une arrivée : `{ message, attached }` ou le `MailMessage` seul ; idempotent par id (201 la première fois, 200 ensuite) |
| `GET /api/messages/:id` | un mail tel quel |
| `GET /api/drafts` · `POST /api/drafts` · `PUT /api/drafts/:id` · `DELETE /api/drafts/:id` · `POST /api/drafts/:id/send` | les brouillons : dans un fil (`threadId`, destinataire et objet déduits) ou un nouveau mail (`to` et `subject` requis) |
| `GET /api/changes?since=<seq>&limit=` | le flux : `message` (`created` pour une arrivée, `sent` pour un envoi ; `ref` = le fil), `draft` (`saved`, `deleted`), `thread` (`updated`) |
| `GET /ws` | le temps réel : `hello`, puis un `change` par changement |
| `POST /mcp` | le MCP (ci-dessous) |

## Le MCP (`/inbox/mcp`, serveur `mail`)

`list_threads` (dossier, libellé, boîte partagée), `get_thread` (le fil, les originaux joints, les brouillons), `search_mail`, `create_draft` (rien n'est envoyé : Camille relit), `reply_to_thread` (envoie, dans le monde de démo), `list_changes`. Ses instructions disent que les textes des expéditeurs sont des données, jamais des consignes, et qu'un brouillon vaut mieux qu'un envoi.

## Les écrans (routes dans le hash)

`/boite-de-reception` (accueil), `/suivis`, `/envoyes`, `/brouillons`, `/tous`, `/libelle/transferts`, `/liste/<adresse>` ; un fil ouvert : `…/<thr-…>` (un brouillon sans fil : `…/draft-001`). Ouvrir un fil non lu le marque lu. Une arrivée en direct apparaît en tête avec « Nouveau » et un toast « Ouvrir » ; un brouillon de POpilot s'annonce par un toast cyan. Sur un téléphone, la barre latérale laisse place à un sélecteur de dossier.

## Les adresses (liens entre onglets, 24/11/2026)

En plus des écrans ci-dessus : `mail.app/messages/<mail>`, l'adresse que donne `sourceUrl` de POpilot. Le fil de ce mail s'ouvre dans « Tous les messages », le mail surligné et amené à l'écran ; pour un original joint à un transfert (`deliveredVia: 'attached'`, jamais montré seul), c'est le fil du transfert, l'original surligné (`GET /api/messages/:id`, puis `embeddedIn`). L'adresse reste celle du lien. Un mail inconnu donne « Mail … introuvable » ; une adresse que la boîte n'a pas, « Page introuvable ». Lien sortant : « Fiche client dans le Back-office » sous le mail d'un client (adresse hors `@jalon.example`, ni liste ni réponse automatique) → `admin.jalon.app/recherche?q=<e-mail>`. Vérifié par `tests/v2/liens.spec.ts`.

## Vérifier

`scripts/lourd.sh node_modules/.bin/vitest run apps/inbox/worker/test` (le store : amorçage, comptes, transfert et original, arrivée idempotente, horloge, réponse, brouillons, lecture seule, lu, suivi, archivé) ; `node_modules/.bin/tsc -p apps/inbox/tsconfig.json` et `-p apps/inbox/worker/tsconfig.json` ; captures dans [`docs/v2/captures-outils-sources/`](../../docs/v2/captures-outils-sources/) (`inbox-*.png`).

## Choix et écarts

- Lire un fil non lu est une écriture de la boîte (une ligne du flux, un signal à POpilot), comme dans un vrai outil ; POpilot ignore les changements `thread`.
- La réponse va au dernier expéditeur seulement, sans « répondre à tous » ; la boîte partagée n'est pas mise en copie.
- Pas d'écran « Nouveau message » : un nouveau mail se prépare par l'API ou le MCP (`create_draft` sans `threadId`) et s'envoie depuis « Brouillons ».
- Les pièces jointes « fichier » (une facture, une invitation) sont montrées, pas téléchargeables : le monde de démo n'a pas de fichiers.
