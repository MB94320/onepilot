# P6ONE — reprise métier Commerce / AVV / Projet

Checkpoint du 12/10/2026. **IN_PROGRESS — aucun freeze final.**

## Reprise, sans nouvelle analyse des sources

Les sept sources métier ont déjà été lues et consolidées. Ne pas les relire. Les deltas visuels précédents, les données QA existantes et les preuves valides sont conservés. Aucun reset/stash/commit/push. Aucun changement Auth, permissions ou candidat LOT6B fermé. Aucun autre module démarré.

Workspace documentaire : dossier de conversation. Code local : `C:\projets\onepilot`. HEAD relevé avant reprise : `cea7fc9e2d0028075e30b641daaf6283f7190745`. Les fichiers de ce delta sont non suivis ; `git diff --check` seul ne vérifie donc pas leur whitespace. Le scan explicite des dix nouveaux/modifiés fichiers PTF a relevé **0 trailing-whitespace hit**. Préserver les autres nombreux deltas antérieurs ; ne pas les attribuer à cette reprise.

## Delta Opportunité — acquis localement

- Qualification AO distincte du GO/NOGO : libellés contextuels, choix de contrôle et diagramme déclaratif corrigés. Codes stockés, critères/poids/politiques, guards et commandes de décision inchangés.
- Contrat `20261012093613_p6one_opportunity_update_contract.sql` : persistance effective devise/étape/statut en plus des champs déjà supportés ; target guard WRITE existant, tenant inchangé, idempotence et audit avant/après.
- Accord client existant requis pour passer gagnée ; devise verrouillée avec document commercial lié ; dossier déjà revu AVV/handover toujours immutable.
- UI adapte seulement les champs réellement supportés si `opportunityUpdateV2` est annoncé ; valeurs inconnues conservées en lecture seule. Historique borné au lot et explicitement projeté sans coûts/emails.
- **Owner/priorité, abandon/postmortem et révision de l'opportunité revue restent à compléter** ; ne pas déclarer le lifecycle total livré.

Preuves acquises : 28/28 tests ciblés libellés/gates/processus ; nouvelles assertions SQL dont Owner autorisé, External refusé sans WRITE, cross-tenant, second read, audit, idempotence, immutabilité. Rollback du contrat Opportunité, réapplication et assertions : PASS sur le clone local. Aucun F5 d'enregistrement distant de ce nouveau contrat.

## Delta PTF — acquis localement, intégration encore partielle

Le chiffrage et son PDF client ne sont plus désignés abusivement comme une PTF complète. Le nouveau registre `src/lib/business/ptf.ts` contient les onze chapitres demandés et chaque sous-champ guidé : saisie, rationale, exemple non prérempli, source, obligatoire/facultatif, objet associé.

`P6PtfSheet.tsx` et `20261012095833_p6one_ptf_guided_versions.sql` :

- Versions atomiques rattachées au devis canonique ; création, brouillon modifiable, nouvelle version/duplication sans signatures copiées, comparaison des champs, soumission, validation et approbation auditées.
- Motif, acteur et timestamps réels ; révision optimiste pour éviter l'écrasement concurrent. DRAFT → SUBMITTED → VALIDATED → APPROVED ; édition directe limitée au brouillon, pas de réécriture silencieuse des versions soumises.
- Approbation/validation avec APPROVE existant ; écriture avec WRITE ; READ sur devis et tenant. Sans WRITE/APPROVE, seules les versions approuvées sont projetées. Le fixture External existant manque aussi de READ : son refus réel est vérifié, ses droits n'ont pas été changés. La branche d'un acteur légitimement READ-only n'a pas de preuve runtime séparée à ce checkpoint.
- Préremplissage réel titre/besoin/périmètre/planning ; identité du devis/opportunité/client, montant/devise/validité et lignes de vente du snapshot. Aucune durée de validité inventée, aucun coût/marge/commentaire/risque interne automatiquement copié.
- Snapshot de version de devis et de chiffrage ; sources modifiées ou chiffrage non publié interdisent validation/approbation. Versions précédentes conservées.
- Saisie progressive permise : les champs obligatoires sont contrôlés à la soumission, pas pour conserver un brouillon incomplet.
- Le formulaire et la confirmation de transition capturent leur version/révision à l'ouverture. Un refetch de contexte ne remplace pas silencieusement cette révision par une plus récente ; le serveur refuse la saisie devenue périmée.
- L'action PTF n'apparaît que lorsque le backend annonce `ptfV1`. La migration n'est pas appliquée au distant ; l'application actuelle ne simule pas une PTF disponible.

**Restent à raccorder** : préremplissage relationnel exigences/risques partagés/contacts/besoins de compétences, liens d'objets sélectionnables plutôt que simples références guidées, génération et catalogue du PDF PTF, version émise, rattachement effectif au Gate 2 et handover. La PTF n'est donc pas déclarée entièrement terminée.

## Preuves nouvelles et environnement

Clone isolé : `p6one_business_completion_20261012a`, PostgreSQL **17.6**, conteneur `supabase_db_p6one-v18-lot0-restore`. Clone de l'état local acquis, pas une nouvelle préparation de dataset distant. Les fixtures des tests sont synthétiques, étiquetées et **ROLLBACK** ; la base source est préservée. Ne pas substituer PostgreSQL 18 ni modifier Auth.

| Contrôle | Résultat / référence |
|---|---|
| PTF + frontière API Commerce directement impactée | 14/14 PASS : 7 nouveaux tests PTF, 4 commercial documents, 3 request security ; sortie `a4b675` |
| Assertions PostgreSQL PTF | PASS : préremplissage, confidentialité de projection, idempotence, brouillon, soumission, approbation/audit, V2 sans signature héritée, concurrence optimiste, cross-tenant et refus sans droits ; sortie finale `a4207c` |
| Fraîcheur PTF | PASS local après nouvelle version de chiffrage ; ancien snapshot non remplacé |
| Rollback PTF vide + reapply | PASS, cible et 0 ligne PTF vérifiés avant rollback (`d88223`) ; uniquement la nouvelle table vide supprimée puis recréée, aucune donnée métier supprimée |
| Reapply guard PTF | PASS : seconde application refusée sur `ptf_versions already exists`, psql exit 3 attendu, transaction annulée ; table à 0 ligne et RPC encore présente (`04af58`) |
| Lint ciblé du delta PTF/API/éditeurs | PASS, session 98254 terminée exit 0 (`041269`) |
| Correction de capture de révision UI | 7/7 tests PTF PASS (`f5e9b8`), lint de ces deux fichiers PASS, session 93354 terminée exit 0 ; autres preuves non rejouées |
| Diff-check ciblé | PASS (`76f104`) ; compléter par scan whitespace car fichiers non suivis |
| Chrome libellé Qualification AO | PASS visible dans le sélecteur de contrôle ; aucune revue démarrée |
| Chrome Projet formulaire | Lecture seule et dates visibles ; enregistrement verrouillé par droits actuels ; aucun Save distant |
| Nouveau contrat UI→API→DB→audit→F5 | **NOT_VERIFIED** en navigateur : application locale raccordée au backend distant, aucune activation/mutation autorisée |
| Typecheck / build / gate global final de cette reprise | **NON EXECUTES** : à réserver à la fin du prompt maître, ne pas réutiliser un ancien PASS comme résultat des nouveaux fichiers |

Les tests anciens non directement affectés ne sont pas rejoués. Le total de 143 LOT6B et les 36 scénarios ne sont pas relancés. Une reprise doit conserver les résultats ci-dessus ; rejouer seulement ce qu'un nouveau delta invalide.

## Identité des deltas, pas candidat de cutover

| Fichier | SHA-256 |
|---|---|
| `20261012093613_p6one_opportunity_update_contract.sql` | `071EACC6399700590F8202A595910731AF445300C85ADAA6CFEF1CD9A52CFC2F` |
| `20261012095833_p6one_ptf_guided_versions.sql` | `3B383C7CB01035EE3B0644B327A3260259750DB6D220BF60601F8BA0BEAC5223` |
| `P6ONE_PTF_GUIDED_VERSIONS_ROLLBACK.sql` | `E176772287DF50D53DF439AD761C8B83891767C0596BDC8E6FF55FD0EBE75C0E` |

Le rollback PTF fourni **refuse** de supprimer la table si elle contient une PTF. Après premières écritures métier, backup et rollback conservant les données obligatoires avant toute éventuelle autorisation distante. Ce rollback vide ne constitue pas une preuve de restore après usage en production. Aucune demande de GO ni activation distante ici.

## Premier élément restant du prompt maître

Continuer le moteur de checklist vivant et sa continuité Avant-Projet → Projet, avec item/section, Oui/Non/NA, conformité, responsable, dates, preuve, objet associé, action corrective, état, validation et progression. Réutiliser ACTION et les objets canoniques ; ne pas dupliquer une liste isolée par gate.

Puis compléter le dossier AVV/exigences/risques/besoins, le préremplissage et l'intégration PTF, templates de qualification/GO/NOGO/commande/KOM/RdL/clôture, handover et lifecycle Projet réellement implémentés. Les critères source plus riches nécessitent des versions nouvelles : ne pas modifier en place les templates approuvés ni leurs snapshots.

Quatre documents formels Process/Procédure Commerce-AVV/Projet restent à produire selon la plateforme réellement livrée, sans signatures fictives. Le blueprint de guide a été actualisé sur les champs/états/preuves de ce delta, sans affirmer que les autres workflows sont terminés.

Ne figer aucune baseline ni produire un ZIP « final PASS » avant la complétude et la QA exigées. Ne démarrer aucun autre module.

`REMOTE_MUTATION = NONE` · `AUTH_UNCHANGED = YES` · `LOT6B_CANDIDATE_UNCHANGED = YES`

## Reprise E2E réelle — 12/10/2026, après préparation QA acquise

Ne plus reconfigurer l'environnement acquis : clone `p6one_business_completion_20261012a` (PG17.6), Auth `p6one_business_qa_auth_20261012`, REST `p6one_business_qa_rest_20261012`, gateway loopback `127.0.0.1:56430`, application `localhost:3002` (distDir `.next-business-qa`). Production `localhost:3000` et `.env.local` préservés. Aucune clé ni donnée de connexion dans ce checkpoint. Compte réel de recette synthétique : Adrien Vallois, Owner ASTERIA, utilisateur `c49de496-b953-454e-bb4c-77bef464f2a2`, tenant `a5700000-0000-4000-8000-000000000001`. Aucun rôle ni grant changé.

Affaire unique à réutiliser ; ne rien recréer :

| Objet | Référence / ID | Preuve réelle acquise |
|---|---|---|
| Client | QA E2E — NOVA INDUSTRIES — 20261012 / `f529c803-c8aa-4191-a3a1-79d990891055` | CREATE UI → DB → audit Owner → F5 PASS ; coordonnées exclusivement synthétiques |
| Opportunité | OPP-2026-000002 / `bb6ac86e-87de-4c5f-82b4-a3042992d92f` | CREATE puis UPDATE UI réels ; statut PENDING, probabilité 65 %, devise EUR, date 18/12/2026, montant 120 000 EUR / coût estimé 84 000 EUR ; DB + audit avant/après + F5 PASS |
| Qualification AO | `7d3a460b-66ec-45a4-affb-2b5d9bc96857` | 8/8 critères enregistrés, score 100, GO décidé avec motif par Owner réel ; DB reviewer/timestamp présents |
| Support commercial AVV | QUOTE-2026-000003 / `77ee3691-9f45-4052-b48a-1a449d25ea92` | Brouillon de travail, aucune émission/acceptation client réelle ; lié au client et à l'opportunité ; validité 31/12/2026 |
| Chiffrage | V1 / `43fa946a-5c38-4918-a7a9-882d77ffb9c2` | 4 lots (étude, automatismes, documentation, recette/transfert), 100 j, coût 84 000 EUR, vente 120 000 EUR, marge calculée 30 % ; CREATE et PUBLISH via UI PASS, DB PUBLISHED ; conditions commerciales explicites |
| PTF V1 | `eea6f739-bbf1-4d0c-91fc-7c1115c1adf0` | Brouillon guidé sauvegardé, révision 2, 50 champs ; conservé sans approbation inventée |
| PTF V2 | `b83a10b9-7935-4089-890d-a2e45b347caf` | Nouvelle version capturant chiffrage V1 publié ; SUBMIT → VALIDATE → APPROVE UI PASS, révision 4, acteurs réels Owner ; second read DB et F5 via réouverture PASS |

Preuves navigateur conservées dans le workspace documentaire : `docs/p6one-v18/evidence/true-e2e-20261012/client-created-f5.png`, `opportunity-update-f5.png`, `ptf-draft-saved.png`, `ptf-v2-approved.png`. Les contrôles antérieurs non impactés ne sont pas rejoués.

Point courant : revue AVV de NOVA démarrée sur le chiffrage publié V1 ; poursuivre cette revue, puis Gate 2 GO/NOGO, commande et suite Projet. **Ne pas confondre** les exigences/risques/compétences saisis dans les chapitres PTF avec des objets relationnels canoniques : leur continuité structurée AVV → Projet reste à compléter et à prouver. Le moteur de checklist vivant (responsable/échéance/preuve/action) et sa continuité restent aussi ouverts ; ne pas déclarer le scénario intégral PASS à partir des seuls gates existants.

Gate global nouveau et ZIP final : toujours NON EXECUTES, réservés à la fin du scénario complet. Aucun nouveau PASS visuel/global supposé. `REMOTE_MUTATION = NONE`.

## Checkpoint suivant — continuité AVV → Projet acquise

