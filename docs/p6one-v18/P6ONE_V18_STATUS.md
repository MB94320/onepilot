# P6ONE SaaS V18 — Status — LOT6B CLOSED

## Clôture distante — 2026-10-08 — CUTOVER_PASS

- `LOT6B = CLOSED` ; `LOT6B_CUTOVER = PASS` ; `LOT6B_REMOTE = APPLIED_AND_VERIFIED`.
- GO Founder explicite reçu pour le seul candidat LOT6B. Hash SQL vérifié avant application : `701B568C49FF7E7C589D29BB3EEFD4B61FF238D44680749CF7ADEC50B84E01A5`. Rollback disponible et vérifié : `CB56A6895D9BE6E68E09FD395BE41BD729A2F00E03DD776D580097C571697AD2`.
- Cible : ONEPILOT `eqoddpmvxxfykumnvill`, PostgreSQL 17.6. Migration distante appliquée une fois sous la version `20261007222733`, nom `p6one_v18_lot6b_commerce_projects`.
- Backup pré-cutover créé et restauré dans un PostgreSQL 17.6 jetable avant application. Scope : rôles, schéma/données `public`, schémas/données applicatifs et extraction ciblée LOT6B. Les objets Auth n'étaient pas modifiés par le candidat et n'ont pas servi de preuve de restore LOT6B.
- Vérification post-apply : schéma `p6one_delivery`, 12 tables, 40 fonctions, 8 wrappers publics, colonnes/index/triggers attendus, RLS active, aucun grant table à `PUBLIC`/`anon`/`authenticated`, aucun execute à `PUBLIC`/`anon` sur les fonctions privées.
- Intégrité pré/post : organisations 3, memberships 10, Founder actif 1, canonical grants 87, opportunités 3, documents commerciaux 9, projets 3, livrables 3 et versions documentaires 3 inchangés. Zéro orphelin de version devis et zéro doublon de version/référence projet.
- Smoke build final : Commerce, devis canonique et validité réelle, Commandes (empty state distant honnête), Projets, Documents et Process Center chargent. Lecture ASTERIA autorisée, voisin NEXA refusé `TENANT_DENIED`, acteur sans droit refusé `ROLE_DENIED`, Founder AAL2 reconnu. F5 Commerce et second read PASS. Aucun log error-like Supabase dans la fenêtre du cutover.
- Le dataset QA économique/commande LOT6B n'était pas présent sur la cible avant migration et n'a pas été recréé. Les preuves fonctionnelles locales READY_FOR_GO sont réutilisées ; le smoke distant vérifie contrat, routes, schéma, sécurité et absence de dérive.
- `LOT6C = ARCHITECTURE_READY` ; `LOT6C_IMPLEMENTATION = NOT_STARTED` ; `LOT6C_PRECONDITION = LOT6B_CLOSED`.
- Backlog non bloquant conservé : exports avancés ; retouches cosmétiques/aide ; intégrations futures Stripe/Resend/Vercel.

Ce bloc prévaut sur tous les checkpoints LOT6B historiques ci-dessous.

## Checkpoint Sol local — 2026-10-07 — CONTINUE_LOT6B

- DONE : sources PDF intégrées au dépôt principal, génération réelle et snapshots/catalogue/audit persistants ; seconde lecture/F5 et inspection de trois pages par document ; confidentialité client PASS ; concurrence documentaire PG17.6 PASS ; vues Opportunités canoniques et Kanban light/dark/responsive/F5/agrandissement Golden observés.
- Contrôles main : tests LOT6B 135/135 PASS ; TypeScript, ESLint ciblé, build réel main et git diff --check PASS. Recette globale non complète, ne pas transformer ces contrôles en READY_FOR_GO.
- Restes : fraîcheur V1→V2 Chrome et revues/variance finales ; compatibilité des anciennes routes Commerce ; validité canonique du devis absente du snapshot PDF ; scan exhaustif dead-controls et runbook final.
- Garde legacy conservé : adaptation pré-garde refusée par auto-review (risque READ vs ancien edit/resource), aucun contournement ; autorisation explicite avant changement de cette frontière.
- SQL main/staging identiques : `92878F6199CF3B1C31B70B49DA60273F80D763EE1607AE9F88FBD5167BB84224` ; rollback `CB56A6895D9BE6E68E09FD395BE41BD729A2F00E03DD776D580097C571697AD2`. INTERMÉDIAIRE NON AUTORISABLE.
- PG17.6 replay/rollback/reapply local PASS, nouvelle concurrence document PASS ; rollback de données commises reste dépendant d'un backup/réconciliation explicite.
- Référence : `P6ONE_V18_LOT6B_FINAL_REPORT.md` ; artefacts dans le workspace documentaire `lot6b-stage/evidence/lot6b-final/`.
- REMOTE_MUTATION = NONE ; LOT6B = IN_PROGRESS ; LOT6C = BLOCKED_BY_LOT6B ; aucune demande de GO distant.

Ce bloc prévaut sur les anciens checkpoints, sans effacer leurs preuves.

## Checkpoint prioritaire — Process/Planning/Livraison/Clôture validés, handover en recette — 2026-10-04

- DONE: acquisitions préservées. Process géométrie6/zoom/pan/fit/fullscreen/dark/lien métier DB/audit/F5 PASS ; WBS/Gantt/PERT et carte/courbe canoniques PASS. Transmission QA acquise non rejouée. Décision client QA reçue → DB/audit/F5 et CLOSURE GO16eb3024-1012-404b-8da4-db3cab1c682d PASS ; détail4tailles×2thèmes/Escape, Member et UUID voisin DENY, CSRFsansOrigin DENY, réécriture DENY. Concurrence client même requête/audit unique et décisions opposées sérialisées PASS. Review Dossier ajouté sans changement backend ; build produit92068 exit0 et contrat1/1 PASS.
- IN_PROGRESS: nouveau scénario connecté AVV→Projet sur opportunité Boréal existante : scripts/avv-project-handover-browser.cjs prêt, non exécuté. Recette3020 rebuild nouveau distDir après EPERM cache OneDrive ; aucun cache supprimé, TypeScript strict conservé. Validation enregistrée finale session33723 en cours. Génération documentaire, adaptateurs/capacités métier restants et acceptation exhaustive non encore revendiqués ; aucun GO.
- BLOCKED: aucun blocage externe ; fallback Chrome/Playwright autorisé, aucune nouvelle MFA.
- NOT_STARTED: SQL distant LOT6B ; gate final ; LOT6C+ ; Stripe/agents IA/p6one-web.
- NEXT_EXACT_ACTION: attendre notre build recette session68070 (--projects --production --build-tag=handover20261004), logs/evidence/local-project-recipe.json donnent le nouveau PID une fois STARTED. Préserver3018/3019. Lancer scripts/avv-project-handover-browser.cjs avec DB browser_20261004av ; reprend sans doublonner quote/costing/order/gates si interruption. Ne pas relancer client-decision installer, déjà installé DB6DBE…20A3 ; ne pas refaire SELF/CROSS/READY/SEND/acceptation/clôture acquis. Poll validation33723, puis constater les preuves restantes, aucun GO maintenant.
- LAST_COMMAND: build produit92068 exit0 ; validation35548 tests/lint/diff exit0 dans repo réel ; contrats client2/2 et dossier1/1 PASS. Essai des tests depuis staging incomplet échoué par imports/cwd, remplacé par la validation du repo réel. Build recette16484 EPERM uniquement, aucun échec source ; nouveau distDir68070 en cours.
- LAST_TEST: browser-project-client-closure/results.json PASS ; client-decision-concurrency.json PASS SHA DB6DBE…20A3 ; PG17.6 bg replay/reapplyDENY/rollback exact avant=après b0a22948e55ff61e39588808c4aa4bcd. Process concurrence C920 acquise, algorithmes Process inchangés.
- LAST_SHA: DB6DBE9EA6026820E9A6C0EDC1E85504D01B2A10A5589772C42D8EADBA6F20A3 INTERMÉDIAIRE LOCAL NON AUTORISABLE ; rollback83F5CBD27E53619B548F9891369AE021F6A0C81C53B571C1D0F8BFE620F0FF8C.
- REMOTE_MUTATIONS: NONE LOT6B ; clones locaux uniquement.
- GO_REQUIRED: YES, futur candidat FINAL seulement. LOT6B=IN_PROGRESS ; NEXT=CONTINUE LOT6B.

Ce bloc prévaut sur tous les anciens PID/SHA/checkpoints ci-dessous.

## Checkpoint prioritaire — processus personnalisés / PERT — 2026-10-04

- DONE: acquisitions préservées. Chrome local Launch/Design GO → DB/audit/seconde lecture/F5 PASS ; Ready prématuré refusé et décision DB nulle. 120/120 tests LOT6B PASS. Replay PG17.6 ay : processus ADAPT/SAVE/PUBLISH/VERSION, RACI, immutabilité, idempotence et tenant DENY PASS ; rollback exact avant/après 8591fa6587f28ea06aa49135e613e2c1 ; reapply DENY.
- IN_PROGRESS: éditeur/versioning/RACI Process Center, synoptique adaptatif, sélection dark ; preuve Chrome nouvelle choroplèthe/S-curve ; fullscreen PERT (résumés secondaires réduits pour réserver la surface au réseau) ; livraison Projet et profondeur métier restante. LOT6B non prêt au GO.
- BLOCKED: aucun blocage externe ; contrôle Chrome détaché remplacé par Chrome/Playwright autorisé.
- NOT_STARTED: SQL distant LOT6B ; LOT6C+ ; Stripe/agents IA ; p6one-web.
- NEXT_EXACT_ACTION: copier seulement les deltas Process/PERT/Form/CSS vers produit et recette, vérifier TypeScript et ESLint. Recette locale 3020, DB browser_20261004av, PID5220 à vérifier avant arrêt ; aucune nouvelle MFA. Installer uniquement le delta Process dans ce clone local déjà muni du précédent candidat, puis rebuild recette et browser UI→DB→audit→F5. Ne pas réappliquer le candidat complet à av, ne pas recréer les reviews GO existantes. Conserver 3018/3019 et toutes les preuves acquises.
- LAST_COMMAND: replay.cjs ay exit0 ; tests120/120 ; TypeScript63837 avait une erreur processEditing (type du code RACI), corrigée localement, contrôle à relancer.
- LAST_TEST: PG17.6 ay PASS ; WBS/Gantt/PERT calculés Chrome PASS, fullscreen encore à revalider après delta. Nouveau Process editor/layout non encore prouvé en navigateur.
- LAST_SHA: candidat INTERMÉDIAIRE EC0D712381EA4E0EE475A3EB2AF4051FE75D3D7F1F008F608B56792E527B782F ; rollback6BA1EE8970BD1898B499872B22F17EA3E4CC47B1907F85B7E3C099520DBCE0A9. Aucun SHA ne constitue un GO.
- REMOTE_MUTATIONS: NONE LOT6B.
- GO_REQUIRED: YES, futur candidat FINAL exclusivement. NEXT=CONTINUE LOT6B.

Ce checkpoint prévaut sur tous les anciens PID/SHA ci-dessous.

## Checkpoint FINAL ACTUEL — LOT6B import prouvé / gates Projet / PERT — 2026-10-04

- DONE (delta actuel): import XLSX réel UI→DB→audit→refetch→F5 PASS, sourceRows9,10 et original conservé ; Process Center six références/connecteurs/boucles/RACI/export SVG/clavier/fullscreen/quatre tailles×deux thèmes PASS. PERT : durées ouvrées canoniques, FS/SS/FF/SF et retards, cycles/reférences invalides refusés, résumé WBS non double-compté ; cinq tests PASS. Gates DESIGN/READY_FOR_DELIVERY/CLOSURE : snapshots canoniques immuables/fraîcheur, prérequis lancement, validations réelles, zéro livrable ne donne pas un GO, livraison liée au gate si activé. Replay PG17.6 au PASS, rollback exact df5979c99a38b249622c0f95bf6fd9c5, reapply DENY. Concurrence économique courante : trois courses verrouillées, décisions périmées refusées PASS.
- IN_PROGRESS (delta actuel): profondeur Projet avec vrai dataset lié et preuves WBS/Gantt/PERT/S-curve ; analytics Commerce navigateur après correction axes/légende ; vraie choroplèthe ; concurrence import/gates Projet. LOT6B non prêt pour GO.
- BLOCKED (delta actuel): aucun blocage réel ; Chrome interactif instable, fallback Chrome/Playwright autorisé réutilisé. Aucun nouveau MFA requis.
- NOT_STARTED (delta actuel): SQL distant LOT6B, gate final, LOT6C+, Stripe, agents IA, p6one-web.
- NEXT_EXACT_ACTION (prioritaire): build produit session23939 terminé exit0. Préparer recette locale projets depuis clone replay_20261004au avec candidat91A705…F1D64 ; conserver clone importas et ses preuves. Arrêter seulement le PID350280 de notre recette3020 après contrôle identité, jamais3018/3019. Copier les deltas ciblés, démarrer recette projets production, finir analytics et visualisations Projet sur données canoniques ; ne pas demander GO. Aucun replay des acquisitions.
- LAST_COMMAND (actuel): npm run build session23939 exit0 ; TypeScript session38313 exit0 ; ESLint ciblé exit0 ; replay.cjs au exit0 ; economic-concurrency.cjs b exit0.
- LAST_TEST (actuel): 110/110 tests LOT6B PASS ; cinq tests PERT inclus. PG17.6 workflow/costing/order/import/project-gates/reapply/rollback PASS. Build produit final actuel PASS. Analytics fullscreen réellement agrandi mais preuve complète encore ouverte (sélecteur sortie corrigé, axes/légende nécessitent nouveau build recette).
- LAST_SHA (actuel): 91A7057E808EB6DF479CD081193B1F69256B55F0B4F06B65B518E2BF260F1D64 INTERMÉDIAIRE LOCAL NON AUTORISABLE ; rollback3A558B15C63AACC287C6BCCDD9F110993118AB02CFFD45ADA0334F79DF3F47C7.
- REMOTE_MUTATIONS (actuel): NONE LOT6B ; aucun SQL/donnée/Auth/MFA/Storage/Edge distant.
- GO_REQUIRED (actuel): YES futur candidat FINAL uniquement. LOT6B=IN_PROGRESS ; NEXT=CONTINUE LOT6B.

