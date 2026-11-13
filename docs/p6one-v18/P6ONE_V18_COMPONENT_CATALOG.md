# P6ONE SaaS V18 — Shared component catalog — LOT6B continuation

## Composants actuels — 2026-10-04

- P6ProcessCenter / P6ProcessEditor / P6ProcessFlow / P6RaciMatrix : registry standard, adaptation/versions tenant, contenu éditable et validation serveur, SVG auto-layout/zoom/pan/fit/export, retour catalogue, capabilities serveur et lien métier fini.
- processLayout : wrap et géométrie cercle/rectangle/losange, couloirs de retours distincts ; preuve bounding-box sur six processus.
- P6CostingSheet / P6OrderSheet : éditeurs réels Golden, centimes/quantités exacts, version/publication, politique de marge et rapprochement offre/commande. Les paragraphes historiques « reste à implémenter » plus bas ne décrivent plus ces composants.
- P6DeliveryControls : politique de producteur/contrôles, transmission constatée et décision client canonique ; aucune signature/email simulés. Actions uniquement selon les capacités reçues du serveur.
- ProjectWbsBoard / ProjectGanttBoard / ProjectPertBoard : hiérarchie et réseau canoniques, erreurs explicites, critical path/float calculés, plein écran utile sans double-count des parents.
- Choroplèthe Commerce : contours officiels13régions/attribution, localisation explicite ; S-Curve Project : périodes canoniques planned/actual/forecast, pas de série future actual inventée.

Browser Process/Planning/Map/Delivery acquis localement ; nouveau drawer décision client et clôture en recette. LOT6B reste IN_PROGRESS ; aucune propagation distante.

Delta chiffrage serveur courant : costing_versions + commandes CREATE/PUBLISH dans le candidat unique, calculs centimes13types/policy35-25/version et audit localPG17.6 ; pas de nouveau composant métier simulé. Lecture détaillée et éditeur Golden17colonnes restent à implémenter ; calculs purs costing.ts conservés.468tests/build/TSC/ESLint PASS ; candidat1D321B…916A3 non activé DEV.

## LOT6B — delta courant réellement présent

| Primitive/source | Réutilisation et limite |
|---|---|
| P6ProcessFlow + ProcessCatalog | Six définitions ; Golden Founder et workspace Commerce/Projet en disclosure. Synoptique, pas moteur d’exécution |
| DocumentTemplateRegistry |35 contrats enrichis ; formats/actions contractuels non activés |
| P6GateReview | Synthèse avant GoldenTable4colonnes ; résultats OK/KO/N/A, commentaire sans KO implicite, P6TableToolbar, export/copie/fullscreen |
| P6Formula + FormulaRegistry | GateScore, GrossMargin, Markup ; fraction/unité partagées |
| costing.ts | Calculs purs exacts :13 types, centimes, ventilation, marge, comparaison et snapshot détaché. Aucun éditeur persisté |
| ImportTemplateRegistry |12 modèles V1 et schémas communs ; classeur DRAFT téléchargeable |
| importReader.ts + P6ImportPreview | CSV/XLSX, limites de taille/ZIP/lignes, hash source, mapping, validation, annulation ; Golden Founder uniquement, aucun POST/import serveur |
| addressProvider.ts | Provider selon pays explicite ; FR réutilise la source existante, autres pays/manual et panne sans faux résultat |

Browser delta : Commerce/Projet, ouverture/fermeture clavier, quatre tailles et deux thèmes PASS. Golden Founder : N/A critique/obligatoire neutre, KO critique bloquant, hauteur fullscreen sans limite standard et bouton sortie PASS. Escape synthétique ne sort pas du fullscreen natif : ne pas convertir ce résultat en nouveau PASS humain ; preuve native LOT2 acquise inchangée. Upload Chrome bloqué par permission extension, non élargie ; lecture réelle des 12 modèles testée hors UI.

## LOT6B — primitives effectivement réutilisées dans le delta