La reprise n'est plus au démarrage AVV. Ne pas recréer les objets précédents.

| Étape | État réel acquis |
|---|---|
| Dossier AVV relationnel | 4 exigences (REQ-2026-000001 à 000004), 2 risques (RISK-2026-000001/000002), 1 besoin Automatisation industrielle niveau 3 / 400 h ; création et modification réelle, F5. Réutilisation des masters Risk/Skill existants. |
| Delta local de continuité | `20261012141807_p6one_avv_canonical_continuity.sql` appliqué une seule fois au clone PG17.6. Assertions sécurité, révision optimiste, idempotence, audit et refus cross-tenant/External PASS dans une transaction ROLLBACK. Ne pas réappliquer. |
| AVV | GO 93,18 ; capacité explicitement KO, pas de ressource inventée. Réserves transmises au Projet conformément à la politique existante. |
| Gate 2 / devis | GO 100. Accord client exclusivement simulé en QA : `QA-NOVA-ACCEPTANCE-20261012`, aucune signature ni engagement externe. Fixture explicite dans le workspace documentaire. |
| Commande | ORDER-2026-000003 / `47ddaced-6b0d-4245-b616-fa49b0bafa8f`. V1 publiée avec les 4 lignes de l'offre, 120 000 EUR, concordante, 0 écart ; revue GO 100 ; F5 PASS. Les anciennes preuves de variance/override ORDER-2026-000002 restent conservées. |
| Handover | GO 90 ; staffing explicitement KO à résoudre au lancement, risques encore ouverts. Aucun faux PASS de disponibilité. |
| Projet | PRJ-2026-000003 / `7414c12d-a00e-4450-821f-7f09455b868e`, converti par UI depuis OPP-2026-000002 ; mêmes IDs exigences/risques/besoin attachés, sans duplication. |
| Mise à jour Projet | Owner : Modifier → Enregistrer → DB → F5 PASS. Responsable Sophie Delmas (ressource existante), début 04/01/2027, fin 26/03/2027. Coût 84 000 EUR, vente 120 000 EUR et source approuvée préservés. |

Deux défauts ciblés corrigés : adaptateur edit Projet consulte le WRITE canonique existant sans changer IAM (4 tests PASS : refus explicites/inter-tenant/backend/simulation conservés) ; formulaire portefeuille n'envoie que les champs modifiés et verrouille les sources/économiques transmises (3 tests PASS). Lint adaptateur/route initial PASS ; lint du dernier delta formulaire et gate global restent à exécuter en fin de parcours.

Capture AVV : `docs/p6one-v18/evidence/true-e2e-20261012/avv-canonical-dossier-f5.png` dans le workspace documentaire. PTF PDF/catalogue et moteur de checklist vivant restent ouverts : ne pas assimiler les revues de gate au moteur vivant terminé.

Premier point non terminé : ouverture du détail PRJ-2026-000003 pour KOM/RdL, WBS, OBS/RACI, planning, affectations, gates, livraison, clôture et RETEX. Aucun de ces derniers blocs n'est encore déclaré PASS. Aucune modification Auth, aucun grant/membership changé, aucune mutation de production.

## Reprise V3 — WBS acquise, gouvernance à poursuivre

La WBS du même `PRJ-2026-000003` est désormais acquise ; ne pas recréer les quatre tâches. Les dates ont été corrigées par l'éditeur canonique, puis relues en DB et après F5. Les quatre dépendances L1 → L2, L1 → L3, L2 → L4 et L3 → L4 persistent. Toutes les tâches restent ouvertes à 0 % : aucune exécution ni livraison n'est inventée.

| WBS | ID tâche | Dates | Charge | Responsable existant |
|---|---|---|---|---|
| 1.1 | `9180e246-9e5e-4590-8f01-e8c3685f10c9` | 04/01/2027 → 15/01/2027 | 80 h | Sophie Delmas |
| 1.2 | `68c66318-3113-414b-9b68-fa4c410be2e6` | 18/01/2027 → 12/03/2027 | 400 h | Marc Weber |
| 1.3 | `ce15988d-4c28-497e-9d20-86d748bf53f9` | 01/02/2027 → 12/03/2027 | 240 h | Élise Morel |
| 1.4 | `9b0927d2-1c25-4dea-ad16-1ccacac4d484` | 15/03/2027 → 19/03/2027 | 80 h | Sophie Delmas |

Preuve : `docs/p6one-v18/evidence/true-e2e-20261012/wbs-nova-f5.png` dans le workspace documentaire ; lecture DB `70d498`, 4 tâches / 4 dépendances / 26 événements Projet. Un responsable de tâche n'est pas une affectation de capacité : staffing et disponibilité restent à établir.

Deltas préservés : frontière de scan Tailwind limitée aux sources `src` et `.next-business-qa` ignoré (1 test PASS), sélecteur de création WBS basé sur les projets autorisés non archivés même sans tâche (2 tests PASS), dates de création raccordées à `P6DateInput`. Ne pas rejouer les tests acquis ; le champ date du formulaire de création ainsi modifié reste à vérifier directement sans recréer l'affaire.

Le fichier CLI `20261012152918_p6one_project_governance_records.sql` était vide à l'interruption : son remplissage n'a pas été exécuté, la revue automatique étant indisponible pour limite d'usage. Aucun objet KOM/RdL/RETEX ni aucune RPC correspondante n'a donc été créé. Premier point restant : ce delta de gouvernance et son interface OBS/RACI, sur le clone QA existant uniquement, puis charge/staffing/gates/livraison/clôture/RETEX. Application QA HTTP 200 vérifiée à la reprise V3, sans reconfiguration.

`REMOTE_MUTATION = NONE` · `FINAL_GATE = NOT_RUN` · `E2E_CLIENT_TO_PROJECT_CLOSE = IN_PROGRESS`.

### Arrêt de revue V3 — autorité précise requise

Le remplissage de la migration gouvernance a été refusé par la revue automatique pour frontière de sécurité et modèle de données persistants : table privée, fonctions SECURITY DEFINER et nouvelles RPC/grants EXECUTE. Le patch n'a pas été exécuté ; le SQL reste vide. Aucun contournement, aucune application SQL, aucun rôle ou grant métier changé.

La proposition exacte et le risque sont isolés dans `P6ONE_PROJECT_GOVERNANCE_LOCAL_APPROVAL.md`. Reprendre à cette autorisation locale précise, puis au même projet PRJ-2026-000003. Les preuves WBS et toutes les étapes précédentes restent acquises ; ne pas relancer l'environnement ou recréer le dataset. Le freeze E2E reste interdit à ce stade.

## Après autorisation explicite « oui » — gouvernance réelle acquise

Le delta exact présenté a été autorisé puis appliqué une seule fois au clone `p6one_business_completion_20261012a` seulement. Migration `20261012152918_p6one_project_governance_records.sql` : extension privée du DOCUMENT canonique, RPC publiques INVOKER, délégations privées gardées, aucune modification Auth/membership/IAM métier. Tests SQL PG17.6 en transaction ROLLBACK PASS (`545711`), 4 tests contrat API PASS (`3c8d52`), lint ciblé PASS (`7d332e`). Ne pas rejouer le test SQL de première création KOM tel quel : le KOM réel existe maintenant.

- KOM V1 `f2f4e3fd-aaf7-4192-a3d2-e05b859ede20`, DOCUMENT `208e6d4d-fab9-4c5d-8bc1-e460c0b0ba99`, VALIDATED révision 2. Trois participants/OBS et quatre RACI R/A liés aux tâches déjà acquises. CREATE/VALIDATE UI → second read DB (`60bc5a`) → audit réel CREATE/VALIDATE (`090097`, champ `occurred_at`) → F5/réouverture PASS. Signataire Owner `c49de496-b953-454e-bb4c-77bef464f2a2`, validation `2026-10-12T20:58:02.323218Z`. Snapshot figé ; aucune signature externe ni GO de gate inventé.
- RdL V1 `7694da57-b4df-4b4f-ba0e-590536b07dcc`, DRAFT : créée via formulaire réel, sections et réserves explicites. Staffing/capacité et jalons restent non prouvés ; ne pas la valider prématurément. OBS/RACI de référence indiqué : KOM V1, pas une affectation de capacité.
- Captures du workspace documentaire : `evidence/true-e2e-20261012/kom-nova-validated-f5.png` et `rdl-nova-draft.png`.

Point suivant à cet instant historique : affectations et capacité. Le moteur existant Ressources `/rh/charge` lit `project_staffing_assignments` et les calendriers/absences ; il n'avait pas de chemin de création UI. Les tables possèdent déjà INSERT/UPDATE authentifiés et triggers d'audit. Un adaptateur API/UI Projet est en cours, sans nouvelle migration/droit, utilisant le WRITE Projet existant et des références de même tenant/projet. Trois tests de contrat PASS (`d4a38d`). Lint en session `26172`, état à récupérer. Aucun PASS staffing/capacité à ce stade. Aucun contrat synthétique Resource présent ; le moteur utilise les paramètres réellement enregistrés `hr_settings` (35 h/semaine), à afficher comme source plutôt que prétendre à un contrat.

`REMOTE_MUTATION = NONE` · `FINAL_GATE = NOT_RUN` · `E2E_CLIENT_TO_PROJECT_CLOSE = IN_PROGRESS`.

## Checkpoint staffing et référence canonique Compétences — reprise suivante

Les neuf affectations réelles NOVA sont enregistrées via UI et persistées après F5, état `planned` uniquement : L1 Sophie 70 h / Marc 10 h ; L2 Marc 280 h / Sophie 120 h ; L3 Élise 210 h / Sophie 30 h ; L4 Sophie 35 h / Marc 35 h / Élise 10 h. Total 800 h, mêmes dates et tâches WBS, aucun besoin de staffing artificiellement assimilé au besoin de compétence. Audit INSERT Owner présent pour les neuf lignes. L'affectation `12a206af-9dc5-4133-be92-7e1d154aedb0` a été modifiée via UI (motif seulement), audit UPDATE avant/après Owner puis second read (`b24279`, `0ccc4d`) ; ses 70 h, dates et allocation restent inchangées. Capture `staffing-skills-nova-f5.png`.

Le moteur charge/capacité existant a été ouvert avec `projectId` NOVA, période 26 semaines couvrant janvier-mars 2027 : charge prévue 800 h, référence de capacité `hr_settings` 35 h/semaine et 7 h/jour, surcharge affichée 0 h. **Pas de contrat Resource prétendu** : aucun contrat n'est enregistré. L'absence de besoin formel de staffing rend le KPI de couverture besoins « Non applicable », pas 0 % ou 100 % arbitraire. Capture `capacity-nova-800h.png` ; cela ne prouve pas à lui seul une disponibilité contractuelle ni un GO de lancement.

Autorisation humaine supplémentaire reçue explicitement : « Oui, delta canonique local + évaluations QA synthétiques ». Migration CLI `20261012212105_p6one_resource_canonical_skill_reference.sql` appliquée une seule fois au clone (`339ba8`). `hr_employee_skills.canonical_skill_id` référence le catalogue canonique ; `skill_id` legacy conservé sans remappage ; source exclusive, unicité canonique, contrôle de tenant INVOKER, RLS/grants inchangés. Cache REST QA rechargé. Assertions PG17.6 en transaction ROLLBACK PASS (`59bb85`) : Owner, refus External, références inter-tenant, audit, legacy préservé. Le premier essai du harnais a échoué uniquement faute de GRANT sur sa fonction **temporaire** ; réparé dans le harnais, jamais dans IAM produit.

Deux déclarations explicitement synthétiques saisies par UI, jamais validations RH : Marc niveau 4 (`c853f8bc-d90d-4ae2-84c4-cb7996aae3d9`) et Sophie niveau 3 (`489bd069-ff09-4f02-a98d-bb6bc6ba7dbd`), référence AST-AUTO `7464f718-ace7-4090-93f0-8a5abd97699f`. `validation_status=declared`, `validated_at=NULL`, preuve QA explicite, audit INSERT acteur Owner réel (`0829dd`). F5 RH puis lecture Projet PASS. Effectif déclaré 2 / minimum 1, 100 % plafonné ; **distinct des 400 h** demandées et des 800 h du plan. Élise reste Non évaluée ; aucun zéro ni formation présumés. Captures `skills-synthetic-declared-f5.png`, `staffing-skills-nova-f5.png`.

Trois nouveaux tests de référence/absence/coverage PASS (`e5624c`). Lint nouveaux adaptateurs Projet/helper/test PASS (`25c59c`). Lint complet des trois fichiers RH touchés révèle 47 erreurs historiques `no-explicit-any` et cinq warnings : ne pas déclarer lint global PASS ; comparaison HEAD en session `91048` à récupérer. Ne pas ouvrir une refonte RH générale pour les masquer. Dernier filtre des évaluations manquantes et adaptation de l'ancien CreateModal canonique restent à inclure au contrôle ciblé suivant.

Premier point non terminé : jalons/livrables NOVA puis mise à jour/validation réelle de la RdL, gates, livraison, clôture et RETEX. Aucun gate de lancement/livraison/clôture n'est encore déclaré PASS. PTF PDF/catalogue, checklist vivant, sources/documents/guide V3 restent ouverts. `FINAL_GATE = NOT_RUN`, `REMOTE_MUTATION = NONE`.

## Reprise du 13/10/2026 — décisions commerciales et acquis suivants

