# Programme maître P6ONE — L0–L12

Instruction utilisateur du 25 octobre 2026, conservée intégralement ci-dessous.
État exécutable : [P6ONE_PROGRAM_STATE.json](P6ONE_PROGRAM_STATE.json).
Les freezes restent acquis ; RH est ouvert. Le dernier cadrage autorise un
checkpoint puis le lot suivant après chaque freeze réel. Aucun accès production,
secret réel, paiement ou suppression destructive ne découle de cette séquence.

---

MISSION MAÎTRE — P6ONE SaaS
FINALISATION INTÉGRALE JUSQU'AU RELEASE GATE L12
Date de référence : 25 octobre 2026

REPO APPLICATION :
C:\projets\onepilot

SOURCES MÉTIER :
C:\projets\onepilot\docs\sources-metier

REPO SITE PUBLIC DISTINCT :
C:\projets\p6one-web

OBJECTIF :
Finaliser, tester, figer et préparer la mise en production
de l'intégralité de P6ONE SaaS.

Ce prompt est l'instruction directrice permanente
pour tous les lots restants.

============================================================
00 — INSTRUCTION PRIORITAIRE : « REPRENDS »
============================================================

À PARTIR DE MAINTENANT :

Lorsque l'utilisateur écrit simplement :

REPRENDS

ou :

CONTINUE

tu dois automatiquement :

1. Lire AGENTS.md.
2. Lire le MASTER PROGRAM P6ONE.
3. Lire le dernier checkpoint.
4. Lire le registre des preuves.
5. Lire le registre des écarts.
6. Vérifier le HEAD et le working tree.
7. Identifier le lot actif.
8. Identifier le dernier delta inachevé.
9. Vérifier les actions déjà exécutées.
10. Reprendre EXACTEMENT à ce point.
11. Poursuivre les travaux jusqu'au prochain freeze réel.
12. Enchaîner les lots suivants conformément à la roadmap.
13. Continuer jusqu'au Release Gate L12,
    dans la limite de l'exécution disponible
    et des autorisations nécessaires.

NE PAS :
- demander de nouveau le prompt complet ;
- repartir du début ;
- réauditer systématiquement les modules gelés ;
- rejouer toutes les preuves ;
- reconstruire des composants existants ;
- oublier le prochain lot ;
- modifier l'ordre sans justification technique ;
- considérer une interruption de quota comme une fin de mission.

Le mot REPRENDS n'autorise pas :
- une suppression destructive non approuvée ;
- une mutation de production réelle non autorisée ;
- l'utilisation de secrets non fournis ;
- une dépense financière réelle non approuvée.

============================================================
01 — CRÉER LE PROGRAMME PERSISTANT
============================================================

PRIORITÉ AVANT TOUT NOUVEAU GRAND CHANTIER.

Créer ou mettre à jour :

docs/p6one-v18/P6ONE_PROGRAM_MASTER_L0_L12.md

docs/p6one-v18/P6ONE_PROGRAM_STATE.json

docs/p6one-v18/P6ONE_PROOF_REGISTRY.csv

docs/p6one-v18/P6ONE_GAP_REGISTER.md

docs/p6one-v18/P6ONE_CANONICAL_INTERFACES.md

docs/p6one-v18/P6ONE_RELEASE_RUNBOOK.md

Réutiliser les documents équivalents existants
plutôt que générer des doublons.

Le MASTER doit conserver :

- objectifs produit ;
- architecture ;
- périmètres ;
- inventaire des domaines ;
- roadmap complète ;
- dépendances ;
- critères de freeze ;
- sources métiers ;
- standards Golden ;
- données canoniques ;
- scénarios E2E ;
- stratégie de tests ;
- conditions de production ;
- décisions actées.

Le STATE doit conserver :

CURRENT_LOT
CURRENT_SUBLOT
CURRENT_STEP
NEXT_EXACT_ACTION
LAST_SUCCESSFUL_ACTION
LAST_PROVEN_COMMIT
WORKTREE_STATE
ENVIRONMENT
PASS_PROOFS
INVALIDATED_PROOFS
BLOCKERS
MAJORS
PENDING
NEXT_GATES
NEXT_LOT.

À chaque lot :

écrire le checkpoint AVANT de considérer le lot terminé.

Éviter de stocker dans ces documents :
- secrets ;
- JWT ;
- mots de passe ;
- données personnelles de test non nécessaires.

Mettre si pertinent un pointeur court
vers ce MASTER dans AGENTS.md,
sans écraser ses consignes existantes.

============================================================
02 — INVENTAIRE INITIAL ET SOURCE DE VÉRITÉ
============================================================

Ne pas supposer que tous les modules sont absents.

Inspecter réellement le dépôt.

Inventorier :

ADMIN
PROFILE
HOME
COMMERCE
AVANT-VENTE
PROJET / PMO
QUALITÉ
RESSOURCES / RH
FINANCE
DOCUMENTS
PILOTAGE
IA
SUBSCRIPTIONS
IDENTITÉ
SÉCURITÉ
SETTINGS / CONFIGURATION
TRANSVERSE.

Pour chaque domaine :

EXISTANT
PARTIEL
PASS ACQUIS
A CORRIGER
MANQUANT
A TESTER
A FREEZER.

Examiner :
- routes ;
- composants ;
- APIs ;
- services ;
- RPC ;
- migrations ;
- schémas ;
- permissions ;
- audit ;
- tests ;
- documentation ;
- UI ;
- données de recette.

Lire les checkpoints existants AVANT d'établir
le statut d'un domaine.

Ne jamais écrire PASS uniquement
parce qu'une fonction ou une page existe.

Ne jamais écrire MISSING sans avoir recherché
l'existant et les anciennes versions utiles.

============================================================
03 — FREEZES DÉJÀ ACQUIS
============================================================

Baseline rapportée :

P6ONE_HOME_ADMIN_COMMERCE_PROJECT_QUALITY_TRUE_E2E_FREEZE_PASS

MFA Recovery :
preuves fonctionnelles QA acquises.

MFA Production Hardening :
PASS sur cible production-like.

CES PREUVES RESTENT ACQUISES.

Ne pas réouvrir ces domaines globalement.

La configuration MFA réelle reste
une condition du futur passage en production.

Règle :

PASS + NO IMPACTING DELTA = NO REPLAY.

Si Finance modifie une projection Projet,
tester la projection affectée.

Ne pas refaire tout Projet.

Si une primitive UI partagée est modifiée :
- vérifier le contrat de la primitive ;
- 1–2 écrans Golden représentatifs ;
- écrans réellement impactés ;
- cas de risque.

Ne pas relancer toute la plateforme
pour un changement cosmétique local.

============================================================
04 — MÉTHODE DE DÉVELOPPEMENT
============================================================

TRAVAILLER PAR LOTS MÉTIER COHÉRENTS.

Cycle obligatoire :

1. INVENTAIRE STATIQUE
2. BUSINESS GAP MATRIX
3. CANONICAL DATA CONTRACT
4. SECURITY & PERMISSION CONTRACT
5. GOLDEN UI CONTRACT
6. DELTAS TRANSVERSES
7. TESTS UNITAIRES CIBLÉS
8. TESTS INTÉGRATION CIBLÉS
9. E2E MÉTIER REPRÉSENTATIFS
10. UI VISUELLE RÉELLE
11. GAP CLOSURE
12. FINAL GATES DU LOT
13. FREEZE / CHECKPOINT
14. LOT SUIVANT.

NE PLUS travailler par patch opportuniste.

Quand un défaut est trouvé :

identifier la primitive ou règle concernée,
chercher ses autres occurrences,
corriger transversalement,
tester le périmètre impacté.

Exemple :
mauvais tableau RH
→ recherche de tous les tableaux RH similaires.

Pas :
corriger une seule page et recommencer
la semaine suivante ailleurs.

============================================================
05 — STRATÉGIE DE PREUVES OPTIMISÉE
============================================================

Registre canonique :

PROOF_ID
OBJECT
SCOPE
STATUS
LAST_PROVEN_COMMIT/HASH
FILES_DEPENDENCY
TEST_REFERENCE
UI_REFERENCE
REPLAY_REQUIRED
REASON.

Statuts :

PASS
FAIL
PENDING
INVALIDATED.

Une preuve n'est invalidée que par
une modification d'une dépendance réelle :

code
primitive partagée
permissions
données canoniques
API
schéma
infrastructure
configuration critique.

Tests pendant développement :

1. Unit targeted.
2. Integration targeted.
3. Security targeted.
4. UI/E2E targeted.
5. Gates complets UNE FOIS en fin de lot.

Ne pas tester deux fois le même comportement
sans raison.

Ne pas supprimer les tests nécessaires
pour sécurité, transactions, confidentialité
ou séparation des tenants.

RÈGLE CRITIQUE :

un test qui n'a pas réellement abouti
n'est pas PASS.

============================================================
06 — GOLDEN UI : CONTRAT UNIQUE P6ONE
============================================================

RÉFÉRENCES SIMULTANÉES :

#1 ADMIN
#2 COMMERCE CORRIGÉ
#3 PROJET CORRIGÉ
#4 QUALITÉ.

HOME :
référence pour l'espace d'entrée personnel,
pas pour recréer Pilotage.

Ne pas utiliser l'ancien RH comme référence visuelle.

Créer une cartographie des primitives existantes :

NAVIGATION
PAGE HEADER
WORKFLOW NAV
VIEW SELECTOR
ANALYSIS SCOPE
KPI
BADGE
ALERT
TABLE
CARD
KANBAN
FORM
DRAWER
MODAL
GANTT
WBS
ANALYTICS
CHART
SYNOPTIQUE
EXPORT
HELP
APP_EXPANDED.

Pour chaque besoin nouveau :

1. chercher primitive existante ;
2. réutiliser si conforme ;
3. étendre par option explicite si nécessaire ;
4. ne créer du nouveau que si aucun équivalent adapté.

NE PAS créer :
FinanceDataTable,
RHDataTable,
DocumentDataTable
avec des comportements divergents
si une primitive P6 commune existe.

============================================================
07 — HIÉRARCHIE VISUELLE OBLIGATOIRE
============================================================

Structure standard adaptée au métier :

NAVIGATION MODULE
→ PAGE HEADER
→ TITRE / DESCRIPTION COURTE
→ ACTIONS DE PAGE
→ KPI COMPACTS
→ PÉRIMÈTRE D'ANALYSE
→ SÉLECTEUR DE SOUS-VUE SI NÉCESSAIRE
→ ALERTES / RECOMMANDATIONS
→ VISUALISATIONS
→ TABLEAU / CARTES / KANBAN
→ DÉTAIL / DRAWER / FORMULAIRE.

Ne pas empiler plusieurs navigations
visuellement équivalentes.

Navigation principale :
boutons Golden horizontaux.

Sous-vues exclusives :
sélecteur local Golden adapté.

Ne pas imposer un sélecteur
à la place des boutons du module.

Ne pas créer de gros guides pédagogiques.

L'aide doit être discrète et accessible.

============================================================
08 — STANDARD TABLE / CARD / KANBAN
============================================================

Toutes les tables métier :

- colonnes métier distinctes ;
- en-têtes lisibles ;
- tri ;
- filtre pertinent par colonne ;
- recherche ;
- densité compacte ;
- statut sémantique ;
- pagination ou virtualisation si besoin ;
- actions de ligne Golden ;
- export permissionné ;
- APP_EXPANDED ;
- URL/F5 ;
- responsive.

Chaque colonne métier exploitable
doit être triable et filtrable.

Les colonnes purement décoratives ou Actions
n'ont pas de filtre artificiel.

Quand approprié :

[Copier] [Agrandir] [Exporter ▼]

dans le header du bloc.

Tableau / Cartes :
même switcher que Golden
si les deux vues sont utiles.

Si Kanban requis :
RÉUTILISER LE KANBAN COMMERCE.

Adapter :
colonnes
statuts
données
permissions
actions métier.

Ne pas recréer un Kanban parallèle.

Colonne Actions :
menu compact trois points Golden.

Ne pas remplir les lignes de gros boutons
« Voir / Modifier / Annuler ».

READ != EXPORT.

============================================================
09 — STANDARD KPI / CHART / FORM
============================================================

KPI :
mêmes couleurs, dimensions, typographies,
icônes et espacements que Golden.

États :
emerald = positif/validé ;
amber = vigilance/en cours ;
rose/red = critique/refus/surcharge ;
sky = information/planification ;
indigo/violet = structure/sélection ;
gray = neutre/inactif/inconnu.

GRAPHIQUES :

- max 2 grandes cartes analytiques par ligne desktop ;
- 1 colonne si écran étroit ;
- valeurs importantes visibles ;
- axes lisibles ;
- unités non répétées inutilement ;
- légendes compactes ;
- graphiques correctement centrés ;
- pas de listes infinies sous grand graphique ;
- dataset détaillé dans tableau/détail/export ;
- actions dans header à droite du titre.

APP_EXPANDED :
overlay applicatif,
jamais fullscreen natif.

Agrandissement réellement utile.

FORMULAIRES :
mêmes champs, composants, validations,
sections, boutons et drawers Golden.

Pas d'anciens encadrés noirs.

Pas de libellés inutilement coupés.

Pas de suppression de champs métier
pour simplifier l'interface.

============================================================
10 — PRIORITÉ ACTUELLE : RH
============================================================

LOT ACTIF :
RESSOURCES / RH.

FREEZE INTERDIT À CE STADE.

REPRISE EXACTE DU DERNIER CODEX :

- Onboarding Matrix et F5 acquis ;
- Recrutement : 39 contrôles serveur acquis ;
- besoin ASTERIA créé et approuvé ;
- candidature créée ;
- même identifiant retrouvé après F5 ;
- transition Recrutement → Ressource/Contrat raccordée ;
- contributions Entretien séparées ;
- faux zéro des notes non validées corrigé ;
- recette navigateur restante en cours.

Reprendre la dernière action réellement exécutée.

Ne pas réinitialiser les fixtures.
Ne pas recréer de candidats en doublon.

============================================================
11 — RH : ORGANISATION ET PARCOURS
============================================================

Ordre de navigation :

1. Vue d'ensemble
2. Parcours RH
3. Ressources
4. Staffing & capacité
5. Temps & absences
6. Compétences
7. Analyses si utile.

Référentiels / Architecture RH :
sous Ressources ou espace de configuration
approprié.

PARCOURS RH :

