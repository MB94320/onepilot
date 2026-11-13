# P6ONE SaaS V18 — Design Rules

## Golden UI & Interaction transverse — 2026-10-08

Le standard normatif est [P6ONE_GOLDEN_UI_INTERACTION_STANDARD.md](P6ONE_GOLDEN_UI_INTERACTION_STANDARD.md) et sa couverture est suivie dans [P6ONE_V18_GOLDEN_UI_IMPLEMENTATION_MATRIX.md](P6ONE_V18_GOLDEN_UI_IMPLEMENTATION_MATRIX.md).

Les nouveaux écrans réutilisent `P6PageHeader`, `P6WorkflowSelector`, `P6DataTable`, `P6Kanban`, `P6WorldChoropleth`, `P6BusinessForm`, `P6ActionMenu`, `P6FullscreenSurface` et les formatters `p6-ui`. Une implémentation locale concurrente de dates, unités, couleurs, action menu, fullscreen ou carte est interdite lorsqu’une primitive existe. L’aide se place dans l’action zone du header. Workflow Selector = sous-processus ; tabs = dimensions proches d’un objet ; view switcher = représentations du même dataset.

Dates : FR `jj/mm/aaaa`, EN/ES `aaaa/mm/jj`. Valeurs métier : unité toujours visible, numérique en stockage. Monde → Continent → Pays par ISO, recentrage selon filtre, aucune inférence de localisation par ville/nom ambigu. `DEAD_CONTROLS = 0`, clair/sombre, 390/768/1440, clavier/Escape/focus restore/ARIA/contraste/reduced motion sont des gates obligatoires.

Admin reste la référence et n’est pas refondu ; Commerce retire ses traces legacy ; Projet conserve toute sa profondeur métier en convergeant visuellement. Ressources, Compétences, Qualité, Finance, Documents, Pilotage et P6ONE AI sont `READY_TO_REUSE`, pas implémentés par ce package.

## Règles prioritaires Process/Planning — 2026-10-04

Process map = auto-layout SVG adaptatif avec formes métier, phases, branches et boucles ; texte mesuré/wrappé, connecteurs dans des couloirs séparés, aucune ellipse de texte. Zoom/pan/reset/fit/fullscreen/Escape, retour catalogue conservant recherche/page. Sélection sombre distincte du hover/focus, RACI R vert/A indigo/C ambre/I bleu. Six références contrôlées en Chrome, quatre tailles/deux thèmes.

Fullscreen PERT réserve le reste réel au réseau ; les résumés secondaires restent présents en standard, sont masqués seulement en plein écran. Les WBS parents ne doublent pas les durées/coûts des feuilles. Inconnu = Non disponible, pas valeur inventée.

La décision client utilise Drawer/Form Golden, champs requis visibles et texte honnête : constater un accord reçu ne génère ni signature ni e-mail. Vue standard table garde Actions0/1/2+, tri/filtres/export/copie/fullscreen et tokens dark.

Les règles historiques « responsive 1/2/4 colonnes » ne remplacent pas l’actuel synoptique connecté et ses mesures géométriques.

## LOT6B — règles ajoutées au checkpoint courant

1. Processus : synoptique Golden numéroté, gates et branches de refus visibles, responsive 1/2/4 colonnes. Pas d’état exécuté inventé ; disclosure métier initialement repliée.
2. Checklist : synthèse/recommandation/score/couverture/bloquants avant la table Critère / Attendu / Résultat / Commentaire-preuve. N/A réellement neutre ; commentaire seul n’est pas une réponse. Scroll standard ; plein écran sans max-height316px ni duplication du dataset.
3. Formules : fraction visuelle, dénominateur et unité lisibles via P6Formula ; marge vente−coût sur vente, markup sur coût, GateScore hors N/A. Pareto : montant axe gauche, cumul0–100% axe droit, noms/unités/légende/tooltip ; pas de série simulée.
4. Excel/import : fichiers de préparation clairement DRAFT ; distinguer confirmé structurellement / à revoir / non mappé / invalide. Pas de bouton Confirmer l’import avant commande serveur réelle. Pas d’auto-création ou d’auto-rattachement par nom.
5. Commerce : Offres & devis, Nouvelle commande ; termes backend historiques peuvent rester. Adresse par pays choisi ; fallback manuel conservé.

