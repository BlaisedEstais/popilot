# V2 : le cahier des charges de Blaise, enfin suivi

> 🤖 **Mémoire des agents.** Écrit par l'orchestrateur le 23/11/2026. Source : les annotations de Blaise dans sa copie du sujet (un Google Doc, texte après chaque « | »), que la V1 n'avait pas lues, et son retour du 23/11 (« Boussole c'est nul comme nom », « horrible comme design », « il est où le browser avec plusieurs onglets », « la démo doit être sur Cloudflare »). **Ce fichier fait foi pour toute la V2.** Chaque chantier coche, dans son journal, les exigences de ce fichier qu'il couvre, et dit pourquoi il n'a pas fait celles qui lui revenaient.

## 0. Ce que Blaise veut, en une phrase

Quand on ouvre l'URL (Cloudflare), on tombe sur un **faux navigateur type Chrome** avec plusieurs onglets : l'agent du PO (tableau de bord temps réel, bouton « test en direct », logs, coûts), sa doc et sa présentation, le SaaS de gestion de projet de la startup, et les outils d'où viennent les retours (support, mails, retours clients, back-office…). En **mode live**, un clic fait générer par un agent « demandeur » n tickets, mails et commentaires ; les agents de POpilot se déclenchent sur chaque nouvel élément, ou quand N éléments attendent, et on voit tout se dérouler en temps réel. Le PO valide ensuite, dans un onglet « À valider » façon Medley, les **mises à jour groupées** (diff expliquée) et les **brouillons de réponse aux clients**. Le tout **beau** (couleurs, cards, panneaux latéraux en demi-page comme le backlog de Medley), **complet**, **sécurisé**, **réinitialisable**, et dans un dépôt GitHub propre.

## 1. Nom et identité

- **Nom : POpilot** (« PO » + autopilot) ; signature : « Your backlog on autopilot. » Il remplace « Boussole » partout (interface, doc, deck, dépôt plus tard). Choix de l'orchestrateur, que Blaise peut changer d'un mot ; écartés : Backlog Autopilot (long), Shipwright (ne dit pas l'automatisation), Refinery (idem). Vérifié le 23/11 : aucun outil connu de ce nom (un outil proche s'appelle POPal).
- **La startup cliente garde son nom, Jalon** (SaaS français de gestion de projet, « jalon.app » dans le navigateur) : changer de nom changerait tout le jeu de données et ses 159 retours.
- **Design** : beau et désirable, pas « outil interne ». Couleurs franches, cards, hiérarchie claire, micro-interactions sobres, graphiques. **Panneaux latéraux comme le backlog de Medley** : une liste occupe un tiers, l'élément ouvert s'affiche à côté sur deux tiers, et un sous-élément à côté du sien (1/5, 2/5, 2/5) ; sur un écran étroit, le niveau suivant passe par-dessus avec « ← ». Référence : la page backlog de Medley (§ Groups) et son code.

## 2. Le faux navigateur et ses onglets

| Onglet | Ce que c'est | Priorité |
|---|---|---|
| **POpilot** | Le produit : tableau de bord temps réel (étapes en cours, logs ouvrables, graphiques quanti, coûts, LLMOps), bouton « Lancer un test en direct », les trois blocs du sujet visibles (Comprendre, Arbitrer, Formaliser), « Nouveaux retours », « Demandes », « Groupes », « Tickets » (user stories, V1/V2), « Priorisation », « À valider », « Réglages » | P0 |
| **Doc et présentation** | La doc (démarche, architecture, usage de l'IA, tuto Claude Code) et le deck, lisibles dans l'onglet | P0 |
| **Jalon** (`jalon.app`) | Le SaaS de gestion de projet de la startup, un peu poussé : sidebar (projets, planning Gantt, kanban, charge, rapports, réglages et administration, quelques fonctions IA), avec des données ; c'est là que naissent les commentaires in-app | P0 |
| **Support** (type Zendesk, nom transparent) | Les tickets de support | P0 |
| **Boîte mail** (type Gmail) | Les mails du PO et ceux que l'équipe lui transfère (sales, AM, CS, support) | P0 |
| **Retours clients** (outil tout-en-un) | Commentaires in-app, NPS, formulaires, et retours repérés sur les réseaux sociaux | P0 |
| **Back-office** (interne, volontairement un peu moche) | Tous les clients : plan, ARR, AM, renouvellement, usage, réglages actuels et passés, logs ; c'est là que POpilot enrichit chaque demande | P0 |
| **Analytics** (type Mixpanel) | Usage par fonctionnalité, entonnoirs | P1 |
| Roadmap et tickets de dev | Dans POpilot (« tout en un », préférence de Blaise), pas d'onglets Productboard ou Jira séparés | décidé |

- Chaque outil a **son code et sa base de données à lui**, et ne parle aux autres que par son **API** (et un **MCP** pour Claude Code) : POpilot lit le support, la boîte mail, les retours et le back-office comme de vraies intégrations. Les noms des outils tiers sont transparents (pas de marque copiée : ni logo, ni nom de Zendesk, Gmail ou Mixpanel).
- Le navigateur a une barre d'adresse (URL fictive par outil), des onglets cliquables, et peut ouvrir un lien d'un outil dans l'onglet d'un autre (une preuve de POpilot ouvre le ticket dans l'onglet Support).

## 3. Le mode live et l'orchestration

- **Bouton « Lancer un test en direct »** (onglet POpilot) : un **agent demandeur** fait arriver n éléments variés dans les outils (tickets, mails, commentaires, NPS, une note commerciale…) ; ils apparaissent en direct dans leurs onglets.
- **Déclencheurs**, visibles en temps réel dans le tableau de bord, étape par étape, avec ce qui entre et ce qui sort :
  - à chaque nouvel élément : lecture (y a-t-il une ou des demandes ?), **enrichissement** (client retrouvé dans le back-office : plan, ARR, AM, historique, usage et réglages en rapport ; l'existant : backlog, roadmap, doc), création de **Demandes** qui reprennent la demande **mot pour mot**, rattachement à un **groupe** existant ou nouveau, catégorisation dans les typologies existantes ;
  - quand N éléments attendent (N = la taille du test), ou selon un horaire : regroupement, mise à jour ou création des **tickets** (user stories, critères d'acceptation, contexte, détails techniques, découpage V1/V2), **repriorisation**, **brouillons de réponse**, puis la page « À valider ».
- **Un élément sans demande** (remerciement, facture, bruit) ne crée rien, et le tableau de bord le montre.
- **Déterministe et réinitialisable** : un état « avant » fixe (tickets, mails, roadmap existants), des jeux d'arrivées préparés qui couvrent les cas de bout en bout (une demande qui rejoint un groupe, un nouveau groupe, une repriorisation, un ticket créé, un ticket mis à jour, une demande floue qui appelle une question, un client à AM, un bruit, une injection), toujours les mêmes ; **« Réinitialiser »** remet tout à l'état avant, commentaires et validations compris. En plus, en option, une génération libre par l'IA (non déterministe, dite comme telle).
- **Chaque visiteur a son propre monde** (pas de backlog qui explose quand plusieurs personnes de Thiga testent en même temps).

## 4. Comprendre : les réponses aux clients

- Pour chaque demande, un **brouillon de réponse** au client, à valider avant tout envoi (rien n'est envoyé pour de vrai dans la démo) :
  - canal interne non sensible (support interne, mail d'un collègue) : réponse directe proposée ;
  - client sensible ou suivi par un AM : le brouillon va à l'AM, pas au client ;
  - client self-serve non sensible dont on a l'e-mail : « C'est noté… » (ton des réponses de Medley) ;
  - **demande floue** (plusieurs besoins ou solutions possibles derrière) : une question ouverte et facile à répondre, avec les hypothèses de besoin proposées (exemple de Blaise : « fermer telle fonctionnalité aux non-admins ! » → « est-ce que des gens ont cassé quelque chose sans le vouloir ? ou sans pouvoir revenir en arrière ? ou faudrait-il une validation par vous avant ? »), pensées pour être généralisables et productisables.

## 5. Arbitrer et Formaliser

- Scoring et frameworks (RICE, MoSCoW, score pondéré) déjà là ; à ajouter : l'horizon (court, moyen, long terme) et la **justification notée** sur chaque ticket.
- Tickets : user story, critères d'acceptation, contexte, détails techniques, découpage en versions (V1, V2…), et une **estimation de complexité en coût Claude** estimé au réel, par version, comme dans Medley.
- **Équilibre** : une demande qui arrive aujourd'hui ne prend pas le pas sur les cent d'avant ; le ticket reste cohérent avec l'ensemble des demandes liées (règle écrite dans la doc des agents).

## 6. « À valider », comme dans Medley

- Un onglet avec la **liste des groupes**, un **groupe en vue détail**, un **élément en vue détail** (panneaux latéraux 1/3–2/3, puis 1/5–2/5–2/5), et pour chacun : **valider le groupe**, **valider un élément**, **commenter** (un commentaire devient une suite, sans bloquer la validation).
- Deux familles :
  - **Brouillons de réponse** aux clients (à valider avant envoi) ;
  - **« Updates à valider »** : depuis la dernière validation, par groupes cohérents (« Nouveaux bugs », « Droits d'administration », …) : quelles nouvelles demandes, avec quel contexte, ont rejoint quelles demandes existantes, et quels tickets ont été créés ou mis à jour (contenu, priorité). Écrit en Markdown, en mode diff mais expliqué (avant / après), centré sur le nouveau et remis dans son contexte, avec des liens vers chaque demande, groupe et ticket.
- Un onglet **« Nouveaux retours »** pour voir les nouveaux messages, leur contexte et ce à quoi ils ont été rattachés (pas à valider un par un).

## 7. Claude Code fait le gros du travail

- **Pas cher** (lire un retour, enrichir, brouillon simple) : par l'API Claude, en temps réel.
- **Cher** (regroupement, tickets et user stories, repriorisation, revue hebdomadaire) : prévu pour le **Claude Code du PO**, qui passe par le **MCP** de POpilot (et jamais en direct dans le code ou la base des outils tiers : par leur MCP ou par Claude in Chrome), selon un horaire (N fois par semaine pour l'opérationnel, une fois par semaine pour la revue). Dans la démo en ligne, sans Claude Code branché, ces étapes passent par l'API, dans les plafonds ci-dessous, ou sont rejouées.
- **Un tuto d'installation guidée** : brancher son Claude Code sur POpilot (URL du MCP, jeton), puis les étapes à suivre ; dans l'onglet Doc et dans le dépôt.

## 8. Cloudflare, sécurité, coûts

- La démo et la doc sur **Cloudflare** (compte de Blaise, comme Medley), URL partageable ; le code sur un **GitHub** qu'on enverra à Thiga.
- **La clé d'API reste côté serveur** (secret Cloudflare), jamais dans le navigateur ; les appels payants passent par un garde : **20 $ par jour, 50 $ par semaine au plus**, **alerte par mail à 60 %** (à l'adresse de Blaise, cas inscrit à son journal des alertes) ; au-delà, la démo passe en rejeu, et le dit.
- Accès à la génération libre et aux appels réels protégé (code d'accès) ; la visite simple et le rejeu, ouverts.
- **Budgets (Blaise, 23/11)** : les agents de développement (Claude Code, sur le forfait) sans limite pratique ; les appels du produit à l'API Claude pendant le développement (tests, réenregistrements) : de 30 à 60 $ au total selon les besoins, sans appel inutile (24,28 $ dépensés avant la V2) ; en production, les plafonds ci-dessus.

## 9. Doc, présentation, qualité

- Le deck refait en beau, aux couleurs de POpilot, et visible dans l'onglet Doc ; la doc `.md` dans le dépôt.
- La démarche dit ce qui a été délégué à l'IA et ce que Blaise a vérifié (sa relecture, sa remise en cause de Haiku, ce retour du 23/11).
- QA à plusieurs niveaux (tests unitaires, e2e du parcours, rejeu, revue visuelle, revue « jury »), sans son, Mac ménagé.

## 10. Ce qui est réutilisé de la V1

Le cœur (`src/core` : calculs, contrôles, scores, diff), les pipelines IA et leurs évals, le jeu de données et sa vérité terrain, les réponses enregistrées quand les consignes ne changent pas, la doc de démarche. La V1 reste jouable (étiquette git `v1-boussole`) tant que la V2 n'est pas prête : c'est le plan B si la restitution tombe avant.
