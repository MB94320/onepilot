# P6ONE SaaS V18 — Acceptance Matrix — LOT6B IN_PROGRESS

## Checkpoint prioritaire — 2026-10-04, preuves locales actuelles

Les sections précédentes conservées plus bas sont historiques. Un PASS local ne vaut jamais activation distante ni acceptation globale de LOT6B.

| Critère | Preuve actuelle |
|---|---|
| PROCESS_CENTER / PROCESS_EDITABLE / VERSIONING / STANDARD_TENANT_SPLIT | PASS local : ADAPT/SAVE/PUBLISH/VERSION, publié immutable et voisin DENY ; browser-process-edit/results.json |
| P6_PROCESS_FLOW / VISIO_LIKE / COLLISION_FREE / RETURN_TO_CATALOG | PASS sur six références : mesures réelles SVG, zoom/pan/reset/fit, fullscreen et catalogue conservé ; browser-process-geometry/results.json |
| RACI_COLORS / RACI_EDITABLE / DARK_SELECTED_STATE | PASS local : responsabilités validées serveur, édition persistée, R vert/A indigo/C ambre/I bleu et sélection sombre distincte |
| PROCESS_BUSINESS_LINK | PASS : liste finie, tenant actif, permissions module, SAVE → DB/audit/F5, lien planning réel ; aucune URL arbitraire |
| WBS_REAL / GANTT_REAL / PERT_REAL / CRITICAL_PATH_REAL | PASS sur projet industriel synthétique lié : hiérarchie canonique, cinq activités/liaisons, sept jours ouvrés, quatre activités critiques ; browser-project-planning/results.json |
| S_CURVE_REAL / COMMERCE_CHOROPLETH | PASS sur données canoniques locales : périodes planned/actual/forecast, contours officiels et provenance ; browser-map-curve/results.json |
| PROJECT_LAUNCH / DESIGN / READY / DELIVERY_CONTROLS / SEND | PASS local UI → DB/audit/seconde lecture/F5 ; SELF producteur et CROSS indépendant, preuve de réception QA locale, aucun envoi externe |
| CLIENT_DECISION / CLOSURE | PASS local UI/DB/audit/seconde lecture/F5 ; Closure GO16eb3024, reçu fichier7d6667…7ec6 ; Member/UUID voisin/réécriture/CSRF DENY ; détail4tailles×2thèmes/Escape. Aucun accord externe ou paiement simulé |
| OFFER_COSTING_TABLE / MARGIN_POLICY / ORDER_LINES / VARIANCE | PASS local limité aux recettes costing-ui et order-ui : centimes/version/publication/audit/F5, comparaison MATCH et écart critique. Génération documentaire et parcours commercial complet restent à fermer |
| IMPORT_CONFIRMED / TRACEABILITY | PASS local CSV/XLSX : fichier original/hash/version/mapping/lignes source/batch/objets/audit/F5, pas de PDF-extraction promise |
| TESTS / TYPECHECK / ESLINT / BUILD / DIFF | session25802 exit0 ; build produit45337 exit0 ; dernier renfort SQL : contrats client 2/2 et PG17.6 bg PASS |
| PG17_6 / ROLLBACK / REAPPLY / CONCURRENCY | bg : empreinte avant=après b0a22948e55ff61e39588808c4aa4bcd ; concurrence client PASS SHA DB6DBE…20A3 ; concurrence Process C920 PASS, logique Process inchangée depuis |
| LOT6B GLOBAL | IN_PROGRESS : génération/PFT et parcours commercial complet, adaptateurs/visualisations métiers restants et acceptation exhaustive à poursuivre. Aucun GO demandé |

REMOTE_MUTATION=NONE. Candidat intermédiaire DB6DBE9EA6026820E9A6C0EDC1E85504D01B2A10A5589772C42D8EADBA6F20A3. NEXT=CONTINUE LOT6B ; LOT6C non démarré.

## Delta final du checkpoint — persistence chiffrage locale

Backend local version/publication/read-model/audit/immutabilité/cents/policy PASS ;12créations concurrentes +8retries/idempotence/audit12/staleDENY PASS. Tests468/468,TypeScript/ESLint/build PASS. PG17.6 z replay/rollback exact/reapply PASS ;1D321B…916A3 intermédiaire non autorisable.

OFFER_COSTING_TABLE et MARGIN_GOVERNANCE restent IN_PROGRESS : éditeur17colonnes, snapshot économique décision et enforcement GO/fraîcheur non terminés. ORDER_LINE_MODEL/QUOTE_ORDER_VARIANCE/import serveur/génération et profondeur métier restent ouverts. LOT6B=IN_PROGRESS,NEXT=CONTINUE LOT6B,REMOTE=NONE ;LOT6C absent. Les comptes466/F4A7/x ci-dessous sont le checkpoint précédent.

## LOT6B — checkpoint courant processus / chiffrage / import

PASS limité à la preuve indiquée : une définition/calcul pur/replay local n’est pas une mutation métier distante acceptée.

