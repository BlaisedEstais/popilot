# Le brief de Blaise : ce que POpilot doit être

*24/11/2026 · la version relue, pour le lecteur, du cahier de la V2 ([`docs/chantiers/v2-cahier.md`](../chantiers/v2-cahier.md), qui reste la référence des agents). Elle garde toutes ses exigences, une par une, dans le même ordre ; les mots entre guillemets sont ceux de Blaise, le 23/11, quand il a rejeté la V1.*

## D'où vient ce brief

Le sujet de Thiga est arrivé le 18/11. Blaise l'a annoté : à la suite de chaque paragraphe, ce qu'il en attendait (un navigateur à onglets, une démo en ligne, un mode live). La V1, « Boussole », a été construite en deux jours sans que ces annotations soient passées aux agents. Le 23/11, Blaise l'a regardée en entier : « horrible comme design, ça fait pas du tout rêver », « il est où le browser avec plusieurs onglets ? », « la démo doit être sur Cloudflare », et le nom ne lui allait pas. Ce brief reprend ses exigences et fait foi pour toute la V2 : chaque chantier coche, dans son journal, celles qu'il couvre, et dit pourquoi il a laissé les autres.

## 0. En une phrase

Quand on ouvre l'adresse de la démo (sur Cloudflare), on tombe sur un **faux navigateur, type Chrome**, avec plusieurs onglets : l'agent du PO (tableau de bord en temps réel, bouton « test en direct », journaux, coûts), sa doc et sa présentation, le SaaS de gestion de projet de la startup, et les outils d'où viennent les retours (support, mails, retours clients, back-office…). En **mode live**, un clic fait générer par un agent « demandeur » n tickets, mails et commentaires ; les agents de POpilot se déclenchent sur chaque nouvel élément, ou quand N éléments attendent, et on voit tout se dérouler en temps réel. Le PO valide ensuite, dans un onglet « À valider », les **mises à jour groupées** (un diff expliqué) et les **brouillons de réponse aux clients**. Le tout **beau** (couleurs, cartes, panneaux latéraux en demi-page), **complet**, **sécurisé**, **réinitialisable**, et dans un dépôt GitHub propre.

## 1. Le nom et l'identité

- **POpilot** (« PO » + autopilot), signé « Your backlog on autopilot. », à la place de « Boussole » partout : l'interface, la doc, le deck, puis le dépôt.
- **La startup cliente garde son nom, Jalon** (un SaaS français de gestion de projet, « jalon.app » dans le navigateur) : en changer changerait tout le jeu de données et ses 159 retours.
- **Le design** : beau et désirable, pas « outil interne ». Des couleurs franches, des cartes, une hiérarchie claire, des micro-interactions sobres, des graphiques. **Des panneaux latéraux** : une liste occupe un tiers, l'élément ouvert s'affiche à côté sur deux tiers, et un sous-élément à côté du sien (1/5, 2/5, 2/5) ; sur un écran étroit, le niveau suivant passe par-dessus, avec « ← ».

## 2. Le faux navigateur et ses onglets