- P6ViewSwitcher : same-data uniquement, sélection compacte desktop et native select mobile ; aucune vue non implémentée.
- P6LocalSectionSelect : fonctions locales / groupes explicites, pas de rangées concurrentes de pills.
- BusinessLocalNav : six fonctions Commerce/Projets, accès depuis allowedModules serveur, select sous1280px. Headbar sans double navigation contextuelle.
- PageTutorial compact : bouton Aide → P6Drawer, contenu riche conservé, Escape/focus/restauration Golden.
- P6CommerceCockpit / CommercialForecastPage : métriques canoniques, charts ProjectChartPanel existant, recherche/tri/export/fullscreen Golden. Pas de données marketing ou probabilités déduites artificiellement.
- P6OrganizationContactForm : P6BusinessForm dirty/valid, champs réellement canoniques, motif obligatoire, lien UUID explicite et recherche postale France préservée. Commandes réelles et relecture, UI d’écriture masquée avant activation.
- P6CommercialDocuments : table, formulaire canonique, revue et accord client référencé ; commande idempotente et refetch, aucune signature/envoi fictif.
- P6GateDecision : checklist enregistrée, motif/audit, override visible seulement si allowWaiver, validation client + serveur. Ce composant n’accorde aucune permission.
- CommerceEntityPage capitalise GoldenTable/Pagination/Toolbar plutôt qu’un renderer concurrent ; source legacy encore à adapter, donc pas de PASS métier global.

## LOT6B — composants en cours d’intégration

- Sidebar/AppShell/Topbar : shell compact réellement utilisé, nav locale BusinessLocalNav, secondaire séparée, breadcrumbs et liens contextuels partagés.
- BusinessNavigationRegistry + localNavigationForPath : destinations existantes, ordre canonique, résolution des routes historiques AVV/commandes/RH et priorité au chemin le plus spécifique. Ce registre ne donne aucun droit.
- P6ModuleDenied : refus serveur attendu, aucun workspace ni lecture métier monté. API business vérifie aussi tenant et module avant RPC ; permissions/scopes de mutation restent contrôlés en DB.
- P6Formula/P6BusinessCatalogue : fractions explicatives, signification/formule/définition du glossaire A→Z en gras.
- P6BusinessForm/P6BusinessWorkspace/P6GateReview : formulaires dirty/valid, commandes idempotentes, checklists versionnées et décisions contrôlées. Les RPC sont encore candidates ; aucune mutation distante UI prétendue prouvée.
- P6GateReview utilise inspectGateDraft pour afficher un état vide ou une erreur FR sans transformer un template absent/invalide en GO. Body limité uniquement en standard ; fullscreen flex utilise le viewport, toolbar/score restent accessibles. Exemple AVV et checklist absente dans Golden Founder : état local explicitement sans enregistrement backend. Chrome manuel KO critique/fullscreen/Escape PASS.
- P6SemanticBadge : états métier centralisés ; P6DataTable/P6ActionMenu/P6TableToolbar/P6FullscreenSurface réutilisés, pas de renderer table local concurrent.

Restent à finir dans LOT6B : sélecteurs longs entièrement paginés, workflow d’acceptation client/preuves, configuration gates/livraison UI, surfaces commerciales canoniques historiques, graphiques métier/metrics Project et export Project360. Une structure CONTRACT_ONLY n’est pas une livraison fonctionnelle.

## État actuel — LOT5 activé et accepté — 2026-10-03

P6ONE_SAAS_V18_LOT5 = PASS (fondation). GO humain reçu ; candidat exact B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2 appliqué seul à eqoddpmvxxfykumnvill le 2026-10-02T22:21:54Z UTC. Backup privé courant/restore141tables/PG17.6/replay264cellules/refus réapplication/rollback exact PASS. Installation : 8tables,14fonctions privées,3RPC INVOKER,9triggers,12policies restrictives. Invariants Auth/Profile/MFA/registry/memberships/subscriptions/invitations/Storage/ACL pré-post intacts.

Recette LIVE : RPC8profils/anon,6directions cross-tenant/read/write/UUID/Qualité RPC DENY ; catalogue8versions/33features et secondread ; ChromeA/B/C3/3/F5/Golden/quatre tailles lightdark ; Founder réel plateforme3tenants et chacun en scope tenant sans voisin, MFA existant conservé. 170/170 tests impactés, TSC, ESLint ciblé, build, diff PASS. Aucun abonnement ni contrat/garantie QA attribué : A/B/C restent v2/399-249-149annuel/utilisés5-4-1/réservés0. Tests positifs du lifecycle et des mutations : PG17.6 LOCAL, pas de mutation commerciale positive distante. Education DRAFT et IA PLANNED/non exécutée ; Stripe/Resend/Vercel/LOT6 non commencés. Détails et limites : [activation LOT5](P6ONE_V18_LOT5_ACTIVATION.md). Les blocs pré-GO ci-dessous sont désormais historiques, pas l'état d'activation.


