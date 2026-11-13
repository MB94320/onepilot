## Arbitrage Founder du 03/11/2026 — APPLIQUÉ, priorité sur le prix Pro antérieur
Solo9,90€TTC/mois(99€/an),Pro24,90€HT/licence/mois(249€/an),Business36034,90€HT/licence/mois(349€/an),Enterprise surdevis. Pro v5 append-only publié après GO conditionnel exactC584356B;lesversionsanciennesetabonnements restentintacts. Lesancienstableauxci-dessous sontconservés pourhistorique etnefixentplusleProdelancement. LaRPC nepubliequeledernierprixapprouvéapplicable dechaqueoffre;aucunDRAFTfutureprisparmaximumversion. Reçu subscription-four-offers-v3-applied-20261103.json. Aucunpaiement,abonnementexistant,Auth/MFA/RLS/grantmodifié.

# P6ONE SaaS V18 — Decisions — LOT6B clôturé

## Décision de cutover et clôture — 2026-10-08

- Le GO Founder explicite a autorisé uniquement le cutover du candidat LOT6B SHA-256 `701B568C49FF7E7C589D29BB3EEFD4B61FF238D44680749CF7ADEC50B84E01A5` sur ONEPILOT `eqoddpmvxxfykumnvill`. Aucune autre mutation distante n'est couverte.
- Les hashes candidat/rollback ont été recalculés et comparés avant mutation. Un backup pré-cutover vérifié par restauration PostgreSQL 17.6 a précédé l'application.
- Le candidat a été appliqué une seule fois comme migration `20261007222733 / p6one_v18_lot6b_commerce_projects`. Aucun patch SQL distant improvisé et aucun rollback n'ont été nécessaires.
- La décision de non-rollback repose sur : application complète, schéma attendu, RLS/grants conformes au candidat, absence d'erreur critique, isolation tenant et refus least-privilege, invariants pré/post inchangés, routes métier critiques chargées, audit/second read/F5 observés.
- L'absence préexistante de données distantes dans les nouvelles tables costing/order/document-generated ne justifie ni seed ni création de dataset pendant le cutover. Les preuves READY_FOR_GO locales restent l'autorité fonctionnelle ; le smoke distant valide le déploiement et la non-régression sur les données existantes.
- Statuts officiels : `LOT6B = CLOSED`, `LOT6B_CUTOVER = PASS`, `LOT6B_REMOTE = APPLIED_AND_VERIFIED`. `LOT6C = ARCHITECTURE_READY`, mais son implémentation reste `NOT_STARTED` dans cette session.
- Trois groupes restent non bloquants : exports avancés ; retouches cosmétiques/aide ; intégrations futures Stripe/Resend/Vercel.

Les décisions LOT6B historiques ci-dessous restent archivées et ne remplacent pas cette clôture.

## Décisions prioritaires — 2026-10-04

- Synoptique standard = référence immutable, jamais dossier exécuté. Personnalisation tenant = versions DRAFT/ACTIVE/RETIRED, capacités fournies par le serveur avant affichage, aucune inférence « Founder donc tout ».
- RACI min1R/max1A ; publication figée, nouvelle version explicite, concurrence et audit avant/après. Liens métier sur registry fini et tenant actif ; nul/URL externe refusés.
- Une réception client n’est ni une signature ni un envoi. RECORD_DELIVERABLE_DECISION réutilise les champs project_deliverables, cible APPROVE, preuve/décideur/date/motif obligatoires. Décision immutable ; insertion préremplie, réécriture, déplacement et suppression refusés.
- CLOSURE exige un livrable transmis explicitement accepté et daté, pas un champ accepté_date isolé. Une revue GO ne simule ni facture ni paiement ni clôture financière.
- Les preuves QA utilisent uniquement le clone local et des reçus de fichiers synthétiques. Aucun accord de client réel revendiqué. Aucun SQL distant LOT6B ; candidat DB6DBE…20A3 intermédiaire, NON AUTORISABLE.

Les checkpoints suivants sont historiques ; leurs anciens états ouverts/SHA ne remplacent pas le checkpoint courant.

Chiffrage serveur local : entrée immuable par version liée au devis canonique, DRAFT→PUBLISHED via APPROVE après recalcul tenant/montant/dernièreversion ; policy défaut35/25version1 non écrasable par payload, audit/motif conservés. Pas d’édition silencieuse de version, pas de création d’une seconde source devis. Résumés paginés sans gros dataset lines en lecture globale. La publication n’est pas une décision GO : snapshot/fraîcheur/revue économique restent à raccorder. Candidat UNIQUE1D321B…916A3 intermédiaire, aucun GO/distant.

