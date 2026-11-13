
P6ONE SAAS — DIRECTIVE FOUNDER V7
GOLDEN DESIGN SYSTEM FREEZE
RH TRUE E2E FREEZE
ENTERPRISE PLATFORM CONVERGENCE
BUSINESS INTELLIGENCE FOUNDATION
CODEBASE QUALITY / MAINTAINABILITY
DEMO 360 / PROGRAMME L0-L12

DATE : 04/11/2026

REPO :
C:\projets\onepilot

ENVIRONNEMENTS :
3000 = application Founder / backend distant
3002 = QA historique, READ-ONLY
3003 = QA RH synthétique existante

NOVA ORIGINAL :
READ-ONLY STRICT.

SITE PUBLIC DISTINCT :
C:\projets\p6one-web
HORS PÉRIMÈTRE DE MUTATION.

============================================================
00 — DÉCISION FOUNDER : CHANGER LA MÉTHODE
============================================================

Le Founder rejette la persistance
d'architectures de pages différentes.

P6ONE doit devenir une plateforme SaaS B2B
haut de gamme, homogène et intuitive.

Les variations suivantes ne sont plus
acceptables sans justification métier :

- architecture des pages ;
- place des boutons ;
- hauteur des champs ;
- typographie ;
- tableaux ;
- couleurs ;
- badges ;
- pictogrammes ;
- formulaires ;
- filtres ;
- sélecteurs ;
- graphiques ;
- cartes ;
- Kanban ;
- aides ;
- modes clair/sombre ;
- comportements responsive.

OBJECTIF NON NÉGOCIABLE :

Lorsqu'un utilisateur passe
de Commerce à Projet,
de Projet à RH,
de RH à Qualité,
de Qualité à Finance,
de Finance à GED,
de GED à Pilotage
ou de Pilotage à IA,

il doit retrouver exactement
la même grammaire visuelle
et interactionnelle.

Les différences doivent servir le métier,
pas résulter d'implémentations indépendantes.

============================================================
01 — POSTURE ET EXPERTISES
============================================================

Agis comme une équipe intégrée :

Product Owner ERP/SaaS B2B.
Architecte fonctionnel d'entreprise.
Expert UX/UI Design System.
Expert accessibilité.
Directeur de projet / PMO.
Directeur commercial / CRM.
Directeur RH / SIRH.
Expert GPEC / Staffing.
Directeur Qualité / Audits / Risques.
DAF / Contrôle de gestion.
Expert BI / Power BI / Data Visualization.
Architecte GED.
Architecte IA.
Expert abonnements SaaS.
Architecte Next.js / React / TypeScript.
Architecte Supabase / PostgreSQL.
Expert RLS / IAM / MFA / RGPD.
Lead QA / E2E.
Architecte logiciel / maintenabilité.

Ne te limiter ni à la technique
ni à une simple correction visuelle.

Évaluer les besoins métier,
les parcours utilisateur,
la valeur fonctionnelle
et les régressions transverses.

============================================================
02 — REPRISE EXACTE DU CHECKPOINT
============================================================

Lire les sources de vérité :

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

Lire le checkpoint RH le plus récent.

Inspecter :

git HEAD ;
git status ;
diff ;
services ;
sessions ;
tests ;
preuves ;
CURRENT_LOT ;
LAST_COMPLETE_ACTION ;
NEXT_EXACT_ACTION.

DERNIER RETOUR CODEX :

- Formulaires RH en cours.
- Résumé du rythme de travail corrigé.
- Date invalide isolée désormais suivie
  comme modification du brouillon.
- Annuler demande confirmation.
- Continuer conserve la valeur.
- Abandon restaure l'état.
- Changement de section protégé.
- Staffing : FormShell Golden contrôlé.
- Lecture seule : Agrandir conservé.
- Contrat : distinction base absente,
  devise absente et zéro explicite.
- FX positif bloqué par l'absence
  d'objets monétaires et de permissions
  nécessaires sur le banc synthétique.
- Candidat de périmètre FX en préparation,
  NON APPLIQUÉ.
- Dernier delta affiché :
  5 fichiers, +202/-0.

POINT DE REPRISE EXACT :

Terminer les derniers formulaires RH
et leurs consommateurs.

Préparer séparément les prérequis
FX nécessaires au freeze.

NE PAS REJOUER LES PASS NON INVALIDÉS.

============================================================
03 — CONTINUITÉ D'EXÉCUTION
============================================================

Ne pas interrompre volontairement
l'exécution après :

un composant corrigé,
une page terminée,
un test PASS,
un checkpoint,
une capture,
une correction métier isolée.

Après clôture réelle d'un sous-lot :
enchaîner le sous-lot suivant autorisé.

En cas de véritable blocage :

1. Identifier la dépendance exacte.
2. Évaluer son impact sur le gate.
3. Préparer le candidat sûr.
4. Demander un GO si requis.
5. Continuer les travaux indépendants.

En cas d'épuisement des quotas :
checkpoint exact et arrêt propre.

Ne jamais contourner une limite d'usage.

Ne pas simuler une poursuite
en arrière-plan.

============================================================
04 — GOLDEN DESIGN : RÉFÉRENCE OFFICIELLE
============================================================

BASELINES :

1. ADMIN :
   référence principale.

2. COMMERCE :
   référence secondaire.

Les pages Projet, Qualité et RH
ne deviennent des références
que pour les primitives métier
effectivement validées.

Ne pas prendre les anciens designs
comme nouveaux standards.

