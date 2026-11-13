# Dictionnaire KPI — inventaire initial vérifié dans les sources

Ce dictionnaire ne certifie pas tous les KPI. Chaque valeur affiche son scope/période/unité/couverture et exige READ sur la source; EXPORT reste distinct. Les constantes de fixture ne sont pas des formules applicatives.

| KPI | Source et formule existantes | Couverture / règle critique | Statut |
|---|---|---|---|
| Pipeline commercial brut | src/lib/business/commerceMetrics.ts: somme estimated_revenue des opportunités ouvertes non archivées/annulées du périmètreEUR legacy | Montants absents et autres devises à qualifier; moteurFX complet non prouvé | Source identifiée; preuve browser bornée785000EUR conservée |
| Pipeline pondéré | même commerceMetrics: revenu × probability_percent /100 | Ne représente ni CA reconnu ni encaissement; alerts missingRevenue/missingProbability à afficher/recetter | Même source Commerce/Pilotage559500EUR observée |
| Taux de gain | won/(won+lost)×100 | Dénominateur nul → null; NO-GO distinct de perdu | Calcul source identifié; tous scénarios DEMO encore requis |
| Marge d’offre | src/lib/business/costing.ts costingLineAmounts/totalCosting; quantités et prix/coûts décimaux | Devise homogène; marge/vente si dénominateur valide; ne pas réimplémenter dans IA | Moteur existant; E2E multidevise gouverné requis |
| Coût valorisé Temps | resourceTimeValuation.timeMoneySources/valueTimeScope → business/money.valueMoneyScope | Date/nature/politique/taux approuvé/reporting/sources conservés; total partiel distinct | Tests purs acquis; configuration serveur et positifFX PENDING |
| Charge affectée | Moteur RH/Capacity canonique et son adapter Projet | Affecté != réel approuvé; engagements autres projets inclus; surcharge individuelle non compensée | Preuves RH/Projet ciblées conservées |
| Capacité / disponibilité | Références datées par ressource, quotité/calendrier/absence; disponibilité après engagements | Inconnu !=0; population identique dans les unités et couverture/exclusions | Preuves RH partielles conservées; pas gateglobal |
| Score audit | Questionnaire/moteur Qualité effectivement applicable | Absence du schéma/score → non calculable; aucune moyenne de questionnaires inventée | Résumé legacy lisible; audits avancés distants en écart |
| Fichiers référencés | DocumentToolsPage: nombre de lignes filtrées avec download_url | Lien renseigné != disponibilité/publié/autorisation | KPI/catalogue acquis sur périmètre borné |

À compléter route par route: owner métier, seuils, couverture exacte, périodes, granularité autorisée, drill-down, refus et formule de chaque KPI restant. Aucun KPI inconnu n’est certifié par ce tableau.


## V7 — Contrat requis des mesures publiées

Chaque mesure exposée à Pilotage, Mes analyses ou IA doit déclarer id stable, définition, source canonique, formule, dimensions autorisées, période, scope, unité/devise, couverture/exclusions, permission et drill-down. Les valeurs de fixture ne deviennent jamais des constantes.

Référentiels RH observés : 44 actifs, 17 structures, 1 métier/fonction, 1 inactif sur la fixture courante ; ce sont des résultats de requête, pas des valeurs applicatives. Sources : catégories autorisées de la page Architecture et getActiveCount. Les exceptions datées ne doivent pas être assimilées à des paramètres légaux nationaux.

Les références d’organisation (heures, devise, pays) absentes de la fixture restent inconnues. Elles ne doivent pas remplacer les références contractuelles datées des ressources ni configurer implicitement la devise de reporting. Propriétaire de remédiation : acteur RH habilité sur les référentiels ; devise de reporting : configuration monétaire approuvée, encore bloquée.

## V9 — reprise du 10 novembre 2026

Écarts critiques RH. Source évaluations RH et criticité du catalogue autorisé. Unité évaluations, sans devise. Périmètre du filtre courant. Nombre de niveaux actuels sous la cible. Couverture égale au nombre de couples actuel/cible comparables sur le nombre d’évaluations critiques. Le sous-total est signalé en couverture partielle.