Le bloc ci-dessus prévaut ; les entrées suivantes sont historiques et leurs SHA/PID ne doivent pas servir à la reprise.

- DONE: commandes UI création/publication MATCH → DB/audit/second read/F5 PASS ; reprise ciblée même commande, nouvelle version DRAFT conditions90jours → CRITICAL_VARIANCE UI clair/sombre PASS. Aucun fixture précédent recréé. Build produit post-commandes PASS. Import confirmé atomique Organizations/Contacts/Opportunities dans le candidat UNIQUE : parsing original serveur, SHA source, validation bornée, mapping explicite, no auto-merge, idempotence, batch immuable et objets/audits/provenance ; autres modèles restent aperçu honnête. 102/102 tests impactés + TypeScript + ESLint exit0 session85702. PG17.6 ar workflow/costing/order/import/reapplyDENY/rollback exact PASS (empreinte6a80497aabdc8c5248cedbafff1d2fd6), séquences réconciliées clone seulement.
- IN_PROGRESS: XLSX réel à compléter après CSV PASS ; concurrence candidat courant ; analytics Commerce, profondeur Projet, processus/RACI et Graph Golden navigateur. Analyses locales ajoutées (funnel actuel, gain/perte, tendance de création, conversion de cohorte, marge estimée, géographie tabulaire, échéances), EUR sans mélange de devises ;17/17 tests + TSC + ESLint exit0 session30783. Liens synoptiques ciblent documents/revues/livrables avec section canonique. Dernier build produit antérieur au delta import, à relancer.
- BLOCKED: aucun blocage réel ; aucun besoin MFA Founder. Clones locaux et credentials privés seulement.
- NOT_STARTED: SQL distant LOT6B, gate final, LOT6C+, Stripe, agents IA, p6one-web.
- NEXT_EXACT_ACTION: recette93998 build/start3020 PASS sur même clone browseras ; import XLSX réel UI→DB→audit→refetch→F5 PASS (browser-import-xlsx/results.json, sourceRows9,10, original conservé). ProcessCenter six références, boucle/connecteurs, drilldown clavier/focus, RACI, export SVG réel, fullscreen, quatre tailles×deux thèmes et lien chiffrage vers vraie section PASS (browser-process-center/results.json). Poursuivre PERT canonique (durées inconnues/cycles/liaisons+retards), données/visualisations Projet, gates DESIGN/READY_FOR_DELIVERY dans candidat UNIQUE puis replay/concurrence. Analytics navigateur encore à fermer.3018 utilisateur/3019 helper intacts. Ne pas demander GO maintenant.
- LAST_COMMAND: session85702 tests102/102 → TSC → ESLint exit0 ; replay.cjs ar exit0 ; order-resume-browser.cjs exit0 ; build produit post-commandes exit0.
- LAST_TEST: PG ar import atomique/provenance/retry/tenantdeny/audit/immutabilité PASS ; concurrence économique SHA169… historique PASS, à actualiser. Chrome import CSV2objets : zéro écriture avant confirmation, DB/audit/SHA/lignes source2,4/refetch/F5/4tailles×2thèmes PASS (browser-import-ui/results.json). Six routes négatives A/B/C403DENY sans metadata PASS (boundaries.json). Browser order-resume.json PASS. XLSX UI encore non revendiqué.
- LAST_SHA: A6E31A20A22A25DF9060B512840A126FE60C88DA29D97E069FCEF16263B0E603 INTERMÉDIAIRE LOCAL NON AUTORISABLE ; rollback3A558B15C63AACC287C6BCCDD9F110993118AB02CFFD45ADA0334F79DF3F47C7.
- REMOTE_MUTATIONS: NONE LOT6B ; aucune écriture schéma/données/Auth/MFA/Storage/Edge distante.
- GO_REQUIRED: YES pour futur candidat FINAL uniquement. LOT6B=IN_PROGRESS ; NEXT=CONTINUE LOT6B.

## Checkpoint historique — LOT6B chiffrage UI prouvé / commandes versionnées — 2026-10-04

- DONE: acquis LOT0–6A conservés. Détail chiffrage tenant-only paginé10versions, éditeur Golden17colonnes, publication et seuils de marge versionnés Admin. Chrome local QA Owner : UI création→publication→DB25025/50050centimes/marge50%→audit→second read→F5 PASS ; quatre tailles × deux thèmes sans overflow racine/erreur client. QA Admin APPROVE refusé par rôle, aucun droit modifié. Candidat UNIQUE : vrai quote_version_id/costing_version_id, snapshot immuable/freshness/qualification/handover ; lignes commande versionnées avec conditions commerciales et écarts MATCH/MINOR/MAJOR/CRITICAL, GO critique refusé sauf modèle de dérogation gouvernance + audit ; création projet reprend le prix commandé et la base de coût revue. PG17.6 clone an replay/workflow/costing/order-variance/reapplyDENY/rollback exact PASS (empreinte45849d2155a59f6965dc63f8c6202bbb), trois séquences réconciliées uniquement dans le clone. 289/289 tests impactés PASS. Process Center six références DRAFT visible dans Chrome ; dernier delta géométrie/KPI/links stage copié produit.
- IN_PROGRESS: build final ; recette UI lignes commande/écarts/gates sur nouveau clone local avec candidat courant ; snapshot/freshness UI ; concurrence économique/commande actuelle ; import confirmation serveur/audit/F5 ; profondeur analytics/Projet et conformité Graph/Page anatomy. TypeScript/ESLint derniers deltas commandes PASS. Ces capacités restantes ne sont pas déclarées livrées.
- BLOCKED: aucun blocage réel. Recette exclusivement locale3020 avec Auth/REST127.0.0.1 ; Auth clone aligné sur métadonnées techniques82migrations et PK identities acquises en lecture seule, aucun compte/facteur/session réel modifié. Le serveur dev lent a été remplacé uniquement par son propre build/start local. Chrome extension upload non autorisé ; fallback automatisé autorisé, sans élargissement de permissions.
- NOT_STARTED: SQL distant LOT6B, gate final, LOT6C+, Stripe, agents IA, p6one-web.
- NEXT_EXACT_ACTION: attendre le build recette session87658 : nouveau clone browserao créé depuis an, candidat169…5D95 appliqué localement une seule fois, Auth provenance technique locale acquise réutilisée, app3020/proxy56330/Auth56342/REST56341. Ancien PID267584 arrêté après vérification identité ; preuves ai conservées. Continuer P6OrderSheet/p6_order_detail UI→DB→audit→F5 + revue critique/freshness, puis build produit. TypeScript/ESLint session42708 exit0. Helper3019 PID263288,3018 utilisateur intact. Ensuite import serveur, analytics/profondeur Projet et Process Center navigateur, dans le MÊME candidat. Ne pas rejouer MFA/cutovers ni anciens PASS.
- LAST_COMMAND: copie ciblée17fichiers SHA PASS puis contrat commercial-documents actualisé ; session42708 tests→TSC→ESLint exit0. costing-ui-browser.cjs exit0 Owner local. replay.cjs clone an exit0 ; concurrence costing clone b12créations+8retries PASS pour SHA précédentF759…BFEC uniquement. Build recette87658 en cours.
- LAST_TEST: 289/289,0fail/skip/todo. Recette chiffrage evidence/browser-costing-ui/results.json PASS. PGan workflow/costing/order variance/waiver/snapshot/tenantDENY/reapplyDENY/rollback PASS. Dernier build produit antérieur au delta commandes PASS ; build recette locale3020 PASS chiffrage, à ne pas confondre avec build produit final.
- LAST_SHA: 16969461769EDEDE045AB52C1ED9E8A461A3F33E9E0369AAB5FD30B0A0005D95 INTERMÉDIAIRE LOCAL NON AUTORISABLE ; rollback3BAE17AB9A591B335C43D7D345B32F00D30ECF8A99E66205CBDF542962239864. Recalcul obligatoire après tout delta SQL.
- REMOTE_MUTATIONS: NONE LOT6B. Aucun DDL/DML/Auth/MFA/Storage/Edge distant ; clones locaux uniquement.
- GO_REQUIRED: YES futur candidat FINAL seulement. LOT6B=IN_PROGRESS ; NEXT=CONTINUE LOT6B. Aucun GO à demander maintenant.

## Checkpoint historique — LOT6B chiffrage persisté local — 2026-10-03

- DONE: acquis LOT0–6A et delta processus/documents/checklist/import local conservés. Candidat UNIQUE étendu à costing_versions liées au devis existant, lignesJSON d’entrée figées, calcul serveur exact centimes13types, état DRAFT→PUBLISHED, refus version périmée/montant incohérent/vendor voisin, publication APPROVE, audit motif/autorité/version/policy, read-model résumé paginé tenant-only. PG17.6 z replay/rollback exact/reapply guard PASS. Concurrence chiffrage12versions1–12 +8retries sans doublon +12audits, dernière publication uniquement PASS.468/468 tests,0skip/0todo ; ESLint delta,build,TSC après build et diff PASS.
- IN_PROGRESS: éditeur/table chiffrage17colonnes et lecture détaillée ciblée ; snapshot décision provenant de la version publiée, GO fail-closed sur dossier absent/périmé et révision explicite ; order lines/variance ; import serveur confirm/write/audit ; génération document ; adaptateurs Commerce legacy/kanban/choroplèthe ; profondeur Projet WBS/Gantt/PERT/S-curve ; exports et recette UI→DB→audit→second read→F5. Les deux commandes chiffrage sont LOCAL CANDIDATE, pas activées DEV.
- BLOCKED: aucun runtime/test/build bloqué. Upload Chrome extension sans permission fichier (non élargie) : UI mapping complet encore non prouvé ; moteurs/12feuilles réellement testés. Ce problème ne bloque pas la suite locale.
- NOT_STARTED: gate final/SQL distant LOT6B/LOT6C+/agents IA/Stripe/p6one-web ; aucun sous-lot.
- NEXT_EXACT_ACTION: reprendre candidate1D321B…916A3 et costing_versions : relier START_GATE/DECIDE_GATE aux versions économiques publiées pour AVV/QUOTE, snapshot immuable et contrôle fraîcheur (nouvelle version invalide ancienGO), puis éditeur Golden17colonnes + lecture détaillée ciblée/validation réelle. Réutiliser command.ts et commercial_documents, pas de seconde source devis. Adapter tests/workflow-pg17.sql aux nouvelles préconditions sans retirer les refus historiques. Nouveau clonePG17.6/replay/rollback/concurrence après deltaSQL ; pas de SQL distant. Helper3019 PID5744 sur build courant ;3018 intact. Acquis shell/MFA/cutovers non à rejouer.
- LAST_COMMAND: session29892 tests→ESLint→build→TSC exit0 ; décompte exact468/468 exit0 ; replay.cjs clone20261003z exit0 ; costing-concurrency.cjs exit0 ; copie ciblée command/tests/candidat/rollback byte-identical ; runtime3019 identité vérifiée/redémarré.
- LAST_TEST:468/468,0fail/skip/todo. PGz empreinte before=after ad8be171512f8adcf91d990dc37a45e4 ; trois séquences réconciliées clone local. Concurrence DB p6one_v18_lot6b_concurrency_costing_20261003a :12créations+8retries/audit/idempotence/publication PASS. Browser process/NA acquis au delta précédent inchangé ; pas de nouvelle recette UI chiffrage revendiquée.
- LAST_SHA:1D321B4F2DC8A835FFBF377B0E5BC76B98F60062B9F29AB859E8EEB8350916A3 INTERMÉDIAIRE LOCAL NON AUTORISABLE ; rollbackAE80D2613D9DC8FDCC28A8E5DFC7C5511236DE00A02201867FB1987A605D2AFE. XLSX5F4E9A…818F inchangé. Tous anciens SHA/PID historiques.
- REMOTE_MUTATIONS:NONE LOT6B ; sign-ins QA/audits lecture existants uniquement. SQL/tests métier/concurrence exclusivement clones locaux ; aucune mutation schéma/données/Auth/MFA/Storage/Edge distante.
- GO_REQUIRED:YES futur candidat FINAL seulement ; gate NON PRÊT. LOT6B=IN_PROGRESS ; NEXT=CONTINUE LOT6B. Ne pas commencerLOT6C.

## Checkpoint historique — LOT6B processus / chiffrage / aperçu import — 2026-10-03

