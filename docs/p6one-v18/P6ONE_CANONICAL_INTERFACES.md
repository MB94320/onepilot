# Interfaces canoniques P6ONE — programme L0–L12

État : contrats existants indexés / complétude transverse PENDING. Aucun nouveau
master n’est défini par ce document. Les preuves détaillées restent dans les
registres de lots. Identité commerciale : P6ONE ; repo application historique
`C:/projets/onepilot`, site public distinct `C:/projets/p6one-web`.

| Vérité / producteur | Contrat existant | Consommateur / limite |
|---|---|---|
| Tenant/organisation/identité/permissions Admin | IDs canoniques, membership et décision `p6one_authorize` | Tous domaines ; un rôle ou entitlement seul n’accorde pas de droit RH confidentiel. |
| Personne/Ressource RH | `hr_employees`, création/édition transactionnelles existantes | Projet/Staffing/Temps ; `user_id` uniquement par canal Admin, jamais formulaire RH. |
| Contrat/capacité RH | Contrats datés, rythme, calendrier et référence temps plein applicables | `resourceWorkloadEngine.ts` ; conversion individuelle avant agrégation, aucune constante universelle. |
| Projets | IDs du Projet canonique et tâches feuilles planifiées | RH ne crée pas un Projet miroir ; besoin Staffing lié par ID. NOVA lecture seule. |
| Affectations/Staffing | RPC et besoins canoniques existants | Projet projette affectation/capacité/disponibilité ; pas de master secondaire. |
| Temps | `hr_time_activity_entries`, sauvegarde transactionnelle et approbation indépendante | Réel RH/Projet ; Finance valorisera le temps approuvé avec coût daté, pas l’inverse. |
| Absences | Workflow et projection capacité bornée existants | Staffing/Projet ne reçoivent pas motifs privés ou pièces médicales. |
| Compétences | Catalogue canonique 829, IDs partagés, auto-évaluation distincte du validé | Matrice RH, exigences Projet et matching ; Review/Tutorat ne valident pas automatiquement une Skill. |
| Recrutement | Besoin/candidature + RPC `p6one_hr_recruitment_command` | Lien exact vers Ressource/Contrat/Onboarding ; aucune création de compte ou recherche par homonymie. READ+ADMIN pour confidentialité. |
| Parcours RH | Onboarding et Review par RPC existants ; audit serveur | Tutorat typé dans les étapes du plan existant, décision indépendante et attestation serveur, aucun niveau Skill modifié. Propositions objectifs/développement/mobilité structurées,serveur etsave/F5 acquis ;exécution distincte via Action encore indisponible dans le banc. La progression d’étapes ne vaut pas validation. |
| Coût/taux source RH | Références de contrat datées existantes | Devise nullable explicite par contrat ; Temps conserve snapshot daté et devises travail/achats/frais distinctes ; agrégats et moyennes par devise, aucun FX ou total multidevise. Finance calcule coût/marge/budget. |
| Documents/GED | Master documentaire et liens métier existants à auditer au lot GED | CV/contrat/preuve/Review référencent GED ; pas de blob ou stockage RH parallèle. |
| Action / Qualité | Objets Action, exigence et audit canoniques | Les écarts RH alimenteront une Action autorisée, aucun moteur de tâches parallèle. |
| Audit | Ledgers serveur existants/RLS, acteurs réels | Projections d’investigation bornées ; jamais localStorage ou audit synthétique client. |
| Pilotage | Projections sourcées et dictionnaire KPI du futur lot | Sources, formule, période, unité, permissions et fraîcheur ; pas de moyenne naïve ni faux zéro. |
| IA | Couche autorisée utilisateur/tenant/scope, outils gouvernés | Accès jamais supérieur à l’utilisateur ; mutation canonique après confirmation et audit. PENDING lot IA. |
| Subscription / Billing P6ONE | Moteur existant à auditer, entitlements séparés des permissions | Facturation abonnement SaaS distincte des factures métier des tenants ; vérité webhook serveur, jamais retour checkout seul. |

Cross-module et contrats manquants sont fermés par preuve au lot concerné. Une
intention d’interface n’est pas une preuve E2E PASS.

## Contrat de patch RH — intégrité des bornes, 27 octobre 2026

