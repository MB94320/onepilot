# Contrat de convergence Golden — V2, 26 octobre 2026

Source directrice :programme V2 conservé intégralement dans P6ONE_PROGRAM_MASTER_L0_L12.md. Références acquises :Admin,Commerce,Projet,Qualité ;contrats techniques détaillés existants P6ONE_CANONICAL_UI_BASELINE_V1.md et P6ONE_V18_GOLDEN_BUSINESS_COMPONENTS.md. Le V2 prévaut sur les dispositions historiques incompatibles.

- Comparer les rendus navigateur réels par famille aux mêmes dimensions ;importer une primitive ne prouve pas le rendu. Aucun nouveau design RH.
- Matrix-first :cellule simple directement éditable en1–2clics,lot transactionnel,annulation,erreur locale,clavier,état dirty,contexte F5 ;drawer pour opérations complexes seulement.
- Table :recherche,tri,filtres typés,données énumérables du périmètre autorisé,multisélection si applicable,pagination,scroll interne,colonnes sticky pertinentes.
- Actions :Copier→Agrandir→Exporter selon droits ;APP_EXPANDED conserve dataset/focus,pas de fullscreen natif. READ ne vaut pas EXPORT.
- Graphe :mêmes séries/unités,période/maille explicites,ISO correct,combiné+barres+courbes ;détails secondaires,aucune valeur inconnue transformée en zéro.
- Validation :preuve métier/sécurité et preuve UX distinctes ;aucun freeze tant que MAJOR/PENDING_REQUIRED subsistent.

Statut :contrat applicable ;conformité route par route PENDING.

## Précisions issues des preuves du 27 octobre

- Racine de portail du drawer résolue au montage :l’édition d’une matrice agrandie ne remonte pas son parent dans son propre overlay. Review etOnboarding représentatifs prouvés.
- Focus clavier mesuré entre les bords sticky réellement actifs,actionscomprises ;uneclasse de largeur ne constitue pas une preuve de largeur calculée. Skills mobile128px opt-in,desktop256px ;pas deCSSglobale changée.
- Matrice hiérarchique :triGolden appliqué aux feuilles dechaquesous-chapitre ;mêmes groupes/IDs et ordre des exports. Erreurs au champpartagées avec le validateurdecommande. Copier/Exporter utilisent les données serveur et restent indisponibles pendantdirty/incertitude.

## Avenant utilisateur 29 octobre — hierarchie, actions et montants

Navigation module unique, puis header/titre/description et actions ; sous-workflows contextuels apres titre, jamais une seconde navigation concurrente dans la barre module. KPI compacts, perimetre commun, puis selector de la vue qu'il controle. Le header commun place la navigation RH secondaire sous le titre sans perdre aucune destination.

P6Button et variantes Golden existantes pour toutes les actions nouvelles ; une primaire par contexte, historique/aide/details secondaires, clair/sombre et hauteur commune verifies au navigateur. Pas de CSS RH concurrente.

KPI financier agrege : une seule devise de reporting canonique et conversion attestee avec couverture. Pas de juxtaposition de devises dans une carte principale. Si gouvernance/taux manquent, valeur non consolidable explicite, ou KPI operationnel ; detail des sources par devise conserve dans table/analyse/export selon droits. Aucune substitution de symbole ni taux par defaut.

Filtres enumerables : valeurs distinctes du dataset autorise, multiselection OR dans une colonne et AND entre colonnes/bornes, valeurs textuelles canoniques dans URL, aucune autorite derivee. Portail borne au viewport ; panneau reste utilisable quand le tableau change de hauteur.

## Dernieres corrections Founder29oct — remplacent les choix visuels precedents

- Sous-vues RH exclusives : selecteur Golden, pas de nouveaux onglets segmentes. Meme composant dans pages et formulaires ; navigation module conserve sa responsabilite.
- Perimetre de page : recherche visible et champs avec titre, chacun lie a la source du tableau/analyses. Grilles imbriquees ne doivent pas comprimer quatre filtres dans un quart de largeur. Valeurs proposees issues du dataset autorise.
- Un perimetre actif rend inutile un second bandeau Recherche et filtres dans chaque tableau. Les filtres de colonnes restent utilisables. Les anciennes recherches locales actives restent effacables ; les filtres specifiques non migrables ne sont jamais supprimes silencieusement. Drawer/modal ont leur scope propre.
- Supprimer les phrases procedurales repetitives (Vue essentielle, explication Copier/Expand/Export, Les filtres pilotent...). Les definitions/source/couverture utiles restent consultables dans aide contextuelle ; alertes et inconnus metier restent visibles.

