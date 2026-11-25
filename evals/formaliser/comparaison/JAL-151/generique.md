# JAL-151 : Déconnexions intempestives sur l'application Android

## User story

**En tant que** technicien terrain utilisant l'application sur Android,
**je veux** rester connecté à l'application d'une ouverture à l'autre, tant que ma session est valide,
**afin de** ne pas devoir ressaisir mon mot de passe plusieurs fois par jour, notamment sur un chantier où je n'ai pas les mains libres.

## Contexte

- **Symptôme** : depuis la version 3.4 (20/10/2026), certains utilisateurs Android doivent se reconnecter plusieurs fois par jour. Le jeton de session n'est pas rafraîchi.
- **Ancienneté** : le bug dure depuis plus de 5 semaines. Il touche au moins 2 clients, dont Thermique Ouest Services avec 2 retours, et il apparaît maintenant dans un retour NPS.
- **Indice technique (FB-0075)** : le problème est signalé sur un appareil **Xiaomi**. Les surcouches constructeur (MIUI/HyperOS) gèrent la batterie de façon agressive et tuent souvent les processus en arrière-plan. Il faut vérifier si le rafraîchissement du jeton dépend d'une tâche en arrière-plan ou du redémarrage de l'application.
- **Comportement attendu** : seule l'expiration réelle de la session ou une déconnexion volontaire doit entraîner une reconnexion.

## Critères d'acceptation

```gherkin
Fonctionnalité: Maintien de la session sur l'application Android

  Contexte:
    Étant donné un utilisateur authentifié sur l'application Android en version corrigée
    Et sa session (jeton de rafraîchissement) est encore valide

  Scénario: Réouverture de l'application après fermeture
    Étant donné que l'utilisateur a fermé l'application
    Quand il rouvre l'application
    Alors il accède directement à l'écran d'accueil
    Et aucune saisie de mot de passe ne lui est demandée

  Scénario: Rafraîchissement transparent du jeton d'accès expiré
    Étant donné que le jeton d'accès de l'utilisateur a expiré
    Quand l'application effectue un appel au serveur
    Alors le jeton d'accès est rafraîchi automatiquement
    Et l'appel initial aboutit sans action de l'utilisateur
    Et l'utilisateur n'est pas déconnecté

  Scénario: Application tuée par le système (gestion batterie constructeur)
    Étant donné que le système Android a arrêté le processus de l'application en arrière-plan
    Et que le jeton d'accès a expiré pendant cet arrêt
    Quand l'utilisateur rouvre l'application
    Alors le jeton est rafraîchi au démarrage
    Et l'utilisateur reste connecté

  Scénario: Plusieurs appels simultanés avec un jeton expiré
    Étant donné que le jeton d'accès a expiré
    Quand l'application émet plusieurs appels au serveur en même temps
    Alors un seul rafraîchissement du jeton est effectué
    Et tous les appels aboutissent avec le nouveau jeton
    Et l'utilisateur n'est pas déconnecté

  Scénario: Échec du rafraîchissement dû à l'absence de réseau
    Étant donné que l'appareil n'a pas de connexion réseau
    Et que le jeton d'accès a expiré
    Quand l'application tente de rafraîchir le jeton
    Alors l'utilisateur n'est pas déconnecté
    Et le rafraîchissement est retenté au retour du réseau

  Scénario: Session réellement expirée
    Étant donné que le jeton de rafraîchissement de l'utilisateur a expiré ou a été révoqué
    Quand l'utilisateur ouvre l'application
    Alors l'écran de connexion s'affiche
    Et un message indique que la session a expiré

  Scénario: Déconnexion volontaire
    Quand l'utilisateur se déconnecte depuis l'application
    Alors ses jetons sont supprimés de l'appareil
    Et la réouverture de l'application affiche l'écran de connexion
```

**Critères complémentaires (non fonctionnels) :**
- Tests réalisés sur au moins un appareil Xiaomi (MIUI/HyperOS), un Samsung et un Android « stock » (Pixel ou émulateur), avec les versions Android supportées.
- Tests réalisés avec l'optimisation de batterie constructeur activée.
- Non-régression vérifiée sur iOS si le code d'authentification est partagé.
- Jetons stockés de façon sécurisée (Android Keystore / EncryptedSharedPreferences). La correction ne doit pas affaiblir ce stockage.
- Ajout d'un suivi technique (logs ou analytics) des échecs de rafraîchissement et des déconnexions non volontaires, pour confirmer la résolution en production.

## Hors périmètre

- **Mode hors ligne** : FB-0094 mentionne aussi « toujours rien sans réseau ». Ce besoin est distinct de ce bug et doit être tracé dans un item séparé, ou rattaché à l'item existant s'il y en a un. Le scénario « absence de réseau » ci-dessus garantit seulement qu'une coupure réseau ne provoque pas de déconnexion.
- Toute évolution de la durée de session ou de la politique de sécurité. On restaure le comportement d'avant la 3.4.

## Estimation : **5 points** (proposition, à challenger avec l'équipe)

L'équipe estime le bug à 3 points. Je propose 5 pour les raisons suivantes :
- **La cause racine ne semble pas confirmée.** Plusieurs pistes sont possibles : régression dans l'intercepteur de rafraîchissement, accès concurrents, perte du stockage des jetons, processus tué par le constructeur.
- **Le bug est spécifique à certains appareils** (« certains utilisateurs », Xiaomi). La reproduction et les tests sur plusieurs modèles prennent du temps.
- **Il faut ajouter le suivi technique** des déconnexions non volontaires.

👉 **Si l'équipe a déjà identifié la cause** (par exemple via un diff entre la 3.3 et la 3.4) et qu'il s'agit d'une correction localisée, **3 points restent cohérents**. Sinon, une courte investigation en tout début de sprint permettra de confirmer l'estimation.

## Points à clarifier avant le sprint

1. Quelle proportion d'utilisateurs Android est touchée, et sur quels modèles et versions d'Android ? Les données de crash et analytics peuvent répondre.
2. Qu'est-ce qui a changé dans la gestion de l'authentification entre la 3.3 et la 3.4 ?
3. Quelles sont les durées de vie actuelles des jetons d'accès et de rafraîchissement ? Elles sont nécessaires pour bien tester les scénarios.

## Priorité et communication

Ce bug impacte directement le quotidien des techniciens et pèse déjà sur le NPS. Je recommande de le traiter **en priorité haute au prochain sprint**, avec si possible un correctif livré hors cycle. Une fois la correction déployée, il faudra **recontacter Moreau Électricité et Thermique Ouest Services** pour les informer et confirmer la résolution. Pour Thermique Ouest Services, ce sera l'occasion de leur indiquer que le sujet hors ligne est suivi séparément.
