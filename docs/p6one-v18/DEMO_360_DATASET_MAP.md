# DEMO360 — carte du dataset et de ses relations

État réel: deux tables canoniques du catalogue préparées dans3003, RLS activée, SELECT authenticated avec décision READ et membership; aucune écriture applicative autorisée. Aucun tenant/acteur/document DEMO créé à ce stade. Credential technique local expiré; renouvellement conditionnel autorisé mais configuration et clé locales manquantes, donc aucun token émis.

Le fixture scripts/p6one-demo360-documents-fixture.mjs réserve des identifiants uniquement dans le stockage privé local; ils ne constituent pas des lignes métier. Stage schemaReady=true, rowsReady=false,0nouveaucompte/tenant. Les13ensembles de lignes préexistantes contrôlés conservent leurs empreintes; RHQA A171 etB2 conservés. Idempotence du dataset complet non prouvée.

Relations à créer par les services canoniques: client → opportunité → devis/commande → projet; projet → WBS/jalons/besoins; ressource → contrat/calendrier/compétences/affectation/temps; temps approuvé → valorisation datée → coût/marge; audit → constats/NC/CAPA/preuves; document/version → liens métier; Pilotage/IA → projections autorisées. Aucun clonage des données NOVA ni second moteur métier.

Avant toute création restante: restaurer par un canal autorisé la configuration de signature locale existante, ne pas régénérer de clé globale; vérifier origine56630/identité du banc; limiter le credential aux trois acteurs puis confirmer son expiration; tester les sessions normales sans service_role. Source/référence des snapshots: qa-20261014/demo360-ged-schema-and-preservation-20261103.json.

## V22.1 — NOVA historique et préparation de la démonstration

Les preuves historiques identifient un dossier projet NOVA, pas un identifiant d’organisation validé pour Founder. Dans la recette historique, l’opportunité OPP-2026-000002 mène à la commande ORDER-2026-000003 et au projet PRJ-2026-000003. Le projet conserve les quatre exigences, deux risques et un besoin de compétences transférés. Neuf affectations planifiées totalisent 800 h. L’audit AUD-2026-0001 appartient au même projet. La commande constate 120 000 EUR et le projet reprend un coût de 84 000 EUR. Ces montants restent des preuves historiques de leurs sources, sans rapprochement récent de Finance ou Pilotage.

La session Founder observée précédemment sous ASTERIA n’exposait pas NOVA. Au 12/11, 3000 répond et le contexte sans session renvoie HTTP 401. Chrome n’a pas rattaché l’onglet Founder. Il reste à ouvrir le portefeuille dans la session normale, vérifier l’organisation effective puis chercher PRJ-2026-000003. Une absence du résultat, un refus et une panne de source sont des résultats distincts. Atlas reste un autre projet.

NOVA DEMO 360 et le second tenant restent à provisionner sur le banc synthétique isolé. Le schéma GED préparé et les contrôles du contrat de reprise ne constituent pas des objets transactionnels. Le canal local existant attend sa configuration autorisée. Les douze scénarios restent NOT_READY dans la matrice DEMO. Aucune donnée historique ne sert de fixture.

### Contrôle Founder V23 après rétablissement de Chrome

La session réelle Founder / Superadmin affichait ASTERIA INDUSTRIES, NEXA CONSEIL et ORION FREELANCE. Dans ASTERIA, le portefeuille montre Atlas comme seul projet accessible. PRJ-2026-000003 retourne zéro résultat et la lecture protégée de l’Assistant confirme que la référence ne figure pas dans les projets accessibles. Ce contrôle ne conclut pas sur l’existence de NOVA ailleurs. Atlas est démontrable pour les lectures Projet, Finance, Pilotage et GED documentées dans le checkpoint. NOVA DEMO 360 garde ses prérequis de provisionnement et ses 12 scénarios NOT_READY.

### V24 — Contrôle de présence du lot synthétique

Le vérificateur du banc synthétique 3003 a retourné DEMO_NOT_PROVISIONED et zéro tenant. Les contrôles de cible et de politique GED ont abouti. Sessions et scénarios restent à vérifier après rétablissement du canal de provisionnement local officiel. La chaîne historique NOVA a été relue séparément sur QA3002 en transaction de lecture seule et rollback. Elle ne sert pas de fixture.

