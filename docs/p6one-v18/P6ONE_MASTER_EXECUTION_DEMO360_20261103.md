# Instruction utilisateur reçue le 03/11/2026


P6ONE SAAS — MASTER EXECUTION PROMPT
VERSION : DEMO 360 + GOLDEN UI + BUSINESS E2E + L12
DATE : 02/11/2026

REPO :
C:\projets\onepilot

ENVIRONNEMENTS CONNUS :
localhost:3000 = application Founder, Supabase distant
localhost:3002 = QA Golden historique
127.0.0.1:3003 = QA RH synthétique

NOVA :
STRICTEMENT READ-ONLY.

SITE PUBLIC DISTINCT :
C:\projets\p6one-web

========================================================
00 — OBJECTIF IMPÉRATIF
========================================================

Achever P6ONE SaaS V1 comme une plateforme
de gestion d'entreprise réellement intégrée.

PÉRIMÈTRE MÉTIER COMPLET :

COMMERCE / CRM
→ PROJET / PMO
→ RESSOURCES / RH
→ QUALITÉ & RISQUES
→ FINANCE
→ DOCUMENTS / GED
→ PILOTAGE
→ P6ONE AI ASSISTANT.

SOCLE TRANSVERSE :

ADMIN
PROFIL
ORGANISATIONS
PERMISSIONS
ABONNEMENTS
SÉCURITÉ / MFA
AUDIT
NOTIFICATIONS
INTÉGRATIONS.

OBJECTIFS IMMÉDIATS :

1. Stabiliser localhost:3000.
2. Garantir les pages déjà opérationnelles.
3. Corriger les écarts intermodules.
4. Préparer une démonstration NOVA 360°
   synthétique, cohérente et reproductible.
5. Finaliser les pages prioritaires RH,
   Finance, GED, Pilotage et IA.
6. Imposer Golden UI à tous les modules.
7. Préparer les vidéos de démonstration.
8. Freezer RH après ses preuves complètes.
9. Poursuivre les domaines restants.
10. Terminer les gates du programme L0-L12.

AUCUNE PERTE DE FONCTIONNALITÉ EXISTANTE.

AUCUNE VALIDATION FICTIVE.

========================================================
01 — REPRISE EXACTE DU POINT D'ARRÊT
========================================================

Lire impérativement :

AGENTS.md
P6ONE_PROGRAM_MASTER_L0_L12.md
P6ONE_PROGRAM_STATE.json
P6ONE_PROOF_REGISTRY.csv
P6ONE_GAP_REGISTER.md
P6ONE_GOLDEN_COMPONENT_CONTRACT.md
P6ONE_CANONICAL_INTERFACES.md

Derniers checkpoints :
RH
Founder/demo
Finance/FX
Golden UI
NOVA/E2E.

Retrouver leurs chemins effectifs.

Inspecter :

git HEAD
git status
diff non commité
services
ports
sessions
état des QA
preuves PASS
PENDING
BLOCKERS
MAJORS
NEXT_EXACT_ACTION.

Ne pas écraser les travaux.

DERNIER POINT CONNU :

Pilotage présente encore deux défauts :

A. Prévision financière à 0 EUR
   alors que Commerce calcule
   559 500 EUR de pipeline pondéré
   sur le périmètre observé.

B. Score d'audit affiché à 0 %
   alors que sa mesure n'est pas alimentée.

Codex avait commencé les raccordements
avant interruption par quota.

REPRENDRE EXACTEMENT AU DELTA PILOTAGE.

Si un checkpoint plus récent existe,
prendre sa dernière action vérifiée.

Ne pas réimplémenter les corrections
Commerce, Projet et Qualité déjà prouvées.

========================================================
02 — P0 : TERMINER PILOTAGE
========================================================

Corriger les raccordements canoniques.

Comparer les définitions :

pipeline commercial,
pipeline pondéré,
forecast,
chiffre d'affaires,
commande,
facturation,
encaissement.

Ne pas confondre ces indicateurs.