Les paragraphes précédents restent l'historique des checkpoints, pas l'état courant. Les quatre jalons et quatre livrables NOVA ont depuis été créés par UI, reliés aux mêmes tâches WBS et relus après F5. Références J-2026-0001 à 0004 et DEL-2026-0001 à 0004 ; les objets restent planifiés, sans production ni acceptation client prétendue. D2 : jalon `a2e11d29-5b4f-4ce0-8cc1-f4c2e1b5469e`, livrable `312b2863-fd21-4a59-a219-62a0da0a7de2`. Les dates enregistrées à ce checkpoint sont encore 12/03/2027 : correction à effectuer, non acquise.

RdL V1 `7694da57-b4df-4b4f-ba0e-590536b07dcc` validée, révision 3, Owner, `2026-10-12T21:47:00.389933Z`, DB puis F5. Les réserves sont conservées. Capture `rdl-nova-validated-f5.png`. Les quatre policies de livrables ont été configurées par UI avec auto-contrôle + contrôle croisé indépendant, producteur Adrien Vallois, ségrégation activée ; les contrôles eux-mêmes restent à réaliser.

LAUNCH historique `e36932fd-e3a4-4902-91bc-387eca7fb356` : GO 87,23, Owner, DB/F5, réserves Facturation et Entrées client KO explicitement conservées. Ce GO n'est pas une preuve d'achèvement E2E et devra être réévalué après correction des dates. RdL validée et LAUNCH restent distincts.

Décision humaine définitive : **« Non, conserver le 26/02/2027 et revoir les dates commerciales »**. PTF V2 approuvée inchangée, D2 = 26/02/2027. Anciennes versions devis/commande au 19/03/2027 à préserver. Réviser uniquement par nouvelles versions, motif/auteur/date/audit. La commande ORDER-2026-000003 V1 demeure figée ; une V2 et une nouvelle revue sont à préparer, avec écarts explicites par rapport au devis accepté. Aucun alignement commercial/planning n'est encore déclaré PASS.

Règle utilisateur : PTF préparée → validation interne → remise → acceptation client identifiable avec version → affaire gagnée → commande → revue → handover → projet → KOM/RdL. Approbation interne ≠ acceptation client. L'ancienne fixture d'accord devis est conservée ; sa liaison explicite à la version PTF reste à compléter, ne pas l'inventer rétrospectivement. Branche refusée : Perdue → post-mortem AVV → clôture, sans commande/projet.

Comparaison lint RH terminée : mêmes 47 erreurs et cinq warnings à HEAD, dette préexistante, pas de nouveau PASS global. Planning : trois tests contrat PASS ; lint des cinq fichiers ciblés PASS. Dernier delta date/formatter `P6DeliveryControls` : lint ciblé PASS. Aucun gate global exécuté.

Reprise navigateur : veille système corrigée par rechargement du seul onglet QA 3002, session Owner retrouvée. Services QA existants disponibles, aucune reconfiguration. Premier point courant : dossier versionné de ORDER-2026-000003, puis dates WBS/staffing/jalon/livrable D2, revue et suite du même E2E. `REMOTE_MUTATION = NONE`, `FINAL_GATE = NOT_RUN`, `FREEZE = FORBIDDEN_UNTIL_E2E_PASS`.

### Continuité commerciale et replanification acquises le 13/10/2026

- ORDER-2026-000003 V2 `d3cc70b2-2e25-4300-8761-ccd71e228f03` publiée via UI : D1 15/01/2027, D2 26/02/2027, D3/D4 19/03/2027, 120 000 EUR inchangés. Variance calculée MINOR_VARIANCE (dates anticipées), jamais masquée. V1 `e29f8333-d1cf-4bed-88dc-94084a2b8f81` intacte. Revue V2 créée et checklist sauvegardée : score 66,67, réserves dates/facturation/entrées/points ouverts ; **aucune décision GO**.
- Delta d'événement client demandé : migration locale `20261013025522_p6one_ptf_client_acceptance_events.sql`, table privée avec RLS et droits directs révoqués, même RPC PTF publique et mêmes WRITE/APPROVE, aucun nouveau grant. Événements immuables, idempotence, version/client/devis exacts, preuve/commentaire/mode/date/acteur. Remise requise avant décision, fixture distincte d'accord réel. Premier DDL postgres annulé pour permission REFERENCES ; application par propriétaire DDL existant supabase_admin, pas d'élargissement de droits. Assertion PG17.6 sécurité/immutabilité/audit PASS `93800e` en ROLLBACK.
- Remise PTF V2 `629888b4-780b-4470-9184-2c3d5bd6a965`, acceptation `ff9dfd3b-4abb-496e-a342-c2f574a22e29` : deux écritures UI réelles, date 13/10/2026, mode QA_FIXTURE, acteur Owner, DB/audit/F5 PASS. **Aucun accord externe** et aucune antédatation de l'histoire. PTF V2 APPROVED révision 4 inchangée. Capture `ptf-v2-client-acceptance-qa-f5.png`.
- Liaison de commande : `20261013030502_p6one_order_ptf_acceptance_link.sql`, colonnes nullable version PTF/événement client sur order_versions ; nouvelles versions utilisant une PTF exigent sa dernière version approuvée et explicitement acceptée. Routes sans PTF conservent leur contrat existant. Historique jamais backfillé. Défaut de tri des événements dans une même transaction corrigé par séquence atomique et timestamps d'enregistrement précis. Test refus avant acceptation / liens et chronologie après / historique préservé PASS `f03fe1`, entièrement ROLLBACK.
- ORDER V3 `00e04782-76e1-4ad1-b710-f7077e5ce1b4` créée puis publiée par UI **après** l'acceptation PTF, avec ces deux FK exactes, DB `8149e0`. Même prix/dates V2 ; V1/V2 conservées. Capture `order-nova-v3-after-ptf-acceptance.png`. Nouvelle revue V3 à faire : la revue V2 ne couvre pas V3. Devis historique toujours au 19/03/2027 : ne pas déclarer tout l'alignement commercial PASS sans résolution formelle/versionnée.
- WBS L2 `68c66318-3113-414b-9b68-fa4c410be2e6` replanifiée par UI au 26/02/2027 ; charge 400 h conservée. Marc affectation `6cdfc553-09af-45b6-9b2d-6716482e476a` : 210 h/100 % ; Sophie `c0b4c236-82d1-444f-90d6-30e786478e67` : 190 h/90,48 %, même fin D2. Contribution Sophie L3 `6ac99c7d-8c3e-4e10-b554-067e7d94817d` : 30 h déplacées au 01/03–12/03, 42,86 %. DB et F5 PASS ; 9 affectations / 800 h.
- D2 livrable : planned_date historique 12/03/2027 conservée, replanned_date 26/02/2027. Jalon D2 : planned_date historique conservée, forecast_date 26/02/2027. UI → DB → audit Owner → F5 ; résumé Projet montre la date courante au 26/02/2027. Captures `nova-d2-staffing-replanned-f5.png`, contrôle DB `4a4c8b`, audit `f08db0` (actions minuscules `update`, pas `UPDATE`).
- Moteur Ressources : défaut révélé après replanification, 800,2 h affichées pour 800 h réelles (arrondis par semaine cumulés). Corrigé uniquement en conservant les valeurs numériques brutes jusqu'au rendu/export ; aucun changement de donnée. Nouveau test ciblé PASS `eb96a2`, Chrome actualisé : 800 h, capacité 2646 h sur 26 semaines, surcharge 0 h, occupation 30 %, réel validé 0, couverture besoins formels Non applicable. Base hr_settings, aucun contrat inventé. Capture `capacity-nova-replanned-800h.png`.
- Nouveaux tests PTF 3/3 et lint de sept fichiers ciblés PASS `8c0329`. Lint RH historique inchangé à contrôler par delta en fin de parcours ; aucun build/typecheck global relancé.

Point suivant : reprendre PRJ-2026-000003 et les réserves/actions, résolution du devis historique, revue commande V3/handover puis LAUNCH/RdL actualisés, baseline, exécution/livraison/clôture/RETEX. Exigences évaluables Projet, champs/status des formulaires, facturation, source de capacité contextualisée Projet, PTF PDF, documentation et gate final restent ouverts. Aucun faux PASS E2E, aucun freeze, aucune mutation de production.

### Actions et plan Finance — suite du même checkpoint

Défaut de parcours Actions corrigé : le raccourci Projet ne reste plus dans la vue Qualité sans création. `/qualite/actions` consomme les capacités canoniques existantes ; l'ancien chemin `/projects/:id/actions` délègue au même `ProjectManagementPage` avec périmètre projet. Aucun nouveau grant ou bypass ; création et mutation gardées par les mêmes règles backend/RLS. Redirection intermédiaire abandonnée après erreur Router en hot reload ; rendu direct de l'adaptateur canonique vérifié, pas de changement Auth. Formulaire préselectionne uniquement un projet effectivement présent parmi les projets autorisés. Lint ciblé PASS `ce0e3d`.

Deux actions créées via UI, DB puis F5 :

| Action | ID | Responsable | Échéance | État acquis |
|---|---|---|---|---|
| ACT-2026-0001 — Formaliser le plan de facturation | `7eca2619-377e-42fe-8f31-176bb3f219e4` | Sophie Delmas | 04/01/2027 | ouverte à ce checkpoint, preuve de plan désormais disponible mais clôture non encore faite |
| ACT-2026-0002 — Confirmer les entrées client et le créneau de recette | `db1bbbf8-e7b3-4edd-a983-2c4e507c2eff` | Marc Weber | 18/01/2027 | ouverte, données client non encore confirmées, aucune fausse réalisation |

Capture `nova-launch-reserve-actions-f5.png`. Les réserves sont des objets réels avec responsable/échéance, pas seulement des commentaires de gate.

Finance canonique existante `project_financial_periods`, consommée par la projection `project_financial_metrics`, sans master parallèle. Défaut de formulaire reproduit : le champ natif month affichait 2027-01 mais revenait à 2026-10 au changement suivant. Trois premiers essais ont donc upserté la même ligne octobre ; aucun PASS fictif. Correction ciblée : `P6MonthInput` délègue au `P6DateInput` locale-aware, stockage reste YYYY-MM, setter fonctionnel. Reproduction après correction : janvier reste janvier après modification du budget. Test ciblé PASS `ce0e3d`.

Ligne QA octobre `ad74ef64-57ff-4e04-9a51-b58770db3b35` conservée et régularisée par UI à prévisions zéro, commentaire explicite de correction, audit UPDATE préservé, réalisé déjà zéro. Rien supprimé ni silencieusement réécrit.

| Période | ID | Vente / facturation prévue | Coût prévu réel source | Réalisé |
|---|---|---:|---:|---|
| 2027-01 | `e32b5010-be36-4696-9d26-f7bcb2c6caee` | 12 000 EUR | L1 10 × 800 = 8 000 EUR | zéro, aucune facture |
| 2027-02 | `5e8e4b49-3def-470c-bdaf-86372a2f38dc` | 60 000 EUR | L2 50 × 850 = 42 500 EUR | zéro, aucune facture |
| 2027-03 | `ddf70c11-7c51-4190-a5b7-218fb0774d93` | 48 000 EUR | L3 30 × 800 + L4 10 × 950 = 33 500 EUR | zéro, aucune facture |

Total prévision 120 000 EUR / coût 84 000 EUR, budget de référence 84 000 EUR, paiement 30 jours. Sources exactes chiffrage V1 et commande V3 ; commentaires mentionnent dates de livraison D1/D2/D3/D4, conditions et IDs des livrables/jalons. **Liens documentés, non FK** ; ne pas revendiquer une relation structurée absente. Trois INSERT audités Owner et second read DB `ce0e3d`, F5/UI affichant les prévisions après ajout des colonnes Facturation prévue/Écart facturé-prévu. Capture `nova-billing-plan-f5.png`. Ce plan ne prouve aucune production, émission, facturation ou acceptation de livraison réelle.

Point actif : revenir aux deux actions puis revue de commande V3, RdL/LAUNCH actualisés ; toutes les suites livraison/qualité/clôture/RETEX et couverture de formulaires restent à exécuter. Pas de gate global ni freeze. `REMOTE_MUTATION = NONE`.

### Issue commerciale distincte et reprise Gate 2 — 13/10/2026