Construire UN CONTRAT DE COMPOSITION,
pas seulement un catalogue de composants.

Créer ou consolider :

P6ONE_CANONICAL_PAGE_SHELL.

La structure doit être partagée
par tous les modules compatibles.

============================================================
05 — ARCHITECTURE UNIVERSELLE DES PAGES
============================================================

ORDRE CANONIQUE STRICT :

ZONE 1 — NAVIGATION DU MODULE

Onglets ou navigation primaire
du module, en haut de page.

Même :
hauteur,
typographie,
espacement,
état actif,
couleur,
rayon,
focus,
clavier,
responsive.

Tous les libellés français
en locale FR.

Ne plus afficher :
Planning,
Timeline,
Performance,
ou autres libellés anglais
si l'équivalent français est requis.

Les termes produits intentionnellement
conservés en anglais doivent suivre
le dictionnaire de localisation approuvé.

ZONE 2 — HEADER

À gauche :
- titre clair ;
- description métier courte si utile.

À droite :
- action métier primaire ;
- actions secondaires nécessaires ;
- bouton Aide canonique.

Pas d'export de tableau
dans cette barre globale.

Pas de répétition de description.

Pas de texte de jalon technique.

ZONE 3 — FORMULAIRE CONTEXTUEL

S'il existe un formulaire de saisie
qui appartient à ce niveau de page,
le présenter dans un bloc compact
à la position fonctionnellement appropriée.

Le formulaire prime sur les explications.

L'aide détaillée reste accessible
depuis l'icône du header.

Un bouton Aide ne remplace pas
le formulaire ou son action principale.

ZONE 4 — KPI

Quatre KPI compacts par défaut
sur les vues Cockpit / Overview,
lorsque quatre mesures utiles existent.

Même taille,
hauteur,
police,
icônes,
couleurs,
alignement.

Ne pas fabriquer quatre KPI
sur les pages qui ne le justifient pas.

Ne pas tronquer le sens
par des descriptions trop longues.

Privilégier :
titre court,
valeur,
unité,
variation ou contexte bref.

ZONE 5 — PÉRIMÈTRE D'ANALYSE

Un seul bloc Golden.

REPLIÉ PAR DÉFAUT
à la première ouverture.

L'utilisateur peut l'ouvrir.

État d'ouverture éventuellement mémorisé
par page et utilisateur autorisé,
sans contradiction avec le défaut.

Au minimum, sur les vues analytiques :

- recherche ;
- période ;
- filtre de statut ;
- filtre métier pertinent ;
- Réinitialiser.

Enrichir avec les facettes utiles
selon le domaine.

Ne pas inventer des filtres sans source.

Ne pas présenter quatre filtres inertes.

ZONE 6 — VIEW / WORKFLOW SELECTOR

Sélecteur canonique
pour les sous-vues exclusives.

Même apparence partout.

Pas d'onglets legacy supplémentaires
à mi-page.

Une seule représentation
de la navigation de sous-vues.

ZONE 7 — CONTENU MÉTIER

Tableaux,
cartes,
Kanban,
graphiques,
matrices,
formulaires spécialisés,
documents.

Chaque contenu conserve
ses actions propres.

ZONE 8 — AIDE CONTEXTUELLE

Aide complète accessible
par le bouton du header.

Explications inline courtes
uniquement lorsque nécessaires.

Pas de gros blocs Help
dans le flux principal.

============================================================
06 — APPLICATION À LA CAPTURE PROJET
============================================================

La capture Founder montre :

Navigation :
Portefeuille,
Cockpit,
Exécution & revues,
Planning,
Timeline,
Performance.

Titre :
Portefeuille projets.

Deux descriptions successives.

Lien :
Repères métier.

Quatre KPI :
Projets actifs,
Budget restant,
Avancement moyen,
Points critiques.

Périmètre ouvert.

CORRECTIONS CIBLES :

1. Traduire les éléments
   encore anglais en locale FR.

2. Conserver une seule description métier
   utile sous le titre.

3. Déplacer « Repères métier »
   dans l'aide structurée du header.

4. Conserver les quatre KPI
   si leur contenu est pertinent.

5. Corriger les valeurs et descriptions
   tronquées.

6. Rendre les KPI homogènes
   avec Admin/Commerce.

7. Replier le périmètre par défaut.

8. Contrôler les filtres réellement utiles.

9. Vérifier le sélecteur des sous-vues
   et son positionnement.

10. Standardiser les tableaux
    et graphiques situés en dessous.

11. Vérifier 390/768/1440,
    clair/sombre et F5.

12. Ne supprimer aucune capacité métier.

Extrapoler cette recette
à toutes les pages comparables.

============================================================
07 — NAVIGATION ET LOCALISATION
============================================================

Créer un dictionnaire unique :

FR,
EN si disponible et complet.

FR obligatoire.

Auditer :

modules,
menus,
headers,
sous-vues,
boutons,
formulaires,
tables,
badges,
graphiques,
axes,
tooltips,
messages,
dates,
périodes,
exports,
emails applicatifs,
aides.

Ne pas laisser des libellés anglais
isolés dans une interface française.

Dates :
fr-FR.

Montants :
locale et devise adaptées.

Nombres :
séparateurs cohérents.

Ne pas traduire les codes techniques
enregistrés en base :
traduire uniquement leur présentation.

============================================================
08 — BOUTONS ET ACTIONS
============================================================

UN SEUL CONTRAT GOLDEN.

ACTIONS DE PAGE :
Créer,
Ajouter,
Nouvelle demande,
Lancer un workflow.