## LOT6B — processus / chiffrage / import / checklist, checkpoint courant

- Catalogue processus partagé : Commerce, AVV, Projet, Livrable, Document, Action ; `P6ProcessFlow` montre un synoptique de référence, jamais un workflow exécuté implicitement. Aide métier repliée par défaut dans les deux workspaces. Un GO économique exige un dossier/version construits avant la revue ; cette exigence reste à raccorder aux lignes persistées et au snapshot décision.
- 35 contrats documentaires enrichissent le registre existant. 12 feuilles Excel réellement générées DRAFT, sans mock métier. Formats non implémentés/action serveur absents plutôt que faux succès.
- Chiffrage exact en centimes, quantité six décimales, 13 types de coûts, marge brute distincte du markup ; seuils versionnés 35/25. Calcul pur/snapshot détaché ne valent pas persistence, décision, gouvernance ni audit.
- N/A disponible même sur critère obligatoire/critique : neutre, exclu du poids applicable ; KO critique bloquant ; tous N/A = score indisponible. Saisir une preuve/commentaire ne sélectionne jamais KO. Résumé avant table Golden à quatre colonnes.
- Import : lecture/mapping/validation/annulation locale sans transmission ni écriture. Références tenant validables seulement côté serveur ; un ID syntaxiquement valide reste À revoir. Confirmation transactionnelle et audit restent à implémenter dans le candidat LOT6B unique.
- Adresse : pays explicite, provider France limité à la France, manuel pour les autres pays ou panne ; aucune substitution automatique de données saisies.
- Aucun nouveau GO : F4A736…4944A est intermédiaire, LOT6B IN_PROGRESS. LOT0–6A conservés ; aucun SQL distant, LOT6C, AI, Stripe, p6one-web.

## LOT6B — décision de continuation hiérarchie / sources / revues

- Quatre niveaux distincts : modules sidebar / six fonctions Commerce / objets proches en tabs / représentations d’une même donnée dans P6ViewSwitcher. Aucun raccourci workflow supplémentaire en headbar ; breadcrumb et recherche de pages autorisées restent partagés. Sous-navigation mobile/tablette en select, desktop à partir de1280px.
- Organisations & contacts remplace le libellé principal Tiers. Rôles métier multiples = attributs d’une seule organisation ; association contact/organisation par UUID uniquement. Routes historiques restent compatibles.
- Synthèse/Analyses/Alertes vivent dans Cockpit Commerce. Les filtres avancés et l’aide sont progressifs, jamais de carte guide permanente qui prend la surface métier. Max quatre KPI utiles.
- Prévisions utilise commercial_opportunities : probabilités renseignées, dates cibles et montants réels. Pas d’inférence legacy arbitraire ni de sales cycle inventé.
- Candidate unique : CRUD Organisations/Contacts et documents commerciaux, preuves d’accord client référencées, audit et idempotence. Les formulaires ne présentent que les champs canoniques réellement persistables ; pas d’envoi/acceptation simulé.
- Une nouvelle revue remplace les décisions antérieures, même encore en cours. Une dérogation est explicite, motivée, auditée et réservée aux templates allow_waiver. Documents acceptés/revus protégés contre modification/suppression ; contrôles de rattachement également appliqués aux écritures directes.
- LOT6B demeure IN_PROGRESS. Aucune mutation distante et aucun gate final avant le métier réel et la preuve UI→backend→DB→audit→F5.

## LOT6B — ajout shell visible intégré, 2026-10-03