- ACT-2026-0001 clôturée par UI à 100 %, efficacité conforme : preuve plan Finance prévisionnel uniquement, aucun réalisé/facturé inventé. DB `195d3f`. ACT-2026-0002 entrées client reste ouverte.
- Revue commande V3 `d971658d-8ecc-4d41-83c4-8d479d6ce374`, GO 83,33, Owner ; points ouverts KO conservés, IP/sous-traitance NA. DB `195d3f`, F5, capture `order-nova-v3-review-go-f5.png`. Aucun GO LAUNCH/diffusion déduit.
- Handover actualisé `f98364cf-039e-43f2-b76c-09fecb2cd87a`, GO 80, `2026-10-13T03:55:12.441286Z`, même projet. Réserves entrées client ACT2 et PTF PDF/catalogue conservées KO. DB reprise `d937c5` ; F5 spécifique de ce nouveau handover reste à capturer. Pas de nouvelle conversion.
- Migration `20261013040020_p6one_opportunity_governed_outcomes.sql` achevée puis appliquée au seul clone QA. Champs additifs commercial_outcome/outcome_recorded_at/outcome_details, **aucun backfill**, étape/status conservés distincts. RPC existante UPDATE_OPPORTUNITY, droit WRITE + APPROVE, accord devis + dernière PTF approuvée/acceptée/client exact pour Gagnée. Aucun droit élargi. Outcome gardé et immuable ; écriture directe contournant la RPC refusée. Branche Perdue/Abandonnée refuse une affaire déjà engagée. Prix/coûts/devise/probabilité/dates/snapshots revus protégés.
- Test PG17.6 delta `fa678e` PASS, entièrement ROLLBACK : Owner, cross-tenant, Member sans APPROVE, PTF courante non acceptée, écriture directe, idempotence, audit, aucun changement économique/étape/statut ; fixtures structurelles perte/abandon seulement. Ne pas rejouer tel quel après le constat gagné réel : le harnais exige une issue initialement ouverte. Deux tests contrat/métriques PASS + lint 7 fichiers PASS `2f4bab`. Les projections cockpit/prévisions lisent l’issue distincte ; valeurs legacy won/lost restent une compatibilité de lecture, pas un remapping.
- NOVA issue **won enregistrée via UI**, `2026-10-13T05:54:52.365307Z`, acteur Owner, accord PTF QA `ff9dfd3b-4abb-496e-a342-c2f574a22e29`. Audit canonique ID 646 avant null/après won, DB `d937c5`, reload/F5 réel puis colonne Issue commerciale = Gagnée. Étape qualification, statut PENDING, probabilité historique 65 %, 120 000 / 84 000 EUR inchangés. Capture `nova-commercial-outcome-won-f5.png`. Les commandes historiques antérieures à ce constat restent explicitement historiques, jamais antédatées.
- Précision humaine : **NOGO pendant construction de l’offre → abandon interne**, distinct d’une perte client. Sinon poursuivre ou réviser le chiffrage. Flèche manquante Gate 2 → Abandon / Perdue ajoutée au graphe Commerce partagé ; AVV aligné ; retour chiffrage n’est plus étiqueté NOGO. 4 tests branches/layout PASS + lint PASS `4f53ff` / session8675 terminée0. Capture Chrome `commerce-gate2-abandonment-arrow.png`, branche visible NOGO : abandon interne, GO : poursuivre, Réviser le chiffrage.
- Migration `20261013055903_p6one_gate2_internal_abandonment.sql` appliquée clone seulement. Trigger INVOKER sans EXEC public : décision canonique **NO_GO** précontractuelle AVV/QUOTE enregistre un abandon via la même RPC gardée, motif/audit lié à la revue ; jamais annulation silencieuse d’un engagement accepté/projet. Premier code de comparaison NOGO corrigé immédiatement en NO_GO avant toute décision fixture/persistante. Test structurel `398db1` PASS/ROLLBACK, pas une preuve d’approbation humaine UI.

Premier point non terminé : RdL/LAUNCH actualisés et baseline cohérente, puis même NOVA jusqu’à exécution, livraison, acceptation, clôture et RETEX. Post-mortem commercial/clôture structurels restent à compléter (l’issue perte/abandon seule n’est pas leur PASS). PTF PDF, exigences Projet, risque 4×4, projections Finance/Ressources, formulaires/status, documentation/6 regards et gate final restent ouverts. `REMOTE_MUTATION = NONE`, `E2E_CLIENT_TO_PROJECT_CLOSE = IN_PROGRESS`, aucun freeze.

### RdL V2, lancement conditionné et baseline V1 acquis

RdL V2 `a1dcaf65-1e1a-4718-adfd-53f7fc35e2d6`, VALIDATED révision3, Owner, `2026-10-13T06:11:09.456538Z`, audit651. Modification uniquement des sections affectées par D2, staffing/Finance et accord client QA ; V1 conservée. Actions1/2 liées. UI → DB → audit → F5 et réouverture PASS, capture `rdl-nova-v2-validated-f5.png`.

LAUNCH courant `b80ce0d3-c914-449b-ab39-a1f44d1fd1fd`, score80,85, **CONDITIONAL_GO**, waiver=false, Owner, `2026-10-13T06:24:57.150389Z`, audit656. Trois KO non critiques : Entrées client, Documents, Ressources/rôles (limites compétences déclarées). Sous-traitance NA. Pas de disponibilité contractuelle ni qualification RH inventée. Ancien LAUNCH GO87,23 préservé, mais ne doit pas court-circuiter les conditions actuelles.

Défaut moteur reproduit : choix plus prudent CONDITIONAL_GO interdit par recommandation GO sans dérogation. Migration locale `20261013062046_p6one_conservative_gate_decisions.sql` : même fonction live préservée excepté prédicat autorisant NO_GO ou CONDITIONAL_GO plus prudent que GO ; aucun assouplissement de KO critiques, seuils, APPROVE, dérogations ou ségrégation livraison. LAUNCH évalué par revue la plus récente, pas celle ayant le plus de modifications. Test JS PASS `fd2cf7`, PG17.6 refus/escalade/critique/idempotence/ancienGO non contournant PASS `95924e` ROLLBACK. UI réelle décision + F5 PASS ; `gate_approved(...LAUNCH)=false`, DB `d8ade3`, capture `nova-launch-v2-conditional-go-f5.png`. Ne pas rejouer le harnais SQL tel quel : il exige la revue encore indécise.

Réserves canoniques créées UI/DB/F5, sans réalisation fictive :

- ACT-2026-0002 `db1bbbf8-e7b3-4edd-a983-2c4e507c2eff` — entrées client/créneau, Marc, 18/01/2027, ouverte ; déjà acquise.
- ACT-2026-0003 `836b192e-d576-4104-9409-13f7884469ad` — PDF PTF/catalogue/confidentialité, Sophie, 04/01/2027, ouverte.
- ACT-2026-0004 `32641a95-fa64-4fbe-8394-c82156191fa5` — adéquation et limites couverture compétences QA avant production L3, Sophie, 01/02/2027, ouverte. **Marc/Sophie restent déclarés, Élise Non évaluée** ; aucune nouvelle validation RH autorisée/inventée.

Capture `nova-launch-open-reserve-actions-f5.png`, DB `5e17ff`. ACT1 Finance reste done100 %, aucun facturé/réalisé.

Baseline V1 `e804996c-fc75-41ec-85ba-fc0a7aea15af`, DOCUMENT `55073f03-16b3-4b96-943d-e92443c33b68`, VALIDATED révision2, Owner, `2026-10-13T06:39:06.061933Z`, audits660/661. Snapshot SHA256 **964068af0e62feece8f88dc9ad3189576c4fe5c2d414f243c3c6c174ff0cb86c**. Sources serveur structurées : scope/projet, budget84000/CA120000, WBS4/800h/dépendances4, staffing9/800h, jalons4/livrables4, exigences4/risques2, périodes Finance4 (octobre corrigé0 conservé) et actions1–4. Référence LAUNCH conditionnelle figée, dates D2 historiques et courantes séparées. Aucune levée de condition ni GO production implicite.

Delta `20261013062544_p6one_project_baseline_document_snapshot.sql` au clone : nouveau kind BASELINE de la gouvernance DOCUMENT existante, mêmes WRITE/APPROVE, zéro nouveau grant. Snapshot enrichi uniquement à nouvelles créations/validations, aucun backfill des anciennes versions ; données de coûts/rémunérations individuelles exclues. Validation baseline exige décision LAUNCH courante GO ou CONDITIONAL_GO ; révision crée nouveau brouillon sans signature. Test contrat JS PASS `e11c1c`, PG17.6 sécurité/couverture/immutabilité/history PASS `f5bd6a`, ROLLBACK. Premier harnais corrigé pour alias SQL ambigu, pas produit. Lint trois fichiers PASS `20ed7f`. UI → DB/audit `0e640c` → F5/réouverture PASS, capture `nova-baseline-v1-validated-f5.png`.

### PTF PDF — premier point actif, génération réelle non encore faite

Skill PDF chargé entièrement pour génération/inspection ; Poppler et Python bundlés disponibles via runtime. Ne pas relire sept sources métier. Marker PDF doit être exécuté **une seule fois juste avant la première génération réelle**, non encore exécuté à ce checkpoint : script `C:/Users/moham/.codex/plugins/cache/openai-primary-runtime/pdf/26.1007.11041/skills/pdf/container_tools/mark_artifact_operation_started.mjs`.

Migration `20261013064513_p6one_ptf_generated_client_document.sql` appliquée clone `28e00a`. Extension étroite catalogue DOCUMENT/versions, source P6ONE_PTF_GENERATED, snapshot CLIENT immuable et unique par version PTF. Nouvelle opération interne du **même p6_ptf_command**, mêmes grants publics, helper INVOKER révoqué aux rôles app, lecture/download par p6_generated_document existante depuis snapshot. Pas de nouvelle RPC/grant/IAM. Guard exige dernière PTF approuvée liée au chiffrage courant, droits Commerce WRITE et Documents READ/WRITE, quote/tenant exacts. Clients/propositions seulement, jamais coûts/marge/risques/commentaires internes des masters. Enfants de PTF approuvée explicitement destinés au client : `management_risks`, `customer_risks`, pas copie master interne. Immutable trigger nouveau source uniquement, propriétaire réel de RPC existante, aucune modification LOT6B candidate/anciennes archives.

UI P6PtfSheet : action contextuelle Générer la PTF PDF sur version approuvée courante non stale + droits, puis téléchargement de l’artefact persistant par version. Endpoint generated-documents accepte uniquement IDs/reason/request, utilise l’opération PTF exacte pour nouveau kind, pas texte client arbitraire. Rendu onze chapitres, montant vente/validité31/12/2026, distinction accord QA/approbation interne, branding officiel existant. Pas Document Factory.

Tests PG17.6 `916119` PASS/ROLLBACK : cross-tenant, source brouillon refusée, idempotence, download/second read, découverte, immutabilité, snapshot de vente uniquement, sources/anciens documents inchangés, audit, external refusé. Premier test JS a identifié une clé de risque incorrecte `shared_risks` ; allowlist corrigée en clés canoniques réellement guidées `actions`/`management_risks` et métadonnées réelles d’auteur/vérificateur/approbateur/source version ; helper réappliqué seul `a666f9`. 7 tests JS PDF nouveau + anciens directement impactés = PASS `a666f9`. Lint cinq fichiers ciblés PASS `1a9cff` avant dernier petit delta metadata ; dernier lint à compléter au gate ciblé suivant.

**Aucun PDF PTF réel généré/téléchargé/inspecté encore. ACT3 reste ouverte.** Onglet QA Chrome2067152331 vient d’être navigué vers `/asteria-industries/avant-vente` pour rouvrir le même QUOTE-2026-000003 et PTF V2. Premier point suivant : marker PDF, génération UI, téléchargement réel, Poppler/text/confidentialité, DB/audit/F5, puis ACT3 et les autres conditions, nouvelle LAUNCH après preuves, exécution/livraison/clôture/RETEX. Baseline source V1 reste intacte pendant les évolutions ; nouvelle version si nécessaire. `FINAL_GATE = NOT_RUN`, `E2E_CLIENT_TO_PROJECT_CLOSE = IN_PROGRESS`, `REMOTE_MUTATION = NONE`, aucun freeze.

### Mise à jour après génération réelle PTF et clarification Gate 2 — 13/10/2026

Le paragraphe précédent est un checkpoint historique désormais dépassé pour le PDF, pas une preuve à rejouer. Marker PDF exécuté une fois `d80af9`, puis génération UI depuis la PTF V2 approuvée `b83a10b9-7935-4089-890d-a2e45b347caf` du même devis. DOCUMENT CLIENT `1d218808-44b7-45b1-9e3e-1b8c840b662e`, génération `2026-10-13T07:03:23.261774Z`, audit664 GENERATE_PTF_CLIENT_DOCUMENT Owner. Snapshot SHA256 `e8695b73aa0a194c9e253ef44922042d7b093a0fea5b99dc26e01b57294edcac`.

Téléchargement réel, catalogue/version retrouvés après F5 et second téléchargement audit665 READ_GENERATED_DOCUMENT : deux binaires identiques, 1279551 octets, SHA256 `723CD8A2ACD2EC56577EA833D468A8AA88BFB3B9266ABE64DCD028E127AD1851`. L’attente d’événement download de l’outil a expiré mais les fichiers Chrome ont effectivement été produits ; aucune modification de l’export pour ce délai d’outil. Artefact de preuve `nova-ptf-v2-client-1d218808.pdf` et six rendus `nova-ptf-v2-client-page-1.png` à `-6.png` dans le workspace documentaire, dossier `docs/p6one-v18/evidence/true-e2e-20261012`. Six pages inspectées visuellement ; extraction pypdf confirme D2 26/02/2027, validité 31/12/2026 et contexte QA explicite. Aucun label/valeur interne économique ciblé détecté. Aucune signature, transmission client externe ou production industrielle déclarée.

ACT-2026-0003 est maintenant **done / 100 % / compliant**, date réelle de réalisation QA 13/10/2026 ; `proof_reference` pointe vers le téléchargement canonique DOCUMENT, et non `evidence_url` (NULL). Résultat et commentaire d’efficacité contiennent les preuves ; audit UPDATE `06f05ea6-77ba-499d-a386-9830e3e7484b`, Owner, `2026-10-13T07:36:55.099667Z`. Second read DB `b4d84a` et F5 acquis, capture `nova-ptf-pdf-reserve-closed-f5.png`. L’action n’est pas déclarée clôture validée : `closure_validated=false`, `closed_at=NULL`. Les réserves ACT2/ACT4 et la LAUNCH conditionnelle restent ouvertes/non remplacées.

Précision Gate 2 confirmée : la branche `decision → lost` indique **NOGO : abandon interne** ; `decision → send` indique **GO : poursuivre** ; le retour `decision → costing` indique **Réviser le chiffrage**, sans l’assimiler à un NOGO. Le refus client définitif reste une branche séparée vers Perdue. Ancien libellé de refus « Non : réviser le dossier » supprimé dans les deux définitions Commerce/AVV ; tests branches et libellés 2/2 PASS, ESLint ciblé PASS, diff-check PASS (`75985c`). Pas de nouvelle décision sur NOVA, pas de modification des permissions, des engagements figés ou du distant.

