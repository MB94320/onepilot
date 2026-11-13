# Numérotation Qualité — clôture de la recette autorisée

## Périmètre et autorisation

Uniquement le clone PostgreSQL 17.6 `p6one_business_completion_20261012a` dans
`supabase_db_p6one-v18-lot0-restore`. Aucune production, reconfiguration de
service, identité, rôle, grant, membership, ACL ou politique RLS modifiés.
REMOTE_MUTATION = NONE. NOVA n’a pas été utilisée comme fixture.

Migration : `20261016133608_p6one_quality_numbering_canonical_bridge.sql`.
Les créations Audit/Risque/NC/Livrable existantes passent maintenant depuis
`next_project_code` vers le compteur canonique `next_number` et ses politiques.
Les alias historiques sont conservés à l’entrée ; aucun ancien code n’est changé.
Les numéros réservés dans l’ancien compteur et les références exactes existantes
du même tenant sont pris en compte, y compris les lignes archivées.
Le compteur atomique et le verrou transactionnel commun avec la configuration
préservent l’unicité et le format dès la première réservation.

## Diff exact et transaction préalable

Recette ROLLBACK complète PASS `16baeb`, puis même recette et assertions avant
COMMIT QA `74a778`. Trois définitions seulement :

| Fonction | Empreinte avant | Empreinte après |
| --- | --- | --- |
| `next_project_code(uuid,integer,text)` | ca4a5904df08ee4142fa8be1812657c3 | 8a3ec5df27d42e1fb6761a5bf00b4f9b |
| `p6one_delivery.command(uuid,text,uuid,uuid,jsonb,text)` | 346c0f08cfd86620c87bf85d320c4120 | eee0271a07534eacd6ef70ee0a0c4977 |
| `p6one_delivery.next_number(uuid,text)` | bb52c149e976a12d19745daa619c1427 | e191a822dc965e9f6fc8c17c5916bf0e |

Aucun trigger, index ou table ajouté ; aucun backfill ni renumérotation.
Les empreintes de toutes les lignes public/p6one_delivery et du catalogue de
sécurité sont identiques avant/après migration. Les owners, ACL, SECURITY DEFINER,
search_path et contrôles d’autorisation installés sont conservés.

La première recette a rejeté une **fixture de politique** utilisant un padding 5
et un tiret, interdits par les contraintes existantes ; transaction annulée,
empreinte originale de la fonction recontrôlée. Fixture corrigée en `QA_AUD`,
padding 8, sans assouplir les contraintes du produit.

## Tests SQL

- Allocations successives des quatre objets ; réservation sans insertion non réutilisée.
- Collision exacte historique `AUDIT-2026-900000` sautée dans la transaction de test.
- Politique personnalisée, padding 8 et reset NEVER éprouvés dans un autre tenant.
- Aucun compteur d’un autre tenant ou de Commerce/Projet modifié par une allocation Qualité.
- Appel par rôle authenticated existant ; cross-tenant et anonyme refusés.
- Configuration après démarrage refusée `NUMBERING_ALREADY_STARTED`.
- Allocateurs Commerce/Projet et P/T/J/ACT non régressés.
- Restauration exacte des trois anciennes définitions testée en savepoint avant
  application ; aucun rewind des compteurs ou des références n’est requis.
- Tests et allocations de recette intégralement annulés.

Rejeu **après** application et quatre créations : SQL PASS, tests applicatifs
ciblés **209/209 PASS**, sortie `e89845`. Les trois compteurs nouvellement raccordés
ne sont pas remis à zéro ; le compteur Risque existant est poursuivi.

## Chrome — quatre créations, détail, UPDATE et F5

Session QA normale Inès Mareuil Admin, sans changement de droits. Projet existant
`4120c2a8-dd88-4800-8c9e-ca65771f61e3` / `PRJ-2026-000001`, tenant
`a5700000-0000-4000-8000-000000000001`. Aucune seconde affaire créée.

| Objet | ID créé | Référence conservée après modification/F5 |
| --- | --- | --- |
| Audit | 9897790e-cbc7-42dc-9b93-a084f91ebc37 | AUDIT-2026-000002 |
| Risque | 0f1bd62d-2c7c-4200-8e8c-cadbe5cb17fa | RISK-2026-000003 |
| NC | 97ee4e22-73ae-4df8-bf0c-a2340abce06f | NCR-2026-000003 |
| Livrable | f2df0690-0f3f-403d-9f90-fe1238517e3a | DELIVERABLE-2026-000005 |

Chaque création et modification est enregistrée dans `project_audit_events`
avec l’actrice réelle `bbd4e1cb-208d-430e-ab55-d4f278da415c` et la même référence
avant/après UPDATE (lecture DB `da2544`). Le Livrable utilise la WBS QA existante
`a6b60000-0000-4000-8000-000000000010`, sans créer/modifier de tâche.
Audit planifié sans réponse ; Risque ouvert avec résiduel non évalué ; NC ouverte,
8D non commencé ; Livrable planifié sans contrôle, transmission ou acceptation inventés.

État avant/après navigateur : `quality-numbering-browser-before-20261016.json`
et `quality-numbering-browser-after-20261016.json`. Les 29 lignes historiques des
quatre masters et des projets sont identiques, **exactement quatre nouveaux IDs**.
Les empreintes NOVA Actions/Réponses/Événements, rôles/memberships/ACL/RLS restent
identiques. Aucune correspondance par nom n’a servi aux contrôles : IDs et références exacts.
Compteurs finaux : Audit 2, Risque 3, NCR 3, Livrable 5 ; Commerce/Projet inchangés.

Captures dans le workspace QA : `quality-numbering-{audit,risk,nc,deliverable}-20261016.png`.

## Verdicts de ce correctif uniquement

QUALITY_NUMBERING_CANONICAL = PASS
AUDIT_NUMBERING_CANONICAL = PASS
RISK_NUMBERING_CANONICAL = PASS
NC_NUMBERING_CANONICAL = PASS
DELIVERABLE_NUMBERING_CANONICAL = PASS
EXISTING_REFERENCES_PRESERVED = PASS
ZERO_NUMBERING_COLLISION = PASS
TENANT_NUMBERING_ISOLATION = PASS
NOVA_UNCHANGED = PASS
ACL_RLS_UNCHANGED = PASS

Ce PASS ne constitue pas le freeze global. Prochain travail : shell Audit central
multi-projets demandé, sans sélecteur Projet global. Un défaut de présentation
distinct a aussi été constaté : `planned` du Livrable s’affiche « Ouvert » via la
sémantique générique ; aucune donnée n’a été changée pour masquer cet écart.