Si Pilotage doit afficher le pipeline pondéré :
réutiliser la même métrique,
la même formule,
la même devise,
le même périmètre,
la même période
et les mêmes permissions que Commerce.

Les valeurs 785 000 et 559 500 EUR
sont des résultats observés de QA,
pas des constantes applicatives.

Score d'audit :

identifier sa source réelle.

Si données absentes :
afficher mesure non calculable,
avec couverture et cause.

Ne pas afficher 0 % fictif.

Si données disponibles :
corriger la projection.

Tester dans Chrome :
Commerce ↔ Pilotage,
filtres,
F5,
deux thèmes,
permissions,
drill-down.

Enregistrer les preuves.

========================================================
03 — P0 : STABILISER LOCALHOST:3000
========================================================

L'environnement Founder est actuellement
connecté au Supabase distant existant.

NE PAS MODIFIER SES DONNÉES
OU SON SCHÉMA SANS AUTORISATION.

Vérifier toutes les routes réelles :

Accueil
Admin
Profil
Commerce
Projet
Ressources
Qualité
Finance
GED
Pilotage
IA
Abonnements.

Distinguer :
route inexistante,
erreur de compilation,
API absente,
schéma ancien,
RLS,
permission,
donnée réellement absente.

Réutiliser les lectures historiques
compatibles lorsque cela respecte
les contrats et permissions.

Ne pas masquer une incompatibilité
avec des données fictives.

Vérifier les pages déjà restaurées :

Commerce :
Cockpit, Prévisions, Offres, Commandes.

Projet :
Portefeuille, Projet 360, responsabilités,
WBS lorsque les tâches existent.

Qualité :
Vue d'ensemble, Risques, Actions,
Livrables, Non-conformités.

Audits avancés :
documenter les dépendances de schéma
non présentes sur le distant.

Finance :
budgets, coûts et marges disponibles.

Pilotage :
alignement avec les métriques sources.

Ne pas déclarer 3000 prêt
tant que la matrice des routes
et les parcours requis ne passent pas.

========================================================
04 — P0 : ENVIRONNEMENT DEMO 360°
========================================================

Le Founder veut présenter un exemple complet
de type NOVA sur localhost:3003.

IMPORTANT :

NOVA original reste READ-ONLY.
QA3002 reste READ-ONLY.

Vérifier que le banc 3003 est réellement
isolé, synthétique et compatible
avec les domaines à démontrer.

Ne pas supposer que le Writer RH
possède des droits sur les autres modules.

Ne pas modifier ses permissions
pour contourner un refus.

Si possible sans risque :
utiliser un espace DEMO séparé sur 3003.

Sinon :
créer un environnement DEMO distinct
avec une configuration isolée
et les autorisations appropriées.

NE PAS mélanger les données
des environnements 3000/3002/3003.

La DEMO ne doit pas détruire
les fixtures de recette RH.

========================================================
05 — DATASET CANONIQUE NOVA 360
========================================================

Créer un dataset synthétique cohérent.

Le scénario doit contenir :

Organisation
Utilisateurs
Rôles
Client
Prospect
Opportunité
Besoin
Devis
Offre
Commande
Contrat
Projet
WBS
Tâches
Jalons
Budget
Ressources
Contrats RH
Compétences
Disponibilités
Staffing
Affectations
Calendriers
Temps
Absences
Coûts
Marges
Risques
Non-conformités
Actions
Documents
Factures
Encaissements
KPI
Conversations IA
Comptes rendus.

Tous les objets doivent être reliés
par leurs identifiants canoniques.

Un même client ne doit pas
être recréé dans chaque module.

Une ressource ne doit pas
posséder des identifiants indépendants
dans RH, Projet et Finance.

Préparer des données sur plusieurs périodes
pour rendre les graphiques pertinents.

Inclure :
scénario nominal,
surcharge,
retard,
risque,
action corrective,
donnée manquante,
conversion multidevise,
marge,
facture en attente.