## LOT5 — décisions finales ACTUELLES — 2026-10-02

Ce bloc remplace les décisions commerciales LOT5 antérieures. Garantie **12 mois**, Education **7,99 € TTC de travail**, licences contractuelles distinctes des limites techniques. Anciennes valeurs 24 mois / 8,99 € et SHA C42CCE4F… / 79D709… OBSOLÈTES : ne pas appliquer.

Candidat final unique : `candidates/P6ONE_V18_LOT5_SUBSCRIPTION_CANDIDATE.sql`.
SHA-256 : `B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2`.
Rollback : `candidates/P6ONE_V18_LOT5_ROLLBACK.sql`, SHA `586F4BEE183D079114D452FA509D0A2B7ABDABACBD6E45D376A19D6C114CA6A7`.
LOT0–4 PASS conservés ; LOT5 IN_PROGRESS pré-GO. Aucun SQL LOT5 distant, aucun LOT6.

CommercialCatalogue : cartes/prix/unité/cycles + matrice33features issues exact SQL ; catalogue PREPARED explicite. CurrentSubscription : version/cycle, garanties et licence rows strictement bornées, pas calcul achat depuis technique. P6BillingCycleToggle, P6OverflowList et P6DataTable réutilisés, pas variantes module. FeatureGate : décision backend live ; compatibilité pré-GO réservée au v1/2 réellement souscrit, erreurs live fail-closed. AI server contract : aiExecutionCore / aiCostControl / economics, aucun provider actif. Politique detailed dans AI_COST_POLICY, Subscription et Pricing Models.

## Historique conservé — les anciennes décisions LOT5 ci-dessous ne font plus foi

## Consolidation commerciale finale — 2026-10-02 (fait foi)

CommercialCatalogue : projection publique de p6one_commercial.catalogue(), quatre cartes et matrice générée des entitlements, mode PREPARED/LIVE explicite. Réutilise P6BillingCycleToggle, P6OverflowList, P6Button/P6Drawer, P6DataTable et toolbar/fullscreen Golden sans variante locale concurrente. prepared-catalogue.json est un artefact public généré du replay SQL et lié à son SHA ; aucun tenant, compte ou secret. featureCell/aiTier ne sont pas une autorisation utilisateur : les allocations viennent du DB read-model, l’exécution exige disponibilité + entitlement et IAM serveur.

Candidat unique révisé : C42CCE4F7003FFB9DBDA53E4E2850BC67ADC9BA399FCE8676FFA1ECF16597995. Ancien SHA 79D709... obsolète, NE PAS appliquer. Gate : P6ONE_V18_LOT5_GATE.md. Aucun SQL LOT5 distant ; LOT6 non démarré.

## Historique pré-consolidation conservé

## Primitives ajoutées

- P6SearchableSelect : {value,label,group?,keywords?}, choix canonique contrôlé, recherche, groupes, clavier, drawer Golden/Escape/focus. Indépendant des données timezone ; réutilisable pour pays, clients, projets, ressources et longs catalogues.
- timezones/timezoneCountries : catalogue IANA international et métadonnées pays uniquement pour labels/recherche ; option historique valide conservée ; calcul memoized par Profile. Aucun nouveau stockage.
- P6BillingCycleToggle : monthly/annual, état annoncé, flèches/Home/End et même style clair/sombre.

Réutilisation : Profile Préférences et harness /internal/p6-golden pour large select ; Admin Plans/Abonnements pour toggle, prix versionnés réels et P6OverflowList. P6DataTable/P6TableToolbar, action 0/1/2+, filtres header, export/copy/fullscreen restent inchangés. Pas de refonte Admin/Profile.

## LOT4 activé 2026-10-02

ProfileWorkspace cinq onglets et composants Golden existants désormais raccordés au save SELF actif. Préférences fr/en/es, clair/sombre/système, trois formats date et IANA persistantes, confirmées après F5 A/B/C. ProfileAvatarEditor existant validé upload/removal ORION synthétique. Toolbar centralisée, Action 0/1/2+, overflow 2 +N et motif requis inchangés ; pas de variante locale nouvelle. Sessions SELF read-only actives. Notifications sans moteur non simulées.