## Dernier arbitrage Founder29oct — descriptions directes

Le bouton d'aide ajoute aux tableaux est retire. Une courte precision metier utile est affichee directement sous le titre/barre du tableau, avant les donnees, avec la meme primitive et typographie partout. Les phrases procedurales restent supprimees. Aucun drawer d'explication pour lire une definition de tableau. Cet arbitrage remplace la proposition precedente d'aide contextuelle pour les legendes de tableaux.


### Avenant utilisateur 29/10 — catégories, identités et listes longues
Toutes les colonnes catégorielles suivent le même rendu : origine, type, famille, nature, canal, méthode, stratégie, profil, etc., y compris les référentiels configurés. Les codes et libellés restent canoniques ; une catégorie conserve sa couleur entre modules et représentations. Les échelles ordinales, statuts, priorités et validations gardent leurs couleurs sémantiques. Une valeur inconnue reste neutre. Les identités primaires/premières colonnes sont en gras, y compris cartes et vues de planification. Au-delà de cinq informations, les listes de cartes/blocs utilisent un défilement vertical interne sans suppression de données. Cette dernière règle ne change pas les périmètres d’analyse.


## Précision utilisateur du 2 novembre — commandes de période compactes
Pour le plan de charge personnalisé, Vue et Du partagent le bord gauche; Du+champ puis Au+champ et navigation précédent/Aujourd’hui/suivant occupent une même ligne desktop/tablette, avec reflow mobile sans overflow. Le résumé conserve période et couverture explicites, détails secondaires. Aucune modification du moteur ni des preuves métier acquises.


## Précision du 2 novembre — couleurs des listes et statuts
Toutes les listes catégorielles sont concernées, dans tableau/cartes/Kanban et projections. Couleurs gouvernées communes par valeur canonique et contexte de catalogue, stables entre langues/représentations. Les variantes de présentation distinguent les phases sans changer leur sémantique métier (brouillon neutre≠validation, inconnu neutre). Un wrapper local ne doit pas contredire le registre commun. Références nominales contrôlées étendables dans CategoryValueColorRegistry; aucune génération aléatoire de couleurs ou réussite déduite. Audit navigateur exhaustif encore requis; preuve bornée RH/Commerce du2novembre acquise.


## 2 novembre — unités nominales
Les unités sont des catégories, pas des alertes. Namespace measurement_unit commun aux tables/cartes/propriétés: heurebleu,jourviolet,demi-journéecyan,ETPturquoise; codes et aliases stables. Aucune conversion ou valeur modifiée, inconnu neutre, absence de référence jamais convertie en zéro.

## 2 novembre — formulaires et statuts canoniques

B prioritaire: P6Drawer/GoldenDrawer, GoldenFormSection, champs/selects/dates/boutons existants; labels associés, validation par champ, loading/disabled expliqué, annulation sans perte silencieuse, largeur compacte et responsive, thèmes et focus. Édition directe pour cellules simples; workflow structuré pour opérations complexes. Aucun nouveau moteur de formulaire. Badges: code canonique via semanticValue, label affiché inchangé; manager/provisoire distincts sans approbation implicite, inconnu neutre. P6DateInput affiche FR et conserve ISO au contrat. Conformité exhaustive A–E en cours.

## 2 novembre — footer et lecture seule des formulaires
ResourceFormShell raccorde P6FormFooter et dirty guard commun. Plusieurs intentions de sauvegarde restent des boutons submit explicites vers le même formId; chargement seulement sur intention active, toutes écritures bloquées pendant requête. En lecture seule: aucun Save, champs désactivés; contenu consultatif/historique après formulaire hors fieldset désactivé pour garder Agrandir utilisable selon READ. Annuler/Fermer/Échap passent le guard, dates FR au champ et dans historique; ISO/RPC inchangés. Preuve Absence IAB bornée, famille B globale toujours ouverte.