### V25 — Cible dédiée après contrôle de schéma

Le CLI node scripts/p6one-demo360-verify.mjs --business-schema vérifie le catalogue de 3003 en lecture seule. 34 dépendances contrôlées, 19 absentes. Commerce : commandes, commercial_documents, commercial_opportunities, contacts, offres. Projet : project_milestones et p6_project_record_detail. Qualité : project_actions, project_audit_responses, project_audits, project_nonconformities, project_risks, p6_project_requirement_detail et refresh_project_audit_score. Finance : finance_expense_reports et project_financial_periods. GED : document_versions. Pilotage : pilotage_objectives et pilotage_reports.

QA3002 contient ces objets, mais offres et commandes ont la RLS désactivée et le contrat Temps ne fournit ni canonical_project_id ni p6one_hr_save_time_entries(uuid,jsonb). Son catalogue est une référence de comparaison.

Cible soumise à GO : banc local dédié p6one_demo360_v25, avec services loopback et ports distincts. Préparer la liste et les empreintes du DDL métier canonique et du contrat RH actuel. Retour arrière limité au banc dédié. Contrôler identité et accès tenant avec les sessions synthétiques normales avant le provisionnement des deux organisations. NEXT_PUBLIC_P6ONE_DEMO_ORIGIN s’activera uniquement dans la configuration dédiée, avec la même origine que l’API locale.

### V25 — Plan de provisionnement contrôlé

Le GO porte sur le banc synthétique dédié local. Les volumes ci-dessous sont des cibles de préparation. Les deux organisations, les sessions et les scénarios restent à vérifier dans ce banc. Les scénarios et leurs verdicts restent dans [la matrice DEMO 360](./DEMO_360_E2E_MATRIX.csv).

#### Cible et raccordement

1. Réserver une identité de projet, des ports et des volumes propres à p6one_demo360_v25. Comparer l’identité attendue à celle du processus API, à la base réellement ouverte et aux volumes Docker. Vérifier les écoutes en loopback et l’absence de route distante. Les bancs Founder 3000, QA historique 3002 et RH 3003 restent distincts.
2. Appliquer uniquement les contrats métier canoniques autorisés sur cette cible, avec la liste ordonnée des migrations et leurs empreintes. Contrôler les 34 dépendances, les colonnes et signatures, la portée tenant et les politiques effectives. Vérifier en particulier le rattachement canonique des temps au projet et le contrat d’enregistrement RH. Les contrôles de catalogue ne suffisent pas pour valider les appels, les transitions ou les écrans.
3. Lancer le même code Next.js, au même état source, sur une origine front loopback dédiée. Le port 3004 est un candidat si libre. Utiliser un répertoire de sortie propre au processus DEMO et préserver les autres serveurs. Dans cette seule instance, NEXT_PUBLIC_SUPABASE_URL pointe vers l’API du banc dédié et NEXT_PUBLIC_P6ONE_DEMO_ORIGIN contient exactement cette même origine API, port compris. Ces variables sont distinctes de l’origine front. Les clients serveur et navigateur utilisent la même cible et les clés publiques de cette cible. Les sessions normales sont isolées par profil ou contexte navigateur, car un changement de port seul n’isole pas les cookies.
4. Contrôler la cible effective par le contexte de session et une lecture métier dans les deux organisations. Vérifier le marquage DEMO sur cette origine et son absence sur les trois autres frontaux. Les scripts historiques p6one-demo360-verify.mjs et p6one-demo360-documents-fixture.mjs ciblent 3003 et sa population RH. Leurs garde-fous restent en place. Leur résultat GED seul ne qualifie pas le banc dédié ni le parcours multirôle.

#### Organisations, rôles et volumes