- Appliquer dès LOT6B Accueil, Pilotage, Commerce, Projets, Ressources, Qualité, Finance, Documents, P6ONE AI, puis Administration/Aide/Profil. Pas d’attente LOT6E, pas de reprise LOT6A.
- La sidebar ne duplique plus toutes les sous-pages. Commerce et Projets utilisent une sous-navigation locale, sans supprimer les routes historiques ou les pages approfondies.
- La visibilité dépend des décisions serveur de l’abonnement réellement souscrit et des permissions ; aucune déduction de droits par nom de plan/email. Administration exige en plus rôle actif et décision ADMIN. Golden est visible seulement Founder en contexte plateforme.
- P6ONE AI reste non exécutable, avec état « À venir · LOT11 » explicite lorsqu’affiché. Aucun agent ni droit d’exécution ajouté.
- Garder une headbar commune, breadcrumb le plus spécifique, raccourci contextuel réel Commerce/Projets et recherche des seules pages autorisées avec Ctrl/Cmd+K.
- Canonical Commerce = commercial_opportunities/commercial_documents/external_organizations. Le brouillon initial visant prospects/offres/commandes est abandonné ; aucune copie fonctionnelle ni matching client par nom. Le client commercial demeure référencé dans le snapshot de conversion, sans forcer le FK legacy project_clients.
- Les refus attendus de module rendent une surface explicite sans lecture métier ; GET/POST sont aussi refusés avant RPC. Le contrôle d’origine suit Host/Origin, comme Admin, et refuse les requêtes cross-site.
- LOT6B reste IN_PROGRESS. Les contrats/formulaires préparés et un replay local ne prouvent pas une recette métier UI→DB distante. Aucun GO demandé ni SQL distant appliqué à ce checkpoint.

## État actuel — LOT5 activé et accepté — 2026-10-03

P6ONE_SAAS_V18_LOT5 = PASS (fondation). GO humain reçu ; candidat exact B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2 appliqué seul à eqoddpmvxxfykumnvill le 2026-10-02T22:21:54Z UTC. Backup privé courant/restore141tables/PG17.6/replay264cellules/refus réapplication/rollback exact PASS. Installation : 8tables,14fonctions privées,3RPC INVOKER,9triggers,12policies restrictives. Invariants Auth/Profile/MFA/registry/memberships/subscriptions/invitations/Storage/ACL pré-post intacts.

Recette LIVE : RPC8profils/anon,6directions cross-tenant/read/write/UUID/Qualité RPC DENY ; catalogue8versions/33features et secondread ; ChromeA/B/C3/3/F5/Golden/quatre tailles lightdark ; Founder réel plateforme3tenants et chacun en scope tenant sans voisin, MFA existant conservé. 170/170 tests impactés, TSC, ESLint ciblé, build, diff PASS. Aucun abonnement ni contrat/garantie QA attribué : A/B/C restent v2/399-249-149annuel/utilisés5-4-1/réservés0. Tests positifs du lifecycle et des mutations : PG17.6 LOCAL, pas de mutation commerciale positive distante. Education DRAFT et IA PLANNED/non exécutée ; Stripe/Resend/Vercel/LOT6 non commencés. Détails et limites : [activation LOT5](P6ONE_V18_LOT5_ACTIVATION.md). Les blocs pré-GO ci-dessous sont désormais historiques, pas l'état d'activation.


## LOT5 — décisions finales ACTUELLES — 2026-10-02

Ce bloc remplace les décisions commerciales LOT5 antérieures. Garantie **12 mois**, Education **7,99 € TTC de travail**, licences contractuelles distinctes des limites techniques. Anciennes valeurs 24 mois / 8,99 € et SHA C42CCE4F… / 79D709… OBSOLÈTES : ne pas appliquer.

Candidat final unique : `candidates/P6ONE_V18_LOT5_SUBSCRIPTION_CANDIDATE.sql`.
SHA-256 : `B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2`.
Rollback : `candidates/P6ONE_V18_LOT5_ROLLBACK.sql`, SHA `586F4BEE183D079114D452FA509D0A2B7ABDABACBD6E45D376A19D6C114CA6A7`.
LOT0–4 PASS conservés ; LOT5 IN_PROGRESS pré-GO. Aucun SQL LOT5 distant, aucun LOT6.

Décision Founder : lancement Solo 9,90 TTC individuel / Pro 19,90 HT par licence / Business 34,90 HT par licence ; standard futur 12,90 TTC / 24,90 HT / 39,90 HT ; annuel dix mensualités. Garantie individuelle 12 mois, Education Solo 7,99 TTC DRAFT configurable. Solo carte sans mention IA. IA Pro essentielle/Business avancée/Enterprise contractuelle, toutes à venir LOT11 ; politique CA HT réel cible5/plafond8, Luna prioritaire/Sol autorisé complexe, pacing30%/7 jours. Abonnement tenant actuel prioritaire, comparaison volontaire, données v2 et audits conservés. Quantité achetée distincte du plafond technique ; A/B contrats non renseignés sans inventer cinquante/dix licences. Aucune activation externe.

## Historique conservé — les anciennes décisions LOT5 ci-dessous ne font plus foi