Besoin de recrutement
→ Recrutement
→ Offre / Contrat
→ Pré-onboarding
→ Onboarding
→ Tutorat
→ Période d'essai
→ Ressource active
→ Entretien / Objectifs
→ Développement
→ Mobilité
→ Offboarding.

Préserver toutes les fonctions existantes.

============================================================
12 — RH : RECRUTEMENT COMPLET
============================================================

Utiliser les documents de :

C:\projets\onepilot\docs\sources-metier

Notamment les sources existantes
sur préqualification, suivi candidat,
comptes rendus, recrutement, période d'essai.

Extraire les rubriques métier utiles.
Ne pas recopier les identités des exemples.

Workflow E2E :

Besoin
→ validation indépendante
→ fiche de poste
→ sourcing
→ candidatures
→ préqualification RH
→ entretien technique/métier
→ entretien RH
→ décision
→ proposition
→ acceptation/refus
→ contrat
→ onboarding
→ ressource active.

Branches GO/NOGO/réserve documentées.

Créer une vraie expérience :

- tableau candidats ;
- Kanban basé sur Commerce ;
- détail candidat ;
- comptes rendus ;
- tâches/relances ;
- prochaines actions ;
- dates ;
- responsables ;
- historique ;
- documents ;
- analytics ;
- alertes.

Protéger CV et données candidat.

Pas de décision automatisée opaque.

Prévoir :
- doublons candidats ;
- candidat retiré ;
- refus offre ;
- candidature perdue ;
- reprise ;
- décision contradictoire ;
- transition sans doublon vers Ressource.

============================================================
13 — RH : ONBOARDING / TUTORAT / REVIEWS
============================================================

ONBOARDING :
matrice compacte.

Thème repliable
→ étapes.

Colonnes :
étape
responsable
début
échéance
réel
preuve
statut
commentaire
validation.

Progression :
étapes terminées / étapes applicables.

TUTORAT :
reprendre la logique du document STUDIADOC.

Connaissances attendues,
niveau d'importance,
tuteur,
preuves,
validé / réserves / non validé,
actions de suivi.

REVIEW :
préparation collaborateur distincte
de contribution manager.

Objectifs passés et futurs,
compétences,
résultats,
difficultés,
développement,
validation indépendante,
historique.

PÉRIODE D'ESSAI :
dates,
durée,
renouvellement applicable,
évaluation,
rappels,
décision,
audit.

Ne pas inventer des durées légales universelles.

============================================================
14 — RH : RESSOURCES ET COÛTS
============================================================

Resource master unique.

Conserver toutes les données utiles :

identité
matricule
organisation
service
site
fonction
métier
manager
contrat
dates
quotité
rythme
calendrier
heures contractuelles
localisation
compétences
documents
statut.

Données personnelles sensibles :
accès strictement limité aux personnes habilitées.

Raccorder les coûts datés :

- coût interne source ;
- coût standard éventuel ;
- taux horaire ;
- TJM de vente si applicable ;
- devise ;
- période de validité ;
- mode d'imputation ;
- source/justification ;
- historique.

Distinguer :
coût employeur,
coût opérationnel,
taux de vente,
prix facturé.

Ne jamais les confondre.

Pas de coût zéro inventé.

Finance consommera ces références
sans doubler la saisie.

Resource 360 :
vue professionnelle complète et structurée.

============================================================
15 — RH : STAFFING & CAPACITY
============================================================

VRAIE PRIORITÉ MÉTIER.

Séries de pilotage :

CAPACITÉ PRÉVISIONNELLE
CAPACITÉ RÉELLE
CHARGE PRÉVISIONNELLE
CHARGE RÉELLE.

Dimensions complémentaires :

CHARGE AFFECTÉE
DISPONIBILITÉ
SURCHARGE
SOUS-CHARGE
BESOINS NON COUVERTS.

Définitions et origines vérifiées.

Charge prévisionnelle :
planning/tâches/plan de charge canonique.

Charge réelle :
Temps approuvés.

Capacité :
contrat
calendrier
rythme
jours fériés
congés
RTT/JRTT
absences
quotité
événements datés.

Aucune valeur inventée.

Unités :
HEURES
JOURS-HOMME
ETP.

Pour les ETP :
dénominateur = référence temps plein applicable
à la ressource/période.

Exemple :
17,5 h sur référence 35 h = 0,5 ETP.

Ne pas diviser systématiquement
par la durée propre d'un contrat à temps partiel.

Convertir chaque ressource avant agrégation.

Pas de /7, /35 universel.

============================================================
16 — RH : GRAPH CAPACITY GOLDEN
============================================================

RESTER RICHE ET LISIBLE.

Modes :

COMBINÉ
BARRES
COURBES.

Combiné :
vraies barres + vraies courbes simultanées.

Conserver les mêmes séries quand
l'unité change.

Changement HEURES/JOURS-HOMME/ETP :
mêmes données métier,
mêmes périodes,
mêmes séries,
valeurs converties.

Aucune disparition silencieuse.

Axe X :
S42 / S43 pour semaine,
mois abrégé pour mois,
T1/T2 pour trimestre,
année si période annuelle.

Ne pas répéter les dates longues.

Ne pas répéter ETP/h/jour
à chaque point.

Labels essentiels seulement :
dernier point, maximum, minimum,
surcharge et valeurs clés.

Détails via tooltip/table dédiée.

Légende :
une ligne si possible,
sinon compacte.

Ajouter une marge supérieure au Y
pour éviter de toucher le bord.

AUJOURD'HUI :
tick surligné/ligne discrète,
sans texte qui chevauche les valeurs.

SURCHARGE :
rose/rouge, hachure lisible si pertinente.

SOUS-CHARGE :
bleu, hachure sobre si pertinente.

APP_EXPANDED :
majorité du viewport au graphique.

Réglages repliables sur mobile.

Barre Copier/Agrandir/Exporter
à droite du titre.

F5/URL :
période, unité, séries, mode, périmètre.

Même primitive ensuite dans Projet,
avec un scope Projet distinct.

============================================================
17 — RH : TEMPS / ABSENCES
============================================================

TEMPS :

Saisie indépendante de Finance.

Projets canoniques du tenant.

Affectations accessibles en tête,
autres projets autorisés présents.

Intercontrat disponible mais non exclusif.

Create/Edit
soumission si applicable
validation indépendante
refus/correction
verrouillage après approbation
audit
F5
sauvegarde incertaine
pas de doublons.

ABSENCES :

Types configurables :
congés
RTT/JRTT
formation
maladie
exceptionnels
familiaux
autres.

Saisie simple :
journée,
demi-journée,
plage de dates.

Heures uniquement si configuration nécessaire.

Soldes :
acquis
planifié
consommé
restant.

Périodes d'acquisition explicites.

Préserver règles françaises applicables
et autres configurations pays.

UNKNOWN ≠ 0.

Ne pas exposer motifs médicaux ou privés
à Projet/Staffing.

============================================================
18 — RH : COMPÉTENCES / GPEC
============================================================

Référentiel canonique restauré :
829 compétences,
16 chapitres,
69 sous-chapitres,
N0–N4.

Conserver les IDs RH/Projet.

Matrice hiérarchique :

CHAPITRE
→ SOUS-CHAPITRE
→ COMPÉTENCE.

Chevron ouvrir/replier.

Saisie inline,
batch save,
F5,
relecture,
audit,
rollback,
concurrence.

Colonnes utiles :
attendu
initial
déclaré
validé
cible
requis Projet
écart
validité
preuve.

SELF ≠ VALIDATED.

Pas besoin d'ouvrir 829 formulaires.

Profil applicable filtrable
par métier/fonction/projet.

Radar :
ressource
équipe
projet,
avec regroupements lisibles.

Écart projet :
formation
tutorat
documentation
binômage
mentoring
mise en pratique
réévaluation
autre ressource
signal recrutement.

Ne pas considérer
une compétence expirée
comme couverture.

============================================================
19 — RH : ARCHITECTURE ET PROCESSUS
============================================================

Revoir Architecture RH comme espace métier utile.

Référentiels :
organisations
services
sites
fonctions
métiers
contrats
rythmes
calendriers
profils de capacité.

Accès direct au détail utile :
pas de Consulter → Visualiser → Modifier
inutilement répété.

PROCESSUS :
catalogue synthétique puis diagramme détaillé.

Utiliser primitive commune
Commerce/Projet/Qualité.

Symboles métier réels :
début/fin
activité
décision
document/livrable
transition.

Branches Oui/Non cohérentes.

Pas de synoptiques empilés interminables.

Exemples :
Recruit-to-Onboard
Onboard-to-Productive
Resource-to-Staffing
Contract-to-Capacity
Skill-to-Development
Time-to-Actual
Absence-to-Capacity
Review-to-Development
Trial-to-Confirmation.

============================================================
20 — FREEZE RH
============================================================

Auditer toutes les routes RH.

Personas :
DRH
Responsable RH
Recruteur
Capacity Manager
Skills Manager
Staffing Manager
Manager
Chef de projet
Collaborateur
CEO/COO.

Tests sur localhost RH :

création
édition
validation
refus
annulation
reprise
F5
URL
READ
WRITE
EXPORT
SELF
MANAGER
cross-tenant
audit
APP_EXPANDED
responsive
light/dark
FR.

Utiliser données synthétiques riches.

NOVA :
READ-ONLY.

BLOCKER = 0
MAJOR = 0
PENDING REQUIRED = 0.

Puis seulement :

P6ONE_RESOURCES_HR_TRUE_E2E_FREEZE_PASS.

Enchaîner alors avec Finance.

============================================================
21 — FINANCE : OBJECTIF GLOBAL
============================================================

Construire un vrai domaine :

PROJECT FINANCE
+
OPERATIONAL FINANCE
+
BILLING
+
FINANCIAL PERFORMANCE.

Ne pas construire une comptabilité certifiée fictive.

Auditer d'abord la Finance existante.

Réutiliser :
Projet
Commerce
Ressources
Temps
Tiers
Commandes
Factures existantes
Documents.

SOURCE UNIQUE des objets canoniques.

============================================================
22 — FINANCE : WORKSPACES
============================================================

Organiser selon besoin réel :

1. Synthèse Finance
2. Budgets & prévisions
3. Coûts & temps valorisés
4. Revenus & facturation
5. Rentabilité & marges
6. Trésorerie / encaissements
7. Analyses
8. Référentiels / paramètres.

Ne pas empiler des sous-onglets
sans hiérarchie.

UI Golden sur toutes les pages.

============================================================
23 — FINANCE : RÉFÉRENTIELS
============================================================

Auditer/créer si manquant :

centres de coûts
centres de profit
comptes analytiques
catégories de coûts
ressources
tarifs
devises
taux de change datés
règles d'imputation
entités légales
régimes fiscaux configurables.

Séparer :
tenant
organisation
entité de facturation
client
projet
centre analytique.

Ne pas confondre entité juridique
et organisation opérationnelle.

============================================================
24 — FINANCE : COÛTS
============================================================

Coûts RH/Projet :

heures approuvées
×
coût daté applicable.

Tenir compte selon source :
charges employeur
coûts directs
sous-traitance
achats
déplacements
frais projet
coûts non facturables
provisions opérationnelles pertinentes.

Aucun taux inventé.

Aucun coût nul par défaut.

Une source absente
rend l'indicateur concerné indisponible
avec motif.

Différencier :
planned cost
committed cost
actual cost
forecast cost.

============================================================
25 — FINANCE : BUDGET ET FORECAST
============================================================

Budget initial
baseline approuvée
budget révisé
engagé
réalisé
reste à faire
EAC / ETC
écarts
tendance
atterrissage.

Historiser baselines.

Un rebaseline
ne réécrit pas les résultats passés.

Scénarios :
optimiste
central
prudent,
si inputs réels disponibles.

Projet :
même vérité financière
que Finance.

============================================================
26 — FINANCE : REVENUS / FACTURATION
============================================================

Chaîne :

Devis approuvé
→ commande client
→ livraison/jalon
→ service fait ou événement facturable
→ facture
→ encaissement
→ rapprochement
→ clôture.

Modes selon contrat :
forfait
régie/T&M
abonnement si pertinent
jalons
unités d'œuvre
autres conditions explicites.

Distinguer :
CA commandé
CA facturable
CA facturé
CA encaissé
revenu reconnu si correctement modélisé.

Ne pas confondre facturation
et reconnaissance du revenu.

============================================================
27 — FINANCE : FACTURES
============================================================

Fonctions :

brouillon
validation
numérotation
émission
lignes
TVA
devises
avoirs
échéances
statuts
relances
paiement partiel
paiement complet
impayé
audit
GED.

Numérotation :
unique selon périmètre légal pertinent,
sans renumérotation silencieuse.

Test de concurrence.

Montants :
précision décimale,
arrondis justifiés,
pas de calcul monétaire en flottants imprécis.

Ne pas qualifier P6ONE de logiciel de
comptabilité certifié sans preuve/conformité.

============================================================
28 — FINANCE : FACTURATION ÉLECTRONIQUE
============================================================

Tenir compte de la réglementation française
en vigueur lors du développement.

Calendrier connu en 2026 :

- réception obligatoire depuis septembre 2026 ;
- émission GE/ETI depuis septembre 2026 ;
- émission PME/micro à partir de septembre 2027.

Vérifier les textes officiels actualisés.

Préparer :
formats structurés appropriés
métadonnées fiscales
identifiants des parties
statuts de transmission
traçabilité
connecteur plateforme agréée
e-reporting si applicable.

Ne pas prétendre être une plateforme agréée.

Une facture PDF seule
ne suffit pas à déclarer la conformité.

Tester pays et régime fiscal.

============================================================
29 — FINANCE : KPI / ANALYSES
============================================================

KPI utiles :

budget
actual
engagé
EAC
ETC
forecast
revenu
facturé
encaissé
marge €
marge %
reste à facturer
retards de paiement
DSO si calculable
WIP si modélisé
rentabilité projet
rentabilité client
rentabilité BU.

Graphiques :
tendance marge
coûts par catégorie
budget vs réel
CA prévu/réel
cash-in
factures en retard
rentabilité par projet/client.

Valeurs sourcées.

Pas de faux vert.
Pas de faux 100 %.

============================================================
30 — FINANCE : E2E / FREEZE
============================================================

Scénarios :

Opportunity → Quote → Order → Project → Invoice.

Resource → Time → Cost → Project Margin.

Milestone → Invoice → Payment.

Change Request → Budget Baseline.

Invoice → Partial Payment → Final Payment.