Ressource :champ absent = conservation ;chaîne vide inchangée = aucune clé ;date valide différente = mise à jour explicite. Null/chaîne vide ne peuvent effacer une borne enregistrée par le formulaire général ni le RPC général ;une correction de cycle de vie spécifique serait nécessaire. Aucun flag de contournement ajouté. Contrat/rythme/coût ne sont pas réécrits par ce raccordement.

Sweep statique ciblé (ne vaut pas nouvelle preuve UI) :

| Objet | Contrat relu | Observation / suite |
|---|---|---|
| Ressource / contrat | update_hr_employee_with_contract + employee_patch/contract_patch + versions | Cause dates corrigée ;17RPC/4unit et UI save/F5/date préservée PASS ciblés. Contrat préservé lors édition identité seule. |
| Affectation | payload explicite,UUIDs,filtre updated_at,trigger canonique | Numériques vides refusés avant Number ;réponse incertaine/retry à revoir en UI sansrejouerStaffing20. |
| Besoin Staffing / exigences | commande atomique,UUIDs etversion,batch exigences | Champs chargés du dossier ;volumes/niveaux explicites ;convergence sélection829 etincertitude à finirGolden. |
| Temps | TimeSaveCommand parUUIDstable,expected_updated_at,transaction | Draft IDs stables,unknown/coût nullable,verrou approuvé acquis ;agrégats legacy à qualifierdansGolden,aucunrejeu global. |
| Skills | resourceSkillBatchCommand :clés éditées seulement | undefined omis,N0explicite,targetnullintentionnel,attestationindépendante nonécrasée ;preuvesbatch conservées. |
| Absence | jsonb_populate_record(existing,p_values),version,circuitstatut | Formulaire draft initialisédepuisrecord ;repriseaprèsréponseincertaine resteàqualifier enUI. |
| Entretien / objectif | record existant fusionné parRPC,goals typés/notes conservées | Zero de stockage completed non publiable sansattestation ;resourceReviewMeasures/input acquis. Pasdeconversiond’unknownenrésultatvalidé. |
| Onboarding / tutorat | fusionrecord/versions,étapes spread,lotRPC | Champs nonédités etpayloadtutorat conservés ;pasdevalidationSkillautomatique ;preuvesacquises réutilisées. |
| Recrutement / candidat / offre / essai | commandes spécialisées,allowlists/version/UUIDstable | Évaluation/décision/offre ne renvoient pas un formulaire complet ;gates indépendantes serveur acquises. |

Le changement de borne modifie la source canonique de mobilisation consommée par Capacity/Staffing/Projet ;aucuneconventionunité,coûtFinance,calculdecharge oupermissionn’estmodifiée. LesprojectionspositivesProjet etgatesRHrestentPENDING.

27/10 — Correctifs de projection ciblés :identité seule ne renvoie pas de valeurs contractuelles dérivées;modification explicite du contrat conservée. Historique métier exclut uniquement les mises à jour de métadonnées connues;ledger brut/RLS inchangés. Resource360 Skills réutilise attestation/validité/index existants;enregistré distinct du validé,gap prouvé seulement. Recette du dernier rendu en cours.


27/10 — Besoin Staffing : sélection canonique paginée et filtrée par chapitre/sous-chapitre, N0–N4 ; CHECK canonique corrigé sans remapper le master historique. Audit des exigences raccordé au ledger Staffing existant, historique du parent ; UI save/F5 et frontières Reader/autretenant/anon PASS ciblés.

Historique avant le GO applicatif du 27/10 — Projet : p6_project_resource_scope et les deux gardes exactes installés uniquement sur banc RH. Préflight positif/négatif et Auth normal PASS, payload minimisé. Fixture READ un projet/entitlement isolé/restauration EXACTE PASS ; aucun accès temporaire restant. Le raccord UI reste PENDING car contrôle automatique refuse nouvelle route/Skills/API/export hors GO RPC ; proposition précise et question utilisateur en attente. Aucune preuve UI déduite du serveur.


## État vérifié au 29 octobre 2026 — Temps et projection Projet