## Consolidation commerciale finale — 2026-10-02 (fait foi)

Décision Founder du 2026-10-02 : deux niveaux de prix versionnés, lancement v3 et standard futur v4 DRAFT. Garantie individuelle de 24 mois calendaires UTC, jamais une date globale. Annualisation = 10 mensualités. Solo couvre activité individuelle, freelance, études, alternance, stage, projet école et entrepreneuriat. Education reste Solo + éligibilité + remise versionnée configurable DRAFT, pas un plan Student. IA Solo aucune / Pro essentielle / Business avancée / Enterprise avancée + options contractuelles ; toutes les capacités IA sont PRÉVUES LOT11, non exécutables. Source V1 : MASTER V4.2 §39.1, sans Predict/Observe V2. Les conditions légales définitives restent hors code. Les anciennes décisions ci-dessous restent historiques, non la tarification des nouvelles offres.

Candidat unique révisé : C42CCE4F7003FFB9DBDA53E4E2850BC67ADC9BA399FCE8676FFA1ECF16597995. Ancien SHA 79D709... obsolète, NE PAS appliquer. Gate : P6ONE_V18_LOT5_GATE.md. Aucun SQL LOT5 distant ; LOT6 non démarré.

## Historique pré-consolidation conservé

## Décisions du 2026-10-02

- Timezone : IANA persistant inchangé ; groupes UI, labels ville/pays et recherche exhaustive partagée, sans offset propriétaire. LOT4 reste PASS, aucun cutover timezone.
- Solo = utilisateur individuel, professionnel ou académique ; Education = éligibilité + remise Solo, jamais un cinquième plan.
- 8,99 €/mois reste une hypothèse DRAFT inactive/versionnée. La transition 30 jours est un paramètre proposé, non une décision commerciale irréversible.
- Versions souscrites et termes choisis pour un changement programmé : immuables ; nouvelle version pour nouveaux termes. Les souscriptions v2 ne sont pas réaffectées au catalogue v3.
- Upgrade immédiat, downgrade/cycle/cancel programmés à échéance connue ; réactivation = annulation d'une résiliation programmée. Aucun paiement ni scheduler fictif.
- Supabase/P6ONE reste autorité fonctionnelle. Stripe futur apporte uniquement une source financière. Quotas non définis et intégrations non connectées explicitement indisponibles.
- Un candidat LOT5 consolidé, replay PG17.6 et rollback exact contrôlé ; arrêt avant GO. LOT6 interdit dans ce run.

## 2026-10-02 — LOT4 autorisé et activé

GO Founder exécuté pour le seul SHA 4F959EEC7265D722F2DD481A21152E073A23286BD82F024512FD75104BFCE585. Aucun db push global, reset ou ancien cutover. SELF Profile/préférences persistants et audités ; métadonnées descriptives jamais autorité. Recette A/B/C et restauration des valeurs fonctionnelles PASS. Avatar existant recetté uniquement sur ORION synthétique, Founder préservé. Notifications absentes, traductions partielles, sessions lecture seule affichées honnêtement. LOT4 PASS ; LOT5 non démarré.

## Décisions final pre-GO — 2026-10-02

Vocabulaire UI Modules exclusivement. Overflow générique deux valeurs puis +N et liste seule, pas de fiche ni formulaire. Profile cinq onglets maximum (Profil, Sécurité, Préférences, Accès, Confidentialité) sans scroll horizontal. Préférences persistées dans raw_user_meta_data existant, jamais utilisées comme autorité : fr/en/es, theme, date_format, timezone IANA ; aucune table nouvelle. Même RPC SELF canonique et même audit. Avatar réutilisé sans Storage nouveau. Candidat SQL unique révisé, ancien SHA obsolète, aucune activation sans GO ; LOT3 demeure PASS.

## LOT3 UI / LOT4 foundation — 2026-10-01

Motif sensible = obligatoire, trim non vide, maximum technique 2000 ; aucune longueur minimale arbitraire. Label partagé Motif * et aide audit ; comportement Confirmer conservé. Delta distant unique en attente de GO, aucun patch de label simulant son application. Actions : zéro absente, une directe, deux ou plus menu Golden. Domaines : deux visibles +N interactif exhaustif FR. Profile unique /profile SELF, Founder authority indépendante des memberships. Pas d'édition personnelle tant que RPC canonique non activée ; thème local explicite, notifications non connectées sans faux réglage. Voir gate LOT4.