- DONE: LOT0–6A/shell/densité/isolations conservés. Dernier delta copié dans le produit : six processus définis/P6ProcessFlow réutilisé,35 contrats documentaires,12 modèles Excel DRAFT réellement générés/lus, calculs centimes13types/seuils35-25, comparaison/snapshot détachés, mapping/aperçu CSV-XLSX local, postal pays explicite/manual fallback, Offres & devis, checklist Golden4colonnes/résumé/fraction/N/A neutre. Tests466/466,0skip/0todo ; TypeScript/ESLint ciblé/build/diff PASS. PG17.6 x replay/rollback local exact/reapply refusal PASS. Concurrence acquise sur locks inchangés conservée.
- IN_PROGRESS: LOT6B métier NON COMPLET : persistence chiffrage/version/publication et snapshot économique décision ; révision après décision/freshness ; lignes commande/écarts devis→commande ; confirmation serveur/import/audit idempotent ; génération documentaire ; adaptateurs Commerce legacy, Kanban/choroplèthe canoniques ; profondeur Projet liée WBS/Gantt/PERT/chemin critique/S-curve ; exports/recette mutation UI→DB→audit→second read→F5.
- BLOCKED: aucun défaut runtime/build restant. RPC LOT6B non activées DEV : état honnête. Upload Chrome extension exige permission fichier non accordée, non modifiée ; lecture12feuilles testée, upload/mapping UI complet NON PROUVÉ. Ce blocage outil ne suspend pas la suite locale.
- NOT_STARTED: gate final/SQL distant LOT6B, LOT6C+, agents IA, Stripe, p6one-web. Aucun sous-lot.
- NEXT_EXACT_ACTION: reprendre dans le candidat UNIQUE F4A736…4944A le modèle lignes chiffrage/version/publication immuable + snapshot décision issu de la version persistée, avec freshness/révision explicite ; réutiliser costing.ts et tables commerciales existantes, pas de second devis. Puis order lines/variance et import serveur confirm/write/audit. Tester PG17.6 clone nouveau après deltaSQL ; rollback/reapply/concurrence/SHA final. SQL distant interdit, gate NON PRÊT. Helper3019 PID26788 sert le build courant ;3018 utilisateur intact. Ne pas rejouer MFA/shell/cutovers.
- LAST_COMMAND: build+TSC après build exit0 session85208 ; ESLint/TSC dernier import exit0 session29731 ; tests466/466 session25579 ; process-delta-browser.cjs exit0 ; git diff --check exit0 via approbation read-only (warnings LF/CRLF existants). Produit/stage candidat SHA identiques ; docs/evidence actualisés.
- LAST_TEST:466/466,0fail/0skip/0todo. Chrome Founder N/A critique obligatoire+15OK=100%/0bloquant,KO critique=94%/1bloquant,commentaire sans KO implicite ; fullscreen viewport1200/body980/max-heightnone et bouton sortie PASS. Escape synthétique ne sort pas du fullscreen natif : pas de nouveau PASS humain revendiqué, preuveLOT2 inchangée. Fallback Commerce/Projet quatre tailles×deux thèmes, synoptique replié/clavier/F5/aucun overflow PASS. Classeur13feuilles recalculé/rendu,12schémas réellement lus. PGx before=after a03af63c1109e1404360cbfbcf0e9d85 ; trois séquences capturées/réconciliées dans clone local.
- LAST_SHA: F4A736E0D9FDD6EE8C784269DE05361D13823CDE5B51259EE3091A670BF4944A INTERMÉDIAIRE local NON AUTORISABLE ; rollback7046F782E8599F5B9129B8F76F1EA081D0D71F17394B15AD45B8742D95DBDAB5. XLSX5F4E9A9C9C6239AE740D8DD8674D4FBA96519AF06468E6F6DEA501F4D25D818F.
- REMOTE_MUTATIONS: NONE LOT6B ; connexions QA ordinaires/audits des lectures gardées existantes seulement. Aucun DDL/écriture métier/MFA/Storage/Edge/commit/push/deploy.
- GO_REQUIRED: YES pour futur candidat FINAL seulement ; ne demander aucun GO maintenant. LOT6B=IN_PROGRESS ; NEXT=CONTINUE LOT6B.

Tous les checkpoints/SHA/PID/counts ci-dessous sont historiques et ne remplacent pas le bloc FINAL ACTUEL.

## Checkpoint ACTUEL — LOT6B reprise processus / documents / chiffrage — 2026-10-03

- DONE: acquis LOT0–6A et shell conservés, 352/352 tests avant delta livraison, dernier replay PG17.6 w PASS et rollback exact (empreinte 9c711d20ad293707770f987e2467bd21). Concurrence réelle revue/acceptation PASS sur l’algorithme de verrouillage inchangé ; preuves Chrome de densité conservées. Aucun SQL distant LOT6B appliqué.
- IN_PROGRESS: delta livraison présent uniquement dans le stage ; reprise 984ab7f6 intégrée au périmètre LOT6B existant (processus, documents/templates, chiffrage versionné, écarts commande, imports, checklist Golden et N/A neutre). Ces capacités ne sont pas encore déclarées livrées.
- BLOCKED: dernière revue automatique d’approbation interrompue par limite d’usage, pas par une décision de sécurité. Replay demandé x NON EXÉCUTÉ. Dernier build produit FAIL sur title:string|undefined du harness ; correction title??kind prête dans le stage, pas encore copiée. Ne pas contourner les permissions.
- NOT_STARTED: gate final, SQL distant LOT6B, LOT6C+, Stripe, agents IA, p6one-web.
- NEXT_EXACT_ACTION: poursuivre le delta checklist N/A (JS/SQL/UI/tests) et les fondations métier du nouveau texte ; vérifier la disponibilité de l’approbation avant copie ciblée produit/replay/build. Copier seulement les fichiers modifiés avec contrôle SHA, puis tests/typecheck/lint/build ; nouveau replay exact du candidat unique après consolidation. Ne pas rejouer MFA/shell/cutovers.
- LAST_COMMAND: lecture du texte 984ab7f6 et du stage ; tentative précédente replay.cjs x refusée avant exécution par limite de revue.
- LAST_TEST: 352/352 PASS acquis avant delta livraison. Build58695 PASS ancien ; build8932 FAIL dernier, réparation stage en attente. Serveur helper3019 PID205496 sert encore l’ancien build vert ; serveur utilisateur3018 intact.
- LAST_SHA: stage INTERMÉDIAIRE NON VALIDÉ 972B2778C6713322D886CEA0514752EC9AFD5EB0AEA55128F139832E6C89C604 ; dernier candidat validé w 38D012602FB28E57DF50160FC774A5043FD8E8AA99A653F473867B6122680977, rollback 7046F782E8599F5B9129B8F76F1EA081D0D71F17394B15AD45B8742D95DBDAB5. Aucun SHA n’est un gate final.
- REMOTE_MUTATIONS: NONE LOT6B ; lectures gardées et connexions QA ordinaires acquises seulement.
- GO_REQUIRED: YES, uniquement quand candidat et profondeur métier réellement prêts. LOT6B = IN_PROGRESS.

Le checkpoint suivant est historique, ne pas reprendre ses PID/SHA/commandes.

## Checkpoint historique — LOT6B continuation hiérarchie + commandes canoniques — 2026-10-03

- DONE: LOT0–6A et preuves shell antérieures conservés. Commerce six fonctions métier, Organisations/Contacts deux sous-tabs, Cockpit Synthèse/Analyses/Alertes ; vues distinctes dans toolbar, filtres avancés repliés, aide riche en drawer. Projets navigation locale regroupée sans supprimer de route valide. Lectures canoniques ciblées Organisations/Contacts/Cockpit/Prévisions ; statuts majuscules et étapes FR interprétés correctement, aucune probabilité inventée. Tables legacy Commerce raccordées Golden sans régression de handlers ; KPI mobile corrigé au niveau partagé. Chrome delta A/B/C 3/3 PASS, ASTERIA huit routes/quatre tailles/deux thèmes, F5 lecture, sans erreur client ni débordement racine. Formulaires canoniques Organisations/Contacts et documents préparés avec vraie commande/motif/refetch ; actions d’écriture masquées si service absent. Décision avec dérogation explicite uniquement si template autorise. PG17.6 commandes CRUD, acceptation référencée, revue actuelle, conversion financière, six directions DENY, rollback/reapply PASS. Tests345/345, TypeScript et ESLint ciblé PASS.
- IN_PROGRESS: niveau métier LOT6B encore incomplet : adaptation des pages Commerce legacy aux documents/opportunités canoniques ; configuration numérotation/templates/politiques de livraison UI ; visualisations Projet WBS/Gantt/PERT/chemin critique/S-curve avec objets réellement liés ; choroplèthe canonique ; exports métier complets et recette mutations UI/backend/DB/audit/F5. Ne pas assimiler les contrats/préparation locale à une recette distante.
- BLOCKED: aucun défaut environnement. RPC LOT6B non activées en DEV, état honnête sans faux succès. Aucune nouvelle autorisation distante donnée.
- NOT_STARTED: gate final LOT6B, activation SQL distante LOT6B, LOT6C+, agents IA/Stripe/p6one-web. Aucun sous-lot créé.
- NEXT_EXACT_ACTION: poursuivre le candidat UNIQUE 3C7559…E803C et les surfaces existantes, en priorité configuration/override/delivery UI puis adaptation Commerce et données/visualisations Projet. Terminer le build en session98195 ; redémarrer uniquement helper3019 PID192312 après vérification de son identité, puis smoke des formulaires/lecture sans mutation distante. Ne pas rejouer les acquis shell/LOT0–5/MFA. Nouveau replay seulement si SQL change, nouvel ID clone local exclusivement. Lot toujours IN_PROGRESS ; ne pas demander GO tant que la profondeur métier n’est pas démontrable.
- LAST_COMMAND: replay.cjs clone p6one_v18_lot6b_replay_20261003s exit0 ; tests exit0 ; tsc --noEmit --incremental false exit0 ; ESLint ciblé exit0 ; build final en cours session98195. Serveur utilisateur3018 intact.
- LAST_TEST:345/345,0fail/0skip ; Chrome delta3/3 ; PG17.6 empreinte avant/après856dd5391083cb6e94371fbbbb30d1ff identique. sequenceStateVerified=true : trois séquences public/auth/storage capturées, explicitement restaurées dans le clone local. Nouveaux refus ancienGO après nouvelle revue, suppression document accepté/revu, dérogation interdite, preuve absente, UUID contact/document étranger PASS. Concurrence20+8 acquise sur version antérieure de l’algorithme inchangé ; nouveaux workflows non encore recettés en concurrence.
- LAST_SHA:3C755931461D7CC1619B13D9571800CEC26791D4606FDEF6C1D1E697C17E803C candidat INTERMÉDIAIRE local, NON AUTORISABLE. RollbackB452645932D4BBDCEBE423B54183091D7798EF380E48FAC6BBDA1DB49C5083B8. Tous les anciens SHA LOT6B sont historiques, interdits pour un GO final.
- REMOTE_MUTATIONS:NONE LOT6B (connexions QA ordinaires/lectures gardées seulement ; aucun DDL, écriture métier, MFA, Storage ou Edge).
- GO_REQUIRED:YES pour candidat final seulement ; gate NON PRÊT.

Les checkpoints LOT6A et antérieurs ci-dessous sont des preuves acquises.

## Checkpoint FINAL ACTUEL — LOT6A PASS — 2026-10-03

- DONE: P6ONE_SAAS_V18_LOT6A = PASS pour architecture, contrats partagés et UI locale. LOT0–5 PASS conservés. 70 objets, 35 KPI, 42 termes, 32 contrats de primitives, 20 templates ; inventaires et gaps documentés. Golden Founder réel, export CSV, offres A/B/C, navigation serveur et six frontières inter-tenant prouvés.
- IN_PROGRESS: aucun travail d’implémentation ouvert dans ce package LOT6A.
- BLOCKED: aucun défaut produit connu. Un rafraîchissement Chrome facultatif après les preuves requises a été refusé par la limite d’usage de l’outil ; aucun contournement ni remplacement de cette opération. Les preuves Founder et la recette automatisée finale restent présentes.
- NOT_STARTED: LOT6B–E, LOT7, nouveaux ledgers métier, moteur serveur de numérotation, Stripe, agents IA, p6one-web, production.
- NEXT_EXACT_ACTION: STOP ; faire relire les contrats et gaps LOT6A par le Founder, puis attendre une instruction explicite pour LOT6B. Ne rejouer aucun cutover, aucune mutation ni campagne acquise. Aucun GO SQL à demander pour ce package sans SQL.
- LAST_COMMAND: suites Node 379/379 ; ESLint ciblé exit 0 ; npm.cmd run build exit 0 ; tsc --noEmit --incremental false après build exit 0 ; git diff --check exit 0 ; verify-lot6a-browser.cjs sur build final local3019 exit 0, A/B/C 3/3.
- LAST_TEST: 379/379 PASS, zéro skip/todo ; 21 tests LOT6A. Founder Golden réel, recherche DoD, CSV 42 termes/43 lignes, fullscreen sombre ; A/B/C prix souscrits et F5, six contextes/routes étrangers DENY, Golden non-Founder 404, quatre viewports clair/sombre sans overflow ; ORION recherche Finance absente et recherche Projets fonctionnelle.
- LAST_SHA: LOT6A = N/A, aucun candidat SQL. LOT5 B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2 déjà appliqué, interdit de réappliquer. CSV Founder 6E01F1191B06A8FA676A443E99F5F4C79A8BF2AEFF042BBFAFEC97F7CC18D668.
- REMOTE_MUTATIONS: NONE LOT6A pour schéma et données métier. Connexions QA ordinaires et audits de lecture existants uniquement ; aucune modification commerciale/Profile/MFA/Storage/Edge.
- GO_REQUIRED: NO — aucun SQL LOT6A. Toute mutation future exige son autorisation distincte.

