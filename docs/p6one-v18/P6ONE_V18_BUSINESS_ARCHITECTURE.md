# P6ONE SaaS V18 — Architecture métier canonique

LOT6A · 2026-10-03 · architecture locale. LOT0–5 PASS conservés. Aucun SQL distant, seed, paiement ou agent IA ajouté.

## Périmètre et niveau de livraison

LOT6A stabilise les contrats, sources, formules et primitives. Il ne livre pas la refonte des modules LOT6B–D. REUSE signifie composant existant à adapter ; CONTRACT_ONLY n’est pas une fonctionnalité active. Les calculs purs et les nouvelles surfaces Golden/offres sont exécutables ; la numérotation, les nouveaux ledgers et les visuels complexes restent des contrats.

## Graphe opérationnel

Opportunity → Quote → Order/Contract → Project → Lot/WorkPackage → Activity/Deliverable.
ThirdParty + Contact sont référencés, jamais recopiés comme un client indépendant.
Resource → Assignment → Load/Capacity → Time → Cost.
Project → Risk / Action / Document ; Quality réutilise ces mêmes objets.
Budget/Baseline → PV/EV/AC → Forecast/ETC/EAC ; Revenue ≠ Invoiced ≠ Cash.
Invoice → CashReceipt est un lien nécessaire au DSO ; les agrégats de périodes ne le remplacent pas.
Tenant → Membership → Role/Permission/Scope/Grant ; Subscription → PlanVersion → Entitlements : chaînes distinctes.

Les 70 bindings et 32 contrats sont dans src/lib/business/architecture.ts. État réel des sources dans CROSS_MODULE_OBJECT_MAP ; lacunes dans LOT6_GAP_ANALYSIS.

## Règle d’une page métier

BusinessPageContract : en-tête/contexte, maximum 4 KPI primaires, alertes, visuel principal, analyse, données, historique, objets liés et aide. Table primaire = décision/action ; détail = toutes les données stockées accessibles ; formulaire = tous les champs modifiables ; export = dataset métier complet autorisé, pas seulement les colonnes visibles.

Table toolbar unique, tri/filtre d’en-tête/recherche, 0/1/2+ actions, listes 2 + N, statuts compacts. Périmètre transverse seulement ; pas de gros bloc filtres redondant. Fullscreen réutilise dataset/état et agrandit le corps réel.

## Services à réutiliser

Core LOT1 : TenantContext/TenantService, AuthorizationService, EntitlementService, MembershipService, IdentityService, ResourceService, SubscriptionService, PlanService, SeatService, AuditService, PrivacyService.
Registries : Status/Permission/Scope/Module/Navigation/Help/KPI/Action ; DateFormatter/MoneyFormatter.
LOT6A : BusinessCalendar calcul pur, KpiRegistry seedé, Icon/ColorRegistry, BusinessNavigationRegistry, SearchContract, NumberingService interface. Pas de nouveau service parallèle de droits.

## Scopes, plans et disponibilité

Source serveur p6one_authorize(tenant,module,READ) pour les sept modules métier. Le client ne choisit pas son plan et ne calcule pas ses droits. Founder en contexte tenant suit l’affichage tenant ; Founder plateforme voit global. Requête étrangère rejetée avant la lecture métier. Simulation de rôle ne peut qu’intersecter les modules réellement autorisés. Les routes/RLS restent autoritaires.

Navigation proposée : Accueil, Pilotage, Commerce, Projets, Ressources, Qualité, Finance, Documents, P6ONE AI ; Admin/Aide/Profil secondaires. Peu de liens principaux, sous-modules locaux. Les anciens sous-liens restent accessibles pendant LOT6A ; LOT6B–E livreront les consolidations sans casser les URLs. P6ONE AI n’est pas un bouton mort : entrée exécutable absente tant que LOT11 n’est pas disponible.

## IA contextuelle — contrat LOT11

Contexte signé/résolu serveur : tenant, module, objectId, scope, snapshot/version, données autorisées et citation des sources. Action proposée supervisée, confirmation + autorisation/audit à l’exécution. Solo exécution DENY ; Pro essentielle prévue, Business avancée prévue, Enterprise contractuel. Pas de provider, d’agent, d’analyse réelle ni de consommation factice en LOT6A.

## Fondations observables

Golden Founder restauré : /platform → Catalogue Golden → /internal/p6-golden, y compris runtime production local, mais garde Auth + platform_superadmins serveur. Registres KPI/objets/primitives/glossaire consultables et export CSV réel, recherche locale réelle, Pareto explicitement pédagogique local.

## Découpage suivant

LOT6B Commerce + Projets ; LOT6C Ressources/RH + Compétences + Qualité ; LOT6D Finance + Documents + Pilotage ; LOT6E unification/Golden/cross-links ; LOT7 E2E métier réel. Aucun de ces lots démarré.