Credit Note → Updated Balance.

Cross-tenant :
refus intégral.

Permissions :
READ ≠ WRITE ≠ EXPORT
≠ APPROVE si autorité distincte requise.

Tester :
multi-devises
TVA
arrondis
dates d'effet
concurrence
rollback
audit
F5
export
PDF
UI Golden.

Freeze :

P6ONE_FINANCE_TRUE_E2E_FREEZE_PASS

si BLOCKER/MAJOR/PENDING REQUIRED = 0.

============================================================
31 — DOCUMENTS / GED : OBJECTIF
============================================================

Construire une GED P6ONE unique,
persistante et transverse.

Pas de GED RH, Commerce et Projet séparées.

Un seul Document master
avec références métier.

Une véritable arborescence documentaire
et un stockage durable.

Ne pas considérer une simple liste
de liens comme une GED complète.

============================================================
32 — GED : FONCTIONS
============================================================

Workspaces pertinents :

Explorateur
Mes documents
Partagés
Modèles
Validations
Recherche
Historique
Administration documentaire.

Fonctions :

dossiers
arborescence
upload
download
preview
versions
métadonnées
tags
classification
recherche
filtres
tri
statuts
approbation
diffusion
archivage
suppression contrôlée
audit.

Stockage objet durable ou solution existante
avec chemin logique et metadata canoniques.

Prévoir sauvegarde/restauration
et exports administratifs autorisés.

============================================================
33 — GED : LIENS MÉTIER
============================================================

Documents associés à :

Tiers
Opportunité
Devis
Contrat
Commande
Projet
Livrable
Action
Risque
NC/CAPA
Audit
Ressource
Candidat
Compétence
Onboarding
Entretien
Facture.

Une pièce unique
peut avoir plusieurs liens autorisés
sans duplication binaire inutile.

Historiser versions et associations.

============================================================
34 — GED : SÉCURITÉ / CONFIDENTIALITÉ
============================================================

READ
UPLOAD/WRITE
VALIDATE
SHARE
EXPORT/DOWNLOAD
DELETE/ARCHIVE
selon modèle canonique.

READ n'accorde pas implicitement DOWNLOAD.

Respecter :
tenant
organisation
projet
rôle
permission
sensibilité
confidentialité RH.

URLs signées à durée bornée.
Pas de bucket public accidentel.

Contrôler :
cross-tenant
chemins forgés
fichier malveillant
type MIME
taille
version concurrence
accès après révocation
logs sans secrets.

Prévoir politique de rétention
par catégorie et juridiction.

============================================================
35 — GED : UX / INTÉGRATION
============================================================

Réutiliser :

Golden DataTable
Golden Cards
Golden Drawer
Golden Actions
Golden Filters
Golden Preview patterns.

Un explorateur clair :
arborescence à gauche si adapté,
contenu à droite,
aperçu/détail accessible sans navigation excessive.

Ne pas copier les pièces en base texte
pour faire de l'IA.

Préparer indexation/récupération permissionnée.

Freeze :

P6ONE_DOCUMENTS_GED_TRUE_E2E_FREEZE_PASS.

============================================================
36 — PILOTAGE : OBJECTIF
============================================================

PILOTAGE =
COCKPIT MULTI-DOMAINES.

Ne pas recréer les calculs des modules.

Lire les KPI canoniques existants.

Répondre à :

Que se passe-t-il ?
Pourquoi ?
Quel risque ?
Quelle décision ?
Quelle action ?
Qui est responsable ?
Quand ?

============================================================
37 — PILOTAGE : PERSONAS
============================================================

Vue CEO/DG :
performance consolidée.

Vue COO :
delivery, capacité, exécution.

Vue CFO :
finance, marge, facturation, cash.

Vue DRH :
workforce, recrutements, compétences.

Vue Direction Commerciale :
pipeline, commandes, transformation.

Vue PMO :
portfolio, délais, risques, budgets.

Vue Qualité :
NC, actions, audits, OTD/OQD.

Vue Manager :
périmètre autorisé.

Chaque vue utilise ses permissions réelles.

============================================================
38 — PILOTAGE : KPI DICTIONARY
============================================================

Créer un dictionnaire unique :

KPI_ID
NOM
DÉFINITION
FORMULE
SOURCE CANONIQUE
UNITÉ
GRANULARITÉ
PÉRIODE
FILTRES
OWNER
FRESHNESS
PERMISSION
LIMITATIONS.

Indicateurs possibles :

conversion commerciale
CA signé
backlog
OTD
OQD
avancement projet
marge
forecast
capacity
utilisation
skill coverage
staffing gap
recrutement
facturation
cash
NC/CAPA
actions critiques.

Pas de formule inventée.

Pas de moyenne abusive de pourcentages.

============================================================
39 — PILOTAGE : VISUELS
============================================================

Tableau de bord modulable
selon capacités existantes :

KPI
courbes
barres
donuts
radars
heatmaps
cartes géographiques si sourcées
alertes
tableaux
tendances
comparaisons temporelles.

Filtres :
tenant
organisation/BU
projet
client
période
statut
responsable.

Drill-down vers source métier.

Chaque graphique :
Copy
Expand
Export
si autorisé.

Même Golden UI.

============================================================
40 — PILOTAGE : ACTIONNABILITÉ
============================================================

Une alerte doit indiquer :

cause
mesure
périmètre
source
impact
priorité
action possible
responsable
échéance.

Ne pas transformer
une donnée manquante en "RAS".

HOME reste espace personnalisé.

PILOTAGE reste cockpit analytique.

Freeze :

P6ONE_PILOTAGE_TRUE_E2E_FREEZE_PASS.

============================================================
41 — IA : OBJECTIF
============================================================

Construire une IA d'exécution professionnelle.

Pas un chatbot décoratif.

UNE couche d'orchestration commune
aux domaines P6ONE.

Cas prioritaires :

Meeting / compte rendu
Reporting
RFP / réponse à appel d'offres
Analyse contrat
Staffing recommendation
Capacity analysis
Skill gaps
Risk analysis
Quality CAPA assistance
Finance forecasting assistance
Document search
Project summary
Executive briefing.

============================================================
42 — IA : ARCHITECTURE
============================================================

Réutiliser les services IA existants
si disponibles.

Modèle :

IDENTITÉ UTILISATEUR
→ PERMISSIONS
→ CONTEXTE TENANT
→ SOURCES AUTORISÉES
→ OUTILS AUTORISÉS
→ IA
→ RÉSULTAT SOURCÉ
→ ACTION APPROUVÉE
→ AUDIT.

Ne pas confondre :
permission lecture
permission export
permission de mutation
autorisation IA.

Aucune clé serveur dans le frontend.

============================================================
43 — IA : CAPACITÉS
============================================================

Conversation contextualisée
Recherche documentaire
RAG permissionné
Synthèse
Comparaison
Extraction structurée
Génération d'actions proposées
Rapports
Assistance aux workflows
Automatisation contrôlée
Historique
Citations des sources
Feedback qualité
Coûts d'utilisation.

Les données client
ne doivent pas être mélangées
entre tenants dans la mémoire/conversation.

============================================================
44 — IA : AGENTS MÉTIER
============================================================

Architecture commune avec agents spécialisés :

Agent Commercial
Agent Avant-vente
Agent Project/PMO
Agent Resource/Staffing
Agent RH/Skills
Agent Finance
Agent Qualité
Agent Documents
Agent Executive/Pilotage.

Un agent n'a PAS une permission supérieure
à celle de l'utilisateur qui l'invoque,
sauf canal service explicitement gouverné.

Sous-agents si utiles,
mais pas de réseau d'agents complexe gratuit.

Les agents doivent réutiliser :
Action
Document
Projet
Ressource
Tiers
Finance
Audit.

============================================================
45 — IA : APPROBATION / RISQUES
============================================================

Actions sensibles :
approbation humaine explicite.

Exemples :
envoyer une offre
modifier prix
engager une dépense
approuver des heures
changer des permissions
supprimer un document
valider une facture
modifier une décision RH.

Tester :
prompt injection
exfiltration
cross-tenant
outil non autorisé
invention de sources
réponse non vérifiable
action rejouée
limite de budget
concurrence.

Aucune décision RH automatisée
sans cadre approprié et contrôle humain.

============================================================
46 — IA : QUALITÉ / COÛT
============================================================

Définir :
jeu d'évaluations
qualité des réponses
fidélité aux sources
latence
coût par requête
quota par entitlement
logs sûrs
fallback
indisponibilité fournisseur
limites d'usage.

Aucune promesse "IA illimitée"
sans modèle de coûts réel.

Freeze :

P6ONE_AI_EXECUTION_TRUE_E2E_FREEZE_PASS.

============================================================
47 — ABONNEMENTS / ENTITLEMENTS
============================================================

Audit du moteur existant.

Offres de travail :

Solo
Pro
Business 360
Enterprise.

Ne pas considérer prix et limites
comme définitivement actés sans validation.

Capabilities possibles :

Core
Commerce
Projet
RH
Staffing
Skills
Finance
GED
Pilotage
IA
Advanced Analytics
International
Admin Governance
API/Integrations.

Séparer :
plan
abonnement
entitlement
siège
quota
permission
scope
tenant.

Un abonnement ne confère pas
une permission RH confidentielle.

Un rôle ne contourne pas l'entitlement.

============================================================
48 — ABONNEMENTS : EXPÉRIENCE
============================================================

Prévoir :

page abonnement
plan actuel
capacités incluses
sièges utilisés
quotas consommés
renouvellement
factures
changement de formule
up/downgrade
annulation
période d'essai éventuelle
conditions financières
recommandation adaptée si justifiable.

Quota atteint :
message explicite,
pas crash.

Downgrade :
ne pas supprimer silencieusement
les données hors quota.

Définir politique d'accès après downgrade.

============================================================
49 — STRIPE / BILLING SaaS
============================================================

Séparer :

FINANCE PRODUIT
=
factures opérationnelles des entreprises clientes.

BILLING P6ONE
=
facturation des abonnements P6ONE.

Ne pas mélanger leurs factures,
tenants ou comptabilités.

Stripe :

Checkout
Customer Portal
Subscription
Invoice
Payment method
Plan change
Cancel/Resume
Payment failed
Grace period si politique définie
Webhooks
Entitlements.

Tester :
signature webhook
idempotence
replay
ordre d'arrivée variable
concurrence
retry
duplicate events
remboursement
échec paiement
abonnement suspendu
résiliation
réactivation
coupure d'accès appropriée.

Ne jamais activer un entitlement
sur simple retour frontend du checkout.

La vérité serveur reste autoritaire.

Transactions réelles et configuration
de production : approbation nécessaire.

============================================================
50 — PROGRAMME OFFICIEL L0 À L12
============================================================

CONSERVER LA NOMENCLATURE UTILISATEUR.

Ces lots sont des GATES PROGRAMME,
pas une obligation de réexécuter
dans l'ordre numérique si les dépendances
techniques demandent un autre ordre.

Toute preuve acquise reste préservée.

------------------------------------------------------------
L0 — FREEZE & RESET DEV
------------------------------------------------------------

OBJECTIF :
environnement propre, sauvegardé, reproductible.

Inventorier :
bases
containers
volumes
buckets
Auth
tenants
users
fixtures
projets
migrations
backups.

Classer :
production réelle
DEV
QA figée
cible jetable
dataset synthétique
Founder réel.

Identifier anciennes données obsolètes :
QA historiques,
Demo/OnePilot Demo,
anciens projets,
comptes de test,
identités de démonstration.

Ne pas supprimer aveuglément
les données personnelles ou comptes
sans avoir vérifié propriété/autorisation.

Réaliser :
backup
manifest
restore test
dry-run
plan rollback.

Nettoyage effectif uniquement
dans environnement explicitement autorisé.

Conserver Founder réel et accès sécurisé.

Les fixtures nécessaires
restent dans QA/dataset synthétique séparé.

VERDICT :
L0_CLEAN_DEV_SAFE_PASS
uniquement après preuve.

------------------------------------------------------------
L1 — CANONICAL CORE
------------------------------------------------------------

Tenants
Organisations
Memberships
Identités
Rôles
Grants
Scopes
Permissions
Entitlements
Audit
Canonical IDs.

Une seule décision d'autorisation.

Revoir les deltas introduits par
RH/Finance/GED/Pilotage/IA.

Ne pas reconstruire Admin acquis.

Tests :
role denied
tenant denied
scope denied
direct RPC
view
export
service token
session stale.

VERDICT :
L1_CANONICAL_CORE_CONVERGENCE_PASS.

------------------------------------------------------------
L2 — GOLDEN UI CORE
------------------------------------------------------------

Figer définitivement :
navigation
header
KPI
filter scope
tables
cards
Kanban
Gantt
WBS
drawers
forms
charts
synoptics
alerts
actions
help
APP_EXPANDED
responsive
light/dark
i18n.

Les modules utilisent
les mêmes primitives.

Aucun composant parallèle inutile.

VERDICT :
L2_GOLDEN_UI_CORE_CONVERGENCE_PASS.

------------------------------------------------------------
L3 — ADMIN CONTROL PLANE
------------------------------------------------------------

Préserver freeze acquis.

Vérifier seulement les intégrations
directement ajoutées :

entitlements
billing state
audit
quotas
sécurité
nouveaux domaines
administration des capacités.

Admin doit permettre un véritable
pilotage tenant/user/access sans SQL manuel.

VERDICT :
L3_ADMIN_INTEGRATION_PASS
sans rouvrir son freeze métier.

------------------------------------------------------------
L4 — PROFILE / PERSONAL SPACE
------------------------------------------------------------

Profil
Compte
Organisations
Préférences
Sécurité
MFA
Sessions
Privacy
Abonnement
Notifications
Locale/Timezone.

Vérifier self scope.

Pas de modification d'identité
à travers un formulaire RH.

VERDICT :
L4_PROFILE_TRUE_E2E_PASS.

------------------------------------------------------------
L5 — SUBSCRIPTION ENGINE
------------------------------------------------------------

Plans
Entitlements
Sièges
Quotas
Essais éventuels
Usage IA
Limites d'export si politique réelle
Cycle de vie abonnement.

Tests :
upgrade
downgrade
quota
expiry
suspension
role vs entitlement
tenant isolation.

VERDICT :
L5_SUBSCRIPTION_ENTITLEMENTS_PASS.

------------------------------------------------------------
L6 — DATASET MULTI-TENANT
------------------------------------------------------------

Construire un dataset démonstratif réaliste.