Preuves publiques : `evidence/lot6a/validation.json`, `browser/results.json`, `founder-chrome.json`, CSV et captures. Limites : les primitives CONTRACT_ONLY ne sont pas des moteurs livrés ; DSO réel dépend d’un ledger facture/encaissement absent ; NumberingService et export Project360 restent contrats. Escape natif fullscreen acquis LOT2 inchangé ; headless couvre le vrai bouton de sortie. Aucun verdict plateforme global LOT12.

## Checkpoint historique — LOT6A validation finale — 2026-10-03

- DONE: LOT0–5 PASS conservés ; 70 bindings canoniques, 35 KPI, 42 termes, 32 contrats de primitives, 20 templates, 13 documents métier. Golden Founder réel restauré en runtime production local ; recherche DoD, CSV42termes/43lignes et fullscreen sombre Chrome confirmés. Quatre tailles CSS exactes clair/sombre sans overflow. A/B refus route Golden/metadata étrangers PASS ; offres badges/colonnes partagés PASS. Sidebar et recherche de navigation suivent les décisions serveur.
- IN_PROGRESS: dernier cas limite des calculs (asOf/duplicate/empty) à valider ; build final et recette ORION/offres après redémarrage du serveur de recette3019.
- BLOCKED: aucun défaut produit identifié. Le download CUA a expiré mais fichier CSV42termes réellement produit et vérifié. Playwright headless Escape natif ne déclenche pas la sortie navigateur ; valider sortie par contrôle réel, conserver preuve EscapeLOT2 inchangée.
- NOT_STARTED: LOT6B–E, LOT7, nouveaux ledgers/numérotation backend, Stripe, agents IA, p6one-web.
- NEXT_EXACT_ACTION: copier dernier delta metrics/test/docs, exécuter tests puis build, TypeScript après le build (éviter course des types .next), redémarrer uniquement helper3019 créé par cette recette ; verify-lot6a-browser.cjs puis preuves et clôture. Aucun SQL ni seed ni LOT6B.
- LAST_COMMAND: build précédent exit0 ; ESLint exit0 ; git diff --check exit0 ; Chrome Founder Golden/graphiques et export43lignes confirmé.
- LAST_TEST: 378/378 PASS avant dernier cas limite ajouté. TypeScript précédent PASS ; dernier lancement concurrent build a rencontré .next/types/routes.js transitoire, à relancer séquentiellement.
- LAST_SHA: aucun candidat LOT6A ; LOT5 B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2 déjà appliqué, interdit de réappliquer.
- REMOTE_MUTATIONS: NONE LOT6A (aucun DDL/seed/donnée métier ; sign-ins QA et audits de lecture des contrats existants seulement).
- GO_REQUIRED: NO SQL pour ce package local ; toute mutation future doit avoir son gate distinct.

Les checkpoints ci-dessous sont historiques.

## Checkpoint ACTUEL — LOT6A local — 2026-10-03

- DONE: LOT0–5 PASS conservés. Demande Founder e1a0cc1a lue intégralement ; inventaire schéma DEV en lecture seule ; aucun cutover rejoué.
- IN_PROGRESS: polish offres/badges, rétablissement Golden Founder, registres métier/calendrier/KPI/primitives/navigation et gap analysis.
- BLOCKED: aucun à ce checkpoint.
- NOT_STARTED: LOT6B–E, LOT7, Stripe, agents IA, Resend/Vercel/production.
- NEXT_EXACT_ACTION: terminer le package local lot6a-stage, copier uniquement les fichiers concernés, tester/build et preuve navigateur. Ne pas appliquer de SQL ni démarrer LOT6B.
- LAST_COMMAND: lecture STATUS, sources UI/registries et information_schema DEV readonly.
- LAST_TEST: acquis LOT5 170/170 ; nouvelles règles LOT6A pas encore validées.
- LAST_SHA: LOT5 déjà appliqué B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2, ne jamais réappliquer.
- REMOTE_MUTATIONS: NONE LOT6A ; lectures metadata uniquement.
- GO_REQUIRED: YES seulement si un nouveau candidat SQL s’avère nécessaire. Aucun GO LOT6A reçu.

Les blocs LOT5 ci-dessous sont des preuves acquises ; le prochain travail est exclusivement LOT6A.

## Checkpoint FINAL ACTUEL — LOT5 LIVE FOUNDATION PASS — 2026-10-03

- DONE: LOT0–4 PASS conservés ; P6ONE_SAAS_V18_LOT5=PASS fondation. GO dédié reçu ; SQL exact installé UTC2026-10-02T22:21:54Z. Backup privé courant/restore141tables/PG17.6/replay264cellules/rollback exact/refus reapply PASS. Trois RPC invoker et huit tables RLS deny installées ; douze policies restrictives/9triggers/14fonctions privées. Invariants pré-post intacts. ChromeLIVE A/B/C3/3/secondread/F5/six routes foreign DENY, Founder réel plateforme3tenants puis A/B/C main tenant-only, aucun MFA rejoué ; RPC8profils/anonymous et cross-tenant UUID/écriture/scoreQuality DENY ; audits authority_source=platform_superadmin confirmés.
- IN_PROGRESS: aucun chantier produit ouvert. Contrats paiement/IA restent préparés pour leurs lots dédiés.
- BLOCKED: aucun défaut bloquant LOT5 ; limitations externes/données commerciales non inventées explicites.
- NOT_STARTED: LOT6, StripeLOT10, agents/repository durable IA LOT11, Resend/Vercel/production, p6one-web ; aucune affectation silencieuse des nouveaux tarifs aux tenants.
- NEXT_EXACT_ACTION: STOP ; attendre instruction LOT6. Ne rejouer aucun cutover, candidat LOT5 déjà appliqué ; consulter P6ONE_V18_LOT5_ACTIVATION.md et evidence/post-go/install-receipt.json avant toute reprise. Ne jamais réappliquer B417…B63F2.
- LAST_COMMAND: verify-lot5-live-rpc.cjs 8/8+anon PASS ; verify-commercial-browser.cjs P6_LOT5_LIVE=yes 3/3PASS ; node tsc --noEmit exit0 ; ESLint ciblé exit0 ; npm.cmd run build exit0 ; git diff --check exit0.
- LAST_TEST:170/170 tests impactés PASS ; localPG264cells/immutabilité/lifecycle/contrat licence/rollback exact ; LIVE readmodel/catalogue/F5/isolation/RPCscoreQuality/fine features/IAdenied PASS. Mutations métier positives uniquement au replay LOCAL transactionnel, pas de nouvelle attribution distante. v2 A399/B249/C149annuels,used5/4/1,reserved0 ; zéro nouveau contrat/garantie/change/eligibility/override.
- LAST_SHA:B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2 ; rollback586F4BEE183D079114D452FA509D0A2B7ABDABACBD6E45D376A19D6C114CA6A7 ; clonecourant avant-après1afa3e44ca8e3e3669d492cb8c161711.
- REMOTE_MUTATIONS: LOT5_EXACT_CANDIDATE_APPLIED_ONCE + QA_AUTH_SIGNINS + GUARDED_READ_AUDITS. Aucune mutation commerciale positive QA ; tests writes négatifs refusés. Aucun autre SQL/Edge/commit/push/deploy/p6one-web.
- GO_REQUIRED:NO pour cette clôture ; toute nouvelle mutation structurelle exige un gate distinct.

Advisors classés dans P6ONE_V18_LOT5_ACTIVATION.md et preuvesJSON : RLSsanspolicy privé8 intentionnel ; legacy sécurité hors périmètre conservé ;12indexFK LOT5 INFO à optimiser avant volumétrie sous gate dédié. Education DRAFT799, IA PLANNED/exécution interdite, contrats A/B inconnus, aucune facturation/consommation simulée. Pas de verdict plateforme global LOT12.

Les checkpoints ci-dessous sont historiques et ne remplacent pas ce verdict FINAL ACTUEL.

## Checkpoint ACTUEL — LOT5 GO reçu / pré-installation — 2026-10-03

- DONE: GO humain LOT5 reçu pour B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2 ; projet DEV exact ACTIVE_HEALTHY/PG17.6/LOT5 absent ; backup privé courant complet ; restauration PG17.6 PASS/141 tables ; définition RPC rollback conforme ; replay exact/264 cellules/refus reapply/rollback exact PASS sur clone courant.
- IN_PROGRESS: appliquer uniquement le candidat exact puis recette LIVE bornée ; LOT0–4 PASS conservés.
- BLOCKED: aucun.
- NOT_STARTED: installation distante LOT5, LOT6, Stripe/Resend/Vercel/agents IA.
- NEXT_EXACT_ACTION: exécuter scripts/apply-lot5-exact.cjs UNE FOIS ; si receipt présent ne pas rejouer ; inspecter post-install et invariants, puis recette LIVE. Candidat B417…B63F2, rollback 586F…CA6A7.
- LAST_COMMAND: restore-lot5-current.cjs PASS ; verify-lot5-pg17.cjs clone p6one_v18_lot5_go_replay_20261003 PASS.
- LAST_TEST: restauration141tables/Founder Auth-Profile1/tenants3 ; empreinte replay avant-après 1afa3e44ca8e3e3669d492cb8c161711 égale ; catalogue/lifecycle/licences/isolation264 cellules PASS.
- LAST_SHA: B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2.
- REMOTE_MUTATIONS: NONE LOT5 à ce checkpoint. Backup lecture seule.
- GO_REQUIRED: NO — GO dédié reçu ; aucun autre lot autorisé.

Preuves actuelles : lot5-stage/evidence/post-go/current-backup.json, current-backup-restore.json, pg17-result.json et pg17.log. Logs/data privés uniquement dans C:/ONEPILOT_PRIVATE/P6ONE_V18_LOT5/pre-foundation/20261002T221646Z. Runtime local3018 existant navigateur/login sans erreur.

## Checkpoint FINAL ACTUEL — LOT5 PRE-GO — 2026-10-02

- DONE: LOT0–4 PASS conservés ; consolidation LOT5 locale finale PASS : garantie12mois, Education799TTC DRAFT, lancement/futur TTC-HT par licence, licences distinctes du plafond, contrat AI5%/8% mensuel/pacing/routing, offre courante avant comparaison, Qualité fine plan+IAM. 170/170 tests, TSC/ESLint/build/diff PASS. PG17.6 replay/rollback exact/reapply refusal PASS. Chrome A/B/C3/3 et Founder réel PASS ; quatre viewports lightdark. Abonnements DEV v2, utilisés5/4/1, réservés0 inchangés.
- IN_PROGRESS: LOT5 activation puis recette LIVE après nouveau GO ; aucune exécution AI/provider activée.
- BLOCKED: aucun défaut local connu ; GO SQL distant pas donné. Anciens SHA C42CCE4F…/79D709… OBSOLÈTES, interdits.
- NOT_STARTED: SQL LOT5 distant, recette commerciale LIVE LOT5, LOT6, Stripe LOT10, agents/adaptateurs durables AI LOT11, p6one-web/Resend/Vercel/production.
- NEXT_EXACT_ACTION: attendre **GO P6ONE SAAS V18 LOT5 SUBSCRIPTION FOUNDATION** pour SEUL candidat SHA **B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2**, gate P6ONE_V18_LOT5_GATE.md. Après GO : backup DEV privé courant/restore PG17.6, confirmer SHA/baseline/rollback RPC qualité, appliquer uniquement ce SQL (pas db push), post-invariants et recette LIVE réversible. Ne rejouer aucun LOT0–4, ne démarrer LOT6.
- LAST_COMMAND: npm.cmd run build exit0 ; ESLint ciblé exit0 ; git diff --check exit0 ; verify-lot5-pg17.cjs clone p6one_v18_lot5_economics_20261002g ; verify-commercial-browser.cjs Chrome3/3 exit0. Vérification DEV READONLY : Postgres17.6 / schémaLOT5absent /0versionsf650.
- LAST_TEST: 170/170 impactés PASS ; SQL264cells/licences10-8-1-1/12monthGuarantee/Edu799/DRAFT/cross-tenantread-write/directUUID/QualitéRPC-deny/lifecycle/audit/rollbackexact PASS. Chromecurrentfirst/annual149-399-249/legacylabel/compare/4cards/priceunits/12months/Education/+N/search/CSV/copy/fullscreen/F5/sixforeignroutes PASS. Quatre tailles390/768/1440/1920 clair-sombre sans overflowracine. Founder Chrome existant catalogue et ORION inspectés ; MFA acquis non rejoué.
- LAST_SHA: candidat FINAL B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2 ; rollback 586F4BEE183D079114D452FA509D0A2B7ABDABACBD6E45D376A19D6C114CA6A7 ; empreinte contrôlée avant/après a711a246f329de2baa6870fb0c9d5bc5.
- REMOTE_MUTATIONS: NONE SQL/DDL/métier LOT5. Logins QA ordinaires et audits de lecture existants, sans mutation commerciale/profil/MFA. Aucun schema/Edge/deployment/commit/push/p6one-web.
- GO_REQUIRED: YES — autorisation dédiée au candidat FINAL seulement.

## Limites honnêtes, non bloqueurs pré-GO

