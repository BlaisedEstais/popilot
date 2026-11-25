Titre : Appli mobile : consulter et saisir sans réseau, synchroniser au retour

En tant que technicien qui intervient en sous-sol, tunnel ou zone blanche, je veux consulter mes tâches et le planning, cocher des tâches, saisir comptes rendus et temps sans réseau, puis les retrouver synchronisés, afin de ne plus perdre de saisie ni revenir au papier sur les sites sans couverture.

Situation : quand j’arrive en chaufferie, en cave ou en tunnel et l’appli perd le réseau alors que je dois consulter ou renseigner mon intervention.

Contexte : Le besoin revient dans 6 retours de 5 comptes clients (2 Business, 3 Pro), pour un ARR de 31 440 €. Ferrovia Maintenance (70 sièges) a perdu deux comptes rendus d’intervention à cause d’une coupure en cours de saisie et revient au papier [FB-0133] ; Domotiq Services pose le hors-ligne comme condition pour équiper ses 40 techniciens [FB-0072]. Sans réseau, rien ne s’affiche [FB-0139] et l’appli « ne sert à rien » [FB-0015], y compris pour cocher une tâche [FB-0093]. L’item JAL-124 ne cite pas les comptes rendus d’intervention, que les verbatims demandent : la story les inclut, sous forme de commentaire de tâche.

Critères d’acceptation :
```gherkin
# Preuves : FB-0139, FB-0015
@nominal
Scénario: Consulter tâches et planning sans réseau
  Étant donné que le technicien a ouvert l’appli avec du réseau dans les dernières 24 heures
  Et son téléphone n’a plus aucune connexion
  Quand il consulte ses tâches et le planning de ses projets
  Alors il voit ses tâches assignées et le planning des 14 prochains jours
  Et il voit la date et l’heure de la dernière synchronisation

# Preuves : FB-0093
@nominal
Scénario: Tâches cochées hors-ligne synchronisées au retour du réseau
  Étant donné que le technicien a coché 2 tâches sans réseau
  Quand le réseau revient
  Alors les 2 tâches sont terminées sur le serveur en moins de 60 secondes
  Et ses collègues les voient terminées dans l’application web

# Preuves : FB-0072, FB-0133
@nominal
Scénario: Compte rendu et temps hors-ligne synchronisés au retour du réseau
  Étant donné que le technicien a saisi un compte rendu et 3 h de temps sans réseau
  Quand le réseau revient
  Alors le compte rendu et les 3 h sont enregistrés sur le serveur en moins de 60 secondes
  Et ils portent l’heure de saisie d’origine

# Preuves : FB-0133
@cas-limite
Scénario: Coupure du réseau pendant la saisie d’un compte rendu
  Étant donné que le technicien rédige un compte rendu d’intervention avec du réseau
  Quand le réseau se coupe avant qu’il ait terminé
  Alors il termine et enregistre son compte rendu sans perte de texte
  Et le compte rendu apparaît comme en attente de synchronisation

# Preuves : FB-0133, FB-0072
@erreur
Scénario: Tâche modifiée par un collègue pendant la saisie hors-ligne
  Étant donné que le technicien a modifié le statut d’une tâche sans réseau
  Et un collègue a modifié la même tâche entre-temps depuis le web
  Quand la synchronisation s’exécute au retour du réseau
  Alors le technicien est averti du conflit sur cette tâche
  Et la tâche garde côté serveur le statut saisi par le collègue
  Et la saisie du technicien reste consultable sur son téléphone
```

Règles :
- Aucune saisie faite hors-ligne n’est supprimée du téléphone avant confirmation de son enregistrement par le serveur.
- Les saisies hors-ligne sont envoyées dans l’ordre où elles ont été faites, avec leur heure de saisie d’origine.
- Le technicien voit à tout moment s’il est hors-ligne et combien de saisies attendent la synchronisation.
- Un conflit n’écrase jamais une modification faite sur le serveur entre-temps : l’utilisateur hors-ligne en est averti.

Cas limites :
- Le téléphone reste plusieurs jours sans réseau avec de nombreuses saisies en attente.
- L’appli est fermée ou le téléphone redémarre avant la synchronisation.
- La session expire pendant la période hors-ligne, cas signalé sur Android [FB-0094].
- Une saisie vise une tâche supprimée ou un projet retiré pendant la période hors-ligne : le serveur la refuse, elle reste sur le téléphone avec la raison.

Hors périmètre :
- Créer des projets ou modifier le planning (dates, dépendances) hors-ligne.
- Une fiche d’intervention dédiée, distincte du commentaire de tâche : story séparée si l’équipe la confirme.
- Les photos et fichiers joints hors-ligne, ainsi que le hors-ligne de l’application web.

Dépendances :
- JAL-151 : déconnexions intempestives sur Android [FB-0094], à corriger pour que la session tienne pendant une période hors-ligne.

Questions ouvertes :
- L’équipe confirme-t-elle ces valeurs : planning des 14 prochains jours, ouverture avec réseau dans les 24 dernières heures, synchronisation en moins de 60 secondes ?
- Le commentaire de tâche suffit-il comme compte rendu, ou faut-il une fiche d’intervention dédiée, traitée dans une story préalable ?
- L’équipe valide-t-elle la règle de conflit proposée : la valeur du serveur est conservée, et la saisie hors-ligne reste consultable avec un avertissement ?
- Quel périmètre garder en mémoire : seulement les tâches assignées au technicien, ou tous les projets dont il est membre ?
- Combien de jours une saisie peut-elle rester en attente avant que le technicien soit alerté ?

Estimation : 13 points (confiance faible). L’équipe n’a pas encore estimé l’item : 13 points, avec une confiance faible tant que la règle de conflit et le périmètre en mémoire ne sont pas tranchés. Les tranches totalisent 18 points, plus d’un quart au-dessus, car chacune doit être livrable seule et la tranche 2 porte toute la file de synchronisation.
- comparable que JAL-127 (13 points) : Même ampleur : plusieurs parcours, une couche technique nouvelle (stockage local et file de synchronisation) et beaucoup de cas d’échec à tester.
- plus grosse que JAL-131 (8 points) : Plus gros : en plus d’un recalcul, il faut un cache local, une file d’envoi et la gestion des conflits sur iOS et Android.
- plus grosse que JAL-121 (8 points) : Plus de risques et d’inconnues qu’un import de fichier : réseau instable, conflits, sessions expirées, deux plateformes.
Facteurs de complexité : Stockage local sur iOS et Android ; File de synchronisation fiable ; Résolution des conflits ; Session expirée hors-ligne ; Tests de coupure réseau

Découpage (paths) : À 13 points, la story dépasse la moitié d’un sprint. La consultation seule répond déjà à une partie des retours et réduit le risque.
1. Consulter tâches et planning sans réseau (5 points) : Mise en mémoire des tâches assignées et du planning, consultation hors-ligne et indicateur hors-ligne ; comparable à JAL-115.
2. Cocher des tâches hors-ligne et synchroniser (8 points) : File de synchronisation commune, envoi au retour du réseau et règle de conflit sur le statut ; comparable à JAL-121.
3. Saisir comptes rendus et temps hors-ligne (5 points) : Comptes rendus (commentaires de tâche) et temps saisis hors-ligne via la file, conservés en cas de coupure, refus serveur signalé ; comparable à JAL-115.