Ne pas utiliser de données personnelles réelles.

========================================================
06 — PARCOURS A : COMMERCE
========================================================

Tester :

Prospect
→ Qualification
→ Opportunité
→ Besoin
→ Chiffrage
→ Devis
→ Offre
→ Validation commerciale
→ Commande.

Vérifier :

statuts,
probabilité,
montant,
devise,
coûts estimés,
marge prévisionnelle,
responsable,
échéances,
pièces jointes,
historique.

Une opportunité ne devient pas
une commande sans transition métier valide.

Le dossier doit pouvoir être retrouvé
dans Projet et dans Pilotage.

========================================================
07 — PARCOURS B : PROJET / PMO
========================================================

Tester :

Commande
→ Création projet
→ Gouvernance
→ WBS
→ Jalons
→ Planning
→ Budget
→ Risques
→ Besoins ressources.

Vérifier :

chef de projet,
directeur de projet,
client,
contrat,
budget,
charges,
dates,
avancement,
jalons,
livrables.

Les responsables doivent être cohérents
entre Portefeuille, Projet 360
et Qualité.

Éviter « Non renseigné »
lorsqu'une source canonique valable existe.

Tester les workflows complets
et pas uniquement la lecture des pages.

========================================================
08 — PARCOURS C : RESSOURCES / RH
========================================================

OBLIGATOIRE DANS LA DEMONSTRATION.

Tester :

Besoin Projet
→ Recherche compétences
→ Matching
→ Proposition staffing
→ Affectation
→ Charge/Capacité
→ Temps
→ Approbation
→ Coût de production.

Une ressource doit être visible dans :

Ressources RH
Ressource 360
Compétences
Staffing
Projet/Ressources
Plan de charge
Temps
Finance selon permission
Pilotage selon permission
IA selon permission.

Tester :

contrat,
temps partiel,
absences,
calendrier,
charge prévisionnelle,
charge affectée,
temps approuvé,
surcharge,
disponibilité.

La capacité globale partielle
doit conserver sa couverture.

Ne pas compenser une surcharge individuelle
par la disponibilité d'une autre personne.

Ne pas confondre affecté et approuvé.

========================================================
09 — PARCOURS D : QUALITÉ & RISQUES
========================================================

Tester :

Risque identifié
→ Évaluation
→ Traitement
→ Action
→ Responsable
→ Échéance
→ Suivi
→ Preuve
→ Clôture autorisée.

Inclure :

risque projet,
risque de surcharge,
risque financier,
non-conformité,
action corrective,
preuve documentaire.

Les statuts et couleurs doivent
venir du registre Golden canonique.

Le même risque doit être retrouvé
dans Qualité, Projet et Pilotage
selon les droits applicables.

========================================================
10 — PARCOURS E : FINANCE
========================================================

OBLIGATOIRE DANS LA DEMONSTRATION.

Tester :

Budget projet
→ Coûts prévisionnels
→ Affectations valorisées
→ Temps approuvés valorisés
→ Réalisé
→ Reste à faire
→ ETC/EAC
→ Marge
→ Facturation
→ Encaissement
→ Prévision.

Distinguer :

coût,
engagement,
réalisé,
revenu,
facturé,
encaissé.

Aucune formule concurrente entre modules.

Le chef de projet autorisé
doit voir coûts et marge.

Le commercial autorisé doit voir
coûts estimés et marge d'offre.

Le contrôleur de gestion
vérifie et consolide.

La DAF pilote la consolidation financière.

Les salaires personnels restent protégés.

========================================================
11 — DEVISES / FX
========================================================

Terminer le moteur canonique.

Source montant.
Devise source.
Devise de reporting.
Taux daté.
Source du taux.
Politique de conversion.
Approbation.
Historique.
Montant converti.
Couverture.

Les taux institutionnels indicatifs
ne remplacent pas automatiquement
les taux contractuels ou comptables.

Tester :
EUR/EUR,
CAD/EUR,
GBP/EUR,
taux historique,
taux manquant,
montant absent,
zéro réel.

