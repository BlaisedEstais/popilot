Titre : Android : rester connecté à l’appli sans retaper son mot de passe

En tant que conducteur de travaux qui ouvre l’appli Android sur chantier, je veux retrouver ma session ouverte à chaque ouverture de l’appli, sans ressaisir mon mot de passe, afin de accéder à l’appli sur chantier sans retaper mon mot de passe, même les mains sales.

Situation : quand j’ouvre l’appli sur mon téléphone Android au chantier.

Contexte : Depuis l’appli mobile 3.4 du 20/10/2026, des utilisateurs Android doivent ressaisir leur mot de passe tous les jours, voire à chaque ouverture [FB-0071] [FB-0075] [FB-0094]. Sur chantier, c’est un vrai frein : « C'est pénible quand on a les mains sales » [FB-0075]. Boussole compte 3 retours de 2 comptes Pro, pour 2 400 € d’ARR, entre le 23/10/2026 et le 03/11/2026. La cause identifiée dans JAL-151 est un jeton de session non rafraîchi ; la demande hors-ligne citée dans [FB-0094] relève de JAL-124.

Critères d’acceptation :
```gherkin
# Preuves : FB-0071, FB-0094
@nominal
Scénario: Session conservée à la réouverture le lendemain
  Étant donné que le conducteur s’est connecté hier à l’appli Android corrigée
  Et il ne s’est pas déconnecté lui-même
  Quand il rouvre l’appli le lendemain avec du réseau
  Alors il voit ses tâches sans qu’on lui demande son mot de passe

# Preuves : FB-0075
@cas-limite
Scénario: Appli fermée par le système sur un Xiaomi
  Étant donné que le conducteur est connecté sur un téléphone Xiaomi
  Et le système a fermé l’appli en arrière-plan
  Quand il rouvre l’appli le jour même avec du réseau
  Alors sa session est conservée sans saisie de mot de passe
  Et ses tâches s’affichent en moins de 3 secondes

# Preuves : FB-0094
@erreur
Scénario: Échec du rafraîchissement faute de réseau
  Étant donné que le jeton d’accès du conducteur a expiré
  Et le téléphone n’a pas de réseau
  Quand il ouvre l’appli
  Alors il voit un message indiquant l’absence de connexion
  Mais l’écran de connexion ne lui est pas proposé

# Preuves : FB-0094
@cas-limite
Scénario: Session retrouvée au retour du réseau
  Étant donné que l’appli affiche le message d’absence de connexion avec un jeton expiré
  Quand le réseau revient
  Alors la session est prolongée sans saisie de mot de passe
  Et ses tâches s’affichent en moins de 3 secondes

@erreur
Scénario: Session révoquée par l’administrateur
  Étant donné que l’administrateur du compte a désactivé l’accès du conducteur
  Quand le conducteur ouvre l’appli avec du réseau
  Alors il voit un message indiquant que sa session a pris fin
  Et l’écran de connexion lui est proposé
```

Règles :
- La session se prolonge sans action de l’utilisateur tant qu’il utilise l’appli au moins une fois tous les 30 jours.
- Une panne réseau ou un serveur injoignable ne déconnecte jamais l’utilisateur.
- Seuls la déconnexion volontaire, la révocation, le changement de mot de passe ou l’inactivité prolongée imposent une nouvelle connexion.
- La fermeture de l’appli par le système Android ne met pas fin à la session.

Cas limites :
- Deux rafraîchissements simultanés au réveil de l’appli, l’un invalidant l’autre.
- Utilisateurs déjà déconnectés par la 3.4 qui mettent à jour l’appli.
- Changement de mot de passe depuis l’appli web pendant une session mobile ouverte.

Hors périmètre :
- Le mode hors-ligne (consultation et saisie sans réseau), traité par JAL-124.
- Le déverrouillage par empreinte ou visage, à discuter séparément.
- Les déconnexions sur iOS, non signalées dans les retours.

Questions ouvertes :
- Confirmez-vous 30 jours d’inactivité comme durée maximale de session mobile ?
- Le seuil de 3 secondes pour afficher les tâches après rafraîchissement de session convient-il ?
- Une investigation limitée à une demi-journée suffit-elle pour vérifier le rôle des surcouches Xiaomi dans les déconnexions ?
- Faut-il vérifier que l’appli iOS gère la session de la même façon, ou attendre des retours ?

Estimation : 3 points (confiance faible). Correctif ciblé du rafraîchissement de session à 3 points, d’accord avec le backlog, avec une investigation Xiaomi bornée à une demi-journée ; si elle révèle une seconde cause, réestimer.
- comparable à JAL-112 (3 points) : Changement de taille comparable, localisé dans un seul module (gestion du jeton).
- plus grosse que JAL-109 (2 points) : Touche la sécurité des sessions et demande des tests d’expiration, de réseau absent et de révocation.
- plus petite que JAL-115 (5 points) : Pas de nouvelle fonctionnalité ni de format à concevoir, seulement corriger le cycle de vie du jeton.
Facteurs de complexité : Rôle des surcouches Xiaomi inconnu ; Concurrence des rafraîchissements de jeton ; Tests d’expiration longs à reproduire