| Objet | A · NOVA DEMO 360 · demo360-a | B · Équinoxe DEMO 360 · demo360-b |
| --- | --- | --- |
| Organisation et accès | 1 organisation synthétique. 4 acteurs cibles distincts pour READ, WRITE, APPROVE et EXPORT. | 1 organisation indépendante. 2 acteurs cibles, Writer et Approver distincts. Le Writer B sert aussi au contrôle d’isolement depuis B. |
| Commerce | 2 tiers, 3 contacts, 5 opportunités, dont 3 gagnées, 1 NO-GO et 1 perdue. 3 devis acceptés et 3 commandes, une offre refusée et une étude interne documentée. | 1 tiers, 1 contact, 2 opportunités, dont 1 gagnée et 1 perdue. 1 devis accepté et 1 commande. |
| Projet | 3 projets, dont 1 actif, 1 clôturé et 1 en dérive. Au moins 2 lots WBS, 3 tâches et 2 jalons par projet. Budget initial et révision pour le projet en dérive. | 1 projet actif avec 2 lots WBS, 3 tâches, 2 jalons et un budget propre. |
| RH | 6 ressources, 6 contrats avec calendrier applicable, 8 liens de compétences, 5 besoins, 8 affectations, 12 pointages et 2 absences. Un recrutement avec étapes, un plan d’intégration et une évaluation. | 2 ressources, 2 contrats avec calendrier applicable, 2 liens de compétences, 1 besoin, 2 affectations, 4 pointages et 1 absence. |
| Qualité | 3 audits, conforme clôturé, avec écarts et en cours. 3 risques, 2 non-conformités, 3 actions et preuves liées. Les audits utilisent le référentiel canonique et ses réponses réelles. | 1 audit en cours, 1 risque, 1 écart documenté et 1 action liée. |
| Finance | 6 périodes Projet au total, 3 factures et 2 encaissements, dont un partiel. 2 dépenses pour illustrer validation et rapprochement. | 2 périodes Projet, 1 facture, 1 encaissement partiel et 1 dépense. |
| GED, Pilotage et IA | 6 documents, 2 historiques de versions, 1 fiche sans fichier maître, 2 objectifs et 2 rapports rattachés. 2 demandes IA sourcées selon les fonctions disponibles. | 2 documents, 1 historique de versions, 1 objectif, 1 rapport et 1 demande IA propre à B selon les fonctions disponibles. |

Attribuer les membres, rôles et modules par les mécanismes canoniques du banc. Le compte qui prépare une transaction est distinct de celui qui l’approuve. Reader A consulte sans enregistrement ni export structuré. Writer A peut saisir et soumettre dans ses modules attribués. Approver A traite la file autorisée. Exporter A consulte et exporte dans le périmètre attribué sans droit de saisie. Vérifier les droits effectifs, y compris pour les propriétaires, avant de qualifier un rôle. Les volumes d’acteurs sont la cible fonctionnelle du banc dédié. L’ancien périmètre GED de trois identités sur 3003 reste indépendant.

A porte le parcours complet de D360_01 à D360_12, avec les prérequis propres au multidevise et à l’IA. B rejoue une chaîne indépendante sur D360_01, D360_03, D360_05, D360_11 et D360_12. Les pointages et l’absence B permettent de vérifier les accès RH sur des objets de même nature.

#### Construction et contrôles des relations

- Attribuer des UUID stables par organisation et objet dans le manifeste du lot. Utiliser des codes de démonstration préfixés D360-A ou D360-B. Résoudre toutes les références par organisation et UUID canonique. NOVA original et Atlas restent des lectures historiques distinctes.
- D360_01 à D360_06 suivent tiers et contact → opportunité → devis et commande → projet. Le projet conserve l’UUID source de la commande et celui de l’opportunité. Les parcours perdus et NO-GO conservent le motif et l’historique sans créer de projet. Vérifier la cohérence WBS, des tâches, des jalons et des livrables jusqu’à la clôture ou à la reprévision.
- D360_08 relie compétence, contrat et calendrier à la ressource. L’affectation pointe sur le besoin, la ressource et le même projet. Les pointages se rattachent au projet canonique avec leur date et leur état d’approbation. Vérifier la surcharge, le manque de compétence et les temps approuvés qui entrent dans les coûts. L’absence approuvée et la demande d’absence restent des états distincts.
- D360_09 à D360_11 lient audit, réponses, constats, non-conformités, actions et preuves au même projet. Vérifier clôture, preuve et efficacité sur le scénario conforme, le traitement de l’écart sur le second et les questions ouvertes sur le troisième.
- Rapprocher les faits Finance par projet, devise et période. Pour la chaîne A, une cible de contrôle est 80 000 EUR produits, 60 000 EUR de coûts, 72 000 EUR facturés et 50 000 EUR encaissés, soit 20 000 EUR de marge et 22 000 EUR restant à encaisser sur le même périmètre. Les 60 000 EUR incluent le temps approuvé valorisé et les autres coûts identifiés. Les agrégats Pilotage reprennent les mêmes faits. D360_07 reste à valider avec une politique et des taux datés approuvés pour EUR/CAD/GBP. Sans ces sources, garder l’état non calculable prévu par l’application.
- D360_12 rattache chaque document et version au dossier métier du tenant. Vérifier un fichier synthétique effectivement téléchargeable par le rôle autorisé et une fiche sans fichier. Les questions IA utilisent les lectures Projet, risques, charge, Finance et GED autorisées. Vérifier la provenance, les accès, le compte rendu et le brouillon GED si ces fonctions sont raccordées. Les fonctions indisponibles restent signalées comme telles.
- Pour chaque scénario, conserver dans la matrice existante les identifiants techniques utiles, le rôle et le périmètre, l’état lu, le résultat du clic, la relecture après F5 et les événements d’audit. Pour chaque sens A → B et B → A, contrôler que liste, accès direct par UUID, liens, copie/export, téléchargement et contexte IA ne révèlent aucune donnée de l’autre organisation. Vérifier aussi le refus d’écriture du Reader et la distinction entre refus d’accès et source indisponible.