| Critère | État et preuve |
|---|---|
| PROCESS_CATALOG / DOCUMENT_CATALOG / PROCESS_FLOW_GOLDEN | PASS six définitions/35contrats ; shared flow Commerce/Projet4tailles×2thèmes/clavier/F5 |
| COMMERCE_PROCESS / AVV_PROCESS / PROJECT_PROCESS / DELIVERABLE_PROCESS | Définitions PASS ; exécution complète IN_PROGRESS |
| TECHNICAL_SHEET / OFFER_COSTING_TABLE / MARGIN_GOVERNANCE | IN_PROGRESS ; schéma17colonnes/calcul pur présents, pas éditeur/lignes/version/décision persistée |
| COST_BREAKDOWN / SALES_BREAKDOWN / GROSS_MARGIN / MARGIN_THRESHOLDS | PASS moteur pur centimes13types/35-25 ; pas policy serveur/audit livrés |
| ORDER_LINE_MODEL / QUOTE_ORDER_VARIANCE | IN_PROGRESS ; préparation Excel ne vaut pas modèle/comparaison canonique bloquante |
| P6ONE_EXCEL_TEMPLATES | PASS classeur réel Instructions+12feuilles DRAFT,formules/render/lecture12schémas,hash5F4E9A…818F |
| EXCEL_IMPORT_PREVIEW / COLUMN_MAPPING / IMPORT_VALIDATION | PASS moteurs/lecteur réel + UI locale présente ; upload/mapping navigateur complet non prouvé (permission extension non élargie) |
| IMPORT_TRACEABILITY / GENERIC_DOCUMENT_IMPORT_CONTRACT | Hash/ligne-source/contrat PASS ; confirm/write/audit batch,PDF/extraction/génération IN_PROGRESS |
| CHECKLIST_TABLE_UX / NA_EXCLUDED_FROM_SCORE / WEIGHT_RENORMALIZATION / GATE_SUMMARY_FIRST | PASS tests JS/SQL/Chrome ; N/A obligatoire/critique neutre,100% hors N/A,KO critique bloque,commentaire sans KO implicite |
| FORMULA_VISUAL_CONSISTENCY / PARETO_AXES | PASS fraction partagée, axes€/% distincts ; preuves charts delta acquises conservées |
| GRAPH_GOLDEN / COMMERCE_ANALYTICS_DEPTH | Cockpit/Prévisions contrôlés PASS ; pas PASS tous graphiques Projet/choroplèthe/exports métier |
| POSTCODE_ASSIST | PASS provider pays explicite/tests et fallback manuel ; recette adresse internationale exhaustive non revendiquée |
| COMMERCE_NAMING | PASS nouvelles surfaces Offres & devis/Nouvelle commande ; backend compatible |
| PAGE_ANATOMY_CONSISTENCY / TABLE_ACTIONS | Delta partagé acquis conservé ; pas acceptation exhaustive pages legacy restantes |
| TESTS / TYPECHECK / ESLINT_TARGETED / BUILD / GIT_DIFF_CHECK | PASS466/466,0skip/0todo,exits0 ; dernier reader/preview/process inclus |
| PG17_6_REPLAY / ROLLBACK / REAPPLY_GUARD | PASS clone x, relationnel/schema/ACL/RLS/functions/3séquences ; empreinte a03af63c1109e1404360cbfbcf0e9d85 identique |
| SQL final / remote / prochain lot | F4A736…4944A INTERMÉDIAIRE NON AUTORISABLE ; NONE ; LOT6C non démarré |

P6ONE_SAAS_V18_LOT6B=IN_PROGRESS ; NEXT=CONTINUE LOT6B : persistence/version chiffrage/snapshot décision,order variance,import serveur/audit et profondeur métier avant gate UNIQUE.

Les counts/PID/SHA/limitations des checkpoints ci-dessous sont historiques.

## LOT6B — checkpoint delta, 2026-10-03 — IN_PROGRESS

| Critère | Preuve / verdict actuel |
|---|---|
| COMMERCE_NAV_SIMPLIFIED / PROJECT_NAV_SIMPLIFIED / NO_NAV_BUTTON_OVERLOAD | PASS delta Chrome ; six fonctions et disclosure progressive, aucune route valide supprimée |
| TIERS_UI_RENAMED / ORGANISATIONS_CONTACTS | PASS lecture canonique et intitulé principal ; CRUD local PG17.6 PASS, recette UI mutations post-GO non acquise |
| COCKPIT_SYNTHESIS_ANALYSIS_ALERTS / CONTEXTUAL_VIEW_SWITCHER / FILTER_DENSITY / HELP_NON_INTRUSIVE | PASS Chrome A/B/C et aide réelle, Escape |
| COMMERCE_REAL_DATA / TABLES / CARDS / CHARTS / PARETO | PASS pour Cockpit/Organisations/Prévisions testés ; ne pas étendre aux pages legacy restantes |
| COMMERCE_KANBAN / CHOROPLETH | IN_PROGRESS canonicalité ; map/kanban legacy préservés ne valent pas acceptation canonique finale |
| PROJECT_REAL_DATA / TABLES / CARDS | Lecture existante conservée et delta navigation PASS ; profondeur WBS/Gantt/PERT/critical path/S-curve avec tâches réelles restant à démontrer |
| AVV_TO_PROJECT / NUMBERING / FORM_MUTATIONS | PASS LOCAL PG17.6 idempotence, accord explicite, snapshot coûts/prix/marge ; preuve UI→DB distante non acquise avant GO |
| F5 / CHROME_VISUAL_ACCEPTANCE | PASS lecture delta, ASTERIA8routes×4tailles×2thèmes, NEXA/ORION périmètre autorisé ; pas PASS mutationF5 |
| Tests / TS / ESLint |345/345 PASS,0skip ; exit0 TS/ESLint ciblé |
| Replay / rollback / reapply | PASS PG17.6 clone20261003s ; relations/schema/ACL/RLS/functions et trois séquences contrôlés |
| Build / diff | Finalisation en cours ; ne pas extrapoler les derniers acquis |
| Remote / gate / LOT6C | NONE / NON PRÊT / NON DÉMARRÉ |

## LOT6B — ajout shell, checkpoint local

| Critère ajouté | Verdict | Preuve |
|---|---|---|
| SIDEBAR_VISIBLE_IMPLEMENTATION | PASS | ordre neuf modules, zone secondaire, destinations existantes, Chrome Founder/4 profils tenant |
| HEADBAR_VISIBLE_IMPLEMENTATION | PASS | commune, contexte, actions de navigation autorisées, recherche réelle de pages Ctrl/Cmd+K |
| BREADCRUMBS | PASS | Commerce/Cockpit, Commerce/Opportunités & AVV, Projets/Portefeuille, Projets/Création & revues, plateforme/Golden |
| ENTITLEMENT_AWARE_NAVIGATION | PASS | liste = réponses serveur ; ORION Commerce invisible et route/API refusées ; Golden route404 non-Founder |
| COLLAPSED_EXPANDED_NAV | PASS | wordmark/symbole officiels ; clic réduire/développer, menu mobile/Escape |
| SHELL_LIGHT_DARK | PASS | quatre comptes, captures deux thèmes ; Chrome Founder sombre/clair |
| SHELL_RESPONSIVE | PASS | 390×844, 768×1024, 1440×900, 1920×1080 ; aucun overflow document, mobile drawer accessible |

Les PASS ci-dessus concernent le shell visible, pas la livraison métier LOT6B complète. Tests323/323 et build/ESLint/typecheck ciblés verts après dernier delta ; preuves dans evidence/lot6b. Chrome manuel : checklist AVV locale critique KO, état vide, fullscreen body sans max-height et Escape PASS. Dernier smoke dark scrollbar/collapsed/mobile PASS. Candidat PG17.6 replay PASS, rollback relationnel PASS, séquences non vérifiées ; candidat final/gate NON PRÊT. Mutations UI métier à activer seulement après GO dédié ; aucun PASS fictif pour une surface « Service métier non activé ».

