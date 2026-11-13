
P6ONE SAAS — MASTER EXECUTION DIRECTIVE V2
PRODUCT RECOVERY / GOLDEN UI / DEMO 360 / FREEZE / L12
DATE : 03/11/2026

REPO :
C:\projets\onepilot

APPLICATION FOUNDER :
http://localhost:3000

QA GOLDEN HISTORIQUE :
http://localhost:3002

QA RH SYNTHÉTIQUE :
http://127.0.0.1:3003

SITE PUBLIC DISTINCT :
C:\projets\p6one-web

MISSION :
Reprendre les travaux exactement au dernier checkpoint,
corriger la plateforme sur le fond ET sur la forme,
livrer les parcours métier attendus
et poursuivre jusqu'aux gates du programme L12.

============================================================
00 — DIRECTIVE FOUNDER : PLUS DE CORRECTIONS ISOLÉES
============================================================

Le Founder rejette le niveau actuel d'homogénéité.

Les mêmes anomalies subsistent depuis plusieurs
semaines dans différents modules :

- anciens formulaires ;
- anciens boutons ;
- gros blocs Aide ;
- graphiques disproportionnés ;
- tableaux aux polices et graisses différentes ;
- filtres et sélecteurs non homogènes ;
- pictogrammes incohérents ;
- badges sans palette métier ;
- colonnes Actions différentes ;
- bugs de thème sombre ;
- KPI incorrects ou non alimentés ;
- abonnements répétés ;
- incohérences intermodules ;
- modules Finance, GED, Pilotage et IA incomplets ;
- absence de démonstration NOVA 360 complète ;
- RH non freezé.

NOUVELLE OBLIGATION :

Ne plus corriger seulement
la page actuellement ouverte.

Corriger la primitive commune,
inventorier tous ses consommateurs,
migrer tous les consommateurs requis,
vérifier visuellement chaque route impactée
et clore la famille complète.

Aucune famille n'est PASS parce que
son composant principal fonctionne.

Aucun module n'est PASS parce que
trois de ses pages ont été corrigées.

Aucun statut DEMO_READY n'est PASS
sans parcours métier complet reproductible.

============================================================
01 — RÈGLE DE CONTINUITÉ
============================================================

Cette directive remplace les anciennes
instructions générales devenues redondantes.

Elle conserve :
- le PROGRAM MASTER L0-L12 ;
- les contrats Golden existants ;
- les freezes déjà acquis ;
- les décisions métier validées ;
- les preuves encore valides ;
- les restrictions de sécurité ;
- les scénarios NOVA/DEMO ;
- le catalogue IA V1.

Ne pas repartir de zéro.

Ne pas demander au Founder
de répéter les mêmes exigences.

Ne pas s'arrêter volontairement
après une correction mineure.

Poursuivre le prochain travail autorisé
tant que les outils et quotas le permettent.

En cas de quota :
enregistrer l'état exact pour reprise.

En cas de blocage localisé :
marquer BLOCKED,
continuer les chantiers indépendants.

Ne jamais contourner un refus d'autorisation.

============================================================
02 — REPRISE DU CHECKPOINT EXACT
============================================================

Lire en priorité :

AGENTS.md

docs/p6one-v18/
P6ONE_PROGRAM_MASTER_L0_L12.md

docs/p6one-v18/
P6ONE_PROGRAM_STATE.json

docs/p6one-v18/
P6ONE_PROOF_REGISTRY.csv

docs/p6one-v18/
P6ONE_GAP_REGISTER.md

docs/p6one-v18/
P6ONE_GOLDEN_COMPONENT_CONTRACT.md

docs/p6one-v18/
P6ONE_CANONICAL_INTERFACES.md

Puis les checkpoints :
Founder/3000,
RH/3003,
GED,
Finance/FX,
Golden,
Pilotage,
DEMO,
IA,
sécurité.

Vérifier le chemin exact de chaque fichier.

Inspecter :
git HEAD,
git status,
diff,
services,
ports,
sessions,
contrats,
preuves,
NEXT_EXACT_ACTION.

DERNIER ÉTAT RAPPORTÉ :

GED :
25 tests READ/EXPORT PASS.
CSV 1 ligne, 10 colonnes vérifié.
Copie PNG et agrandissement vérifiés.
Mobile corrigé.
Reader réel encore PENDING.

Inventaire :
105 routes.
125 lignes route/sous-vue.
721 imports à analyser.
12 scénarios DEMO définis.
29 cas IA enregistrés.

Preuves :
138 indexées.

Banc 3003 :
tables GED préparées,
acteurs DEMO non créés.

RH :
données existantes préservées.
Vérifier les effectifs réels,
car les comptes rendus mentionnent
successivement 171 et 173 ressources.