ACTIONS DE TABLEAU :
Copier,
Agrandir,
Exporter.

ACTIONS DE GRAPHIQUE :
Copier,
Agrandir,
Exporter.

ACTIONS FORMULAIRE :
Enregistrer,
Annuler,
Fermer,
Soumettre si nécessaire.

AIDE :
à droite du titre,
dans le header.

Même :
hauteur,
couleur,
rayon,
padding,
police,
pictogramme,
tooltip,
focus,
disabled.

Aucun bouton surdimensionné.

Pas d'export global
pour un tableau local.

Ne pas mélanger les actions de lecture
et les actions d'écriture.

============================================================
09 — ICONOGRAPHIE CANONIQUE
============================================================

Créer un registre d'icônes unique.

Même pictogramme pour une fonction identique :

Périmètre.
Recherche.
Filtre.
Tri.
Réinitialiser.
Aide.
Copier.
Agrandir.
Exporter.
Créer.
Modifier.
Supprimer.
Historique.
Projet.
Commerce.
Ressource.
Temps.
Absence.
Compétence.
Risque.
Audit.
Qualité.
Finance.
GED.
Document.
Pilotage.
IA.
Abonnement.

Une icône ne doit pas changer
selon le module.

Même taille et alignement
à rôle visuel comparable.

Ne pas créer d'icône décorative
sans fonction ou signification.

============================================================
10 — TYPOGRAPHIE UNIVERSELLE
============================================================

Unifier :

font-family ;
font-size ;
font-weight ;
line-height ;
letter-spacing ;
color ;
espacements.

Définir des tokens pour :

titre page,
sous-titre,
titre section,
label,
texte,
texte secondaire,
valeur KPI,
en-tête tableau,
cellule,
légende,
bouton,
tooltip.

Aucun composant ne définit
sa propre typographie
si un token existe.

Pas de texte disproportionné
dans les tableaux ou graphiques.

Le gras doit signaler
une vraie hiérarchie.

Ne pas mettre toutes les cellules
d'une colonne en bold.

============================================================
11 — TABLEAUX
============================================================

Tous les tableaux utilisent
la même famille Golden DataTable.

Aligner :

header,
hauteur,
padding,
police,
graisse,
couleurs,
bordures,
tri,
filtres,
pagination,
actions,
survol,
sélection,
état vide.

Nom principal :
emphase discrète.

Donnée courante :
graisse normale.

Montant :
aligné à droite avec devise.

Date :
format français.

Statut :
badge canonique coloré.

Colonne Actions :
même emplacement et format.

Aucun tableau artisanal résiduel
si un composant canonique convient.

============================================================
12 — CARTES, KANBAN ET SÉLECTEURS
============================================================

Un seul sélecteur :
Tableau / Cartes / Kanban.

Ne proposer que les vues métier
réellement disponibles.

Même icônes,
style,
taille,
placement,
état actif.

Les cartes affichent
les mêmes données canoniques
que les tableaux correspondants.

Le Kanban respecte les étapes
réelles du workflow.

Changer de vue ne change pas
les droits ni les filtres.

Aucune navigation parallèle inutile.

============================================================
13 — FORMULAIRES
============================================================

FormShell commun.
FormFooter commun.
DatePicker FR.
Select commun.
Multiselect commun.
Textarea commune.
Contrôles de validation communs.

Champs compacts,
labels visibles,
actions cohérentes.

Protéger tous les brouillons.

Cas à tester :

date invalide isolée,
valeur canonique inchangée,
Annuler,
Fermer,
Échap,
changement de section,
Reset,
F5,
lecture seule,
sauvegarde,
audit.

Ne pas créer mille boutons
pour une seule opération.

Privilégier :
édition directe,
matrices,
sélecteurs,
actions contextuelles,
lorsque cela convient au métier.

============================================================
14 — PÉRIMÈTRE D'ANALYSE
============================================================

CONTRAT STRICT :

P6ScopePanel.

Par défaut fermé.

Header compact avec :
icône,
nom,
résumé du périmètre actif,
indicateur des filtres appliqués,
chevron.

À l'ouverture :
recherche,
période,
statuts,
dimensions pertinentes,
Réinitialiser.

Adapter les filtres au module :

Commerce :
client, responsable, étape, période.

Projet :
portefeuille, projet, statut, période.

RH :
site, équipe, statut, période.

Qualité :
projet, criticité, statut, période.

Finance :
projet, devise, période, nature.

GED :
catégorie, objet lié, statut, période.

Pilotage :
organisation, portefeuille, période, secteur.

Ne jamais rendre un filtre inerte
pour compléter la grille.

Conserver l'ordre, le style,
les dimensions et les interactions.

============================================================
15 — GRAPHIQUES
============================================================

GRAPHIQUES ORDINAIRES :

Deux par ligne sur desktop,
si lisibles.

Une colonne mobile.

GRAPHIQUES COMPLEXES
EN PLEINE LARGEUR :

Gantt.
WBS graphique.
Choroplèthe mondiale.
Matrice Risques 4x4.
Radar global de compétences.
Plan de charge dense.
Courbe en S complexe.

Un seul ChartCard canonique.

Même :
titre,
axes,
couleurs,
unités,
légende,
tooltips,
période,
Copier,
Agrandir,
Exporter.

Pas de grand graphique
occupant toute la largeur
pour quelques valeurs simples.

Ne pas multiplier les graphiques
sans question métier utile.

============================================================
16 — KPI ET SOURCES
============================================================

Chaque KPI :