## 2 novembre — dates générées et annulation de contexte
L’inventaire de dates inclut les helpers type={type}/field.kind, pas seulement les littéraux type=date. Annuler une matrice doit aussi vider le texte invalide local n’ayant produit aucune valeur ISO; le nombre de changements canoniques ne suffit pas à désactiver cette action. Un changement de catégorie qui remonte un formulaire passe la même confirmation Golden que sa fermeture. Taille du shell optionnelle selon volume de champs; défaut existant préservé. Preuves IAB bornées, certification Form globale ouverte.

## Assistant global et périmètres — 2 novembre
AccèsIAheaderdiscret,icôneexistante,drawercompactagrandissable,historique,nouvelleconversation,clavier/FR/clair-sombre/mobile. Sourcesetactionscompactes; aucunlogo/widgetparallèle. Le ResetGoldenrestedisponiblesansfiltrecanoniqueactifpourviderunbrouilloninvalide;aprèsResetlefocusrevientàRecherchedanslemêmepanneauconnecté. PérimètreTempsraccordéauP6FilterBaravecchampsnommésetuneseulerechercheliéeauxlignes/KPI;pasdebandeauTabledupliqué. Échantillonsautresmodulesencoreouverts.

## Rappel MasterDEMO360 reçu03/11/2026
Les surfacesFinance/GED/Pilotage/IAadoptentlecontratGolden(AdminpuisCommerce);primitivesprésentesneprouventpaslerendu. Préversionvisibleavantcertification,lienssourcesdiscrets,étatsKPIabsentsnonzéro,couvertureetpérimètreidentifiables. PilotelegacymultiKPIetfiltresrapports:aucunefamilleGoldencertifiéeparlesseulsraccordsP0.

## Échantillon documentaire — 3 novembre
Le catalogue partagé réutilise P6FilterBar, P6WorkflowSelector et P6ViewSwitcher: reset au même emplacement, filtres nommés, valeurs canoniques préservées, libellé Graphiques unique, pas de tutoriel massif redondant. Badges nominaux par namespace commun et inconnus neutres; identité primaire en gras. Preuve bornée dans le registre; détail/alertes/pagination, sécurité Export et autres consommateurs restent à recetter.

## Barre de contenu et autorité GED — 3 novembre
Copier/Agrandir/Exporter dans la barre du contenu, pas dans le header page. VueTableau/Cartes reste accessible par retour à la ligne lorsque le lienCSV préparé apparaît à390px. Politique Export opt-in:aucune déduction depuisREAD;Expand consultatif indépendant. Les consommateurs horsprovider gardent leurs gardes. Échantillon Chrome positif réel, pas certification globale de famille.

## V2 — aide contextuelle et slot de header
GoldenHeader.guidance et sesadaptateurs P6PageHeader/PageHeader placentlerésuméutilesousletitre/actions. PageHelp/CompactHelp/P6Help réutilisentP6InlineGuidance:explicationcourtevisible,détailsmétiernativementrepliablesdanslapage,listeslonguesviaP6ListViewport;aucundrawerdeguide.26occurrences/23fichiersconsommateurssourceaudités,18fichiersmigrés. `node scripts/check-golden-conformance.mjs help-placement` vérifiecontratsourceuniquement;preuvevisuelleperroute/thème/viewportresteindispensable. PropriétécopyREADexplicitedansP6ExportPolicy;anciennefallbackconservativepréservéehorsmigration.