#### Rejeu et retour arrière

1. Établir l’état de départ du banc dédié et le point de restauration avant création. Utiliser les identifiants et empreintes attendus pour chaque lot. Un lot vide peut être exécuté, un lot complet et identique est un succès sans réécriture, tout état partiel ou identifiant occupé par un autre objet arrête le lot pour rapprochement. Le helper historique demoSeedState illustre ces trois états.
2. Créer dans l’ordre identité et accès, référentiels, Commerce et Projet, RH et Qualité, puis Finance, GED, Pilotage et IA. Utiliser les services canoniques pour les transactions et transitions. Rejouer les commandes idempotentes avec la même clé de requête. Après une réponse perdue, relire l’objet et son audit avant de soumettre à nouveau. Vérifier les comptages et l’intégrité des relations à chaque étape.
3. En cas d’échec, annuler le lot transactionnel en cours. Pour les étapes déjà validées ou réalisées hors transaction, rapprocher le reçu exact des identifiants créés et utiliser le mécanisme de retrait ou le point de restauration du seul banc dédié. Révoquer les sessions de démonstration concernées selon le mécanisme local autorisé. Contrôler après retour arrière l’état du banc, ses sessions et les empreintes des environnements préexistants.
4. Qualifier la démonstration après les preuves de deux organisations, des rôles réels, des refus inter-tenant et des douze scénarios. La préparation du schéma, un lot idempotent ou une lecture du catalogue ne valent pas à eux seuls une recette navigateur.

### V25 — GO exécuté sur le banc dédié

PostgreSQL 17.6 est démarré dans p6one_demo360_v25_db, volume propre, réseau coupé, aucun port publié. Deux transactions de socle ont été répétées avec rollback avant application. Le contrôle persistant via node scripts/p6one-demo360-apply-baseline.mjs --verify confirme 101 tables RLS, 8 vues invoker, aucun accès public applicatif et zéro utilisateur/organisation. Les extraits V18 contiennent les registres statiques seulement. Autorité canonique, quatre schémas privés, politiques tenant et contrats Projet/Qualité/Temps restent à aligner avant l’ouverture du frontend dédié. Le port 3004 reste une proposition pour cette phase. Le GO de provisionnement concerne les deux slugs demo360-a et demo360-b, six comptes synthétiques, leurs accès locaux et les lots de données du plan ci-dessus, après contrôle du socle et de l’identité locale.

### V25.1 — GO conditionnel et état du banc

Le socle vérifié contient les 34 objets suivis. Le catalogue des 33 capacités est installé sans offre ni abonnement. Les contrôles du catalogue et les rollbacks de schéma passent. La quarantaine reste active tant que les droits Data API, les politiques tenant, les réponses Auth et REST et l’immutabilité ne sont pas établis. La restauration et l’idempotence des lots acteurs et données restent à tester. Le contrat Temps avec devise est installé. Le moteur Audit attend les gardes de source des actions et ses déclencheurs canoniques. La recette des sessions normales intervient après création des six acteurs autorisés.