P6ONE_SAAS_V18_LOT6B = IN_PROGRESS. NEXT = CONTINUE LOT6B, sans LOT6C et sans réexécuter LOT0–6A.

## État actuel — LOT5 activé et accepté — 2026-10-03

P6ONE_SAAS_V18_LOT5 = PASS (fondation). GO humain reçu ; candidat exact B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2 appliqué seul à eqoddpmvxxfykumnvill le 2026-10-02T22:21:54Z UTC. Backup privé courant/restore141tables/PG17.6/replay264cellules/refus réapplication/rollback exact PASS. Installation : 8tables,14fonctions privées,3RPC INVOKER,9triggers,12policies restrictives. Invariants Auth/Profile/MFA/registry/memberships/subscriptions/invitations/Storage/ACL pré-post intacts.

Recette LIVE : RPC8profils/anon,6directions cross-tenant/read/write/UUID/Qualité RPC DENY ; catalogue8versions/33features et secondread ; ChromeA/B/C3/3/F5/Golden/quatre tailles lightdark ; Founder réel plateforme3tenants et chacun en scope tenant sans voisin, MFA existant conservé. 170/170 tests impactés, TSC, ESLint ciblé, build, diff PASS. Aucun abonnement ni contrat/garantie QA attribué : A/B/C restent v2/399-249-149annuel/utilisés5-4-1/réservés0. Tests positifs du lifecycle et des mutations : PG17.6 LOCAL, pas de mutation commerciale positive distante. Education DRAFT et IA PLANNED/non exécutée ; Stripe/Resend/Vercel/LOT6 non commencés. Détails et limites : [activation LOT5](P6ONE_V18_LOT5_ACTIVATION.md). Les blocs pré-GO ci-dessous sont désormais historiques, pas l'état d'activation.


## LOT5 — décisions finales ACTUELLES — 2026-10-02

Ce bloc remplace les décisions commerciales LOT5 antérieures. Garantie **12 mois**, Education **7,99 € TTC de travail**, licences contractuelles distinctes des limites techniques. Anciennes valeurs 24 mois / 8,99 € et SHA C42CCE4F… / 79D709… OBSOLÈTES : ne pas appliquer.

Candidat final unique : `candidates/P6ONE_V18_LOT5_SUBSCRIPTION_CANDIDATE.sql`.
SHA-256 : `B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2`.
Rollback : `candidates/P6ONE_V18_LOT5_ROLLBACK.sql`, SHA `586F4BEE183D079114D452FA509D0A2B7ABDABACBD6E45D376A19D6C114CA6A7`.
LOT0–4 PASS conservés ; LOT5 IN_PROGRESS pré-GO. Aucun SQL LOT5 distant, aucun LOT6.

Pré-GO local : 170/170 tests impactés PASS, TypeScript/ESLint/build/diff PASS ; PG17.6 clone p6one_v18_lot5_economics_20261002g, 264 cellules PASS, reapply refusé et rollback exact a711a246f329de2baa6870fb0c9d5bc5. Licence10/8/1/1 vs technique50, nouvelle offre sans contrat refusée même ancien chemin, qualité Pro essentielle/Business avancée (direct read/write et recalcul RPC) PASS. Chrome ORION/A/B 3/3 PASS : current first, compare, F5, legacy price, monthly/annual, Education, +N/drawer/Escape, search/export/copy/fullscreen, six routes foreign DENY. Quatre tailles390/768/1440/1920 clair/sombre sans overflow racine ; captures inspectées. Session réelle Founder catalogue et ORION vérifiés sans MFA rejoué. IA : tests du contrat serveur, aucune exécution provider/ledger durable livrée. Recette LIVE LOT5 non faite avant GO ; pas de PASS global LOT5 pré-GO.

## Historique conservé — les anciennes décisions LOT5 ci-dessous ne font plus foi

## Consolidation commerciale finale — 2026-10-02 (fait foi)

Pré-GO local : lancement/standard/annuel, garantie individuelle et borne bissextile, grandfathering v2, Education DRAFT configurable, 248 cellules PLAN×FEATURE, segmentation IA et refus d’activation, Finance Pro UI/backend, six refus inter-tenant read/write/UUID/garantie, Founder scope global/tenant, SELF/Owner/Admin, Manager/Member/anon, rollback et reapply PASS sur PG17.6. 157/157 tests impactés ; typecheck, ESLint, build PASS. Recette navigateur préparée distinguée de l’abonnement souscrit ; recette du contrat distant attend le GO. LOT5 reste IN_PROGRESS, LOT0–4 restent PASS.

Candidat unique révisé : C42CCE4F7003FFB9DBDA53E4E2850BC67ADC9BA399FCE8676FFA1ECF16597995. Ancien SHA 79D709... obsolète, NE PAS appliquer. Gate : P6ONE_V18_LOT5_GATE.md. Aucun SQL LOT5 distant ; LOT6 non démarré.

## Historique pré-consolidation conservé

## Delta de recette LOT5 / timezone

TIMEZONE_SELECTOR_UX et LOT4_NON_REGRESSION : PASS navigateur réel ; IANA international, sept groupes, Paris/France/Europe/Paris, clavier, empty state, focus, quatre tailles clair/sombre, save/seconde lecture/F5/restauration et DB/audit.

Plans/versions/pricing/cycles/trial/seats/eligibility/discount/privacy : PASS comme contrats locaux préparés. PG17.6 replay, rollback contrôlé exact, six refus inter-tenant read/write, UUID connu, platform/tenant/self, Manager/Member/anon, versions/remises immuables, historique et audits PASS. Les termes d'un changement programmé sont également verrouillés.

Offres actuelles Admin : ASTERIA/NEXA/ORION isolés, prix réels mensuel/annuel, toggle clavier, +N modules, toolbar Golden PASS. 150/150 tests impactés, TypeScript/ESLint/build/diff PASS.

P6ONE_SAAS_V18_LOT4 = PASS conservé. P6ONE_SAAS_V18_LOT5 = IN_PROGRESS : installation SQL et recette/raccordement du nouveau contrat commercial après GO non revendiqués. Pas de PASS de paiement, justificatif Education, notification automatique ou override Enterprise actif.

## LOT4 post-GO 2026-10-02 — PASS