## Founder V3 — preuve bornée du 3 novembre 2026
Directive intégrale: P6ONE_FOUNDER_DIRECTIVE_V3_20261103.md. Chrome5 réel rétabli, F5 stable sur le deltaCompte. Pro v5 publié après GO conditionnel exact:24,90/mois et249/an;Solo9,90/99,Business34,90/349,Enterprise devis. Les5abonnements existants,16anciennesversions,8ancienstarifs,garanties,plans et317policies conservent leurs empreintes;ACL/owner/securityconfig RPC inchangés. Retourarrière etidempotence testés surTEMP avecROLLBACK. Compte séparé ducatalogue:Business360v2reste399/an,bénéficesetmodulescanoniquesconservés. SélecteurGoldencompact dans mêmeGoldenControlRow queProfil/Abonnement/Préférences,4vues,clavier et6formats vérifiés. Projet:résumé36px desktop/52pxmobile,formREADsanssave;3typesCommercialDocumentscouleurs distinctes. Preuvesréellesbornées,aucunfreeze global. NEXT_EXACT_ACTION:Poursuivre G1: autres aides/headers parmi23consommateurs; réviser le vocabulaire technique restant. Puis corriger le comparatif de capacités Abonnement encore fondé sur ancien décodage scopes/bénéfices plutôt que sur le registre de fonctionnalités. Quatreoffres/prix et sélecteurCompte sont acquis sur leur delta; ne pas les rejouer sans impact. DEMOcredential resteBLOCKED; FX positif gouverné et recettesRH restentouverts.

### Qualification finale des captures du delta Compte — 03/11/2026
La primitive de capture renvoie du JPEG, parfois avant la peinture du nouveau viewport lors d’actions trop rapprochées. Cinq anciennes images ont été requalifiées non probantes pour leur résolution; leurs données métier ne sont pas invalidées. Treize captures définitives, prises après observation de l’état, contrôlent le rapport de dimensions et le thème réel: six pour le sélecteur Compte, six pour le catalogue et une pour le cycle annuel. Source: `qa-20261014/v3-confirmed-browser-captures-20261103.json`. Utiliser les fichiers `*-confirmed-*.jpg`; ne pas reprendre les anciens PNG de ces cinq cas. Aucun autre PASS ni freeze modifié. Typecheck final et lint des neuf fichiers du delta: exit0. Index maître:142preuves. Suite exacte dans PROGRAM_STATE, sans réapplication du SQL déjà autorisé/exécuté.


## Founder V4 — vertical slice Abonnements, 03/11/2026
La page est complète uniquement après données/calculs/workflows/permissions, composants Golden/actions/icônes/tables/filtres/badges/graphiques/cartes/formulaires/aide/sélecteurs, thèmes,390/768/1440,états vides,F5/navigation et preuves. Une famille exige tous ses consommateurs;un module toutes ses routesV1. Ordre:Abonnements puis Commerce,Projet,RH,Qualité,Finance,GED,Pilotage,IA et Admin/Profil/Sécurité;DEMO360 et L0-L12 conservés. Aucun freeze par correction isolée.
GO exact V4 reçu et exécuté uniquement sur ONEPILOT eqoddpmvxxfykumnvill:RPCget_public_plan_catalog enrichie des33définitions/allocations/disponibilités existantes. SHA256approuvé c6f28b8cc3bfb9839f6ae8301ecde05e9c38344e4640dd415f8b2628bd6ecb72. Fichier physique réaligné sur les octets approuvés après transformation Windows des fins de ligne;aucun SQL exécuté avant concordance exacte. Idempotence et retour arrière exact TEMP/ROLLBACK acquis. Quatreoffres préservées;plans4,versions17,prix9,abonnements5,entitlements295,features33,grants0,garanties0:empreintes identiques avant/après. Policies317public+4storage etACL/owner/config inchangés. Aucuneautreécrituredistanteautorisée.
Comparateur:GoldenTable;source canonique feature_catalog/allocations de la version approuvée;plus aucune inférence depuis scopes legacy ou texte des bénéfices. IA prévue non disponible, services sur devis/contrat;une attribution ne crée aucun droit individuel. Métadonnées de disponibilité commerciale ne valent pas certification E2E de chaque domaine.
Utilisation:raccord normal à canonical_tenant_seats SECURITY INVOKER aprèshas_organization_role(owner/admin),incluant l’autorité plateforme existante. Chrome normal/F5:50limite technique,5utilisés,0réservés,45disponibles;pas de licences achetées déduites. Reader partiel interdit de total organisation. Correction du diagnostic:la source existe;la première inspection multi-statement n’avait montré que son dernier résultat. Aucun changement SQL/droit nécessaire au raccord.
Autresdeltas:libellésFR/aide compacte/version souscrite visible;KPIAccès datés etéchéances futures;READ/Copier distinct d’EXPORT et administration;empty-stateGoldenTable visible sur mobile;contrôles etscrollbars natifs suivent le thème.18tests ciblés ettypecheck PASS;recette complète33features/4sous-vues etpermissionsréelles encore ouverte. InstabilitéCDP/HMR ponctuelle:nepasvalider uneinteraction interrompue ni unancienclichérapide décalé. VoirPROGRAM_STATE pourNEXT_EXACT_ACTION. Abonnements,RH,L12=NOT_READY.


