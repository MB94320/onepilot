# V5.1 — Autorité métier Founder DEMO

Le périmètre d’activation est Supabase DEMO rstazhtzkfftspusooqc. Le couple identifiant et slug de chaque organisation est contrôlé. La branche métier s’appuie sur le registre plateforme, une session Supabase AAL2 active, une adhésion admin ou propriétaire dans l’organisation et les objets tenant réellement associés. Le candidat V5 en lecture est écarté par la décision V5.1.

## Ordre et migration

1. **founder-v51-canonical-authority.sql** modifie les résolveurs existants et la décision de licence interne. Les empreintes des définitions déployées et les trois couples organisation/slug sont vérifiés avant changement.
2. **finance-billing-documents/finance-billing-tenant-mode.sql** raccorde les consommateurs BL/BdF existants. Installer après le résolveur. La qualification vérifie les définitions de référence et conserve les contrats des RPC, leurs ACL et les contrôles métier.

La commande Administration de rôle principal, si incluse, est une activation indépendante. Toutes les opérations SQL demandent les confirmations DEMO existantes. L’ancien candidat restrictif et son flag sont hors de ce lot.

## Définitions et portée

| Entrée | Avant | Candidat |
| --- | --- | --- |
| current_organization_role | Rôle plateforme prioritaire sur toute organisation | Identité plateforme conservée pour l’appel sans organisation. Contexte métier obtenu par adhésion vérifiée, exclusivement sur les trois tenants DEMO |
| has_organization_role | Autorisation implicite plateforme | Vérification du rôle réel demandé pour l’organisation |
| p6one_authorize | Délégation à p6one_authorization_decision | Même contrat. Le décideur applique source founder_demo_tenant après vérification des actions, des objets et des refus |
| feature_entitled | Exige une souscription et une clé de plan | Catalogue interne pour le périmètre qualifié. Souscriptions ordinaires inchangées |
| scope_allowed | Grants de sous-module pour tous les acteurs | Décision canonique pour Founder. Branche existante pour le reste |
| Catalogue | Clé ai utilisée par l’application et absente du registre SQL | Inscription P6ONE AI. Aucun droit d’utilisateur ordinaire, aucune facturation et aucun crédit fournisseur ajouté |
| BL/BdF | Certaines gardes dépendent de grants individuels | Utilise la source canonique et contrôle client, projet, commande et document. Émission, immutabilité, version et allocation restent traitées par les RPC existantes |

Le catalogue SQL emploie READ, WRITE, VALIDATE, APPROVE, SHARE, ADMIN et EXPORT. La création et la modification s’appuient sur WRITE. L’émission conserve APPROVE et les validations propres au document. Le périmètre de restitution Commerce reste le reporting autorisé. Les clés des sous-modules correspondent aux contrats serveur existants. Une clé inconnue, un identifiant sans appartenance démontrée et un veto explicite sont refusés. Les politiques RLS et les données métier ne sont pas modifiées par ces scripts.

## Qualification et limites

- founder-v51-canonical-authority.ps1 utilise PostgreSQL local sans réseau. Il vérifie les sept actions sur ASTERIA, NEXA et ORION, un utilisateur ordinaire, la licence interne, une écriture et lecture RLS, les objets, les veto tenant et sous-module, l’émetteur, la session, AAL2, une adhésion suspendue et le rollback.
- tests/business-completion/billing-bdf-issue.ps1 -TenantMode rejoue le résolveur et les RPC exactes ensemble pour brouillon, registre, émission BL, source du PDF et veto export. Le couplage réel vérifie aussi le BL de 100 €, son acceptation avec preuve GED privée synthétique, le BdF partiel de 40 €, le rejeu sans doublon et le refus d’allouer 70 € sur un solde de 60 €. La suite complémentaire couvre la concurrence et le rollback.
- La qualification PostgreSQL emploie des données et sessions synthétiques. La recette Chrome sous session Founder réelle demeure requise après activation. Aucun appel fournisseur, envoi ni changement Supabase distant.

## Retour arrière

Appliquer finance-billing-tenant-mode-rollback.sql avant founder-v51-canonical-authority-rollback.sql. Les définitions précédentes sont reproduites dans ces fichiers. Les documents, références, allocations, enregistrements et audits créés après activation sont conservés. Le rollback du catalogue retire uniquement l’entrée AI ajoutée par le lot et sans dépendance. Utiliser l’image précédente pour le rollback applicatif si nécessaire.
## Administration du rôle principal

Déployer d’abord le build compatible avec l’annonce de la nouvelle capacité, puis soumettre admin-tenant-membership-role.sql à une confirmation séparée. Le candidat étend p6_admin_command. Il conserve les protections des comptes plateforme, propriétaires, pairs administrateurs, sessions AAL2, cibles hors tenant, audit et verrous. Le test admin-tenant-membership-role.test.pg.sql vérifie attribution, refus et retour arrière. Les changements de rôle effectivement enregistrés et leurs audits sont conservés au retour arrière. Restaurer les définitions SQL via admin-tenant-membership-role-rollback.sql avant une bascule vers une version applicative antérieure.

L’attribution de rôles additionnels et de sous-modules reste ouverte. Le changement de rôle principal ne résout pas la délégation fine demandée pour un chef de projet.