AI cost gate = contrat serveur testé ; repository durable/provider/ledger LOT11 pas livré et tous entitlements AI execution disabled. Quotas quantitatifs non décidés = NULL, pas consommation fictive. Education DRAFT/non activée ; SMTP/Stripe non connectés. A/B licences achetées historiques inconnues, affichage Contrat non renseigné (pas50/10 gratuites). Revue React : primitives Golden partagées, pas autorité du client ni nouvelle requête liée fullscreen. Escape fullscreen natif preuve LOT2 acquise ; headless couvre sortie bouton/fullscreenchange.
Preuves local stage : evidence/pg17-result.json, pg17.log, commercial-browser/results.json et captures. SHA source/destination doit être confirmé avant application distante.

## Historique conservé ci-dessous — aucun ancien checkpoint/SHA/GO LOT5 ne fait foi

## Checkpoint ACTUEL — nouvelles décisions Founder (2026-10-02)

- DONE: LOT0–4 PASS conservés. Anciennes preuves LOT5 conservées uniquement comme historique.
- IN_PROGRESS: candidat LOT5 unique : garantie 12 mois, Education 7,99 TTC, prix TTC/HT par licence, licences contractuelles distinctes des limites techniques, quotas IA 5% cible/8% plafond et offre tenant prioritaire.
- BLOCKED: aucun GO valide pour le candidat précédent ; C42CCE4F7003FFB9DBDA53E4E2850BC67ADC9BA399FCE8676FFA1ECF16597995 OBSOLÈTE, NE PAS APPLIQUER.
- NOT_STARTED: SQL LOT5 distant, LOT6, Stripe LOT10, agents LOT11, p6one-web.
- NEXT_EXACT_ACTION: terminer la consolidation locale du SQL unique et des contrats/UI selon le texte Founder d664f95d ; rejouer PG17.6/rollback exact/reapply, tests/build/browser, recalculer SHA puis produire un nouveau gate. Aucun SQL distant avant nouveau GO dédié.
- LAST_COMMAND: lecture du STATUS et des nouvelles décisions Founder ; aucun cutover.
- LAST_TEST: anciens 157/157 acquis, à revalider après modifications ; ne pas extrapoler ces résultats aux nouvelles règles.
- LAST_SHA: C42CCE4F7003FFB9DBDA53E4E2850BC67ADC9BA399FCE8676FFA1ECF16597995 OBSOLÈTE ; nouveau SHA à calculer après validation.
- REMOTE_MUTATIONS: NONE.
- GO_REQUIRED: YES — nouveau candidat final seulement.

## Historique OBSOLÈTE ci-dessous — ne pas utiliser les anciens GO/SHA

## Checkpoint courant — consolidation commerciale finale (2026-10-02)

- DONE: LOT0–4 PASS conservés. Lancement 9,90/19,90/34,90 et annuels 99/199/349 ; standard futur 12,90/24,90/39,90 et annuels 129/249/399. Enterprise sur devis. Garantie individuelle 24 mois calendaires/versions immuables/grandfathering v2. Education Solo remise DRAFT configurable, aucune remise active. Matrice canonique 31 sous-capacités/14 catégories, 248 cellules SQL et UI issues des entitlements. IA Solo aucune/Pro essentielle/Business avancée/Enterprise options, toutes PLANNED LOT11, exécution refusée. Chrome ORION/ASTERIA/NEXA 3/3 : cartes/prix/+N/search/Export CSV/Copy/fullscreen/F5/tenant boundaries et quatre tailles clair/sombre PASS. Captures inspectées ; no client errors. PG17.6 replay/rollback exact/reapply refusé PASS. Aucun abonnement v2 réaffecté.
- IN_PROGRESS: LOT5 installation et recette distante du contrat commercial APRÈS GO seulement. Préparation commerciale locale finale terminée.
- BLOCKED: aucun bug produit connu ; GO distant non donné, ancien candidat interdit.
- NOT_STARTED: SQL LOT5 distant, Stripe LOT10, IA LOT11, LOT6, p6one-web/Resend/Vercel/production.
- NEXT_EXACT_ACTION: attendre GO P6ONE SAAS V18 LOT5 SUBSCRIPTION FOUNDATION pour SEUL candidat SHA C42CCE4F7003FFB9DBDA53E4E2850BC67ADC9BA399FCE8676FFA1ECF16597995. Après GO : backup DEV privé courant, restore PG17.6, baselines/SHA, appliquer seulement ce fichier, puis inspecter invariants et recetter le contrat LIVE avec restauration QA/audits conservés. Ne jamais appliquer 79D709... ni refaire LOT0–4. Pas de db push global. Aucun LOT6.
- LAST_COMMAND: npm.cmd run build final exit0 ; npx.cmd tsc --noEmit exit0 ; ESLint ciblé exit0 ; replay verify-lot5-pg17.cjs clone p6one_v18_lot5_commercial_20261002d ; Chrome verify-commercial-browser.cjs 3/3 PASS. Hash source/destination SQL identique, git diff --check PASS.
- LAST_TEST: 157/157 impactés PASS après dernier delta readonly Education/remises ; LOT1/security/LOT2/LOT3/LOT4/Golden inclus. SQL 248 cellules/garanties indépendantes/6 read-write cross-tenant/UUID/MFA-session-role guards/prix brouillon/immutabilité PASS. Chrome dernier build : catalogue PRÉPARÉ, prix v2, +N, drawer, recherche/export/copie/fullscreen/F5 ; source LIVE attend GO. Escape fullscreen natif acquis LOT2 ; nouveau test headless contrôle le bouton de sortie et fullscreenchange, ne remplace pas la preuve native humaine.
- LAST_SHA: candidat FINAL C42CCE4F7003FFB9DBDA53E4E2850BC67ADC9BA399FCE8676FFA1ECF16597995 ; rollback 2FE3E35E3ACEA61CA01FF072BC124E7C7EC48E68C13D9FBA7F6EBDBF1414048C. Ancien SHA 79D709... OBSOLÈTE.
- REMOTE_MUTATIONS: NONE SQL/DDL/métier dans cette consolidation. Logins QA ordinaires et audits de lecture Admin conservés. Contrôle DEV readonly : schéma LOT5 absent, trois abonnements v2 et seats inchangés (50/5/0/45,10/4/0/6,1/1/0/0).
- GO_REQUIRED: YES — gate FINAL P6ONE_V18_LOT5_GATE.md. Aucun GO implicite.

## Historique pré-consolidation conservé (ne pas appliquer les SHA ci-dessous)

## Checkpoint courant — timezone polish + LOT5 foundation (2026-10-02)

- DONE: LOT0/1/2/3/4 PASS conservés. P6SearchableSelect Golden, catalogue international IANA, libellés FR, recherche ville/pays/IANA et sept zones UI. Chrome ORION quatre tailles clair/sombre, clavier/Escape/focus, SELF/seconde lecture/F5/restauration PASS. Deux audits préférences conservés ; DB Europe/Paris restauré. ASTERIA/NEXA/ORION lecture offre, prix mensuel/annuel, +N et absence de tenant voisin PASS, zéro erreur client. Modèle LOT5 et candidat unique validés localement PG17.6.
- IN_PROGRESS: LOT5 activation et recette du contrat commercial post-GO. Aucun PASS global LOT5 avant cette étape.
- BLOCKED: aucun bug local connu ; attente autorisation de mutation SQL LOT5.
- NOT_STARTED: installation distante LOT5, Stripe/Resend/Vercel/production, LOT6.
- NEXT_EXACT_ACTION: attendre GO P6ONE SAAS V18 LOT5 SUBSCRIPTION FOUNDATION. Puis backup privé DEV courant, vérifier SHA/baselines, appliquer seulement candidates/P6ONE_V18_LOT5_SUBSCRIPTION_CANDIDATE.sql et recetter le contrat commercial sécurisé. Ne pas réappliquer LOT0/1/2/3/4 ; pas de db push global.
- LAST_COMMAND: npm.cmd run build exit0 ; tsc --noEmit --incremental false exit0 ; ESLint ciblé exit0 ; git diff --check exit0. Replay local verify-lot5-pg17.cjs : version 17.6, fixtures annulées, rollback contrôlé exact, réapplication refusée.
- LAST_TEST: 150/150 impactés, dont 11 LOT5 ; navigateur ORION/ASTERIA/NEXA 3/3 PASS. PG17.6 six cross-tenant read/write, UUID, Founder global/tenant, SELF, Manager/Member/anon, immutabilité et lifecycle/audit PASS. Anciennes preuves LOT4 non rejouées.
- LAST_SHA: candidat FINAL 79D7099C98A9CE41FE2AA025A2F753D95B52F4CCEBC609B176B3ED563E2AACC2 ; rollback 184515D0378ABB2D22D4E9D944F97E495BBEA00A839B5648648D82140C6DA3CF.
- REMOTE_MUTATIONS: NONE DDL/SQL LOT5 ; lecture baselines et logins QA ordinaires ; deux sauvegardes SELF timezone ORION avec état initial restauré et audits conservés. Schéma p6one_commercial absent en DEV. Aucun plan/seat/membership distant modifié.
- GO_REQUIRED: YES — LOT5 uniquement, gate P6ONE_V18_LOT5_GATE.md.

Seats DEV finaux : ASTERIA 50/5/0/45, NEXA 10/4/0/6, ORION 1/1/0/0 (limit/used/reserved/available). Preuves locales lot5-stage/evidence, SQL final et rollback conservés dans candidates. Aucun changement de p6one-web.

## Historique conservé

## Checkpoint final — LOT4 PROFILE FOUNDATION PASS (2026-10-02)

- DONE: P6ONE_SAAS_V18_LOT4 = PASS dans le périmètre Profile et capacités réellement disponibles. GO exécuté une seule fois, SHA 4F959EEC7265D722F2DD481A21152E073A23286BD82F024512FD75104BFCE585. Backup privé courant/restauration PG17.6 PASS 141 tables. SELF save et préférences réelles ASTERIA/NEXA/ORION : UI/backend/seconde lecture/F5 PASS, valeurs fonctionnelles restaurées. DB Auth/Profile cohérents pour trois acteurs ; six audits profile.self_updated et six profile.preferences_updated conservés. Avatar ORION upload/F5/delete PASS, Storage revenu à un objet. Motif court Besoin audité une fois, rôle Manager inchangé après F5. Founder Chrome existant Actif/MFA vérifiée/trois sessions propres/zéro membership artificiel. LOT3 PASS conservé.
- IN_PROGRESS: aucun travail LOT4 restant dans le périmètre autorisé.
- BLOCKED: aucun. Notifications non disponibles, EN/ES partiels et sessions lecture seule sont des limites explicites, pas des succès simulés.
- NOT_STARTED: LOT5, Stripe/Resend/Vercel/production.
- NEXT_EXACT_ACTION: attendre instruction Founder pour LOT5 — PLANS / SUBSCRIPTIONS / ENTITLEMENTS. Ne pas réappliquer LOT4 ni les cutovers antérieurs.
- LAST_COMMAND: npm.cmd run build exit0 ; tsc --noEmit --incremental false exit0 ; ESLint Profile ciblé exit0 ; git diff --check exit0.
- LAST_TEST: 139/139 tests impactés post-GO PASS ; campagne pré-GO 327/327 conservée. Recette trois comptes synthétiques PASS ; refus RPC directs cross-user/injection autorité/blanc/timezone/anon PASS. Preuves lot4-stage/evidence/post-go.
- LAST_SHA: candidat appliqué 4F959EEC7265D722F2DD481A21152E073A23286BD82F024512FD75104BFCE585 ; rollback BA7016E9F4DAE104EA1C228FF235A4C8BE8641FB0550DA641B6D888864E43DAB disponible, non exécuté distant.
- REMOTE_MUTATIONS: LOT4_PROFILE_FOUNDATION_APPLIED + QA_SELF_PROFILE_PREFERENCES_AVATAR_RESTORED + SHORT_REASON_SAME_ROLE_AUDITED. Aucun ancien cutover, Edge/deploy/RLS modifié.
- GO_REQUIRED: NO pour LOT4 terminé ; aucun GO implicite pour LOT5.

Restauration QA = valeurs fonctionnelles, pas rewind physique : clés descriptives/defaults canoniques et timestamps/audits restent. Empreintes immédiatement avant/après installation : Auth/Profile/MFA/registry/members/subscriptions/Storage/policies/RLS/ACL identiques. Comparaison Founder avec backup : tous champs Auth sauf updated_at identiques ; Profile/MFA/registry inchangés. Avatar utilise le backend existant, sans nouveau contrat audit avatar. Premier test motif avait un mauvais matcher URL ; action réussie/audit présent, récupération F5 en lecture seule sans seconde mutation.

## Checkpoint historique — LOT4 APPLIED / ACCEPTANCE (2026-10-02)

- DONE: GO Founder reçu ; seul candidat SHA 4F959EEC7265D722F2DD481A21152E073A23286BD82F024512FD75104BFCE585 appliqué à DEV eqoddpmvxxfykumnvill le 2026-10-02T07:16:46Z. Backup privé courant 20261002T071345Z ; restauration PG17.6 PASS, 141 tables contrôlées. Empreintes Auth/Profile/MFA/registry/members/subscriptions/Storage/RLS/ACL/policies inchangées avant/après. Cinq fonctions Profile présentes, anon refusé.
- IN_PROGRESS: recette SELF/prefs/avatar/motif court, audit/seconde lecture/F5, restauration synthétique.
- BLOCKED: aucun.
- NOT_STARTED: LOT5.
- NEXT_EXACT_ACTION: lancer recette Profile sur serveur local port3016 ; NE PAS réappliquer le candidat déjà actif. Restaurer les champs synthétiques et conserver audits.
- LAST_COMMAND: application SQL unique puis inspection ACL et comparaison des rows fingerprint (marqueur aléatoire CLI exclu).
- LAST_TEST: backup restore PG17.6 PASS 141 tables ; contrôles post-installation PASS.
- LAST_SHA: 4F959EEC7265D722F2DD481A21152E073A23286BD82F024512FD75104BFCE585.
- REMOTE_MUTATIONS: LOT4_PROFILE_FOUNDATION_APPLIED_ONLY ; recettes à suivre.
- GO_REQUIRED: NO pour ce candidat déjà appliqué.