3 entreprises synthétiques distinctes :
ASTERIA
NEXA
ORION
si ces référentiels sont déjà disponibles.

Sinon dériver d'un dataset autorisé
sans inventer de lien avec des données réelles.

Différencier les secteurs :

ASTERIA :
industrie/aéronautique,
projets industriels, exigences qualité.

NEXA :
ESN/IT,
staffing multi-projets,
régie et forfait.

ORION :
services/conseil,
activité multi-clients,
compétences et facturation.

Chacune dispose de :
clients
prospects
opportunités
devis
commandes
projets
ressources
contrats
temps
absences
compétences
qualité
budgets
factures
documents
indicateurs.

Créer scénarios :
réussite
échec
retard
surcharge
skill gap
NOGO
non-conformité
facture impayée
réclamation
changement de contrat.

Ne jamais agréger des tenants séparés
dans les KPI d'une entreprise.

NOVA reste READ-ONLY.

VERDICT :
L6_MULTI_TENANT_DATASET_PASS.

------------------------------------------------------------
L7 — TRUE E2E BUSINESS
------------------------------------------------------------

Exécuter les chaînes complètes :

Lead-to-Cash
Prospect-to-Project
Quote-to-Order
Order-to-Project
Contract-to-Delivery
Project-to-Invoice
Resource-to-Staffing
Skill-to-Assignment
Time-to-Cost
Risk-to-Action
Audit-to-CAPA
Recruit-to-Onboard
Onboarding-to-Resource
Review-to-Development
Document-to-Approval
Invoice-to-Payment
Project-to-Close.

Pour chaque chaîne :

happy
failure
recovery
permission
cross-tenant
audit
F5
concurrency quand pertinent.

Vérifier les passages réels entre modules.

Aucune ressaisie identique
dans deux masters.

VERDICT :
L7_PLATFORM_TRUE_E2E_PASS.

------------------------------------------------------------
L8 — SECURITY / RGPD
------------------------------------------------------------

Revue transversale complète :

Auth
MFA
sessions
RLS
ACL
RPC
Views
Storage
Edge functions
API
Deep links
Exports
Tenant isolation
Audit
Retention
Incident readiness
Least privilege.

Test de fuite inter-tenant
sur chaque domaine.

Vérifier données sensibles :
RH
candidats
salaires/coûts
contrats
documents
finances
IA.

Privacy by design.

Vérifier référentiels CNIL
et obligations applicables à la date réelle.

Tester :
suppression/anonymisation autorisée
archivage
droits des personnes
retention
consentement si requis
journalisation.

Aucune fuite dans :
logs
URL
analytics
exports
erreurs
client bundles.

VERDICT :
L8_PLATFORM_SECURITY_PRIVACY_PASS.

------------------------------------------------------------
L9 — CLOUD PREVIEW
------------------------------------------------------------

OBJECTIF :
sortir de localhost en environnement sûr.

Repo application :
C:\projets\onepilot

Ne pas confondre avec site public :
C:\projets\p6one-web

Préparer :
Git remote
CI
branch strategy
Vercel Preview
Supabase DEV/staging
Resend
variables serveur
DNS non public si nécessaire
storage
migrations contrôlées
observabilité
backups
rollback.

Marque visible :
P6ONE.

Ne plus exposer ONEPILOT
comme nom commercial public.

Tester :
Auth
MFA
tenant
all modules
emails
uploads
webhooks test
RLS
forms
routing
SSL
performance
responsive.

Pas de secret exposé.

Ne pas basculer DNS de production
avant autorisation et Release Gate.

VERDICT :
L9_CLOUD_PREVIEW_PASS.

------------------------------------------------------------
L10 — STRIPE
------------------------------------------------------------

Brancher réellement le moteur
Subscription Engine à Stripe.

Mode test d'abord.

Checkout
Portal
Subscriptions
Invoices
Webhook
Entitlements
Seats
Usage
Cancellation
Downgrade
Grace policy
Refund scenarios.

Tests E2E multi-tenant.

Passage clés LIVE :
autorisation explicite.

VERDICT :
L10_STRIPE_TEST_E2E_PASS.

------------------------------------------------------------
L11 — IA & INTEGRATIONS
------------------------------------------------------------

Figer les capacités IA détaillées
dans le lot IA précédent.

Intégrations nécessaires seulement,
sans construire une marketplace géante.

Contrats :
identités
permissions
tenant
documents
actions
notifications
webhooks
audit.

Tests :
prompt injection
hallucination
source citation
permissions
agent tool access
consentement
coût
fallback
latence.

VERDICT :
L11_AI_INTEGRATIONS_PASS.

------------------------------------------------------------
L12 — GLOBAL RELEASE GATE
------------------------------------------------------------

Objectif :
décision objective de readiness.

Tester sur Preview/Staging stable :

auth
MFA
onboarding tenant
plans
billing
Commerce
Projet
Qualité
RH
Finance
Documents
Pilotage
IA
cross-module E2E
sécurité
RGPD
exports
PDF
emails
Storage
responsive
light/dark
FR/EN si supporté
performance
accessibilité
observabilité
backups
rollback.

Vérifier :
typecheck
lint (zero new regression)
build
diff-check
migrations
tests SQL
tests API
tests navigateur
UI Golden.

Aucun BLOCKER.
Aucun MAJOR.
Aucun PENDING REQUIRED.

Produire :
GO / NO-GO factuel.

VERDICT :
P6ONE_SAAS_RELEASE_GATE_L12_PASS.

============================================================
51 — SCÉNARIOS MÉTIER DE RECETTE
============================================================

NE PAS faire de QA uniquement sur pages vides.

Construire des scénarios complets et réalistes.

SCÉNARIO 1 — INDUSTRIE
Client industriel
RFP
GO/NOGO
Costing
Offre
Commande
Projet
WBS
Staffing
Risque
Action qualité
Livrable
Temps
Marge
Facture
Clôture.

SCÉNARIO 2 — ESN
Demande client
Skill requirements
Recherche ressource
Disponibilité
Compétence insuffisante
Montée en compétence
Affectation
Timesheet
Coût
Facturation régie
Retard paiement.

SCÉNARIO 3 — RECRUTEMENT
Need
Sourcing
Candidate
Prequalification
Technical interview
RH review
GO
Offer
Accepted
Contract
Onboarding
Trial
Active resource
Skills
Staffing.

SCÉNARIO 4 — QUALITÉ
Audit
Finding
NC
Criticality
8D/CAPA
Action
Validation
Evidence Document
Closure
KPI.

SCÉNARIO 5 — CONFLIT MULTI-TENANT
Même nom de client ou ressource
dans deux entreprises différentes.

Aucune collision ni fuite.

SCÉNARIO 6 — FINANCE
Projet déficitaire
actual cost supérieur prévision
variation marge
EAC
facture partielle
avoir
paiement partiel.

SCÉNARIO 7 — DONNÉE MANQUANTE
Contrat manquant
Coût absent
Temps inconnu
Skill non validée
KPI tronqué
Projet sans baseline.

Jamais faux zéro/100 %.

SCÉNARIO 8 — AUTORISATIONS
READ only
WRITE
EXPORT
MANAGER
SELF
ADMIN sans grant métier
Cross-tenant
Session révoquée.

NOVA :
strictement aucune mutation.

============================================================
52 — REVUE MÉTIER EXÉCUTIVE
============================================================

À chaque module,
effectuer une revue comme :

CEO/DG
COO
CFO
DRH
CTO/CIO
CISO/DPO
Directeur Commercial
Directeur Projet
Directeur Qualité
PMO
Resource Manager
Skills Manager
Responsable Formation
Chef de Projet
Consultant
Utilisateur standard.

Questions obligatoires :

Est-ce utile ?
Est-ce fiable ?
Est-ce plus simple qu'Excel ?
La donnée est-elle cohérente ?
La décision est-elle compréhensible ?
L'action est-elle possible ?
La permission est-elle correcte ?
L'interface est-elle Golden ?
Le résultat est-il auditable ?
Le workflow va-t-il réellement au bout ?

Si NON :
créer un écart précis.

============================================================
53 — BENCHMARK CONCURRENTIEL
============================================================

S'inspirer des bonnes pratiques de :

SAP
Salesforce
Workday
Oracle
Microsoft Dynamics
Monday
Jira/Atlassian
ServiceNow
grands SIRH/WFM/PSA/ERP
et références sectorielles adaptées.

Utiliser benchmark pour identifier :

- capacités incontournables ;
- parcours utilisateurs ;
- analytics ;
- collaboration ;
- simplicité ;
- automatisation ;
- gouvernance ;
- sécurité ;
- intégration.

NE PAS copier leur code,
leurs composants propriétaires
ou leurs contenus protégés.

Ne pas construire toute leur complexité.

La différenciation P6ONE :

SIX DOMAINES BUSINESS
+
UNE EXÉCUTION CONNECTÉE
+
UNE UX COHÉRENTE.

============================================================
54 — PERFORMANCE ET SCALABILITÉ
============================================================

Tester avec volumes réalistes :

100+ ressources
829+ compétences
nombreux projets
nombreuses actions
nombreux documents
nombreuses écritures Temps
plusieurs tenants
plusieurs rôles.

Chercher :
N+1
pagination manquante
REST tronqué
requête lente
rerender excessif
calcul agrégé incorrect
exports trop volumineux
concurrency issues
lock contention.

Garder temps de chargement
et interaction crédibles.

Ne pas fixer de SLO arbitraire
sans mesurer la baseline ;
définir des seuils explicites
avant certification finale.

============================================================
55 — QUALITÉ ET GATES
============================================================

Pour chaque lot :

FUNCTIONAL MATRIX
GOLDEN UI MATRIX
PERMISSION MATRIX
TENANT MATRIX
E2E MATRIX
PERFORMANCE MATRIX
INTEGRATION MATRIX
RELEASE DEPENDENCY MATRIX.

Severity :

BLOCKER :
fuite, corruption, sécurité,
workflow critique impossible.

MAJOR :
mauvais KPI,
fonction perdue,
mauvais droit,
UI critique inutilisable,
cross-module incohérent,
erreur de calcul,
F5 critique cassé.

MINOR :
cosmétique non bloquante.

POST-V1 :
amélioration non nécessaire
à la promesse commerciale V1.

Corriger BLOCKER et MAJOR.

Ne pas engager des mois
pour un MINOR isolé.

Le gel doit être exigeant
mais orienté capacité à vendre
et exploiter réellement P6ONE.

============================================================
56 — ORDRE OPÉRATIONNEL OPTIMISÉ
============================================================

Le programme comporte L0–L12,
mais l'exécution doit respecter
les dépendances et les freezes.

ORDRE À PRIVILÉGIER :

A — terminer RH et le freezer.

B — terminer Finance et le freezer.

C — terminer Documents/GED et le freezer.

D — terminer Pilotage et le freezer.

E — terminer IA et le freezer.

F — fermer les intégrations de Profile,
    Core, Admin, Entitlements, Golden
    réellement impactées.

G — stabiliser dataset multi-tenant.

H — exécuter E2E transverse.

I — Security/RGPD final.

J — nettoyage DEV sûr et contrôlé,
    sans détruire les fixtures de preuve.

K — Cloud Preview.

L — Stripe test E2E.

M — IA/Integrations final proof.

N — Release Gate L12.

Les prérequis techniques transverses
peuvent être réalisés avant leur étape
si cela évite une impasse.

Ne pas refaire les PASS acquis.

Ne pas différer un contrat canonique essentiel
jusqu'à l'étape d'intégration finale.

============================================================
57 — SITE PUBLIC / GO-TO-MARKET
============================================================

Le site public P6ONE existe séparément.

NE PAS mélanger les repos.

Après Release Gate SaaS,
préparer l'alignement final :

site public
plans/prix
product capabilities
démo
onboarding
inscription
connexion
billing
documents légaux
emails
analytics
marketing
DNS
SEO/indexation
support
status.

Le site reste dans :
C:\projets\p6one-web

Respecter son freeze existant.

Ne pas réécrire le site public
pendant le développement RH/Finance
sans dépendance directe.

Ne pas basculer DNS
ni lever noindex prématurément.

============================================================
58 — READINESS PRODUCTION
============================================================

Avant production :

secrets réels
MFA prod configuration
autorités humaines recovery
transport notifications
rétention audit
backup automatique
restore validé
rollback
monitoring
alerting
emails
domaines
SSL
WAF/rate limit
security headers
RGPD
legal
Stripe LIVE
support
incident runbook
capacity plan
cost monitoring.

La réussite des tests en local
ne vaut pas readiness production.

Les changements réels de production,
paiements réels et DNS
restent soumis aux autorisations appropriées.

Ne jamais annoncer un GO-LIVE réel
sans preuve de déploiement effectif.

============================================================
59 — CONDITIONS DE RÉUSSITE PLATEFORME
============================================================

Une plateforme P6ONE terminée doit avoir :

- tous les domaines critiques exploitables ;
- flux métier réellement connectés ;
- aucune source métier dupliquée ;
- permissions cohérentes ;
- isolation tenant réelle ;
- UI Golden homogène ;
- responsive ;
- light/dark ;
- langues supportées cohérentes ;
- données et KPI traçables ;
- exports et documents exploitables ;
- E2E complets ;
- observabilité ;
- sécurité ;
- billing ;
- parcours client ;
- configuration production ;
- plans de sauvegarde et rollback.

Un écran joli
n'est pas un module terminé.

Un serveur PASS
ne remplace pas une preuve UI.

Un mock fonctionnel
n'est pas un E2E réel.

============================================================
60 — CHECKPOINT À CHAQUE INTERRUPTION
============================================================

AVANT QU'UN LOT OU UNE SESSION SE TERMINE :

mettre à jour le STATE.

Consigner :

LOT ACTIF
SOUS-LOT ACTIF
POINT EXACT
DERNIÈRE ACTION RÉUSSIE
DERNIÈRE ACTION INACHEVÉE
HEAD
WORKTREE
ENV
PREUVES ACQUISES
PREUVES INVALIDÉES
BLOCKERS
MAJORS
PENDING
PROCHAINES ACTIONS
COMMANDES DE REPRISE SI UTILES.

En cas de coupure brutale,
la reprise doit pouvoir s'appuyer
sur les dernières écritures persistées.

Faire les checkpoints progressivement,
pas uniquement à la toute fin.

À la prochaine instruction :

REPRENDS

relire STATE
puis poursuivre directement.