Les acquis Golden actions0/1/2+, overflow2+N, toolbar, dark tokens, filters header et navigation concise restent obligatoires. La conformité de ces primitives ne vaut pas livraison de tous les workflows LOT6B.

## LOT6B — hiérarchie locale finale, obligatoire

Sidebar = modules. Sous-navigation = fonctions métier. Tabs = objets étroitement liés. P6ViewSwitcher = représentation de la même donnée ; ne jamais traiter Cartes/Tableau comme navigation métier. Commerce : Cockpit / Organisations & contacts / Opportunités & AVV / Offres / Commandes & contrats / Prévisions. Sous-navigation native select en dessous de1280px ; six destinations métier sur desktop.

Organisations & contacts : deux sous-tabs Organisations/Contacts, quatre KPI maximum et toolbar Golden ; pas Pilotage/Analyse/Alertes permanents. Cockpit : Synthèse/Analyses/Alertes. Filtres avancés repliés ; filtres colonnes et recherche restent opérationnels. Aide identifiée, riche dans drawer, fermable clavier. Une action primaire seulement quand réellement autorisée et service actif.

Projet : vues locales regroupées Vue d’ensemble / Exécution / Performance / Référentiel ; liens d’objets liés repliés, aucune page supprimée. GoldenKpi min-w-0 et contenu flex-1 évitent l’overflow mobile. Les meilleurs comportements Project restent la référence.

## LOT6B — shell visible obligatoire

Navigation principale concise dans l’ordre Founder validé ; sous-navigation locale Commerce/Projets, autres chapitres réutilisés sans refonte. Zone Administration/Aide/Profil séparée. Logos officiels BrandMark clair/sombre inchangés, wordmark 160 px dans zone 128 px et symbole officiel 44 px en mode réduit. Tous les liens possèdent une destination existante ; AI désactivé et expliqué, pas de lien mort.

Headbar commune aux pages : organisation active, breadcrumb spécifique (jamais Cockpit pour workflow imbriqué), lien contextuel vers workflow autorisé, recherche de navigation Ctrl/Cmd+K, thème et profil. Ne pas présenter la recherche de navigation comme un moteur de recherche de données global déjà livré. Golden absent en tenant, absent et route404 pour non-Founder. Sidebar mobile = dialogue, focus trap/restauration, Escape, fond et scroll bloqués ; expanded/collapsed conservés sur desktop. Scrollbar sombre raccordée aux tokens Golden, sans bande blanche.

## État actuel — LOT5 activé et accepté — 2026-10-03

P6ONE_SAAS_V18_LOT5 = PASS (fondation). GO humain reçu ; candidat exact B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2 appliqué seul à eqoddpmvxxfykumnvill le 2026-10-02T22:21:54Z UTC. Backup privé courant/restore141tables/PG17.6/replay264cellules/refus réapplication/rollback exact PASS. Installation : 8tables,14fonctions privées,3RPC INVOKER,9triggers,12policies restrictives. Invariants Auth/Profile/MFA/registry/memberships/subscriptions/invitations/Storage/ACL pré-post intacts.