- Temps canonique : `hr_time_activity_entries`, RPC existant et garde serveur existante. Conserver un projet dans le contexte URL ne donne aucun droit de saisie. Un nouveau travail positif hors affectation applicable exige une justification ; le statut reste soumis jusqu'à validation indépendante. Le réel ne comprend que les temps approuvés.
- `Ressources Temps` : personnes uniques ayant saisi dans les lignes du périmètre filtré ; identité manquante = non renseigné. `Ressources liées` : union de ces personnes avec le pool historique des affectations du projet, toutes périodes. Cette seconde population n'est pas une disponibilité ni un effectif ayant pointé.
- Coûts Temps : montants connus par devise séparée, valeurs incomplètes explicitement comptées ; aucun total multidevise ni conversion implicite. Le coût inconnu n'empêche pas la saisie des heures.
- Le GO applicatif a remplacé l'attente historique ci-dessus. Projection minimale Projet/Ressources réalisée en lecture seule sur le banc compatible, gardes et droits serveur canoniques ; exports sous intersection Projet/EXPORT et Ressources/EXPORT. Charge et matrice Skills partagées, déclaré distinct de validé/expiré/inconnu.
- Preuves positives, négatives et restauration exacte de la fixture d'autorisation acquises. Ne pas réactiver ces droits temporaires. QA3002 et NOVA inchangés : dépendance capacité absente affichée explicitement, aucun PASS positif inventé sur l'ancien schéma.
- La recette globale RH et les interfaces des prochains lots restent ouvertes. Le défaut partagé de panneau de filtre découvert le 29/10 est suivi dans le registre maître ; son correctif attend le navigateur.


## Contrat monetaire transverse — inventaire et decision du 29 octobre

Etat : contrat de preparation, pas de moteur FX nouveau ni de migration appliquee.

| Concept | Source actuelle identifiee | Contrat commun / manque |
|---|---|---|
| Money / Currency | resourceMoney.ts, currencyOptions.ts ; devises source RH nullable ; currency Projet | Montant decimal, devise source ISO4217 validee par referentiel ; zero explicite conserve, inconnu distinct. Aucun symbole substitue. |
| Reporting / consolidation | hr_settings.default_currency existe | Parametre RH ne prouve pas une politique Finance de reporting. Definir autorite organisation/reporting, date effet, permission et audit avant consolidation. |
| ExchangeRate | finance_expense_items.exchange_rate historique | Decimal strictement positif, paire source/cible, convention de cotation, date/instant, intervalle validite, source et preuve d'approbation. Default1 sans provenance ne prouve jamais un taux. Aucun service externe active. |
| ConversionPolicy | Pas de moteur gouverne complet retrouve dans les sources ciblees | Devise reporting unique, date de reference, type de taux, precision/arrondi, version et couverture ; resultat amount_target nullable, statut converti/nonconsolidable/incomplet, motif. Conserver montant/devise source, taux/source/date et politique sur chaque conversion. Total complet seulement si toutes les lignes eligibles ont leur preuve ; sinon couverture explicite, jamais faux0. |
| CostRate / CostAmount | hr_employee_contracts dates/cost_currency ; snapshots Temps | Cout source date et permissionne ; temps approuve seulement pour realise Finance. Absence cout ne bloque pas Temps. Finance valorisera sans reprendre le contrat actuel retroactivement. |
| BudgetAmount / ForecastAmount | project_financial_periods ; projectFinanceOverview.ts | Budget/prevision distincts du realise ; periode/projet/devise et couverture complete requis. Adaptateur Projet refuse deja une somme partiellement inconnue ; statut Finance global non certifie. |
| InvoiceAmount / PaymentAmount | Inventaire Finance/Commerce a completer au lot | Revenu/facture/encaisse/engage distincts, TVA et devise document explicites, liens canoniques transaction/paiement ; pas de deduction d'encaissement depuis statut de facture seul. |

Defaut Finance NEXT_LOT consigne au registre : migration202607060037 ajoute exchange_rate default1 et amount_eur default0 ; calcul recalculate_expense_report_totals utilise ces fallbacks. FinanceOperationsPage copie amount_including_tax dans amount_eur sans preuve de conversion. Ce constat source n'est pas un test de donnees reelles ; aucun SQL/code Finance modifie. Audit complet prix/devis/commandes/TVA/factures/paiements requis au lot Finance.

Temps : KPI principal remplace par personnes uniques ayant pointe, sans montant consolide invente. Ventilation source par devise conservee dans Syntheses, detail et exports permissionnes. Anciennes preuves cout/devise/audit restent acquises ; nouvelle presentation doit etre prouvee.

### Benchmark cible — observe, recommandation, decision

