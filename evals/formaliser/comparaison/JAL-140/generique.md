# JAL-140 : Réglages de notifications par projet et résumé quotidien

## User story

**En tant que** membre d’un ou plusieurs projets,
**je veux** choisir pour chaque projet si je reçois des notifications et sur quel canal (e-mail, Slack), et pouvoir regrouper mes e-mails en un résumé quotidien,
**afin de** ne recevoir que les notifications utiles, sans doublon entre canaux.

### Contexte et valeur

Trois clients décrivent trois aspects du même problème de surcharge :

| Retour | Problème | Réponse dans la story |
|---|---|---|
| FB-0067 · Horizon Syndic | Membre de 34 projets, reçoit tout. Veut en couper certains sans tout couper. | Activation et désactivation **par projet** |
| FB-0105 · Pixelune | Doublons Slack + e-mail depuis l’intégration Slack | Choix du **canal par projet** |
| FB-0038 · Pollen RP | Trop d’e-mails unitaires | **Résumé quotidien** par e-mail |

⚠️ **Écart de périmètre** : la description actuelle de JAL-140 ne mentionne pas le choix du canal Slack ou e-mail. C’est pourtant la demande explicite de Pixelune, et le besoin client parle d’« éviter les doublons ». Je l’intègre ici, ce qui a un impact sur l’estimation (voir plus bas).

## Règles de gestion

- **RG1** : pour chaque projet dont il est membre, l’utilisateur choisit un mode de réception parmi :
  - **Aucune** ;
  - **E-mail** ;
  - **Slack** (proposé seulement si l’intégration Slack est connectée) ;
  - **E-mail + Slack**.
- **RG2** : dans les préférences générales, l’utilisateur choisit une fréquence d’e-mail : **Immédiat** (un e-mail par événement) ou **Résumé quotidien**.
- **RG3** : le résumé quotidien regroupe les événements des projets dont le canal inclut l’e-mail. Il est classé par projet et envoyé une fois par jour à 8 h, dans le fuseau horaire de l’utilisateur.
- **RG4** : aucun résumé n’est envoyé s’il n’y a eu aucun événement depuis le précédent.
- **RG5** : valeurs par défaut. Les réglages existants sont conservés, il n’y a pas de régression. Quand un utilisateur rejoint un nouveau projet, le canal appliqué est « E-mail » ou « E-mail + Slack » selon son état actuel, en fréquence immédiate.
- **RG6** : un changement de réglage s’applique aux événements suivants. Il n’est pas rétroactif.

## Critères d’acceptation