Recette LIVE : RPC8profils/anon,6directions cross-tenant/read/write/UUID/Qualité RPC DENY ; catalogue8versions/33features et secondread ; ChromeA/B/C3/3/F5/Golden/quatre tailles lightdark ; Founder réel plateforme3tenants et chacun en scope tenant sans voisin, MFA existant conservé. 170/170 tests impactés, TSC, ESLint ciblé, build, diff PASS. Aucun abonnement ni contrat/garantie QA attribué : A/B/C restent v2/399-249-149annuel/utilisés5-4-1/réservés0. Tests positifs du lifecycle et des mutations : PG17.6 LOCAL, pas de mutation commerciale positive distante. Education DRAFT et IA PLANNED/non exécutée ; Stripe/Resend/Vercel/LOT6 non commencés. Détails et limites : [activation LOT5](P6ONE_V18_LOT5_ACTIVATION.md). Les blocs pré-GO ci-dessous sont désormais historiques, pas l'état d'activation.


## LOT5 — décisions finales ACTUELLES — 2026-10-02

Ce bloc remplace les décisions commerciales LOT5 antérieures. Garantie **12 mois**, Education **7,99 € TTC de travail**, licences contractuelles distinctes des limites techniques. Anciennes valeurs 24 mois / 8,99 € et SHA C42CCE4F… / 79D709… OBSOLÈTES : ne pas appliquer.

Candidat final unique : `candidates/P6ONE_V18_LOT5_SUBSCRIPTION_CANDIDATE.sql`.
SHA-256 : `B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2`.
Rollback : `candidates/P6ONE_V18_LOT5_ROLLBACK.sql`, SHA `586F4BEE183D079114D452FA509D0A2B7ABDABACBD6E45D376A19D6C114CA6A7`.
LOT0–4 PASS conservés ; LOT5 IN_PROGRESS pré-GO. Aucun SQL LOT5 distant, aucun LOT6.

Mon abonnement vient en premier sur surfaces tenant, source version/cycle souscrits. Comparer les offres ouvre volontairement les cartes ; F5 referme comparaison. Ancien tarif explicitement étiqueté. Licences utilisateurs FR, quota inconnu = Non disponible / Contrat non renseigné, pas 50 inclus gratuits. Solo carte aucune mention IA ; Education799TTC + astérisque éligibilité et statut préparé. Pro Recommandé ; accents contrôlés, 4 offres. Tables P6DataTable/P6TableToolbar Golden : count/export/copy/fullscreen/search/sort/header filters, dark subtil, Actions0/1/2+, +N2. Aucune toolbar concurrente ni bouton checkout/verification/extra IA mort.

## Historique conservé — les anciennes décisions LOT5 ci-dessous ne font plus foi

## Consolidation commerciale finale — 2026-10-02 (fait foi)

Quatre cartes premium à accents contrôlés : Solo individuel, Pro recommandé, Business organisation 360°, Enterprise contrat. Toujours distinguer catalogue PRÉPARÉ, prix de lancement, standard FUTUR et tarif de version réellement souscrite. Garantie 24 mois sous condition, pas de wording juridique définitif. Mensuel/Annuel Golden ; aucune mutation d’abonnement par toggle. Bénéfices métier 2 + +N exhaustif. Matrice = P6DataTable, catégories/sous-capacités, valeurs Inclus/Non inclus/Prévu/Selon contrat, recherche/tri/filtres header/Export/Copier/fullscreen réel. Les modules inclus ne confèrent pas un rôle. Aucun CTA de paiement/contact mort : détail des capacités ou modalités contractuelles tant que checkout/contact non connecté. IA non livrée explicitement à venir.

Candidat unique révisé : C42CCE4F7003FFB9DBDA53E4E2850BC67ADC9BA399FCE8676FFA1ECF16597995. Ancien SHA 79D709... obsolète, NE PAS appliquer. Gate : P6ONE_V18_LOT5_GATE.md. Aucun SQL LOT5 distant ; LOT6 non démarré.

## Historique pré-consolidation conservé

## SEARCHABLE LARGE SELECT

Liste longue : primitive P6SearchableSelect, recherche accent-insensible sur libellé/identifiant/mots-clés, groupes UI facultatifs, état vide utile. Valeur canonique persistée intacte. Dialogue Golden borné au viewport, navigation clavier, Escape et restauration focus. Timezone = IANA, ville/pays lisibles, sept grandes zones, international conservé ; aucun UTC offset substitué.