## Checkpoint historique — LOT4 FINAL PRE-GO (2026-10-02)

- DONE: LOT3 PASS conservé, aucune mutation/cutover rejoué. Profile limité à Profil/Sécurité/Préférences/Accès/Confidentialité ; sections Compte, Sessions et Notifications internes. Modifier/Annuler et avatar existant raccordés. P6OverflowList générique deux valeurs +N, liste uniquement, isolation du clic de ligne, Escape/focus partagé. Terminologie Modules dans Admin/Profile. Préférences SELF fr/en/es, light/dark/system, trois formats de date et IANA préparées avec audit dans le même RPC ; aucun moteur de notification simulé. Catalogue Golden enrichi ; tableaux Profile utilisent Export/Copier/Agrandir centralisés.
- IN_PROGRESS: LOT4 activation et recette distante save/prefs/avatar/F5 ; préparation seulement dans ce run.
- BLOCKED: attente GO pour le candidat unique final. Ancien SHA 953D... obsolète, ne jamais l'appliquer.
- NOT_STARTED: LOT5 ; aucun nouveau chantier Admin.
- NEXT_EXACT_ACTION: attendre GO P6ONE SAAS V18 LOT4 PROFILE FOUNDATION ; vérifier le SHA 4F959EEC7265D722F2DD481A21152E073A23286BD82F024512FD75104BFCE585 et backup courant, appliquer seulement candidates/P6ONE_V18_LOT4_PROFILE_CANDIDATE.sql. Puis recetter SELF/prefs/court motif avec DB/audit/seconde lecture/F5 et restaurer les données synthétiques ; ne pas rejouer LOT0/1/2/3.
- LAST_COMMAND: npm.cmd run build final exit0 ; TypeScript/ESLint ciblé exit0 ; git diff --check exit0 ; replay PG17.6/rollback contrôlé exact PASS.
- LAST_TEST: 327/327 campagne complète, puis 96/96 tests impactés après isolation du clic +N ; Chrome ASTERIA/NEXA/ORION 3/3 PASS, cinq onglets, préférences, avatar open/cancel, actions et quatre tailles light/dark, zéro erreur client. Preuves locales lot4-stage/evidence. Aucun PASS de persistance distante avant GO.
- LAST_SHA: candidat 4F959EEC7265D722F2DD481A21152E073A23286BD82F024512FD75104BFCE585 ; rollback inchangé BA7016E9F4DAE104EA1C228FF235A4C8BE8641FB0550DA641B6D888864E43DAB.
- REMOTE_MUTATIONS: NONE DDL/métier ; lectures de baselines et logins Auth QA ordinaires seulement, audits de lecture conservés.
- GO_REQUIRED: YES — nouveau candidat LOT4 unique ; voir P6ONE_V18_LOT4_GATE.md.

Ce checkpoint remplace les précédents pour LOT4 ; les acquis LOT3 restent PASS.

## Checkpoint courant — stabilisation Admin / LOT4 foundation (2026-10-01)

- DONE: LOT3 reste PASS ; motif obligatoire visible, action unique directe / menu pour 2+, domaines limités à deux avec drawer exhaustif partagé. Profile /profile accessible hors sélection tenant, alias historique redirigé ; lecture SELF bornée avant requêtes, huit sections honnêtes, Founder actif sans faux membership. 321/321 tests, TypeScript, ESLint ciblé et build PASS. Candidat unique replay PG17.6 PASS, fixtures locales annulées, rollback des empreintes contrôlées exact.
- IN_PROGRESS: LOT4 ; enregistrement personnel canonique et historique des sessions prêts localement, activation et recette save/DB/audit/F5 non exécutées. Préférences : clair/sombre locaux disponibles, choix explicite Système et édition des autres préférences à finaliser sans simuler de persistance.
- BLOCKED: GO requis pour le seul nouveau candidat LOT4 ; les quatre fonctions Admin distantes conservent encore leur minimum de 12 caractères. L'UI accepte un motif court, mais la fermeture de ce delta nécessite l'activation SQL.
- NOT_STARTED: LOT5 ; aucun ancien cutover rejoué.
- NEXT_EXACT_ACTION: attendre GO P6ONE SAAS V18 LOT4 PROFILE FOUNDATION pour candidates/P6ONE_V18_LOT4_PROFILE_CANDIDATE.sql ; vérifier SHA/baselines et sauvegarde courante, appliquer uniquement ce fichier après GO puis recetter un profil synthétique SELF (save, DB, audit, seconde lecture, F5, restauration) et un motif Admin court audité. Ne pas relancer LOT0/1/2/3 ni démarrer LOT5.
- LAST_COMMAND: npm.cmd run build exit0 ; ESLint ciblé exit0 ; tsc --noEmit --incremental false exit0.
- LAST_TEST: 321/321 ; Chrome automatisé trois comptes tenant et quatre tailles light/dark, preuves lot4-stage/evidence/browser ; aucune mutation métier de recette distante.
- LAST_SHA: candidat 953D26AEF3CF3E0777EEEB6D57DC85621EC692BF34E0185856390758BFD52B71 ; rollback BA7016E9F4DAE104EA1C228FF235A4C8BE8641FB0550DA641B6D888864E43DAB.
- REMOTE_MUTATIONS: NONE métier/DDL dans ce run ; connexions Auth QA ordinaires pour navigateur uniquement. LOT3 final forward-fix déjà actif inchangé.
- GO_REQUIRED: YES, nouveau socle LOT4 et delta minimum motifs uniquement ; voir P6ONE_V18_LOT4_GATE.md.

Les checkpoints suivants sont historiques ; ce checkpoint fait foi pour la reprise LOT4. LOT3 demeure PASS.

## LOT3 — clôture produit définitive (2026-10-01)

P6ONE_SAAS_V18_LOT3 = PASS.

- DONE: noyau et forward-fix final activés une seule fois ; Founder actif sans membership artificiel ; dix opérateurs produit raccordés aux routes serveur et aux surfaces Admin. Profil, domaines, grant V18, invitation READY_TO_SEND/annulation, rattachement/détachement, conflit d’identité, privacy, suspension/réactivation et changement/restauration de plan prouvés UI→DB→audit→seconde lecture→refetch→F5. État cible restauré : ASTERIA Business 360 et seats 50/0/5/45 ; NEXA Pro 10/0/4/6 ; ORION Solo 1/0/1/0 ; zéro invitation recette active, grant temporaire actif ou rattachement temporaire. ActionMenu Golden compact unique dans la cellule utilisateur, sans contrôle mort. Matrice navigateur Owner/Admin A, Admin B, Manager, Member et Solo ORION PASS ; API inter-tenant 403 TENANT_DENIED ; projections de onze pages par tenant sans metadata voisine. Catalogue affiche les tarifs à deux décimales et les bénéfices métier des versions courantes ; historique conservé. Sécurité, Sessions, Alertes, Audit, Confidentialité, Analyses et Aide distincts et honnêtes.
- IN_PROGRESS: NONE.
- BLOCKED: NONE pour LOT3. Resend/SMTP, Stripe, Vercel et production restent hors LOT3 ; aucun faux succès n’est affiché.
- NOT_STARTED: LOT4 — PROFILE COMPLETE REFOUNDATION.
- NEXT_EXACT_ACTION: LOT4 — PROFILE COMPLETE REFOUNDATION, dans un nouveau run explicitement demandé. Ne pas rejouer LOT0/1/2, le cutover LOT3, le forward-fix ni les mutations de recette.
- LAST_COMMAND: npm run build exit0 ; npx tsc --noEmit --incremental false exit0 ; ESLint ciblé exit0 ; git diff --check exit0 ; lecture finale Supabase DEV état/audits PASS.
- LAST_TEST: 317/317 (LOT3 47, LOT2 26, LOT1 7, Golden 6, historique/sécurité 231) ; navigateur scope3/3 et rôles6/6 PASS ; 13 familles d’audit requises présentes ; Founder actif ; état final DB propre.
- LAST_SHA: cutover 6B9EE6D14E87BF3A593A9BDFDD981738FEFDCB0520BD5DCCAB498C1A18C7B395 ; forward-fix 98B59D2B1903AB5C84668FFEA0677B19E15D8F94B312571DC55CB8C1AC5AAB3A ; rollback F631EF4F736647B0A91C5FE9612CA500244206785457EDAD175F37487714AF13.
- REMOTE_MUTATIONS: FINAL_FORWARD_FIX_ALREADY_APPLIED + QA_ACCEPTANCE_MUTATIONS_RESTORED ; audits conservés ; aucune mutation Edge/MFA/RLS/Storage.
- GO_REQUIRED: NO. Aucun nouveau SQL ni nouveau gate.

Les checkpoints ci-dessous sont historiques ; leurs anciennes demandes de GO QA/cutover sont remplacées par ce checkpoint courant.

## LOT3 — GO reçu et candidat exact activé (2026-10-01)