| Critère | Preuve | Résultat |
|---|---|---|
| Candidat unique / backup courant / restore | SHA 4F959EEC… ; restauration PG17.6 141 tables | PASS |
| Profile SELF + préférences A/B/C | Clic Enregistrer, backend verified, seconde lecture, F5, restauration | PASS |
| DB / audit | Trois Auth/Profile cohérents, 6 audits profil + 6 préférences | PASS |
| Avatar | ORION upload/F5/delete ; Storage final 1 objet | PASS |
| Founder | Chrome existant, Actif, MFA vérifiée, 3 sessions propres, 0 membership | PASS |
| Refus RPC | A/B/C cross-user, autorité, timezone, blancs, anon | PASS |
| Motif court | Besoin audité, rôle inchangé, F5 sans second submit | PASS |
| Tests / TS / ESLint / build / diff | 139/139 impactés ; autres validations exit0 | PASS |

Campagne 327/327 et preuves responsive/light-dark pré-GO conservées : aucun delta produit post-GO. EN/ES partiels, notifications indisponibles et révocation sessions absente par design explicitement affichés. LOT5 non démarré. Détails : STATUS et lot4-stage/evidence/post-go.

## LOT4 final pre-GO — 2026-10-02

327 tests PASS. Préférences save/DB/audit/seconde lecture, isolation utilisateur, enums invalides et timezone invalide refusés : PG17.6 local PASS avec rollback contrôlé exact. Préparation UI Modifier/avatar/préférences et cinq onglets validée par build/typecheck/lint et navigateur synthétique ; captures disponibles dans lot4-stage/evidence/browser. Les PASS pré-GO signifient contrat/implémentation/recette locale, PAS activation ni persistance distante. Save/F5 et avatar upload distant restent après GO, sans faux succès. Catalogue Golden mis à jour ; pas de nouvelle MFA Founder ni rejouage des mutations LOT3.

## Checkpoint courant LOT3 UI / LOT4 — 2026-10-01

LOT3 PASS maintenu. 321/321 tests PASS, TypeScript/ESLint/build PASS. Chrome automatisé ASTERIA/NEXA/ORION : SELF/read et refus cross-user, huit sections, domaines +N/Escape, 390/768/1440/1920 light/dark sans débordement ni erreur client PASS. Admin : action unique/multiple, label requis, motif court activant Confirmer (sans submit), drawer domaines et Escape modal PASS. Screenshots dans lot4-stage/evidence/browser. Founder statut sans membership PASS par contrat testé ; MFA humain acquis non rejoué.

LOT4 IN_PROGRESS : save/DB/audit/seconde lecture prouvés local PG17.6 uniquement. Save/F5 distant et historique sessions attendent GO. Suppression des 12 caractères locale PASS, distante PENDING_GO. Notifications sans moteur : honnête, aucun contrôle mort. Confidentialité en lecture SELF ; pas de demande/suppression automatique simulée. Accessibilité contrôlée ciblée (labels, Escape/drawer), pas d'affirmation de certification exhaustive WCAG.

## LOT3 — acceptation produit finale (2026-10-01)

| Critère | Verdict | Preuve finale |
|---|---|---|
| Founder status / contexte | PASS | Founder `Actif`, platform global et tenant borné, aucun membership artificiel |
| Mutations produit | PASS | profil, domaines, grant V18, invitation, ressource, privacy, membership et plan : DB + audit + seconde lecture + F5 |
| Invitations | PASS / SEND N/A | READY_TO_SEND honnête, annulation et reservation/release seats ; SMTP/Resend absent |
| Plans / pricing / seats | PASS | Solo 14,90/149 ; Pro 24,90/249 recommandé ; Business 360 39,90/399 ; Enterprise sur devis ; A=50/0/5/45 |
| Security / Sessions / Alerts / Audit / Privacy / Analytics / Help | PASS | surfaces distinctes, libellés métier, audit immutable, facturation non connectée affichée honnêtement |
| ActionMenu / zéro contrôle mort | PASS | une entrée Golden compacte par ligne ; handlers réels uniquement ; Escape/clavier vérifiés |
| Scope / rôles / cross-tenant | PASS | scope browser 3/3 ; rôle matrix 6/6 ; API étrangère 403 TENANT_DENIED ; zéro metadata voisine sérialisée |
| État final DEV | PASS | zéro invitation recette active, grant temporaire actif, profil temporaire ou rattachement temporaire ; audits conservés |
| Technique | PASS | 317/317 ; TypeScript, ESLint ciblé, build et diff-check exit0 |
| Legacy RH delete | BACKLOG | `LEGACY_RH_DELETE_AUDIT_FK_DEFECT`, hors action Admin LOT3, non bloquant |

P6ONE_SAAS_V18_LOT3 = PASS. NEXT_LOT = LOT4 — PROFILE COMPLETE REFOUNDATION. Les tableaux historiques ci-dessous restent des preuves intermédiaires.

## LOT3 recette produit — verdict courant (2026-10-01)

P6ONE_SAAS_V18_LOT3 = FAIL (incomplet ; forward-fix non activé, workflows restants non recettés).

| Critère | Verdict | Preuve/limite |
| --- | --- | --- |
| Suspendre / réactiver | PASS | clic Founder, DB, audits35/38, seconde lecture, refresh/F5 ; Member refusé puis accès restauré |
| Changer plan / versioning | PASS | clics Business360→Pro→Business360 ; audits41/42 ; trois lignes historiques conservées ; catalogue/version MD5 inchangés ; F5 |
| Seats | PASS | A50/0/5/45, B10/0/4/6, C1/0/1/0 ; suspension retire un seat et réactivation le restaure ; invitations distantes encore non testées |
| Founder status | FAIL | correction à la source RPC candidate seulement, pas encore DEV |
| Créer/modifier utilisateur ; modules ; grant ; rattachement ; conflit | FAIL | opérateurs locaux PG17.6 PASS, mais UI/API et recette distante non terminées |
| Invitation création/annulation ; privacy | FAIL | preuve locale only ; aucune livraison SMTP ni faux SENT |
| Sécurité / sessions / alertes / audit / analytics | PASS | trois sessions QA réelles, onze pages par tenant ; sources distinctes ; audit réel immutable ; métriques réelles/indisponibilité FR |
| Scope / rôles / cross-tenant | PASS | six comptes navigateur et six frontières RPC après restauration ; projections A/B/C sans métadonnées voisines |
| Libellés | PASS | champs business allowlist et formats FR, plus d'UUID/objets JSON bruts dans les détails ; mapping actions historiques et nouvelles |
| Aide | PASS | aide contextuelle platform/tenant, conséquences ; contrôle manuel abonnements ; contenu des futurs opérateurs à mettre à jour après raccordement |
| Zéro contrôle mort / responsive / accessibilité complète LOT3 | FAIL | pas de campagne exhaustive de tous les nouveaux workflows ; absence d'action non supportée n'est pas leur recette |
| Golden/Project/RH non-régression | PASS | primitives/modules non modifiés ; tests impactés verts ; preuves LOT2 acquises conservées |
| Tests / tsc / lint / build / diff-check | PASS | 315/315 (LOT3 45, LOT2 26, LOT1 7, Golden6, historique/security231), tsc/lint/build/diff exit0 |
| Forward SQL / rollback local | PASS | PostgreSQL17.6, statut/10opérateurs/audit/seconde lecture/boundaries ; fixtures ROLLBACK, fonctions/données/RLS-ACL/séquences exactes |