## Consolidation Golden finale pré-GO LOT4 — 2026-10-02

- P6OverflowList : générique {id,label}, deux valeurs/+N ; liste exhaustive seule, arrêt de propagation vers la ligne, drawer commun/Escape/focus restore. P6Domains devient seulement l'adaptateur métier Modules ; utilisable pour rôles/scopes/tags/compétences/etc.
- P6TableToolbar + P6DataTable : count/export/copy/fullscreen centralisés, exportConfig ou handler réel, ViewToggle uniquement avec renderCard réel. Les tables Profile ajoutent un contrat d'export du dataset SELF, pas une toolbar locale.
- GoldenTabs/P6Tabs : wrap opt-in partagé ; Profile cinq onglets sans horizontal scroll, sans changer les tables Projects/Admin existantes.
- ProfileAvatarEditor : workflow Remplacer/Supprimer si photo/Annuler, route avatar existante ; aucune nouvelle infrastructure Storage.
- ProfilePreferences : validation enums et IANA, persistance descriptif Auth via même RPC SELF et audit, synchro thème via AuthContext ; notifications non disponibles clairement indiquées.
- Harness /internal/p6-golden : action unique/multiple, liste +N, toolbar complète, obligatoire *, tabs wrap, styles light/dark ; reste DEV Founder uniquement.

## Compléments LOT3/LOT4 — 2026-10-01

- P6ReasonField : label requis visible, textarea accessible, aide audit ; validAuditReason partagé non blanc/borné.
- P6ActionMenu : zéro action absente, une directe Golden, deux ou plus menu ; option générique ActionMenu conservée pour ne pas changer Projects implicitement.
- P6Domains : maximum deux labels métier puis +N, drawer exhaustif clavier/Escape et restauration focus.
- ProfileWorkspace : huit sections, primitives Golden, header filters pour tables, aide contextuelle, données SELF, capacités non activées en lecture seule. /profile global via avatar, alias tenant /profil redirigé.
- GoldenTable : clavier de cellule n'absorbe plus Escape/Tab des portails, évitant de bloquer les dialogs.

## LOT3 — composants Admin finalisés (2026-10-01)

- `AdminWorkspace` : shell unique platform/tenant, navigation et aide contextuelles, KPI et tableaux bornés.
- `AdminUserProductActions` : orchestre les modales métier mais rend une seule entrée `P6ActionMenu` Golden par utilisateur. Le menu est clavier/Escape, ne contient que des handlers réels et disparaît lorsqu’aucune action n’est disponible.
- `AdminIdentityActions` : comparaison et rattachement/détachement manuel tenant-scoped, e-mail exact, confirmation explicite.
- `AdminInvitationCreateAction` / `AdminInvitationRowActions` : préparation READY_TO_SEND, annulation et message SMTP non configuré sans faux succès.
- `AdminPrivacyRowActions` : annulation auditable d’une demande soumise, sans effacement automatique.
- `P6DataTable` : filtres d’en-tête, tri, recherche, export, copie, fullscreen et pagination ; Actions non sticky par défaut.
- `adminDisplay` : masque enums techniques, mappe AAL en libellés métier et affiche les montants à deux décimales.

## LOT3 recette produit — composants courants (2026-10-01)

- AdminSubscriptionActions : P6Button/P6Modal, choix issus du catalogue réel actif ; uniquement Founder scope platform, confirmation dirty/valid, motif, commande change_plan existante, verified puis router.refresh.
- AdminWorkspace : une implantation partagée platform/tenant ; abonnements/plans/audit/sessions en libellés business, drawer allowlist, aide selon conséquences et scope. Security/Alerts distincts, Analytics sans métriques facturation inventées.
- adminPresentation : labels rôles/modules/plans/actions/états canoniques FR, MoneyFormatter/DateFormatter ; champs techniques non rendus via JSON arbitraire.
- P6DataTable inchangé : toolbar Golden, en-têtes sort/filter, recherche, export/copy/fullscreen. Contrôle réel Plan sort/filter et recherche ASTERIA ; Actions static, header dark rgb30/41/59, border rgb51/65/85. Aucun bloc filtres redondant.

Les futurs drawers profil/modules/grant/invitation/rattachement/privacy restent à raccorder après activation ; ne pas confondre le candidat SQL avec des composants produit livrés.

## LOT3 activation — état courant 2026-10-01