## Commercial

P6BillingCycleToggle partagé Mensuel/Annuel, radiogroup et clavier ; ne pas confondre comparaison catalogue avec cycle souscrit. Offres à partir des versions DB, deux décimales mensuelles, bénéfices/modules en P6OverflowList (2 +N), table/toolbar Golden uniquement. Permissions/scopes restent nécessaires pour une capacité incluse.

Education : présentation professionnelle sobre, remise temporaire conditionnelle et proposition inactive explicite. Pas de bouton de vérification, checkout, notification ou paiement sans contrat réel. Quotas non définis = Non configurés ; métriques financières non connectées = Non disponible.

## LOT4 post-GO 2026-10-02 — règles figées

Les cinq onglets Profile sans scroll, les champs requis *, motif non blanc sans minimum artificiel, toolbar complète, actions 0/1/2+ et overflow 2 +N sont conservés. Persistance thème/préférences confirmée par UI et F5 ; EN/ES signalés partiels, aucun faux réglage notification. Founder partage la même page, statut Actif et autorité plateforme distincte sans membership artificiel. Avatar utilise uniquement le mécanisme existant. Aucune refonte Admin ni LOT5.

## Règles obligatoires pour toute nouvelle page/refonte — 2026-10-02

TABLE TOOLBAR partagée : RESULT COUNT, EXPORT si exécutant présent, COPY, FULLSCREEN ; cartes/tableau seulement si les deux vues existent. Pas de toolbar locale concurrente. ACTION 0/1/2+ : aucune / directe / menu. OVERFLOW LIST : deux valeurs maximum puis +N, ouvrant exclusivement la liste exhaustive de la cellule (jamais sa fiche métier), clavier/Escape/focus restore ; densité maîtrisée. MODULE TERMINOLOGY : Modules / Gérer les modules / Modules autorisés, même si les clés backend restent domain/module/scope. PROFILE TAB LIMIT : cinq, flex-wrap sans scroll horizontal, sections internes regroupées. REQUIRED FIELD : astérisque sémantique *, aucune longueur minimale arbitraire de motif, non blanc et audit conservé.

Préférences utilisateur réelles : fr/en/es (traductions EN/ES explicitement partielles/à venir), clair/sombre/système, format date et fuseau IANA. Aucun bouton de succès fictif avant activation canonique. Avatar utilise exclusivement le mécanisme existant account-avatars.

## Règles Founder actualisées — 2026-10-01

Motif * : astérisque sémantique requis clair/sombre ; obligatoire/non blanc, aucune exigence arbitraire 12 caractères. Confirmer reste conditionné au motif comme auparavant. Cellules Actions : une action directe compacte, 2+ menu trois points, zéro aucun bouton. Domaines/modules : deux visibles +N accessible pour la liste complète FR, jamais une collection illimitée de badges. Les badges de domaine ne remplacent pas les filtres d'en-tête.

Profile suit Golden et SELF : sections lisibles, états non connectés honnêtes, aucun formulaire modifiable sans service canonique. Thème local sur appareil identifié comme tel, aucune fausse synchronisation serveur. Responsive 390/768/1440/1920 clair/sombre contrôlé sur trois comptes ; tri/filtres Actions non sticky et fullscreen hérités conservés sans refonte.

## LOT3 — règle Admin finale (2026-10-01)

- Dans une table Admin, la cellule Actions rend une seule entrée compacte `…` via `P6ActionMenu`. Une suite de boutons métier dans la ligne est interdite.
- Le menu contient uniquement des commandes exécutables ou une navigation réelle ; zéro item désactivé décoratif, zéro menu vide. Les actions dangereuses utilisent une confirmation avec motif.
- La colonne Actions n’est pas sticky par défaut. Les lignes conservent la hauteur Golden, le scroll standard, les filtres d’en-tête et le fullscreen réel.
- `aal1`, `aal2`, états d’invitation et autres enums sont présentés en français métier ; les noms RPC, UUID et labels techniques ne sont pas exposés.
- Les plans courants affichent leurs bénéfices métier. Une version ancienne est identifiée comme historique sans réinjecter une promesse générique dans l’offre courante.

