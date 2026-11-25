Titre : Vue Charge : déduire absences et temps partiels de la capacité

En tant que manager qui staffe des consultants sur plusieurs projets, je veux que la capacité affichée dans la vue Charge tienne compte des absences et du temps de travail contractuel de chaque personne, afin de ne plus staffer des personnes absentes ni refaire les staffings dans Excel.

Situation : quand Je prépare les staffings des semaines à venir alors que des consultants ont des congés, RTT, formations ou travaillent à temps partiel.

Contexte : La vue Charge affiche à 100 % un consultant en congés deux semaines, si bien que les managers staffent des absents [FB-0017]. Chez Altimance, 12 managers refont les staffings dans Excel chaque semaine, et le renouvellement du 15 janvier dépend d'une date crédible d'ici mi-décembre ; l'autre sujet de ce renouvellement, l'export des temps pour la facturation, relève d'un autre item de la zone temps [FB-0131]. Néréis Ingénierie a ses absences dans Lucca pour 120 consultants et demande un import, même par fichier, ou une synchronisation [FB-0078]. Les comptes concernés représentent 176 400 € d'ARR ; la story couvre la saisie et l'import par fichier, et la synchronisation reste à étudier à part.

Critères d’acceptation :
```gherkin
# Preuves : FB-0017, FB-0131
@nominal
Scénario: Un congé déclaré est déduit de la capacité
  Étant donné qu'un consultant a une capacité de 5 jours par semaine
  Quand le manager déclare pour lui un congé sur deux semaines complètes
  Alors la vue Charge affiche une capacité de 0 jour pour chacune de ces semaines
  Et l'absence est signalée sur ces semaines dans la vue Charge

# Preuves : FB-0131
@nominal
Scénario: Un temps partiel réduit la capacité hebdomadaire
  Étant donné qu'une consultante a un temps de travail contractuel de 80 %, sans travail le mercredi
  Quand le manager consulte sa charge sur une semaine sans absence
  Alors sa capacité affichée est de 4 jours pour la semaine
  Et une affectation de 5 jours apparaît en surcharge de 1 jour

# Preuves : FB-0078
@cas-limite
Scénario: Import d'un fichier d'absences pour 120 consultants
  Étant donné qu'un fichier d'absences exporté du SIRH contient des congés, RTT et formations pour 120 consultants
  Quand le manager importe ce fichier dans Jalon
  Alors l'import complet est traité en moins de 30 secondes
  Et les absences des 120 consultants sont déduites de leur capacité dans la vue Charge
  Et un récapitulatif indique le nombre d'absences importées par type

# Preuves : FB-0078
@erreur
Scénario: Lignes d'import non reconnues signalées sans bloquer le reste
  Étant donné qu'un fichier d'absences contient 3 lignes dont la personne n'existe pas dans le compte
  Quand le manager importe ce fichier
  Alors les 3 lignes sont refusées avec leur numéro de ligne et le motif
  Et les autres absences du fichier sont importées et déduites de la capacité
  Et aucune absence déjà enregistrée n'est modifiée par les lignes refusées
```

Règles :
- La capacité d'une personne sur une période égale son temps contractuel moins ses absences déclarées sur cette période.
- Les types d'absence couverts sont au minimum les congés, les RTT et les formations.
- Une absence d'une demi-journée réduit la capacité d'une demi-journée.
- Le temps contractuel s'exprime en pourcentage et en jours non travaillés de la semaine.
- Deux absences de même personne, mêmes dates et même type, saisies ou importées, sont un doublon : une seule est conservée et déduite.

Cas limites :
- Absence à cheval sur deux semaines ou deux mois dans la vue Charge.
- Temps partiel qui change en cours de période, par exemple un passage de 100 % à 80 % au 1er février.
- Affectations existantes sur une période devenue absence : elles passent en surcharge.
- Absence déclarée sur un jour non travaillé du temps partiel : elle n'est pas déduite deux fois.

Hors périmètre :
- Demandes et validations de congés : Jalon reçoit les absences, il ne remplace pas le SIRH.
- Jours fériés et calendriers d'entreprise, à traiter dans une story séparée.
- Synchronisation automatique avec Lucca : spike et item séparés, hors de cette estimation.

Questions ouvertes :
- Le traitement complet d'un import de 120 consultants doit-il durer moins de 30 secondes ? Le seuil proposé est à confirmer.
- Quel format de fichier accepter en premier : l'export standard de Lucca, un modèle CSV Jalon, ou les deux ?
- Qui peut déclarer les absences et le temps contractuel : le manager, l'administrateur, la personne elle-même ?
- Le motif d'absence doit-il être visible de tous les membres, ou remplacé par un libellé neutre « absent » ?
- La capacité de base est-elle de 5 jours par semaine, et le temps partiel se saisit-il en pourcentage, comme 80 % ? Les deux valeurs sont à confirmer.

Estimation : 8 points (confiance moyenne). 8 points pour la saisie, le temps contractuel et l'import fichier ; l'item n'était pas estimé par l'équipe. Le découpage livre d'abord la saisie, utile à Altimance avant le 15 janvier.
- comparable à JAL-131 (8 points) : Même ampleur : la story change un modèle de calcul et en recalcule les effets sur toute une vue.
- plus grosse que JAL-115 (5 points) : Elle comprend un traitement de fichier comparable, plus la saisie et un nouveau modèle de capacité.
- plus petite que JAL-127 (13 points) : Aucune intégration tierce ni OAuth, la synchronisation Lucca étant exclue.
Facteurs de complexité : Nouveau modèle de capacité par personne ; Recalcul de la vue Charge sur toutes les périodes ; Import fichier avec rejet ligne à ligne ; Dédoublonnage entre saisie et import

Découpage (motif SPIDR : Chemins) : À 8 points, la story occupe une grosse part d'un sprint ; la saisie seule répond déjà au besoin d'Altimance et peut être livrée plus tôt.
1. Saisie des absences et du temps partiel dans la vue Charge (5 points) : Saisie manuelle des absences et du temps contractuel, avec leur déduction de la capacité dans la vue Charge.
2. Import des absences par fichier (3 points) : Import d'un fichier d'absences avec récapitulatif, rejet ligne à ligne et dédoublonnage.
