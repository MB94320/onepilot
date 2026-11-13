# Politique des références — état installé du clone QA au 19/10/2026

Périmètre : `p6one_business_completion_20261012a`, PostgreSQL17.6.
REMOTE_MUTATION=NONE. Aucun changement de générateur, préfixe, compteur ou format
dans le correctif d'immutabilité. Les exemples ci-dessous sont des formats, pas
des références réservées ni des objets créés pour la documentation.

## Règle commune

Une référence attribuée identifie durablement l'objet. La modification métier,
l'archivage, une réouverture ou une nouvelle version ne renumérotent pas l'objet.
Les historiques conservent exactement leur référence. Aucun rapprochement par
nom, aucun backfill, aucune remise à zéro et aucune réutilisation de numéro.
L'UUID technique n'est ni un préfixe métier ni une nouvelle séquence à inventer.

| Objet | Table / champ | Préfixe et format de nouvelle création | Portée / séquence / générateur installé | Historique, UI et export |
|---|---|---|---|---|
| Tiers Commerce | `external_organizations.id` | UUID ; pas de code métier séquentiel dans cette table | `gen_random_uuid()` ; commande canonique CREATE_ORGANIZATION | Identifiants légaux/TVA distincts de l'identité interne ; afficher le tiers réel, ne pas créer un code client parallèle |
| Contact | `contacts.id` | UUID ; pas de référence séquentielle dédiée | `gen_random_uuid()` ; CREATE_CONTACT | Garder le rattachement au tiers ; ne pas déduire l'identité du nom |
| Opportunité | `commercial_opportunities.code` | `OPP-AAAA-NNNNNN` par défaut | Tenant / type / année, `p6one_delivery.counters`, trigger `number_new_object()` | Référence commerciale source conservée dans Projet ; pas de ressaisie pour convertir |
| Offre / devis | `commercial_documents.reference`, type `quote` | `QUOTE-AAAA-NNNNNN` par défaut | Même compteur canonique par type ; trigger `number_new_object()` | Offre et devis ne justifient pas deux masters de numérotation ; versions séparées de la référence du document |
| Commande | `commercial_documents.reference`, type `order` | `ORDER-AAAA-NNNNNN` par défaut | Tenant / order / année ; même trigger | Versions et acceptation ne changent pas la référence historique |
| Contrat | `commercial_documents.reference`, type `contract` | `CONTRACT-AAAA-NNNNNN` dans la politique ASTERIA persistée | Tenant / contract / année, padding6, reset ANNUAL | Une seule politique réellement persistée dans ce clone ; ne pas confondre les défauts affichés avec des lignes DB |
| Projet | `project_projects.code` | `PRJ-AAAA-NNNNNN` par défaut | `number_new_object()` → `next_number(tenant,'project')` | Le trigger attribue PRJ même si un ancien appel UI a réservé un alias P ; aucune référence existante n'est remplacée |
| WBS / tâche | `project_tasks.code` | `T-AAAA-NNNN` | `next_project_code(tenant,année,'T')`, `project_number_sequences` + maximum exact déjà attribué | `wbs_code` est une position hiérarchique, pas l'identité immuable ; ne pas le figer par confusion |
| Ancienne table de lots | `project_work_packages.code` | Conserver le code existant ; aucun nouveau format introduit | Protection du champ existant ; moteur WBS actuel basé sur project_tasks | Table historique couverte par le garde, pas promue en second master WBS |
| Jalon | `project_milestones.code` | `J-AAAA-NNNN` | `next_project_code(...,'J')`, même séquence publique tenant/année/type | Code visible readonly ; un PATCH de date/titre n'envoie pas code |
| Action | `project_actions.code` | `ACT-AAAA-NNNN` | `next_project_code(...,'ACT')`, même séquence publique | Toutes les origines utilisent ce master ; pas de séquences risk_actions/nc_actions/audit_actions |
| Risque | `project_risks.code` | `RISK-AAAA-NNNNNN` par défaut | Alias RPC RIS/RISK → `next_number(...,'risk')` | Les anciens préfixes sont conservés ; référence affichée/exportée telle qu'attribuée |
| NC | `project_nonconformities.code` | `NCR-AAAA-NNNNNN` par défaut | Alias NC/NCR → `next_number(...,'ncr')` | 8D et CAPA n'attribuent pas une seconde référence à la même NC |
| Livrable | `project_deliverables.code` | `DELIVERABLE-AAAA-NNNNNN` par défaut | Alias DEL/LIV/DELIVERABLE → `next_number(...,'deliverable')` | Cycle de contrôle/transmission/décision client sans renumérotation |
| Audit | `project_audits.audit_number` | `AUDIT-AAAA-NNNNNN` par défaut | Alias AUD/AUDIT → `next_number(...,'audit')` | AUD est un alias d'entrée et une convention historique, pas le préfixe des nouvelles créations actuelles |
| Document généré / gouvernance | `platform_document_catalog.code` | `DOCUMENT-AAAA-NNNNNN` par défaut pour les commandes générées | `next_number(...,'document')`, commandes PTF et gouvernance | Les autres références de catalogue existantes sont conservées ; ce catalogue n'a pas de trigger général de numérotation. Version distincte du code |
| Ressource | `hr_employees.employee_number` | `EMP-NNNNNN` | `generate_hr_employee_number(tenant)`, `hr_employee_sequences`, pas de reset annuel dans la fonction installée | Matricule Ressources canonique réutilisé en projection ; aucune réforme RH dans ce lot |

Les formats à6chiffres sont des défauts, pas une autorisation de modifier une
politique déjà utilisée. Les politiques tenant réellement configurées et les
compteurs déjà consommés restent prioritaires. Les séquences publiques T/J/ACT
à4chiffres ne sont pas migrées artificiellement vers6chiffres.

## Continuité AUD / AUDIT, NC / NCR, DEL / DELIVERABLE

Le bridge installé le16/10 normalise les **entrées** du RPC. Les nouveaux objets
Qualité utilisent les compteurs canoniques. Le calcul respecte les réservations
anciennes consommées et les références réellement attribuées, archives incluses,
avec verrou transactionnel commun à l'allocation et à sa configuration.
Un ancien numéro reste ancien : aucune renumérotation rétroactive.

## Immutabilité — preuve et limites exactes

Migration `20261019061116_p6one_business_reference_immutability.sql` appliquée au
seul clone QA après recette ROLLBACK et revue du diff : **1 fonction INVOKER,
9 triggers BEFORE UPDATE**, zéro UPDATE de données. Elle couvre les8objets
autorisés et l'ancienne table de lots. Elle ne remplace aucune fonction existante.

`scripts/verify-reference-immutability-qa.ps1 -Mode Verify` : CREATE, READ,
UPDATE narratif, UPDATE référence identique, renumérotation et NULL refusés,
historique et isolation tenant PASS sous le rôle applicatif authenticated
avec l'Admin QA existant. Les fixtures sont entièrement annulées. Empreintes
de toutes les tables Projet, compteurs/politiques, memberships, historiques,
fonctions existantes, triggers existants, rôles/ACL/RLS inchangées ; NOVA incluse.

API : contrats locaux refusent code ; Audit refuse audit_number/code. UI :
référence Projet readonly confirmée dans Chrome ; payload Jalon sans code.
Les preuves navigateur post-garde des autres objets restent à terminer :
ne pas assimiler un test SQL à Save/F5 réel dans Chrome.

Les matricules RH et les identités Commerce ne sont pas ajoutés au nouveau garde
SQL : ils sont inventoriés, mais l'autorisation de ce correctif porte sur les8
objets ci-dessus. Aucun élargissement silencieux de périmètre.