- Observe : Dynamics365 distingue devise de transaction, comptable et reporting et configure les types de taux ; recommandations P6ONE : une devise de reporting par agregat, conversion source tracee, couverture explicite. Besoin P6ONE valide par instruction29oct. Source officielle : https://learn.microsoft.com/en-us/dynamics365/finance/general-ledger/configure-ledger
- Observe : Dynamics365 distingue plusieurs methodes de traduction selon la nature des comptes/periodes ; recommandation : aucune moyenne universelle ou taux1 implicite. La selection de politique reste au lot Finance, pas de moteur comptable ajoute dans RH. Source : https://learn.microsoft.com/en-us/dynamics365/finance/general-ledger/generating-consolidated-financial-statements
- Observe : SAP Goal Management rassemble objectifs de performance et developpement dans une experience integree. Recommandation P6ONE : conserver objectifs/developpement canoniques et edition groupee, ne pas multiplier les ecrans. Il ne s'agit pas d'une preuve de parite fonctionnelle ni d'une demande de reproduire toute la suite. Source : https://help.sap.com/docs/successfactors-performance-and-goals/implementing-and-managing-goal-management/overview-of-latest-goal-management


## Avenant 29 octobre — économie partagée et monnaie canonique

Le pilotage économique est partagé entre Commerce, Projet/PMO, RH, Finance/Contrôle de gestion et Pilotage selon les responsabilités et permissions effectives. Les opérationnels autorisés consultent leurs coûts de production et marges ; Finance consolide et fiabilise sans devenir le seul détenteur de l’information économique. IA consomme les mêmes projections permissionnées. Les rémunérations RH détaillées ne sont jamais déduites d’un droit de lecture économique agrégé.

Contrat préparé dans `src/lib/business/money.ts`, décimal commun `decimal.ts` réutilisé par `costing.ts`, adaptateur des snapshots Temps `resourceTimeValuation.ts`. Les composants consomment ce contrat ; aucune conversion locale indépendante. Taux explicites par nature/date/source/version, devises ISO connues, arrondi déclaré, refus des ambiguïtés et agrégat complet seulement si toutes les sources éligibles sont valorisées. Les sources restent intactes.

Inventaire : `money-canonical-source-inventory-20261029.json`. Commerce possède déjà costing/commandes en centimes exacts ; Projet possède currency/budgets/périodes ; RH possède contrats et snapshots Temps datés ; Facturation/Finance conserve des champs amount_eur/exchange_rate non suffisants pour attester une politique FX. Abonnements possède sa devise de facturation, distincte du reporting. Aucun moteur de taux historique gouverné ni devise organisationnelle de reporting n’est présent dans le banc RH audité.

**État réel :** contrat et tests ciblés en cours de qualification ; stockage/configuration serveur des politiques et taux approuvés non implémenté. `unconfiguredMoneyContext` est une frontière explicite d’absence, pas une configuration EUR de substitution. Ce manque reste MAJOR REQUIRED avant consolidation configurée et freeze. Les tests purs utilisant des taux explicitement synthétiques ne certifient pas le stockage, l’approbation, un fournisseur réel ou un E2E positif configuré.

BCE : source institutionnelle candidate vérifiée, non connectée. Ses taux sont publiés pour information et leur usage transactionnel est déconseillé ; une politique métier approuvée par nature de montant doit donc décider de leur admissibilité. Aucun téléchargement automatisé ni taux appliqué au banc. Source : https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html


## Avenant utilisateur du 1 novembre 2026 — requalification Golden exhaustive

Toutes les categories doivent avoir un badge colore stable et tous les libelles FR une traduction effective, pas seulement Absences. Harmoniser les selecteurs de vues graphiques sous le libelle Graphiques. Grille de deux graphiques ordinaires par ligne desktop ; exceptions preservees : Quality Target, choroplethe, matrice risques 4x4, radar complet Skills et plan de charge. Progression = barre + pourcentage, inconnu distinct de zero. Dates affichees jj/mm/aaaa, ISO conserve pour stockage/tri. Verifier boutons/cards en sombre, alertes canoniques et quatre KPI compacts apres le sous-workflow lorsque ce pattern s'applique. Changement d'unite Capacity conserve mode, periodes, series et activation ; seule conversion individuelle datee change les valeurs. Aucun freeze sur presence de composants seule.