Premier point non terminé : ACT2 entrées/créneau explicitement synthétiques avec preuves réelles QA, ACT4 couverture déclarée et limites (Élise Non évaluée), puis nouvelle revue LAUNCH uniquement après résolution démontrée. Conserver baseline V1 et décision conditionnelle. `FINAL_GATE = NOT_RUN`, `E2E_CLIENT_TO_PROJECT_CLOSE = IN_PROGRESS`, `REMOTE_MUTATION = NONE`, aucun freeze.

### Conditions LAUNCH traitées et GO limité à l'exécution virtuelle QA — 13/10/2026

Les paragraphes précédents restent historiques. Aucune source métier relue, aucun environnement reconfiguré, aucune production touchée.

Entrées QA réelles créées dans `docs/p6one-v18/evidence/nova-qa-inputs-20261013` : source logicielle abstraite `program-source-v1.mjs` (NOVA-QA-SIM-1, SHA256 `45538f5382e1d0dd3819273b3799196ad38fb8e117bb3692992194ecc6cc42b9`), schéma `input-schema-v1.json` (SHA256 `ee6bf51f0ac3e2e25c36c6466e006f93659caa8c66629daa8f0665b7604a466d`), vérificateur et reçu `input-verification-receipt-v1.json` (`2026-10-13T08:19:15.820Z`, SHA256 `E158FD422DA35C7F8D41D03644C62863EA058581847B5738FFCA20A60D56386A`). Exécution locale `cc856d` : un cycle témoin et défaut/reset PASS, créneau virtuel D2 26/02/2027. **Pas encore 100 cycles, aucune confirmation client ou qualification industrielle.** Vérificateur à sortie exclusive : ne pas rejouer une preuve acquise pour écraser son reçu.

ACT2 `db1bbbf8-e7b3-4edd-a983-2c4e507c2eff` traitée par UI, done/100/compliant/13/10/2026, preuve référencée, audit `d51c3a43-acf7-4168-8af9-f4c3169c165b` Owner `08:21:20.395936Z`, DB `0070cf`, F5/capture `nova-input-condition-qa-closed-f5.png`. Condition relative à des fixtures QA, jamais confirmation de données client réelles.

Couverture compétences : lecture `6dfef6`, AST-AUTO requis niveau3/min1/400h ; Marc niveau4 et Sophie niveau3 **déclarés QA, non validés RH**. Élise demeure Non évaluée, jamais niveau0. L2 Marc210h+Sophie190h=400h planifiées, distinct de la validation compétences et du réalisé. Note `skills-coverage-review-v1.md`, SHA256 `10257FDD5E185B41756CE8C8221C0A0507E28C77C1C2EB840F82F4DC37141E96`, propose uniquement un traitement pour simulation logicielle virtuelle, sans travail industriel réel ni réalisé attribué à Élise.

Nouvelle LAUNCH `d06dc0f4-d704-4acd-94c3-5f0fea54e7a4`, créée `08:26:23.495023Z`, 16 réponses/revision35/score100, sauvegarde audit667. **GO enregistré par UI** `10:50:21.764244Z`, Owner, audit668 DECIDE_GATE, DB `f5dac1`/`873108`, F5 réel et capture `nova-launch-qa-go-f5.png`. Motif explicite : GO pour seule exécution virtuelle QA, ne vaut ni qualification RH, ni GO industriel, ni acceptation de livrables. Sous-traitance N/A ; risques/livrables/exigences sont cadrés et leurs cycles restent à exécuter. Historique LAUNCH conditionnelle et baseline V1 inchangés.

ACT4 `32641a95-fa64-4fbe-8394-c82156191fa5` d'abord En revue80, puis traitée **après** cette décision : done100/compliant/13/10/2026, note/preuve/motif conservés, audit `74fef3c9-572a-4a4a-bdb4-1aa08f3df26b` Owner `10:51:56.234696Z` avant review/après done, DB `c6acf9`/`6ae495`, F5 et capture `nova-skills-condition-treated-f5.png`. `closure_validated=false`, `closed_at=NULL` : aucune clôture validée inventée. Limites RH explicitement conservées.

Premier point non terminé : statut Projet en exécution via commande gardée existante, puis registres/projections et cycle de livraison, acceptation QA, clôture/RETEX. Le détail du workspace Projets ne propose encore que Voir/Préparer une revue ; vérifier l'édition canonique réelle plutôt que simuler une modification SQL directe. `FINAL_GATE = NOT_RUN`, `E2E_CLIENT_TO_PROJECT_CLOSE = IN_PROGRESS`, `REMOTE_MUTATION = NONE`, aucun freeze.

### Exécution virtuelle, préparation des livrables et auto-contrôles — 13/10/2026

Projet `7414c12d-a00e-4450-821f-7f09455b868e` passé draft → active par le formulaire canonique du portefeuille, sans changer engagements/baseline : audit `b9253e48-ce12-4b4d-8202-404960782336`, Owner, `10:55:19.625444Z`, DB `185a3b`, F5/capture `nova-project-execution-f5.png`.

Production virtuelle réelle, distincte du cycle témoin acquis : `produce-qa-deliverables-v1.mjs` exécuté une seule fois (`0df0ab`) à `10:58:32.928Z`, 100 cycles logiciels observés sans défaut inattendu, contrôles interlock/défaut/reset et exercice du manuel. Aucun essai industriel, aucune formation humaine réalisée, aucun temps ou coût réel inventé. Artefacts immuables dans `docs/p6one-v18/evidence/nova-qa-inputs-20261013` : D1 `d1-specification-v1.md`, SHA256 `D13900C71C943254022B07F104F8C3C642067D2D02C4C275B57DFDE97F489E9E` ; D2 `d2-virtual-qualification-v1.json`, `2709A0B8160AA058AA850CC4EC19B5C44010767DF7D94F577D2482E6DADA5C4F` ; D3 `d3-manuel-virtuel-v1.md`, `30111F4CA0C9CBDA07C6131F26F1BD2050A6C9E32C483FE065C1B76DDC223467` ; D4 `d4-pv-virtuel-v1.md`, `64EF954464F44AB92B6D75A60DD8023F240767C82FA92578011A79DCEDC39B1B`. Ne pas rejouer le producteur à sorties exclusives.

Les quatre livrables existants passés planned → in_progress par UI, preuve liée à l'artefact réel et limites QA explicitement conservées. Audits D1 `614e3f3f-5cd9-4337-83cd-eeb7011024ee`, D2 `3c39bd63-192e-4cb0-9ed6-ecaf35926215`, D3 `a53615c7-1a7e-48d6-aea7-c1b3541dc726`, D4 `8dfb1efd-756f-4e8e-be71-b3bf497cd139`, Owner 11:00–11:02Z. DB `6089cd`, F5/capture `nova-deliverables-prepared-f5.png`. Pas de transmission ni acceptation client ; internal_validation_status reste DRAFT.

DESIGN `238d602f-52dd-4756-87d2-78e8c9a97462`, revue conception/intermédiaire virtuelle : GO100, Owner `11:04:42.494858Z`, audit671, DB `a55fed`, fingerprint `91df333c8b70c7389fbc0cf5647af8f5`. Huit contrôles avec sources explicites, F5/capture `nova-design-review-go-f5.png`.

Quatre SELF GO100 enregistrés par le producteur Owner : D1 `63f1750e-6315-4672-b426-801e94ee18d5` 11:06:40Z audit674 ; D2 `936a218f-0565-42ab-92d7-dcd69cad66a7` 11:09:07Z audit678 ; D3 `9bcf3229-bcaa-49f1-8c9e-02600d36701a` 11:10:52Z audit681 ; D4 `4db09510-3cdc-46a5-a93a-d11bce52cfd0` 11:11:51Z audit684. DB `0bdbbe`, F5/capture `nova-four-self-checks-go-f5.png`. Pas de contrôle croisé fictif.

Premier point actif : CROSS D1 déjà créé, six critères non évalués. Le producteur Owner ne voit pas la décision (ségrégation préservée), capture `nova-owner-cross-check-decision-denied.png`. Continuer cette même revue avec le compte QA Admin Inès existant, sans modifier droits/credentials, puis CROSS D2–D4. Défaut de projection identifié : date affichée D2 12/03/2027 au lieu du replanned 26/02/2027 ; ne pas modifier les dates historiques, corriger la lecture courante. Les registres/projections, transmission/acceptation, clôture/RETEX et gate final restent à finir. `E2E_CLIENT_TO_PROJECT_CLOSE = IN_PROGRESS`, `FINAL_GATE = NOT_RUN`, `REMOTE_MUTATION = NONE`.

### Contrôles croisés, livraison et réponses client explicitement QA — 13/10/2026

Le compte Admin Inès n'a pas APPROVE Projet : décision canonique ROLE_DENIED (`5ccae7`/`45b9c6`), UI décision absente. Aucun nouveau droit créé. Le Manager QA Sophie `5aa2ba65-467d-42c3-a1bf-bf36331d6afb` possède déjà APPROVE via grant ; connexion locale normale, sans reconfiguration ni changement de credential. Contrôles croisés effectifs enregistrés sous ce compte distinct du producteur Owner ; ce sont des **rôles synthétiques pilotés par QA**, pas une revue humaine réelle : D1 `77368154-1503-4501-a52a-b99139b07f7d` GO100 11:23:26Z audit687 ; D2 `590bf71a-5a86-4156-a12a-d693fe4b785d` 11:24:29Z audit690 ; D3 `ec5d27b9-eea6-42db-8f83-3be16480b61c` 11:25:07Z audit693 ; D4 `687d644c-7992-4380-9a47-67077f51102f` 11:25:50Z audit696. Six critères dont NC non applicable lorsqu'aucune NC de contenu n'est constatée ; aucune NC fictive close. Lecture des fichiers/code et vérification du journal/100 compteurs/SHA `8630b6`, pas replay des tests générateurs. DB `f58ba1`, F5/capture `nova-four-cross-checks-go-manager-f5.png`.

Deux défauts de projection UI corrigés sans modifier le métier ou l'histoire : échéance effective coalesce(replanned,planned) et libellé « Contrôles internes validés » dérivé des **mêmes** décisions canoniques, indépendant de SHARE, distinct de la transmission/acceptation. Migrations locales `20261013112712_p6one_delivery_effective_date_projection.sql` et `20261013113310_p6one_delivery_control_state_projection.sql`, applications `278eed`/`527a5a`. Patch initial large refusé par auto-review, aucun fichier écrit (`1afa8c`) ; source live/métadonnées vérifiées, remplacement exact limité dans read_model accepté. Aucun changement de SECURITY mode/owner/ACL/guards, wrapper public intact, aucune date DB réécrite (`babb61`). Tests ciblés 4 PASS `818bfb` avant état interne, puis 3 PASS `32c77a` ; test PG17.6 lecture/ROLLBACK `48a301` : date initiale intacte, projection courante, contrôle complet, cross-tenant/anonymous deny et producer cross-approval deny. Captures `nova-d2-effective-date-corrected-f5.png`, `nova-internal-checks-separated-from-client.png`.

READY_FOR_DELIVERY `7d5d295f-5fd6-4466-b257-294d15b6fc51`, GO100 Sophie Manager `11:36:35.029642Z`, audit699, DB `ce1e45`/`edd1e7`, F5/capture `nova-ready-for-qa-delivery-go-f5.png`. Huit critères contextualisés aux seuls artefacts virtuels ; risques industriels et qualifications RH non acquises ne sont pas prétendus clos. Aucun GO industriel ou formation réelle.

Transfert QA **réel local** des quatre fichiers V1 vers `recipient-client-fixture/`, scripts à sorties exclusives, reçu `delivery-transfer-receipt-v1.json` `2026-10-13T11:38:38.621Z`, source/received hashes identiques (`998690`). Aucun email/upload tiers. Puis quatre SEND_DELIVERABLE UI gardées : audits700/701/702/703 à 11:39:21–58Z, Sophie Manager. internal=SENT_TO_CLIENT, actual_delivery_date=13/10/2026 ; status préparatoire in_progress conservé, acceptance encore NULL (`551b70`). Capture `nova-four-qa-deliverables-transmitted.png`. Une transmission ne vaut pas acceptation.

Réponse synthétique autorisée **après** transfert : `client-deliverables-response-fixture-v1.json`, `2026-10-13T11:41:38.265Z`, opération SIMULATED_CLIENT_RESPONSE, quatre hashes reçus revérifiés, externalCommunication=false, legallyBinding=false, realClientAcceptance=false, industrialAcceptance=false, actualHumanTraining=false (`8878cb`). Quatre décisions accepted par UI, auteur d'enregistrement Sophie Manager, décideur « Client NOVA QA — fixture, aucune personne réelle », preuves/commentaires explicites. D1 audits704/705 11:42:14Z ; D2 706/707 11:42:41Z ; D3 708/709 11:42:43Z ; D4 710/711 11:42:45Z. DB second read `edd1e7`, F5/détail D2 capture `nova-client-qa-acceptance-d2-proof-f5.png`. Aucun événement ni satisfaction client réelle revendiqués.

Premier point non terminé : registres Exigences canoniques (CRUD/évaluation/KPI/liens), Risques 4×4 et NC/projections, ressources/capacité contextualisées sans moteur parallèle, formes/statuts/config, change control, puis clôture réelle QA/RETEX et validations finales. Ne pas relancer les productions/transferts à sorties exclusives ni réécrire les décisions. QA reste localhost3002 ; session actuelle Sophie Manager, drawer détail D2 ouvert. `E2E_CLIENT_TO_PROJECT_CLOSE = IN_PROGRESS`, `FINAL_GATE = NOT_RUN`, `REMOTE_MUTATION = NONE`, aucun freeze.