```gherkin
Fonctionnalité: Réglages de notifications par projet et résumé quotidien

  Contexte:
    Étant donné que je suis connecté
    Et que je suis membre des projets "Copro A" et "Copro B"

  # --- Réglages par projet (FB-0067) ---

  Scénario: Désactiver les notifications d'un seul projet
    Étant donné que le projet "Copro A" est en mode "E-mail"
    Et que le projet "Copro B" est en mode "E-mail"
    Quand je règle le projet "Copro A" sur "Aucune"
    Et qu'un événement survient sur "Copro A"
    Et qu'un événement survient sur "Copro B"
    Alors je ne reçois aucune notification pour "Copro A"
    Et je reçois une notification par e-mail pour "Copro B"

  Scénario: Les réglages existants sont conservés après la mise en production
    Étant donné que je recevais les notifications par e-mail avant la mise en production
    Quand j'ouvre mes préférences de notification
    Alors chacun de mes projets est réglé sur "E-mail"
    Et la fréquence des e-mails est "Immédiat"

  Scénario: Réglage par défaut d'un nouveau projet
    Étant donné que l'intégration Slack n'est pas connectée
    Quand je suis ajouté au projet "Copro C"
    Alors le projet "Copro C" est réglé sur "E-mail" dans mes préférences

  # --- Choix du canal, sans doublon (FB-0105) ---

  Scénario: Recevoir un projet uniquement sur Slack
    Étant donné que l'intégration Slack est connectée
    Et que le projet "Copro A" est réglé sur "Slack"
    Quand un événement survient sur "Copro A"
    Alors je reçois la notification sur Slack
    Et je ne reçois aucun e-mail pour cet événement

  Scénario: Recevoir un projet sur les deux canaux par choix explicite
    Étant donné que l'intégration Slack est connectée
    Et que le projet "Copro A" est réglé sur "E-mail + Slack"
    Quand un événement survient sur "Copro A"
    Alors je reçois la notification sur Slack
    Et je reçois la notification par e-mail

  Scénario: Le canal Slack n'est pas proposé sans intégration
    Étant donné que l'intégration Slack n'est pas connectée
    Quand j'ouvre les réglages du projet "Copro A"
    Alors seules les options "Aucune" et "E-mail" sont proposées

  # --- Résumé quotidien (FB-0038) ---

  Scénario: Recevoir un résumé quotidien au lieu d'e-mails unitaires
    Étant donné que ma fréquence d'e-mail est "Résumé quotidien"
    Et que les projets "Copro A" et "Copro B" sont réglés sur "E-mail"
    Et que 3 événements surviennent sur "Copro A" et 2 sur "Copro B" dans la journée
    Quand il est 8 h dans mon fuseau horaire le lendemain
    Alors je reçois un seul e-mail de résumé
    Et ce résumé liste les 5 événements regroupés par projet
    Et je n'ai reçu aucun e-mail unitaire pour ces événements

  Scénario: Le résumé exclut les projets qui ne passent pas par l'e-mail
    Étant donné que ma fréquence d'e-mail est "Résumé quotidien"
    Et que le projet "Copro A" est réglé sur "Slack"
    Et que le projet "Copro B" est réglé sur "E-mail"
    Quand des événements surviennent sur les deux projets
    Alors le résumé quotidien ne contient que les événements de "Copro B"

  Scénario: Pas de résumé vide
    Étant donné que ma fréquence d'e-mail est "Résumé quotidien"
    Et qu'aucun événement n'est survenu sur mes projets depuis le dernier résumé
    Quand il est 8 h dans mon fuseau horaire
    Alors je ne reçois aucun e-mail de résumé

  Scénario: Le résumé quotidien n'affecte pas Slack
    Étant donné que ma fréquence d'e-mail est "Résumé quotidien"
    Et que le projet "Copro A" est réglé sur "E-mail + Slack"
    Quand un événement survient sur "Copro A"
    Alors je reçois immédiatement la notification sur Slack
    Et l'événement figure dans mon prochain résumé quotidien
```

## Estimation : **8 points** (contre 5 actuellement)

**Justification**
- L’estimation à 5 portait sur le périmètre initial : réglages par projet et résumé. L’ajout du **choix de canal** (routage Slack ou e-mail par projet) touche le moteur d’envoi des notifications et l’intégration Slack.
- Le **résumé quotidien** demande un job planifié par fuseau horaire, l’accumulation des événements, un nouveau gabarit d’e-mail, et la gestion des cas limites : résumé vide, changement de réglage en cours de journée.
- Il faut aussi migrer les préférences existantes sans régression (RG5).

💡 **Recommandation : découper la story** pour livrer de la valeur plus tôt et réduire le risque :

| Story | Contenu | Estimation | Clients servis |
|---|---|---|---|
| JAL-140a | Réglages par projet et choix du canal (Aucune / E-mail / Slack / Les deux) | 5 | Horizon Syndic, Pixelune |
| JAL-140b | Résumé quotidien par e-mail | 3 à 5 | Pollen RP |

JAL-140a règle déjà deux retours sur trois, dont le cas le plus douloureux (34 projets).

## Questions ouvertes à trancher avant le sprint

1. **Notifications critiques** : les mentions directes ou les assignations doivent-elles contourner le résumé quotidien et rester immédiates ?
2. **Heure du résumé** : 8 h fixe ou configurable par l’utilisateur ? La proposition est fixe pour cette V1.
3. **Grain du réglage** : par projet uniquement, ou aussi par type d’événement (commentaire, statut, assignation) ? Je propose de le traiter hors périmètre ici.
4. **Actions groupées** : avec 34 projets, Horizon Syndic aura besoin d’un « tout désactiver / tout activer ». À prévoir dans JAL-140a ou dans une story dédiée ?
5. **Valeur par défaut avec Slack** : quand Slack est connecté, faut-il proposer par défaut « Slack » seul plutôt que « E-mail + Slack », pour éviter les doublons dès l’origine ?