## LOT3 — décision de clôture (2026-10-01)

- LOT3 est clos PASS. Le forward-fix final déjà appliqué est l’unique delta SQL produit ; aucun nouveau gate n’est ouvert.
- L’autorité Founder ne dépend jamais d’un membership tenant. Auth actif + registre `platform_superadmins` actif produit l’état visible `Actif` ; le scope d’affichage reste platform ou tenant selon le contexte sélectionné.
- Les commandes Admin visibles passent par la route serveur JWT-bound, imposent tenant/motif/allowlist, écrivent l’audit canonique puis exigent une seconde lecture. Aucune mutation directe navigateur, aucun `service_role` client.
- Une ligne annuaire reste une personne. Membership, domaines et grant V18 sont des dimensions distinctes ; le rattachement ressource/compte exige tenant, e-mail exact et confirmation manuelle. Aucun merge par nom.
- Invitation sans SMTP/Resend : état interne `READY_TO_SEND`, jamais faux `SENT`. L’envoi est N/A et non bloquant.
- Les versions courantes des plans portent les bénéfices métier validés ; les anciennes versions et l’historique abonnement restent immuables et lisibles comme historique.
- La suppression physique d’une ressource RH n’est pas une action Admin LOT3. `LEGACY_RH_DELETE_AUDIT_FK_DEFECT` est classé backlog RH ; les deux ressources synthétiques ASTERIA restent réalistes, non rattachées et conservées.
- Les sections suivantes sont historiques et ne remplacent pas cette décision finale.

## LOT3 recette produit — décisions courantes (2026-10-01)

- QA DEV explicitement autorisée ; nouveau DDL non autorisé. Le cutover acquis ne doit jamais être rejoué. Quatre mutations positives restaurées, audits conservés ; nouveau GO séparé pour un seul forward-fix.
- Founder « En attente » vient du CASE de l'agrégat people : zéro membership fabriquait pending. Corriger la RPC canonique (Auth + registre actif/dates), jamais un label UI, Profile, Auth, MFA ou membership artificiel.
- Les dix nouveaux opérateurs du candidat sont ciblés, tenant-bound, motif obligatoire, protections Founder/self/Owner, confirmation du rattachement et audit atomique. Invitation = pending/READY_TO_SEND, jamais email SENT ; privacy = demande manuelle, jamais suppression automatique.
- Aucun contrôle pour une commande non installée. Les nouvelles opérations restent sans UI/API active jusqu'au raccordement et à la recette réelle. Module_keys modifiés en DB ≠ preuve de frontière d'accès effective ; son enforcement route/RLS doit encore être prouvé, sans considérer le test DB comme une recette de permission.
- Security = comptes/autorité/MFA ; Alerts = points d'attention réels ; Sessions = lecture seulement ; Audit = immutable. Analytics MRR/ARR/churn affiche une indisponibilité FR sans source de facturation.

Détail et gate : P6ONE_V18_LOT3_PRODUCT_FORWARD_GATE.md. Les checkpoints suivants sont historiques.

## LOT3 activation — état courant 2026-10-01

Après GO explicite, installation exacte huit fonctions une seule fois après backup/restore courant. Aucun seed/entitlement/RLS/métier positif. Reads people/sessions et audits réels recettés. SHA conservé, ne pas réappliquer. Mutations positives et delta SQL nécessitent autorisation dédiée. Libellé Founder people En attente erroné identifié, à corriger dans un delta contrôlé sans toucher MFA/autorité.

Résultat exact : P6ONE_V18_LOT3_CUTOVER_RESULT.md. LOT4 non démarré. Les checkpoints suivants décrivent l'état antérieur.

## LOT3 scope fix — décision définitive (2026-10-01)

- Autorité globale ≠ scope d'affichage. Founder dans ASTERIA/NEXA/ORION utilise exactement les read-models tenant et leurs prédicats SQL ; jamais une RPC Control Plane globale.
- Racine tenant et aliases utilisateurs/abonnements/securite/parametrage utilisent le moteur serveur partagé ; organisations est refusé en tenant, même Founder. Composants hérités globaux conservés non montés, pas de deuxième implémentation active.
- Dashboard tenant : membres actifs, seats utilisés, invitations pending, alertes Non disponible si source absente ; aucun KPI nombre tenants/global. Platform : Control Plane, métriques et seats trois tenants. Abonnement tenant courant seulement.
- Réponses Admin contrôlées avant sérialisation, y compris memberships imbriqués. Audit : projection allowlist sans metadata historique arbitraire pour éviter propagation de payloads non bornés. Ne pas filtrer un dataset global seulement côté client.
- SQL inchangé, SHA conservé ; gate renouvelé, aucune application automatique. TenantSwitcher Founder autorisé est navigation, pas source des agrégats Admin.
- La clé du workspace dépend de scope/activeTenantId : changer d'organisation détruit aussi drawer/sélection locaux, sans remount du dataset pendant fullscreen ni dans le même contexte. Model/context discordants = TENANT_DENIED, pas de flash d'ancien tenant.

