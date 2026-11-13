# Projection RH / Projet — preflight du 27 octobre 2026

Statut : PENDING_POSITIVE_AUTHORIZED_FIXTURE. Portage minimal autorisé, aucune application durable.

## Acquis ciblés

- Migration préparée : `20261027123000_p6one_project_resource_read_scope.sql`.
- Deux gardes canoniques extraites en lecture seule, réinstallées à l’identique dans une transaction du banc RH ; empreinte vérifiée.
- Nouvelle entrée : membership actif daté, entitlement Projet courant puis garde Projet/READ et scope projet. L’exception plateforme existante ne suffit pas pour cette entrée étroite.
- Fonction STABLE, SECURITY DEFINER, search_path pg_catalog ; uniquement identifiants/noms opérationnels et tâches du projet. Aucun coût, contact privé, absence ou pièce RH.
- Huit refus réellement observés : cinq comptes existants, mauvais tenant, objet inexistant, anon. EXECUTE authenticated ne suffit pas ; gardes privées non exécutables directement.
- Empreintes des données, memberships, entitlements et grants inchangées. Transaction entièrement ROLLBACK ; trois fonctions absentes après test. Rollback exact préparé dans le répertoire privé du banc.
- Ces refus ne prouvent pas séparément les branches READ manquant avec entitlement actif, ni la projection positive ou son rendu navigateur.

## Précondition absente

Inventaire en lecture seule : zéro abonnement courant avec module.projects actif ; zéro grant explicite Projet/READ ; aucun membership actif du compte plateforme. Dix comptes Auth déjà présents, aucun ajouté.

La dernière autorisation interdit tout nouveau grant métier et tout élargissement implicite. Aucun changement de fixture d’autorisation n’a donc été réalisé. Aucune application durable avant la preuve positive requise.

## Proposition distincte, NON AUTORISÉE / NON EXÉCUTÉE

Si l’utilisateur autorise cette exception de recette : utiliser le compte synthétique Writer existant, son membership actif et un projet synthétique existant ; isoler un entitlement Projet sur une version de plan de recette du seul tenant A, accorder uniquement Projet/READ sur ce projet, puis restaurer exactement la configuration initiale après recette. Aucun rôle, compte, Auth/MFA, QA3002, NOVA, Commerce/GED ou donnée réelle modifié.

Avant exécution : figer les identifiants et empreintes initiaux, préparer les opérations de restauration, contrôler les droits effectifs et les autres comptes ; la fixture ne doit pas devenir une permission produit ou un bypass. Cette proposition nécessite une autorisation supplémentaire car elle déroge au refus de modifier les grants/entitlements.

Autre possibilité : une fixture déjà autorisée avec ces préconditions est provisionnée par le canal Admin canonique. Aucun secret à communiquer dans le chat.

Le lot RH reste NOT_READY ; freeze et gates globaux interdits. Les autres preuves PASS sont conservées.