## LOT3 recette produit — règles confirmées (2026-10-01)

Aucune primitive Golden, Project ou RH refondue. Les actions d'abonnement réutilisent les boutons/modal partagés. Les tableaux restent header-filter/search-first, dark tokens, Actions non sticky, fullscreen utile avec pagination. Les UUID et noms de tables/RPC ne sont pas des valeurs de détails utilisateur : projection de champs métier allowlist, mappings FR et indisponibilité lisible.

L'aide différencie plateforme/organisation et explicite protections, conséquences seats, historique et audit. Audit/sessions n'offrent jamais Modifier/Archiver ; révocation session absente sans contrat audité. Plan interne ne déclenche aucun paiement. Préparation invitation n'est pas envoi.

Les quatre tailles/deux thèmes acquis LOT2 restent référence ; une preuve exhaustive des nouveaux workflows LOT3 reste nécessaire avant PASS responsive/accessibility global.

## LOT3 activation — 2026-10-01

Installation noyau SQL après GO, aucun delta visuel/primitive. Founder autorité globale n'implique jamais dataset global en contexte tenant ; contrôle navigateur post-activation people5/4/1 et plateforme11 PASS, tables Golden conservées. Libellé Founder people En attente ne doit pas être interprété comme absence d'autorité/MFA ; défaut projection à corriger dans un delta contrôlé, pas un hack UI. Détails/limites : P6ONE_V18_LOT3_CUTOVER_RESULT.md. LOT4 non démarré.

## Scope Admin — 2026-10-01

Administration plateforme + Control Plane uniquement en /platform/admin. Dans /[orgId]/admin : Administration · nom actif, KPI locaux et Seats & utilisation, une ligne tenant, aucune métrique globale. Founder conserve autorité plateforme explicitement sans élargir ce rendu. Toolbar/tri/filtres/search/dark/fullscreen Golden conservés sans changement de primitives.

## LOT3 — Admin / Golden V18.1 (2026-10-01)

Un header affiche « Administration plateforme » ou « Administration · [organisation] », avec autorité réelle distincte. Organisation obligatoire dans les vues globales. Un seul bottom-entry sidebar selon contexte. Les pages héritées ne sont pas déclarées refondues.

Colonnes sortable : bouton clavier, aria-sort none/ascending/descending, reset au troisième clic. Filtre depuis header : texte, statut, date, nombre, rôle, plan, organisation ; Escape ferme et restitue le focus. Rechercher reste transversal ; pas de bloc filtres redondant. Les filtres/export sont explicitement limités au lot serveur chargé lorsqu’il y a pagination serveur.

Réutilisation Golden LOT2 : toolbar, densité, export/copie/fullscreen, Actions non sticky par défaut, tokens dark, drawer/modal, aide. Pas de remount du dataset en fullscreen. Aucun bouton de mutation tant que le read-model/candidat associé n’est pas disponible ; cible organisation et motif obligatoires dans confirmation.

Refus de rôle : surface serveur « Accès refusé », lien réel vers l'espace de l'utilisateur, aucun tableau ni action Admin. Header et autorité distincts vérifiés dans Chrome Founder/ASTERIA. Filtre numérique minimum51 : zéro résultat avec en-têtes conservés ; reset et Escape restituent le focus. Preuves responsives/accessibilité complètes LOT3 restent à fermer, sans réutiliser abusivement le PASS visuel LOT2 pour toutes les nouvelles pages.


## Validation RH finale — 2026-10-01