Ne pas additionner des devises sources
sans conversion valide.

Ne pas représenter un total partiel
comme total complet.

Les graphiques doivent exploiter
les valeurs converties réellement disponibles.

Les erreurs doivent être actionnables.

========================================================
12 — PARCOURS F : DOCUMENTS / GED
========================================================

OBLIGATOIRE DANS LA DEMONSTRATION.

Tester :

Document créé
→ Référencement
→ Classement
→ Version
→ Lien métier
→ Consultation
→ Validation
→ Historique
→ Recherche.

Types de documents :

Devis
Contrat
Cahier des charges
Compte rendu
Planning
Livrable
Preuve Qualité
Pièce RH autorisée
Facture
Document financier.

Un document canonique
peut apparaître depuis plusieurs modules,
mais doit conserver le même identifiant
et les mêmes permissions.

Ne pas multiplier les copies.

Prévoir une vraie organisation GED,
avec arborescence logique/physique,
versions, métadonnées et stockage sécurisé.

Aucun document confidentiel
ne doit être accessible sans droit.

========================================================
13 — PARCOURS G : PILOTAGE
========================================================

OBLIGATOIRE DANS LA DEMONSTRATION.

Réutiliser les KPI canoniques :

Commercial
Projet
Ressources
Qualité
Finance
Documents.

Pour chaque KPI :

source,
formule,
période,
scope,
unité,
devise,
couverture,
permission,
drill-down.

Mêmes valeurs que les modules sources
à périmètre identique.

Ne pas inventer des scores.

Ne pas afficher zéro
lorsqu'aucune donnée ne permet le calcul.

Prévoir cockpit direction et vues métiers.

Tester l'actualisation du reporting
après un événement métier autorisé.

========================================================
14 — PARCOURS H : P6ONE AI ASSISTANT
========================================================

OBLIGATOIRE DANS LA DEMONSTRATION.

Implémenter le catalogue IA V1
déjà défini dans les addenda.

Chatbot compact global.

Questions prédéfinies :

Résume mon projet.
Analyse les risques.
Quelles ressources sont surchargées ?
Analyse la marge.
Prépare un compte rendu.
Quelles actions recommandes-tu ?

Permettre les questions libres.

Le chatbot doit conserver
le contexte projet et la conversation.

Utiliser les vraies données autorisées.

Les réponses doivent contenir
les sources et liens métier.

Produire un CR en brouillon.

Proposer des actions sous validation.

Ne pas présenter un texte statique
comme une génération IA réelle.

Si aucun modèle génératif n'est disponible,
utiliser des analyses déterministes
clairement identifiées.

========================================================
15 — PARCOURS SOCLE : PROFIL / ADMIN
========================================================

Vérifier :

Profil utilisateur
Organisation
Préférences
Langue
Permissions
Rôles
MFA
Sessions
Notifications
Audit.

Tester :
connexion,
déconnexion,
session expirée,
accès sans droit,
navigation,
F5.

Ne jamais désactiver MFA
pour faciliter la démonstration.

Ne pas créer une session Founder artificielle.

========================================================
16 — ABONNEMENTS ET ENTITLEMENTS
========================================================

Auditer les doublons signalés.

Distinguer :

catalogue d'offres,
versions de plan,
souscriptions,
contrats,
historique,
périodes,
factures,
entitlements.

Ne pas supprimer de données
sans diagnostic et autorisation.

Afficher clairement :

plan actuel,
statut,
période,
fonctionnalités,
facturation,
historique,
autres offres accessibles.

Ne pas montrer deux plans actifs
si le contrat métier ne l'autorise pas.

Vérifier les entitlements
avec les permissions des modules.

Ne pas modifier Stripe live.

========================================================
17 — GOLDEN UI : CONTRAT GLOBAL
========================================================

Le Founder rejette l'hétérogénéité
encore présente entre les modules.

ADMIN = référence principale.
COMMERCE = référence secondaire.