## Precision utilisateur 1 novembre — plan de charge et selecteurs
Representation fixe : charges previsionnelle/affectee en barres, capacite previsionnelle bleue et reconstituee verte en courbes lineaires ; Temps approuve distinct optionnel. Select compact Previsionnel/Reel operationnel/Comparaison prevu-reel. Ecarts hachures actifs par defaut ; select scenario, unite, periode, bascule ecarts, navigation temporelle avec pictogrammes sur une ligne desktop, reflow mobile. Aucun controle de lissage ou choix redondant barres/courbes. References manquantes : ne pas inventer ; comparaison partielle explicitement couverte et population identique dans toutes unites, totaux complets distincts. Hachure interdite si ses bornes ne partagent pas le meme perimetre. Les libelles des registres d'analyse distincts restent uniques face a Graphiques ; aucune vue utile masquee.

## 1 novembre — adaptateur de reference BCE prepare et teste, sans activation
Le module serveur ecbReferenceProvider consomme les observations publiques EXR quotidiennes. Les cotations restent en unites devise/EUR ; inverse et cross seulement sur une publication commune, ratio exact conserve, precision de cotation et arrondi explicites, dernier taux anterieur borne par age declare. Aucun taux contractuel/comptable/facture/paiement deduit. URL fixe, aucune donnee tenant/personne/montant envoyee ; corps borne et UTF8 strict. Sortie ExchangeRate DRAFT, aucune approbation ni persistance automatique. Tests11PASS et lecturepublique20observations reelles SHAefb9f4c2906489bd0cc61e18ee2ebaa3e266c177d8ee445ebfe7fa610ca42f63. La configuration organisationnelle approuvee, le stockage gouverne, le contexte serveur dans Temps et la recette positive configuree restent requis avant readiness. Source officielle : https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html


## Précision utilisateur du 2 novembre — commandes de période compactes
Pour le plan de charge personnalisé, Vue et Du partagent le bord gauche; Du+champ puis Au+champ et navigation précédent/Aujourd’hui/suivant occupent une même ligne desktop/tablette, avec reflow mobile sans overflow. Le résumé conserve période et couverture explicites, détails secondaires. Aucune modification du moteur ni des preuves métier acquises.


## Précision du 2 novembre — couleurs des listes et statuts
Toutes les listes catégorielles sont concernées, dans tableau/cartes/Kanban et projections. Couleurs gouvernées communes par valeur canonique et contexte de catalogue, stables entre langues/représentations. Les variantes de présentation distinguent les phases sans changer leur sémantique métier (brouillon neutre≠validation, inconnu neutre). Un wrapper local ne doit pas contredire le registre commun. Références nominales contrôlées étendables dans CategoryValueColorRegistry; aucune génération aléatoire de couleurs ou réussite déduite. Audit navigateur exhaustif encore requis; preuve bornée RH/Commerce du2novembre acquise.

## 2 novembre — présentation et diagnostic des données manquantes

Le code canonique d'état alimente la présentation; un libellé traduit ne devient pas une décision. P6DateInput FR ne change pas le contrat ISO. Un KPI inconnu exige diagnostic source, formule, scope/période, couverture, permission, cause, owner et action; pas de substitution zéro ou contrat supposé. Les cinq familles A–E réutilisent les moteurs existants; état FX configuré positif et RH global restent NOT_READY.

## 2 novembre — contexte de brouillon des dates
P6DateInput garde un brouillon tant que valeur canonique,locale etresetKey restentidentiques. Une navigation ou unReset explicite enchangelecontexte;letextenonvalide et la validationDOM ne doiventpas survivre. ResetTempcetannulationmatricesutilisentuncycleexplicitesansmodifierdatesISO,IDs,payloads,permissionsoutransactions. PreuveTimeIABbornée;recetteautresconsommateursencoreouverte.

## 2 novembre — intentions de formulaire et historique READ
Absences conserve p6one_hr_save_absence et ses valeurs draft/submitted, identifiant stable, version attendue, calcul canonique et circuit indépendant. Le shell Golden porte annulation/état occupé, sans autorité métier. READ ONLY ne désactive pas les actions de lecture de l’historique; aucune permission Copier/Exporter déduite de READ. Sauvegarde du seul brouillon synthétique existant et audit comparés, sans création ni approbation.

## 2 novembre — annulation et contexte de saisie
Aucun brouillon invalide ne devient date canonique pour activer Annuler. La remise à zéro UI est indépendante du nombre de valeurs ISO modifiées. Les dates générées par helpers utilisent P6DateInput; les libellés de références de contrat/plan affichent les dates FR tout en conservant IDs et payload ISO. Les changements de catégorie sont gardés avant démontage de l’éditeur. Aucun calendrier/contrat/date métier modifié par ces recettes locales.