- Les tables métier existantes peuvent adopter explicitement `data-p6-table-theme` sans refonte. En-tête sombre : `table-header` #1e293b, texte #cbd5e1, séparateurs #334155 ; cellules : texte #e2e8f0, surface #0f172a, hover #1e293b. Thème clair conservé.
- Les comportements métier et sticky historiques RH sont préservés ; la règle des nouvelles tables Golden reste Actions non sticky par défaut, opt-in justifié uniquement.
- Escape doit supprimer le fullscreen natif ou fallback et rétablir immédiatement le libellé « Agrandir ». Vérification Chrome finale PASS.
- Branding transparent, dimension compacte, périmètre/filtres, KPI, responsive et accessibilité acquis restent la référence. Aucun LOT3 engagé.

## Golden data display / fullscreen définitif

- Tokens globaux p6.css : table-background/header/border/row-hover/row-selected/row-focus/action/toolbar, focus-ring et fullscreen-surface ; light/dark. Pas de hover ou séparateur blanc sombre.
- Actions non sticky par défaut ; stickyActions=true explicite. Première colonne configurable.
- Toolbar unique Golden, contrôles/export/copie/fullscreen/vues homogènes et wrap responsive sans écraser les boutons ; vues clavier flèches/Home/End.
- Standard : 316px nominal selon Golden, scroll interne/horizontal et header sticky. Fullscreen : viewport réellement utilisé, toolbar/header sticky, body flex:1/min-height:0, pagination visible ; pas de limite cinq lignes.
- Même DOM/état/dataset fullscreen, sans remount ni grosse requête. Escape ferme et restitue le contrôle Agrandir ; tooltips/aria-label obligatoires.
- Gantt/planning/kanban/matrice/timeline futurs : accroître la vraie surface de travail, axes/header sticky, scroll naturel et panneau gauche ajustable si supporté. Graphiques : redraw responsive, axes/légendes lisibles, pas seulement une card agrandie. Aucune refonte de ces modules LOT2.

## Complément FINAL CLOSURE

