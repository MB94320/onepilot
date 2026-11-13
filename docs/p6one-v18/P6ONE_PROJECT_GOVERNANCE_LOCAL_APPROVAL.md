# Gouvernance Projet — autorisation précise du delta local

État : AUTHORIZED_LOCAL_APPLIED. Après présentation du delta exact ci-dessous, le Founder a répondu explicitement « oui ». La migration `supabase/migrations/20261012152918_p6one_project_governance_records.sql` a été remplie puis appliquée une seule fois au clone nommé uniquement. La précédente absence d'application reste décrite historiquement dans le checkpoint ; ce paragraphe décrit le nouvel état réel.

## Cible exclusive

Clone PostgreSQL 17.6 existant `p6one_business_completion_20261012a`, conteneur `supabase_db_p6one-v18-lot0-restore`, application QA `localhost:3002`. Aucune application distante, aucun changement de `localhost:3000`, aucune modification des credentials, memberships, grants métier ou Auth.

## Changement proposé nécessitant confirmation

- Une extension privée `p6one_delivery.project_governance_versions`, rattachée par FK aux objets existants `platform_document_catalog`, `document_versions` et `project_projects`. Pas de nouveau master DOCUMENT, RESOURCE ou ACTION.
- Types KOM, RdL, RETEX ; versions numérotées, brouillon modifiable, validation explicite et nouvelle version après validation ; acteur, date, motif, révision optimiste et audit avant/après.
- Contenu métier comprenant participants existants, OBS, RACI lié aux tâches du même projet, sections de revue et liens aux actions canoniques. Aucun participant ni preuve automatiquement inventé.
- Table privée avec RLS activée et aucun accès direct PUBLIC/anon/authenticated. Les fonctions internes de stockage requièrent SECURITY DEFINER pour accéder à cette table privée, avec search_path fixé et gardes Projet existantes obligatoires.
- Deux RPC publiques SECURITY INVOKER : `p6_project_record_detail` et `p6_project_record_command`. EXECUTE authentifié limité à ces points d'entrée et leurs fonctions privées de délégation. READ / WRITE / APPROVE sont résolus par les gardes canoniques du projet exact ; pas de nouveau droit métier ni bypass.
- Aucune donnée de salaire, de santé ou commentaire RH dans les projections de personnes. Tenant et projet contrôlés pour chaque lien. Requête idempotente et refus de révision périmée.

## Risque et contrôle requis

Une fonction SECURITY DEFINER accède aux données avec les privilèges de son propriétaire. Un défaut de garde pourrait donc exposer ou modifier un dossier non autorisé. L'extension augmente également la surface RPC et impose un contrat de données durable. La revue automatique demande une autorisation explicite pour ces effets exacts, et non une simple poursuite implicite du scénario.

Après autorisation seulement : finaliser le SQL, vérifier le schéma réel, appliquer au clone uniquement, tester les refus cross-tenant/sans droit/anonyme, les références étrangères, l'idempotence, la concurrence, l'immutabilité et l'audit, puis vérifier les vraies actions UI et F5 sur PRJ-2026-000003. Aucun PASS E2E avant ces preuves et la suite du parcours.

Les statuts de gouvernance DRAFT/VALIDATED ne sont pas ajoutés au registre IAM `canonical_status_registry` : ce registre réel expose ACTIVE/PENDING/etc. Le statut d'activité de DOCUMENT_VERSION et le cycle de validation du contenu métier restent distincts.

## Décision attendue

Autoriser ou refuser ce delta précis de données et RPC dans le clone local uniquement. Cette décision ne constitue ni un GO distant ni une activation en production.

`REMOTE_MUTATION = NONE` · `GOVERNANCE_MIGRATION_APPLIED = LOCAL_QA_ONLY`.

## Résultats après autorisation

Assertions PG17.6 en transaction annulée : références canoniques, RLS/ACL effectives, refus anonyme/External/cross-tenant, références étrangères, idempotence, révision optimiste, validation immutable, nouvelle version et audit PASS (`tests/business-completion/project-governance-pg17.sql`, sortie `545711`). Quatre tests de contrat API PASS (`3c8d52`) et lint ciblé PASS (`7d332e`). Aucun rôle/membership/droit métier changé. Aucun re-test de ces assertions nécessaire sans delta pertinent.

KOM V1 réel de PRJ-2026-000003 : `f2f4e3fd-aaf7-4192-a3d2-e05b859ede20`, DOCUMENT `208e6d4d-fab9-4c5d-8bc1-e460c0b0ba99`, VALIDATED, révision 2. Trois ressources, trois lignes OBS et quatre lignes RACI de la WBS existante ; Owner réel signataire. CREATE et VALIDATE via formulaire UI, second read DB (`60bc5a`), rechargement et réouverture du détail PASS. Ce compte rendu synthétique n'affirme ni réunion client réelle ni GO lancement ; réserves capacité/staffing explicites. RdL, staffing, gates et suite E2E restent à exécuter.
