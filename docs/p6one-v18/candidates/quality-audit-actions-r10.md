# R10 · Rétablissement des projections Audit et Actions

Statut **candidat**. Founder est en lecture seule. Le clone métier PG17.6 possède déjà les contrats, il sert de référence pour les tests. Aucun changement de schéma n’a été appliqué dans R10.

## Causes observées

- **Audit** · La route Qualité lit le registre central par tenant sous session normale. Le journal Next indique PostgreSQL 42703 sur project_audits.workflow_stage et project_audit_questions.mandatory. Ces premières colonnes manquantes suffisent à déclencher le HTTP 503. La liste exhaustive des écarts exige une comparaison du catalogue cible. La lecture historique reste séparée.
- **Actions** · Sur ASTERIA, le registre et le sélecteur de projet s’ouvrent. Sélectionner Atlas déclenche QUALITY_PROJECT_PROJECTION_MISSING à la lecture de public.p6_project_record_detail(uuid,uuid). Le code d’application regroupe absence de fonction PostgreSQL et absence de signature dans le cache PostgREST. Il faut distinguer ces cas avant tout DDL. Le second appel public.p6_project_requirement_detail(uuid,uuid) est une dépendance suivante, à vérifier indépendamment.

## Contrat et migration candidate

- Audit consomme les tables project_audits, project_audit_questions, project_audit_themes et project_audit_responses, puis les actions et non-conformités canoniques. Pour chaque table, conserver le filtre organization_id, les archives, la pagination, les droits et le contrôle de lecture Projet. Le score historique et le résultat signé sont des objets distincts. Un résultat signé historique absent reste inconnu.
- Actions requiert people sous forme de tableau et les actions du projet dans la projection Projet, ainsi que gates et requirements dans la projection des exigences. Les deux fonctions publiques restent SECURITY INVOKER. Les projections internes existantes gardent target_guard. Le service Qualité garde READ, WRITE et APPROVE indépendants ainsi que l’entitlement CAPA pour les données concernées.
- Utiliser [le prévol SQL et le lot candidat](quality-audit-actions-r10-candidate.sql). Si les fonctions existent et ont les définitions et privilèges attendus, contrôler d’abord la découverte PostgREST. Si les contrats manquent, identifier précisément les versions absentes et comparer la définition des fonctions, colonnes, contraintes, déclencheurs et ACL. Le candidat réutilise les migrations déjà suivies et leurs dépendances, sans créer de table parallèle ni de politique de substitution.
- Pour Audit, vérifier notamment les deltas successifs entre le moteur 20261014164708 et la préservation historique 20261016150000. Pour Actions, inclure les versions ultérieures qui modifient les projections, dont 20261013210602, seulement si leurs préconditions correspondent. Ne pas rejouer une migration déjà appliquée ni la migration ancienne de seed Audit pour réparer une seule colonne.

## Tests et impact multitenant

- Le [test RLS du clone synthétique](../../../tests/business-completion/quality-r10-projection-rls.sql) a passé sous rôle authenticated, en transaction READ ONLY. Il valide les deux formes JSON, le refus de lecture croisée, le refus de modification externe, l’absence d’exécution anonyme et l’activation de RLS sur six tables. Les claims sont injectés dans la transaction SQL locale pour tester les politiques. La recette PostgREST doit utiliser des sessions de test normales.
- Rejouer ensuite les assertions audit-signed-result.sql, quality-target-audit-engine.sql et quality-scope-guard.sql sur un clone synthétique autorisé et compatible. Recetter GET registre Audit et GET/POST Actions avec Reader, Writer et Approver, puis un membre d’un autre tenant. Vérifier réponses HTTP, logs d’audit, conservation des snapshots et absence de lignes croisées. Tester séparément les trois tenants du périmètre autorisé.
- Risques · Prendre un cache périmé pour une migration manquante, rejouer une contrainte existante, recalculer un résultat signé, changer les ACL au passage ou élargir une projection à tout un tenant. Capturer avant et après les définitions et signatures, l’état RLS, les ACL, les empreintes des snapshots et les comptes de lignes. Refuser un écart inattendu.

## Retour arrière

Sur clone, conserver un dump vérifié avant la première migration et tester la restauration sous un autre nom. Les migrations canoniques ont leurs propres COMMIT. Un ROLLBACK externe ne les annule pas. Avant toute décision d’application distante, produire l’inverse à partir des définitions réelles ou répéter une restauration isolée, et vérifier qu’aucune donnée créée depuis l’application ne serait perdue. Le rétablissement d’une définition n’autorise ni suppression de données historiques ni changement de droits.

Références · [RLS Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security).