============================================================
61 — REPORTING AU FOUNDER
============================================================

Rapport court à chaque étape cohérente :

FAIT
PASS
EN COURS
BLOCKER
MAJOR
PENDING
NEXT STEP.

Après freeze :

VERDICT
HASH
FICHIERS
PREUVES
RISQUES
MINOR
POST-V1
DÉPENDANCES
LOT SUIVANT.

Ne pas solliciter le Founder
pour chaque micro-décision d'implémentation.

Seules les décisions réellement
stratégiques, irréversibles,
financières ou sensibles exigent
un arbitrage spécifique.

============================================================
62 — INSTRUCTION FINALE
============================================================

JE VEUX UNE PLATEFORME UNIQUE :

P6ONE SaaS.

PAS UNE COLLECTION DE MODULES
DÉVELOPPÉS DIFFÉREMMENT.

OBJECTIF :

ADMIN
ACCUEIL
COMMERCE
PROJET
QUALITÉ
RH
FINANCE
DOCUMENTS
PILOTAGE
IA

=
UNE ARCHITECTURE
UNE IDENTITÉ VISUELLE
UNE DONNÉE CANONIQUE
UNE SÉCURITÉ
UNE EXPÉRIENCE UTILISATEUR
UNE PLATEFORME.

Ne pas recommencer.
Ne pas oublier.
Ne pas réinventer.
Ne pas perdre le métier.
Ne pas multiplier les tests inutiles.
Ne pas déclarer PASS prématurément.

Conserver les preuves.
Construire les capacités manquantes.
Corriger les impacts réels.
Tester de façon ciblée.
Freezer lot par lot.
Poursuivre les lots suivants.
Préparer la production.

POINT D'ENTRÉE IMMÉDIAT :

RECRUTEMENT RH
→ TRANSITION RESSOURCE/CONTRAT
→ PARCOURS E2E RESTANTS
→ CONVERGENCE RH
→ FREEZE RH
→ FINANCE
→ GED
→ PILOTAGE
→ IA
→ L0–L12 GATES RESTANTS.

À CHAQUE « REPRENDS » :

CONTINUER AU DERNIER CHECKPOINT,
SANS RÉEXÉCUTER L'ACQUIS,
JUSQU'À LA FIN DU PROGRAMME.

VERDICT FINAL ATTENDU
UNIQUEMENT SI RÉELLEMENT PROUVÉ :

P6ONE_SAAS_RELEASE_GATE_L12_PASS

FIN DE L'INSTRUCTION MAÎTRE.


## Actualisation directrice — Programme maître de convergence V2, 26 octobre 2026

Le texte utilisateur ci-dessous actualise et complète le cadrage historique. En cas de différence UX, le V2 prévaut. Preuves, freezes, roadmap L0–L12 et limites d’autorisation sont conservés. Source SHA256 : 1404377cd1ad44c585d2dcca6802068769faa8f5fe8cf07f198e97873360e855.


P6ONE SAAS — PROGRAMME MAÎTRE DE CONVERGENCE V2
DATE : 26 OCTOBRE 2026

MISSION :
FINALISER TOUS LES DOMAINES P6ONE SAAS,
LES INTÉGRER, LES TESTER, LES FREEZER
ET ATTEINDRE LE RELEASE GATE L12.

REPO SAAS :
C:\projets\onepilot

SOURCES MÉTIER :
C:\projets\onepilot\docs\sources-metier

SITE PUBLIC DISTINCT :
C:\projets\p6one-web

============================================================
00 — INSTRUCTION PERMANENTE
============================================================

CETTE INSTRUCTION ACTUALISE ET COMPLÈTE
LE PROGRAMME MAÎTRE L0–L12 EXISTANT.

Elle ne doit pas faire perdre :
- les freezes ;
- les preuves ;
- les corrections ;
- les décisions ;
- les modèles métier ;
- les composants ;
- les scénarios de recette ;
- les étapes du programme.

Tu dois conserver la totalité de la roadmap
jusqu'au RELEASE GATE L12.

Lorsque je dis :

REPRENDS

tu dois :

1. Lire AGENTS.md.
2. Lire le PROGRAM MASTER.
3. Lire P6ONE_PROGRAM_STATE.json.
4. Lire les derniers checkpoints.
5. Lire le registre des preuves.
6. Lire les matrices d'écarts.
7. Vérifier HEAD, diff et environnement.
8. Identifier la dernière action terminée.
9. Reprendre au dernier delta inachevé.
10. Poursuivre sans rejouer l'acquis.
11. Terminer le lot et ses gates.
12. Prononcer le freeze si réellement prouvé.
13. Passer au lot suivant.
14. Continuer jusqu'au Release Gate L12.

Ne pas demander un nouveau cahier des charges
à chaque interruption ou épuisement des quotas.

Ne pas réaliser d'action destructive,
financière ou de production non autorisée.

============================================================
01 — PROBLÈME PRODUIT À RÉSOUDRE
============================================================

Le moteur métier RH progresse.

MAIS L'EXPÉRIENCE UTILISATEUR
RESTE INSUFFISANTE.

Les symptômes observés :

- trop de clics ;
- trop de boutons ;
- sous-vues confuses ;
- informations cachées ;
- drawers ouverts inutilement ;
- formulaires trop longs ;
- matrices difficiles à remplir ;
- graphiques incompréhensibles ;
- tableaux non homogènes ;
- couleurs manquantes ;
- anciens styles RH ;
- blocs mal hiérarchisés ;
- indicateurs peu exploitables ;
- navigation excessive ;
- incohérences entre pages.

CE N'EST PAS UN PROBLÈME COSMÉTIQUE.

C'est un problème d'architecture UX.

L'objectif n'est plus de corriger
un bouton ou un champ isolé.

L'objectif est de rendre chaque
workflow métier directement exploitable.

============================================================
02 — PRINCIPE UX : MATRIX FIRST
============================================================

Lorsque le métier consiste à renseigner,
comparer, contrôler ou valider plusieurs lignes :

PRIVILÉGIER UNE MATRICE DIRECTEMENT ÉDITABLE.

Exemples :

Compétences
Onboarding
Tutorat
Objectifs
Évaluations
Plan de charge
Affectations
Planning
Budgets
Prévisions
Relevés de temps
Registres d'actions
Checklists
Documents à valider.

Structure préférée :

PREMIÈRE COLONNE :
Thème / Chapitre / Groupe
avec chevron ouvrir/replier.

DEUXIÈME NIVEAU :
Sous-thème / Sous-chapitre si nécessaire.

LIGNES :
éléments métier concrets.

COLONNES :
informations à renseigner.

Exemple :

THÈME ▼
  Étape
  Responsable
  Début
  Échéance
  Statut
  Preuve
  Commentaire
  Validation.

L'utilisateur doit voir immédiatement
ce qu'il peut faire.

============================================================
03 — INTERACTION DIRECTE
============================================================

OBJECTIF :

CONSULTER
→ MODIFIER DANS LA MATRICE
→ ENREGISTRER.

Éviter :

Consulter
→ Ouvrir
→ Modifier
→ Déplier
→ Sélectionner
→ Ouvrir formulaire
→ Descendre
→ Enregistrer
→ Revenir
→ Actualiser.

Pour une édition simple :

- clic dans la cellule ;
- saisie ;
- validation immédiate ou groupée ;
- feedback visible.

Limiter fortement le nombre d'interactions.

Cible ergonomique :
une cellule éditable doit généralement
être accessible en un ou deux clics
depuis la matrice.

Les opérations complexes peuvent
ouvrir un drawer Golden.

Mais jamais un drawer simplement
pour modifier une date, un statut,
une quantité ou un niveau de compétence.

============================================================
04 — MATRICES : CONTRAT COMPLET
============================================================

Toute matrice doit permettre,
selon le métier et les permissions :

- ouvrir/replier un chapitre ;
- ouvrir/replier un sous-chapitre ;
- tout ouvrir ;
- tout fermer ;
- rechercher ;
- filtrer ;
- trier ;
- naviguer au clavier ;
- éditer en ligne ;
- modifier plusieurs cellules ;
- enregistrer un lot ;
- annuler les modifications non sauvegardées ;
- visualiser les modifications ;
- afficher une erreur à la bonne cellule ;
- conserver le contexte après F5 ;
- restaurer le focus ;
- consulter l'historique ;
- exporter si autorisé ;
- agrandir dans APP_EXPANDED.

Les colonnes importantes doivent
rester visibles pendant la navigation.

Étudier :
sticky header,
sticky first column,
virtualisation,
pagination,
chargement progressif.

Ne pas sacrifier la performance
pour une matrice de 829 compétences.

============================================================
05 — ÉVALUATION UX OBLIGATOIRE
============================================================

Pour chaque parcours, répondre :

Combien de clics ?

Combien de changements d'écran ?

Combien de fois faut-il rechercher
la même information ?

Combien de champs sont ressaisis ?

Peut-on compléter plusieurs lignes
sans ouvrir plusieurs formulaires ?

L'utilisateur comprend-il directement
ce qu'il doit renseigner ?

Le résultat est-il visible immédiatement ?

L'erreur est-elle expliquée clairement ?

La plateforme est-elle plus rapide
et plus fiable qu'Excel ?

Si NON :
le parcours n'est pas terminé.

============================================================
06 — GOLDEN UI : UNE RÉFÉRENCE CONCRÈTE
============================================================

Références obligatoires :

#1 ADMIN
#2 COMMERCE
#3 PROJET
#4 QUALITÉ.

Ces quatre modules ont été
validés comme référence.

Ne pas simplement importer
un composant P6 puis modifier
arbitrairement toute la présentation.

IL FAUT OBTENIR LE MÊME RENDU FINAL.

Comparer réellement :

- proportions ;
- dimensions ;
- police ;
- poids typographique ;
- couleurs ;
- espacements ;
- pictogrammes ;
- bordures ;
- boutons ;
- navigation ;
- hiérarchie ;
- tableaux ;
- cartes ;
- formulaires ;
- analyses ;
- animations discrètes ;
- comportements ;
- agrandissement.

============================================================
07 — RECETTE VISUELLE GOLDEN
============================================================

UTILISER LE NAVIGATEUR / EXTENSION
AUTORISÉE DISPONIBLE.

Ouvrir réellement :

Admin
Commerce
Projet
Qualité

puis la page RH correspondante.

Comparer visuellement
les rendus réels côte à côte
ou à dimensions identiques.

Ne pas conclure uniquement
à partir du nom du composant.

Une primitive réutilisée
peut être mal configurée
ou entourée de composants legacy.

Vérifier le résultat final.

Faire cela par FAMILLE DE PAGES,
pas un contrôle isolé.

Exemple :

Commerce Kanban
→ Recrutement Kanban.

Projet/Qualité Table
→ Ressources Table.

Admin Form
→ RH Form.

Projet Analytics
→ Charge/Capacity.

Qualité Synoptique
→ Architecture RH.

============================================================
08 — DESIGN SYSTEM IMMUTABLE
============================================================

Réutiliser les primitives réelles :

P6ViewSwitcher
Golden DataTable
Golden Form/Drawer
AnalyticsGrid
Actions Bar
KPI
Badge
Alert
Help
Kanban
Gantt
WBS
Synoptique
APP_EXPANDED

ou leurs noms réels constatés
dans le dépôt.

Réutiliser les tokens existants.

Ne pas créer de palette RH.

Même état = même couleur.

Vert/emerald :
validé, conforme, actif.

Ambre :
en cours, vigilance.

Rose/rouge :
critique, refus, retard, surcharge.

Bleu/sky :
information, planifié.

Indigo/violet :
sélection et structure.

Gris :
inactif, neutre, inconnu.

Les couleurs doivent aider à comprendre,
pas décorer arbitrairement.

============================================================
09 — STRUCTURE DES PAGES
============================================================

Chaque page métier :

1. Navigation module.
2. Header : titre et description.
3. Actions de page.
4. KPI compacts.
5. Périmètre d'analyse.
6. Sous-vue locale si nécessaire.
7. Alertes et recommandations.
8. Visualisations.
9. Tableau/Cartes/Kanban.
10. Détail/édition.

Ne pas placer plusieurs sous-onglets
avant le titre principal.

Ne pas empiler :
onglets → sous-onglets → sélecteur
→ nouvelle navigation.

Chaque niveau doit avoir
une vraie signification métier.

============================================================
10 — BOUTONS ET ACTIONS
============================================================

Barre Golden :

[Copier] [Agrandir] [Exporter ▼]

Même ordre et emplacement.

Bouton principal :
une seule vraie action primaire
par contexte.

Exemples :
Nouveau besoin
Nouveau collaborateur
Créer candidature
Enregistrer bilan.

Boutons secondaires sobres.

Historique et Aide :
patterns Golden transverses.

Pas d'énormes boutons texte.

Pas de double action équivalente.

Actions de ligne :
menu trois-points Golden.

Pas de Voir/Modifier/Annuler
juxtaposés dans chaque ligne.

============================================================
11 — TABLEAUX
============================================================

Tous les tableaux métier :

tri
filtre
recherche
colonnes distinctes
statuts colorés
actions standard
pagination
scroll propre
APP_EXPANDED
export permissionné.

Pour les filtres énumérables :

afficher les valeurs réellement présentes
dans le périmètre autorisé.

Permettre multi-sélection.

Pour les nombres :
plages/min/max si pertinent.

Pour les dates :
intervalles.

Ne pas proposer uniquement
un filtre texte générique.

Limiter les tableaux géants :
pagination ou virtualisation.

Les champs du formulaire
doivent rester accessibles
dans la table complète, le détail
ou l'export selon droits.

============================================================
12 — CARDS ET KANBAN
============================================================

Réutiliser le Kanban Commerce.

Dans Recrutement :
adapter seulement les données métier.

Carte candidat :

identité autorisée
poste
étape
statut
responsable
prochaine action
échéance
alerte
priorité.

Badges :
couleurs Golden sémantiques.

Ne pas rendre toutes les cartes
grises et monotones.

Ne pas non plus transformer
le Kanban en arc-en-ciel.

Une couleur doit indiquer
un état ou un risque.

Cartes :
densité utile,
pas une information par ligne
avec de grands blancs.

Actions contextuelles cohérentes.

============================================================
13 — FORMULAIRES
============================================================

Éliminer les formulaires legacy
sur toutes les pages RH.

Golden Form obligatoire.

Sections claires.
Champs regroupés.
Labels lisibles.
Erreurs à côté du champ.
Validation cohérente.
Annuler/Enregistrer homogènes.