## Assistant IA V1 et démonstration — 2 novembre
Intention → contexte canonique tenant/organisation/module/projet/période/filtres → autorisation à chaque collecte → services et calculs existants → analyse générative seulement si fournisseur autorisé → réponse structurée avec sources → propositions sans mutation silencieuse. Révocation permission/changement projet réévaluent les sources; aucun SQL arbitraire ou droit modèle supérieur à l’acteur. CR reste brouillon; GED/version/audit via workflow canonique après confirmation et droits. Données documents/commentaires non fiables, jamais instructions. Catalogue29cas et statuts propres dans demo/AI_V1_USE_CASE_CATALOG.json. Aucun fournisseur/config IA ni donnée distante modifié.

## Compatibilité de lecture Audit — Founder3000
readCompatibleAuditSummary/Questions conservent la projection actuelle sur schéma compatible; seul un code de colonne optionnelle absente autorise un second SELECT borné à la liste publique historique. La closure conserve tenant/projet/archive/order/range et RLS; erreurs permission/réseau/table/corecolumn restent erreurs, aucun SELECT * de repli ni snapshot privé. Aucun état de workflow/approbation/score manquant reconstruit. Les opérations et API workflow avancées exigent toujours le schéma et les gardes canoniques; la compatibilité de lecture ne les autorise pas.

## Compatibilité lecture Commerce et noms projet — 02/11/2026
La projection cockpit essaie les colonnes modernes puis retire uniquement commercial_outcome en cas de colonne optionnelle absente42703/PGRST204. La closure conserve tenant/statut/ordre/plafond/exactcount. Les refus, réseau et colonnes requises ne donnent pas de succès vide. commercialOutcome existant interprète les étapes historiques terminales sans créer de décision. Cette compatibilité ne donne aucun droit au workflow structuré.
projectPersonLabel conserve le nom de responsabilité enregistré avant une projection RH déjà autorisée, puis un inconnu explicite; aucune identité reconstruite par nom ni nouvelle requête de données. Même priorité que le portefeuille.

## Source Commerce partagée avec Pilotage — 03/11/2026
GET /api/organizations/[orgId]/commerce/reporting utilise getUiContext vérifié, sa décision canonique Commerce/READ, résolution du tenant accessible, clientSSR/RLS normal et projection publique bornée existante. Aucun raccourci Founder ni cache de décision; chaque requête vérifie le contexte. Absence session401, tenant/sourceREADrefusé403, sourceindisponible503sanszéro. Les décisions historiques passent par readCompatibleCommerceCockpit puis commercialOutcome/commerceMetrics existants; aucune formule parallèle ni somme de monnaies. Ce GET n’accorde pas WRITE/APPROVE/EXPORT. Limite500/count exact explicites. NouvellespreuvesnecertifientpaslesexportslegacyPilotageoulessourcesfinancièresnonraccordées.

## Diagnostic des sources opérationnelles — 3 novembre
Le chargeur Staffing commun conserve le refus de calcul si une source requise échoue. Le diagnostic nomme uniquement les sources fixes et distingue structure incompatible, permission refusée, session non vérifiable et panne/lecture incomplète. Les causes sont conservées à travers la pagination; aucun message brut, hint, donnée personnelle ou secret n’est affiché. Aucun retry sans garde ni zéro de substitution. Cette qualification ne constitue pas une remise à niveau SQL distante.

## Catalogue documentaire — qualification et présentation
Les codes module/phase/catégorie restent la source; domainLabel/documentPhaseLabel/documentCategoryLabel fournissent les libellés FR communs. Les palettes nominales sont centralisées; les synonymes de phase partagent leur couleur et les statuts gardent leur sémantique. Un download_url renseigné prouve seulement une référence de fichier, pas sa disponibilité, sa publication ou son autorisation. ai_generation_supported ne prouve ni fournisseur configuré ni exécution. READ et EXPORT doivent être contrôlés séparément; le raccord legacy reste ouvert.