## LOT3 — décisions Admin locales (2026-10-01)

- Administration unique, deux scopes explicites. Founder garde son autorité plateforme dans un tenant ; aucun membership artificiel ni impersonation.
- Sidebar/breadcrumb/lien compte reflètent le contexte. Owner/Admin actifs seulement pour l’administration tenant ; Manager/Member/External refusés avant lectures sensibles.
- Tri colonne none→asc→desc→reset et filtres typés en en-tête partagés. Aucun double bloc filtres par colonne ; périmètre transversal uniquement si utile.
- Sources Auth et sessions accessibles uniquement par nouvelles projections DB privées guardées, JWT/session/AAL vérifiés et audit de lecture. Pas de nom synthétique pour masquer l’absence d’identité.
- Préflight DEV : module.admin Pro/Solo v2 déjà activé ; aucun delta d’entitlement dans le candidat LOT3. Le clone plus ancien est aligné seulement à l’intérieur du test transactionnel annulé.
- Candidat additif unique borné à huit fonctions + schéma privé ; stop avant mutation distante. Le GO du noyau n’est PAS le verdict LOT3 complet. Anciennes racines/workflows conservés en attendant leur migration complète.
- Refus d'administration rendu côté serveur avant read-model : message FR et code canonique ; session absente redirigée vers Login. Manager/Member réels vérifiés sans erreur client, aucune donnée Admin chargée. Un HTTP200 pour la surface explicative ne signifie pas autorisation ; API refusée403.
- Commandes du nouveau noyau sérialisées sur l'organisation avant contrôle dernier Owner/plan ; garde anti-concurrence limitée à ces wrappers, pas promesse sur tous les anciens chemins.
- NOTIFY pgrst reload schema est inclus dans la transaction candidate et ne sera émis qu'après son commit autorisé. Aucun changement d'entitlement, facteur MFA, table, RLS ou Edge.


## Clôture de reprise — 2026-10-01

- LOT0/LOT1 et preuves acquises LOT2 conservés ; aucune nouvelle connexion MFA demandée. Le parcours TOTP Founder personnel déjà prouvé reste PASS.
- RH adopte explicitement `data-p6-table-theme` et les tokens partagés de texte/en-tête : changement de thème uniquement, aucun changement de données, actions ou workflows. RH clair/sombre vérifié sur données existantes.
- Les tests doivent agréger tous les blocs CSS d'un thème, sans supposer un unique bloc `:root`/`.dark`. La validation des trois états hover/selected/focus distincts reste obligatoire.
- Chrome interactif a prouvé Escape et le retour « Agrandir » ; fallback Chrome Playwright a capturé RH clair/sombre après un timeout de capture interactif. Aucun contournement d'authentification.
- AUTH LOGO = TRANSPARENT BACKGROUND reste définitif ; assets et SHA acquis inchangés. REMOTE_MUTATION=NONE. LOT3 non démarré.

## Golden data display final — 2026-09-30

- Founder MFA TOTP personnel confirmé explicitement, puis /platform observé ; aucun secret, facteur ou membership artificiel manipulé.
- Tokens table light/dark uniques ; hover, selected et focus distincts. Actions non sticky par défaut, stickyActions=true sur justification explicite uniquement.
- Moteurs Projects réutilisés : GoldenControlRow, GoldenViewSwitch, DataExportMenu, copie existante. P6IconButton et P6FullscreenSurface/hook communs, aucun dataset dupliqué/remount/requête métier en fullscreen.
- Empty tenant du catalogue = scénario UI local explicitement signalé ; aucun seed modifié. Non-Founder multi-membership réel non disponible, branche testée sans créer de droits.
- Escape et fullscreenchange reflètent la surface réellement active. LOT3 non démarré ; REMOTE_MUTATION=NONE.

## LOT2 Final Closure