AdminRoute/AdminWorkspace/read-model partagés utilisent désormais les RPC people/sessions activées : plateforme global, tenant strict avant requête. Aucune nouvelle primitive ni variante UI. Golden/fullscreen/filtre colonne/navigation conservés sans modification produit ; libellé Founder people En attente identifié comme défaut de projection SQL, à traiter séparément. Installation noyau PASS, produit LOT3 incomplet ; détails dans P6ONE_V18_LOT3_CUTOVER_RESULT.md. LOT4 non démarré. Les checkpoints suivants décrivent l'état antérieur.

## Scope fix — 2026-10-01

readAdminSection = façade server-only + autorisation ; readAdminModel = moteur injecté testable, scope obligatoire et prédicats avant requêtes. assertTenantProjection rejette réponse étrangère/nested membership avant frontière RSC. AdminWorkspace reçoit contexte/model bornés, jamais « Founder donc global ». Overview réutilise P6DataTable et KPI Golden avec champs propres au scope ; racine et aliases partagent AdminRoute.

## LOT3 — composants ajoutés/consolidés (2026-10-01)

| Composant / contrat | Usage partagé |
| --- | --- |
| AdminContext / getAdminContext | Autorité serveur et scope explicites, cache par requête |
| AdminRoute / AdminWorkspace | Mêmes surfaces pour Platform/Tenant ; sections filtrées par scope |
| AdminAccessDenied / adminDenial | Refus serveur canonique avant lecture, message FR et retour fonctionnel ; indisponibilité source non convertie en autorisation/refus silencieux |
| P6ColumnFilter / columnFilters | Filtres en header typés, clavier/Escape, bornes invalides refusées |
| P6DataTable / GoldenTable | Tri contrôlé global avant pagination, cycle reset opt-in ; Project legacy conserve le comportement par défaut |
| AdminMembershipActions | Confirmation cible/motif, rôle/suspension/réactivation ; absent avant disponibilité RPC |
| parseAdminCommand / handleAdminCommand | Deux routes, un seul moteur JWT-bound, allowlist, Origin/Host, DB audit puis seconde lecture |
| readAdminSection | Sélections ciblées, scope tenant serveur, lots50 ; personnes paginées dans Auth avant agrégation |

Les composants p6 existants et les assets officiels LOT2 restent inchangés. Ce catalogue ne vaut pas acceptation des workflows non recettés après GO.

Validation finale noyau : LOT3 27/27, total297/297, typecheck/lint/build exit0 ; matrice navigateur six rôles sans erreur client. Projections people/sessions et confirmation mutations non activées DEV. Les filtres opèrent sur les lignes du lot chargé50, limite explicite ; pas une recherche exhaustive globale.


## Validation finale des primitives — 2026-10-01

- `p6.css` expose également `--p6-table-text` et `--p6-table-header-text` clair/sombre. Le raccordement explicite des tables existantes par `data-p6-table-theme` ne remplace pas leur moteur métier.
- `HrDirectory` : seul opt-in de thème, actions/données/workflows inchangés ; captures finales `restart-final/rh-table-light.png` et `rh-table-dark.png`.
- `P6FullscreenSurface`/hook : même surface/dataset, Escape natif/fallback synchronisé avec l'état DOM ; bouton « Agrandir » restauré. Preuve `restart-final/fullscreen-escape-proof.json` et capture.
- Tests LOT2 26/26, Golden 6/6, historiques 231/231 ; TypeScript PASS ; ESLint ciblé sans erreur (deux avertissements RH préexistants).

## Primitives data display finales

- P6TableToolbar : GoldenControlRow validé Projects, résumé/contrôles/actions responsive.
- P6ViewToggle : alias direct GoldenViewSwitch, mêmes styles et navigation clavier.
- P6IconButton : Golden 36px, aria-label + tooltip ; copie/fullscreen Projects réutilisés.
- P6Pagination : résultats, page x/y, précédent/suivant et motifs disabled.
- P6FullscreenSurface / useP6FullscreenSurface : même DOM/dataset, natif + fallback viewport, Escape, resize/redraw et restauration overflow ; hook également consommé par ProjectVisualActions.
- P6DataTable : GoldenTable, recherche/tri/densité/pagination, première colonne configurable, Actions non sticky par défaut, export DataExportMenu réel optionnel et vues optionnelles.
- Le harness Founder DEV démontre les trois états vides, dont organisation vide UI locale explicitement signalée, sans mutation métier.