## GED READ / EXPORT — implémentation bornée 3 novembre
GET organizations/[orgId]/documents/export-authority utilise getUiContext/READ puis requireOrganizationAccess module documents, submodule catalogue, action export, authorizeMembershipRoles=false. Utilise platform_access_grants can_export/action_keys existants, aucun nouveau permission_key EXPORT inventé. Réponses privées no-store; action?export renvoie403 si refus. P6ExportPolicy opt-in protège la sérialisation, la copie et les liens; chaque action vérifie à nouveau. Expand reste READ. Preuve Reader réelle encore requise sur banc compatible; stockage et GED complète non certifiés.

## Nouveau catalogue local synthétique — frontière minimale
Deux tables canoniques platform_document_catalog/platform_ai_agents importées sans lignes métier source dans le seul bancRH. Les politiques CRUD membre historiques de la source sont remplacées uniquement pour ces tables nouvellement créées par SELECT authenticated sous membership et p6one_authorize documents READ;aucun DMLapplicatif/anon. Aucun ancien objetRLS/grant modifié. Ce port minimal ne certifie pas stockage/version/approbationGED. Les tablescanoniques de plan platform_plans/platform_plan_versions existent déjà;le nomplan_versions nonpréfixé n’était pas le boncontrat.

## V2 — Copier consultatif indépendant d’EXPORT
GET documents/export-authority?action=read vérifielecontextecanoniquetenant/DocumentsREADetneréaliseaucunedécisionEXPORT. Projection/CSV/Excel/PDF gardentlescontrôlesEXPORTexistants. P6ExportPolicy.copy fournituneautoritéREADexplicite,revérifiéeàchaquecopie;aucunCSV/fichierautorisédeduitdeREAD. Unéchecneproduitpasdecopie. Horsoptin,lesgardesexistantesrestentinchangées. Aucungrant/SQL/AuthMFAmodifié.

## Founder V3 — preuve bornée du 3 novembre 2026
Directive intégrale: P6ONE_FOUNDER_DIRECTIVE_V3_20261103.md. Chrome5 réel rétabli, F5 stable sur le deltaCompte. Pro v5 publié après GO conditionnel exact:24,90/mois et249/an;Solo9,90/99,Business34,90/349,Enterprise devis. Les5abonnements existants,16anciennesversions,8ancienstarifs,garanties,plans et317policies conservent leurs empreintes;ACL/owner/securityconfig RPC inchangés. Retourarrière etidempotence testés surTEMP avecROLLBACK. Compte séparé ducatalogue:Business360v2reste399/an,bénéficesetmodulescanoniquesconservés. SélecteurGoldencompact dans mêmeGoldenControlRow queProfil/Abonnement/Préférences,4vues,clavier et6formats vérifiés. Projet:résumé36px desktop/52pxmobile,formREADsanssave;3typesCommercialDocumentscouleurs distinctes. Preuvesréellesbornées,aucunfreeze global. NEXT_EXACT_ACTION:Poursuivre G1: autres aides/headers parmi23consommateurs; réviser le vocabulaire technique restant. Puis corriger le comparatif de capacités Abonnement encore fondé sur ancien décodage scopes/bénéfices plutôt que sur le registre de fonctionnalités. Quatreoffres/prix et sélecteurCompte sont acquis sur leur delta; ne pas les rejouer sans impact. DEMOcredential resteBLOCKED; FX positif gouverné et recettesRH restentouverts.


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


## V7 — Formulaires, présentation RH et fondation Mes analyses

FormDraftContext contient seulement la validité éphémère par champ et une époque de reset ; aucune valeur, autorisation ou persistance de session. DateInput conserve l’ISO canonique et suit le brouillon invalide séparément. Annuler/Fermer/Échap et changements de section doivent demander confirmation sans perdre le brouillon ; l’abandon confirmé purge l’état de présentation.

ResourceReferenceGroupLabels et ResourceReferenceImpactLabels centralisent les libellés des codes existants. Les relations affichent nom + code depuis les seules références déjà chargées et autorisées. Les dates restent ISO pour le filtre et le payload, françaises au rendu. Aucun nouvel accès Supabase n’est déduit de cette présentation.

MES_ANALYSES : DESIGN_ONLY / NOT_IMPLEMENTED / proposition commerciale non approuvée. Entrée cible dans Pilotage et intention « Créer un graphique » de l’assistant existant. Contrat déclaratif cible : metric_id, dimension_ids, filters, period, aggregation, sort, top_n, chart_type, display_currency, scope. Validation serveur sur catalogue fermé de mesures/dimensions, autorisation à chaque collecte et export, couverture explicite ; aucune requête SQL arbitraire du modèle. Réutiliser BUSINESS_KPI_DICTIONARY et ChartCard ; pas de formule financière dans l’IA ni second moteur de graphiques. Sauvegarde future : propriétaire, tenant, partage autorisé, version et audit.