Les preuves sous lot3-product-proof/forward-final sont les seules preuves SQL du SHA courant. L'ancien status-only JSON et scope-browser sur3011 en erreur environnement sont supersédés ; jamais utilisés pour PASS. Le replay local ne remplace pas UI→DEV→audit→F5.

## LOT3 activation — état courant 2026-10-01

LOT3_ADMIN_CUTOVER=PASS. Backup/restore PG17.6 frais139tables, catalog8/ACL/empreintes PASS ; RPC6 rôles et six frontières PASS, lectures non vides et audit réel ; browser tenant3/3/rôles6/6 ; Founder plateforme people11/sessions/AAL2 et tenants5/4/1. LOT3 unitaires40/40 recontrôlés, suite310/type/lint/build acquis sans delta produit. P6ONE_SAAS_V18_LOT3=FAIL/PRODUCT_INCOMPLETE : mutations positives non recettées, alertes legacy et libellé Founder people En attente incorrect. Les checkpoints précédents RPC absents/REMOTE_NONE sont historiques : fonctions désormais disponibles.

Résultat exact : P6ONE_V18_LOT3_CUTOVER_RESULT.md. LOT4 non démarré. Les checkpoints suivants décrivent l'état antérieur.

## Scope fix final — 2026-10-01

LOT3_SCOPE_FIX=PASS. Founder platform trois tenants ; Founder ASTERIA/NEXA/ORION un tenant chacun, autorité Superadmin conservée. Admin A/B et Solo C : trois logins réels, neuf routes/source projections chacune, aucun UUID/nom/plan/seats/KPI voisin ; global alias organisations refusé. Preuves HTML/RSC Admin et screenshots, pas une assertion basée seulement sur DOM filtré.310 tests PASS, rôle matrix6/6 recontrôlé ; build final après clé de purge drawer, TypeScript, ESLint ciblé et diff-check PASS. Voir P6ONE_V18_LOT3_SCOPE_FIX.md pour flags/preuves.

L'ancien retour FAIL de tenant root était exact ; il est remplacé pour le seul périmètre de scope par ce correctif. LOT3 produit complet reste incomplet ; personnes/sessions nouveaux RPC absents sont explicitement indisponibles. SQL/SHA inchangés, aucun nouveau PG17 demandé, remote NONE, gate à confirmer à nouveau.

## LOT3 — préparation locale, produit NON CLOS (2026-10-01)

| Critère | État / preuve |
| --- | --- |
| LOT0/1/2 | PASS acquis, aucune réinstallation/reprise générale |
| AdminContext / scopes / Founder sans membership | Unitaires + SQL PG17.6 PASS |
| Header sort/filter | Chrome asc/desc/reset, ASTERIA5 résultats, Escape focus PASS ; tests typés PASS |
| Founder plateforme / tenant | Chrome seats global trois organisations puis ASTERIA propre, autorité Superadmin conservée |
| Owner/Admin A, Admin B, Solo C | PASS navigateur final : login réel, seats propre, switcher/sidebar, routes voisins/platform refusées ; API croisée403 |
| Manager/Member et API negative | PASS navigateur final : refus serveur FR ROLE_DENIED, aucune donnée Admin, zéro erreur client ; routes étrangères/platform refusées ; API403 TENANT_DENIED |
| Personnes / sessions / mutations nouvelles | PG17.6 local PASS ; DEV non activé, recette réelle post-GO requise |
| Read-modèles autres sections | Partiels ; pas d’acceptation complète Control Plane, Security, Alerts, Analytics, identités/invitations/pricing/privacy |
| UI→DB→audit→second read→F5 | SQL DB/audit/second read local PASS ; navigateur mutation distante NOT_RUN sans GO |
| Technique | PASS final297/297 (LOT3 27, LOT2 26, LOT1 7, Golden6, historiques231), build/typecheck/lint exit0 ; diff-check final après documentation exit0 |
| Project/RH | Suites impactées PASS, primitives legacy sort conservées ; pas de nouvelle campagne complète LOT2 |
| Remote | NONE, GO requis ; LOT4 NOT_STARTED |

La disponibilité d’une page ou un test unitaire ne suffisent pas à déclarer son workflow complet PASS.

Verdict exhaustif LOT3 dans P6ONE_V18_LOT3_ADMIN_CUTOVER_GATE.md : P6ONE_SAAS_V18_LOT3=FAIL (incomplet, pas une fuite observée). Gate limité au noyau additif, pas cutover UI complet. Replay PG17.6 et rollback objets/empreintes contrôlées PASS ; baseline locale non exhaustive récente explicitée. Capture Founder finale et JSON six rôles conservés dans le workspace du chat.


## Verdict définitif — 2026-10-01

P6ONE_SAAS_V18_LOT2 = PASS. Les checkpoints ci-dessous sont historiques et remplacés par cette clôture.