NE PAS CORRIGER CE DÉCALAGE PAR SUPPRESSION.
Diagnostiquer la différence de périmètre,
de comptage ou de fixture.

Le checkpoint réel prévaut
sur cette transcription.

============================================================
03 — PREMIÈRE ACTION : RECONNECTER 3000
============================================================

Ouvrir réellement :

http://localhost:3000

Utiliser la session existante
et le parcours Auth normal.

Vérifier :
frontend actif,
processus,
route manifest,
Auth,
REST,
API,
session,
permissions,
schéma ciblé,
console,
navigation,
F5.

Le 3000 pointe vers le Supabase distant.

DONC :
aucune mutation distante sans autorisation
spécifique à l'opération.

Vérifier les routes :

Home.
Admin.
Profil.
Commerce.
Projet.
RH.
Qualité.
Finance.
GED.
Pilotage.
IA.
Abonnements.

Vérifier les sous-vues connues
puis toutes les routes inventoriées.

Tester les liens internes avec
la navigation Next.js canonique.

Aucun rechargement complet inutile
entraînant un écran Auth prolongé.

Si le route manifest oublie une route :
diagnostiquer le frontend et utiliser
le lanceur local déjà éprouvé.

Ne pas modifier Auth/MFA,
les environnements ou les données
pour masquer une panne frontend.

Produire :
FOUNDER_3000_ROUTE_STATUS.

============================================================
04 — VÉRIFIER ET CONSERVER 3003
============================================================

Ouvrir :

http://127.0.0.1:3003

Vérifier :
gateway,
Auth,
REST,
session QA,
Writer,
tenant,
ressources,
contrats,
staffing,
temps,
absences,
compétences,
capacité.

Ne pas régénérer le banc RH.

Conserver ses volumes,
preuves et références.

Vérifier aussi les tables GED
récemment créées.

Ne pas considérer que la présence
des tables prouve la disponibilité
de tous les workflows documentaires.

============================================================
05 — BLOCAGE CREDENTIAL DEMO
============================================================

Le renouvellement temporaire service_role
a été refusé faute de configuration
et de clé locale nécessaires.

AUCUN CREDENTIAL N'A ÉTÉ ÉMIS.

L'autorisation précédente était conditionnelle.

Ne pas :
recréer une clé de signature arbitraire,
modifier une clé permanente,
copier la clé du distant,
modifier .env,
forger un JWT,
affaiblir RLS,
utiliser le rôle service_role
comme identité utilisateur de recette.

Procédure :

A. Inventorier les mécanismes officiellement
   disponibles pour provisionner un banc
   synthétique isolé.

B. Déterminer si une initialisation neuve
   et non destructive est possible
   avec configuration et secrets propres.

C. Préserver totalement 3003 historique
   si son extension n'est pas sûre.

D. Préparer les scripts de fixtures,
   schémas et tests indépendamment.

E. Si une création nécessite une action
   privilégiée non couverte par le GO,
   demander une autorisation précise.

Ne pas immobiliser les phases Golden,
Finance, Profil, Abonnements et IA
à cause de ce seul blocage.

============================================================
06 — INVENTAIRE EXHAUSTIF DES 125 SOUS-VUES
============================================================

Reprendre l'inventaire déjà créé.

Vérifier sa complétude à partir :
des routes,
des menus,
des workflow selectors,
des sous-vues,
des composants réellement rendus.

Pour CHAQUE route et sous-vue :

MODULE
ROUTE
PAGE
SOUS-VUE
HEADER
NAVIGATION
ACTIONS
KPI
PÉRIMÈTRE
FORMULAIRE
TABLEAU
CARTES
KANBAN
GRAPHIQUES
MATRICE
HISTORIQUE
DOCUMENTS
AIDE
BADGES
ICÔNES
FILTRES
SOURCES
PERMISSIONS
CLARTE
SOMBRE
RESPONSIVE
F5
EXPORT
STATUT
PREUVE.

Les 125 lignes sont un point de départ :
ajouter les pages manquantes découvertes.

Pour les 721 imports :
identifier les vrais consommateurs,
et non considérer chaque import
comme une anomalie.

Associer chaque composant legacy
à son remplaçant Golden.

============================================================
07 — DESIGN SYSTEM : BASELINE NON NÉGOCIABLE
============================================================

ADMIN :
référence visuelle principale.

COMMERCE :
référence secondaire.

Ne pas utiliser les anciennes pages RH
ou Projet comme modèles visuels.

Unifier :
typographies,
espacements,
rayons,
hauteurs,
surfaces,
bordures,
couleurs,
pictogrammes,
focus,
hover,
disabled.

Éviter les variantes CSS propres
à chaque page.

Un composant partagé doit donner
le même rendu, indépendamment du module.

