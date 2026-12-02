-- Read-only. Capture before and after the reviewed candidate.
WITH targets AS (
  SELECT c.* FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relname IN (
    'canonical_access_grants','platform_access_grants','project_financial_periods',
    'finance_billing_document_drafts','finance_billing_document_draft_lines')
)
SELECT t.relname, t.relkind, pg_get_userbyid(t.relowner) AS table_owner,
       t.relrowsecurity, t.relforcerowsecurity, api.rolname AS api_role,
       api.rolcanlogin, api.rolsuper, api.rolbypassrls,
       has_table_privilege(api.oid, t.oid, 'TRUNCATE') AS effective,
       pg_has_role(api.oid, t.relowner, 'USAGE') AS inherits_owner,
       pg_has_role(api.oid, t.relowner, 'SET') AS can_set_owner,
       jsonb_agg(jsonb_build_object(
         'grantor', pg_get_userbyid(a.grantor),
         'grantee', CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,
         'grant_option', a.is_grantable
       ) ORDER BY a.grantee, a.grantor) FILTER (WHERE a.grantee IS NOT NULL) AS direct_or_inherited_sources
FROM targets t
CROSS JOIN pg_catalog.pg_roles api
LEFT JOIN LATERAL pg_catalog.aclexplode(coalesce(t.relacl, pg_catalog.acldefault('r',t.relowner))) a
  ON a.privilege_type = 'TRUNCATE'
 AND CASE WHEN a.grantee = 0 THEN true ELSE pg_has_role(api.oid,a.grantee,'USAGE') END
WHERE api.rolname IN ('anon','authenticated','service_role')
GROUP BY t.oid, t.relname, t.relkind, t.relowner, t.relrowsecurity, t.relforcerowsecurity,
         api.oid, api.rolname, api.rolcanlogin, api.rolsuper, api.rolbypassrls
ORDER BY t.relname, api.rolname;

SELECT n.nspname AS schema, pg_get_userbyid(d.defaclrole) AS creator,
       CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END AS grantee,
       a.is_grantable
FROM pg_catalog.pg_default_acl d
LEFT JOIN pg_catalog.pg_namespace n ON n.oid = d.defaclnamespace
CROSS JOIN LATERAL pg_catalog.aclexplode(d.defaclacl) a
WHERE d.defaclobjtype = 'r' AND (n.nspname = 'public' OR n.oid IS NULL)
 AND a.privilege_type = 'TRUNCATE'
ORDER BY schema, creator, grantee;

-- Textual dependency screen, including private routines explicitly naming a target.
SELECT n.nspname, p.oid::regprocedure AS routine, p.prosecdef,
       ARRAY(SELECT r.rolname FROM pg_catalog.pg_roles r
         WHERE r.rolname IN ('anon','authenticated','service_role')
           AND has_schema_privilege(r.oid,n.oid,'USAGE')
           AND has_function_privilege(r.oid,p.oid,'EXECUTE')
         ORDER BY r.rolname) AS api_roles_with_execute
FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND p.prokind = 'f'
  AND p.prosrc ~* '\mtruncate\M' AND (n.nspname = 'public'
    OR p.prosrc ~* '\m(canonical_access_grants|platform_access_grants|project_financial_periods)\M')
ORDER BY n.nspname, routine;
