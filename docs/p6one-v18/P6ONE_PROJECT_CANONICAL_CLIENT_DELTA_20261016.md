# Tiers canonique Commerce → Projet — delta local proposé

État actualisé : **APPLIED_QA_ONLY / BROWSER_CREATE_UPDATE_F5_DETAIL_VERIFIED**. Les sections « proposé » et « restant à autoriser » ci-dessous décrivent la préparation historique, remplacée par le complément d’exécution. Aucun PASS global CRUD/RBAC n’est déduit de ce seul delta.

## Cause confirmée en lecture

Le clone QA `p6one_business_completion_20261012a` conserve la seule FK
`project_projects.client_id → project_clients.id`. Aucun champ de référence au
catalogue `external_organizations` n’existe dans cette table. Le formulaire Projet
autonome propose donc encore le catalogue historique, distinct du master Commerce.
NOVA affiche correctement son identité client issue du dossier commercial ; cela
ne prouve pas le raccordement canonique de toutes les créations autonomes.

Consommateurs localisés : `ProjectManagementPage`, `ProjectDetailPage`,
`loadGoldenProjects`. `ThirdPartiesPage` conserve aussi un bridge historique explicite
qui ne doit pas devenir une deuxième source d’écriture.

## Delta proposé

Migration `20261016120000_p6one_project_canonical_client_reference.sql` :

- ajouter `project_projects.client_organization_id`, nullable, sans valeur par défaut ;
- FK composite `(organization_id, client_organization_id)` vers le même tenant de
  `external_organizations` ; pas de référence inter-tenant acceptée ;
- conserver `client_id`, le catalogue historique et tous les projets existants ;
- aucun rapprochement automatique par nom, aucun backfill de NOVA ;
- aucun rôle, grant, membership, ACL, politique RLS ou service modifié.

La contrainte unique auxiliaire porte uniquement sur `(organization_id, id)` du
master existant, dont `id` est déjà la clé primaire. Aucun nouveau master créé.

## Application et recette restant à autoriser / exécuter

L’autorisation directe reçue dans cette reprise porte sur la seule migration de
capture du résultat Audit `20261015175448`, déjà appliquée. Ce nouveau delta n’est
**pas** compris dans cette application. Ne pas exécuter son COMMIT sans autorisation
directe pour ce seul clone QA.

Après autorisation : contrôler la cible PG17.6 et l’absence de changement des
hashes métier/ACL/RLS, appliquer ce delta, puis brancher les sélecteurs CREATE/UPDATE
et les trois projections. Les choix ne doivent pas mélanger silencieusement les
IDs historiques et canoniques. Un lien commercial approuvé reste protégé par le
workflow ; les nouveaux projets autonomes réutilisent un tiers existant, sans
création/duplication automatique de client.

Recette : FK même tenant, refus autre tenant, nullable historique/interne,
immutabilité des sources approuvées, projection du libellé canonique, historique
inchangé, garde de sortie, API/RLS/audit/F5. Une preuve SQL sous propriétaire ne
remplace pas les essais d’autorisation avec les sessions normales existantes.

**ZERO_PARALLEL_MASTER / ZERO_MANUAL_REENTRY : pas de PASS global avant ce raccordement.**

## Exécution autorisée — 16 octobre 2026

Autorisation directe utilisateur : « Oui, clone QA uniquement ». Migration exacte
appliquée à `p6one_business_completion_20261012a`, conteneur
`supabase_db_p6one-v18-lot0-restore`, PostgreSQL17.6 ; COMMIT `869c82`.
SHA256 du fichier : `5161D0366B4E704FD39CDAA6E6A88B4915D6FFF4FE0A2F32FECDA461662EAEEA`.

Comparaison avant/après `fed5e8` : rôles, memberships DB, politiques RLS, ACL/owners
des fonctions, ACL/RLS des tables, lignes Projet hors nouvelle colonne nullable,
journal Projet, tiers Commerce et anciens clients inchangés. Aucun backfill.
SQL `tests/business-completion/project-canonical-client.sql` : même tenant accepté,
autre tenant / UUID inconnu refusés, NULL admis, référence historique préservée ;
transaction ROLLBACK, PASS `f391f4`. Cette preuve propriétaire ne remplace pas RLS.

CREATE/UPDATE et trois lecteurs raccordés au même tiers : portefeuille, détail,
`loadGoldenProjects`. Sélecteur recherchable du catalogue Commerce actif du tenant,
pas de rapprochement par nom ; catalogue incomplet/inaccessible signalé.
PATCH valide UUID, tenant, tiers actif sous les droits existants. Source commerciale
approuvée toujours protégée. Les types reflètent les treize colonnes installées du
master Commerce, sans régénération globale depuis une autre base.

### Fixture CRUD réellement créée, ne pas recréer

- Projet `5caf0ecc-9c82-4b06-ba81-02c1612fdee0`, numéro serveur `PRJ-2026-000004`.
- Nom `QA CRUD — client canonique Commerce — 20261016`, description QA explicite,
  budget de test nul, aucun réalisé, aucune affaire/opportunité nouvelle.
- Session normale Sophie Delmas Manager ; CREATE client NOVA existant puis UPDATE
  vers Atelier Boréal existant ; chaque sauvegarde suivie de F5 et lecture table.
- Audit DB `af278f` : INSERT08:27:14UTC et UPDATE08:28:17UTC par Sophie ; les deux
  IDs avant/après sont tracés. Tiers inchangés (8), `client_id` historique reste NULL.
- Détail et UPDATE après reconnexion Chrome : Atelier Boréal correctement résolu.
  Annuler sans changement ; pas de nouvel enregistrement dans cette vérification.
- NOVA : client verrouillé, nom transmis désormais visible avec raison de révision
  gouvernée. Ouverture puis Annuler seulement. Hash de sa ligne après le CRUD
  isolé : `b7adff282fbd61e66a5273703ea4d1b2`, identique à l’état initial.
- Captures du workspace `qa-20261014` : `project-canonical-client-detail-dark-20261016.png`,
  `project-canonical-client-edit-dark-20261016.png`, `project-approved-client-guard-dark-20261016.png`.

Le clone n’a aucun ancien `project_clients` : compatibilité historique prouvée par
tests, pas par une ligne navigateur inexistante. Le futur handover commercial et
tous les profils RBAC ne sont pas déclarés éprouvés par ce seul CRUD autonome.
Fixture conservée ; aucun archivage/suppression. REMOTE_MUTATION=NONE.