Ne conserver des différences
que si elles sont imposées par le métier.

============================================================
08 — STRUCTURE CANONIQUE DES PAGES
============================================================

Ordre attendu :

1. Navigation module.

2. Header compact :
   titre,
   sous-titre métier utile si nécessaire,
   icône canonique.

3. Actions page :
   création,
   démarrage de workflow,
   action primaire.

4. KPI métier compacts.

5. Périmètre et filtres globaux.

6. Workflow/View Selector
   des sous-vues exclusives.

7. Contenu métier.

8. Aide contextuelle discrète.

À ÉLIMINER :

Gros panneaux d'aide.
Descriptions de jalons techniques.
Onglets secondaires legacy.
Deuxième navigation inutile.
Actions Exporter détachées de leur tableau.
Gros boutons sans justification.
Titres répétés.
Textes artificiels de développement.
Widgets disproportionnés.

Ne pas supprimer les explications métier utiles.
Les rendre concises et contextuelles.

============================================================
09 — EMPLACEMENT STRICT DES ACTIONS
============================================================

ACTIONS PAGE :

Créer.
Ajouter.
Lancer un workflow.
Configurer si nécessaire.

ACTIONS TABLEAU :

Copier.
Agrandir.
Exporter.

Placées dans le header du tableau.

ACTIONS GRAPHIQUE :

Copier.
Agrandir.
Exporter.

Placées dans la ChartCard.

ACTIONS FORMULAIRE :

Enregistrer.
Annuler.
Fermer.
Soumettre si workflow.

Ne pas mettre « Exporter »
tout en haut de page
si cela exporte uniquement une table.

Ne pas placer le bloc Aide
avant l'action principale de saisie.

Une seule convention
sur toutes les routes.

Les droits EXPORT sont distincts de READ.

Agrandir et les autres actions de lecture
restent accessibles en lecture seule.

============================================================
10 — PICTOGRAMMES CANONIQUES
============================================================

Créer et appliquer un registre
unique des pictogrammes.

Même pictogramme partout pour :

Périmètre.
Recherche.
Filtre.
Tri.
Copier.
Agrandir.
Exporter.
Réinitialiser.
Aide.
Historique.
Ajouter.
Modifier.
Supprimer.
Risque.
Qualité.
Audit.
Projet.
Ressource.
Finance.
Document.
Pilotage.
IA.

Même taille,
même alignement,
même couleur sémantique,
même tooltip,
même nom accessible.

Aucune icône aléatoire
selon la page.

============================================================
11 — TABLEAUX : CONFORMITÉ PIXEL ET MÉTIER
============================================================

TOUS les tableaux doivent utiliser
la même DataTable Golden.

Même :
police,
taille,
graisse,
en-tête,
hauteur,
padding,
alignement,
bordures,
fond,
lignes,
sélection,
hover.

Nom principal :
emphase modérée.

Données ordinaires :
texte normal.

Montants :
alignés à droite avec devise.

Dates :
format FR.

Statuts :
badges colorés.

Actions :
même colonne compacte.

Aucune colonne entière en gras
sans justification.

Colonnes triables :
même pictogramme.

Filtres :
même popover.

Actions :
même barre.

Pagination :
mêmes contrôles.

État vide :
explication métier et action pertinente.

Tester réellement :
recherche,
tri,
filtre,
reset,
sélection,
pagination,
F5,
exports,
APP_EXPANDED.

============================================================
12 — TABLEAU / CARTES / KANBAN
============================================================

Un seul sélecteur Golden.

Même :
position,
taille,
icône,
libellé,
état actif,
style,
focus.

Tableau, Cartes et Kanban
uniquement lorsqu'ils servent
le workflow métier.

Tous les modes doivent utiliser :
mêmes identifiants,
mêmes filtres,
mêmes permissions,
mêmes valeurs,
mêmes statuts.

Kanban :
colonnes de workflow authentiques.

Cartes :
contenu équivalent aux lignes tableau.

Ne pas créer de faux modes.

============================================================
13 — FORMULAIRES GOLDEN
============================================================

Auditer tous les formulaires :

Création.
Édition.
Consultation.
Lecture seule.
Inline.
Drawer.
Modal.
Matrix First.

Remplacer les anciens shells,
footers, dates, selects et boutons.

Contrat :

champs compacts,
labels alignés,
dates FR,
erreurs inline,
aides discrètes,
formulaire avant aide,
boutons proportionnés,
sauvegarde,
annulation,
confirmation brouillon,
audit,
transactions.

Tester :
Annuler,
Fermer,
Échap,
sauvegarde,
validation,
F5,
état invalide,
état lecture seule.

Aucune sauvegarde ne doit effacer
des champs non modifiés.