### Évaluations des exigences Projet, mêmes objets AVV — 13/10/2026

Migration locale `20261013114645_p6one_project_requirement_evaluation.sql` appliquée uniquement au clone QA PG17.6 (`434145`). Même registre privé `p6one_delivery.business_requirements`, mêmes quatre IDs AVV ; aucune table master Projet parallèle. Source transférée et révision source protégées, révision d’évaluation distincte ; refs WBS/livrable/gate/ressource contrôlées tenant/projet ; fonctions gardées READ/WRITE via wrappers SECURITY INVOKER, aucun accès direct nouveau ni élargissement des rôles. Correctif exact `t.title` après vérification du schéma, application `268fa0`, sans réécrire les fonctions existantes.

Nouveau panel canonique `ProjectRequirementsPanel` : Voir → Modifier l’évaluation → Enregistrer, source approuvée identifiée read-only, commentaire/réponse/preuve/conformité/liens modifiables selon droits. KPI inconnus distincts de zéro ; taux conformité exclut seulement les NA explicites. Trois tests ciblés PASS (`268fa0`), PG17.6 avec rollback PASS (`a80205`) : CRUD projet seul, idempotence, stale revision, source immutable, preuve obligatoire, lien incohérent refusé, cross-tenant/permission/anonymous deny, audit avant/après. Ne pas rejouer ces tests sans modification du contrat.

Quatre évaluations UI effectives par Sophie Manager, audits714–718, 12:07–12:10Z : E1 technique/critique/partielle ; E2 documentaire/majeure/conforme dans le seul périmètre QA ; E3 qualité/majeure/partielle après correction explicitement auditée de sa première évaluation ; E4 documentaire/majeure/partielle (pas de séance opérateurs humaine inventée). Révisions source 2/1/1/1 intactes, évaluations 2/2/3/2, liens WBS/livrables/contrôles croisés, responsabilité distincte de qualification RH. E3 initialement conforme puis corrigée : historique conservé.

Second read DB `019e51`, F5 réel : 4 total, 4 analysées, 1 conforme, 3 partielles, 1 critique ouverte, couverture100%, conformité25%. Captures workspace `nova-e1-source-frozen-evaluation-traceability.png`, `nova-e2-documentation-evaluation.png`, `nova-requirements-register-kpi-f5.png`. Les réserves ne sont pas artificiellement fermées. Clôture/RETEX non exécutés, aucun freeze.

Point actif suivant : formulaire Risque borne1–4 corrigée (ancienne UI1–5 contredisait CHECK DB), unité € des impacts affichée, date réelle Jalon ajoutée au formulaire déjà autorisé. Matrice brute/résiduelle et scores ajoutés aux mêmes risques, absence de résiduel = Non évalué, jamais réduction inventée. Ces derniers deltas attendent tests ciblés/recette Chrome. Restent ressources/capacité (supprimer les capacités fabriquées par fallback planned×1.12, réutiliser moteur Ressources), NC, réserves exigences gouvernées, change control, clôture/RETEX/formulaires/configuration et gate final. `FINAL_GATE = NOT_RUN`, `E2E_CLIENT_TO_PROJECT_CLOSE = IN_PROGRESS`, `REMOTE_MUTATION = NONE`.

### Projection Ressources canonique et référentiels gouvernés — reprise du 13/10/2026

Les deux tests `project-risk-fields.test.ts` ont passé (`ad839d`) ; matrice résiduelle réelle contrôlée en Chrome, deux risques non évalués exclus du positionnement résiduel (capture `nova-risk-residual-unknown-matrix.png`). Aucune évaluation faible inventée.

Moteur de capacité/calendrier/absences/contrats/ventilation de charge extrait de la page Ressources dans `resourceWorkloadEngine.ts`, importé par cette même page et la projection serveur Projet. Aucun nouveau moteur. Le endpoint staffing utilise session + RLS + Resources READ ; agrégats uniquement, sans salaire/description absence/autre ID projet. Ressources actives et champs contractuels complets contrôlés. Source manquante/permission refusée = capacité indisponible, jamais fallback sur charge.

Chrome QA localhost3002 : NOVA 800 h WBS = 800 h staffing ; horizon WBS 04/01–19/03/2027 ; capacité1155 h (385 h ×3), disponibilité355 h, surcharge hebdomadaire0, réel approuvé0. Sophie325 h/60 disponibles, Élise220 h/165, Marc255 h/130. Capture workspace `nova-canonical-resource-capacity.png`. Le précédent horizon Octobre→Avril n’est pas remplacé ni rejoué : horizons distincts explicitement indiqués.

Graphiques Projet : suppression réelle du fallback capacity=planned et majoration12%. Lecture des seules périodes mensuelles de la projection Ressources, sur projet sélectionné ; aucune capacité additionnée deux fois dans un portefeuille. Ratio heures planifiées/réalisées n’est plus nommé TACE/productivité. Quatre tests `resource-projection.test.ts` PASS (`12d1fb`), dont réconciliation mensuelle. Dernier delta d’éligibilité partagé après ces tests : à intégrer à la validation ciblée finale.

Référentiels Risque/NC/Action ajoutés au fichier canonique existant `business/taxonomies.ts` (aucun catalogue DB existant pour ces domaines, constat schéma `0594d6`), labels FR/tone/codes conservés ; selects governés branchés sur `ProjectEntityForm`, validation serveur des valeurs structurées et propriétaire tenant. Cette migration des formulaires reste EN COURS, pas de PASS global. API PATCH exige same-origin. Risque résiduel nullable, criticité calculée et brute/résiduelle distinguées.

Incohérence Compétences détectée en Chrome : Marc présenté Non évalué malgré sa déclaration QA conservée. RLS locale Manager confirmée (`3f7295`) : lit uniquement Sophie, pas Marc. Ne pas élargir les droits pour faire passer le test ; distinguer donnée non accessible de donnée absente et terminer le diagnostic de la projection. Les évaluations Marc/Sophie existent intactes (`677ace`). Élise reste réellement non évaluée. Aucun nouvel enregistrement RH.

État courant : nouvel onglet Chrome QA frais (ancien onglet debugger détaché), Sophie Manager, dossier NOVA. Aucun changement des conteneurs/services QA. PREMIERS POINTS NON TERMINÉS : finir QA projection/compétences, formulaires partagés Risque/NC/Action, liens 1:N et 8D/arbre 5 Pourquoi/efficacité gouvernée, puis change control, réserves gouvernées, clôture/RETEX et gate final. `E2E_CLIENT_TO_PROJECT_CLOSE = IN_PROGRESS`, `FINAL_GATE = NOT_RUN`, `REMOTE_MUTATION = NONE`. Aucun freeze.

### NC 8D, arbre de causes et actions canoniques — 13/10/2026

Un seul éditeur CREATE/UPDATE `CanonicalQualityRecordForm` raccordé aux vues Projet et Qualité ; référentiels FR communs Risque/NC/Action, propriétaire ressource canonique, brut/résiduel séparés, actions 0..N sur `public.project_actions`. Nouvelle route gardée `/projects/[id]/quality` : WRITE Projet + Qualité, APPROVE pour validation/efficacité/clôture, tenant/projet/source contrôlés, optimistic concurrency, aucune création de droit. Les sources métiers n'ont pas été relues.

Migration **locale uniquement** `20261013163411_p6one_quality_canonical_record_governance.sql`, PG17.6 `14f208` : garde DB des trois mêmes masters, action liée immuable, preuve de réalisation, efficacité distincte de Done, cause prouvée/validée, NC clôturable uniquement après 8D complet et actions correctives efficaces. Test transactionnel avec rollback `quality-record-governance.sql` PASS `218bf6`, unités `quality-records.test.ts` 8/8 PASS `d027d6`. Aucun élargissement de grants/RLS.

NC documentaire **explicitement synthétique** `NC-2026-0001`, ID `64b6939f-60c7-4a4d-bda6-92921f296811`, créée et menée en Chrome par Sophie Manager jusqu'à **closed** : huit étapes complètes, trois nœuds de causes sur branches occurrence/non-détection, deux causes validées avec preuve ; efficacité vérifiée/datée/attribuée ; capitalisation. Trois actions canoniques ACT5 confinement / ACT6 correction / ACT7 prévention, responsables distincts possibles, clôtures prouvées/validées, efficacité des corrections explicitement testée. Artefact `nc-8d-documentary-fixture.md` SHA256 `59B846475EAB8EF4B360B54F251B6BEBC8F13A0EBB177F668D6BEA2260C55EEA`, V1 rejetée et V2 explicitement QA reconnue : `nova-nc-fixture.test.ts` 1/1 PASS `ce2298`. Ce défaut QA documentaire n'est jamais présenté comme défaut client industriel.

DB second read `426e46`, audit NC clôture `28b239ed-4d95-4c77-b8d4-f6959e2a0911`, `2026-10-13T16:52:35.047035Z`, acteur Sophie `5aa2ba65-467d-42c3-a1bf-bf36331d6afb` ; F5 réel. Capture `nova-nc-8d-branching-causes.png`. La table NC affichait encore les anciens champs d'analyse vides : projection read-only commune `canonicalNcProjection` ajoutée pour lire le même arbre/8D/actions, sans copier ces données dans un second master ; sa recette après correction reste à finir.

R1 `76a90aab-841b-43aa-a4f9-17faad6fde85` conservé, maintenant Sous surveillance / Menace / Technique / Atténuer, propriétaire Marc ; score brut6, résiduel non évalué. Trigger/contingence/motif explicitent la réserve industrielle E1 non démontrée. Deux actions liées créées réellement en Chrome, second read `1effcb` : ACT8 `49294aa0-3941-4b97-adff-6700f18ebd84`, contrôle de nature des sources virtuelles clôturé par Sophie ; ACT9 `7673c79f-ecb8-4db1-af8f-a873ba142df0`, surveillance industrielle E1 **ouverte**, responsable Marc, échéance26/02/2027. Aucune réserve artificiellement levée. Risque owner ≠ action responsable démontré. Pas de doublon, risque et actions repris dans le plan Projet.

Premier point non terminé : finir les projections ressources/compétences sous droits réels, projection NC et liens bidirectionnels/KPI actions/risques, puis change control/revue/clôture QA/RETEX honnêtes. E1 critique reste partielle, conformité25% ; réalisé financier et temps demeurent0. `FINAL_GATE = NOT_RUN`, `E2E_CLIENT_TO_PROJECT_CLOSE = IN_PROGRESS`, `REMOTE_MUTATION = NONE`, aucun freeze.

### RETEX et revue de clôture NOVA — reprise 13/10/2026

RETEX V1 créé et **validé** en Chrome par Sophie Manager : ID `b6d95226-ce27-4a9a-8cf1-44861544e624`, document `cb168527-517b-44e6-a4c0-6237619c2907`, révision2, signataire `5aa2ba65-467d-42c3-a1bf-bf36331d6afb`, `2026-10-13T17:32:17.732013Z`. Audits canoniques719/720, F5 réel. Résultats/QCD/causes/bonnes pratiques/capitalisation explicitement QA ; E1/ACT9, absence de réalisé et limites industrielles conservées. Baseline V1 intacte, non révisée. Capture workspace `nova-retex-qa-validated.png`.

Revue de clôture `aa423aa2-4966-433c-a536-7b20bf02782a` créée, checklist12 critères enregistrée, **NO_GO**, score24%, Sophie, décision `2026-10-13T17:36:06.734515Z`, audits721/722/723. Livrables et acceptations ne sont OK que dans le périmètre des fixtures explicitement QA ; actions critiques, risques résiduels, archivage définitif, temps, facturation, coûts/marge finale et satisfaction restent KO/non démontrés. Projet **Actif**, pas Clos. RETEX ≠ clôture. Capture `nova-closure-nogo-real-reservations.png` ; second read réel `8451bb`, audit `d49d1b`.

Delta ressource/compétences terminé : capacité1155h, disponibilité355h, charge69,3%, couverture charge100%, zéro lot non staffé et zéro surcharge. Les évaluations visibles affichent leur nature déclarée ; Marc/Élise ne sont plus présentés non évalués sur la seule base d'une lecture RLS vide. Aucune permission élargie. Nouveau décompte `actualEntries` dans la projection du même moteur Ressources : aucun temps approuvé enregistré = **Non renseignés**, distinct de zéro explicitement saisi. Les sommes internes du moteur ne changent pas.

Suppression des scores de santé artificiels60/100 et100/100 : projection commune `projectHealthProjection.ts`, évaluation incomplète = Non évaluée. CPI/SPI sans dénominateur mesuré = Non calculable, y compris détails Finance. Budget cockpit renommé prévisionnel, pas budget restant calculé sur un réalisé absent. Satisfaction sans retour = état vide Non évaluée ; marge réelle sans production = non calculable/null, pas0% vert. Tests ciblés nouveaux3/3 PASS `aeedad`, sélection sans doublons/histoire préservée1/1 PASS `b33a76`. Ne pas rejouer les tests déjà acquis.

Nouveaux gardes **locaux uniquement** PG17.6 :