- DONE: GO P6ONE SAAS V18 LOT3 ADMIN CUTOVER reçu ; préflight DEV eqoddpmvxxfykumnvill PG17.6 sans collision/dérive des cinq opérateurs ; backup privé courant 20261001T101713Z hashes PASS et restore transactionnel PG17.6 dans une nouvelle base dédiée, 139 tables/counts vérifiés, Founder1/tenants3. Candidat SHA6B9EE6D14E87BF3A593A9BDFDD981738FEFDCB0520BD5DCCAB498C1A18C7B395 installé une seule fois en transaction ; huit fonctions, droits anon refusés/authenticated bornés, paths fixes et invoker public/definer privé conformes. Empreintes Auth/Profile/MFA/Superadmin/Storage/memberships/subscriptions/entitlements/RLS-ACL/policies identiques avant/après installation.
- IN_PROGRESS: LOT3 produit complet demeure incomplet ; installation et recette lecture du noyau closes.
- BLOCKED: aucune activation bloquée ; mutations métier positives de recette hors GO courant, confirmation dédiée requise avant toute commande positive.
- NOT_STARTED: invitations/email/création de compte, MFA mutation, Edge/deploy, LOT4.
- NEXT_EXACT_ACTION: lire P6ONE_V18_LOT3_CUTOVER_RESULT.md ; ne pas réappliquer le candidat ni rejouer LOT0/1/2. Préparer, dans un prochain travail explicitement demandé, la correction contrôlée du libellé Founder people En attente sans membership et les workflows LOT3 restants ; détailler acteurs/cibles/actions/restauration puis obtenir autorisation avant toute mutation métier positive ou nouveau delta SQL. LOT4 interdit.
- LAST_COMMAND: supabase db query --linked --file docs/p6one-v18/candidates/P6ONE_V18_LOT3_ADMIN_CANDIDATE.sql --output json exit0 ; verification catalog8/ACL/empreintes PASS ; verify-v18-lot3-activated-rpc.cjs exit0 ; node --experimental-strip-types --test tests/v18-lot3/*.test.ts exit0 ; git diff --check exit0.
- LAST_TEST: LOT3 unitaires40/40 recontrôlés ; post-activation RPC6 rôles réels PASS, six frontières A/B/C et commandes étrangères DENY, Manager/Member DENY, anonyme DENY ; scope-browser3/3 et rôle-browser6/6 PASS zéro erreur client ; Chrome Founder people11 plateforme, sessions/AAL2, people5/4/1 tenants et retour plateforme PASS ; audits DB scoped PASS. Typecheck/lint/build310 tests acquis inchangés (aucun delta produit). Preuves dans lot3-cutover-proof.
- LAST_SHA: candidat6B9EE6D14E87BF3A593A9BDFDD981738FEFDCB0520BD5DCCAB498C1A18C7B395 ; rollback6B676DE89CC8F05C8134ACF46F3CE67FD426183A8401D8235D9C9A9B3A212ED5.
- REMOTE_MUTATIONS: EXACT_LOT3_CANDIDATE_APPLIED ; audits people/sessions de recette et connexions Auth QA ordinaires prévus ; zéro DML métier positif, zéro changement de facteur MFA/Edge/deploy/RLS.
- GO_REQUIRED: NO pour installation déjà appliquée ; YES pour mutations positives spécifiques encore non autorisées. Aucun LOT4.

Les sections suivantes sont des checkpoints historiques, remplacés par ce checkpoint courant pour l'état du cutover.

## LOT3 — ADMIN CONTEXT SCOPE LEAK corrigé (2026-10-01)

LOT3_SCOPE_FIX = PASS ; P6ONE_SAAS_V18_LOT3 reste incomplet (pas de clôture produit globale).

- DONE: racine tenant et cinq alias français raccordés à AdminRoute scope=tenant ; aucun composant global hérité monté dans ces routes. Read-model serveur commun : activeTenantId obligatoire, prédicats SQL avant exécution, RPC p_scope/p_tenant explicites, refus des sections globales même pour Founder tenant, validation des projections avant sérialisation. Overview tenant : KPI locaux et seats du seul tenant ; global : Control Plane et trois tenants. Subscriptions is_current=true, audit allowlist sans metadata arbitraire. 310/310 tests dont13 nouveaux tests scope (LOT3 40/40). Chrome Founder plateforme/A/B/C et route originale localhost3000/asteria-industries/admin PASS ; trois logins QA réels A/B/C, neuf surfaces chacune et projections Admin RSC sans UUID/noms voisins PASS. Clé React de contexte pour purger drawer/sélection, contrat model/context concordant avant affichage.
- IN_PROGRESS: LOT3 complet ; nouveaux RPC, mutations et workflows restants non activés/recettés.
- BLOCKED: GO distant suspendu jusqu'à confirmation explicite du gate actualisé. Aucun secret/MFA personnel demandé.
- NOT_STARTED: mutation distante, LOT4.
- NEXT_EXACT_ACTION: examiner P6ONE_V18_LOT3_SCOPE_FIX.md et le gate actualisé ; attendre GO P6ONE SAAS V18 LOT3 ADMIN CUTOVER pour le candidat SQL inchangé. Aucun ancien GO ni « FAIT » ne vaut cette nouvelle confirmation. Après GO seulement, préflight/backup courant et activation bornée ; aucun LOT0/1/2.
- LAST_COMMAND: npm.cmd run build final après clé de contexte exit0 ; tsc --noEmit --incremental false exit0 ; ESLint ciblé exit0 ; git -c core.safecrlf=false diff --check exit0. Scope-browser trois comptes PASS et Founder Chrome quatre contextes/projections PASS ; drawer ASTERIA final capturé.
- LAST_TEST: 310/310 ; preuves lot3-browser-proof/scope-fix (founder-model-matrix.json, scope-matrix.json, screenshots) ; rôle matrix6/6 recontrôlé PASS sur delta, Manager/Member refusés et API403/TENANT_DENIED, zéro erreur client.
- LAST_SHA: candidat6B9EE6D14E87BF3A593A9BDFDD981738FEFDCB0520BD5DCCAB498C1A18C7B395 ; rollback6B676DE89CC8F05C8134ACF46F3CE67FD426183A8401D8235D9C9A9B3A212ED5 ; hashes stage/repo identiques, aucun commit.
- REMOTE_MUTATIONS: NONE (aucun DDL/DML métier, facteur MFA, Edge ou déploiement ; connexions QA ordinaires seulement).
- GO_REQUIRED: YES, renouvelé après scope fix ; CUTOVER_CANDIDATE_CHANGED=NO. Correction routes/UI/read-model serveur seulement, PG17.6 replay/rollback acquis conservés sans rejeu.

Les checkpoints ci-dessous sont historiques. Le répertoire autorisé du TenantSwitcher Founder reste un mécanisme de navigation séparé du read-model Admin ; aucun plan/seat/KPI voisin ne provient de cette liste. Les nouveaux RPC absents affichent Source non disponible, jamais des données de substitution.

## LOT3 — gate du noyau Admin préparé, arrêt avant mutation distante (2026-10-01)

P6ONE_SAAS_V18_LOT3 = FAIL (incomplet ; attente GO noyau, pas de verdict produit PASS)

- DONE: Docker sain, PostgreSQL17.6. AdminContext platform/tenant, garde serveur Founder/Owner/Admin, sidebar/breadcrumb contextuels, Admin partagé, tri asc/desc/reset et filtres en-têtes. Refus serveur Manager/Member avec message FR avant lecture métier ; plus d'erreur client React lors du refus. Contrat mutation JWT-bound avec confirmation/motif et seconde lecture préparé. Tests 297/297 : LOT3 27, LOT2 26, LOT1 7, Golden 6, historiques/sécurité 231 ; typecheck, ESLint ciblé, build et diff-check exit0. Dernier candidat replay sous postgres PASS ; SQL A/B/C, protections rôles/Owner, session/AAL, people/sessions sans secrets, abonnement/seats/audit et seconde lecture PASS. Fixtures ROLLBACK et empreintes fonctions/RLS-ACL/Auth/sessions/entitlements/audit identiques après rollback ; séquences locales restaurées. Chrome Founder plateforme/ASTERIA et filtre numérique 51→0 résultats→reset/Escape focus PASS. E2E réel six comptes (Owner A, Admin A/B, Manager A, Member A, Solo C) : scope/switcher/sidebar/routes/API cross-tenant PASS, zéro erreur client.
- IN_PROGRESS: LOT3 produit incomplet ; noyau local prêt à examen, pas de fermeture globale.
- BLOCKED: nouveaux RPC absents du DEV ; GO requis avant activation et recette personnes/sessions/mutations UI→DB→audit→seconde lecture→F5. Aucun secret manquant ; aucune nouvelle saisie MFA Founder requise.
- NOT_STARTED: activation distante, persistance DB/audit/F5 réelle, fermeture produit complète (identités/rattachement, invitation lifecycle, plans versionnés, sécurité/alertes/analytics exhaustifs), LOT4.
- NEXT_EXACT_ACTION: examiner P6ONE_V18_LOT3_ADMIN_CUTOVER_GATE.md puis attendre GO P6ONE SAAS V18 LOT3 ADMIN CUTOVER, borné au candidat SHA ci-dessous. Après GO uniquement : revalider le préflight DEV et backup privé courant ; appliquer ce candidat transactionnel (pas LOT0/1/2), vérifier objets/RPC/Founder, recetter mutations synthétiques autorisées DB/audit/F5, puis compléter les workflows LOT3 encore ouverts. Toute dérive de candidat/scope exige nouveau GO. LOT4 interdit.
- LAST_COMMAND: synchronisation docs/candidat/tests/scripts13 fichiers avec SHA identiques ; verify-v18-lot3-pg17.cjs exit0 ; typecheck/ESLint ciblé exit0 ; git diff --check final exit0 (warnings CRLF préexistants uniquement).
- LAST_TEST: 297/297 ; build/tsc/lint exit0 ; SQL LOT3_LOCAL_ADMIN_ISOLATION_AND_AUDIT_PASS + LOT3_FIXTURES_ROLLED_BACK ; pg17-replay-rollback.json rollbackExact=true ; role-matrix-final/role-matrix.json 6/6 PASS. Anciennes captures failure conservées comme historique, remplacées par ce JSON final.
- LAST_SHA: HEAD cea7fc9e2d0028075e30b641daaf6283f7190745 inchangé ; candidat 6B9EE6D14E87BF3A593A9BDFDD981738FEFDCB0520BD5DCCAB498C1A18C7B395 ; rollback 6B676DE89CC8F05C8134ACF46F3CE67FD426183A8401D8235D9C9A9B3A212ED5 ; aucun commit.
- REMOTE_MUTATIONS: NONE (pas de DDL/DML métier, migration, seed, Edge, déploiement, facteur MFA ; lecture seule DEV, futurs sign-ins QA éventuels créent seulement des sessions Auth ordinaires).
- GO_REQUIRED: YES avant installation des huit fonctions et du schéma privé LOT3. Aucun delta d’entitlement : les versions Pro/Solo v2 DEV disposent déjà de module.admin ; le clone antérieur est aligné uniquement à l'intérieur des fixtures transactionnelles annulées.

Les sections LOT2 ci-dessous restent acquises et ne sont pas rejouées.

Replay : baseline privée antérieure aux QA DEV et à module.admin Pro/Solo v2 ; alignement de ces entitlements déjà présents en DEV uniquement dans des fixtures annulées. Ce n'est pas un clone exhaustif DEV récent. RollbackExact désigne les empreintes contrôlées et les objets ajoutés, pas un restore post-activation de données métier. Voir le gate pour les limites.

## LOT2 — clôture définitive après reprise Windows (2026-10-01)

P6ONE_SAAS_V18_LOT2 = PASS

- DONE: runtime opérationnel (Node v24.12.0 / npm 11.6.2) ; les trois fichiers RH/CSS/test comparés au stage par SHA étaient identiques, aucune recopie aveugle ; test de tokens corrigé pour agréger les blocs CSS. LOT2 26/26, Golden6/6, historiques231/231 incluant sécurité/Auth, TypeScript exit0, ESLint ciblé exit0, build final exit0, diff-check PASS. RH dark/light réellement vérifié et capturé ; en-têtes dark rgb(30,41,59), texte rgb(203,213,225), bordures rgb(51,65,85), hover sombre ; aucune modification métier. Chrome Founder : fullscreen → Quitter → Escape → Agrandir, fullscreen natif/fallback désactivés. Acquis MFA, Auth, logos, Founder/A/B/C/isolation, Project, Golden, responsive/accessibilité conservés sans rejeu.
- IN_PROGRESS: NONE.
- BLOCKED: NONE pour clôture LOT2. Multi-membership réel non-Founder non applicable aux comptes disponibles ; états organisation vide = scénarios UI locaux déclarés, pas une assertion de DB vide. Challenge MFA aux huit formats non recapturé ; parcours humain réel acquis.
- NOT_STARTED: LOT3 volontairement ; aucun LOT0/LOT1 rejoué.
- NEXT_EXACT_ACTION: LOT 3 — ADMIN COMPLETE REFOUNDATION, uniquement dans un nouveau run explicitement demandé. STOP après cette clôture ; ne pas démarrer LOT3 ici.
- LAST_COMMAND: npm.cmd run build exit0 ; vérification finale git diff --check après synchronisation documentaire.
- LAST_TEST: LOT2 26/26 ; Golden6/6 ; historiques231/231 ; tsc exit0 ; ESLint ciblé 0 erreur / deux avertissements RH préexistants. Browser RH clair/sombre PASS et Escape/Agrandir PASS. LOT1 core7/7 acquis non rejoué.
- LAST_SHA: HEAD cea7fc9e2d0028075e30b641daaf6283f7190745, aucun commit ; HrDirectory 6512C414C7729FD6DBA761867FB6FDB5600808ABEC49B50E53260604C3B0FFF7 ; p6.css EF91C6F78949A097A6375D0FE20F69F271F27F0952D5D07696AA7B3949C297F3 ; branding/SHA acquis inchangés.
- REMOTE_MUTATIONS: NONE ; aucun schéma, seed, donnée métier, facteur MFA, Edge ou déploiement modifié.
- GO_REQUIRED: NO pour LOT2 clos ; LOT3 non commencé.

Preuves finales : dossier du chat `lot2-browser-proof/restart-final/` : rh-table-light.png, rh-table-dark.png, shared-regression-results.json, fullscreen-escape.png et fullscreen-escape-proof.json. Les checkpoints ci-dessous sont archivés et remplacés par ce verdict final.

## LOT2 — recette finale close, dernier build en cours (2026-09-30)

- DONE: preuves critiques navigateur LOT2 ; vrai MFA Founder confirmé, Vue plateforme observée ; Golden dark sans blanc, hover/selected/focus distincts, Actions static, toolbar/export/copie/vues partagés ; CSV64 lignes, copie réelle ; quatre dimensions CSS/deux thèmes ; états vides UI explicites ; Project/RH tables light/dark PASS ; Escape et retour Agrandir PASS après correction de course. Branding/Auth/IAM acquis conservés.
- IN_PROGRESS: dernier build après correction fullscreenchange/Escape, tests finaux delta et documentation.
- BLOCKED: aucun critère critique ; challenge MFA huit formats non capturé, pas de fausse preuve ; multi-membership réel non applicable aux comptes existants.
- NOT_STARTED: LOT3 volontairement.
- NEXT_EXACT_ACTION: attendre build final, tests LOT2/historique et lint hook/diff-check ; reset viewport Chrome ; si tout PASS figer LOT2 PASS et indiquer prochain LOT3 sans le démarrer. Aucun rejeu LOT0/1, aucune mutation distante.
- LAST_COMMAND: build initial PASS, second build en cours après course Escape ; lint/diff exit0.
- LAST_TEST: LOT2 25/25 ; historique231/231 dont sécurité/Auth ; core7/7 ; Golden6/6 ; Project/RH browser PASS. Captures/JSON dans lot2-browser-proof.
- LAST_SHA: HEAD cea7fc9e2d0028075e30b641daaf6283f7190745 ; CSV 7D138EA39DAB8998C38E6E126A4BCF7BC563F56CDD4F24951D9B73EF835D7CBB ; sources/dérivés branding inchangés.
- REMOTE_MUTATIONS: NONE LOT2, sessions Auth QA existantes seulement.
- GO_REQUIRED: NO, intervention MFA personnelle accomplie.

## LOT 2 — Golden partagé / confirmation MFA (2026-09-30)

- DONE: connexion Founder réelle confirmée humainement : vérification en deux étapes et saisie du code de l’application ; destination protégée /platform observée dans Chrome, Mohamed Superadmin, Vue plateforme + trois organisations. Capture founder-real-totp-platform.png. Aucun facteur modifié ni membership ajouté. Acquis LOT0/1 conservés.
- IN_PROGRESS: consolidation tokens tableaux light/dark, Actions non sticky par défaut, toolbar/vue/export/copie uniques, fullscreen commun sans remount ; tests et preuves navigateur des seules surfaces impactées.
- BLOCKED: aucun blocage MFA personnel restant ; la confirmation humaine ne remplace pas une capture du challenge à toutes les tailles.
- NOT_STARTED: LOT3.
- NEXT_EXACT_ACTION: synchroniser les primitives Golden préparées dans lot2-stage, exécuter tests LOT2/historiques impactés, typecheck/lint ; prouver dans Chrome tableau dark (hover/selected/focus), toolbar, export, cartes/tableau, standard/fullscreen, états vides UI locaux ; contrôler tables Project/RH light/dark puis build et clôture documentée. Aucun rejeu LOT0/1.
- LAST_COMMAND: préparation des composants partagés et observation Chrome de /platform après intervention Founder.
- LAST_TEST: acquis techniques conservés ; nouvelle delta Golden non encore testée.
- LAST_SHA: HEAD cea7fc9e2d0028075e30b641daaf6283f7190745 ; originaux et dérivés logo inchangés.
- REMOTE_MUTATIONS: NONE (aucun schéma, seed, facteur MFA, Edge ou déploiement).
- GO_REQUIRED: NO pour corrections UI ; aucune nouvelle autorisation destructive requise.

## LOT 2 — LAST PASS (2026-09-30) — technique PASS, acceptation NON CLOSE

- DONE: détourage déterministe edge-connected des deux logos ; RGB et pixels non connectés intacts, quatre corners alpha=0, proportions inchangées, sources conservées ; dérivés branchés via BrandMark ; Auth 120/144/192 px ; sidebar 160×128 px dans zone 140 px. Login réel Solo ORION → tenant direct, switcher ORION uniquement et routes A/B TENANT_DENIED. Preuves manuelles Chrome : périmètre/filtres/reset, recherche vide, tri, pagination, densité, menus handler/navigation, action sans exécution absente, menu vide absent, tabs clavier, aide/drawer clair-sombre quatre formats. Scroll standard 297/315 px, scrollHeight 1476, header sticky, horizontal contenu au tableau sur mobile/tablette. Aucun moteur Project/RH refondu.
- IN_PROGRESS: acceptation réelle MFA Founder et clôture des états vides table initialement vide / tenant sans données.
- BLOCKED: nouvelle connexion Founder credentials → challenge TOTP → Vue plateforme non prouvée ; saisie humaine demandée, aucun mot de passe/code demandé au chat ni facteur supprimé. Chrome de nouveau détaché après preuves manuelles ; fallback Chrome headless Playwright opérationnel. Ne pas confondre la session Founder existante avec une nouvelle connexion MFA.
- NOT_STARTED: LOT3 ; verdict PASS global LOT2.
- NEXT_EXACT_ACTION: Founder effectue lui-même sa connexion sur http://127.0.0.1:3000/login (déconnecter seulement ORION sur cette origine si nécessaire, garder localhost intact), saisir son code TOTP dans l’UI ; observer AAL2 et destination /platform, capturer MFA aux quatre tailles/deux thèmes et tester labels/clavier sans lire le code. Puis compléter empty table/tenant et éventuelle sélection multi-membership réelle ; ne pas créer de memberships pour la recette. Rétablir le viewport Chrome lorsqu’il se rattache. Ne rejouer que les contrôles impactés ; aucun LOT0/1, aucun LOT3.
- LAST_COMMAND: npm.cmd run build exit 0 ; npx.cmd tsc --noEmit --incremental false exit 0 ; lint LOT2 + MfaChallengeForm exit 0 ; git diff --check exit 0 avant documentation finale.
- LAST_TEST: LOT2 19/19 ; Security/Auth 49/49 ; LOT1 core 7/7 ; Golden 6/6 ; historique 231/231 PASS après chemins BrandMark explicites. Fallback navigateur 7/7 PASS, dont sidebar light/dark 160×128 / symbole44px et clavier switcher ORION. Documents ORION contient réellement 1 référence ; aucun tenant entier vide disponible parmi les trois jeux seedés, donc ne pas annoncer cette preuve comme acquise. Preuves dans le dossier du chat /lot2-browser-proof (browser-results.json, golden-browser-proof.json et screenshots).
- LAST_SHA: HEAD cea7fc9e2d0028075e30b641daaf6283f7190745 ; source light B32E6A77D42AC001F52D04DA99D72AC3175510D2DEA45315A85299BBE73FAA21 → dérivé 47E6D07D493850093F8CAE75C785D44C8F18BC27BE940044059F9B9D613D5E30 ; source dark 401465486AA503D4A606C549A74CE442B765755226E2AA38114000EBCB25C10D → dérivé E01BE89A4EB78532AA586B05C55057714DAB7B24D1E71F532FC457590D04FA31.
- REMOTE_MUTATIONS: NONE pour LOT2 (sessions Auth QA existantes uniquement ; aucun DDL/DML, seed, facteur MFA, Edge ou déploiement).
- GO_REQUIRED: NO pour UI/détourage explicitement autorisés ; intervention humaine MFA requise, pas une autorisation DB.

## LOT 2 — checkpoint précédent FINAL CLOSURE archivé (2026-09-30)

- DONE: acquis LOT0/1 et LOT2 conservés ; logo Auth réduit et centré ; P6ScopeFilterPanel contrôlé partagé, filtres distincts des badges ; KPI info bleu clair/sombre ; aide « Comment l’utiliser ? » ; soumission login native GET corrigée en POST ; challenge TOTP et contrôle AAL serveur fail-closed implémentés ; vrai login Admin ASTERIA/NEXA → tenant direct ; switcher A/B uniquement leur tenant ; routes A→B et B→A = TENANT_DENIED. Captures `lot2-final-admin-asteria.jpg`, `lot2-final-admin-nexa.jpg` dans le workspace de ce chat.
- IN_PROGRESS: tests finaux après corrections ; recette catalogue/responsive ; connexion Solo ORION lancée mais destination non observée.
- BLOCKED: Chrome ne répond plus, y compris inventaire après reset. Génération transparente rejetée car elle redessine le logo ; aucun dérivé intégré. Demande d’autorisation de détourage déterministe par script envoyée au Founder, réponse attendue. Fresh login Founder/MFA réel non prouvé ; session existante ne suffit pas.
- NOT_STARTED: clôture PASS globale ; LOT3.
- NEXT_EXACT_ACTION: confirmer la méthode de détourage déterministe (sans génération), produire les deux PNG transparents en conservant RGB/géométrie et sources intactes, calculer SHA ; brancher Auth uniquement ; restaurer Chrome puis constater Solo ORION et son refus A/B, vérifier Founder AAL et challenge réel sans contournement ; finir sections/recette Golden et quatre tailles/deux thèmes. Aucun rejeu LOT0/1. Aucun LOT3.
- LAST_COMMAND: build final en cours ; lint/typecheck LOT2 exit 0 avant les quatre nouveaux tests ; LOT1 7/7 et Golden 6/6 PASS ; git diff --check exit 0.
- LAST_TEST: nouveaux tests LOT2/Auth en cours ; précédents LOT2 15/15 PASS ; preuve Chrome A/B login/boundary PASS ; ORION/MFA/rendus transparents NON PROUVÉS.
- LAST_SHA: HEAD cea7fc9e2d0028075e30b641daaf6283f7190745 ; sources logos B32E6A77D42AC001F52D04DA99D72AC3175510D2DEA45315A85299BBE73FAA21 (light), 401465486AA503D4A606C549A74CE442B765755226E2AA38114000EBCB25C10D (dark). Dérivés : aucun accepté.
- REMOTE_MUTATIONS: NONE (aucun DDL/DML/seed/deploy ; sessions Auth synthétiques uniquement).
- GO_REQUIRED: méthode de détourage déterministe uniquement ; aucun GO DB demandé.

## LOT 2 — checkpoint précédent archivé Chrome / clôture technique (2026-09-30)

- DONE: assets officiels SHA-256 6/6 ; AppShell partagé ; garde serveur tenant ; contexte route fourni aux pages ; purge cache avant switch ; fullscreen Chrome corrigé (316 → 700 px, plus de dix lignes) ; login exact clair/sombre aux quatre tailles CSS ; modal focus trap/Escape ; formulaire dirty-state ; Founder plateforme → A → B → C → plateforme ; non-régression visuelle Project sombre et RH clair/sombre ; navigation mobile fermée invisible et non tabulable.
- IN_PROGRESS: clôture accessibilité/responsive complète et intégration/interaction des composants sur pages métier réelles.
- BLOCKED: contrôle Chrome détaché (onglet existant, essai onglet neuf, puis debugger non attaché). Preuves Chrome Tenant Admin A/B et Solo C en attente de sessions authentifiées ; demande utilisateur envoyée sans mot de passe. Reset du viewport tenté mais refusé par la même déconnexion.
- NOT_STARTED: verdict PASS global LOT 2 ; LOT 3.
- NEXT_EXACT_ACTION: rétablir la connexion de l’extension Chrome ; reprendre uniquement le catalogue /internal/p6-golden (onglets observés 2067149088 / 2067149109) pour interactions menu/aide/filtres/pagination et clavier, puis AppShell/table/modal/drawer aux quatre tailles et thèmes ; fournir sessions réelles Admin A/B/Solo C. Rétablir le viewport normal à la fin. Ne pas rejouer LOT 0/1 ni démarrer LOT 3.
- LAST_COMMAND: npm.cmd run build final (exit 0) ; lint LOT2 + AuthContext/Golden/layouts (exit 0) ; tsc --noEmit --incremental false (exit 0) ; git diff --check (exit 0).
- LAST_TEST: LOT2 15/15 ; LOT1 7/7 ; Golden 6/6 ; historique 231/231 ; GOLDEN_CONFORMANCE_PASS admin,profile ; build final PASS. FAIL global = preuves obligatoires incomplètes, pas une fuite détectée.
- LAST_SHA: HEAD cea7fc9e2d0028075e30b641daaf6283f7190745 (aucun commit LOT 2) ; hashes assets dans P6ONE_V18_LOT2_ASSETS.md ; migration LOT 1 inchangée.
- REMOTE_MUTATIONS: NONE pour LOT 2.
- GO_REQUIRED: NO pour UI locale ; STOP avant toute nouvelle mutation DB.


## LOT 0

- DONE: reset canonique DEV distant, backup T0, restore PostgreSQL 17.6, Founder Auth/Profile/Superadmin/session/MFA/Storage préservés, zéro tenant/membership/donnée historique active, audit reset, backup post-reset et rollback disponible.
- IN_PROGRESS: aucun.
- BLOCKED: aucun.
- NOT_STARTED: aucun élément LOT 0.
- NEXT_EXACT_ACTION: ne pas rejouer LOT 0; poursuivre exclusivement LOT 1.
- LAST_COMMAND: vérification post-reset sur dump distant restauré sous PostgreSQL 17.6.
- LAST_TEST: `P6ONE_V18_LOT0_REMOTE_POST_RESET_PASS` et session Founder réelle Chrome PASS.
- LAST_SHA: reset distant `93B5404BB51D8E9EE6E083F1EE718B00E28D68FD64C1488D123A2930E42B1731`; candidat local historique `941BCC368752F44DFAD718E5EF0691F89498FB2F6D9CC99A79B6996D5678BDDB`.
- REMOTE_MUTATIONS: `20260930000100_p6one_v18_dev_canonical_reset.sql` uniquement.
- GO_REQUIRED: NO — LOT 0 est clos PASS.

## LOT 1

- DONE: canonical core/IAM/entitlements; migration distante unique; trois tenants et 10 comptes synthétiques; 86 grants; TypeScript; 7/7 tests; ESLint ciblé; build; diff-check; dry-run; replay/rollback PG17.6; RLS 15/15; 5 sessions Auth; 12 domaines; matrice A/B/C six directions; RPC/Edge/UUID/route/write DENY; Tenant Admin et Member boundaries; Founder Chrome global A/B/C; branding et documentation figés.
- IN_PROGRESS: aucun.
- BLOCKED: aucun pour le noyau. Les deux PNG branding officiels ne sont pas présents dans le dépôt/workspace; aucune substitution n'est créée et l'intégration UI est reportée au LOT 2.
- NOT_STARTED: LOT 2 — Golden Shared Components.
- NEXT_EXACT_ACTION: commencer LOT 2 par l'inventaire des composants Golden partagés et l'intégration des deux PNG officiels lorsqu'ils sont disponibles; ne pas rejouer LOT 0 ni LOT 1.
- LAST_COMMAND: `npm.cmd run build`, puis tests unitaires, ESLint ciblé, `git diff --check` et SHA-256 final.
- LAST_TEST: build Next.js PASS; TypeScript PASS; tests 7/7 PASS; ESLint PASS; diff-check PASS; preuves distantes et Chrome PASS.
- LAST_SHA: candidat final `25EB916F06B694F26E669AF65F90801EAE0F1B3EB8471753869C4257909844BF`.
- REMOTE_MUTATIONS: `20260930000100_p6one_v18_dev_canonical_reset.sql` et `20260930000200_p6one_v18_lot1_canonical_core.sql` uniquement.
- GO_REQUIRED: NO — la continuation LOT 1 après LOT 0 PASS est explicitement autorisée et le dry-run est strictement limité au candidat défini.

## Etat de preuve

- Projet Supabase DEV: `eqoddpmvxxfykumnvill`.
- Remote head après LOT 1: `20260930000200`.
- Migration LOT 1 unique: `20260930000200_p6one_v18_lot1_canonical_core.sql`.
- Migrations historiques locales `20260920*` et `20260925*`: exclues de l'environnement isolé et jamais appliquées séparément.
- PostgreSQL de replay: 17.6.
- Dry-run final: uniquement `20260930000200_p6one_v18_lot1_canonical_core.sql`.
- Rollback final: snapshot post-LOT0 restauré, 0 organisation, 1 utilisateur Auth, 50 migrations historiques.