Les formulaires doivent montrer
les données réellement importantes,
sans masquer des champs obligatoires
dans des panneaux fermés.

Ne pas ouvrir un formulaire complexe
pour une simple modification de cellule.

Ne pas construire des pages de
plusieurs écrans pour 3 champs.

Drawer seulement si nécessaire.

============================================================
14 — RH : NAVIGATION CIBLE
============================================================

Navigation principale :

Vue d'ensemble
Parcours RH
Ressources
Staffing & capacité
Temps & absences
Compétences
Analyses.

Parcours RH juste après Vue d'ensemble.

Sous-vues :
niveau secondaire clair et discret.

Pas de deuxième navigation
visuellement identique au menu principal.

Architecture/Référentiels RH :
dans Ressources/Configuration selon logique.

============================================================
15 — RH : COMPÉTENCES MATRIX FIRST
============================================================

Conserver les 829 compétences
et leur arborescence canonique.

Matrice principale :

CHAPITRE ▼
  SOUS-CHAPITRE ▼
    COMPÉTENCE.

Colonnes :

Compétence
Attendu N0-N4
Initial
Auto-évaluation
Validé
Cible
Requis Projet
Gap
Validité
Preuve/Commentaire.

L'utilisateur doit pouvoir
renseigner son bilan
directement dans cette matrice.

Batch save.

Pas un formulaire par compétence.

Les 829 compétences ne doivent pas
toutes être obligatoires :
filtrer selon métier/profil/projet.

Catalogue complet accessible.

VALIDATION indépendante.

Une auto-évaluation ne doit jamais
écraser un niveau validé.

Niveau N4 ou compétences critiques :
workflow de validation renforcé
si configuré.

============================================================
16 — COMPÉTENCES DANS PROJET
============================================================

Le module Projet doit retrouver
LA MÊME MATRICE CANONIQUE.

Scope Projet.

Comparer :

compétences requises
niveaux requis
compétences des ressources
niveaux validés
validité
écarts
disponibilité.

Afficher :
couverture
manques
risques
actions possibles.

Pas de second Skills master.

Les plans de développement doivent
pouvoir proposer :

tutorat
formation
documentation
mentoring
compagnonnage
mise en pratique
recrutement
autre ressource.

============================================================
17 — RH : ONBOARDING MATRIX FIRST
============================================================

L'onboarding doit être
directement éditable dans sa matrice.

PREMIÈRE COLONNE :
Thème avec chevron.

LIGNES :
Étapes.

COLONNES :
Étape
Responsable
Début
Échéance
Date réelle
Statut
Preuve
Commentaire
Validation.

Toutes les étapes visibles
à l'ouverture du thème.

Edition inline.

Enregistrement transactionnel groupé.

Pas de boutons pour faire apparaître
chaque étape plus bas dans la page.

Progrès :
étapes réalisées / applicables.

Conserver :
28 étapes du modèle existant,
responsables,
preuves,
audit,
validation indépendante.

============================================================
18 — RH : RECRUTEMENT
============================================================

Préserver les PASS acquis.

Besoin
→ validation
→ candidature
→ entretiens
→ décision
→ offre
→ contrat
→ onboarding
→ période essai
→ ressource active.

Kanban Commerce adapté.

Table candidats Golden.

Créer/éditer les informations
directement lorsque pertinent.

Éviter les changements d'écran inutiles.

Intégrer :
prochain contact
relance
compte rendu
statut
GO/NOGO
prochaine action
date
responsable.

Confidentialité candidat stricte.

Docs sources :
docs/sources-metier.

============================================================
19 — RH : STAFFING/CAPACITY
============================================================

Conserver les moteurs prouvés.

Mais restaurer une expérience
graphique réellement professionnelle.

Vue principale :

charge prévisionnelle
charge réelle
capacité prévisionnelle
capacité réelle.

Compléments :
affecté
disponibilité
surcharge
sous-charge.

Trois unités :
heures
jours-homme
ETP.

Même série dans tous les modes.

Combiné :
BARRES + COURBES ensemble.

Barres :
mêmes séries si représentation pertinente.

Courbes :
mêmes séries.

Axe :
jour → 18/10
semaine → S42
mois → Oct.
trimestre → T4
année → 2026.

Aujourd'hui :
repère discret.

APP_EXPANDED :
graphique visiblement plus grand.

Pas de grande légende
ou détail qui mange le graphique.

Aucune donnée inventée.

============================================================
20 — CAPACITY : CALCULS
============================================================

Capacité issue de :

contrat
work pattern
quotité
calendrier
jours fériés
CP/RTT
absences
événements applicables.

France :
conserver les règles configurées.

Autres pays :
règles locales explicites.

ETP :
référence temps plein applicable
par ressource/période.

Ne pas utiliser 35 h universelles
ou 7 h universelles.

Convertir individuellement
avant d'agréger.

Tester :
35
36
37
37,5
38
39 h
temps partiel
multi-pays
multi-projets
congés
RTT
maladie
référence absente.

============================================================
21 — PROJET : GRAPH COMMUN
============================================================

Une primitive partagée
pour RH et Projet.

RH :
scope entreprise/ressources.

Projet :
scope projet.

Même graphique.
Même design.
Même calculs source.
Même modes.
Même unités.

Ne pas appeler "prévisionnelle"
une charge simplement affectée.

NOVA :
READ ONLY.

Revalider uniquement
les projections Projet impactées.

============================================================
22 — RH : TEMPS/ABSENCES
============================================================

Temps :
projets canoniques,
intercontrat,
validation indépendante,
audit,
historique,
coûts datés si disponibles.

Absences :
CP
RTT
formation
maladie
exceptionnel
familial
autres configurés.

Saisie simple :
journée
demi-journée
plage de dates.

Soldes :
acquis
planifié
consommé
restant.

Confidentialité des motifs.

Ne pas exposer les données RH privées
dans Projet ou Staffing.

============================================================
23 — RH : RESSOURCE 360
============================================================

Une ressource canonique.

Fiche complète structurée :

identité autorisée
organisation
fonction
service
site
manager
contrat
coût daté
capacité
planning
affectations
temps
absences
compétences
onboarding
tutorat
entretiens
objectifs
documents
audit.

Distinguer les données
confidentielles selon permissions.

Conserver l'historique réel.

Pas de doubles fiches RH/Projet.

============================================================
24 — PRÉPARATION DES MODULES FUTURS
============================================================

DÈS MAINTENANT :

auditer les interfaces métiers
déjà présentes dans :

Commerce
Projet
Qualité
Admin
RH.

Inventorier les composants,
calculs, tableaux, graphes,
formulaires et objets canoniques
réutilisables dans :

Finance
Documents
Pilotage
IA.

Créer une matrice de réutilisation :

BUSINESS FUNCTION
CANONICAL SOURCE
GOLDEN COMPONENT
CURRENT MODULE
FUTURE MODULE
ADAPTATION REQUIRED
NEW DEVELOPMENT REQUIRED.

Ne pas attendre le démarrage
de Finance pour découvrir
qu'il existe déjà un composant.

============================================================
25 — FINANCE : PRÉPARATION ET EXÉCUTION
============================================================

Sources existantes :

Commerce
Devis
Commande
Projet
Ressources
Temps
Tiers
Documents.

Réutiliser :

costing
project budget
resource cost
invoice
margin
forecast.

Créer/compléter :
budget
engagé
réalisé
reste à faire
EAC/ETC
facturation
paiement
marge
rentabilité
cash
analyses.

Golden UI.

Même primitives graphiques
que Projet/Commerce.

Pas de second moteur
de coûts ressources.

Tester :
cross-tenant
multi-devises
arrondis
dates de taux
audit
approbations
rollback
facture partielle
avoir
paiement partiel.

Freeze dédié.

============================================================
26 — DOCUMENTS / GED
============================================================

GED canonique unique.

Réutiliser :
Document master
Storage
Audit
Permissions
Golden Table
Golden Cards
Golden Drawer.

Fonctions :
arborescence
dossiers
upload
preview
versions
métadonnées
recherche
droits
approbations
archivage
rétention
export.

Liens :
Commerce
Projet
Qualité
RH
Finance
IA.

Pas de GED par module.

Confidentialité stricte.

Freeze dédié.

============================================================
27 — PILOTAGE
============================================================

Pilotage ≠ Accueil.

Pilotage :
vue consolidée direction.

Réutiliser les KPI canoniques.

Commerce
Projet
Qualité
RH
Finance
Documents.

Ne pas réinventer les formules.

Chaque KPI :
définition
source
unité
période
scope
permission
couverture.

Créer dashboards :
DG
COO
CFO
DRH
Commerce
PMO
Qualité.

Graphes Golden.
Filtres Golden.
Drill-down.
Alertes actionnables.

Freeze dédié.

============================================================
28 — IA
============================================================

IA transversale
tenant-aware
permission-aware.

Cas :
Meeting
Reporting
RFP
Contract
Staffing
Skills
Capacity
Finance
Qualité
Documents
Pilotage.

Agents spécialisés si utiles.

Réutiliser :
Action
Document
Projet
Tiers
Ressource
Finance
Audit.

Aucune permission IA supérieure
à celle de l'utilisateur.

Approbation humaine
pour mutation sensible.

Tests :
prompt injection
cross-tenant
source citation
hallucination
coût
latence
quota
audit
fallback.

Freeze dédié.

============================================================
29 — MÉTHODE DE RECETTE PAR SCÉNARIOS
============================================================

Ne pas tester seulement
des tables et formulaires isolés.

Reprendre la méthode NOVA.

Créer des parcours métier réalistes
avec données synthétiques cohérentes.

ASTERIA
NEXA
ORION
ou tenants de recette autorisés.

Scénarios :

Lead → Devis → Commande → Projet.

Projet → WBS → Staffing → Temps → Coût.

Besoin recrutement
→ Candidat → Entretiens
→ Contrat → Ressource → Onboarding.

Compétences RH
→ Matching Projet
→ Gap → Développement.

Absence
→ Capacité
→ Staffing
→ Risque projet.

Non-conformité
→ Action
→ CAPA
→ Preuve GED.

Projet
→ Facture
→ Paiement
→ Marge.

Tester :
réussite
échec
reprise
refus
concurrence
permission
cross-tenant
F5
audit.

NOVA historique reste READ ONLY.

============================================================
30 — AUTORECETTE GOLDEN
============================================================

POUR CHAQUE ROUTE :

- comparer au Golden réel ;
- mesurer l'espace ;
- vérifier boutons ;
- vérifier couleurs ;
- vérifier polices ;
- vérifier architecture ;
- vérifier filtres ;
- vérifier tables ;
- vérifier formulaire ;
- vérifier matrices ;
- vérifier graphique ;
- vérifier cartes ;
- vérifier Kanban ;
- vérifier APP_EXPANDED ;
- vérifier light/dark ;
- vérifier responsive ;
- vérifier FR ;
- vérifier F5 ;
- vérifier permissions.

Faire toi-même ces contrôles
dans localhost/navigateur.

Ne pas demander à l'utilisateur
de trouver chaque anomalie.

Si un problème est découvert :
chercher toutes ses occurrences.

============================================================
31 — GATES DE FREEZE
============================================================

Un module n'est pas PASS
parce que typecheck ou SQL passe.

Il faut :

BUSINESS PASS
SECURITY PASS
TENANT PASS
PERMISSIONS PASS
TRANSACTION PASS
AUDIT PASS
GOLDEN UI PASS
BROWSER E2E PASS
RESPONSIVE PASS
LIGHT/DARK PASS
FR PASS
F5 PASS
EXPORT PASS
CROSS MODULE PASS.

BLOCKER = 0.
MAJOR = 0.
PENDING REQUIRED = 0.

Puis freeze.

Ne pas rejouer les PASS
sans delta impactant.

============================================================
32 — PROGRAMME L0–L12
============================================================

CONSERVER LE MASTER COMPLET DÉJÀ RÉDIGÉ.

L0 :
Freeze & Reset DEV sûr.

L1 :
Canonical Core.

L2 :
Golden UI Core.

L3 :
Admin Control Plane.

L4 :
Profile.

L5 :
Subscription Engine.

L6 :
Dataset multi-tenant.

L7 :
E2E métier global.

L8 :
Security/RGPD.

L9 :
Cloud Preview.

L10 :
Stripe.

L11 :
IA & Integrations.

L12 :
Release Gate.

Les domaines RH/Finance/GED/Pilotage/IA
sont des lots métiers à freezer
avant la validation globale.

Ordre conseillé :

RH
→ Finance
→ GED
→ Pilotage
→ IA
→ intégrations Core/Golden/Subscriptions
→ dataset final
→ E2E global
→ sécurité/RGPD
→ nettoyage DEV autorisé
→ Preview
→ Stripe
→ Release Gate.

Conserver les dépendances techniques
et les preuves acquises.

============================================================
33 — PERSISTANCE DU PROGRAMME
============================================================

Mettre à jour :

P6ONE_PROGRAM_MASTER_L0_L12.md
P6ONE_PROGRAM_STATE.json
P6ONE_PROOF_REGISTRY.csv
P6ONE_GAP_REGISTER.md
P6ONE_GOLDEN_COMPONENT_CONTRACT.md
P6ONE_CANONICAL_INTERFACES.md
P6ONE_RELEASE_RUNBOOK.md

Réutiliser les fichiers déjà existants.

Après chaque sous-lot :

LAST ACTION
CURRENT LOT
CURRENT STEP
NEXT EXACT ACTION
PASS
BLOCKER
MAJOR
PENDING
LAST HASH
FILES CHANGED
TEST REFERENCES.

À la prochaine instruction REPRENDS :
repartir de ces informations.

============================================================
34 — POINT IMMÉDIAT
============================================================

REPRENDRE AU DERNIER DELTA CODEX :

Graphique Charge/Capacité
et raccord RH → Projet.

Puis :

1. Corriger toute la famille de graphiques.
2. Corriger APP_EXPANDED.
3. Corriger modes/ETP/semaines ISO.
4. Faire sweep tableaux Golden.
5. Faire sweep formulaires Golden.
6. Faire sweep navigation/hiérarchie.
7. Finaliser matrices Compétences.
8. Finaliser matrices Onboarding.
9. Finaliser Kanban Recrutement.
10. Fermer les autres MAJOR RH.
11. Tester les parcours E2E.
12. FREEZER RH.
13. Poursuivre les autres lots.
14. Atteindre L12.