- AUTH LOGO = TRANSPARENT BACKGROUND. Détourage déterministe explicitement autorisé et exécuté par script : couleur de bord médiane, tolérance locale 12 clair / 8 sombre, flood-fill quatre voisins connecté aux bords, alpha uniquement. Sources, RGB, régions internes non connectées et géométrie intacts ; aucune génération d’image ni CSS blend/crop. BrandMark utilise les deux dérivés transparents pour tout wordmark.
- MFA = TOTP/application d’authentification. Aucun email promis, aucun recovery code fictif. Perte d’application → MFA_RECOVERY_REQUIRED / assistance avec vérification d’identité ; aucune suppression/enrollment/désactivation automatique. Le parcours réel Founder n’est pas validé par sa seule session existante.
- Catalogue KPI : quatre cartes maximum ; quatrième carte = aperçu technique sélectionnable des cinq variantes, explicitement sans alerte métier. Catalogue et états locaux uniquement, pas de faux KPI métier.
- P6ScopeFilterPanel est la présentation partagée des périmètres autorisés et filtres contrôlés. Les badges représentent des états, jamais implicitement des filtres.
- Login est distinct du sélecteur post-auth ; credentials → contrôle AAL → TOTP si nécessaire → destination canonique. Proxy bloque API à AAL insuffisant et destinations protégées avant leur résolution. Les erreurs d’assurance échouent fermées.
- Le formulaire utilise POST même avant hydratation : aucun identifiant dans l’URL. QA utilise 127.0.0.1, distinct de localhost Founder ; allowedDevOrigins limité à ce seul loopback.

## LOT 0

1. LOT 0 distant est clos `PASS` et ne doit jamais être rejoué.
2. Le projet technique reste `C:\projets\onepilot`; `C:\projets\p6one-web` est hors périmètre.
3. L'unique Founder vient de `platform_superadmins`, jamais d'un email ou UUID codé en dur.

## LOT 1

4. Les tables métier existantes sont réutilisées comme sources canoniques; aucune copie par module.
5. L'autorisation finale est `tenant AND entitlement AND role AND scope/grant`; un deny explicite gagne.
6. Les rôles globaux métier sont interdits; Commercial, Qualité, Finance, etc. sont permissions/scopes/assignments.
7. Les entitlements viennent uniquement de la version de plan, jamais d'une copie dans le membership.
8. Les modules socle d'auto-administration, abonnement, sécurité, audit et confidentialité sont entitlements de base; les capacités avancées restent Business 360/Enterprise.
9. Les scopes spécifiques exigent un grant canonique actif. Les 10 comptes synthétiques reçoivent des grants dérivés de leur rôle et assignment.
10. Le `service_role` est utilisé uniquement par les scripts locaux de provisionnement, jamais par le navigateur ou l'Edge utilisateur.
11. Une seule migration LOT 1 a été appliquée: `20260930000200_p6one_v18_lot1_canonical_core.sql`.
12. La vue Founder globale ne crée aucun membership artificiel; `/select-organization` interroge l'autorité serveur et liste les trois tenants.
13. Le catalogue visible contient uniquement Solo, Pro, Business 360 et Enterprise.
14. Les trois tenants sont ASTERIA INDUSTRIES, NEXA CONSEIL et ORION FREELANCE; toutes leurs données sont synthétiques et distinctes.
15. LOT 1 ne refond pas Admin/Profile et ne crée aucune nouvelle surface visuelle métier.

## Branding figé

16. La marque visible est `P6ONE SaaS`.
17. Références uniques: LIGHT `P6ONE - App 6 Marque SaaS - Clair(7).png`; DARK `P6ONE - App 6 Marque SaaS - Sombre(6).png`.
18. Aucun logo recréé, modifié, étiré, encadré ou remplacé par le masterbrand P6ONE seul.
19. Sidebar/header: logo seul, sans texte adjacent, baseline, `Pilotage d'entreprise…` ni signature dessous.
20. Résolu au LOT 2 : six binaires officiels trouvés, inspectés puis copiés byte-identical vers public/brand/p6one-saas ; SHA concordants. Avatars éditoriaux exclus. Preuve dans P6ONE_V18_LOT2_ASSETS.md.

## Suite

21. `NEXT_LOT = LOT 2 — GOLDEN SHARED COMPONENTS`.
22. Le verdict Platform Foundation Acceptance reste réservé au LOT 12.

## LOT 2