définition,
source,
formule,
périmètre,
période,
unité,
devise,
couverture,
permission.

Ne pas afficher :
0 fictif,
inconnu assimilé à zéro,
indisponible générique.

Diagnostiquer :
schéma,
API,
source,
jointure,
droits,
calcul,
période.

Si une donnée existe :
raccorder.

Si elle manque :
proposer une action métier
à l'utilisateur habilité.

Les indicateurs Commerce,
Projet,
RH,
Finance,
Qualité,
Pilotage
et IA doivent partager
leurs mesures canoniques.

============================================================
17 — BADGES ET COULEURS
============================================================

Registre sémantique commun.

Statuts :
couleurs validées,
libellés cohérents,
contraste clair/sombre.

Unités :
Heures bleu.
Jours violet.
Demi-journées cyan.
ETP turquoise.

Approuvé vert.
Brouillon violet.
Annulé gris.
Transmis manager indigo.

Ne pas attribuer arbitrairement
des couleurs à chaque page.

Une liste de statuts
doit utiliser les badges
quand le contrat les prévoit.

============================================================
18 — AIDE UTILISATEUR : ARCHITECTURE
============================================================

IMPORTANT :

L'aide est obligatoire
sur les pages métier qui nécessitent
une explication opérationnelle.

Elle doit être accessible
à droite du titre.

Son emplacement doit être stable.

Elle doit être réellement détaillée,
pas quatre paragraphes génériques.

MAIS LE FOUNDER AUTORISE
UNE LIVRAISON EN DEUX TEMPS.

TEMPS 1 — MAINTENANT

Pour chaque page :

créer le plan d'aide,
les chapitres,
les sous-chapitres,
la structure d'affichage,
les liens métier,
les exemples attendus.

Définir notamment :

Objectif de la page.
Prérequis.
Lecture des données.
Fonctionnement des filtres.
Créer / modifier.
Workflow.
Statuts.
Calculs et KPI.
Droits.
Erreurs fréquentes.
Bonnes pratiques.
FAQ.
Liens vers modules associés.

Intégrer l'accès depuis le header.

Ne pas remplir l'interface
de textes temporaires inutiles.

TEMPS 2 — APRÈS CONVERGENCE GOLDEN

Rédiger les guides détaillés
avec exemples réels,
captures,
illustrations,
pas-à-pas,
FAQ opérationnelle.

Prévoir une vidéo de 30 secondes
ou quelques captures explicatives
par page lorsque pertinent.

Les guides doivent pouvoir être
maintenus sans modifier les composants.

Ne pas bloquer le freeze RH
sur la production des vidéos d'aide
si elles ne font pas partie des gates requis.

============================================================
19 — SYNOPTIQUES ET SCHÉMAS
============================================================

Le Founder souhaite retirer
les synoptiques documentaires redondants
des pages opérationnelles.

RÈGLE :

Les diagrammes de référence,
cartographies de processus,
schémas explicatifs
et synoptiques documentaires
doivent être centralisés dans GED
ou dans la documentation liée.

Chaque page métier peut fournir
un lien contextuel vers son schéma.

NE PAS DUPLIQUER
le même synoptique dans plusieurs pages.

ATTENTION :

Ne pas supprimer les graphiques métier
interactifs nécessaires à l'exécution :

WBS,
Gantt,
workflow opérationnel,
matrice de risques,
organigramme,
dépendances,
cartographie interactive.

Distinguer :
document de référence
et outil métier interactif.

Avant suppression :
inventorier les usages,
les liens,
les permissions,
les dépendances.

Ne supprimer aucun contenu
qui serait perdu définitivement.

============================================================
20 — ANALYTIQUE À LA DEMANDE : FONCTION FUTURE
============================================================

NOUVELLE CAPACITÉ À PRÉPARER :

P6ONE — MES ANALYSES

Objectif :
permettre à un utilisateur autorisé
de demander un nouveau graphique
non prévu dans les tableaux de bord.

Exemples :

« Top 5 clients par chiffre d'affaires
sur l'année 2026 ».

« Top 5 opportunités gagnées ».

« Évolution mensuelle de la marge ».

« Projets avec surcharge de ressources ».

« Comparaison budget/réalisé par projet ».

« Risques critiques par portefeuille ».

« Répartition des compétences validées ».

PARCOURS CIBLE :

Question / configuration
→ mesure canonique
→ dimensions autorisées
→ filtres
→ agrégation
→ graphique Golden
→ Copie / Agrandissement / Export
→ Sauvegarde dans Mes analyses.

NE PAS PERMETTRE AU MODÈLE IA
D'EXÉCUTER UN SQL ARBITRAIRE.

Prévoir un moteur déclaratif sécurisé :

METRIC_ID
DIMENSION_IDS
FILTERS
PERIOD
AGGREGATION
SORT
TOP_N
CHART_TYPE
DISPLAY_CURRENCY
SCOPE
PERMISSIONS.

Valider la requête
par un catalogue serveur de mesures.

Utiliser les mêmes KPI et calculs
que les modules.

Choisir automatiquement
un type de graphique adapté,
avec possibilité de modification.

Ne pas construire un nouveau moteur
financier dans le frontend.

============================================================
21 — POSITIONNEMENT DE MES ANALYSES
============================================================

PROPOSITION ARCHITECTURALE :

Module Pilotage :
sous-vue « Mes analyses ».

P6ONE AI Assistant :
entrée « Créer un graphique ».

Depuis les autres modules :
action contextuelle
« Analyser ces données »
si autorisée.

