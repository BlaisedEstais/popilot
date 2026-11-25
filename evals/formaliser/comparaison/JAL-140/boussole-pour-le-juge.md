Titre : Notifications : réglage par projet, sans doublon Slack, résumé quotidien

En tant que membre de nombreux projets qui reçoit les notifications de tous, je veux choisir projet par projet si et par quel canal je suis notifié, et regrouper mes e-mails en un résumé quotidien, afin de recevoir moins d’e-mails, sans doublon avec Slack.

Situation : quand je suis membre de nombreux projets et je reçois les notifications de tous, parfois en double avec Slack.

Contexte : 3 retours de 3 comptes clients (1 Business, 2 Pro), pour un ARR de 8 280 €, décrivent trop de notifications. Chez Horizon Syndic, un gestionnaire membre de 34 projets veut en couper certains sans tout couper [FB-0067] ; Pollen RP demande un mail par jour [FB-0038] ; Pixelune reçoit tout en double depuis le branchement de Slack [FB-0105]. Écart avec JAL-140 : l’item ne couvre pas le choix du canal par projet demandé par [FB-0105] ; la story l’inclut et JAL-140 devient deux tranches du découpage.

Critères d’acceptation :
```gherkin
# Preuves : FB-0067
@nominal
Scénario: Couper les notifications d’un seul projet
  Étant donné que la personne est membre de 34 projets
  Et elle a coupé les notifications du projet Copropriété A
  Quand une tâche du projet Copropriété A est modifiée
  Alors elle ne reçoit aucun e-mail pour cette modification
  Et elle reçoit toujours les notifications de ses autres projets

# Preuves : FB-0105
@nominal
Scénario: Ne plus recevoir d’e-mail pour un projet suivi dans Slack
  Étant donné que le projet est relié à un canal Slack
  Et la personne a choisi de ne plus être notifiée par e-mail pour ce projet
  Quand un commentaire est ajouté sur une tâche du projet
  Alors le commentaire est publié dans le canal Slack
  Et la personne ne reçoit aucun e-mail pour ce commentaire

# Preuves : FB-0038, FB-0067
@nominal
Scénario: Recevoir un résumé quotidien regroupé par projet
  Étant donné que la personne a choisi le résumé quotidien par e-mail
  Et des événements ont eu lieu la veille sur trois de ses projets
  Quand le résumé quotidien est envoyé à 8 h
  Alors elle reçoit un seul e-mail listant chacun de ces événements, regroupés par projet

# Preuves : FB-0038
@cas-limite
Scénario: Pas de résumé un jour sans événement
  Étant donné que la personne a choisi le résumé quotidien par e-mail
  Et aucun événement n’a eu lieu la veille sur ses projets notifiés
  Quand l’heure d’envoi du résumé quotidien arrive
  Alors elle ne reçoit aucun e-mail

# Preuves : FB-0105
@erreur
Scénario: Lien Slack révoqué pour un projet sans e-mail
  Étant donné que la personne a coupé les e-mails d’un projet relié à un canal Slack
  Et le lien entre le projet et le canal Slack a été révoqué
  Quand une tâche du projet lui est assignée
  Alors un message dans l’appli lui indique que le lien Slack du projet est rompu
```

Règles :
- Les réglages sont propres à chaque personne et à chaque projet ; ils ne changent rien pour les autres membres.
- Sans réglage explicite, une personne garde le comportement actuel : toutes les notifications de ses projets par e-mail.
- Le résumé quotidien remplace les e-mails par événement des projets concernés, sauf exceptions décidées en affinage.
- Les types d’événements concernés sont l’assignation, le commentaire, le changement de statut et le changement d’échéance d’une tâche.
- Les messages publiés dans un canal Slack restent régis par le lien projet-canal, pas par les réglages individuels.

Cas limites :
- La personne est retirée d’un projet entre un événement et l’envoi du résumé quotidien.
- La personne change ses réglages en cours de journée alors que des événements attendent le résumé.
- Le projet est archivé ou supprimé alors que des événements attendent le résumé.

Hors périmètre :
- Réglages des notifications push de l’appli mobile.
- Notifications dans Microsoft Teams (JAL-141).
- Choix des événements publiés dans le canal Slack d’un projet.

Dépendances :
- Intégration Slack livrée (JAL-127) : le choix du canal s’appuie sur le lien projet-canal existant.

Questions ouvertes :
- Confirmez-vous l’envoi du résumé quotidien à 8 h, heure du fuseau de la personne, ou faut-il laisser l’heure au choix ?
- Quand le lien Slack est révoqué, faut-il rétablir automatiquement les e-mails de la personne, ou seulement l’avertir ?
- Les assignations et mentions directes doivent-elles partir immédiatement, même pour une personne au résumé quotidien ?
- Les quatre types d’événements proposés suffisent-ils, et le réglage par projet reste-t-il tout ou rien plutôt que par type ?
- Faut-il un réglage groupé pour couper plusieurs projets d’un coup, vu les 34 projets cités par Horizon Syndic ?

Estimation : 8 points (confiance moyenne). 8 points, contre 5 au backlog : désaccord, car le choix du canal par projet contre les doublons Slack et e-mail [FB-0105] s’ajoute au périmètre de JAL-140.
- plus grosse que JAL-115 (5 points) : Au-delà d’un filtrage de données, il faut stocker des préférences, modifier l’envoi existant et planifier un e-mail agrégé.
- comparable à JAL-131 (8 points) : Même ordre de risque : une logique en cascade (préférences, canal, résumé) qui touche un mécanisme déjà en production.
- plus petite que JAL-127 (13 points) : Pas de nouvelle intégration externe ni d’OAuth, on réutilise le lien Slack existant.
Facteurs de complexité : Envoi planifié et agrégation par personne ; Interaction avec le lien Slack existant ; Fuseaux horaires et heure d’envoi ; Migration des préférences actuelles

Découpage (motif SPIDR : Règles) : La story dépasse le périmètre estimé de JAL-140 ; chaque règle de filtrage (projet, canal, moment d’envoi) apporte seule de la valeur et la coupure par projet peut sortir d’abord.
1. Couper les notifications projet par projet (3 points) : Réglage tout ou rien par personne et par projet, appliqué aux e-mails (première moitié de JAL-140).
2. Ne plus recevoir d’e-mail pour un projet suivi dans Slack (3 points) : Choix du canal e-mail par projet relié à Slack, avec avertissement si le lien est révoqué.
3. Résumé quotidien par e-mail (3 points) : E-mail quotidien agrégé par projet, remplaçant les e-mails par événement, non envoyé les jours sans événement (seconde moitié de JAL-140).