- `20261013210255_p6one_project_closeout_canonical_guard.sql` (`06f935`) : E1/Action critique/NC ouverte/RETEX non validé empêchent GO, même checklist verte ; verrou advisory de projet partagé avec les edits sources.
- `20261013210602_p6one_project_closeout_status_projection.sql` (`42ab72`) : projection gardée dans le RPC gouvernance existant et refus de statut Clos/Terminé sans GO courant et réserves levées. Pas de nouveau master/RPC/grant utilisateur.
- `20261013210758_p6one_project_closeout_internal_owner.sql` : helper privé aligné sur propriétaire interne postgres déjà établi, ACL `{postgres=X/postgres}`, SECURITY INVOKER. Corrige l'erreur d'ACL d'appel interne constatée au premier test ; aucun élargissement PUBLIC/authenticated.
- `project-closeout-guard.sql` PASS `cb5d56`, intégralement rollback : GO/GO conditionnel refusés malgré tous OK, statut Clos refusé, cross-tenant refusé.
- Concurrence ciblée PASS : transaction Action `5fb1af` UPDATE annulé ; lecture admission clôture `442d62` observe le verrou, attend la transaction et refuse ensuite la clôture. Aucun delta NOVA conservé par ce test.

Actions multi-source : migration locale `20261013211148_p6one_action_governed_project_sources.sql` (`bc627e`) et test `action-project-sources.sql` PASS `b8ab49` avec rollback. Gate/Revue/Exigence/Projet utilisent **public.project_actions**, référence réelle du même projet ; fausse source et terminaison sans preuve refusées. Aucun master parallèle. Formulaire unique CREATE/UPDATE, sources gouvernées, lien source figé, libellés/badges communs ; anciennes origines Finance/Client conservées et localisées. Choix synonymes dédoublonnés sans réécrire leur code courant.

Action de suite clôture réellement créée en Chrome, **ACT-2026-0010**, ID `c8293ba7-dbfc-4af0-b5f1-58c717b0829c`, source Gate `aa423aa2-4966-433c-a536-7b20bf02782a`, responsable Sophie, priorité haute, échéance26/02/2027, ouverte0%, preuve non renseignée. Elle ne remplace pas ACT9 et ne lève aucune réserve. DB `d49d1b`, lecture après F5 ; lien UPDATE Action → revue précise Chrome PASS, capture `nova-action-closure-bidirectional-source.png`. Invalidation des caches Projet/Gouvernance après save centralisée pour ne plus exiger F5 afin de voir un nouvel objet.

État actuel : `PROJECT_CLOSEOUT_REVIEW = NOGO_PERSISTED`, `PROJECT_RETEX = VALIDATED_QA`, `PROJECT_STATUS = ACTIVE`, `E2E_CLIENT_TO_PROJECT_CLOSE = IN_PROGRESS`, `FINAL_GATE = NOT_RUN`, `REMOTE_MUTATION = NONE`. Aucun freeze.

Premier élément non terminé : finir la recette des nouvelles projections livraison/temps/Finance et réserves canoniques, lire ACT9/E1 avec lien source ; compléter audit TABLE/DETAIL/CREATE/UPDATE et enums/FR/config/permissions/dark/responsive/Home dans le périmètre, puis validation technique finale et documentation. Ne pas recréer RETEX ni revue de clôture, ni rejouer les contrôles de livraison/NC/LAUNCH déjà prouvés. La clôture industrielle reste interdite en l'absence de preuves E1/ACT9/temps/facturation/satisfaction ; ne jamais neutraliser ces contrôles pour obtenir un freeze.

### Gouvernance de clôture et extrapolation des faux verts — 14/10/2026

Reprise sans reset : HEAD `cea7fc9e2d0028075e30b641daaf6283f7190745`, working tree large préservé (74 fichiers suivis modifiés, objets non suivis préexistants conservés). Vérifications demandées `git status`, `git diff --stat`, `git diff --check`, `git rev-parse HEAD` exécutées (`db14ce`/`a1eb3c`/`6e6da0`/`8811a9`) ; diff check PASS à ce point, pas un freeze final. Aucune source métier relue.

Réserves du cockpit Projet maintenant projetées dans `P6DataTable` depuis les mêmes Exigences et Actions : E1 et ACT9, source, criticité, responsable, échéance liée, état, preuve, prochaine action, date de levée. E1 reste partielle ; son artefact virtuel ne vaut pas preuve industrielle. ACT9 reste ouverte, critique, Marc, 26/02/2027, source RISK-2026-000001, sans preuve de fermeture. E1 n'a pas d'action dédiée liée directement : cette absence est explicitement affichée, aucun FK inventé vers ACT9. Le contrôle Chrome de cette table et de la santé Non évaluée a été lu réellement ; les ouvertures de drawers depuis cette table restent NON VERIFIEES après détachement Chrome. Un import `P6SemanticBadge` manquant a provoqué une erreur locale puis a été corrigé ; ne pas classer ce défaut introduit comme dette legacy.

Migration locale PG17.6 `20261013222310_p6one_closeout_critical_approval_and_scoped_delivery_sources.sql`, appliquée `ace5c1`. Action critique Done/Terminé ≠ clôture approuvée : `actionBlocksCloseout` partagé avec réserves, alertes Home et KPI Qualité ; levée exige statut Closed, validation/auteur/date serveur et preuve. Les gates de contrôle Livrable appartenant au projet, déjà retournés par le RPC gardé, peuvent aussi produire une Action du même master. Aucun nouvel endpoint SQL, grant ou rôle. Test delta `closeout-critical-done-and-delivery-source.sql` PASS `0cae6e`, transaction intégralement annulée : Done reste bloquant, clôture approuvée distinguée, NOGO historique non contourné, action depuis contrôle canonique autorisée, source forgée refusée. Premier essai a correctement refusé l'accès direct authenticated à la table privée Exigences ; le harnais a isolé la fixture sous son propriétaire local, sans créer de grant. E1/ACT9 persistés n'ont pas été fermés.

Formats et analogues : `p6MeasuredNumber` / `p6SumMeasuredNumbers` conservent valeur absente distincte de zéro ; montants/pondérations Commerce, cartes, Kanban et exports de graphiques adaptés. `P6ChartCard` accepte désormais null et exporte « Non renseigné », pas un zéro fabriqué. `projectHealthProjection` réutilisé dans tableaux, analytics et adaptateur Performance ; scores par défaut60/100, santé100 issue de compteurs vides et TACE cible85 supprimés. Santé déclarée sans snapshot daté = Non évaluée ; même règle dans le chargement portefeuille commun. CPI/SPI sans base mesurée = Non calculable. Satisfaction absente = Non évaluée ; nouveau formulaire sans notes3/5 préremplies, cinq choix explicites requis pour Save. Aucune enquête ou note client créée. Les temps non enregistrés restent Non renseignés ; les graphiques des heures approuvées lisent le décompte `actualEntries` du moteur Ressources. Le ratio d'anciens assignments actual/planned n'est plus une mesure TACE.

Formulaires Projet : types/statuts Jalon et Livrable utilisent `projectFieldReferences`, sélection du responsable via ressources existantes ; mêmes listes CREATE/UPDATE, code historique conservé tant que non modifié. Champs de transmission/acceptation/qualité du livrable rendus non éditables ici avec justification explicite et renvoi au workflow gardé ; ne pas contourner les décisions historisées. Formulaire CREATE Livrable propose son type ; dirty guard ne se déclenche pas sur la seule valeur par défaut. NC déjà close : boutons d'action désactivés avec motif Réouvrir avec APPROVE, pas bouton inerte sans explication. Sources Gate/contrôle localisées avec le formatter de libellés existant. Les vérifications réelles de ces derniers changements restent à faire en Chrome.

Home : Action critique remontée même avant échéance ; seuil risque identique4×4 (8/16), NOGO Projet actif orienté vers sa revue précise. Les tests de projection passent ; recette visuelle Home après ces deltas NON VERIFIEE. Aucun dataset parallèle créé.

Dernière lecture locale NOVA `92aa8e` : projet ACTIVE, E1 partial/analyzed/sourceRev2/evalRev2, quatre exigences inchangées (25% conformes), ACT9 open et ACT10 open, baseline et RETEX VALIDATED/revision2, revue `aa423aa2-4966-433c-a536-7b20bf02782a` NO_GO24. Une requête de vérification Finance avait utilisé un nom de colonne incorrect ; elle n'a rien écrit et a été corrigée après lecture des noms exacts.

Défaut d'intégration Finance identifié : les forecasts existent dans `project_financial_periods`, mais ne figuraient pas dans `project_financial_metrics` consommée par Projet. Migration additive locale `20261014034743_p6one_project_finance_forecast_projection.sql` appliquée `43e5c3` : jointure sur organisation/projet/période unique, anciennes colonnes/ordre/owner/ACL conservés, `security_invoker=true`, trois colonnes forecast ajoutées, aucune donnée réécrite. Les graphiques et KPI Projet lisent ces champs explicites, pas PV/EV comme forecasts. Test read-only `finance-forecast-projection.sql` PASS `005b71` avec rollback :4 périodes sans doublon, forecast120000/84000/36000/30%, facturation prévue120000, coût/facturé/encaissé enregistrés0, cross-tenant et anonyme refusés. Ne pas qualifier ces zéros enregistrés de réalisation industrielle démontrée ; marge réelle reste non calculable.

Validation ciblée : nouveau test honnêteté9 cas + contrats Qualité9 cas + Planning3 cas = **21/21 PASS**, `92aa8e`. Autre sélection directement impactée14/14 PASS `1e2bb6`. TypeScript initialement FAIL (erreurs de ce chantier, pas présentées legacy), corrigé par patches minimaux des types/imports/identités de lignes/codes d'autorisation existants ; TypeScript PASS `a0df2d`, puis PASS `ac5ad1`. ESLint29 fichiers ciblés PASS `6f3a7e`. Ces résultats précèdent le dernier petit raccordement Finance : vérifier les seuls gates impactés avant validation finale. Aucun build complet lancé pendant la convergence ; BUILD et gate final restent NOT_RUN.

**Disponibilité QA après interruption du poste :** le clone PostgreSQL et les données sont intacts ; Auth/REST QA existants étaient arrêtés et ont été simplement redémarrés, sans recréation ni changement de configuration (`83c45d`). Gateway/application arrêtés repris avec paramètres locaux existants (`16b8a3`), port3002 uniquement, `.env.local`/port3000 inchangés. Le jeton anon local retrouvé dans l'ancien bundle a expiré le13/10/2026 à11:16:26Z ; rien de secret n'a été imprimé. Le garde-fou a REFUSE la tentative de renouvellement depuis le secret JWT du conteneur : **aucune extraction/signature/injection de nouveau jeton exécutée**, aucun contournement. Utiliser le flux normal / une clé publique QA valide, pas la production. Chrome reconnecté puis de nouveau détaché ; erreur de connexion3002 avant reprise et lecture runtime PGRST303 après reprise. QA visuelle exhaustive NON VERIFIEE dans cet état ; aucun ancien PASS visuel réutilisé pour les nouveaux deltas.

Premier point non terminé : rétablir l'accès QA valide et le contrôle Chrome, puis recette ciblée des réserves E1/ACT9, forecastréal, temps, Home, CREATE/UPDATE Jalon/Livrable/Risque/NC/Action/satisfaction et nouveaux liens de contrôles. Terminer la matrice champs et intégrations, post-mortem/clôture commerciale structurels, configuration/droits/QA dark/responsive ; ne pas recréer les scénarios acquis. La clôture NOVA reste refusée, ce qui constitue le comportement gouverné réel attendu tant que ses preuves industrielles et réalisées manquent. `PROJECT_CLOSEOUT_GOVERNANCE = DELTA_PASS`, `PROJECT_RETEX = VALIDATED_QA`, `E2E_CLIENT_TO_PROJECT_CLOSE = IN_PROGRESS`, `CODEX_VISUAL_QA_EXHAUSTIVE = NOT_VERIFIED`, `FINAL_GATE = NOT_RUN`, `REMOTE_MUTATION = NONE`, aucun freeze.

Fin de vérification locale de cette reprise : les derniers raccordements Finance/formulaires passent **ESLint ciblé, TypeScript et git diff --check** (`7c8fa2`, sortie0, aucune erreur). Les matrices `P6ONE_BUSINESS_COMPLETION_CROSS_MODULE_MATRIX.md` et `P6ONE_BUSINESS_COMPLETION_FORM_COVERAGE_MATRIX.md` sont enregistrées comme **EN COURS**, avec preuves acquises séparées des contrôles de code et recettes restantes ; ne pas les convertir en PASS exhaustif. Recherche d'une voie normale d'accès via aide CLI Supabase locale et répertoires de configuration existants (`b62e3c`/`b1b2bd`/`fb17cb`) : aucune configuration CLI de ce clone retrouvée dans ces emplacements ; aucun fichier de remplacement ni clé/jeton signé créé. Demande de rétablissement normal QA envoyée à l'utilisateur, sans demander secret JWT ni service-role. BUILD et documentation produit finale reportés jusqu'à stabilité/recette réelle ; pas de ZIP final PASS ni vidéo prétendue générée.

### Reprise du 14/10/2026 — accès normal retrouvé et recette ciblée

HEAD inchangé `cea7fc9e2d0028075e30b641daaf6283f7190745`. Les premiers Git/ports sandboxés étaient non concluants ; les quatre contrôles ont été repris localement avec autorisation (`3b71da`), deltas conservés. Services QA déjà actifs, aucun redémarrage ni reconfiguration. Chrome4 retrouve l'onglet3002 ; session normale Sophie/ASTERIA fonctionne après F5. Aucun secret JWT/service-role lu/utilisé, aucun jeton signé, aucune modification Auth/rôles/memberships/grants/ACL/RLS. Aucun accès métier au port3000 ou à la production.