## Founder V5 — reprise opérationnelle du 04/11/2026
Priorité Abonnements puis RH et familles Golden;Commerce/Projet/Qualité,Finance/GED/Pilotage/IA,DEMO360etL12 restent requis. Voir PROGRAM_STATE pour le delta exact. Catalogue4offres,33capacités/CSV etlicences50/5/0/45 conservés,non rejoués. Aucuneécrituredistantesupplémentaire.
Actions/formulaireCompte rationalisés:une primaire,boutonsGolden,informationpaiement compacte,formulaireP6BusinessForm avecmotifobligatoire etabandonprotégé.6formats390/768/1440clair-sombreobservés;Continuerconserve/Abandonnerferme;sanssoumissionmétier. FiltreCompte migréversP6ColumnFilter,datesfiltréessurISOsourceetaffichéesFR;typesPASS,preuveaprèsdernierHMRouverte.
CandidatAuthGuard6301NONINTÉGRÉ:conditionportailsnon satisfaite,drawerGoldenréel sousbody horsconteneurmasqué/inert. Ancien42eainchangé.9testsinitiauxneprouvaientpasportails. OptionAcomplexe(chaqueportail/effet/focusdoitêtresuspendu);optionBpréféréeenpréparation:étatmémoireborné,sansDOMretenu,nistoragepersistant,aucunerestitutionavantvalidationdumêmecontexte,clearàtoutrefus/changement.14testsduvaultisoléPASS;pasd’adaptateurd’événementsréels,pasdenouveauGOd’intégration,pasdePASSAuthGuard.
BancRH3003:sessionWriterQA Aexistante retrouvée,serviceslocauxactifs;transactionREADONLYdansbasep6one_resources_hr_20261022confirme171+2ressources. Pasdegrant,fixture,Auth/MFA/RLSouNOVAmodifié. Compte/RH/L12NOT_READY;leslotssansdépendanceguardcontinuent.


### V5 — sous-lots Compte puis références RH, 04/11/2026
Compte : filtre de colonne migré vers P6ColumnFilter et son vrai contrat (intervalles dates sur ISO source, valeurs affichées FR). Panneau observé dans les bounds à390px, Reset/Échap/focus corrects ; F5 conserve Analyses d’usage. Table personnelle vide sous Founder : accès plateforme explicitement distingué d’une attribution personnelle. Multisélection sur données peuplées, acteur restreint, Copier image et revalidation restent PENDING ; aucun Abonnements Golden PASS.
RH : deux sites homonymes réellement observés dans Nouvelle ressource. Le helper referenceOptionLabel affiche les codes déjà autorisés sans changer la valeur/id. Cinq listes dans chacun des deux formulaires création/modification en bénéficient. Huit placeholders anglais francisés et description technique retirée. Writer QA A : listes sans doublons, sélection d’un site dans le brouillon, Continuer puis abandon explicite ; modification d’une ressource synthétique chargée sans modification ni sauvegarde. Rendu1280sombre/création,390sombre/modification,390clair/création. Typecheck PASS. Lint :28erreurs/3avertissements existants avant et après, aucune régression diagnostique (décalages de lignes exclus) ; helper propre. Pas de replay CRUD serveur.
Preuves : account-v5-canonical-filter-browser-proof-20261104.json et rh-reference-labels-v5-browser-proof-20261104.json. Matrice existante105routes/125sous-vues réutilisée. Ressources RH/familleForm/Abonnements/L12 restent NOT_READY. NEXT_EXACT_ACTION dans PROGRAM_STATE ; AuthGuard ancien inchangé et candidat mémoire non branché.