Le GO couvre les deux slugs et six comptes selon le plan existant. Conserver en A des acteurs distincts pour la lecture, l’écriture, l’approbation et l’export. En B, confirmer dans le registre canonique la combinaison des capacités administrateur et Writer pour un acteur. L’approbateur B reste un acteur distinct. Les droits effectifs doivent être vérifiés avant d’affecter les comptes.

Le lanceur dédié est prêt pour 127.0.0.1:3004. Il attend la passerelle locale identifiée du banc et sa clé publique, et utilise un répertoire de compilation distinct. Les douze scénarios restent à provisionner et à recetter.

### V25.2 — Préparation des accès locaux

Le banc contient le moteur Audit, onze politiques pour ses tables et un couple Auth/REST interne. La Data API métier reste fermée. Le contrôle couvre les refus techniques SQL et HTTP sans identité, ainsi que la restauration d’une sauvegarde du banc vide. Préparer les accès par workflow, le raccordement loopback et la recette des sessions avant de charger les douze scénarios. Pour les sessions DEMO, utiliser un profil navigateur distinct. Les ports locaux 3003 et 3004 peuvent utiliser le même nom de cookie sur le même hôte.

### V25.3 — Phase A du contexte et recette du clone

Le contexte passe avec deux vraies sessions dans le clone jetable. Le profil de session DEMO est isolé du cookie des instances historiques par un nom dédié. La connexion 3004 est disponible. Le provisionnement durable attend le passage de la phase A des workflows. L’offre de test et les deux comptes utilisés dans le clone ne constituent pas le catalogue et les comptes durables.

### V25.4 — Recette Commerce, Projet et période Finance sur clone

Le clone prouve des relations client, contact, opportunité, devis et commande ainsi que les lectures Projet selon le périmètre. Le handover incomplet est refusé. Une période Finance reliée à un projet est enregistrée, modifiée, relue et auditée avec les droits temporaires du clone. Les deux tenants et six comptes durables attendent les contrôles Temps, Finance et GED du préflight et la recette de provisionnement. Aucun des douze scénarios persistants n’a été chargé.

### Suite de recette locale — ASTERIA, NEXA, ORION