| Critères | Verdict / provenance |
|---|---|
| LOGIN_MFA_FLOW / FOUNDER_DIRECT_PLATFORM_LOGIN | PASS acquis humain : credentials → challenge TOTP → code application → Vue plateforme. Aucun nouveau MFA demandé |
| LOGO_TRANSPARENT_LIGHT / DARK, SIDEBAR_LOGO_SIZE, AUTH_LOGO_SIZE | PASS acquis ; assets/SHA intacts, aucun changement dans cette reprise |
| ASTERIA_ADMIN / NEXA_ADMIN / ORION_SOLO / NON_FOUNDER_TENANT_BOUNDARY | PASS acquis login réel/isolation visuelle et routes, guards inchangés |
| KPI_GOLDEN_COLORS / SCOPE_FILTER_PANEL / BADGE_FILTER_SEPARATION | PASS acquis, primitives inchangées |
| TABLE_DARK_BORDERS / TABLE_DARK_HOVER | PASS acquis Golden et preuve RH finale light/dark : en-têtes #1e293b, texte #cbd5e1, bordures #334155, hover sombre ; captures et métriques finales |
| TABLE_ACTIONS_STICKY_POLICY / TABLE_TOOLBAR_GOLDEN / VIEW_TOGGLE | PASS acquis et contrats LOT2 verts ; Actions non sticky par défaut / opt-in explicite |
| EXPORT_CONTROL / COPY_CONTROL | PASS acquis : CSV réel64 lignes, copie réelle, moteurs inchangés |
| FULLSCREEN_CONTROL / TABLE_FULLSCREEN / FULLSCREEN_SHARED_SURFACE | PASS acquis 1920×1080/12 lignes/pagination ; Chrome final : Quitter → Escape → Agrandir, natif=false et fallback=false |
| TABLE_STANDARD | PASS acquis recherche/tri/pagination/densité/sticky/scroll, pas de modification de hauteur standard |
| PROJECT_TABLE_NON_REGRESSION | PASS acquis light/dark ; dernier delta opt-in RH uniquement, Project non impacté |
| RH_TABLE_NON_REGRESSION | PASS navigateur authentifié réel light/dark, captures relues ; en-tête/texte/hover/bordures corrects et mêmes actions/données/workflows |
| ACTION_MENU / DRAWER / MODAL / FORM_DIRTY_STATE / EMPTY_STATE / HELP_FOUNDATION | PASS acquis inchangé ; états tenant sans contenu déclarés UI locaux, aucun faux tenant DB vide |
| LIGHT_DARK / RESPONSIVE / ACCESSIBILITY | PASS acquis quatre dimensions/deux thèmes ; derniers tokens RH vérifiés light/dark et labels fullscreen/Escape recontrôlés |
| TYPECHECK / ESLINT_TARGETED / BUILD / GIT_DIFF_CHECK | PASS final : tsc exit0, ESLint exit0 (2 warnings RH préexistants), build exit0 ; diff-check final |
| Tests | LOT2 26/26, Golden6/6, historiques231/231 incluant sécurité/Auth ; LOT1 core7/7 acquis non rejoué |
| REMOTE_MUTATION | NONE |
| NEXT_LOT | LOT 3 — ADMIN COMPLETE REFOUNDATION ; non démarré |

Preuves finales dans `lot2-browser-proof/restart-final/` du workspace de ce chat. Le contrôle interactif Chrome a réussi pour Escape ; sa capture RH a timeout, remplacée par Chrome headless Playwright avec QA privée existante et assertions sur les douze en-têtes. Aucune récupération/extraction de session Founder. Multi-tenant non-Founder réel : non applicable aux comptes disponibles ; branche technique acquise sans création de memberships.

## Recette navigateur finale — 2026-09-30

| Critère | Preuve actuelle |
|---|---|
| MFA / Founder direct plateforme | PASS : confirmation humaine du code de l’application et /platform observé, founder-real-totp-platform.png ; aucune lecture de code/session |
| Dark borders / hover / selected / focus | PASS Chrome : border rgb(51,65,85), base rgb(15,23,42), hover rgb(30,41,59), selected rgb(49,46,129), focus rgb(12,74,110) |
| Actions sticky / toolbar / vues | PASS : Actions static, première colonne sticky, opt-in contractuel ; moteurs Projects réutilisés ; Cartes/Tableau clavier |
| Export / copie | PASS : CSV téléchargé réel 64 lignes / 4 colonnes ; SHA 7D138EA39DAB8998C38E6E126A4BCF7BC563F56CDD4F24951D9B73EF835D7CBB ; retour réel Image copiée |
| Standard table | PASS : 297/315px, scrollTop 960px, header sticky offset <1px, pagination/recherche/tri/densité et horizontal interne |
| Fullscreen | PASS : 1920×1080 CSS, body766px, 12 lignes complètes et pagination ; Escape ferme, bouton Agrandir rétabli ; capture dark obligatoire disponible |
| Responsive light/dark | PASS : quatre dimensions 390×844/768×1024/1440×900/1920×1080, aucune page overflow, icon buttons36px ; JSON métriques |
| Empty state | PASS navigateur : recherche vide, table vide, organisation vide UI locale explicitement signalée ; aucun tenant réel prétendu vide |
| Project / RH | PASS Playwright authentifié : /projects/overview et /rh/ressources, light/dark, hover/sticky/actions ; screenshots + JSON |
| Drawer / Help / Modal / Form | PASS acquis, focus dialog/Escape drawer recontrôlé ; pas de refonte |
| Login / logos / ASTERIA / NEXA / ORION / IAM | PASS acquis, Auth/guards inchangés dans cette delta ; aucun droit élargi |
| Technique | LOT2 25/25, historique231/231 incluant sécurité/Auth, LOT1 7/7, Golden6/6, tsc/lint/diff PASS ; build ultime après correctif Escape en cours |
| Remote | NONE : aucun schéma, seed, facteur MFA, Edge ou déploiement |

Preuves dans lot2-browser-proof du chat. La capture du challenge MFA aux huit formats n’a pas été réalisée ; la preuve du parcours réel est la confirmation Founder + destination protégée. Non-Founder multi-membership réel non applicable aux comptes disponibles. Les sections suivantes sont historiques.

## LOT 2 — LAST PASS, non accepté globalement