============================================================
35 — CRITÈRE PRODUIT FINAL
============================================================

Je ne veux pas d'une suite
de modules qui ressemblent
à plusieurs logiciels différents.

Je veux :

UNE PLATEFORME.

UNE ARCHITECTURE.

UN DESIGN SYSTEM.

UNE NAVIGATION COHÉRENTE.

DES MATRICES SIMPLES.

DES FORMULAIRES PROFESSIONNELS.

DES TABLEAUX EXPLOITABLES.

DES GRAPHIQUES LISIBLES.

DES PROCESSUS COMPLETS.

DES DONNÉES CONNECTÉES.

UNE SÉCURITÉ RÉELLE.

DES WORKFLOWS DE BOUT EN BOUT.

L'utilisateur ne doit pas avoir
besoin d'Excel pour terminer
une opération que P6ONE prétend gérer.

RESTAURER LA RICHESSE MÉTIER.

RÉDUIRE LES CLICS.

SIMPLIFIER LES PARCOURS.

RÉUTILISER LE GOLDEN.

TESTER COMME UN UTILISATEUR.

TESTER COMME UN MANAGER.

TESTER COMME UN DIRIGEANT.

FREEZER SEULEMENT APRÈS PREUVE.

PUIS CONTINUER JUSQU'AU RELEASE GATE L12.

FIN DE L'INSTRUCTION.



## Avenant 29 octobre — économie partagée et monnaie canonique

Le pilotage économique est partagé entre Commerce, Projet/PMO, RH, Finance/Contrôle de gestion et Pilotage selon les responsabilités et permissions effectives. Les opérationnels autorisés consultent leurs coûts de production et marges ; Finance consolide et fiabilise sans devenir le seul détenteur de l’information économique. IA consomme les mêmes projections permissionnées. Les rémunérations RH détaillées ne sont jamais déduites d’un droit de lecture économique agrégé.

Contrat préparé dans `src/lib/business/money.ts`, décimal commun `decimal.ts` réutilisé par `costing.ts`, adaptateur des snapshots Temps `resourceTimeValuation.ts`. Les composants consomment ce contrat ; aucune conversion locale indépendante. Taux explicites par nature/date/source/version, devises ISO connues, arrondi déclaré, refus des ambiguïtés et agrégat complet seulement si toutes les sources éligibles sont valorisées. Les sources restent intactes.

Inventaire : `money-canonical-source-inventory-20261029.json`. Commerce possède déjà costing/commandes en centimes exacts ; Projet possède currency/budgets/périodes ; RH possède contrats et snapshots Temps datés ; Facturation/Finance conserve des champs amount_eur/exchange_rate non suffisants pour attester une politique FX. Abonnements possède sa devise de facturation, distincte du reporting. Aucun moteur de taux historique gouverné ni devise organisationnelle de reporting n’est présent dans le banc RH audité.

**État réel :** contrat et tests ciblés en cours de qualification ; stockage/configuration serveur des politiques et taux approuvés non implémenté. `unconfiguredMoneyContext` est une frontière explicite d’absence, pas une configuration EUR de substitution. Ce manque reste MAJOR REQUIRED avant consolidation configurée et freeze. Les tests purs utilisant des taux explicitement synthétiques ne certifient pas le stockage, l’approbation, un fournisseur réel ou un E2E positif configuré.

BCE : source institutionnelle candidate vérifiée, non connectée. Ses taux sont publiés pour information et leur usage transactionnel est déconseillé ; une politique métier approuvée par nature de montant doit donc décider de leur admissibilité. Aucun téléchargement automatisé ni taux appliqué au banc. Source : https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html


## Avenant utilisateur du 1 novembre 2026 — requalification Golden exhaustive

Toutes les categories doivent avoir un badge colore stable et tous les libelles FR une traduction effective, pas seulement Absences. Harmoniser les selecteurs de vues graphiques sous le libelle Graphiques. Grille de deux graphiques ordinaires par ligne desktop ; exceptions preservees : Quality Target, choroplethe, matrice risques 4x4, radar complet Skills et plan de charge. Progression = barre + pourcentage, inconnu distinct de zero. Dates affichees jj/mm/aaaa, ISO conserve pour stockage/tri. Verifier boutons/cards en sombre, alertes canoniques et quatre KPI compacts apres le sous-workflow lorsque ce pattern s'applique. Changement d'unite Capacity conserve mode, periodes, series et activation ; seule conversion individuelle datee change les valeurs. Aucun freeze sur presence de composants seule.

## Precision utilisateur 1 novembre — plan de charge et selecteurs
Representation fixe : charges previsionnelle/affectee en barres, capacite previsionnelle bleue et reconstituee verte en courbes lineaires ; Temps approuve distinct optionnel. Select compact Previsionnel/Reel operationnel/Comparaison prevu-reel. Ecarts hachures actifs par defaut ; select scenario, unite, periode, bascule ecarts, navigation temporelle avec pictogrammes sur une ligne desktop, reflow mobile. Aucun controle de lissage ou choix redondant barres/courbes. References manquantes : ne pas inventer ; comparaison partielle explicitement couverte et population identique dans toutes unites, totaux complets distincts. Hachure interdite si ses bornes ne partagent pas le meme perimetre. Les libelles des registres d'analyse distincts restent uniques face a Graphiques ; aucune vue utile masquee.


## Précision utilisateur du 2 novembre — commandes de période compactes
Pour le plan de charge personnalisé, Vue et Du partagent le bord gauche; Du+champ puis Au+champ et navigation précédent/Aujourd’hui/suivant occupent une même ligne desktop/tablette, avec reflow mobile sans overflow. Le résumé conserve période et couverture explicites, détails secondaires. Aucune modification du moteur ni des preuves métier acquises.


## Précision du 2 novembre — couleurs des listes et statuts
Toutes les listes catégorielles sont concernées, dans tableau/cartes/Kanban et projections. Couleurs gouvernées communes par valeur canonique et contexte de catalogue, stables entre langues/représentations. Les variantes de présentation distinguent les phases sans changer leur sémantique métier (brouillon neutre≠validation, inconnu neutre). Un wrapper local ne doit pas contredire le registre commun. Références nominales contrôlées étendables dans CategoryValueColorRegistry; aucune génération aléatoire de couleurs ou réussite déduite. Audit navigateur exhaustif encore requis; preuve bornée RH/Commerce du2novembre acquise.

## Avenant utilisateur du 2 novembre — fermeture par familles

Certifier les causes communes dans cinq familles: A navigation/headers/sous-vues/actions; B formulaires/champs/dates/sélecteurs/validation/save/erreurs (priorité); C tableaux/matrices/filtres/pagination/sticky/exports; D graphes/KPI/badges/cartes/Kanban; E contrats/calculs/coûts/FX/permissions/interfaces. Références Golden existantes, rendu Chrome réel et échantillon des consommateurs. Pas de certification globale par import de primitive ou test source seul. KPI inconnus: matrice source, formule, couverture, cause, owner, action, résultat attendu. Préserver inconnus et confidentialité. Tests ciblés durant les deltas; gate complet après fermeture seulement. Aucune autorisation supplémentaire sensible ni freeze implicite.

## Priorité utilisateur du 2 novembre — démonstration et assistant IA V1
Ordre opérationnel actuel: P0 restaurer localhost:3000 existant, P1 sécuriser les parcours démonstration, P2 reprendre RH sans perdre ses deltas, P3 convergence Golden, P4 premières surfaces réellement connectées Finance/GED/Pilotage/IA, P5 vidéos puis P6 gates L0–L12. DEMO_READY, RH_FREEZE et RELEASE_READY restent distincts. 3000 est autorisé au diagnostic/restauration locale non destructive à configuration inchangée; son backend distant ne devient pas un banc d’écriture autorisé. NOVA/QA3002 toujours READ ONLY. Aucun nouveau JWT Founder, droit/MFA, paiement, migration distante, publication ou dépense implicite.
Banc DEMO distinct uniquement après vérification d’isolation/schéma et relations canoniques; aucune copie de données sensibles NOVA, aucun écrasement fixturesRH. Catalogue IA V1 complet29cas dans demo/AI_V1_USE_CASE_CATALOG.json, six prioritaires P01/P02/R01/F01/IA01/IA03. Assistant conversationnel global Golden, contexte/autorisation/collecte/calcul/analyse/sources/actions confirmées; mode déterministe clairement déclaré sans modèle, pas de textes fixes présentés comme IA. Registre de capacités typé à implémenter après P0, chaque cas exige preuve fonctionnelle/sécurité propre. Vidéos150s/90s16:9 et45s/20s9:16 seulement sur parcours réels, assets approuvés et données synthétiques; pas de MP4 annoncé avant création/vérification.

## Reprise utilisateur 03/11/2026 — MASTER DEMO360
Instruction complète conservée dans P6ONE_MASTER_EXECUTION_DEMO360_20261103.md. Ordre A: finir Pilotage et ses preuves, vérifier les routes et régressions3000; B: familles Golden; C: isolation puis dataset canonique DEMO360 et parcours; D: domainesRH/FX/Finance/GED/Pilotage/IA/socle; E: supports réels; F:gatesL12. P0Pilotage: pipeline pondéré distinct du CA, même source/devise/périmètre/autorisation Commerce; score Audit absent non calculable, jamais zéro. Audits avancés distants: dépendances schéma documentées, aucune migration implicite. OriginalNOVA/QA3002READONLY; aucun mélange ou écrasement3003. Chaque statut a ses preuves propres.

### Continuité vérifiée le 3 novembre2026
Reprise services RH existants et sessionWriterQA A prouvée; catalogue documentaire Golden/FR/catégories prouvé sur périmètre borné. La séparation READ/EXPORT du catalogue legacy est le prochain contrôle, sans nouveau grant. Voir PROGRAM_STATE et checkpointDEMO pour la reprise exacte; aucun changement de priorité, aucun freeze ou ReleaseGate attribué.

## Directive PRODUCT RECOVERY du 3 novembre
Texte utilisateur intégral: P6ONE_PRODUCT_RECOVERY_DIRECTIVE_20261103.md. L’ordre prioritaire0–12 complète le programme sans supprimer les exigences précédentes. Phase1GED:code et preuve positiveCSV bornés acquis;refus normalReader encore requis. Préflight du banc synthétique compatible anticipé comme dépendance explicite, aucune migration distante ni mutationQA3002/NOVA. Routes/sous-vues, consommateursGolden,12scénariosDEMO,FX/IA/abonnements et vidéos exigent leurs propres preuves.

### Dépendance Phase1 et GO limité — 3 novembre
ExtensionDEMO minimale schema-only3003 préparée en READ-only,fixturesRH préservées;pas d’acteur ni tenant créé. GO credentialofficiel<=8hpour3acteurs reçu,mais configuration/signature locale existante absente:aucuncredential généré. Retrouverprérequis sanscléglobale nouvelle. Les nouveaux registres d’acceptation sont des inventaires source et exigences, pas des gatesPASS. L’ordre Master et toutes limitations restent applicables.

## Directive Master V2 active — 03/11/2026
Sourceintégrale:P6ONE_MASTER_EXECUTION_DIRECTIVE_V2_20261103.md,empreinte4f3b81f957495b831177baf8baa682fe4a25a5ebfba10da9da72e09197654e63. Prioritéreconnexion3000/3003puisG1–G8partagésavecinventaire/recettedesconsommateurs. UnblocageDEMO reste localiséBLOCKED,n’immobilisepaslesautreslots. ContratV2Copier/Agrandir enconsultationREAD;EXPORTdistinctpourlesexportstructurés/fichiers. RepriseG1sourcepréparée,recettevisuelleouverte. AucunfreezeouL12attribué.

## Founder V3 — preuve bornée du 3 novembre 2026
Directive intégrale: P6ONE_FOUNDER_DIRECTIVE_V3_20261103.md. Chrome5 réel rétabli, F5 stable sur le deltaCompte. Pro v5 publié après GO conditionnel exact:24,90/mois et249/an;Solo9,90/99,Business34,90/349,Enterprise devis. Les5abonnements existants,16anciennesversions,8ancienstarifs,garanties,plans et317policies conservent leurs empreintes;ACL/owner/securityconfig RPC inchangés. Retourarrière etidempotence testés surTEMP avecROLLBACK. Compte séparé ducatalogue:Business360v2reste399/an,bénéficesetmodulescanoniquesconservés. SélecteurGoldencompact dans mêmeGoldenControlRow queProfil/Abonnement/Préférences,4vues,clavier et6formats vérifiés. Projet:résumé36px desktop/52pxmobile,formREADsanssave;3typesCommercialDocumentscouleurs distinctes. Preuvesréellesbornées,aucunfreeze global. NEXT_EXACT_ACTION:Poursuivre G1: autres aides/headers parmi23consommateurs; réviser le vocabulaire technique restant. Puis corriger le comparatif de capacités Abonnement encore fondé sur ancien décodage scopes/bénéfices plutôt que sur le registre de fonctionnalités. Quatreoffres/prix et sélecteurCompte sont acquis sur leur delta; ne pas les rejouer sans impact. DEMOcredential resteBLOCKED; FX positif gouverné et recettesRH restentouverts.