============================================================
14 — GRAPHIQUES GOLDEN
============================================================

DESKTOP :

Deux graphiques par ligne
pour les graphiques standards.

TABLETTE :
adapter la disposition.

MOBILE :
une seule colonne.

PLEINE LARGEUR SEULEMENT SI JUSTIFIÉ :

Gantt.
WBS graphique.
Choroplèthe.
Plan de charge dense.
Courbe en S complexe.
Matrice Risques 4×4.
Radar de compétences global.

Chaque graphique :

titre,
périmètre,
axes,
unité,
légende,
source,
couleurs,
période,
Copier,
Agrandir,
Exporter.

La densité et la taille
doivent être cohérentes
entre les pages.

Pas de graphique géant
pour trois valeurs.

Pas de graphique vide décoratif.

============================================================
15 — COULEURS ET BADGES
============================================================

Utiliser le registre canonique.

Les statuts doivent porter
des couleurs métier homogènes.

Conserver notamment :

Approuvé : vert.
Brouillon : violet.
Annulé : gris.
Transmis au manager : indigo.

Unités :
Heures : bleu.
Jours : violet.
Demi-journées : cyan.
ETP : turquoise.

Adapter les autres couleurs
aux contrats métier validés.

Tester les badges dans :
tables,
cartes,
Kanban,
formulaires,
fiches,
historiques.

Ne pas afficher des listes
de statuts sans couleur sémantique
lorsque le registre prévoit une couleur.

============================================================
16 — TEXTES ET ÉTATS SANS DONNÉES
============================================================

Le Founder ne veut pas
de widgets remplis de :

« Non renseigné »
« Indisponible »
« Non applicable »

lorsqu'une information métier
devrait pouvoir être obtenue ou créée.

POUR CHAQUE CAS :

1. Identifier la donnée attendue.
2. Identifier la source.
3. Vérifier l'API.
4. Vérifier les permissions.
5. Vérifier le schéma.
6. Vérifier la formule.
7. Vérifier les relations.
8. Vérifier la fixture.
9. Corriger la cause réelle.
10. Ajouter un workflow de saisie
    si la donnée doit être fournie.

IMPORTANT :

Ne jamais inventer un montant,
un statut, un taux ou une mesure.

Si la donnée est réellement absente
ou l'accès refusé :
conserver un état explicite et exact.

Utiliser un libellé utile et précis,
par exemple :
« Aucun audit évalué sur cette période »
ou
« Compléter le calendrier de capacité ».

Un indicateur inconnu
ne doit jamais devenir zéro.

Ne pas masquer une erreur de droits.

============================================================
17 — THÈME SOMBRE ET RESPONSIVE
============================================================

Contrôler tous les modules.

Résolutions :
390×844.
768×1024.
1440×900.

Thèmes :
clair et sombre.

Vérifier :

fonds,
cartes,
tables,
menus,
dates,
inputs,
filtres,
graphiques,
légendes,
badges,
drawers,
modales,
Kanban,
tooltips.

Pas de :
fond blanc en sombre,
texte illisible,
bordure invisible,
overflow horizontal,
bouton coupé,
légende tronquée,
graphique écrasé.

Ne pas corriger par CSS local
si le token Golden est en cause.

============================================================
18 — ORDRE DES LOTS GOLDEN
============================================================

LOT G1 :
Navigation, headers, actions.

LOT G2 :
Boutons, pictogrammes, badges.

LOT G3 :
DataTable, filtres, tri, exports.

LOT G4 :
FormShell, FormFooter, DatePicker,
Select, Matrix First.

LOT G5 :
KPI, cartes, Kanban, toggles.

LOT G6 :
Graphiques et ChartCards.

LOT G7 :
Aide contextuelle, sous-vues,
Workflow Selector.

LOT G8 :
Thèmes et responsive exhaustifs.

POUR CHAQUE LOT :

A. Identifier les composants sources.
B. Identifier TOUS leurs consommateurs.
C. Corriger le contrat partagé.
D. Migrer les pages affectées.
E. Exécuter tests ciblés.
F. Ouvrir les pages en navigateur.
G. Vérifier clair/sombre et dimensions.
H. Enregistrer les preuves.
I. Clore le lot seulement si conforme.

Ne pas passer une famille en PASS
avec des consommateurs encore legacy.

============================================================
19 — ADMIN / PROFIL / SÉCURITÉ
============================================================

HOME :
accès rapides réels,
navigation et KPI utiles.

ADMIN :
organisations,
utilisateurs,
rôles,
permissions,
référentiels,
audit,
configuration.

PROFIL :
informations,
préférences,
langues,
notifications,
sécurité,
sessions.

MFA :
vérifier les flux existants,
AAL2,
TOTP,
permissions,
sessions.