| Contrôle dernier delta | Résultat | Preuve / limite |
|---|---|---|
| Logos transparents light/dark | PASS | sources/SHA intacts, alpha et corners=0, RGB/disconnected identiques ; vrais login screenshots 4 tailles × 2 thèmes |
| Auth logo / sidebar compacte | PASS navigateur | Auth 120/144/192px ; sidebar wordmark 160×128px, zone140 ; symbole P6 officiel44px en réduit ; assertions et captures automatisées dans les deux thèmes |
| Login email/password | PASS | refus mauvais mot de passe, POST, pas de password en URL, labels/autocomplete et submit clavier |
| ORION Solo / boundary | PASS | login réel → /orion-freelance/dashboard ; seul ORION dans switcher ; UUID/contexte A/B → TENANT_DENIED |
| ASTERIA / NEXA Admin | PASS acquis | login direct tenant et routes croisées refusées, non rejoués |
| Founder direct login MFA | FAIL non prouvé | session Founder plateforme acquise ne prouve pas credentials → TOTP → /platform ; intervention humaine demandée |
| MFA copy | PASS implémentation | TOTP/app explicités, aucun email/recovery code fictif, erreur associée au champ ; recette MFA visuelle réelle restante |
| KPI / périmètre / badges | PASS | tons info bleu, success vert, warning ambre, danger rose-rouge, neutral neutre ; métriques couleurs DOM/captures ; scope/reset distincts des états |
| Table standard | PASS | recherche vide/reset, tri asc/desc, pagination/densité ; 297/315px de corps pour1476px de lignes ; thead sticky ; scroll horizontal aux petits formats sans overflow page |
| Fullscreen | PASS acquis | correctif conservé, aucune modification du moteur fullscreen |
| Action Menu | PASS Chrome | handler Voir ouvre drawer ; href ouvre /internal/p6-auth ; dead item absent ; menu vide sans bouton |
| Drawer / aide / tabs | PASS Chrome | focus initial, Shift+Tab, Escape, fermeture, corps mobile scroll ; 4 formats light/dark sans overflow ; ArrowRight/Home sélectionnent et focalisent les tabs |
| Modal / dirty-state | PASS acquis | moteurs non modifiés, tests conservent focus trap et garde dirty/valid |
| Empty state | FAIL couverture incomplète | aucune donnée du catalogue + recherche sans résultat prouvées ; table initialement vide et vrai tenant sans donnée non prouvés exhaustivement |
| Light/dark / responsive / accessibilité complets | FAIL couverture MFA restante | Login/AppShell/sidebar/table/drawer/aide vérifiés ; surface challenge MFA réel quatre tailles / clavier non observée |
| Multi-membership selection | NON PROUVÉ, conditionnel | aucun utilisateur multi-membership de recette ; ne pas créer une appartenance artificielle |
| Non-régression / tests | PASS | Project/RH acquis préservés ; LOT2 19/19, Security/Auth49/49, core7/7, Golden6/6, historique231/231 ; tsc/lint/build exit0 |
| Remote mutation | NONE | aucune DB/Edge/p6one-web, aucun facteur changé |

Preuves : dossier `lot2-browser-proof` du workspace de ce chat ; `browser-results.json`, `golden-browser-proof.json`, captures Login/ORION/sidebar et Golden. Le script pixel reproductible et son manifest sont conservés avec le dépôt. LOT3 interdit tant que MFA et couverture critique ne sont pas closes.

## LOT 2 — checkpoint précédent archivé

| Contrôle | Résultat | Preuve / restant |
|---|---|---|
| Assets officiels | PASS | six sources/destinations byte-identical, SHA concordants |
| Login clair/sombre | PASS visuel | aperçu exact DEV Founder-only, CSS 390×844 / 768×1024 / 1440×900 / 1920×1080, sans overflow horizontal ; pas une nouvelle connexion Auth |
| Branding / sidebar | PASS | logos intégraux seuls ; symbole P6 compact clair/sombre ; captures |
| Founder plateforme | PASS | route /platform directe, trois choix ; plateforme → A → B → C → plateforme |
| Cache / garde tenant | PASS local | vrai QueryClient purgé ; garde serveur ; anciennes pages masquées pendant switch |
| Non-Founder switcher | FAIL recette incomplète | contrats locaux PASS, sessions Chrome Admin A/B/Solo C manquantes |
| Fullscreen tableau | PASS desktop catalogue | corps 316 → 700 px, plus de dix lignes ; pagination accessible ; styles chargés explicitement |
| Badges / registre | PASS | sept labels FR, mono-ligne, teintes sémantiques visibles |
| Modal / formulaire | PASS contrôle acquis | boucle Tab Confirmer → Fermer ; Escape retour focus ; dirty puis save puis disabled |
| Drawer | Partiel | ouverture/Escape ; recette focus/scroll exhaustive restante |
| Menu / filtres / pagination / aide | FAIL recette incomplète | moteurs existants et tests PASS ; interactions et intégration métier exhaustive restantes |
| Responsive / accessibilité / clair-sombre complet | FAIL recette incomplète | login quatre tailles acquis ; matrice complète AppShell/table/drawer/modal non terminée |
| Project/RH non-régression | PASS contrôle minimal | Project portefeuille sombre, données Ligne Atlas ; RH Sophie Delmas clair/sombre ; pas de refonte métier |
| LOT1 security non-régression | PASS local | core 7/7 + suite sécurité incluse dans historique 231/231 ; aucune mutation DB |
| Tests LOT2 / Golden / historique | PASS | 15/15 ; 6/6 ; 231/231 ; conformité admin/profile |
| TypeScript / ESLint / diff-check | PASS | relance finale après dernier delta mobile : exit 0 ; lint complémentaire AuthContext/Golden/layouts également exit 0 |
| Build | PASS | build final après dernier delta mobile : exit 0 |
| Remote mutation | NONE | aucun seed, migration, DDL/DML, déploiement, commit/push |

Blocage Chrome : contrôle détaché malgré observation puis onglet neuf ; ne pas convertir les preuves absentes en PASS. LOT 3 non démarré.

Captures : dossier de travail `C:\Users\moham\OneDrive\Documents\ChatGPT\P6ONE SaaS V18 — CANONICAL PLATFORM REFOUNDATION 2`, fichiers `lot2-*.jpg` (15 captures). Zoom navigateur existant compensé pour mesurer les tailles CSS exactes via innerWidth/innerHeight.

## LOT 1 — acquis conservés