- AUTH LOGO = TRANSPARENT BACKGROUND : dérivés light/dark edge-connected validés par assertions pixel, SHA et captures du vrai login sur wallpaper. Pas de hack blend/opacity/crop ; originaux immuables. Manifest pixel : P6ONE_V18_LOT2_LOGO_ALPHA_PROOF.json.
- Emprise Auth réduite : 120px mobile, 144px intermédiaire, 192px desktop ; centrage dans sa zone. Sidebar ouverte : largeur 160px, hauteur 128px, zone 140px ; réduite : icône officielle P6 44px, sans slogan ni wordmark compressé.
- MFA : titre « Vérification en deux étapes », label « Code d’authentification », instruction code à six chiffres dans l’application d’authentification, CTA « Vérifier le code » ; aide app associée au compte. Erreur reliée au champ, autocomplete one-time-code, focus initial. La recette réelle TOTP demeure obligatoire.
- KPI info bleu (#0369a1 light, #7dd3fc dark), success vert, warning ambre, danger rouge, neutral neutre ; quatre KPI primaires maximum.
- PÉRIMÈTRE et FILTRES sont deux fieldsets ; sélecteurs labellisés, compteur live, reset explicite ; seuls les choix autorisés sont fournis par le contexte appelant.

- Marque visible: P6ONE SaaS.
- Assets obligatoires et non modifiables:
  - thème clair: `P6ONE - App 6 Marque SaaS - Clair(7).png`;
  - thème sombre: `P6ONE - App 6 Marque SaaS - Sombre(6).png`.
- Signature: « De l'opportunité à la performance. »
- La signature n'est jamais affichée sous le logo dans la sidebar ou le header.
- Dans la sidebar et le header, le logo est seul: aucun texte `P6ONE SaaS`, aucune baseline et aucune mention `Pilotage d'entreprise…` à côté ou en dessous.
- Le logo est centré, proportionnel, lisible, dimensionné selon la largeur disponible, sans étirement ni cadre ajouté.
- En sidebar réduite, utiliser uniquement un avatar/symbole P6 officiel validé s'il est fourni. Ne jamais miniaturiser le logo complet jusqu'à le rendre illisible.
- Ne jamais recréer, modifier ou approximer le logo et ne jamais utiliser le masterbrand P6ONE seul.
- Maximum 4 KPI immédiatement visibles par écran principal.
- Golden shared components et tokens uniques; aucun CSS métier arbitraire par page.
- Une action visible doit être réellement exécutable.
- Les enums et UUID techniques restent cachés hors écrans Founder dédiés.
- États loading, empty, error, success et refetch obligatoires.
- Tables cohérentes: toolbar, filtres, tri, pagination, scroll contrôlé et fullscreen lorsque pertinent.
- Accessibilité: clavier, focus visible, ARIA, contraste, tooltips et focus trap.

Les assets officiels sont disponibles et vérifiés au LOT 2 (voir P6ONE_V18_LOT2_ASSETS.md). Les décisions LOT 1 restent historiques ; aucune substitution graphique.

- Fullscreen : flex column 100dvh, corps auto/flex:1 min-height:0, scroll vertical/horizontal, pagination hors corps défilant ; normal 316 px.
- Statuts : StatusRegistry, badge compact mono-ligne, teinte sémantique ; aucune grosse pill neutre sur les nouvelles surfaces.
- Modal/drawer : Escape, trap dans le contenu réel, restauration du focus ; tabs avec flèches/Home/End et roving tabindex.
- Login : wallpaper et logo du thème officiel ; signature et sous-texte demandés ; aucun logo supplémentaire dans la carte.
- Préférences reduced-motion respectées dans la feuille globale P6.

## LOT6A — Golden métier obligatoire

- ColorRegistry unique info/success/warning/danger/neutral, IconRegistry stable par KPI/concept. Seuils métier configurés, missing ≠ 0.
- Cartes et colonnes Solo bleu / Pro indigo / Business émeraude premium / Enterprise graphite. Couleur contrôlée et tokens light/dark, header sombre/hover sombre conservés.
- P6BusinessBadge pour mesures/licences/pricing/garantie/lien identité ; P6StatusBadge pour état canonique. Pas de statuts inventés.
- Page standard : contexte, maximum4 KPI, alertes, visuel principal, analyse, données, historique, liens, aide.
- P6DataTable/P6TableToolbar : result count, Exporter/Copy si réels, Agrandir, tri/filtre en tête ; Actions non sticky par défaut ; action0/1/2+, listes2+N.
- Fullscreen commun augmente la vraie surface de travail ; same dataset, body flex/scroll, axes recalculés pour graph, pagination et toolbar/header accessibles.
- Catalogue Golden montre contrats métier/KPI/glossaire et illustrations explicitement locales. Aucun widget non livré annoncé actif.
- Les meilleurs Projects/RH sont réutilisés, pas reconstruits. Local navigation et cross-links sont planifiés LOT6B–E.

## Golden UI & Interaction Convergence — 2026-10-08

- `P6ONE_GOLDEN_UI_INTERACTION_STANDARD.md` devient la référence transverse d’interaction pour Admin, Commerce, Projets et les modules futurs.
- Dates, nombres, devises, pourcentages et unités passent par les formatters `src/lib/p6-ui` ; aucun formatter de page concurrent.
- `P6WorkflowSelector` change de sous-processus ; les tabs restent réservés aux dimensions du même objet ; `P6ViewSwitcher` change uniquement la représentation d’un dataset.
- La carte Golden est mondiale, fondée sur ISO 3166, avec drill-down Monde → Continent → Pays et recentrage par filtre, sans géocodage tiers au runtime.
- Ressources, RH, Compétences, Qualité, Risques, Finance, Documents, Pilotage et P6ONE AI doivent consommer les primitives communes. Les variantes locales de CSS, actions, fullscreen, formats ou couleurs sont interdites sans extension du contrat commun.
- Toute action visible est active ou cachée ; `VISIBLE_BUT_INERT = 0`.