Standardiser obligatoirement :

Navigation
Headers
Titres
Sous-titres
Actions
Boutons
Icônes
KPI
Badges
Périmètres
Filtres
Tableaux
Matrices
Cartes
Kanban
Graphiques
Formulaires
Drawers
Calendriers
Workflow Selectors
Aide
Historique
Exports
APP_EXPANDED.

Pas de grosses cartes inutiles.

Pas de boutons disproportionnés.

Pas de deuxième navigation
au milieu des pages.

Pas d'anciens onglets
lorsqu'un View Selector canonique convient.

Pas de tableaux aux polices différentes.

Pas de filtres propres à chaque module
si le filtre commun existe.

Pas de panneaux Aide massifs.

Pas de fonds blancs intempestifs
en thème sombre.

========================================================
18 — ARCHITECTURE DES PAGES
========================================================

Structure standard :

Navigation module.

Header :
titre, description, contexte.

Actions :
primaire et secondaires.

KPI compacts.

Périmètre d'analyse.

Workflow/View Selector si nécessaire.

Contenu :
tableaux, cartes, Kanban,
graphiques, formulaires, matrices.

Aide contextuelle discrète.

Les pages Finance, GED, Pilotage et IA
doivent appliquer le même contrat
dès leur construction.

Ne pas reproduire les anciens
patterns des modules RH ou Projet.

========================================================
19 — GRAPHIQUES
========================================================

Deux graphiques par ligne sur desktop
lorsque cela améliore la lisibilité.

Une seule colonne sur mobile.

Graphiques complexes pleine largeur.

Unifier :
ChartCard
couleurs
axes
légendes
périodes
tooltips
Copier
Agrandir
Exporter.

Pour Charge/Capacité :
charges en barres ;
capacités en courbes ;
surcharge rouge hachurée ;
sous-charge bleue hachurée.

Respecter les contrats métiers
et les unités.

Ne pas remplacer le graphique
par un message d'indisponibilité
si un calcul fiable est possible.

========================================================
20 — FORMULAIRES ET TABLEAUX
========================================================

Tous les formulaires :

compacts,
élégants,
rapides,
homogènes.

Même FormShell,
DatePicker,
Select,
Footer,
Save/Cancel,
validation et confirmation.

Protection des brouillons.

Annulation réelle.

Read-only conservant
les actions de consultation autorisées.

Tous les tableaux :

mêmes polices,
graisses,
lignes,
filtres,
tris,
pagination,
actions,
badges et dates.

Proposer Tableau/Cartes/Kanban
uniquement quand cela sert le métier.

========================================================
21 — RÉGRESSIONS À ANTICIPER
========================================================

Vérifier systématiquement :

A. Projection des noms et responsabilités.

B. Cohérence des identifiants intermodules.

C. Doublons après F5 ou retry.

D. Sauvegarde qui efface des champs inchangés.

E. Brouillon non protégé.

F. Annulation sans restauration du contexte.

G. Statuts mal colorés.

H. Dates françaises et formats cohérents.

I. Filtres perdus en changeant de vue.

J. APP_EXPANDED perdu après navigation.

K. CSV incorrect ou non téléchargé.

L. Montants sans devise.

M. Zéro utilisé à la place d'inconnu.

N. Surcharge individuelle masquée.

O. Actions de lecture désactivées à tort.

P. Permissions élargies implicitement.

Q. Cross-tenant.

R. Erreurs de schéma ancien.

S. Dark mode non conforme.

T. Composants legacy réintroduits.

U. Contradictions KPI source/Pilotage/IA.

V. Dates/taux historiques modifiés
   lors des recalculs.

W. Rôles RH exposés dans Projet
   sans autorisation adaptée.

X. Pièces GED accessibles hors projet.

Y. Recommandations IA prises pour décisions.

Z. Entitlements incohérents avec les plans.

========================================================
22 — RECETTE E2E DE BOUT EN BOUT
========================================================

Construire une matrice de tests :