| Onglet | Ce que c'est | Priorité |
|---|---|---|
| **POpilot** | Le produit : un tableau de bord en temps réel (étapes en cours, journaux ouvrables, graphiques, coûts, suivi des appels au modèle), le bouton « Lancer un test en direct », les trois blocs du sujet visibles (Comprendre, Arbitrer, Formaliser), « Nouveaux retours », « Demandes », « Groupes », « Tickets » (user stories, V1/V2), « Priorisation », « À valider », « Réglages » | indispensable |
| **Doc et présentation** | La doc (démarche, architecture, usage de l'IA, tuto Claude Code) et le deck, lisibles dans l'onglet | indispensable |
| **Jalon** (`jalon.app`) | Le SaaS de gestion de projet de la startup, assez poussé : une barre latérale (projets, planning Gantt, kanban, charge, rapports, réglages et administration, quelques fonctions IA), des données ; c'est là que naissent les commentaires in-app | indispensable |
| **Support** (type outil de tickets, nom transparent) | Les tickets de support | indispensable |
| **Boîte mail** | Les mails du PO, et ceux que l'équipe lui transfère (commerciaux, account managers, customer success, support) | indispensable |
| **Retours clients** (outil tout-en-un) | Commentaires in-app, NPS, formulaires, et retours repérés sur les réseaux sociaux | indispensable |
| **Back-office** (interne, volontairement un peu terne) | Tous les clients : plan, ARR, account manager, renouvellement, usage, réglages actuels et passés, journaux ; c'est là que POpilot enrichit chaque demande | indispensable |
| **Analytics** | Usage par fonctionnalité, entonnoirs | souhaitable |
| Roadmap et tickets de dev | Dans POpilot (« tout en un ») : pas d'onglet séparé pour un outil de roadmap ou de tickets | décidé |

- **Chaque outil a son code et sa base de données à lui**, et ne parle aux autres que par son **API** (et un **MCP** pour Claude Code) : POpilot lit le support, la boîte mail, les retours et le back-office comme de vraies intégrations. Les noms des outils tiers sont transparents : ni logo, ni nom de marque copiés.
- Le navigateur a une barre d'adresse (une adresse fictive par outil), des onglets cliquables, et peut ouvrir le lien d'un outil dans l'onglet d'un autre (une preuve de POpilot ouvre le ticket dans l'onglet Support).

## 3. Le mode live et l'orchestration

- **Un bouton « Lancer un test en direct »** (onglet POpilot) : un **agent demandeur** fait arriver n éléments variés dans les outils (tickets, mails, commentaires, NPS, une note commerciale…) ; ils apparaissent en direct dans leurs onglets.
- **Des déclencheurs**, visibles en temps réel dans le tableau de bord, étape par étape, avec ce qui entre et ce qui sort :
  - à chaque nouvel élément : la lecture (une ou plusieurs demandes ?), **l'enrichissement** (le client retrouvé dans le back-office : plan, ARR, account manager, historique, usage et réglages en rapport ; l'existant : backlog, roadmap, doc), la création de **demandes** qui reprennent le texte **mot pour mot**, le rattachement à un **groupe** existant ou nouveau, la catégorie ;
  - quand N éléments attendent (N = la taille du test), ou selon un horaire : le regroupement, la mise à jour ou la création des **tickets** (user stories, critères d'acceptation, contexte, détails techniques, découpage V1/V2), la **repriorisation**, les **brouillons de réponse**, puis la page « À valider ».
- **Un élément sans demande** (un remerciement, une facture, du bruit) ne crée rien, et le tableau de bord le montre.
- **Déterministe et réinitialisable** : un état « avant » fixe (tickets, mails, roadmap), des jeux d'arrivées préparés qui couvrent tous les cas (une demande qui rejoint un groupe, un nouveau groupe, une repriorisation, un ticket créé, un ticket mis à jour, une demande floue qui appelle une question, un client suivi par un account manager, du bruit, une tentative d'injection), toujours les mêmes ; **« Réinitialiser »** remet tout à l'état d'avant, commentaires et validations compris. En option, une génération libre par l'IA, non déterministe et dite comme telle.
- **Chaque visiteur a son propre monde** : pas de backlog qui explose quand plusieurs personnes de Thiga testent en même temps.

## 4. Comprendre : les réponses aux clients

Pour chaque demande, un **brouillon de réponse**, à valider avant tout envoi (rien ne part pour de vrai dans la démo) :

- un canal interne non sensible (le support, le mail d'un collègue) : une réponse directe. Précisé par Blaise le 25/11 : les mails internes (à l'account manager, au commercial, au support) partent d'office, sans validation ; seules les réponses aux clients attendent le PO ;
- un client sensible, ou suivi par un account manager : le brouillon va à l'account manager, pas au client ;
- un client en libre-service, non sensible, dont on a l'adresse : « C'est noté… » ;
- **une demande floue** (plusieurs besoins ou solutions possibles derrière) : une question ouverte et facile à répondre, avec les hypothèses de besoin. L'exemple de Blaise : « fermer telle fonctionnalité aux non-admins ! » appelle « est-ce que des gens ont cassé quelque chose sans le vouloir ? ou sans pouvoir revenir en arrière ? ou faudrait-il une validation par vous avant ? ». Des questions pensées pour être généralisables, et produit.

## 5. Arbitrer et formaliser

- Le scoring et les cadres (RICE, MoSCoW, score pondéré), plus **l'horizon** (court, moyen, long terme) et une **justification notée** sur chaque ticket.
- Les tickets : user story, critères d'acceptation, contexte, détails techniques, découpage en versions (V1, V2…), et une **estimation de complexité en coût Claude**, estimé au réel, par version.
- **L'équilibre** : une demande qui arrive aujourd'hui ne prend pas le pas sur les cent d'avant ; le ticket reste cohérent avec l'ensemble des demandes liées.

## 6. « À valider »

- Un onglet avec la **liste des groupes**, un **groupe en vue détail**, un **élément en vue détail** (panneaux 1/3–2/3, puis 1/5–2/5–2/5), et pour chacun : **valider le groupe**, **valider un élément**, **commenter** (un commentaire devient une suite, sans bloquer la validation).
- Deux familles :
  - les **brouillons de réponse** aux clients, à valider avant l'envoi (les mails internes, partis d'office, y sont montrés pour information) ;
  - les **mises à jour à valider** : depuis la dernière validation, par groupes cohérents (« Nouveaux bugs », « Droits d'administration »…), quelles nouvelles demandes, avec quel contexte, ont rejoint quelles demandes existantes, et quels tickets ont été créés ou mis à jour (contenu, priorité). En Markdown, en avant / après expliqué, centré sur le nouveau et remis dans son contexte, avec des liens vers chaque demande, groupe et ticket.
- Un onglet **« Nouveaux retours »** pour voir les nouveaux messages, leur contexte et ce à quoi ils ont été rattachés, sans les valider un par un.

## 7. Claude Code fait le gros du travail

- **Ce qui coûte peu** (lire un retour, l'enrichir, un brouillon simple) : par l'API Claude, en temps réel.
- **Ce qui coûte cher** (le regroupement, les tickets et user stories, la repriorisation, la revue de la semaine) : prévu pour le **Claude Code du PO**, qui passe par le **MCP** de POpilot (jamais en direct dans le code ou la base d'un outil tiers : par son MCP ou par le navigateur), selon un horaire (quelques fois par semaine pour l'opérationnel, une fois par semaine pour la revue). Dans la démo en ligne, sans Claude Code branché, ces étapes passent par l'API, dans les plafonds ci-dessous, ou sont rejouées.
- **Un tuto d'installation guidée** : brancher son Claude Code sur POpilot (adresse du MCP, jeton), puis les étapes à suivre ; dans l'onglet Doc et dans le dépôt.

## 8. Cloudflare, sécurité, coûts

- La démo et la doc **en ligne, sur Cloudflare**, à une adresse partageable ; le code sur un **GitHub** qu'on enverra à Thiga.
- **La clé d'API reste côté serveur**, jamais dans le navigateur ; les appels payants passent par une garde : **20 $ par jour et 50 $ par semaine au plus**, un **mail d'alerte à 60 %** ; au-delà, la démo passe en rejeu, et le dit.
- La génération libre et les appels réels sont protégés par un code d'accès ; la visite simple et le rejeu restent ouverts.
- **Les budgets** : les agents de développement (Claude Code, sur un forfait) sans limite pratique ; les appels du produit à l'API pendant le développement, de 30 à 60 $ au total selon les besoins, sans en brûler « juste pour le plaisir » ; en production, les plafonds ci-dessus.

## 9. La doc, la présentation, la qualité

- Le deck refait en beau, aux couleurs de POpilot, et visible dans l'onglet Doc ; la doc en Markdown dans le dépôt.
- La démarche dit ce qui a été délégué à l'IA et ce que Blaise a vérifié : sa relecture, sa remise en cause de Haiku, son retour du 23/11.
- Une QA à plusieurs niveaux (tests unitaires, parcours de bout en bout, rejeu, revue visuelle, revue « jury »), sans son, et sans surcharger la machine.

## 10. Ce qui est repris de la V1

Le cœur (calculs, contrôles, scores, diff), les pipelines IA et leurs évals, le jeu de données et sa vérité terrain, les réponses enregistrées quand les consignes ne changent pas, la doc de la démarche. La V1 reste jouable (étiquette git `v1-boussole`) : c'est le plan B.