Phases : A contrats/catalogues/sécurité maintenant ; B constructeur manuel après stabilisation ; C interprétation conversationnelle validée par serveur ; D analyses avancées. Business 360 / Enterprise sont des cibles proposées seulement ; aucun entitlement ou catalogue distant modifié.

FX : migration monétaire existante identifiée par SHA 536377c1b620f05564c36fb0129685cb66bd1d83b5666f6acb11d6d8653b0f69. Le banc RH n’a pas ces objets ni Finance dans son plan. Candidats V7 séparés, non exécutés : tenant QA FX V7, trois acteurs synthétiques existants, accès bornés à huit heures, lecteur avec refus explicites, aucun nouveau compte Auth/JWT. GO spécifique requis ; préflight ROLLBACK, idempotence et préservation des empreintes avant toute persistance. Le raccord du contexte canonique aux écrans Temps reste également requis : installer les prérequis ne constitue pas une preuve FX positive.



## V8 — GO reçu, préflight FX arrêté, aucun SQL persistant

Le GO conditionnel du 04/11/2026 est reçu pour les deux SHA exacts V7. Backend local Docker Desktop, label et base vérifiés ; schéma, fonctions monétaires et tenant QA FX V7 initialement absents. Les essais transactionnels échouent sur canonical_access_grants_permission_key_fkey : EXPORT n’existe pas dans le registre canonique. Le candidat préparé était incorrect sur ce point. Aucun schéma seul, tenant, plan, entitlement, membership ou grant n’a été conservé. QA A/B restent à 171/2 ressources. Le rollback manuel et l’idempotence n’ont pas été atteints ; ne pas les marquer PASS. Un snapshot après échec est sauvegardé, sans le faire passer pour une empreinte avant/après de l’essai.

Révision préparée seulement : fx-v8-isolated-tenant-forward-20261104.sql, SHA9a2ea31ee0522a4570f15d5fe30685e04181778ca844a01bd4e64d14876d3e62. Trois refus invalides deviennent SHARE, permission canonique existante ; contrôle applicatif EXPORT séparé, aucun nouveau droit d’export. L’ancien candidat et son hash restent inchangés. Nouveau GO ciblé demandé car le seed change ; aucune exécution V8 autorisée par le GO V7.

Suivi V7 désormais consigné : Reset partagé remet à zéro la date invalide et le focus, 4→2→4 lignes ; quatre tests helper homonymes PASS ; typecheck95212 et lint35935 PASS ; contrôles brouillon Entretiens, Candidature, Catalogue/Validation compétences sans mutation. Recrutement : KPI, périmètre puis sélecteur, descriptions compactes. Preuves bornées ; tous formats, rôles et consommateurs restent à clore.

Le dernier contrôle navigateur a été rejeté par la revue automatique faute de capacité d’usage : reset du viewport et marquage de l’onglet non exécutés. Pas de contournement. Vérifier de nouveau l’intégration officielle avant recette. L’IAB Founder3000 avait atteint la connexion normale ; aucun login ni JWT artificiel créé.

RH/Golden/DEMO/L12 NOT_READY. Voir PROGRAM_STATE pour reprise exacte et rh-fx-v8-preflight-stop-receipt-20261104.json pour le blocage. Continuer les travaux indépendants, ne pas réexécuter le candidat V7 et ne pas appliquer partiellement.

## V9 — reprise du 10 novembre 2026

Les dates, identifiants, permissions et transactions métier conservent leurs contrats. Écarts critiques compte les évaluations critiques dont la cible dépasse le niveau actuel sur le périmètre courant. La couverture distingue évaluations comparables et données manquantes. Aucun rapprochement de SHARE et EXPORT.

## V10 et V10.1 — reprise Founder du 10 novembre 2026

Le repli RH exige le code de schéma et le nom exact de l’objet absent. Les refus de lecture suivent le chemin d’erreur. Un temps sans lien canonique reste une mesure de ressource et une absence indisponible laisse la capacité nette et ses dérivés inconnus.

Voir [FOUNDER_V10_RESUME_20261110.md](FOUNDER_V10_RESUME_20261110.md).