| Contrôle LOT 1 | Résultat | Preuve |
|---|---|---|
| Migration distante unique | PASS | remote head `20260930000200`; dry-run = ce fichier uniquement |
| Candidat / SHA-256 | PASS | `25EB916F06B694F26E669AF65F90801EAE0F1B3EB8471753869C4257909844BF` |
| Replay / rollback | PASS | PostgreSQL 17.6; retour `0 organisation / 1 Auth / 50 migrations` |
| Tenants / plans | PASS | ASTERIA / Business 360; NEXA / Pro; ORION / Solo |
| Comptes synthétiques | PASS | 10 comptes; Owner/Admin/Manager/Member/External selon tenant; 0 second Founder |
| Role / Membership / Permission | PASS | registres canoniques, 6 permissions, rôles séparés des fonctions métier |
| Entitlement / Seat | PASS | plan versions V18; seats 50/10/1; vue canonique sans double comptage |
| Scope / Grant | PASS | 86 grants projet/document dérivés du rôle et des assignments |
| Audit | PASS | événements immutables, tenant-scoped et globaux Founder |
| A → B / A → C | PASS | RLS + RPC + Edge + UUID connu + route directe |
| B → A / B → C | PASS | RLS + RPC + Edge + UUID connu + route directe |
| C → A / C → B | PASS | RLS + RPC + Edge + UUID connu + route directe |
| Insert / update / delete inter-tenant | PASS | 3 refus; ligne B inchangée après tentative A |
| Domaines | PASS | users/profile, memberships, resources, projects, commerce, quality, finance, documents, subscriptions, seats, audit |
| Tenant Admin A/B | PASS | sessions Auth réelles; visibilité tenant 5/4 memberships; admin own tenant ALLOW |
| Member A/B | PASS | own project ALLOW avec scope grant; voisin et admin DENY |
| Founder global | PASS | Chrome: les 3 tenants visibles; dashboards A/B/C et données distinctes |
| Edge Function | PASS | 3 own ALLOW, 6 cross DENY, 2 member scopes ALLOW, unauthenticated DENY |
| Tests unitaires | PASS | 7/7 |
| TypeScript | PASS | `tsc --noEmit --incremental false` |
| ESLint ciblé | PASS | `lint:v18-lot1` |
| Build | PASS | Next.js 16.2.7 production build |
| Git diff check | PASS | aucune erreur; avertissements EOL historiques uniquement |
| Branding decision | PASS | règles figées; aucun asset substitué ou redessiné |

Le verdict `P6ONE_SAAS_V18_PLATFORM_FOUNDATION_ACCEPTANCE_PASS` reste interdit avant LOT 12.

## LOT6A — fondations locales

Acquis LOT0–5 conservés. Vérifications requises : tests métier/calendrier/tenant/algorithmes/registres + suites impactées ; TSC/ESLint/diff/build ; Founder Golden réel ; refus route/lien non-Founder ; offres light/dark/4 tailles + colonnes/overflow/fullscreen ; navigation fondée sur décisions serveur et aucun flash de tenant voisin.

Le PASS de KANBAN/GANTT/WBS/PERT/SCURVE/CHOROPLETH/ISHIKAWA/SCORECARD en LOT6A signifie **contrat + inventaire + réutilisation identifiés**, pas livraison d’un nouveau moteur ni recette de tous les modules. NumberingService/Project360 sont contrats futurs. UI live limitée au catalogue Golden et polish offres/badges/navigation. LOT6B–E non démarrés.

### Clôture LOT6A — 2026-10-03

P6ONE_SAAS_V18_LOT6A = PASS dans le périmètre **architecture + contrats + UI locale**. Aucune reconstruction de module LOT6B–E. Un contrat validé n’est pas un moteur métier livré.

| Groupe | Verdict | Preuve |
|---|---|---|
| Polish LOT5, accents des offres, badges, Golden Founder | PASS | Chrome Founder réel ; captures offres et matrice sombre ; route Golden non-Founder 404 |
| Navigation, modules, sous-modules, entitlements | PASS | contexte serveur, sidebar et recherche fail-closed ; ORION Finance/Commerce absents, Projets disponible ; six contextes/routes étrangers DENY |
| Objets / KPI / icônes / couleurs | PASS | 70 bindings, 35 définitions FR/EN/ES, 19 concepts icônes, 5 sémantiques couleurs ; réutilisation des registries existants |
| OTD / OQD / DoD / DSO / calendrier | PASS fondation | tests cohortes, dates, asOf, doublons, tenant, weekends/jours fériés ; DoD = Depth of Delay ; DSO réalisé pondéré facture→cash, pas source financière live inventée |
| Kanban / Gantt / WBS / PERT / S-curve / Pareto / choroplèthe / Ishikawa / 5 Why / radar / scorecard | PASS contrats | inventaire REUSE/CONTRACT_ONLY ; PERT/chemin critique pur et Pareto testés ; aucune promesse de nouveau widget production |
| Inventaires Commerce / Projects / RH / Skills / Quality / Finance / Documents / Pilotage | PASS | MODULE_MAP et LOT6_GAP_ANALYSIS, sources canoniques et gaps classés |
| RH / timesheets / coûts / ISO / RCA / CAPA / satisfaction / fournisseurs | PASS modèles | contrats et mappings existants ; axes satisfaction V1 préservés |
| Marges / conditions paiement / PTD-YTD-MTD / dépenses | PASS modèles | sources et limites explicites ; pas de ledger facture/encaissement fictif |
| Templates / numérotation / Project360 / aide / glossaire / i18n | PASS contrats | 20 templates, atomicité serveur requise, 13 chapitres Project360, 42 termes et CSV réel ; pas de numérotation backend ni export360 complet livré |
| Pas de régression plan / Golden / clair-sombre / responsive / contrôles | PASS | souscriptions v2 A399/B249/C149 annuels conservées, 390×844 / 768×1024 / 1440×900 / 1920×1080 ; recherche, overflow, export et sortie fullscreen réels |
| Tests | PASS | 379/379, dont 21 LOT6A ; zéro skip/todo |
| TypeScript / ESLint / build / diff | PASS | sorties 0 ; TypeScript relancé séquentiellement après build |
| Mutation distante / candidat / PG17 LOT6A | NONE / N/A / N/A | aucun SQL, seed ou donnée métier modifiée ; pas de nouveau replay SQL nécessaire |

Preuves : [validation](evidence/lot6a/validation.json), [A/B/C](evidence/lot6a/browser/results.json), [Founder](evidence/lot6a/founder-chrome.json), [matrice sombre plein écran](evidence/lot6a/browser/matrix-dark-fullscreen.png), [CSV glossaire](evidence/lot6a/founder-glossary.csv).

Limites outils : download CUA expiré mais CSV réellement produit et vérifié ; headless ne déclenche pas Escape natif fullscreen (contrôle réel de sortie testé, preuve LOT2 conservée) ; ultime rafraîchissement Founder facultatif refusé par limite d’usage après les preuves obligatoires. Aucun PASS fondé sur ce rafraîchissement non exécuté.

NEXT = CONTINUE LOT6A (revue du package et instruction explicite avant LOT6B). Aucun gate SQL à fabriquer. LOT0–5 PASS conservés ; LOT12 reste réservé.