Les graphiques sauvegardés
restent liés au module de pilotage
et au périmètre de leur propriétaire.

Pas de nouvelle application parallèle.

Ne pas créer une deuxième bibliothèque
de graphiques hors de Pilotage.

Prévoir :
privé,
partage organisation,
rôle,
permissions,
versions,
historique,
export,
audit.

============================================================
22 — STRATÉGIE DE LIVRAISON ANALYTIQUE
============================================================

PHASE A — FONDATION

À préparer maintenant :

catalogue des mesures,
catalogue des dimensions,
contrat des requêtes,
schéma des graphiques,
permissions,
intégration ChartCard,
architecture technique,
tests de sécurité.

PHASE B — CONSTRUCTEUR MANUEL

Après stabilisation des modules :

choix mesure,
dimension,
période,
filtres,
top N,
graphique,
sauvegarde.

PHASE C — IA CONVERSATIONNELLE

L'utilisateur formule sa demande.

L'IA interprète l'intention
et produit une configuration déclarative.

Le serveur valide chaque mesure
et filtre avant exécution.

L'IA n'invente aucune donnée.

PHASE D — ANALYSES AVANCÉES

Comparaisons,
combinaisons de mesures,
tableaux croisés,
prévisions,
partages,
tableaux de bord personnels.

Ne pas lancer le développement complet
au détriment des gates RH prioritaires.

============================================================
23 — ABONNEMENTS POUR MES ANALYSES
============================================================

CIBLE COMMERCIALE PROPOSÉE :

Solo :
pas de constructeur avancé.

Pro :
tableaux et graphiques standard.

Business 360 :
Mes analyses / constructeur avancé.

Enterprise :
Mes analyses et capacités avancées,
selon conditions d'offre.

L'IA conversationnelle de création
de graphiques peut être réservée
à Business 360 et Enterprise,
avec quotas et limites explicites.

IMPORTANT :

Ceci constitue une proposition produit
à enregistrer pour validation.

Ne pas modifier immédiatement
les entitlements distants.

Ne pas afficher comme DISPONIBLE
une fonction encore non livrée.

Préparer :
FEATURE_CODE,
description,
statut,
plans ciblés,
quota,
prérequis,
tests.

Toute mutation distante
nécessite un GO spécifique.

============================================================
24 — EXTRAPOLATION AUX MÉTIERS
============================================================

Compléter la couverture fonctionnelle
des six domaines P6ONE.

COMMERCE :
CRM,
pipeline,
qualification,
devis,
commandes,
relations clients,
prévisions,
marges avant-vente.

PROJET :
portefeuille,
WBS,
planning,
Gantt,
jalons,
risques,
ressources,
coûts,
marge,
qualité.

RH :
cycle collaborateur,
recrutement,
contrats,
compétences,
GPEC,
staffing,
charge,
temps,
absences,
objectifs.

QUALITÉ :
risques,
audits,
non-conformités,
CAPA,
preuves,
suivi des actions.

FINANCE :
budgets,
coûts,
prévision,
ETC/EAC,
marges,
factures,
encaissements,
FX,
courbes en S.

GED :
documents,
versions,
recherche,
workflows,
stockage,
permissions,
liens métier.

PILOTAGE :
KPI consolidés,
portefeuille,
analytics,
alertes,
drill-down,
Mes analyses.

IA :
chatbot,
question libre,
questions prédéfinies,
analyse,
recommandations,
CR,
documents,
graphiques futurs.

Évaluer les besoins complémentaires
courants des plateformes B2B :

notifications métier ;
tâches et décisions ;
approbations ;
historique des changements ;
recherche globale ;
favoris ;
vues enregistrées ;
mentions / collaboration ;
alertes configurables ;
import/export ;
API et intégrations ;
traçabilité des sources.

Classer chaque fonctionnalité :

EXISTANTE ET VALIDÉE
EXISTANTE À CORRIGER
MANQUANTE V1
ROADMAP POST-V1.

Ne pas introduire silencieusement
un nouveau périmètre
qui retarderait le freeze RH.

============================================================
25 — QUALITÉ LOGICIELLE ET REPOSITORY
============================================================

OBJECTIF :

Code compréhensible,
modulaire,
testable,
maintenable.

Le Founder doit pouvoir retrouver
facilement le code d'une page
et de ses composants.

Auditer l'architecture existante
avant de déplacer les fichiers.

Définir des frontières claires :

modules métier,
pages/routes,
composants métier,
composants Golden,
hooks,
services,
API,
types,
permissions,
requêtes,
tests.

EXEMPLE D'ORGANISATION CIBLE :

src/
  app/
    routes Next.js

  modules/
    commerce/
    projects/
    resources-hr/
    quality/
    finance/
    documents/
    executive/
    ai/
    subscriptions/

  components/
    golden/
    layout/

  lib/
    auth/
    permissions/
    money/
    fx/
    metrics/
    dates/
    audit/

  services/
    métier transverse

  tests/
    unit/
    integration/
    e2e/

Cet exemple n'est pas
une instruction de déplacement massif.

Adapter à l'architecture réelle
et aux conventions Next.js actuelles.

Préserver les chemins et imports
tant que les migrations ne sont pas
planifiées et testées.

============================================================
26 — RÈGLES D'ARCHITECTURE LOGICIELLE
============================================================

Un composant Golden
ne contient pas de calcul métier RH
ou Finance spécifique.

Un service métier
ne dépend pas de la présentation React.

Un KPI est calculé
dans une couche canonique testable.

Une page orchestre :
composants,
données,
actions,
états.