Ne pas modifier MFA sur 3000
pour réaliser une recette.

Conserver Admin
comme référence Golden.

============================================================
20 — COMMERCE : TOUTES LES PAGES
============================================================

Cockpit.
Tiers.
Prospects.
Clients.
Contacts.
Opportunités.
Qualification.
Avant-vente.
Chiffrage.
Offres.
Devis.
Commandes.
Prévisions.
Analyses.
Fiches 360.

Inventorier les autres routes réelles.

Pour chacune :
header,
actions,
KPI,
filtres,
tableaux,
cartes,
Kanban,
formulaires,
graphes,
badges,
GED,
permissions.

SCÉNARIOS :

Opportunité en cours.
NO-GO interne.
Offre refusée par le client.
Offre gagnée.
Commande.
Projet associé.

Vérifier :
prix,
coûts,
marge,
pipeline,
pipeline pondéré,
devises,
statuts,
historique.

Même KPI dans Commerce et Pilotage
si même définition et périmètre.

============================================================
21 — PROJET / PMO : TOUTES LES PAGES
============================================================

Portefeuille.
Projet 360.
Vue d'ensemble.
WBS.
Tâches.
Gantt.
Jalons.
Livrables.
Ressources.
Staffing.
Charge/Capacité.
Budget.
Coûts.
Marge.
Courbe en S.
Qualité.
Risques.
Documents.
Analyses.

Pour chaque page :
Golden intégral,
sources correctes,
actions réelles,
liens intermodules.

Vérifier :
chef de projet,
responsabilités,
client,
contrat,
période,
statuts,
budgets,
réalisé,
ETC/EAC.

La courbe en S doit utiliser
le moteur financier canonique.

Pas de courbe divergente
entre Projet, Finance et Pilotage.

============================================================
22 — RESSOURCES / RH : FREEZE COMPLET
============================================================

Pages :

Vue d'ensemble.
Parcours RH.
Recrutement.
Entretiens.
Onboarding.
Tutorat.
Période d'essai.
Ressources.
Ressource 360.
Contrats.
Staffing.
Capacité.
Temps.
Absences.
Compétences.
Objectifs.
GPEC.
Analyses.

Pour TOUTES ces pages :

architecture Golden,
formulaires Golden,
DataTable Golden,
matrices canoniques,
icônes,
badges,
filtres,
actions,
graphes,
thèmes,
responsive,
permissions.

Préserver :
les 829 compétences,
les règles de validation,
les workflows RH,
les preuves existantes.

CHARGE/CAPACITÉ :

charges en barres,
capacités en courbes,
écarts hachurés,
surcharge individuelle,
couverture des données.

Ne pas compenser une surcharge
par l'inactivité d'une autre personne.

CONTRATS :

distinguer absent, incomplet,
actif, expiré.

TEMPS :

soumission,
justification,
approbation indépendante,
audit,
coûts autorisés.

FREEZE RH uniquement après
tous les gates métier,
visuels, E2E et sécurité.

============================================================
23 — QUALITÉ ET AUDITS
============================================================

Pages :

Vue d'ensemble.
Risques.
Matrice 4×4.
Non-conformités.
Actions.
Audits.
Livrables.
Analyses.
Preuves GED.

AUDITS :
workflow complet :

Planification.
Référentiel.
Checklist.
Constats.
Écarts.
Preuves.
Actions.
Vérification.
Validation.
Clôture.

Prévoir dans DEMO :

Audit terminé conforme.
Audit terminé avec écarts.
Audit actuellement en cours.

Les audits doivent alimenter
leurs KPI canoniques.

Ne pas afficher 0 % fictif.

Le workflow avancé incompatible
avec le schéma distant de 3000
ne doit pas être activé
par migration non autorisée.

Implémenter et tester le workflow complet
dans un banc synthétique compatible.

============================================================
24 — FINANCE
============================================================

Pages V1 :

Vue d'ensemble.
Budgets.
Coûts.
Valorisation.
Prévisions.
ETC/EAC.
Rentabilité.
Courbes en S.
Factures.
Encaissements.
Analyses.
Paramètres financiers.

Vérifier :
montants,
devises,
unités,
dates,
statuts,
périodes,
couverture.

MOTEUR UNIQUE :

Projet et Finance doivent partager
les formules et données canoniques.

Courbes en S :
mêmes séries,
mêmes périodes,
mêmes cumuls
à périmètre équivalent.

FX :
devise source,
devise de reporting,
taux daté,
approbation,
historique,
conversion,
arrondi.

Aucun mélange des devises
sans taux applicable.

Les opérationnels autorisés
peuvent piloter coûts et marges.

Les rémunérations individuelles
restent soumises aux droits RH.

