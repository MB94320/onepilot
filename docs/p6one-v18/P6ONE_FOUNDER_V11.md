# P6ONE — Mandat opérationnel Founder V11

V11 fixe la méthode de livraison du SaaS et de P6ONE Services. Les exigences métier, commerciales, visuelles et de sécurité validées restent applicables. Le [référentiel produit](P6ONE_PROGRAM_MASTER_L0_L12.md) conserve les spécifications. L’[état du programme](P6ONE_PROGRAM_STATE.json), le [registre des écarts](P6ONE_GAP_REGISTER.md) et le [registre des preuves](P6ONE_PROOF_REGISTRY.csv) donnent le point de reprise. V10.5 reste une référence historique et s’applique lorsque ses méthodes sont compatibles avec V11.

## Droits Founder et données clients

Sur ses organisations internes et DEMO autorisées, le Founder dispose des actions métier légitimes sur chaque module et sous-module, dont consulter, créer, modifier, dupliquer, valider, approuver, refuser, importer, copier, exporter, archiver, restaurer, configurer et attribuer des droits. Les actions ordinaires relevant de son autorité utilisent le moteur canonique sans délégation temporaire. Appliquer les invariants de statut, d’émission, de verrouillage et de séparation des validations indépendantes.

Une même autorité couvre les tableaux, cartes, graphiques, radars, choroplèthes, WBS, Gantt, plannings, Kanban, matrices, formulaires et documents du périmètre. Les restitutions permettent d’atteindre la source et les actions autorisées. Après une modification, les indicateurs et représentations relisent les données à jour. Afficher les actions applicables et expliquer les refus. Préserver MFA/AAL2, RLS, RBAC, licences, périmètres, refus explicites et audit. L’administration plateforme des entreprises clientes et l’accès à leurs données métier suivent des autorités séparées. Le support client exige un accès explicite et audité.

## Restauration et ergonomie

Prendre la dernière version validée dans Git comme référence pour la fonction modifiée. Restaurer les composants, colonnes, badges, couleurs, KPI, sélecteurs, filtres, formulaires, commandes et représentations perdus, dans les routes et services canoniques actuels. Préserver sidebar, topbar, navigation, rôles, workflows et acquis des correctifs récents. Vérifier les impacts réels et restaurer chaque représentation métier dans sa forme utile.

Appliquer Golden avec des composants communs, un sélecteur fonctionnel distinct du mode Tableau, Cartes ou Kanban, les actions autorisées et les commandes de copie, agrandissement, export, recherche, tri, filtre et pagination. Donner un retour clair après chaque action. Préremplir les champs connus et afficher les champs conditionnels utiles. Les aides FR/EN expliquent la page, ses sources et calculs ainsi que chaque champ de formulaire, son format, ses dépendances et l’effet de sa saisie. Préserver clair/sombre et responsive.

## Exécution et qualification

- Réutiliser les données reliées et les acteurs synthétiques ORION, NEXA et ASTERIA. Configurer des rôles durables, compatibles, limités aux responsabilités et au tenant de recette. Garder des acteurs distincts pour les validations indépendantes. Les délégations temporaires servent aux exceptions et à leur propre recette. Conserver les comptes personnels et les données de clients réels hors des mutations de recette.
- Corriger une dépendance dans son producteur canonique puis raccorder les consommateurs concernés. Utiliser les identités, ressources, contrats, compétences, tiers, commandes, projets, temps, absences, documents, licences, coûts, devises et indicateurs existants. Un correctif transverse nécessaire au parcours actif peut précéder le jalon du module qui le fournit.
- Organiser des recettes intermodules et réutiliser leurs preuves compatibles. Exécuter les tests lourds en local ou CI, et les parcours authentifiés représentatifs séquentiellement sur DEMO via Playwright ou les API et RPC autorisées. Réserver le navigateur interactif au visuel et aux opérations qui l’exigent. Préserver le SHA servi pendant la recette, regrouper les promotions, vérifier le rollback et inscrire les preuves dans les registres existants.
- Traiter les erreurs et les coûts mesurés. Vérifier les consommateurs avant de retirer un doublon, une route, un RPC ou un index. Préserver l’historique des migrations, l’audit et les preuves. Sur incident Auth, limiter les tentatives et conserver les résultats locaux séparément de la recette DEMO. Maintenir le plan Supabase gratuit.
- Le GO couvre les opérations techniques autorisées en local, GitHub, CI et DEMO. Préparer et regrouper les confirmations obligatoires, respecter leur portée et continuer les travaux indépendants. Les opérations ordinaires et les recettes synthétiques automatisables ne demandent pas d’intervention Founder. La production, les paiements réels, les envois externes, les appels IA payants et les suppressions irréversibles restent hors de ce GO.

## Ordre et jalons produit

Finance, SIRH, CRM, ERP, QMS, GED, Administration/Profil/Abonnements, Souscription/Stripe, P6ONE AI/Pilotage 360, Production/Site, qualification SaaS, P6ONE Services, GO commercial distinct. Dans le SIRH, restaurer en priorité plan de charge graphique, capacité, disponibilité, staffing, radars acquis/requis, matrices et choroplèthes sur les sources autorisées. Préserver et raccorder les parcours RH, CRM, ERP, QMS et GED déjà spécifiés. Réutiliser l’aperçu PDF intégré et les commandes d’approbation GED.

Restaurer le comparatif exhaustif des offres, les cartes, cycles, sièges, contributeurs, historiques et le suivi commercial. Stripe gère l’état financier de ses contrats. P6ONE gère les droits et avantages commerciaux distincts, avec provenance, échéance, audit et révocation. Préparer le parcours autonome de souscription avec événements vérifiés et idempotents. Les grilles Solo/Pro/Business 360 à arbitrer sont 19,90/24,90/29,90 €, 19,90/29,90/34,90 € et 19,90/39,90/49,90 €. Contributeur 4,90 €, Enterprise sur devis, deux mois offerts en annuel, essai de sept jours, Business 360 recommandée. La publication des tarifs attend la validation Founder.

P6ONE AI reste transverse pour Business 360 et Enterprise, avec BYOK, quotas et accès aux seules sources autorisées. La production et le site se préparent en phase finale avec des secrets et une base distincts, un seul code source et un GO commercial distinct. P6ONE Services suit la qualification SaaS et réutilise le socle pour l’aide à la personne, sa planification, sa géographie, ses compétences, ses remplacements et son pilotage.

## Reprise immédiate

Finance est clôturée à 28/28 PASS sur DEMO au commit `9de08cf6`. Le SIRH est le jalon actif. Réutiliser les comptes de recette vérifiés et les preuves compatibles. Sur DEMO, ORION et NEXA utilisent Pro, et ASTERIA Business 360. Solo et Enterprise restent à préparer pour la recette, dans le périmètre DEMO. Pour chaque lot, vérifier l’usage réel, les droits Founder et métier, les restitutions historiques et la non-régression pertinente avant la clôture.