## Ajouts Final Closure

- `P6ScopeFilterPanel` : champs contrôlés `scope` / `filters`, options du contexte autorisé, compteur, reset, responsive et labels natifs. Aucun moteur d’autorisation local ni badge-filtre.
- `LoginPage` : formulaire POST, email/current-password, erreur FR/loading ; factor TOTP vérifié, code one-time-code ; contrôle AAL avant navigation, complété par proxy serveur.
- `AuthBrandFrame` : logo centré 120/144/192px, wordmark transparent officiel dérivé ; originals immuables et wallpaper visible autour du logo.
- `MfaChallengeForm` : TOTP uniquement, label/instructions/erreur ARIA, one-time-code, POST et submit réel ; aide perte de facteur sans mutation. Login/proxy contrôlent AAL avant destination. Aucun bypass ni enrollment caché.
- `BrandMark` : chemins light/dark explicites ; wordmark transparent, symbole officiel intact ; object-contain sans déformation.
- `P6GoldenHarness` : aperçu des cinq teintes KPI (quatre cartes), contrat handler/navigation/dead/empty ActionMenu, périmètre/filtres contrôlés, table standard/fullscreen, drawers/aide/tabs réels. DEV Founder-only, aucune navigation produit normale.

| P6 composant | Source canonique / contrat |
|---|---|
| P6PageHeader / P6KpiCard | GoldenHeader / GoldenKpi ; maximum quatre KPI |
| P6DataTable | GoldenTable ; tri avant pagination ; filtres/recherche ; densité ; fullscreen ProjectVisualActions |
| P6StatusBadge | StatusRegistry ; label FR et couleur unique |
| P6ActionMenu | ActionMenu ; seules les actions exécutables |
| P6Button | classes Golden ; variants sémantiques ; loading/disabled reason |
| P6FilterBar | GoldenFilterBlock ; slots filtres réels et reset |
| P6Drawer / P6Modal | GoldenDrawer / Modal ; portail, focus trap, Escape, focus retour |
| P6Form | dirty AND valid AND not submitting ; erreur et succès explicites |
| P6Help | HelpRegistry ; cinq questions, drawer partagé |
| P6EmptyState / P6Loading | absence/chargement explicites sans fake business data |
| P6Tabs | GoldenTabs ; ARIA, roving tabindex et navigation clavier |
| P6TenantSwitcher / P6TenantLink | API contexte sécurisée ; purge cache avant toute navigation de contexte |

Surfaces : plateforme Founder et shell de toutes les routes tenant ; catalogue interne DEV-only sans données métier ; login premium et composants historiques Golden préservés. La validation du catalogue ne remplace pas les preuves des pages métier et des sessions non-Founder.

## LOT6A — nouveaux contrats / primitives

- P6BusinessBadge / P6SemanticBadge : semantics et labels métier uniques, valeur inconnue explicite.
- P6BusinessIcon : adaptateur Lucide du registre métier sans importer React dans les formules.
- P6BusinessCatalogue : KPI, primitives, objets, glossaire recherchables/exportables ; Pareto pédagogique local.
- src/lib/business/{semantics,calendar,metrics,kpis,planning,architecture,navigation,contracts}.ts : palette, calendrier, calculs purs, 35 KPI, CPM/PERT, 70 bindings, 32 shapes/props, navigation autorisée et lifecycle contracts.
- GoldenColumn.headerClassName : hook explicite optionnel pour colonnes offres, pas nouveau tableau divergent.
- HelpRegistry seedé sept modules, GlossaryRegistry42 entrées ; métadonnées FR/EN/ES.
- Complexes CONTRACT_ONLY / REUSE détaillés dans GOLDEN_BUSINESS_COMPONENTS ; aucun nouveau Gantt/choropleth/agent/ledger prétendu livré.

Golden UI LOT2 et ProfileLOT4 inchangés fonctionnellement ; nouveaux callers consomment les mêmes primitives.

Acceptation LOT6A : Golden Founder réel, glossaire 42 termes exporté et fullscreen sombre ; comparaison des quatre offres, +N, recherche, export et quatre tailles clair/sombre prouvés. Contrats complexes acceptés comme fondations, pas comme livraison de nouveaux moteurs. Capture de référence : `evidence/lot6a/browser/matrix-dark-fullscreen.png`.