SCENARIO
ACTEUR
TENANT
MODULE SOURCE
MODULE CIBLE
DONNEES
ACTION
PERMISSION
ATTENDU
OBSERVE
PREUVE
VERDICT.

Tester les parcours :

Commerce → Projet
Projet → RH
RH → Projet
RH → Finance
Projet → Qualité
Qualité → GED
Finance → Pilotage
GED → IA
Pilotage → IA.

Tester les retours :

IA → objet métier,
Pilotage → détail source,
Finance → Projet,
GED → objet métier.

Un parcours doit être bidirectionnel
lorsque le métier le prévoit.

Pas de duplication manuelle.

Pas de liens morts.

Ne pas annoncer E2E PASS
pour une étape seulement maquettée.

========================================================
23 — STRATÉGIE DE RECETTE NOVA
========================================================

NOVA original :
STRICTEMENT READ-ONLY.

Comparer les scénarios historiques
sans les modifier.

Toute mutation doit utiliser
un environnement synthétique autorisé.

Tester :

création,
modification,
soumission,
approbation,
refus,
annulation,
audit,
F5,
export,
cross-tenant,
restauration de l'état.

La démonstration doit être reproductible
et ne pas polluer les jeux de référence.

========================================================
24 — VIDÉOS ET PRÉSENTATION
========================================================

Préparer :

Vidéo Master : 150 secondes.
Vidéo site web : 90 secondes.
Short social : 45 secondes.
Teaser : 20 secondes.

Capturer les parcours réellement
opérationnels et autorisés.

Montrer :

Commerce
Projet
RH
Qualité
Finance
GED
Pilotage
IA.

Créer :
storyboard,
script voix off FR,
shotlist,
captures,
sous-titres,
montage si outils disponibles.

Préserver le branding actuellement approuvé.

Ne pas utiliser des données sensibles.

Ne pas déclarer un fichier MP4 livré
s'il n'a pas été réellement produit.

========================================================
25 — PLAN D'EXÉCUTION ACCÉLÉRÉ
========================================================

PHASE A — STABILISATION

A1. Reprendre le correctif Pilotage.
A2. Aligner Commerce et Pilotage.
A3. Vérifier Projet et Qualité.
A4. Vérifier RH et GED.
A5. Vérifier Finance et IA.
A6. Stabiliser toutes les routes 3000.

PHASE B — GOLDEN UI

B1. Certifier navigation/header/actions.
B2. Certifier formulaires.
B3. Certifier tableaux/filtres.
B4. Certifier KPI/badges.
B5. Certifier graphiques/cartes/Kanban.
B6. Certifier thèmes et responsive.

PHASE C — DEMO 360

C1. Valider l'isolation du banc.
C2. Construire le dataset synthétique.
C3. Relier les objets canoniques.
C4. Valider Commerce → Projet.
C5. Valider Projet → RH.
C6. Valider RH → Finance.
C7. Valider Qualité → GED.
C8. Valider Finance → Pilotage.
C9. Valider GED/Pilotage → IA.
C10. Rejouer le parcours intégral.

PHASE D — CLÔTURE DES DOMAINES

D1. Finaliser les écarts RH.
D2. Terminer FX et valorisation.
D3. Freezer RH après ses gates.
D4. Finaliser Finance.
D5. Finaliser GED.
D6. Finaliser Pilotage.
D7. Finaliser IA.
D8. Finaliser Profil/Abonnements/MFA.

PHASE E — COMMUNICATION

E1. Runbook de démonstration.
E2. Captures et parcours.
E3. Vidéo master.
E4. Vidéo site.
E5. Vidéos sociales.
E6. Contrôle qualité final des supports.

PHASE F — PROGRAMME L12

F1. Vérifier les gates acquis.
F2. Fermer les gaps restants.
F3. Exécuter E2E global.
F4. Exécuter sécurité/RGPD.
F5. Vérifier les intégrations.
F6. Vérifier Cloud Preview.
F7. Vérifier Stripe test.
F8. Vérifier monitoring et exploitation.
F9. Prononcer L12 uniquement après preuves.