Une API :
valide,
autorise,
exécute,
audit.

Une relation intermodule
réutilise des IDs canoniques.

ÉVITER :

composants monolithiques ;
logique métier dans JSX ;
requêtes Supabase dispersées ;
formules financières dupliquées ;
styles page par page ;
noms obscurs ;
fichiers de 2000 lignes
sans responsabilité claire ;
effets React fragiles ;
code mort ;
imports legacy non utilisés.

Ne pas procéder à une refonte globale
à risque sans couverture de tests.

============================================================
27 — NETTOYAGE PROGRESSIF DU CODE
============================================================

Assainir le code après
stabilisation fonctionnelle
ou lors de corrections maîtrisées.

PAR MODULE :

1. Identifier les responsabilités.
2. Repérer les composants dupliqués.
3. Repérer les services concurrents.
4. Repérer les types incohérents.
5. Repérer les styles hardcodés.
6. Repérer le code mort.
7. Identifier les fichiers excessifs.
8. Évaluer la couverture de tests.
9. Proposer un refactoring ciblé.
10. Tester avant/après.

Ne pas renommer toute la base
simplement pour l'esthétique.

Ne pas modifier les noms techniques
ONEPILOT / repo / Supabase
tant que le rebranding technique
n'est pas autorisé.

Créer une documentation de repérage :

MODULE
ROUTE
PAGE
COMPOSANTS
SERVICE
API
TABLES
RPC
PERMISSIONS
TESTS.

Un développeur doit pouvoir retrouver
rapidement la couche à modifier.

============================================================
28 — TESTS AUTOMATISÉS ET NON-RÉGRESSION
============================================================

Tests unitaires :
formatage,
filtres,
dates,
badges,
KPI,
FX,
calculs.

Tests intégration :
services,
RPC,
droits,
transactions.

Tests UI :
Golden,
navigation,
composants,
clavier,
F5.

Tests E2E :
workflows métier complets.

Tests sécurité :
tenant,
membership,
RLS,
READ/WRITE/APPROVE/EXPORT,
MFA,
documents,
IA.

Tests non-régression :
consommateurs impactés
par chaque primitive partagée.

Créer un GOLDEN COMPLIANCE GATE
pour détecter :

anciens boutons,
anciens tableaux,
anciennes navigations,
dates natives non justifiées,
badges non canoniques,
couleurs hardcodées,
aides massives,
graphes legacy,
onglets secondaires inutiles.

Ne pas se reposer uniquement
sur des regex ou des imports.

Contrôler aussi le rendu navigateur.

============================================================
29 — RECETTE VISUELLE SYSTÉMATIQUE
============================================================

Pour chaque route V1 :

inventorier les blocs.

Contrôler l'ordre des zones 1 à 8.

Contrôler :

header,
aide,
boutons,
KPI,
périmètre fermé,
filtres,
sélecteurs,
tableaux,
cartes,
Kanban,
graphiques,
formulaires,
badges,
icônes,
typographie,
localisation,
thèmes,
responsive.

Captures :

390×844.
768×1024.
1440×900.

Clair et sombre.

États :

normal,
expanded,
loading,
vide,
rempli,
édition,
lecture seule,
erreur.

Ne pas déclarer Golden PASS
tant que les routes requises
ne sont pas réellement conformes.

============================================================
30 — RH : REPRISE ET FREEZE PRIORITAIRE
============================================================

Reprendre immédiatement
les formulaires RH au checkpoint.

Terminer les consommateurs.

Puis recetter :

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

POUR CHAQUE PAGE :

Golden.
Données.
Métier.
Permissions.
F5.
Responsive.
Clair/sombre.
FR.
Exports.
Audit.

Conserver les preuves acquises.

Ne pas omettre
les parcours transverses Projet/RH.

============================================================
31 — FX : DÉPENDANCE FREEZE RH
============================================================

Le banc RH synthétique
ne dispose pas actuellement
des objets de configuration monétaire
et du droit de plan Finance
nécessaires à la preuve FX positive.

IMPORTANT :

Ne pas contourner
les entitlements ou RLS.

Préparer :

A. inventaire des objets requis ;
B. schémas et contrats ;
C. acteurs et permissions ;
D. fixtures synthétiques ;
E. candidats SQL exacts ;
F. tests ;
G. rollback ;
H. comparaison des empreintes ;
I. demande d'autorisation ciblée.

Si le candidat est local et sûr,
préparer son application dans un clone.

Si l'opération modifie :
grants,
RLS,
entitlements,
Auth,
schéma distant,
demander un GO spécifique.

Ne pas appliquer sans GO.

Poursuivre les autres contrôles RH
indépendants.

Ne pas déclarer RH FREEZE
si FX est un gate obligatoire non satisfait.

============================================================
32 — RH TRUE E2E FREEZE
============================================================

Exiger :

BUSINESS PASS.
GOLDEN PASS.
BROWSER PASS.
SECURITY PASS.
TENANT PASS.
PERMISSIONS PASS.
AUDIT PASS.
TRANSACTIONS PASS.
CROSS-MODULE PASS.
RESPONSIVE PASS.
LIGHT/DARK PASS.
FR PASS.
F5 PASS.
EXPORT PASS.
TYPECHECK PASS.
BUILD PASS.
LINT NO-REGRESSION PASS.
DIFF CHECK PASS.

BLOCKER = 0.
MAJOR = 0.
PENDING REQUIRED = 0.

Seulement si tous les gates passent :

P6ONE_RESOURCES_HR_TRUE_E2E_FREEZE_PASS.