Golden UI dès la première page.

============================================================
25 — GED : MODULE COMPLET
============================================================

Pages :

Vue d'ensemble.
Catalogue.
Bibliothèque.
Documents.
Dossiers.
Versions.
Recherche.
Workflows.
Validations.
Archives.
Liens métier.

Contrôler :

document source,
fichier physique,
lien,
publication,
version,
métadonnées,
permissions,
historique.

Un lien déclaré n'est pas
une publication effective.

READ et EXPORT sont distincts.

Copier et Agrandir doivent
conserver leurs droits de lecture.

La preuve Reader réelle
reste PENDING jusqu'au test autorisé.

GED doit alimenter :
Commerce,
Projet,
RH,
Qualité,
Finance,
Pilotage,
IA.

Pas de GED parallèle.

============================================================
26 — PILOTAGE
============================================================

Pages :

Cockpit direction.
Portefeuille.
Commerce.
Projets.
Ressources.
Qualité.
Finance.
Documents.
Analyses.
Cartographie.

KPI :

source canonique,
formule,
périmètre,
période,
unité,
devise,
couverture,
permission.

Commerce et Pilotage doivent
conserver la même métrique
sur des périmètres comparables.

Audit sans score calculable :
ne pas afficher 0 %.

Graphiques Golden :
deux par ligne si standards.

Courbes en S cohérentes
avec Finance et Projet.

Drill-down réel vers les modules sources.

============================================================
27 — IA : CHATBOT OBLIGATOIRE
============================================================

L'IA n'est pas seulement une page.

P6ONE AI Assistant doit être
accessible par un pictogramme global.

Panneau conversationnel compact.

Questions prédéfinies :

Résume mon projet.
Analyse les risques.
Analyse la charge.
Analyse la marge.
Prépare un compte rendu.
Propose des actions.

Conserver le catalogue des 29 cas IA
enregistrés précédemment.

Tester chaque capacité.

RÉPONSE :

faits,
indicateurs,
analyse,
recommandations,
sources,
liens,
actions.

COMPTE RENDU :

brouillon éditable,
sources,
décisions existantes,
propositions à valider,
lien GED.

NE PAS IMITER UN CHATBOT
avec des réponses statiques.

Si fournisseur IA non configuré :
réponses déterministes réelles
et statut fonctionnel explicite.

Sécurité :
tenant,
permissions,
données sensibles,
sources,
validation humaine.

Golden UI obligatoire.

============================================================
28 — ABONNEMENTS : CORRECTION PRIORITAIRE
============================================================

Le Founder constate plusieurs cartes
identiques pour le même abonnement.

C'est une anomalie de présentation
à diagnostiquer et corriger.

AUDITER :

plans,
catalogues,
versions,
souscriptions,
historique,
jointures,
cache,
mapping,
clés React,
entitlements.

Identifier les doublons réels
et les doublons d'affichage.

Ne pas supprimer des contrats
ou des lignes historiques par erreur.

STRUCTURE CIBLE :

Mon abonnement actuel.
Offres disponibles.
Facturation.
Historique.

UNE carte par offre applicable
dans le catalogue affiché.

Ne pas afficher quatre fois
le même plan commercial.

Ne pas mélanger :
plan proposé,
plan actif,
ancienne souscription,
facture.

Vérifier également les droits
et l'accès aux modules.

============================================================
29 — DATASET DEMO 360
============================================================

Créer des scénarios synthétiques
sur banc autorisé.

PRÉFÉRENCE :
3003 si extension sûre.

SINON :
nouveau banc isolé,
sans toucher à NOVA ni aux QA figées.

SCÉNARIOS MINIMAUX :

D01 Opportunité gagnée.

D02 NO-GO interne.

D03 Offre perdue client.

D04 Projet clôturé en 2026.

D05 Projet actif 2026–2027.

D06 Projet en dérive.

D07 Projet multidevise.

D08 Parcours RH complet.

D09 Audit terminé conforme.

D10 Audit terminé avec écarts.

D11 Audit en cours.

D12 Projet avec GED + IA + Pilotage.

Pour chaque scénario :
objets réels synthétiques,
identifiants,
relations,
statuts,
dates,
montants,
ressources,
documents,
KPI.

Fixtures idempotentes.

Pas de doublons à la réinstallation.

Pas de chiffres codés en dur
dans les composants de rendu.

Préparer les schémas,
fixtures et contrôles
même si la création des acteurs
reste bloquée.

============================================================
30 — MULTITENANT ET MULTIRÔLE
============================================================

Tester des acteurs autorisés :

Direction.
Commercial.
Directeur de projet.
Chef de projet.
RH.
Qualité.
DAF / Contrôle de gestion.
Reader.
Export.

Respecter les comptes réellement
disponibles sur le banc.