23. Réutiliser les moteurs Golden existants ; wrappers P6, pas de refonte Project/RH ni Admin/Profile.
24. Founder plateforme sans membership artificiel. Toute entrée tenant (switcher ou carte) annule les requêtes et purge le cache ; la route remonte le shell.
25. API de contexte privée/no-store, getUser + registre Founder + memberships actifs ; garde serveur sur layout tenant. Aucune autorité accordée par le contexte UI.
26. CSS P6 importé explicitement dans le layout racine : l'import CSS imbriqué n'était pas chargé en Chrome ; fullscreen mesuré après correction.
27. Aperçu auth interne DEV-only/Founder-only réutilisant la page login exacte, sans déconnecter le Founder. Ce contrôle visuel ne constitue pas une nouvelle connexion Auth.
28. LOT 3 reste interdit tant que les preuves LOT 2 obligatoires sont incomplètes.

## LOT6A — décisions 2026-10-03

- LOT0–5 PASS conservés ; aucune mutation SQL ni répétition de recette. Le dernier catalogue LOT5 garantit **12 mois**, pas l’ancienne hypothèse 24 mois ; Education 7,99 € DRAFT, contrats souscrits v2 préservés.
- Golden est un catalogue vivant UI + métier + glossaire, accessible au Founder depuis Vue plateforme, même runtime production local. Auth + registry serveur obligatoires ; aucune visibilité normale.
- Ordre cible : Accueil/Pilotage/Commerce/Projets/Ressources/Qualité/Finance/Documents/P6ONE AI ; ce choix remplace RH avant Commerce. Aucun agent/menu mort AI activé.
- OTD/OQD/DoD/DSO ont des contrats versionnés uniques. DoD = Depth of Delay en jours ouvrés. DSO choisi = délai réalisé facture→encaissement pondéré ; InvoiceLag distinct.
- Baseline figée, calendrier déclaré, couverture source et tenant obligatoires. Aucune source manquante convertie en 0.
- 70 objets/bindings et 32 primitives métier ; widgets complexes restent CONTRACT_ONLY ou REUSE à consolider. Numérotation atomique est un contrat futur, pas un backend nouveau.
- Satisfaction V1 conserve les cinq axes existants. Aucun merge client/skill/time par nom.
- Support contact@p6one.com non confirmé ; aucun email. FR actif, clés EN/ES préparées sans prétendre une traduction complète.
- Aucune migration LOT6A nécessaire pour ce package local. Ne pas lancer LOT6B automatiquement.

Clôture : LOT6A PASS fondations/contrats/UI, 379/379 tests et recette finale A/B/C 3/3. Aucun gate SQL LOT6A. Les gaps et limites restent explicites ; revue Founder avant instruction LOT6B. Preuves dans `evidence/lot6a`, sans secrets ni diagnostic d’échec ancien publié.

## LOT6B — décisions locales économiques / commande — 2026-10-04

- Chiffrage et conditions commerciales vivent dans des versions immuables liées au devis canonique. Publication exige APPROVE, distinct de WRITE/Admin ; aucun droit ajouté pour faciliter la recette. Motif et versions sont audités.
- Chaque revue économique capture de vrais identifiants de version devis/chiffrage ; nouveau brouillon ou nouvelle version devis invalide le GO. Qualification avant investissement AVV ; revue offre avant accord ; commande publiée/revue + handover avant conversion. La référence documentaire ne constitue pas une instance exécutée.
- Commande : lignes et conditions versionnées, calculs centimes et rapprochement serveur. Écart critique (périmètre, montant total, délai dépassé, conditions absentes/modifiées) bloque le GO ; une politique de revue publiée par gouvernance peut autoriser une dérogation explicite et auditée. Aucun auto-merge ni auto-GO. Le projet reprend le prix commandé ; coût estimé issu du chiffrage revu, avec la variance et sa base de coût conservées.
- Locks applicatifs : opportunité → devis → commande → revue. Les écritures directes protégées restent fail-closed ; un ordre de locks concurrent inversé peut nécessiter un retry après40P01, jamais une approbation silencieuse périmée.
- Recettes d’écriture pré-GO exclusivement dans clones PG17.6 et app/Auth/REST liés127.0.0.1. Les métadonnées Auth manquantes dans le dump local (82 migrations réelles, PK identities) ont été alignées uniquement pour le service local ; aucun facteur, compte, MFA, secret ni autorité créé. Aucun candidat LOT6B distant appliqué.