Sinon :

RH_NOT_READY
avec le dernier blocker exact
et la prochaine action autorisée.

Ne pas utiliser un faux PASS.

============================================================
33 — COMMERCE / PROJET / QUALITÉ
============================================================

Après clôture des gates RH
ou parallèlement sur travaux indépendants :

Recetter intégralement
les pages existantes.

COMMERCE :

Cockpit.
Tiers.
Opportunités.
Qualification.
Avant-vente.
Offres.
Devis.
Commandes.
Prévisions.
Analyses.

PROJET :

Portefeuille.
Projet 360.
WBS.
Gantt.
Jalons.
Livrables.
Ressources.
Charge.
Finance.
Qualité.
Documents.

QUALITÉ :

Risques.
Matrice 4x4.
Non-conformités.
Actions.
Audits.
Livrables.
Preuves.
Analyses.

Respecter la même
architecture Golden.

Ne pas réintroduire
les anciens patterns.

============================================================
34 — FINANCE / GED / PILOTAGE / IA
============================================================

FINANCE :

Budgets.
Coûts.
Valorisation.
ETC/EAC.
Marges.
Facturation.
Encaissements.
FX.
Courbes en S.

GED :

Catalogue.
Bibliothèque.
Documents.
Versions.
Stockage.
Recherche.
Permissions.
Workflow.
Archives.
Liens métier.

PILOTAGE :

KPI canoniques.
Cockpits.
Grilles analytiques.
Graphiques.
Drill-down.
Courbes en S.
Mes analyses : préparation.

IA :

P6ONE AI Assistant.
Questions prédéfinies.
Question libre.
Analyses.
Recommandations.
Compte rendu.
Sources.
Rattachement GED.
Préparation création de graphiques.

Respecter la Golden UI
dès la création.

Ne pas créer de nouveaux
composants visuels legacy.

============================================================
35 — DEMO 360
============================================================

Conserver les 12 scénarios
déjà définis.

Créer des jeux synthétiques
sur un banc autorisé.

Scénarios :

Opportunité gagnée.
NO-GO interne.
Perdu client.
Projet terminé.
Projet en cours.
Projet en dérive.
Multidevise.
RH complet.
Audit conforme.
Audit avec écarts.
Audit en cours.
GED/Pilotage/IA.

NOVA original reste READ-ONLY.

Multi-tenant.
Multi-rôle.
READ/WRITE/APPROVE/EXPORT.

Les objets doivent être reliés
par leurs identifiants canoniques.

Pas de données hardcodées
dans les composants frontend.

Ne pas modifier le distant
sans GO spécifique.

============================================================
36 — ABONNEMENTS
============================================================

Conserver les décisions acquises :

Solo : 9,90 EUR/mois.
Pro : 24,90 EUR/mois.
Business 360 : 34,90 EUR/mois.
Enterprise : sur devis.

Conserver les contrats historiques.

Comparer les 33 fonctionnalités
à leurs attributions approuvées.

Préparer la future capacité
MES_ANALYSES.

Business 360 et Enterprise :
cible commerciale proposée.

Ne pas modifier les entitlements
sans GO.

Ne pas déclarer une capacité future
comme disponible.

Vérifier :
catalogue,
matrice,
boutons,
filtres,
sélecteurs,
cartes,
graphiques,
aide,
responsive,
thèmes.

============================================================
37 — PERFORMANCE ET ERGONOMIE
============================================================

Limiter :

clics inutiles,
menus trop profonds,
formulaires excessivement longs,
scroll vertical inutile,
chargements répétés,
sauts de mise en page,
flash Auth,
graphiques surdimensionnés.

Favoriser :

navigation directe,
recherche efficace,
actions contextuelles,
raccourcis utiles,
filtres cohérents,
vues enregistrées,
continuité de contexte,
édition rapide,
undo lorsque possible,
feedback clair.

Accessibilité :

focus visible,
clavier,
ARIA,
contraste,
lecteurs d'écran,
messages d'erreur utiles.

Une interface simple
ne signifie pas une interface
pauvre fonctionnellement.

============================================================
38 — OPTIMISATION DES QUOTAS CODEX
============================================================

Ne pas refaire les mêmes audits.

Réutiliser l'inventaire
105 routes / 125 sous-vues,
à actualiser si nécessaire.

Réutiliser les preuves PASS.

Corriger les composants partagés
et leurs consommateurs.

Effectuer :

tests ciblés pendant développement,
recette navigateur sur routes impactées,
gates complets avant freeze.

Ne pas générer des rapports
de plusieurs pages après chaque bouton.

Ne pas consacrer une session entière
à modifier des fichiers de checkpoint.

Documenter suffisamment,
sans noyer l'exécution.

Si une capture a déjà été vérifiée
et aucun delta ne l'invalide :
ne pas la rejouer.

============================================================
39 — LIVRABLES
============================================================

Mettre à jour les sources existantes :

PROGRAM MASTER.
PROGRAM STATE.
PROOF REGISTRY.
GAP REGISTER.
GOLDEN COMPONENT CONTRACT.
CANONICAL INTERFACES.
RH CHECKPOINT.
DEMO RUNBOOK.

Compléter :

ALL_ROUTES_GOLDEN_ACCEPTANCE_MATRIX.
GOLDEN_COMPONENT_CONSUMERS.
BUSINESS_KPI_DICTIONARY.
DEMO_360_SCENARIOS.
DEMO_DATASET_MAP.
DEMO_360_E2E_MATRIX.
AI_USE_CASE_ACCEPTANCE.