## V6 — priorité freeze RH, brouillons de dates et contexte contractuel
La priorité active devient RH TRUE E2E FREEZE. Conserver les150preuves du départ;aucun ancien PASS rejoué sans impact. QA A171/QA B2 confirmés en READ ONLY dans la base locale exacte;WriterQA A/sessionretrouvés. AuthGuard42ea resteinchangé et candidat6301nonintégré;aucun Auth/MFA/RLS/grant/SQLdistantmodifié.
FAIL réel :31/02/2026seule dans Nouvelle ressource ne changeait pas la valeur canonique;formulaire prétendument vierge etAnnulerfermait sansconfirmation. Correctionpartagée : P6FormDraftContext ne stocke queid/validité/epoch, jamaisvaleurs/session. ResourceFormShell/P6BusinessForm/Need incluent cedraftdansdirty;P6DateInput l’enregistre;WorkflowSelector demandeabandon avantchangersection et réinitialiselesdraftsinvalidesconfirmés. ContrôlesUIWriter:Annuler/Fermer/Échap/Continuer/changementsection/abandon;dateeffacéeau retour. 4testsdatesPASS,typesPASS,lint7sources0/0. FormulaireAffectation migré duModallegacy versShell/Footer;validation/payload/optimisticlock inchangés etdatesdutablerenduesFR. Recettececonsommateurencoreouverte.
Résumé rythme commun sans3Nonrenseigné;source inconnue→instructionContrat&temps,sansfauxzéro. Aperçu contractuel : sourceabsente→instruction précise;source0sansdevise→deviseàchoisir;source0EUR→0EUR réel,autresbasesinconnuesrestentinconnues. Aucunchampdetest enregistré,aucun moteurFX/Finance concurrent ni taux appliqué.
Preuves bornées dansrh-form-date-draft-v6-browser-proof-20261104.json etrh-contract-empty-zero-v6-browser-proof-20261104.json. Unepremièrecapturepopup1440x557n’estpaspreuveduviewport900;capturesavecclipdel’intégralitéduviewportvérifié utiliséesensuite. TouslesgatesRHrestentNOT_READY;NEXT_EXACT_ACTION dansPROGRAM_STATE. Continuerlesconsommateursetlesformulaires,sanss’arrêteràcecheckpoint.


## V7 — Contrat définitif de composition, adoption non certifiée

La V7 fixe la composition cible ; elle ne prononce pas un freeze du design existant.

| Ordre | Zone | Implémentation canonique à réutiliser | Règle |
|---|---|---|---|
| 1 | Navigation module | BusinessLocalNav, layout protégé | Avant le header, une seule navigation primaire |
| 2 | Header | PageHeader → P6PageHeader → GoldenHeader | Un titre, une description utile, action primaire et Aide à droite |
| 3 | Saisie contextuelle | P6BusinessForm / ResourceFormShell / P6FormFooter | Saisie avant les explications ; drawer seulement si adapté au workflow |
| 4 | KPI | P6KpiGroup, GoldenKpi, ResourceKpiCard | Quatre mesures utiles par défaut, jamais quatre chiffres artificiels |
| 5 | Périmètre | P6FilterBar → GoldenFilterBlock → GoldenFilterPanel ; P6ScopeFilterPanel pour les compositions spécialisées | Fermé initialement ; recherche/période/statuts/facettes réelles ; résumé et Reset restent accessibles |
| 6 | Sous-vues | P6WorkflowSelector / P6ViewSwitcher | Un niveau par responsabilité ; pas d’onglets legacy doublonnant le sélecteur |
| 7 | Contenu | P6DataTable / GoldenTable, ChartCard, matrices métier | Copier/Agrandir/Exporter près du contenu ; READ ne devient pas EXPORT |
| 8 | Aide | PageTutorial compact / P6Help et registre existant | Accès depuis le header, détails hors du flux principal |

P6PageShell est l’enveloppe existante à consolider, pas une deuxième implémentation à créer. Ses enfants n’imposent pas encore automatiquement cet ordre. BusinessWorkflowNav est aujourd’hui attaché à PageHeader : son placement avant les KPI reste un écart à migrer explicitement, sans perdre la navigation entre routes.