Le [plan R14 des 99 objets](./P6ONE_GAP_REGISTER.md#r14--plan-de-données-ciblé-par-tenant-candidat-non-exécuté) reste le contrat d’insertion. Les [fixtures](../../tests/fixtures/demo360Scenario.ts) et [tests transversaux](../../tests/business-completion/demo360-integrated-scenario.test.ts) exécutent sa chaîne sur des projections synthétiques en mémoire. Les UUID de test sont propres au scénario. En recette persistante, les tenants et les parents sont résolus à partir des identifiants réellement attribués par la cible et inscrits dans le reçu. Chaque scénario contient 32 lignes, une référence d’objet privé et une dépendance de planning. La référence d’objet privé décrit le fichier attendu. La preuve de téléchargement exige les octets et la policy Storage de la cible.

| Cible | Identité à contrôler avant tout GO | Usage |
| --- | --- | --- |
| 3000 et 3014 | Projet Supabase Founder `eqoddpmvxxfykumnvill` dans le prévol R16 | Lecture seule. 3014 isole le code et ses artefacts. Les données restent celles de Founder. |
| QA3002 | Base historique `p6one_business_completion_20261012a` identifiée dans le prévol | Lecture seule. |
| QA3003 | Banc RH `p6one_resources_hr_20261022` du prévol | RH synthétique dans son périmètre autorisé. |
| Candidat local | `p6one_demo360_v25` sur `p6one_demo360_v25_db`, à requalifier en lecture seule, identité historique du banc | Contrôle local en lecture seule : zéro organisation ou acteur Auth et aucune table Storage. La qualification authentifiée et le GO d’insertion restent suspendus. 3004 demeure suspendu. |

Le paquet d’autorisation doit désigner séparément la cible et ses trois organisations existantes, tout delta Audit/Actions, le fichier privé dans le bucket et son préfixe tenant, l’insertion par lot, puis la recette des écritures. Le manifeste du lot reprend les tables, les acteurs Reader/Writer/Approver/Exporter distincts, les relations et l’ordre inverse définis dans le plan R14. Vérifier par lecture normale le module, le tenant, le projet et l’autorité de chaque acteur. Avant insertion, relever les références, compteurs, empreintes et versions, tester la restauration dans la cible autorisée et arrêter sur toute référence occupée. Le reçu contient chaque UUID effectivement créé et, pour le PDF, taille, type et empreinte après génération. Les projections de test se transforment en appels métier qualifiés, étape par étape.

Les contrôles locaux couvrent les montants géographiques 240 000, 84 000 et 36 000 EUR, le rapprochement production/coûts/marge et facture/encaissement, l’objectif daté, les références WBS/Staffing, le refus d’une fiche projet par mauvaise organisation dans le résolveur et la projection minimale GED pour Pulse. Le rendu React isolé vérifie aussi trois intensités dans une seule organisation synthétique, un total national de 195 000 EUR dont 5 000 EUR sans région, l’exclusion des lignes étrangères ou archivées et l’ouverture des références exactes. Le scénario GED/Pulse contrôle la version du document lié au rapport, le retour par URL et les refus sans session, sans module ou hors organisation. Ces essais utilisent des projections locales. La recette persistante contrôle chaque tenant séparément, la RLS et les droits réels. Les valeurs historiques Atlas restent hors scénario.

Le contrôle local a confirmé la base p6one_demo360_v25 sous PostgreSQL 17.6, socket du conteneur sans réseau ni port publié, transaction en lecture seule. Elle contient les tables objectifs/mesures et versions GED, mais 0 des trois tenants attendus, 0 compte Auth et aucune table storage.buckets/objects.

Le contrôle renouvelé confirme la base en transaction READ ONLY et l’absence des trois tenants, des comptes Auth et des tables Storage. Le port 3004 reste sans écoute. Le test intégré c47051c raccorde la facture et le règlement à l’objectif, au rapport et à la source Recouvrement Pulse. Un solde nul mesuré est distingué d’une source indisponible et une réponse d’un autre tenant est refusée.

Les tests 5834d74 relient également le signal de jalon au jalon exact dans Projet 360 et le registre GED au document du rapport de chaque scénario. Le refus GED laisse la mesure indisponible. Le banc n’a pas servi à écrire les objets ni à prouver les politiques sous un acteur authentifié.

### Gate Preview et décision unique sur la cible des données

Le 15 novembre 2026, la liste Supabase accessible contient ONEPILOT `eqoddpmvxxfykumnvill` (Founder), Projelys inactif et NORYSCI hors périmètre. Aucune cible hébergée P6ONE isolée n’est qualifiée. Le seul projet Vercel visible correspondant à P6ONE est `p6one-web`, réservé au site public. Le candidat local `p6one_demo360_v25` reste un banc de qualification hors réseau et sans Storage. 3004 reste suspendu.

**Décision à consigner avant mouvement des données.** Désigner un projet Supabase de recette hébergé séparé de Founder par sa référence exacte, ou approuver explicitement sa création et le plafond autorisé. Désigner un projet Vercel SaaS dédié dans la bonne équipe. Une fois la référence connue, autoriser séparément les étapes du même dossier.

1. Qualifier en lecture seule le projet, l’origine Auth, les trois tenants, les quatre rôles Reader/Writer/Approver/Exporter et les administrateurs de recette. Prouver le contrat de récupération MFA et la séparation des clés, des sessions et des droits avec Founder.
2. Vérifier le schéma et les clés étrangères du lot de 99 objets du registre d’écarts. Si Audit ou Actions exige un delta SQL, obtenir son GO distinct, répéter en rollback sur la cible et garder les changements de droits séparés.
3. Autoriser le lot de données avec les identifiants, les limites et les relations définis dans le plan R14. Créer les PDF maîtres sous GO Storage dédié, dans un bucket privé qualifié avec préfixe tenant et preuve SHA-256. Le reçu relie fiche, version et objet.
4. Prouver en session normale les parcours de lecture, d’écriture, de validation et d’export autorisés, les refus croisés et le retrait des seuls UUID du reçu. Retirer d’abord les enfants et contrôler que les références et compteurs initiaux sont restaurés. Atlas et les autres environnements sont exclus du lot.
5. Publier le commit exact en Preview Vercel protégée, vérifier le refus sans connexion Vercel puis `noindex`, l’Auth applicative et les refus multitenant. Valider la cible avant de fixer l’URL de recette.

Le GO d’environnement reste à décider. La validation du paquet de données ne permet aucune insertion en l’absence d’une cible qualifiée.