Ajouter uniquement les artefacts utiles :

CANONICAL_PAGE_COMPOSITION_CONTRACT.
HELP_CONTENT_ARCHITECTURE.
ON_DEMAND_ANALYTICS_DESIGN.
CODEBASE_MODULE_MAP.
TECHNICAL_DEBT_REGISTER.

Ne pas créer plusieurs documents
ayant la même fonction.

============================================================
40 — REPORTING FOUNDER
============================================================

Reporting bref après chaque lot :

MODULE.
ROUTES TRAITÉES.
BLOCS CORRIGÉS.
RÉGRESSIONS CORRIGÉES.
TESTS PASS.
BROWSER PASS.
GOLDEN PASS.
BLOCKERS.
NEXT_EXACT_ACTION.

Distinguer :

TECH_PASS.
BROWSER_PASS.
BUSINESS_PASS.
GOLDEN_PASS.
MODULE_PASS.
FREEZE_PASS.
NOT_READY.
BLOCKED.

Ne jamais appeler PASS
une simple préparation.

============================================================
41 — CONDITIONS DE SORTIE
============================================================

UNE PAGE EST CONFORME SI :

architecture canonique,
données correctes,
actions fonctionnelles,
permissions vérifiées,
Golden UI homogène,
clair/sombre,
responsive,
FR,
F5,
preuves navigateur.

UNE FAMILLE EST CONFORME SI :

tous ses consommateurs requis
ont été vérifiés.

RH FREEZE SI :

tous les gates RH sont PASS.

DEMO READY SI :

parcours synthétiques
réellement reproductibles.

L12 PASS SI :

tous les gates officiels
sont satisfaits.

Ne pas confondre ces statuts.

============================================================
42 — ORDRE D'EXÉCUTION IMMÉDIAT
============================================================

1. Reprendre le checkpoint RH exact.

2. Terminer les formulaires RH
   et leurs consommateurs.

3. Finaliser le contrat universel
   de composition Golden.

4. Corriger immédiatement
   les composants partagés
   nécessaires aux pages RH.

5. Appliquer aux pages RH :
   header,
   aide,
   KPI,
   périmètre replié,
   sélecteur,
   tables,
   cards,
   Kanban,
   graphiques,
   formulaires,
   badges,
   icônes,
   typographies.

6. Tester toutes les routes RH.

7. Préparer le périmètre FX bloquant
   avec candidat sûr et demande GO
   uniquement si nécessaire.

8. Continuer les tests RH indépendants.

9. Exécuter les gates RH
   dès que les prérequis sont disponibles.

10. Prononcer RH FREEZE seulement
    si toutes les preuves passent.

11. Appliquer le même Page Shell
    à Commerce, Projet, Qualité,
    Finance, GED, Pilotage, IA,
    Abonnements, Profil et Admin.

12. Corriger les régressions
    visuelles et métier.

13. Centraliser dans GED
    les synoptiques documentaires
    après vérification des dépendances.

14. Préparer l'architecture
    Mes analyses et le contrat
    de création de graphiques.

15. Préparer les évolutions
    des offres Business/Enterprise
    sans mutation distante non autorisée.

16. Structurer le repository
    et la cartographie du code
    sans refactoring massif dangereux.

17. Finaliser Finance, GED,
    Pilotage et P6ONE AI Assistant.

18. Préparer les scénarios DEMO 360
    sur environnement synthétique autorisé.

19. Réaliser les E2E intermodules.

20. Préparer les vidéos de présentation
    quand le parcours est opérationnel.

21. Poursuivre jusqu'au Release Gate L12.

============================================================
43 — INTERDICTIONS ET GARDE-FOUS
============================================================

NE PAS MODIFIER NOVA ORIGINAL.

NE PAS MODIFIER QA3002 EN ÉCRITURE.

NE PAS EFFECTUER DE MIGRATION DISTANTE
SANS GO PRÉCIS.

NE PAS CONTOURNER RLS, AUTH OU MFA.

NE PAS FABRIQUER DE JWT.

NE PAS INVENTER DES TAUX OU KPI.

NE PAS SUPPRIMER DES DONNÉES
POUR FAIRE DISPARAÎTRE UNE ANOMALIE.

NE PAS INTRODUIRE DES COMPOSANTS LEGACY.

NE PAS DÉCLARER UN FREEZE FICTIF.

NE PAS REJOUER LES PASS NON INVALIDÉS.

NE PAS REFAIRE TOUTE L'ARCHITECTURE
SANS TESTS ET JUSTIFICATION.

NE PAS BLOQUER TOUT LE PROGRAMME
POUR UNE SEULE DÉPENDANCE ISOLÉE.

EN CAS DE QUOTA :
ENREGISTRER EXACTEMENT
LAST_COMPLETE_ACTION
ET NEXT_EXACT_ACTION.

============================================================
44 — INSTRUCTION FINALE
============================================================

REPRENDS MAINTENANT.

Commence au dernier contrôle RH
interrompu par quota.

Ne repars pas de zéro.

Le Golden Page Shell devient
le contrat définitif de composition.

Ne considère plus une page terminée
si ses composants restent différents
des autres modules.

Poursuis les travaux autorisés
sans arrêt volontaire après chaque correction.

Priorité aux résultats visibles,
aux fonctionnalités métier,
à l'ergonomie,
à la sécurité et aux preuves.

OBJECTIF :
P6ONE SaaS V1,
une plateforme professionnelle,
cohérente, maintenable et démontrable.