Les tokens existants sont dans p6-ui/typography, GoldenPage et les registres business/semantics (couleurs, icônes). Étendre ces sources après inventaire des consommateurs ; aucune palette, typographie ou bibliothèque concurrente.

Delta livré : GoldenFilterBlock n’impose plus defaultOpen. Contrôles réels Absences : fermé, ouverture, recherche donnant une ligne, repli sans perte du filtre, Reset rendant quatre lignes, F5 fermé. Cette preuve n’est pas une certification de tous les consommateurs.

### Aide — livraison en deux temps

Pour chaque route de la matrice existante, le plan de guide reprend : objectif ; prérequis ; lecture des données ; filtres ; créer/modifier ; workflow/statuts ; calculs et couverture ; droits ; erreurs ; bonnes pratiques ; FAQ ; liens métier. Réutiliser HelpRegistry et PageTutorial, avec contenus séparés de la composition React. Phase 1 : chapitres et accès utiles ; phase 2 après convergence : exemples vérifiés, captures et vidéos courtes. Les vidéos non requises ne bloquent pas le freeze RH. Aucun guide détaillé n’est déclaré rédigé par ce seul plan.

### Gate et dette observée

Le gate existant scripts/check-golden-conformance.mjs est conservé, pas dupliqué. Exécution V7 : cinq tests passent, un échoue avec trois constats Compte (filtres de colonne, cellule principale, recherche en premier). La source Compte n’a pas changé dans ce delta. Déterminer les vrais écarts et les limites du contrôle source ; ne pas rendre le gate vert en supprimant les assertions. Le rendu réel et les permissions restent obligatoires.



## V8 — GO reçu, préflight FX arrêté, aucun SQL persistant

Le GO conditionnel du 04/11/2026 est reçu pour les deux SHA exacts V7. Backend local Docker Desktop, label et base vérifiés ; schéma, fonctions monétaires et tenant QA FX V7 initialement absents. Les essais transactionnels échouent sur canonical_access_grants_permission_key_fkey : EXPORT n’existe pas dans le registre canonique. Le candidat préparé était incorrect sur ce point. Aucun schéma seul, tenant, plan, entitlement, membership ou grant n’a été conservé. QA A/B restent à 171/2 ressources. Le rollback manuel et l’idempotence n’ont pas été atteints ; ne pas les marquer PASS. Un snapshot après échec est sauvegardé, sans le faire passer pour une empreinte avant/après de l’essai.

Révision préparée seulement : fx-v8-isolated-tenant-forward-20261104.sql, SHA9a2ea31ee0522a4570f15d5fe30685e04181778ca844a01bd4e64d14876d3e62. Trois refus invalides deviennent SHARE, permission canonique existante ; contrôle applicatif EXPORT séparé, aucun nouveau droit d’export. L’ancien candidat et son hash restent inchangés. Nouveau GO ciblé demandé car le seed change ; aucune exécution V8 autorisée par le GO V7.

Suivi V7 désormais consigné : Reset partagé remet à zéro la date invalide et le focus, 4→2→4 lignes ; quatre tests helper homonymes PASS ; typecheck95212 et lint35935 PASS ; contrôles brouillon Entretiens, Candidature, Catalogue/Validation compétences sans mutation. Recrutement : KPI, périmètre puis sélecteur, descriptions compactes. Preuves bornées ; tous formats, rôles et consommateurs restent à clore.

Le dernier contrôle navigateur a été rejeté par la revue automatique faute de capacité d’usage : reset du viewport et marquage de l’onglet non exécutés. Pas de contournement. Vérifier de nouveau l’intégration officielle avant recette. L’IAB Founder3000 avait atteint la connexion normale ; aucun login ni JWT artificiel créé.

RH/Golden/DEMO/L12 NOT_READY. Voir PROGRAM_STATE pour reprise exacte et rh-fx-v8-preflight-stop-receipt-20261104.json pour le blocage. Continuer les travaux indépendants, ne pas réexécuter le candidat V7 et ne pas appliquer partiellement.

## V9 — reprise du 10 novembre 2026