Ne pas fabriquer des identités
en contournant Auth.

Tester :

READ.
WRITE.
APPROVE.
EXPORT.

Tester deux tenants distincts.

Aucun accès cross-tenant.

Les tests positifs doivent utiliser
des sessions normales.

Les tests négatifs doivent confirmer
les refus applicatifs et serveur.

Aucune action avec service_role
ne vaut preuve de permission utilisateur.

============================================================
31 — RECETTE E2E INTERMODULES
============================================================

Parcours :

Commerce
→ Projet
→ RH
→ Qualité
→ Finance
→ GED
→ Pilotage
→ IA.

Vérifier également :

Projet → Commerce.
RH → Projet.
Finance → Projet.
Qualité → GED.
GED → Objet métier.
Pilotage → détail source.
IA → document ou objet source.

Même objet canonique.
Même période.
Même devise après conversion.
Même statut.
Même montant.
Même responsable.

Tester :
création,
édition,
soumission,
validation,
refus,
historique,
audit,
F5,
export,
permissions.

Le parcours doit rester cohérent
sur toute sa durée de vie.

============================================================
32 — RECETTE VISUELLE OBLIGATOIRE
============================================================

Pour chaque route V1 :

capture avant,
capture après,
comparaison Admin/Commerce,
contrôle métier,
contrôle interactions.

Trois largeurs :
390,
768,
1440.

Deux thèmes :
clair,
sombre.

États :
normal,
expanded,
vide,
rempli,
chargement,
erreur,
lecture seule,
édition.

Créer une matrice PASS/FAIL
pour chaque route et sous-vue.

Pas de PASS fondé uniquement
sur un test TypeScript.

La conformité visuelle exige
une observation du rendu réel.

============================================================
33 — GOLDEN COMPLIANCE GATE
============================================================

Créer des contrôles automatisés
et une liste de consommateurs.

Détecter notamment :

anciens headers,
anciens form footers,
dates natives non justifiées,
boutons surdimensionnés,
exports mal placés,
tableaux legacy,
typographies locales incohérentes,
badges sans registre,
onglets secondaires legacy,
gros blocs Aide,
couleurs hardcodées,
icônes contradictoires.

Un nouveau développement ne doit pas
réintroduire les patterns supprimés.

Prévoir des exceptions explicites
pour les vrais besoins métier.

============================================================
34 — PERFORMANCE ET NON-RÉGRESSION
============================================================

Tester :

console,
API,
Auth,
REST,
routage,
F5,
latences,
re-renders,
états de chargement,
pagination,
requêtes répétées.

Aucune boucle Auth prolongée.

Aucune donnée perdue à la navigation.

Aucun changement de tenant implicite.

Aucun doublon après retry.

Aucune régression de formulaires.

Aucune régression des filtres.

Aucun nouvel écart lint ou typecheck.

Préserver les PASS non impactés.

============================================================
35 — FREEZE RH
============================================================

Ne prononcer RH FREEZE
que lorsque :

100 % des routes RH requises inventoriées.
100 % des routes RH requises recettées.

Métier PASS.
Golden PASS.
Browser PASS.
Security PASS.
RLS PASS.
Permissions PASS.
Audit PASS.
Transactions PASS.
Cross-module PASS.
Responsive PASS.
Light/Dark PASS.
FR PASS.
F5 PASS.
Exports PASS.
Typecheck PASS.
Build PASS.
Lint sans nouvelle dette PASS.

BLOCKER = 0.
MAJOR = 0.
PENDING REQUIRED = 0.

Si tout est prouvé :

P6ONE_RESOURCES_HR_TRUE_E2E_FREEZE_PASS.

Sinon :
NOT_READY avec les derniers écarts exacts.

Ne pas attendre qu'un autre module
soit terminé si le freeze RH
est déjà réellement atteignable.

============================================================
36 — FINANCE / GED / PILOTAGE / IA
============================================================

Après les gates RH,
clore les autres domaines.

Chaque domaine doit disposer :

d'un contrat métier,
d'un contrat Golden,
de sources canoniques,
de permissions,
de tests,
de preuves navigateur,
d'E2E intermodules.

Ne pas déclarer un module PASS
simplement parce qu'il affiche
une première vue d'ensemble.

============================================================
37 — DÉMONSTRATION ET VIDÉOS
============================================================

Préparer une démonstration
navigable et reproductible.

Inclure :
Commerce,
Projet,
RH,
Qualité,
Finance,
GED,
Pilotage,
IA,
Profil,
Abonnements.

Préparer ensuite :

vidéo master 150 s,
vidéo site 90 s,
short 45 s,
teaser 20 s.

Enregistrements réels
si outils disponibles.