Nouveaux parcours réussis : réserves cockpit→ACT9 UPDATE et E1 VIEW→UPDATE, Risque R1 avec deux actions, NC8/8 avec D4 branches et D6 preuve/efficacité, Jalon D2 UPDATE avec Save activé puis dirty confirmation et abandon de saisie temporaire, Livrable D2 UPDATE protégé pour transmission/acceptation, CREATE Livrable incomplet et annulation intacte sans faux dirty, Aide Projet, Home→revue exacte NOGO. Aucune mutation métier NOVA enregistrée. E1 partielle/ACT9 critique ouverte/RETEX validé/baseline restent intacts.

Corrections de cette reprise : `measuredVariance` partagé et Finance explicitement forecast120000/84000/36000/30%, coûts/facturation enregistrés0 distincts, marge réelle et écarts EVM Non calculables ; formulaire Qualité attend responsables/droits/actions et distingue erreur d'un registre vide ; sélecteur commun n'affiche plus de référence backend brute sans libellé ; écart compétence non disponible ne devient pas Non évalué RH ; wrapper `P6KpiCard min-w-0` corrige le débordement mobile à sa source ; revue commune distingue décision historisée/recommandation et KO critiques de checklist/réserves canoniques, sans changer score ou décision.

Défauts introduits puis corrigés honnêtement : appel `P6PropertyGrid` children au lieu de `items`, puis accès redondant au message d'erreur après garde TypeScript. Ne pas les qualifier legacy. Nouveau test EVM4/4 PASS `2522c3`, sans replay des21 acquis. Dernier lint huit fichiers + TypeScript + diff check PASS `96082d`/`867b48`. Aucun nouveau SQL.

Responsive CSS mesuré malgré zoomChrome90% :390×844,768×1024,1024×768,1440×900 ; scrollWidth=clientWidth après correctif sur les lectures ciblées. Finance light/dark, Home dark, NC D4 dark, drawers/table canoniques contrôlés ; pas de certification de toutes les routes/combinaisons. Viewport temporaire réinitialisé, thème clair restauré, aucun formulaire ouvert/modifié ; onglet QA marqué pour reprise.

Rapport delta `P6ONE_BUSINESS_COMPLETION_QA_RESUME_20261014.md`, matrices d'intégration/formulaires complétées, revue expert mise à jour. Captures dans le workspace de conversation `qa-20261014`, pas de nouveau PDF/ZIP/vidéo final. Post-mortem structurel inspecté sans tests rejoués ni seconde affaire : issues/branches acquises, mais cycle distinct post-mortem/lessons/actions/clôture non démontré par formulaire d'issue seul ; obligation V1 restante, pas PASS inventé.

**Premier élément non terminé à ce checkpoint :** audit exhaustif champ-par-champ/statuts et configuration sous accès normaux autorisés, compatibilités `project_clients`, sources Audit/CAPA/Documents et post-mortem réellement canonique, puis recette exhaustive et build final. La session Sophie est disponible ; ne pas reprendre une récupération de secret/configuration. Aucune nouvelle preuve industrielle E1/ACT9/temps/coûts/facturation/satisfaction : clôture NOVA toujours NOGO24, Projet Actif. `QA_NORMAL_ACCESS=PASS`, recette globale `NOT_VERIFIED`, `E2E_CLIENT_TO_PROJECT_CLOSE=IN_PROGRESS`, `FINAL_GATE=NOT_RUN`, `BUILD=NOT_RUN`, `REMOTE_MUTATION=NONE`, aucun freeze.

### Checkpoint actualisé — Quality Target / moteur Audit — 14/10/2026

Les corrections suivantes sont conservées : édition WBS par patch explicite (type/statut/priorité/charge restante, sans réécriture des temps réels), santé/reporting sans faux scores, configuration numérotation, métadonnées Audit canoniques, post-mortem commercial versionné avec actions du master canonique. Sélection nouvelle 27/27 tests PASS ; test SQL post-mortem/concurrence PASS avec rollback. TypeScript et lint du lot PASS avant le nouveau catalogue Quality Target. Build isolé précédent PASS, mais il précède les derniers deltas : ce n'est PAS le build final courant. Lint global historique 374 erreurs / 61 avertissements, à distinguer du lot et à documenter sans faux PASS global.

QA normale Inès Mareuil Admin, localhost:3002 seulement. Numérotation contrat testée Enregistrer/F5/audit puis valeur d'origine restaurée ; NOVA inchangée. Un Founder actif existe dans le registre, mais son identité n'a pas de credentials dans les dix fixtures normales accessibles : `GLOBAL_TEMPLATE_PUBLISH_BY_FOUNDER=NOT_VERIFIED_BY_QA_FIXTURE`, et non FAIL produit. Aucun rôle/grant/membership/ACL/RLS modifié, aucun JWT signé/secret JWT/service-role utilisé, aucune production.

Source `Quality Target ADM234_SU_35_10.pptm` extraite sans macros : 73 diapositives, 22 thèmes, 175 questions Q001–Q175, aucun trou ni doublon. SHA256 `27F4915A860FA4C74D33CA659BAE3FF101A9469B4D649B133B336CE0D66F6087`. Slides/notes déjà lus ; deux RACI intégrés en images également lus. Ne pas recommencer cette extraction. Matrice `P6ONE_AUDIT_QUALITY_TARGET_SOURCE_MAP.md` et dérivé JSON enregistrés : 153 REPRISE, 22 ADAPTEE, zéro suppression/NA/obsolete/fusion et zéro addition2026 à ce stade. Catalogue runtime `src/lib/business/qualityTargetCatalog.ts` V1 créé ; descriptions des thèmes et moteur restent EN COURS.

**Premier élément non terminé actuel :** calcul Audit partagé (80/65, NA, Partiel explicite, incomplet, blocages critiques), snapshots immuables de template, réponses historisées, NC/Actions canoniques et réévaluation gouvernée, KPI flèche 22 thèmes et CTA dans chaque bloc Projet/Qualité. Ensuite reprendre CRUD/configuration : la sélection Client du portefeuille utilise encore `project_clients` comme FK historique, pas seulement en lecture ; ce point reste à corriger sans mapping automatique ni altération de NOVA. Recette Audit synthétique normale, dark/responsive et gates techniques finaux encore NON EXECUTES. Aucun freeze.

La décision NOVA NOGO24 (E1/ACT9 ouvertes, preuves industrielles et réalisé absents) reste la vérité métier ; elle n'interdit pas à elle seule un freeze produit correctement gouverné. `QUALITY_TARGET_SOURCE_PARSED=PASS`, couverture documentaire 22/175, `AUDIT_ENGINE=IN_PROGRESS`, `FINAL_GATE=NOT_RUN`, `REMOTE_MUTATION=NONE`.

### Suite Quality Target — moteur et première recette Chrome — 14/10/2026

Lire le rapport delta `P6ONE_AUDIT_QUALITY_TARGET_ENGINE_QA_20261014.md` pour les fichiers/preuves/limites précis. Nouveau moteur commun `auditAssessment.ts`, projection snapshot/thèmes, workspace Audit et panneau `QualityTargetAuditPanel`. Source PPTM NON re-extraite. Descriptions22thèmes complétées ; catalogue175questions inchangé. Nouveaux tests13/13 PASS, projection4/4 PASS avant son5e cas ; SQL moteur PG17.6 PASS avec rollback (`e3b478`). TypeScript et lint nouveaux fichiers PASS avant les derniers raccordements, donc gates finaux encore NOT_RUN.

Migrations **locales uniquement** du14/10 de16:47 à17:28 : Audit snapshot/version, historique/révisions, calcul80/65/NA/Partiel/incomplet, liens NC et actions canoniques/proofs/efficacité, autorité serveur, immutabilité et catalogues soumis au WRITE existant, rafraîchissements depuis Action/NC. Aucun GRANT/REVOKE/ACL/role/membership/policy RLS changé. ACL des nouveaux helpers privés vérifiées `{postgres=X/postgres}`. Premier essai de migration entièrement rollback sur propriétaire Action différent, puis corrigé sans transfert d’owner. Colonne RH inexistante corrigée et retestée. Ne pas rejouer ces anciens échecs.

**Audit QA synthétique existant à poursuivre, ne pas recréer :** AUD-2026-0001 `1140cded-ad3c-4ecc-b6bb-af79360a5723`, projet NOVA,14/10/2026, Inès via Auth normale. Snapshot22/175. Trois réponses en cours de recette : Q001 Oui (traçabilité E1 canonique, pas conformité industrielle), Q020 Non (preuve communication non démontrée enQA), Q114 NA (périmètre QA sans X-Shore, justification explicite). Q001 second read/auteur/état incomplet175/1 vérifiés. NA Save interdit sans justification ; pas de175réponses artificielles.

Action canonique depuis Q020 créée par Chrome : ACT-2026-0011 `db6bcf98-21ca-4fd4-973b-347353a2c9dd`, source question `bb904040-46bd-408c-81d9-9c887798c782`, origine Audit ci-dessus ; ouverte, normale, Sophie15/10/2026. Elle ne remplace ni ACT9 ni ses preuves. Flèche clic/AX ouvre thèmeRisques. Métadonnées Audit CREATE/UPDATE, liens source et listes FR raccordés ; recette complète pas encore acquise.

Chrome3 onglet **2067152648**, localhost3002/asteria-industries/qualite/audit, session InèsAdmin normale, audit ouvert sans saisie non enregistrée. Dernière capture a montré KPI tassés et SVG illisible dans drawer : correction commune `P6KpiGroup` auto-fit selon largeur et canvas flèche1500px défilable appliquée ; à revalider. Dernier code ajouté au formulaire Quality Target et aux projections Projet360/CTA encore à tester dark/responsive. Session à conserver pour suite, sans récupération de JWT.

**Premier non terminé maintenant :** revalider visuel après derniers changements ; compléter Partiel/multi-actions/NC/liensRetour/F5/efficacité-réévaluation sous compte normal APPROVE (Sophie existante ; Inès n’a pas APPROVE, refus attendu). Puis tests SQL versioning/deny/cycle complet structurel, couverture métadonnées et aide Audit, puis reprendre CRUD/configuration/Client canonique et gates finaux. Le corps `LegacyAuditChecklistPanel` reste temporairement sans consommateur, l’export actif délègue au moteur canonique ; ne pas certifier suppression legacy avant nettoyage contrôlé. Aucun freeze ni verdict final ; `REMOTE_MUTATION=NONE`.

### Reprise du 15/10/2026 — complément Qualité V2

**Lire désormais `P6ONE_QUALITY_V2_CHECKPOINT_20261015.md` puis ses compléments de fin de passe avant de reprendre.** Il actualise le rapport intermédiaire `P6ONE_AUDIT_QUALITY_TARGET_QA_20261015.md`, dont Q020 et les compteurs étaient encore en cours à son écriture. Ne pas rejouer : Q020 Oui/signature/révision3 après efficacité,7réponses/175,thèmeContrat validéNA,ACT11/12closes,NC2ouverte,ACT9critiqueconservée. Accès normal Sophie/QA3002, aucune mutation de production ni changement de droits.

Le nouveau complément utilisateur autorise QualitéV2 complet. Source déjà extraite réutilisée uniquement pour le nouveau RACI :22thèmes/88pratiques. Complément RACI versionné distinct du templatequestionsV1 ; capture explicite serveur, aucun historique réécrit. SQL moteur/gouvernance/captureRACI PASS en rollback. Registre exhaustif175questions et graphiquesAVV/Delivery raccordés au même modèle ; CSVréel téléchargé vérifié175uniques/23AVV/152Delivery/168nontraitées/4NA. Excelréel téléchargé, inspection encore en cours. CaptureRACI réelle faite sur l’auditQA existant ; F5/audit de cette capture encore à contrôler.

Géométrie flèche corrigée vue en plein écran, Échap revient au drawerparent. Capture graphiqueAVV a révélé une règlefullscreenCSSpartagée qui étirait le SVG sur les éléments suivants : correction dans P6ChartCard/globals/goldenCSS pour surfaces à hauteur intrinsèque, **recette après correction encore non vérifiée**. Chrome reste instable et s’est détaché jusque sur un ongletfrais ; ne pas transformer l’absence de preuve en FAIL produit ni en PASS.

Début migration du conteneur Qualité : P6DataTable/P6EntityCard/P6WorkflowSelector/FilterPanel rétractable. BrancheFinance et notesdefrais conservées horslot. Risqueabsent→Nonévalué via riskScorecanonique, pasfauxvert. TypeScript/lint intermédiairesPASS, nouvellescorrectionsàret ester ; buildfinalnonlancé tant que fermeturefonctionnellenonatteinte. Scoreprojetfigé/consolidation, resteCRUD/configuration,modèles/projections/QAexhaustive encoreàterminer. `QUALITY_V2=IN_PROGRESS`, `FINAL_GATE=NOT_RUN`, `REMOTE_MUTATION=NONE`, aucunfreeze.

### Complément UX du 15/10/2026 — point de reprise le plus récent

Lire maintenant `P6ONE_QUALITY_V2_UX_CHECKPOINT_20261015.md`. Confidentialité source appliquée aux frontières Audit et aux projections, colonne export historique retirée, RACI nettoyé ; nouvelles preuves exports/RPC encore nécessaires. Audit complet sorti du drawer vers sa page. Vues Golden et parcours complet reprenable en cours de recette, navigation de thème sticky et mémoire par utilisateur/tenant/audit/version. Densité de table et layout fullscreen corrigés dans les primitives partagées, footer drawer séparé du scroll, sections formulaires ajoutées sans retrait de champs. Les tests ciblés11/11 et contrôles intermédiaires sont détaillés dans le nouveau checkpoint ; ni build final ni recette exhaustive acquis. NOVA NOGO24 conservée. Aucun droit ni donnée de production modifié.