P6PageShell accepte une composition ordonnée header, formulaire, KPI, périmètre, sélecteurs et contenu. La navigation primaire reste dans AppShell. Compétences et Entretiens l’utilisent. Leurs six configurations de viewport/thème ont été mesurées sans débordement global. L’adoption générale reste ouverte.

La composition ordonnée est également observée sur Recrutement et Onboarding. Besoin Staffing réutilise ResourceFormShell et garde les exigences consultables hors des champs désactivés en lecture seule.

## V10 et V10.1 — reprise Founder du 10 novembre 2026

Qualité / Actions suit l’ordre header, KPI, périmètre, sélecteur, contenu. Vérification navigateur après le delta en attente.

Voir [FOUNDER_V10_RESUME_20261110.md](FOUNDER_V10_RESUME_20261110.md).

## V10.3 — audit des formulaires et actions

La matrice existante porte `V10_3_FORMULAIRES`, `V10_3_SURFACES_ACTIONS` et `V10_3_VERDICT`. Le repérage source associe à chaque route des candidats identifiés par fichier et composant. Un marqueur statique reste une piste de recette. Confirmer la sous-vue, les variantes conditionnelles, les champs encapsulés et les actions de chaque composant.

Pour chaque FORM_ID, consigner la coque et le pied de formulaire, les champs, sélecteurs et dates, la validation, les actions et leurs variantes, positions et icônes, le français, le mode lecture, les brouillons, les permissions, le clair/sombre, le responsive, le clavier, F5, l’audit et les références des tests. Chacun de ces critères reste PENDING tant que sa preuve individuelle manque. Les preuves acquises demeurent dans les colonnes historiques.

Placer l’aide et les actions de page à droite du titre. Le pied de formulaire regroupe Annuler ou Fermer, Enregistrer, puis Soumettre ou Valider quand applicable. Copier, Agrandir et Exporter restent au niveau du tableau ou graphique concerné, selon leurs permissions propres.

FORM_GOLDEN_PASS exige les preuves métier et navigateur à 390 × 844, 768 × 1024 et 1440 × 900 dans les deux thèmes. MODULE_GOLDEN_PASS exige toutes les sous-vues et tous leurs formulaires requis.

## Précision du 10 novembre — ordre des actions du header

À droite du titre, le DOM suit l’ordre Aide, actions métier secondaires, puis action principale ouvrant le formulaire. GoldenHeader reçoit Aide via helpAction. P6PageHeader transmet cet emplacement et place le point d’insertion P6PageActions après ses actions secondaires. PageHeader transmet le même contrat. Copier, Agrandir, Exporter et les actions de ligne restent rattachés au tableau, au graphique ou à la carte. Le rôle et le workflow décident si une action métier existe. L’ordre du DOM est également l’ordre de navigation clavier.

## V15 — Contrat de composition exécutable

- Dans le shell structuré, l’ordre DOM est navigation, header, formulaire contextuel, KPI, périmètre, sélecteur et contenu. Un emplacement absent est omis. Dans l’espace tenant, la navigation module de la coque parente est déjà en place. Réserver le slot navigation à une composition qui fournit sa propre navigation module.
- Le header rend Aide, actions secondaires et action principale dans cet ordre. Le portail des actions du workflow aboutit dans le dernier emplacement. Les actions d’un tableau ou d’un graphique restent sur leur surface. Un drawer ouvre son dialogue via son portail et conserve le point de montage logique du formulaire.
- Les anciennes pages gardent leur rendu pendant la migration et portent un marqueur legacy. Le marqueur structuré décrit la composition. La conformité reste liée au DOM, au comportement, aux droits et aux mesures.
- Recette : scripts/verify-v15-golden-browser.mjs lit la matrice existante. --matrix-only compte ses entrées et --self-test exerce la sonde dans Chrome isolé. Pour la reprise Writer, utiliser --org qa-rh-a --only /rh/charge --staffing-writer --wait-login. Saisir la connexion dans la fenêtre Chrome ouverte. Le runner conserve le contexte uniquement en mémoire. --captures accepte un répertoire de captures et --bindings associe les routes paramétrées à des identifiants de fixtures autorisées.