Préparer :
storyboard,
script voix off FR,
sous-titres,
captations,
montage.

Ne pas présenter des écrans fictifs
comme des fonctions opérationnelles.

Ne pas exposer des données réelles
ou des secrets dans les captures.

============================================================
38 — DOCUMENTATION ET CHECKPOINTS
============================================================

Mettre à jour :

PROGRAM MASTER.
PROGRAM STATE.
PROOF REGISTRY.
GAP REGISTER.
CANONICAL INTERFACES.
GOLDEN COMPONENT CONTRACT.
RH CHECKPOINT.
DEMO RUNBOOK.

Maintenir :

ALL_ROUTES_GOLDEN_ACCEPTANCE_MATRIX.
GOLDEN_COMPONENT_CONSUMERS.
DEMO_360_SCENARIOS.
DEMO_DATASET_MAP.
DEMO_360_E2E_MATRIX.
BUSINESS_KPI_DICTIONARY.
SUBSCRIPTION_DEDUP_AUDIT.
AI_USE_CASE_ACCEPTANCE.
DEMO_READINESS_REPORT.

Conserver les chemins effectifs
et ne pas multiplier les fichiers
redondants inutilement.

Enregistrer :

LAST_COMPLETE_ACTION.
NEXT_EXACT_ACTION.
CURRENT_LOT.
CURRENT_ROUTE.
GIT_HEAD.
FILES_CHANGED.
PASS.
FAIL.
PENDING.
BLOCKERS.
MAJORS.

============================================================
39 — REPORTING FOUNDER
============================================================

À la fin de chaque famille complète,
fournir un rapport court :

FAMILLE :
DataTable / Forms / Chart / etc.

PAGES CONCERNÉES :
nombre réel.

PAGES CONFORMES :
nombre réellement testé.

ÉCARTS CORRIGÉS :
liste courte.

PREUVES :
tests + navigateur.

ÉCARTS RESTANTS :
liste exacte.

PROCHAINE ACTION :
une action exécutable.

Ne pas faire de longues annonces
sur l'intention de corriger.

Priorité aux modifications,
aux résultats visibles
et à leurs preuves.

============================================================
40 — ORDRE IMMÉDIAT DE REPRISE
============================================================

1. Lire le dernier checkpoint.

2. Se reconnecter à localhost:3000.

3. Contrôler les routes et la session Founder
   sans modifier le distant.

4. Se reconnecter à 3003 et confirmer
   la préservation du banc RH.

5. Vérifier le dernier delta GED READ/EXPORT.

6. Garder la création des acteurs DEMO
   en BLOCKED jusqu'à provisionnement sûr.

7. Reprendre les inventaires déjà créés :
   105 routes,
   125 sous-vues,
   721 imports.

8. Commencer immédiatement
   les corrections visuelles partagées.

9. Clore successivement :
   headers/actions,
   boutons/icônes/badges,
   tables/filtres,
   formulaires,
   cartes/Kanban/KPI,
   graphiques,
   workflow selectors,
   aide,
   thèmes/responsive.

10. Appliquer les contrats corrigés
    à toutes les routes concernées.

11. Corriger les abonnements en doublon.

12. Corriger les sources et formules
    des KPI incohérents ou absents.

13. Vérifier Commerce, Projet, RH,
    Qualité, Finance, GED, Pilotage et IA.

14. Finaliser les derniers workflows RH.

15. Atteindre le freeze RH
    dès que ses gates sont satisfaits.

16. Construire les fixtures DEMO 360
    sur le banc synthétique autorisé.

17. Tester les parcours multirôles
    et multitenants.

18. Achever les domaines Finance,
    GED, Pilotage et IA.

19. Finaliser les vidéos de démonstration
    et le runbook.

20. Poursuivre les gates du programme L0-L12.

NE PAS ATTENDRE DE NOUVELLES INSTRUCTIONS
POUR PASSER AU SOUS-LOT SUIVANT AUTORISÉ.

NE PAS MODIFIER LE DISTANT EN ÉCRITURE
SANS AUTORISATION SPÉCIFIQUE.

NE PAS RÉGÉNÉRER LES CLÉS SUPABASE.

NE PAS MODIFIER NOVA ORIGINAL.

NE PAS EFFACER LES DONNÉES RH.

NE PAS CRÉER DE FAUSSES DONNÉES
SUR LE FRONTEND POUR MASQUER UN MANQUE.

NE PAS DÉCLARER PASS SANS PREUVE.

NE PAS ABANDONNER UNE FAMILLE
AVANT D'AVOIR ÉVALUÉ TOUS SES CONSOMMATEURS.

EN CAS DE QUOTA :
ENREGISTRER LE POINT EXACT DE REPRISE.

EXÉCUTE MAINTENANT.