## Founder V4 — vertical slice Abonnements, 03/11/2026
La page est complète uniquement après données/calculs/workflows/permissions, composants Golden/actions/icônes/tables/filtres/badges/graphiques/cartes/formulaires/aide/sélecteurs, thèmes,390/768/1440,états vides,F5/navigation et preuves. Une famille exige tous ses consommateurs;un module toutes ses routesV1. Ordre:Abonnements puis Commerce,Projet,RH,Qualité,Finance,GED,Pilotage,IA et Admin/Profil/Sécurité;DEMO360 et L0-L12 conservés. Aucun freeze par correction isolée.
GO exact V4 reçu et exécuté uniquement sur ONEPILOT eqoddpmvxxfykumnvill:RPCget_public_plan_catalog enrichie des33définitions/allocations/disponibilités existantes. SHA256approuvé c6f28b8cc3bfb9839f6ae8301ecde05e9c38344e4640dd415f8b2628bd6ecb72. Fichier physique réaligné sur les octets approuvés après transformation Windows des fins de ligne;aucun SQL exécuté avant concordance exacte. Idempotence et retour arrière exact TEMP/ROLLBACK acquis. Quatreoffres préservées;plans4,versions17,prix9,abonnements5,entitlements295,features33,grants0,garanties0:empreintes identiques avant/après. Policies317public+4storage etACL/owner/config inchangés. Aucuneautreécrituredistanteautorisée.
Comparateur:GoldenTable;source canonique feature_catalog/allocations de la version approuvée;plus aucune inférence depuis scopes legacy ou texte des bénéfices. IA prévue non disponible, services sur devis/contrat;une attribution ne crée aucun droit individuel. Métadonnées de disponibilité commerciale ne valent pas certification E2E de chaque domaine.
Utilisation:raccord normal à canonical_tenant_seats SECURITY INVOKER aprèshas_organization_role(owner/admin),incluant l’autorité plateforme existante. Chrome normal/F5:50limite technique,5utilisés,0réservés,45disponibles;pas de licences achetées déduites. Reader partiel interdit de total organisation. Correction du diagnostic:la source existe;la première inspection multi-statement n’avait montré que son dernier résultat. Aucun changement SQL/droit nécessaire au raccord.
Autresdeltas:libellésFR/aide compacte/version souscrite visible;KPIAccès datés etéchéances futures;READ/Copier distinct d’EXPORT et administration;empty-stateGoldenTable visible sur mobile;contrôles etscrollbars natifs suivent le thème.18tests ciblés ettypecheck PASS;recette complète33features/4sous-vues etpermissionsréelles encore ouverte. InstabilitéCDP/HMR ponctuelle:nepasvalider uneinteraction interrompue ni unancienclichérapide décalé. VoirPROGRAM_STATE pourNEXT_EXACT_ACTION. Abonnements,RH,L12=NOT_READY.


## Founder V5 — reprise opérationnelle du 04/11/2026
Priorité Abonnements puis RH et familles Golden;Commerce/Projet/Qualité,Finance/GED/Pilotage/IA,DEMO360etL12 restent requis. Voir PROGRAM_STATE pour le delta exact. Catalogue4offres,33capacités/CSV etlicences50/5/0/45 conservés,non rejoués. Aucuneécrituredistantesupplémentaire.
Actions/formulaireCompte rationalisés:une primaire,boutonsGolden,informationpaiement compacte,formulaireP6BusinessForm avecmotifobligatoire etabandonprotégé.6formats390/768/1440clair-sombreobservés;Continuerconserve/Abandonnerferme;sanssoumissionmétier. FiltreCompte migréversP6ColumnFilter,datesfiltréessurISOsourceetaffichéesFR;typesPASS,preuveaprèsdernierHMRouverte.
CandidatAuthGuard6301NONINTÉGRÉ:conditionportailsnon satisfaite,drawerGoldenréel sousbody horsconteneurmasqué/inert. Ancien42eainchangé.9testsinitiauxneprouvaientpasportails. OptionAcomplexe(chaqueportail/effet/focusdoitêtresuspendu);optionBpréféréeenpréparation:étatmémoireborné,sansDOMretenu,nistoragepersistant,aucunerestitutionavantvalidationdumêmecontexte,clearàtoutrefus/changement.14testsduvaultisoléPASS;pasd’adaptateurd’événementsréels,pasdenouveauGOd’intégration,pasdePASSAuthGuard.
BancRH3003:sessionWriterQA Aexistante retrouvée,serviceslocauxactifs;transactionREADONLYdansbasep6one_resources_hr_20261022confirme171+2ressources. Pasdegrant,fixture,Auth/MFA/RLSouNOVAmodifié. Compte/RH/L12NOT_READY;leslotssansdépendanceguardcontinuent.


### V5 — sous-lots Compte puis références RH, 04/11/2026
Compte : filtre de colonne migré vers P6ColumnFilter et son vrai contrat (intervalles dates sur ISO source, valeurs affichées FR). Panneau observé dans les bounds à390px, Reset/Échap/focus corrects ; F5 conserve Analyses d’usage. Table personnelle vide sous Founder : accès plateforme explicitement distingué d’une attribution personnelle. Multisélection sur données peuplées, acteur restreint, Copier image et revalidation restent PENDING ; aucun Abonnements Golden PASS.
RH : deux sites homonymes réellement observés dans Nouvelle ressource. Le helper referenceOptionLabel affiche les codes déjà autorisés sans changer la valeur/id. Cinq listes dans chacun des deux formulaires création/modification en bénéficient. Huit placeholders anglais francisés et description technique retirée. Writer QA A : listes sans doublons, sélection d’un site dans le brouillon, Continuer puis abandon explicite ; modification d’une ressource synthétique chargée sans modification ni sauvegarde. Rendu1280sombre/création,390sombre/modification,390clair/création. Typecheck PASS. Lint :28erreurs/3avertissements existants avant et après, aucune régression diagnostique (décalages de lignes exclus) ; helper propre. Pas de replay CRUD serveur.
Preuves : account-v5-canonical-filter-browser-proof-20261104.json et rh-reference-labels-v5-browser-proof-20261104.json. Matrice existante105routes/125sous-vues réutilisée. Ressources RH/familleForm/Abonnements/L12 restent NOT_READY. NEXT_EXACT_ACTION dans PROGRAM_STATE ; AuthGuard ancien inchangé et candidat mémoire non branché.


## V6 — priorité freeze RH, brouillons de dates et contexte contractuel
La priorité active devient RH TRUE E2E FREEZE. Conserver les150preuves du départ;aucun ancien PASS rejoué sans impact. QA A171/QA B2 confirmés en READ ONLY dans la base locale exacte;WriterQA A/sessionretrouvés. AuthGuard42ea resteinchangé et candidat6301nonintégré;aucun Auth/MFA/RLS/grant/SQLdistantmodifié.
FAIL réel :31/02/2026seule dans Nouvelle ressource ne changeait pas la valeur canonique;formulaire prétendument vierge etAnnulerfermait sansconfirmation. Correctionpartagée : P6FormDraftContext ne stocke queid/validité/epoch, jamaisvaleurs/session. ResourceFormShell/P6BusinessForm/Need incluent cedraftdansdirty;P6DateInput l’enregistre;WorkflowSelector demandeabandon avantchangersection et réinitialiselesdraftsinvalidesconfirmés. ContrôlesUIWriter:Annuler/Fermer/Échap/Continuer/changementsection/abandon;dateeffacéeau retour. 4testsdatesPASS,typesPASS,lint7sources0/0. FormulaireAffectation migré duModallegacy versShell/Footer;validation/payload/optimisticlock inchangés etdatesdutablerenduesFR. Recettececonsommateurencoreouverte.
Résumé rythme commun sans3Nonrenseigné;source inconnue→instructionContrat&temps,sansfauxzéro. Aperçu contractuel : sourceabsente→instruction précise;source0sansdevise→deviseàchoisir;source0EUR→0EUR réel,autresbasesinconnuesrestentinconnues. Aucunchampdetest enregistré,aucun moteurFX/Finance concurrent ni taux appliqué.
Preuves bornées dansrh-form-date-draft-v6-browser-proof-20261104.json etrh-contract-empty-zero-v6-browser-proof-20261104.json. Unepremièrecapturepopup1440x557n’estpaspreuveduviewport900;capturesavecclipdel’intégralitéduviewportvérifié utiliséesensuite. TouslesgatesRHrestentNOT_READY;NEXT_EXACT_ACTION dansPROGRAM_STATE. Continuerlesconsommateursetlesformulaires,sanss’arrêteràcecheckpoint.


## Directive V7 — 4 novembre 2026

Source intégrale : P6ONE_FOUNDER_DIRECTIVE_V7_20261104.md. Priorité : finir les formulaires et consommateurs RH, adopter le contrat de composition Golden commun, recetter RH et obtenir le freeze seulement après tous les gates. Les nouvelles fondations Aide/Mes analyses et la cartographie du code sont consolidées dans les contrats existants ; Mes analyses reste une préparation, sans entitlement ni disponibilité commerciale activés. Les prérequis FX sont séparés et soumis au GO précis V7 §31. Aucun arrêt après une capture ou un test ; poursuivre les travaux indépendants. NOVA/QA3002 et distant préservés, AuthGuard inchangé. Voir PROGRAM_STATE pour le prochain contrôle exact.



## V8 — GO reçu, préflight FX arrêté, aucun SQL persistant

Le GO conditionnel du 04/11/2026 est reçu pour les deux SHA exacts V7. Backend local Docker Desktop, label et base vérifiés ; schéma, fonctions monétaires et tenant QA FX V7 initialement absents. Les essais transactionnels échouent sur canonical_access_grants_permission_key_fkey : EXPORT n’existe pas dans le registre canonique. Le candidat préparé était incorrect sur ce point. Aucun schéma seul, tenant, plan, entitlement, membership ou grant n’a été conservé. QA A/B restent à 171/2 ressources. Le rollback manuel et l’idempotence n’ont pas été atteints ; ne pas les marquer PASS. Un snapshot après échec est sauvegardé, sans le faire passer pour une empreinte avant/après de l’essai.

Révision préparée seulement : fx-v8-isolated-tenant-forward-20261104.sql, SHA9a2ea31ee0522a4570f15d5fe30685e04181778ca844a01bd4e64d14876d3e62. Trois refus invalides deviennent SHARE, permission canonique existante ; contrôle applicatif EXPORT séparé, aucun nouveau droit d’export. L’ancien candidat et son hash restent inchangés. Nouveau GO ciblé demandé car le seed change ; aucune exécution V8 autorisée par le GO V7.

Suivi V7 désormais consigné : Reset partagé remet à zéro la date invalide et le focus, 4→2→4 lignes ; quatre tests helper homonymes PASS ; typecheck95212 et lint35935 PASS ; contrôles brouillon Entretiens, Candidature, Catalogue/Validation compétences sans mutation. Recrutement : KPI, périmètre puis sélecteur, descriptions compactes. Preuves bornées ; tous formats, rôles et consommateurs restent à clore.

Le dernier contrôle navigateur a été rejeté par la revue automatique faute de capacité d’usage : reset du viewport et marquage de l’onglet non exécutés. Pas de contournement. Vérifier de nouveau l’intégration officielle avant recette. L’IAB Founder3000 avait atteint la connexion normale ; aucun login ni JWT artificiel créé.

RH/Golden/DEMO/L12 NOT_READY. Voir PROGRAM_STATE pour reprise exacte et rh-fx-v8-preflight-stop-receipt-20261104.json pour le blocage. Continuer les travaux indépendants, ne pas réexécuter le candidat V7 et ne pas appliquer partiellement.

## V9 — reprise du 10 novembre 2026

Le rollback natif FX est prouvé. La persistance attend la récupération après commit et la recette des acteurs authentifiés. Le passage aux lots Finance, GED, Pilotage, IA et L12 dépend toujours des gates métier du programme.

## V10 et V10.1 — reprise Founder du 10 novembre 2026

V10 et V10.1 placent la démonstration Founder et la revue Golden par route avant la reprise de la recette exhaustive RH. Les gates de freeze demeurent ouverts et FX V9 est suspendu.

Voir [FOUNDER_V10_RESUME_20261110.md](FOUNDER_V10_RESUME_20261110.md).


V10.3 ajoute la recette individuelle des formulaires et actions à la matrice existante. Aucun verdict de module par échantillonnage.

## V24 — Continuité métier et recette

QA3002 confirme en lecture seule la chaîne NOVA du dossier commercial à l’audit. Les parcours Projet, Commerce, Pilotage, Assistant et GED ont progressé en code. L’aide structurée commune fournit un sommaire repliable. Ressource 360 transmet son contexte à l’Assistant et aux lectures RH autorisées. Les deux tenants DEMO restent à provisionner par le canal local autorisé. Le checkpoint et le registre des preuves précisent les contrôles réalisés. Les gates RH et L12 restent ouverts.

## V25 — Continuité Commerce et Finance, faisabilité NOVA

La recherche et l’ouverture d’une commande ASTERIA sont prouvées en lecture seule. La feuille de commande, le registre Finance contextualisé et les alertes Golden RH ont progressé en code. DEMO 360 exige une cible locale distincte, dont les 34 dépendances et l’isolation des acteurs doivent être contrôlées avant ouverture.

## V25 — Banc DEMO dédié et Portefeuille

Le banc PostgreSQL dédié et son socle partiel sont prouvés en quarantaine. L’ouverture d’Auth et REST attend les contrats canoniques et les politiques tenant. Le PDF Portefeuille est rétabli avec les filtres et droits existants. La recette navigateur et les parcours DEMO restent ouverts.

## V25.1 — Compatibilité structurelle DEMO et continuité produit

Les quatre RPC et trois colonnes suivies ont été installées après rollback sur le seul banc dédié. Le catalogue des 33 capacités est en quarantaine. Le contrat Temps avec devise est installé. Le lanceur DEMO est préparé. Projet 360 transmet le bon projet à Qualité et Profil utilise le formulaire Golden avec protection du brouillon. Les contrôles fonctionnels Chrome et la recette Auth, REST et multitenant demeurent ouverts. Le GO de provisionnement est accordé sous conditions. Le programme et ses certifications restent ouverts.

## V25.2 — Audit et services internes DEMO

Le moteur Audit et ses politiques locales ont été installés après rollback. GoTrue et PostgREST répondent à l’intérieur du seul banc DEMO et une sauvegarde de l’état vide a été restaurée. La Data API métier, les sessions, le provisionnement et les scénarios restent ouverts. Les corrections de compteur, liens Projet–RH et Recouvrement sont rattachées au registre existant.

## V25.3 — Contexte, sessions temporaires et écran de connexion

Les droits de contexte ont été appliqués au seul banc DEMO. Les sessions normales ont été éprouvées dans un clone jetable. La connexion et le contrôle d’accès anonyme ont été vérifiés sur 3004. Les droits par workflow, les scénarios persistants et les certifications restent ouverts.

## V25.4 — Commerce, Projet et période Finance

Le paquet Commerce et les droits minimaux Commerce et Projet ont été appliqués au seul banc DEMO. Un clone restauré prouve les parcours REST/Auth de ce périmètre et d’une période Finance. La phase A globale, les données durables, la recette métier 3004 et les gates restent ouverts.

## V27 — Finalisation de P6ONE V1 sur 3000

La directive V27 recentre le programme sur les trois organisations existantes du backend de 3000 en lecture seule. Le banc 3004 est suspendu et préservé. Les gates métier, Golden, FR/EN, sécurité, audit, performance, navigateur et préparation commerciale restent applicables. Les commits locaux ciblés sont autorisés. Le checkpoint et la matrice existants conservent les preuves de Commerce, Projet, Qualité, Golden et Pilotage. Aucune certification V1 ne découle du build.