========================================================
26 — CRITÈRES DE FREEZE ET DÉMO
========================================================

Distinguer :

LOCAL_3000_READY
DEMO_360_READY
RH_TRUE_E2E_FREEZE_PASS
DOMAIN_FINANCE_PASS
DOMAIN_GED_PASS
DOMAIN_PILOTAGE_PASS
DOMAIN_AI_PASS
GLOBAL_L12_PASS.

Chaque statut doit avoir
sa propre matrice de preuves.

DEMO_READY n'implique pas RELEASE_READY.

Un module en préversion
doit être identifié comme tel.

Aucun faux PASS.

========================================================
27 — CHECKPOINT ET GOUVERNANCE
========================================================

Mettre à jour :

PROGRAM MASTER
PROGRAM STATE
PROOF REGISTRY
GAP REGISTER
CANONICAL INTERFACES
GOLDEN COMPONENT CONTRACT
DEMO RUNBOOK.

Enregistrer :

LAST_COMPLETE_ACTION
NEXT_EXACT_ACTION
CURRENT_PHASE
CURRENT_MODULE
GIT_HEAD
FILES_CHANGED
PASS
FAIL
PENDING
BLOCKERS
MAJORS
ENVIRONMENT_STATUS
DEMO_STATUS
DOMAIN_FREEZE_STATUS.

Chaque reprise doit s'appuyer
sur le dernier état vérifié.

Les précédentes autorisations
restent valables uniquement
dans leurs périmètres exacts.

========================================================
28 — EXÉCUTION IMMÉDIATE
========================================================

ORDRE STRICT :

1. Relire le checkpoint et le delta Pilotage.

2. Terminer le raccordement
   des prévisions et du score d'audit.

3. Contrôler Chrome sur 3000.

4. Vérifier toutes les routes existantes
   Commerce, Projet, RH, Qualité,
   Finance, GED, Pilotage, IA,
   Profil, Admin, Abonnements.

5. Corriger les régressions
   avant d'ajouter des fonctionnalités.

6. Certifier les primitives Golden communes
   puis les appliquer aux modules.

7. Préparer le dataset NOVA 360 synthétique
   sur environnement isolé autorisé.

8. Valider le parcours complet
   Commerce → Projet → RH → Qualité
   → Finance → GED → Pilotage → IA.

9. Préparer la démonstration
   et les vidéos.

10. Terminer les écarts RH et le moteur FX.

11. Prononcer le freeze RH
    uniquement après gates complets.

12. Finaliser Finance, GED, Pilotage et IA.

13. Finaliser Profil, Abonnements,
    MFA et sécurité.

14. Continuer les gates jusqu'à L12.

15. Produire le rapport final
    avec preuves et limites résiduelles.

INTERDICTIONS :

NE PAS MODIFIER NOVA.
NE PAS MODIFIER QA3002 EN ÉCRITURE.
NE PAS ÉCRASER LES DATASETS EXISTANTS.
NE PAS MÉLANGER LES ENVIRONNEMENTS.
NE PAS INVENTER DE TAUX.
NE PAS INVENTER DE KPI.
NE PAS MASQUER LES ERREURS PAR DU FAUX ZÉRO.
NE PAS CONTOURNER RLS/MFA/AUTH.
NE PAS SUPPRIMER LES ABONNEMENTS SANS AUDIT.
NE PAS REJOUER LES PASS NON INVALIDÉS.
NE PAS DÉCLARER PASS SANS PREUVE.

EXÉCUTE LE PROGRAMME DANS CET ORDRE.
NE T'ARRÊTE PAS APRÈS UNE SIMPLE CORRECTION
VISUELLE OU UNE SEULE PAGE RESTAURÉE.

EN CAS DE QUOTA :
ENREGISTRER LE CHECKPOINT EXACT
POUR REPRISE AU PROCHAIN « REPRENDS ».
