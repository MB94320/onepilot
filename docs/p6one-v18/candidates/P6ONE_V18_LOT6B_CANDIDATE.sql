-- LOT6B candidate ONLY. Do not apply remotely without the dedicated GO.
BEGIN;
DO $$ BEGIN IF to_regnamespace('p6one_delivery') IS NOT NULL THEN RAISE EXCEPTION 'LOT6B_ALREADY_PRESENT'; END IF; END $$;
CREATE SCHEMA p6one_delivery;
REVOKE ALL ON SCHEMA p6one_delivery FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA p6one_delivery TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA p6one_delivery REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
CREATE TABLE p6one_delivery.counters (
 organization_id uuid NOT NULL REFERENCES public.organizations(id),entity_type text NOT NULL CHECK(entity_type IN ('opportunity','project','quote','order','contract','document','deliverable','risk','audit','ncr','capa')),
 year integer NOT NULL, counter bigint NOT NULL CHECK(counter>0),prefix text NOT NULL,padding integer NOT NULL DEFAULT 6 CHECK(padding BETWEEN 6 AND 12),
 PRIMARY KEY(organization_id,entity_type,year)
);
CREATE TABLE p6one_delivery.number_policies (
 organization_id uuid NOT NULL REFERENCES public.organizations(id),entity_type text NOT NULL CHECK(entity_type IN ('opportunity','project','quote','order','contract','document','deliverable','risk','audit','ncr','capa')),
 prefix text NOT NULL CHECK(prefix ~ '^[A-Z0-9_]{2,12}$'),padding integer NOT NULL DEFAULT 6 CHECK(padding BETWEEN 6 AND 12),
 reset_policy text NOT NULL DEFAULT 'ANNUAL' CHECK(reset_policy IN ('ANNUAL','NEVER')),PRIMARY KEY(organization_id,entity_type)
);
CREATE TABLE p6one_delivery.commands (
 organization_id uuid NOT NULL REFERENCES public.organizations(id),actor_id uuid NOT NULL REFERENCES auth.users(id),request_id uuid NOT NULL,
 operation text NOT NULL,payload jsonb NOT NULL,result jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 PRIMARY KEY(organization_id,actor_id,request_id)
);
CREATE TABLE p6one_delivery.import_batches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL REFERENCES public.organizations(id),
 actor_id uuid NOT NULL REFERENCES auth.users(id),source_file text NOT NULL,source_hash text NOT NULL CHECK(source_hash ~ '^[a-f0-9]{64}$'),
 template_key text NOT NULL CHECK(template_key IN ('ORGANIZATIONS','CONTACTS','OPPORTUNITIES')),template_version integer NOT NULL CHECK(template_version=1),
 rows_total integer NOT NULL CHECK(rows_total BETWEEN 1 AND 100),rows_accepted integer NOT NULL,rows_rejected integer NOT NULL DEFAULT 0,
 mapping jsonb NOT NULL,source_rows jsonb NOT NULL,linked_objects jsonb NOT NULL,mapping_fingerprint text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),CHECK(rows_total=rows_accepted AND rows_rejected=0),
 UNIQUE(organization_id,source_hash,template_key,mapping_fingerprint)
);
ALTER TABLE p6one_delivery.import_batches ENABLE ROW LEVEL SECURITY;
CREATE TABLE p6one_delivery.gate_templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),kind text NOT NULL CHECK(kind IN ('QUALIFICATION','AVV','QUOTE','ORDER','HANDOVER','LAUNCH','DESIGN','READY_FOR_DELIVERY','SELF_CHECK','CROSS_CHECK','MANAGER_APPROVAL','QUALITY_APPROVAL','CLOSURE')),
 version integer NOT NULL CHECK(version>0),title text NOT NULL,criteria jsonb NOT NULL,go_threshold numeric NOT NULL DEFAULT 80,
 conditional_threshold numeric NOT NULL DEFAULT 60,allow_waiver boolean NOT NULL DEFAULT false,
 CHECK(go_threshold<=100 AND go_threshold>conditional_threshold AND conditional_threshold>=0),UNIQUE(kind,version)
);
CREATE TABLE p6one_delivery.gate_reviews (
 revision bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL REFERENCES public.organizations(id),template_id uuid NOT NULL REFERENCES p6one_delivery.gate_templates(id),
 target_type text NOT NULL CHECK(target_type IN ('opportunity','quote','order','project','deliverable')),target_id uuid NOT NULL,
 owner_id uuid NOT NULL REFERENCES auth.users(id),criteria jsonb NOT NULL,answers jsonb NOT NULL DEFAULT '[]',
 score numeric, recommendation text NOT NULL DEFAULT 'IN_REVIEW',decision text CHECK(decision IN ('GO','CONDITIONAL_GO','NO_GO')),
 reviewer_id uuid REFERENCES auth.users(id),reason text,waiver boolean NOT NULL DEFAULT false,decided_at timestamptz,
 economic_snapshot jsonb,
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),updated_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE INDEX lot6b_review_tenant_target ON p6one_delivery.gate_reviews(organization_id,target_type,target_id,created_at DESC);
-- Economic inputs belong to the existing quote; amounts are recalculated server-side.
CREATE TABLE p6one_delivery.quote_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL REFERENCES public.organizations(id),
 quote_id uuid NOT NULL REFERENCES public.commercial_documents(id),version integer NOT NULL CHECK(version>0),
 content jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 UNIQUE(organization_id,quote_id,version)
);
CREATE TABLE p6one_delivery.margin_policies (
 organization_id uuid NOT NULL REFERENCES public.organizations(id),version integer NOT NULL CHECK(version>1),green_from numeric NOT NULL,amber_from numeric NOT NULL,
 created_by uuid NOT NULL REFERENCES auth.users(id),created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 CHECK(green_from<=100 AND green_from>amber_from AND amber_from>=0),PRIMARY KEY(organization_id,version)
);
CREATE TABLE p6one_delivery.costing_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL REFERENCES public.organizations(id),
 quote_id uuid NOT NULL REFERENCES public.commercial_documents(id),quote_version_id uuid NOT NULL REFERENCES p6one_delivery.quote_versions(id),version integer NOT NULL CHECK(version>0),
 currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),lines jsonb NOT NULL CHECK(jsonb_typeof(lines)='array'),
 scope text NOT NULL,planning text NOT NULL,assumptions jsonb NOT NULL,risks jsonb NOT NULL,totals jsonb NOT NULL,commercial_terms jsonb NOT NULL DEFAULT '{}',
 margin_policy jsonb NOT NULL DEFAULT '{"version":1,"greenFrom":35,"amberFrom":25}',
 status text NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','PUBLISHED')),
 created_by uuid NOT NULL REFERENCES auth.users(id),created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 published_by uuid REFERENCES auth.users(id),published_at timestamptz,
 CHECK((status='DRAFT' AND published_at IS NULL AND published_by IS NULL) OR (status='PUBLISHED' AND published_at IS NOT NULL AND published_by IS NOT NULL)),
 UNIQUE(organization_id,quote_id,version)
);
CREATE INDEX lot6b_costing_quote_version ON p6one_delivery.costing_versions(organization_id,quote_id,version DESC);
CREATE TABLE p6one_delivery.order_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL REFERENCES public.organizations(id),order_id uuid NOT NULL REFERENCES public.commercial_documents(id),
 costing_version_id uuid NOT NULL REFERENCES p6one_delivery.costing_versions(id),version integer NOT NULL CHECK(version>0),
 lines jsonb NOT NULL CHECK(jsonb_typeof(lines)='array'),scope text NOT NULL,commercial_terms jsonb NOT NULL,totals jsonb NOT NULL,variance jsonb NOT NULL,
 status text NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','PUBLISHED')),created_by uuid NOT NULL REFERENCES auth.users(id),created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 published_by uuid REFERENCES auth.users(id),published_at timestamptz,
 CHECK((status='DRAFT' AND published_at IS NULL AND published_by IS NULL) OR (status='PUBLISHED' AND published_at IS NOT NULL AND published_by IS NOT NULL)),UNIQUE(organization_id,order_id,version)
);
CREATE TABLE p6one_delivery.delivery_policies (
 deliverable_id uuid PRIMARY KEY REFERENCES public.project_deliverables(id),organization_id uuid NOT NULL REFERENCES public.organizations(id),
 producer_id uuid NOT NULL REFERENCES auth.users(id),required_levels text[] NOT NULL DEFAULT ARRAY['SELF_CHECK','CROSS_CHECK'],
 segregated boolean NOT NULL DEFAULT true,CHECK(cardinality(required_levels)>0 AND required_levels <@ ARRAY['SELF_CHECK','CROSS_CHECK','MANAGER_APPROVAL','QUALITY_APPROVAL']::text[])
);
-- Reuse LOT1/LOT6A canonical Commerce sources; never create a parallel prospect/offer store.
ALTER TABLE public.commercial_opportunities ADD COLUMN estimated_cost numeric CHECK(estimated_cost>=0),ADD COLUMN currency text NOT NULL DEFAULT 'EUR',ADD COLUMN description text,ADD COLUMN archived_at timestamptz;
ALTER TABLE public.commercial_documents ADD COLUMN client_accepted_at timestamptz,ADD COLUMN client_acceptance_reference text;
ALTER TABLE public.project_projects ADD COLUMN project_origin text NOT NULL DEFAULT 'OTHER' CHECK(project_origin IN ('COMMERCIAL','INTERNAL','R_AND_D','QUALITY','STRATEGIC','OTHER'));
CREATE UNIQUE INDEX lot6b_converted_opportunity ON public.project_projects(organization_id,opportunity_id) WHERE opportunity_id IS NOT NULL AND source_type='opportunity';
ALTER TABLE public.project_deliverables ADD COLUMN internal_validation_status text NOT NULL DEFAULT 'DRAFT';
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['counters','number_policies','commands','gate_templates','gate_reviews','delivery_policies','costing_versions','quote_versions','margin_policies','order_versions'] LOOP
 EXECUTE format('ALTER TABLE p6one_delivery.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('REVOKE ALL ON TABLE p6one_delivery.%I FROM PUBLIC,anon,authenticated',t);
 END LOOP; END $$;
-- Private tables deliberately have no client CRUD grants or permissive policies.
CREATE FUNCTION p6one_delivery.guard(p_tenant uuid,p_module text,p_permission text,p_scope text DEFAULT 'tenant',p_id uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE d jsonb; BEGIN
 IF auth.uid() IS NULL OR p_tenant IS NULL OR NOT EXISTS(SELECT 1 FROM public.organizations WHERE id=p_tenant) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 d:=public.p6one_authorization_decision(p_tenant,p_module,p_permission,p_scope,p_id);
 IF NOT coalesce((d->>'allowed')::boolean,false) THEN RAISE EXCEPTION '%',d->>'code' USING ERRCODE='42501'; END IF;
 END $$;
CREATE FUNCTION p6one_delivery.next_number(p_tenant uuid,p_entity text) RETURNS text LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE n bigint;y integer:=extract(year FROM current_date);counter_year integer;pad integer:=6;p text;policy p6one_delivery.number_policies%ROWTYPE; BEGIN
 p:=CASE p_entity WHEN 'opportunity' THEN 'OPP' WHEN 'project' THEN 'PRJ' ELSE upper(p_entity) END;
 SELECT * INTO policy FROM p6one_delivery.number_policies WHERE organization_id=p_tenant AND entity_type=p_entity;
 IF FOUND THEN p:=policy.prefix;pad:=policy.padding;END IF;counter_year:=CASE WHEN policy.reset_policy='NEVER' THEN 0 ELSE y END;
 INSERT INTO p6one_delivery.counters(organization_id,entity_type,year,counter,prefix,padding) VALUES(p_tenant,p_entity,counter_year,1,p,pad)
 ON CONFLICT(organization_id,entity_type,year) DO UPDATE SET counter=p6one_delivery.counters.counter+1 RETURNING counter,prefix,padding INTO n,p,pad;
 RETURN p||'-'||y||'-'||lpad(n::text,greatest(pad,length(n::text)),'0'); END $$;
CREATE FUNCTION p6one_delivery.audit(p_tenant uuid,p_action text,p_type text,p_id uuid,p_metadata jsonb) RETURNS void LANGUAGE sql SET search_path=pg_catalog AS $$
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(auth.uid(),p_tenant,p_action,p_type,p_id,'success',p_metadata||jsonb_build_object('authority_source',CASE WHEN public.is_platform_superadmin() THEN 'platform_superadmin' ELSE 'membership' END,'source','LOT6B'));
 $$;
CREATE FUNCTION p6one_delivery.target_guard(p_tenant uuid,p_type text,p_id uuid,p_permission text) RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE v uuid; BEGIN
 CASE p_type
 WHEN 'opportunity' THEN SELECT id INTO v FROM public.commercial_opportunities WHERE id=p_id AND organization_id=p_tenant;
 WHEN 'quote' THEN SELECT id INTO v FROM public.commercial_documents WHERE id=p_id AND organization_id=p_tenant AND document_type='quote';
 WHEN 'order' THEN SELECT id INTO v FROM public.commercial_documents WHERE id=p_id AND organization_id=p_tenant AND document_type='order';
 WHEN 'project' THEN SELECT id INTO v FROM public.project_projects WHERE id=p_id AND organization_id=p_tenant;
 WHEN 'deliverable' THEN SELECT project_id INTO v FROM public.project_deliverables WHERE id=p_id AND organization_id=p_tenant;
 ELSE RAISE EXCEPTION 'VALIDATION_ERROR'; END CASE;
 IF v IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM p6one_delivery.guard(p_tenant,CASE WHEN p_type IN ('project','deliverable') THEN 'projects' ELSE 'commerce' END,p_permission,
 CASE WHEN p_type IN ('project','deliverable') THEN 'project' ELSE 'tenant' END,CASE WHEN p_type IN ('project','deliverable') THEN v ELSE NULL END);
 END $$;
CREATE FUNCTION p6one_delivery.evaluate(p_criteria jsonb,p_answers jsonb,p_go numeric,p_conditional numeric) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE c jsonb;a jsonb;w numeric;total numeric:=0;earned numeric:=0;missing integer:=0;blocked integer:=0;done integer:=0;score numeric;rec text; BEGIN
 IF jsonb_typeof(p_criteria)<>'array' OR jsonb_array_length(p_criteria)=0 OR jsonb_typeof(p_answers)<>'array' OR jsonb_array_length(p_answers)>100 THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;
 IF (SELECT sum((value->>'weight')::numeric) FROM jsonb_array_elements(p_criteria))<>100
 OR (SELECT count(DISTINCT value->>'key') FROM jsonb_array_elements(p_criteria))<>jsonb_array_length(p_criteria)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_criteria) WHERE coalesce((value->>'weight')::numeric,0)<=0) THEN RAISE EXCEPTION 'INVALID_GATE_WEIGHTS'; END IF;
 IF (SELECT count(DISTINCT value->>'key') FROM jsonb_array_elements(p_answers))<>jsonb_array_length(p_answers)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_answers) answer_elem WHERE coalesce(answer_elem->>'result','') NOT IN ('OK','KO','NA') OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_criteria) criterion_elem WHERE criterion_elem->>'key'=answer_elem->>'key')) THEN RAISE EXCEPTION 'INVALID_GATE_ANSWERS'; END IF;
 FOR c IN SELECT value FROM jsonb_array_elements(p_criteria) LOOP
 SELECT value INTO a FROM jsonb_array_elements(p_answers) WHERE value->>'key'=c->>'key';w:=(c->>'weight')::numeric;
 -- N/A is neutral even for critical/mandatory criteria (Founder decision).
 IF a IS NULL
 OR (a->>'result'='OK' AND coalesce((c->>'evidenceRequired')::boolean,false) AND btrim(coalesce(a->>'evidence',''))='') THEN missing:=missing+1; END IF;
 IF a IS NOT NULL THEN done:=done+1; END IF;
 IF a->>'result'='KO' AND coalesce((c->>'critical')::boolean,false) THEN blocked:=blocked+1; END IF;
 IF coalesce(a->>'result','')<>'NA' THEN total:=total+w; IF a->>'result'='OK' THEN earned:=earned+w;END IF; END IF;
 END LOOP;
 score:=CASE WHEN total>0 THEN round(100*earned/total,2) END;
 rec:=CASE WHEN blocked>0 THEN 'BLOCKED' WHEN missing>0 OR score IS NULL THEN 'IN_REVIEW' WHEN score>=p_go THEN 'GO_RECOMMENDED' WHEN score>=p_conditional THEN 'CONDITIONAL_GO' ELSE 'NO_GO_RECOMMENDED' END;
 RETURN jsonb_build_object('score',score,'recommendation',rec,'missing',missing,'blockers',blocked,'completed',done,'total',jsonb_array_length(p_criteria)); END $$;
CREATE FUNCTION p6one_delivery.freeze_template() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$ BEGIN RAISE EXCEPTION 'IMMUTABLE_TEMPLATE_CREATE_NEW_VERSION'; END $$;
CREATE TRIGGER lot6b_immutable_template BEFORE UPDATE OR DELETE ON p6one_delivery.gate_templates FOR EACH ROW EXECUTE FUNCTION p6one_delivery.freeze_template();
CREATE TRIGGER lot6b_import_immutable BEFORE UPDATE OR DELETE ON p6one_delivery.import_batches FOR EACH ROW EXECUTE FUNCTION p6one_delivery.freeze_template();
-- Canonical starter templates. Weights sum to 100; future versions require explicit administrative publication.
DO $$ DECLARE k text;labels text[];n integer;criteria jsonb; BEGIN
 FOREACH k IN ARRAY ARRAY['QUALIFICATION','AVV','QUOTE','ORDER','HANDOVER','LAUNCH','DESIGN','READY_FOR_DELIVERY','SELF_CHECK','CROSS_CHECK','MANAGER_APPROVAL','QUALITY_APPROVAL','CLOSURE'] LOOP
 labels:=CASE k
 WHEN 'QUALIFICATION' THEN ARRAY['Adéquation stratégique','Besoin client identifié','Fiabilité client','Budget et décision client','Effort avant-vente','Ressources disponibles','Risques initiaux','Autorisation d’investissement AVV']
 WHEN 'HANDOVER' THEN ARRAY['Offre acceptée','Commande revue','Périmètre vendu et exclusions','Coûts et marge approuvés','Planning et jalons','Livrables et acceptation','Ressources et sous-traitance','Paiement et facturation','Risques et points ouverts','Documents et décisions transmis']
 WHEN 'AVV' THEN ARRAY['Besoin client','Périmètre et exclusions','Données d’entrée','Faisabilité technique','Ressources et compétences','Capacité','Planning et jalons','Coûts estimés','Prix et marge','Conditions de paiement','Risques acceptés','Exigences qualité','Clauses contractuelles','Sous-traitance','Sécurité des données','Livrables et responsabilités']
 WHEN 'QUOTE' THEN ARRAY['Périmètre','Hypothèses','Prix','Coûts et marge','Conditions','Planning','Livrables','Exclusions','Responsabilités','Sous-traitance','Risques','Qualité','Validité','Conditions de paiement','Cohérence technique et commerciale']
 WHEN 'ORDER' THEN ARRAY['Client','Référence offre et devis','Référence commande et PO','Montant et devise','Périmètre et quantités','Livrables et critères d’acceptation','Dates et jalons','Conditions de paiement','Facturation et adresse','Exigences techniques','Exigences qualité','Exigences documentaires','Propriété intellectuelle','Confidentialité','Responsabilités','Sous-traitance','Pénalités et risques','Points ouverts']
 WHEN 'LAUNCH' THEN ARRAY['Commande et contrat','Périmètre','WBS','Planning et jalons','Ressources et rôles','Risques','Livrables','Qualité','Communication','Documents','Facturation','Budget et marge','Sous-traitants','Entrées client','Outils et accès','Kick-off']
 WHEN 'DESIGN' THEN ARRAY['Preuve de spécification approuvée','Exigences et interfaces','Architecture et solution','Critères de vérification','Configuration et version','Risques de conception','Ressources et faisabilité','Décisions et réserves']
 WHEN 'READY_FOR_DELIVERY' THEN ARRAY['Contrôles internes terminés','Preuves qualité','Conformité au périmètre','Documents de livraison','Acceptation et destinataire','Risques résiduels','Conditions de livraison','Autorisation de diffusion']
 WHEN 'SELF_CHECK' THEN ARRAY['Template','Référence et version','Date, client et projet','Confidentialité','Contenu complet','Calculs et sources','Orthographe et mise en page','Annexes et liens','Exigences et critères d’acceptation','Format et nom du fichier']
 WHEN 'CROSS_CHECK' THEN ARRAY['Contenu technique','Calculs et sources','Exigences couvertes','Critères d’acceptation','Non-conformités corrigées','Preuve de contrôle indépendant']
 WHEN 'MANAGER_APPROVAL' THEN ARRAY['Contrôles terminés','Risques acceptés','Autorisation de diffusion']
 WHEN 'QUALITY_APPROVAL' THEN ARRAY['Exigences qualité','Non-conformités closes','Preuves complètes']
 ELSE ARRAY['Livrables terminés','Acceptation client','Actions critiques closes','Risques traités','Documents archivés','Temps complets','Facturation complète','Coûts capturés','Marge finale','Retour d’expérience','Satisfaction client','Transfert et rapport de clôture'] END;
 n:=cardinality(labels);
 SELECT jsonb_agg(jsonb_build_object('key',lower(k)||'_'||i,'label',labels[i],'category',labels[i],'weight',CASE WHEN i=n THEN 100-floor(100.0/n)*(n-1) ELSE floor(100.0/n) END,'mandatory',true,'critical',i=1 OR labels[i] LIKE '%marge%' OR labels[i] LIKE '%Sécurité%','evidenceRequired',labels[i] LIKE '%Preuve%') ORDER BY i) INTO criteria FROM generate_series(1,n) i;
 INSERT INTO p6one_delivery.gate_templates(kind,version,title,criteria) VALUES(k,1,k,criteria);
 END LOOP;END $$;
-- The newest started review supersedes prior decisions, including while still incomplete.
CREATE FUNCTION p6one_delivery.economic_fresh(p_tenant uuid,p_snapshot jsonb) RETURNS boolean LANGUAGE sql VOLATILE SET search_path=pg_catalog AS $$
 SELECT coalesce(EXISTS(SELECT 1 FROM p6one_delivery.costing_versions cv
 JOIN p6one_delivery.quote_versions qv ON qv.id=cv.quote_version_id AND qv.organization_id=cv.organization_id AND qv.quote_id=cv.quote_id
 JOIN public.commercial_documents q ON q.id=cv.quote_id AND q.organization_id=cv.organization_id
 WHERE cv.organization_id=p_tenant AND cv.id=(p_snapshot->>'costing_version_id')::uuid AND cv.status='PUBLISHED'
 AND qv.id=(p_snapshot->>'quote_version_id')::uuid AND q.id=(p_snapshot->>'quote_id')::uuid
 AND cv.version=(SELECT max(version) FROM p6one_delivery.costing_versions n WHERE n.organization_id=p_tenant AND n.quote_id=cv.quote_id)
 AND qv.version=(SELECT max(version) FROM p6one_delivery.quote_versions n WHERE n.organization_id=p_tenant AND n.quote_id=cv.quote_id)
 AND cv.totals=p_snapshot->'totals' AND cv.scope=p_snapshot->>'scope' AND cv.planning=p_snapshot->>'planning'
 AND cv.assumptions=p_snapshot->'assumptions' AND cv.risks=p_snapshot->'risks' AND cv.margin_policy=p_snapshot->'margin_policy' AND cv.commercial_terms=p_snapshot->'commercial_terms'
 AND q.amount*100=(cv.totals->>'saleMinor')::numeric AND q.status NOT IN ('ARCHIVED','REVOKED','SUSPENDED')
 AND (q.valid_until IS NULL OR q.valid_until>=current_date)
 AND (q.opportunity_id IS NULL OR coalesce((SELECT r.decision='GO' FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates gt ON gt.id=r.template_id WHERE r.organization_id=p_tenant AND r.target_type='opportunity' AND r.target_id=q.opportunity_id AND gt.kind='QUALIFICATION' ORDER BY r.revision DESC LIMIT 1),false))),false);
$$;
CREATE FUNCTION p6one_delivery.order_fresh(p_tenant uuid,p_snapshot jsonb) RETURNS boolean LANGUAGE sql VOLATILE SET search_path=pg_catalog AS $$
 SELECT coalesce(EXISTS(SELECT 1 FROM p6one_delivery.order_versions ov JOIN public.commercial_documents d ON d.id=ov.order_id AND d.organization_id=ov.organization_id
 WHERE ov.organization_id=p_tenant AND ov.id=(p_snapshot->>'order_version_id')::uuid AND ov.order_id=(p_snapshot->>'order_id')::uuid AND ov.status='PUBLISHED'
 AND ov.costing_version_id=(p_snapshot->>'costing_version_id')::uuid AND ov.version=(SELECT max(version) FROM p6one_delivery.order_versions n WHERE n.organization_id=p_tenant AND n.order_id=ov.order_id)
 AND ov.totals=p_snapshot->'order_totals' AND ov.variance=p_snapshot->'order_variance' AND d.amount*100=(ov.totals->>'saleMinor')::numeric AND d.status NOT IN ('ARCHIVED','REVOKED','SUSPENDED')
 AND (to_jsonb(d)-ARRAY['updated_at','status'])=p_snapshot->'order_content'),false);
$$;
CREATE FUNCTION p6one_delivery.handover_fresh(p_tenant uuid,p_snapshot jsonb) RETURNS boolean LANGUAGE plpgsql VOLATILE SET search_path=pg_catalog AS $$
DECLARE order_doc public.commercial_documents%ROWTYPE;quote_doc public.commercial_documents%ROWTYPE;approved boolean;BEGIN
 SELECT * INTO order_doc FROM public.commercial_documents WHERE id=(p_snapshot->>'order_id')::uuid AND organization_id=p_tenant AND document_type='order';
 SELECT * INTO quote_doc FROM public.commercial_documents WHERE id=(p_snapshot->>'quote_id')::uuid AND organization_id=p_tenant AND document_type='quote';
 IF order_doc.id IS NULL OR quote_doc.client_accepted_at IS NULL OR order_doc.opportunity_id IS DISTINCT FROM quote_doc.opportunity_id OR order_doc.third_party_id IS DISTINCT FROM quote_doc.third_party_id OR NOT p6one_delivery.order_fresh(p_tenant,p_snapshot) THEN RETURN false;END IF;
 SELECT r.decision='GO' AND p6one_delivery.economic_fresh(p_tenant,r.economic_snapshot) AND p6one_delivery.order_fresh(p_tenant,r.economic_snapshot) AND r.economic_snapshot->>'order_version_id'=p_snapshot->>'order_version_id' INTO approved FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id WHERE r.organization_id=p_tenant AND r.target_type='order' AND r.target_id=order_doc.id AND t.kind='ORDER' ORDER BY r.revision DESC LIMIT 1;
 RETURN coalesce(approved,false);END $$;
-- Snapshot only canonical project inputs. Operational delivery does not rewrite a
-- READY decision: content/policies/check versions do; CLOSURE also fixes acceptance.
CREATE FUNCTION p6one_delivery.project_gate_snapshot(p_tenant uuid,p_project uuid,p_kind text) RETURNS jsonb
LANGUAGE sql VOLATILE SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('project_id',p_project,'project_gate_kind',p_kind,'fingerprint',md5(jsonb_build_object(
 'project',(SELECT jsonb_build_object('id',id,'name',name,'description',description,'client',client_id,'start',start_date,'end',end_date) FROM public.project_projects WHERE id=p_project AND organization_id=p_tenant),
 'launch',(SELECT jsonb_build_object('id',r.id,'decision',r.decision) FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id WHERE r.organization_id=p_tenant AND r.target_type='project' AND r.target_id=p_project AND t.kind='LAUNCH' ORDER BY r.revision DESC LIMIT 1),
 'deliverables',(SELECT jsonb_agg(jsonb_build_object('id',d.id,'name',d.name,'description',d.description,'criteria',d.acceptance_criteria,'planned',d.planned_date,'replanned',d.replanned_date,'owner',d.owner_employee_id,'evidence',d.evidence_url,'archived',d.archived_at,'acceptance',CASE WHEN p_kind='CLOSURE' THEN jsonb_build_object('accepted',d.accepted_date,'decision',d.acceptance_decision,'rejection',d.rejection_reason) END,
 'policy',CASE WHEN p_kind<>'DESIGN' THEN (SELECT to_jsonb(dp) FROM p6one_delivery.delivery_policies dp WHERE dp.organization_id=p_tenant AND dp.deliverable_id=d.id) END,
 'checks',CASE WHEN p_kind<>'DESIGN' THEN (SELECT jsonb_agg(to_jsonb(latest) ORDER BY latest.kind) FROM (SELECT DISTINCT ON (t.kind) t.kind,r.id,r.revision,r.decision,r.reviewer_id FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id WHERE r.organization_id=p_tenant AND r.target_type='deliverable' AND r.target_id=d.id ORDER BY t.kind,r.revision DESC)latest) END) ORDER BY d.id) FROM public.project_deliverables d WHERE d.organization_id=p_tenant AND d.project_id=p_project),
 'design',CASE WHEN p_kind<>'DESIGN' THEN (SELECT jsonb_build_object('id',r.id,'decision',r.decision) FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id WHERE r.organization_id=p_tenant AND r.target_type='project' AND r.target_id=p_project AND t.kind='DESIGN' ORDER BY r.revision DESC LIMIT 1) END,
 'tasks',(SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'parent',parent_task_id,'start',start_date,'end',due_date,'kind',task_kind,'archived',archived_at) ORDER BY id) FROM public.project_tasks WHERE organization_id=p_tenant AND project_id=p_project),
 'dependencies',(SELECT jsonb_agg(to_jsonb(d) ORDER BY id) FROM public.project_dependencies d WHERE organization_id=p_tenant AND project_id=p_project)
 )::text));
$$;
CREATE FUNCTION p6one_delivery.gate_approved(p_tenant uuid,p_type text,p_id uuid,p_kind text,p_producer uuid DEFAULT NULL,p_segregated boolean DEFAULT false)
RETURNS boolean LANGUAGE sql VOLATILE SET search_path=pg_catalog AS $$
 SELECT coalesce((SELECT r.decision='GO' AND (p_kind<>'SELF_CHECK' OR p_producer IS NULL OR r.reviewer_id=p_producer)
 AND (p_kind<>'CROSS_CHECK' OR NOT p_segregated OR r.reviewer_id<>p_producer)
 AND (p_kind NOT IN ('AVV','QUOTE','ORDER','HANDOVER') OR p6one_delivery.economic_fresh(p_tenant,r.economic_snapshot))
 AND (p_kind<>'ORDER' OR p6one_delivery.order_fresh(p_tenant,r.economic_snapshot))
 AND (p_kind<>'HANDOVER' OR p6one_delivery.handover_fresh(p_tenant,r.economic_snapshot))
 AND (p_kind NOT IN ('DESIGN','READY_FOR_DELIVERY','CLOSURE') OR r.economic_snapshot=p6one_delivery.project_gate_snapshot(p_tenant,p_id,p_kind))
 FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id
 WHERE r.organization_id=p_tenant AND r.target_type=p_type AND r.target_id=p_id AND t.kind=p_kind
 ORDER BY r.revision DESC LIMIT 1),false);
 $$;
CREATE FUNCTION p6one_delivery.project_gate_ready(p_tenant uuid,p_project uuid,p_kind text) RETURNS boolean
LANGUAGE plpgsql VOLATILE SET search_path=pg_catalog AS $$
DECLARE d public.project_deliverables%ROWTYPE;dp p6one_delivery.delivery_policies%ROWTYPE;level text;counted integer:=0;
BEGIN
 IF NOT p6one_delivery.gate_approved(p_tenant,'project',p_project,'LAUNCH') THEN RETURN false;END IF;
 IF p_kind='DESIGN' THEN RETURN true;END IF;
 IF p_kind='READY_FOR_DELIVERY' AND EXISTS(SELECT 1 FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id WHERE r.organization_id=p_tenant AND r.target_type='project' AND r.target_id=p_project AND t.kind='DESIGN') AND NOT p6one_delivery.gate_approved(p_tenant,'project',p_project,'DESIGN') THEN RETURN false;END IF;
 FOR d IN SELECT * FROM public.project_deliverables WHERE organization_id=p_tenant AND project_id=p_project AND archived_at IS NULL AND lower(status) NOT IN ('archived','cancelled') LOOP
 counted:=counted+1;
 IF p_kind='CLOSURE' THEN
 IF d.internal_validation_status<>'SENT_TO_CLIENT' OR d.accepted_date IS NULL OR lower(coalesce(d.acceptance_decision,''))<>'accepted' OR btrim(coalesce(d.rejection_reason,''))<>'' THEN RETURN false;END IF;
 ELSE
 SELECT * INTO dp FROM p6one_delivery.delivery_policies WHERE organization_id=p_tenant AND deliverable_id=d.id;
 IF dp.deliverable_id IS NULL THEN RETURN false;END IF;
 FOREACH level IN ARRAY dp.required_levels LOOP
 IF NOT p6one_delivery.gate_approved(p_tenant,'deliverable',d.id,level,dp.producer_id,dp.segregated) THEN RETURN false;END IF;
 END LOOP;
 END IF;
 END LOOP;
 RETURN counted>0;
END $$;
-- Row locks also serialize direct UPDATEs with opening/deciding reviews. Approval
-- queries are VOLATILE so a statement which waited observes the committed review.
CREATE FUNCTION p6one_delivery.lock_target(p_tenant uuid,p_type text,p_id uuid) RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE parent_opportunity uuid;parent_quote uuid;
BEGIN
 IF p_type IN ('quote','order') THEN
 SELECT opportunity_id INTO parent_opportunity FROM public.commercial_documents WHERE id=p_id AND organization_id=p_tenant AND document_type=p_type;
 IF parent_opportunity IS NOT NULL THEN PERFORM p6one_delivery.lock_target(p_tenant,'opportunity',parent_opportunity);END IF;
 IF p_type='order' THEN
 SELECT cv.quote_id INTO parent_quote FROM p6one_delivery.order_versions ov JOIN p6one_delivery.costing_versions cv ON cv.id=ov.costing_version_id AND cv.organization_id=p_tenant WHERE ov.order_id=p_id AND ov.organization_id=p_tenant ORDER BY ov.version DESC LIMIT 1;
 IF parent_quote IS NOT NULL THEN PERFORM p6one_delivery.lock_target(p_tenant,'quote',parent_quote);END IF;
 END IF;
 END IF;
 CASE p_type
 WHEN 'opportunity' THEN PERFORM 1 FROM public.commercial_opportunities WHERE id=p_id AND organization_id=p_tenant FOR UPDATE;
 WHEN 'quote','order' THEN PERFORM 1 FROM public.commercial_documents WHERE id=p_id AND organization_id=p_tenant AND document_type=p_type FOR UPDATE;
 WHEN 'project' THEN PERFORM 1 FROM public.project_projects WHERE id=p_id AND organization_id=p_tenant FOR UPDATE;
 WHEN 'deliverable' THEN
 PERFORM 1 FROM public.project_projects WHERE id=(SELECT project_id FROM public.project_deliverables WHERE id=p_id AND organization_id=p_tenant) AND organization_id=p_tenant FOR UPDATE;
 PERFORM 1 FROM public.project_deliverables WHERE id=p_id AND organization_id=p_tenant FOR UPDATE;
 ELSE RAISE EXCEPTION 'VALIDATION_ERROR'; END CASE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
END $$;
-- Quote content revisions are independent of costing revisions. Agreement/status
-- changes do not create an economic version, but every editable economic field does.
CREATE FUNCTION p6one_delivery.capture_quote_version() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE quote_content jsonb;BEGIN
 IF NEW.document_type<>'quote' THEN RETURN NEW;END IF;
 quote_content:=to_jsonb(NEW)-ARRAY['status','client_accepted_at','client_acceptance_reference','created_at','updated_at'];
 IF TG_OP='UPDATE' AND quote_content=(to_jsonb(OLD)-ARRAY['status','client_accepted_at','client_acceptance_reference','created_at','updated_at']) THEN RETURN NEW;END IF;
 INSERT INTO p6one_delivery.quote_versions(organization_id,quote_id,version,content)
 SELECT NEW.organization_id,NEW.id,coalesce(max(version),0)+1,quote_content FROM p6one_delivery.quote_versions WHERE organization_id=NEW.organization_id AND quote_id=NEW.id;
 RETURN NEW;END $$;
CREATE TRIGGER lot6b_quote_version AFTER INSERT OR UPDATE ON public.commercial_documents FOR EACH ROW EXECUTE FUNCTION p6one_delivery.capture_quote_version();
INSERT INTO p6one_delivery.quote_versions(organization_id,quote_id,version,content)
SELECT organization_id,id,1,to_jsonb(q)-ARRAY['status','client_accepted_at','client_acceptance_reference','created_at','updated_at'] FROM public.commercial_documents q WHERE document_type='quote';
CREATE TRIGGER lot6b_quote_version_immutable BEFORE UPDATE OR DELETE ON p6one_delivery.quote_versions FOR EACH ROW EXECUTE FUNCTION p6one_delivery.freeze_template();
CREATE TRIGGER lot6b_margin_policy_immutable BEFORE UPDATE OR DELETE ON p6one_delivery.margin_policies FOR EACH ROW EXECUTE FUNCTION p6one_delivery.freeze_template();
CREATE FUNCTION p6one_delivery.margin_policy(p_tenant uuid) RETURNS jsonb LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT coalesce((SELECT jsonb_build_object('version',version,'greenFrom',green_from,'amberFrom',amber_from) FROM p6one_delivery.margin_policies WHERE organization_id=p_tenant ORDER BY version DESC LIMIT 1),'{"version":1,"greenFrom":35,"amberFrom":25}'::jsonb);
$$;
CREATE FUNCTION p6one_delivery.economic_snapshot(p_tenant uuid,p_type text,p_target uuid,p_costing uuid) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE cv p6one_delivery.costing_versions%ROWTYPE;q public.commercial_documents%ROWTYPE;snapshot jsonb;BEGIN
 SELECT * INTO cv FROM p6one_delivery.costing_versions WHERE id=p_costing AND organization_id=p_tenant;
 IF cv.id IS NULL THEN RAISE EXCEPTION 'ECONOMIC_DOSSIER_REQUIRED';END IF;
 SELECT * INTO q FROM public.commercial_documents WHERE id=cv.quote_id AND organization_id=p_tenant;
 IF (p_type='quote' AND q.id IS DISTINCT FROM p_target) OR (p_type='opportunity' AND q.opportunity_id IS DISTINCT FROM p_target) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 PERFORM p6one_delivery.lock_target(p_tenant,'quote',q.id);
 snapshot:=jsonb_build_object('costing_version_id',cv.id,'costing_version',cv.version,'quote_id',q.id,'quote_version_id',cv.quote_version_id,'totals',cv.totals,'scope',cv.scope,'planning',cv.planning,'assumptions',cv.assumptions,'risks',cv.risks,'margin_policy',cv.margin_policy,'commercial_terms',cv.commercial_terms,'captured_at',statement_timestamp());
 IF NOT p6one_delivery.economic_fresh(p_tenant,snapshot) THEN RAISE EXCEPTION 'STALE_ECONOMIC_DOSSIER';END IF;
 RETURN snapshot;END $$;
CREATE FUNCTION p6one_delivery.freeze_review() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$ BEGIN
 IF TG_OP='DELETE' OR OLD.decision IS NOT NULL THEN RAISE EXCEPTION 'IMMUTABLE_DECISION_START_NEW_REVIEW';END IF;
 IF NEW.economic_snapshot IS DISTINCT FROM OLD.economic_snapshot OR NEW.criteria IS DISTINCT FROM OLD.criteria OR NEW.template_id<>OLD.template_id OR NEW.target_id<>OLD.target_id OR NEW.target_type<>OLD.target_type OR NEW.organization_id<>OLD.organization_id THEN RAISE EXCEPTION 'IMMUTABLE_GATE_SNAPSHOT';END IF;
 RETURN NEW;END $$;
CREATE TRIGGER lot6b_review_immutable BEFORE UPDATE OR DELETE ON p6one_delivery.gate_reviews FOR EACH ROW EXECUTE FUNCTION p6one_delivery.freeze_review();
CREATE FUNCTION p6one_delivery.order_snapshot(p_tenant uuid,p_order uuid,p_version uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE ov p6one_delivery.order_versions%ROWTYPE;cv p6one_delivery.costing_versions%ROWTYPE;d public.commercial_documents%ROWTYPE;q public.commercial_documents%ROWTYPE;s jsonb;BEGIN
 SELECT * INTO ov FROM p6one_delivery.order_versions WHERE organization_id=p_tenant AND order_id=p_order AND (p_version IS NULL OR id=p_version) ORDER BY version DESC LIMIT 1;
 IF ov.id IS NULL THEN RAISE EXCEPTION 'ORDER_DOSSIER_REQUIRED';END IF;
 SELECT * INTO cv FROM p6one_delivery.costing_versions WHERE id=ov.costing_version_id AND organization_id=p_tenant;
 s:=p6one_delivery.economic_snapshot(p_tenant,'quote',cv.quote_id,cv.id);
 PERFORM p6one_delivery.lock_target(p_tenant,'order',p_order);
 SELECT * INTO d FROM public.commercial_documents WHERE id=p_order AND organization_id=p_tenant AND document_type='order';
 SELECT * INTO q FROM public.commercial_documents WHERE id=cv.quote_id AND organization_id=p_tenant;
 IF d.id IS NULL OR d.opportunity_id IS DISTINCT FROM q.opportunity_id OR d.third_party_id IS DISTINCT FROM q.third_party_id THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 s:=s||jsonb_build_object('order_id',d.id,'order_version_id',ov.id,'order_version',ov.version,'order_content',to_jsonb(d)-ARRAY['updated_at','status'],'order_totals',ov.totals,'order_variance',ov.variance,'order_scope',ov.scope,'order_terms',ov.commercial_terms);
 IF NOT p6one_delivery.order_fresh(p_tenant,s) THEN RAISE EXCEPTION 'STALE_ORDER_VERSION';END IF;
 RETURN s;END $$;
CREATE FUNCTION p6one_delivery.calculate_costing(p_tenant uuid,p_lines jsonb,p_currency text) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE l jsonb;q numeric;cost numeric;sale numeric;cost_total numeric:=0;sale_total numeric:=0;type_key text;breakdown jsonb:='{}';BEGIN
 IF jsonb_typeof(p_lines) IS DISTINCT FROM 'array' OR jsonb_array_length(p_lines) NOT BETWEEN 1 AND 200 OR p_currency IS NULL OR p_currency !~ '^[A-Z]{3}$' THEN RAISE EXCEPTION 'INVALID_COSTING_VERSION';END IF;
 IF (SELECT count(DISTINCT value->>'id') FROM jsonb_array_elements(p_lines))<>jsonb_array_length(p_lines) THEN RAISE EXCEPTION 'INVALID_COSTING_VERSION';END IF;
 FOREACH type_key IN ARRAY ARRAY['ACHAT','MATIERE','RESSOURCE_INTERNE','PRESTATION','SOUS_TRAITANCE','FREELANCE','LICENCE','OUTIL','DEPLACEMENT','LOGISTIQUE','FRAIS_DIRECTS','PROVISION_RISQUE','AUTRE'] LOOP breakdown:=breakdown||jsonb_build_object(type_key,0);END LOOP;
 FOR l IN SELECT value FROM jsonb_array_elements(p_lines) LOOP
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(l) k WHERE k<>ALL(ARRAY['id','lot','subLot','designation','description','costType','vendorId','unit','quantity','unitCost','unitSalePrice','reference','comment'])) THEN RAISE EXCEPTION 'INVALID_COSTING_LINE';END IF;
 IF jsonb_typeof(l) IS DISTINCT FROM 'object' OR btrim(coalesce(l->>'id',''))='' OR btrim(coalesce(l->>'lot',''))='' OR btrim(coalesce(l->>'designation',''))='' OR btrim(coalesce(l->>'unit',''))='' OR coalesce(l->>'costType','')<>ALL(ARRAY['ACHAT','MATIERE','RESSOURCE_INTERNE','PRESTATION','SOUS_TRAITANCE','FREELANCE','LICENCE','OUTIL','DEPLACEMENT','LOGISTIQUE','FRAIS_DIRECTS','PROVISION_RISQUE','AUTRE']) THEN RAISE EXCEPTION 'INVALID_COSTING_LINE';END IF;
 IF coalesce(l->>'quantity','') !~ '^\d{1,12}(\.\d{1,6})?$' OR coalesce(l->>'unitCost','') !~ '^\d{1,12}(\.\d{1,2})?$' OR coalesce(l->>'unitSalePrice','') !~ '^\d{1,12}(\.\d{1,2})?$' THEN RAISE EXCEPTION 'INVALID_COSTING_NUMBER';END IF;
 q:=(l->>'quantity')::numeric;IF q<=0 THEN RAISE EXCEPTION 'INVALID_COSTING_QUANTITY';END IF;
 IF nullif(l->>'vendorId','') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.external_organizations WHERE id=(l->>'vendorId')::uuid AND organization_id=p_tenant) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 cost:=round(q*(l->>'unitCost')::numeric*100);sale:=round(q*(l->>'unitSalePrice')::numeric*100);cost_total:=cost_total+cost;sale_total:=sale_total+sale;
 IF greatest(cost_total,sale_total)>9007199254740991 THEN RAISE EXCEPTION 'COSTING_AMOUNT_TOO_LARGE';END IF;
 type_key:=l->>'costType';breakdown:=jsonb_set(breakdown,ARRAY[type_key],to_jsonb((breakdown->>type_key)::numeric+cost));
 END LOOP;
 RETURN jsonb_build_object('currency',p_currency,'lineCount',jsonb_array_length(p_lines),'costMinor',cost_total,'saleMinor',sale_total,'marginMinor',sale_total-cost_total,'breakdown',breakdown,'grossMarginPercent',CASE WHEN sale_total>0 THEN round(100*(sale_total-cost_total)/sale_total,2) END,'markupPercent',CASE WHEN cost_total>0 THEN round(100*(sale_total-cost_total)/cost_total,2) END);
END $$;
CREATE FUNCTION p6one_delivery.freeze_costing() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$ BEGIN
 IF TG_OP='UPDATE' AND OLD.status='DRAFT' AND NEW.status='PUBLISHED' AND (to_jsonb(OLD)-ARRAY['status','published_at','published_by'])=(to_jsonb(NEW)-ARRAY['status','published_at','published_by']) THEN RETURN NEW;END IF;
 IF TG_TABLE_NAME='order_versions' THEN RAISE EXCEPTION 'IMMUTABLE_ORDER_CREATE_NEW_VERSION';END IF;
 RAISE EXCEPTION 'IMMUTABLE_COSTING_CREATE_NEW_VERSION';END $$;
CREATE TRIGGER lot6b_costing_immutable BEFORE UPDATE OR DELETE ON p6one_delivery.costing_versions FOR EACH ROW EXECUTE FUNCTION p6one_delivery.freeze_costing();
CREATE TRIGGER lot6b_order_immutable BEFORE UPDATE OR DELETE ON p6one_delivery.order_versions FOR EACH ROW EXECUTE FUNCTION p6one_delivery.freeze_costing();
-- Terms remain in the immutable economic version, not in a disconnected UI store.
CREATE FUNCTION p6one_delivery.validate_terms(p_terms jsonb) RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF jsonb_typeof(p_terms) IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_each(p_terms) e WHERE e.key<>ALL(ARRAY['deliveryDate','paymentTerms','deliverables','quality','clauses']) OR jsonb_typeof(e.value)<>'string') THEN RAISE EXCEPTION 'INVALID_COMMERCIAL_TERMS';END IF;
 IF nullif(p_terms->>'deliveryDate','') IS NOT NULL THEN PERFORM (p_terms->>'deliveryDate')::date;END IF;
END $$;
CREATE FUNCTION p6one_delivery.calculate_order(p_costing uuid,p_lines jsonb,p_scope text,p_terms jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE cv p6one_delivery.costing_versions%ROWTYPE;l jsonb;quoted jsonb;key text;amount numeric;total numeric:=0;rank integer:=0;items jsonb:='[]';level text;BEGIN
 SELECT * INTO cv FROM p6one_delivery.costing_versions WHERE id=p_costing;
 IF cv.id IS NULL OR jsonb_typeof(p_lines) IS DISTINCT FROM 'array' OR jsonb_array_length(p_lines) NOT BETWEEN 1 AND 200 OR btrim(coalesce(p_scope,''))='' THEN RAISE EXCEPTION 'INVALID_ORDER_VERSION';END IF;
 PERFORM p6one_delivery.validate_terms(p_terms);
 IF (SELECT count(DISTINCT value->>'id') FROM jsonb_array_elements(p_lines))<>jsonb_array_length(p_lines) OR (SELECT count(DISTINCT nullif(value->>'quoteLineId','')) FROM jsonb_array_elements(p_lines))<>(SELECT count(*) FROM jsonb_array_elements(p_lines) WHERE nullif(value->>'quoteLineId','') IS NOT NULL) THEN RAISE EXCEPTION 'INVALID_ORDER_LINE';END IF;
 FOR l IN SELECT value FROM jsonb_array_elements(p_lines) LOOP
 IF jsonb_typeof(l) IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(l) k WHERE k<>ALL(ARRAY['id','quoteLineId','lot','designation','reference','quantity','unitPrice','dueDate','deliverable','milestone','status','comment'])) OR btrim(coalesce(l->>'id',''))='' OR btrim(coalesce(l->>'lot',''))='' OR btrim(coalesce(l->>'designation',''))='' OR coalesce(l->>'quantity','') !~ '^\d{1,12}(\.\d{1,6})?$' OR coalesce(l->>'unitPrice','') !~ '^\d{1,12}(\.\d{1,2})?$' OR (l->>'quantity')::numeric<=0 OR coalesce(l->>'status','PENDING') NOT IN ('PENDING','ACTIVE','DELIVERED','CANCELLED') THEN RAISE EXCEPTION 'INVALID_ORDER_LINE';END IF;
 IF nullif(l->>'dueDate','') IS NOT NULL THEN PERFORM (l->>'dueDate')::date;END IF;
 amount:=round((l->>'quantity')::numeric*(l->>'unitPrice')::numeric*100);total:=total+amount;IF total>9007199254740991 THEN RAISE EXCEPTION 'COSTING_AMOUNT_TOO_LARGE';END IF;
 SELECT value INTO quoted FROM jsonb_array_elements(cv.lines) WHERE value->>'id'=l->>'quoteLineId';
 IF quoted IS NULL OR l->>'status'='CANCELLED' THEN rank:=3;items:=items||jsonb_build_array(jsonb_build_object('lineId',l->>'id','field','scope','status','CRITICAL_VARIANCE','reason','Ligne absente de l’offre ou annulée'));
 ELSE
 IF (l->>'quantity')::numeric<>(quoted->>'quantity')::numeric OR (l->>'unitPrice')::numeric<>(quoted->>'unitSalePrice')::numeric THEN rank:=greatest(rank,2);items:=items||jsonb_build_array(jsonb_build_object('lineId',l->>'id','field','quantity_price','status','MAJOR_VARIANCE','quotedQuantity',quoted->>'quantity','orderedQuantity',l->>'quantity','quotedPrice',quoted->>'unitSalePrice','orderedPrice',l->>'unitPrice'));END IF;
 IF (l->>'lot',l->>'designation',coalesce(l->>'reference','')) IS DISTINCT FROM (quoted->>'lot',quoted->>'designation',coalesce(quoted->>'reference','')) THEN rank:=3;items:=items||jsonb_build_array(jsonb_build_object('lineId',l->>'id','field','scope','status','CRITICAL_VARIANCE','reason','Périmètre ou référence modifié'));END IF;
 END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(cv.lines) q WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_lines) o WHERE o->>'quoteLineId'=q->>'id')) THEN rank:=3;items:=items||jsonb_build_array(jsonb_build_object('field','scope','status','CRITICAL_VARIANCE','reason','Ligne de l’offre manquante'));END IF;
 IF p_scope<>cv.scope THEN rank:=3;items:=items||jsonb_build_array(jsonb_build_object('field','scope','status','CRITICAL_VARIANCE','reason','Périmètre et exclusions modifiés'));END IF;
 FOREACH key IN ARRAY ARRAY['deliveryDate','paymentTerms','deliverables','quality','clauses'] LOOP
 IF btrim(coalesce(p_terms->>key,''))='' OR btrim(coalesce(cv.commercial_terms->>key,''))='' OR p_terms->>key IS DISTINCT FROM cv.commercial_terms->>key THEN
 rank:=3;items:=items||jsonb_build_array(jsonb_build_object('field',key,'status','CRITICAL_VARIANCE','quoted',cv.commercial_terms->>key,'ordered',p_terms->>key,'reason','Condition modifiée ou non documentée'));END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_lines) line_row WHERE nullif(line_row->>'dueDate','') IS NULL OR nullif(p_terms->>'deliveryDate','') IS NULL OR (line_row->>'dueDate')::date>(p_terms->>'deliveryDate')::date OR btrim(coalesce(line_row->>'deliverable',''))='') THEN rank:=3;items:=items||jsonb_build_array(jsonb_build_object('field','line_delivery','status','CRITICAL_VARIANCE','reason','Date hors délai convenu ou livrable de ligne non documenté'));
 ELSIF EXISTS(SELECT 1 FROM jsonb_array_elements(p_lines) line_row WHERE line_row->>'dueDate'<>p_terms->>'deliveryDate') THEN rank:=greatest(rank,1);items:=items||jsonb_build_array(jsonb_build_object('field','line_delivery','status','MINOR_VARIANCE','reason','Échéance de ligne anticipée, dans le délai convenu'));END IF;
 IF total<>(cv.totals->>'saleMinor')::numeric THEN rank:=3;items:=items||jsonb_build_array(jsonb_build_object('field','total_price','status','CRITICAL_VARIANCE','quotedMinor',cv.totals->'saleMinor','orderedMinor',total,'reason','Montant commandé différent du prix vendu'));END IF;
 level:=CASE rank WHEN 3 THEN 'CRITICAL_VARIANCE' WHEN 2 THEN 'MAJOR_VARIANCE' WHEN 1 THEN 'MINOR_VARIANCE' ELSE 'MATCH' END;
 RETURN jsonb_build_object('totals',jsonb_build_object('currency',cv.currency,'lineCount',jsonb_array_length(p_lines),'saleMinor',total),'variance',jsonb_build_object('status',level,'items',items));
END $$;
-- Read-only preflight, repeated under the transaction lock at confirmation.
CREATE FUNCTION p6one_delivery.validate_import(p_tenant uuid,p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE key text:=p_payload->>'templateKey';allowed text[];r jsonb;body jsonb;planned jsonb:='[]';row_number integer:=0;identity text;seen text[]:=ARRAY[]::text[];
BEGIN
 PERFORM p6one_delivery.guard(p_tenant,'commerce','WRITE');
 IF jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR length(p_payload::text)>100000 OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('templateKey','templateVersion','sourceFile','sourceHash','mapping','rows','sourceRows'))
 OR coalesce(p_payload->>'templateVersion','')<>'1' OR coalesce(p_payload->>'sourceHash','') !~ '^[a-f0-9]{64}$' OR btrim(coalesce(p_payload->>'sourceFile',''))='' OR length(p_payload->>'sourceFile')>200 OR p_payload->>'sourceFile' ~ '[\\/]'
 OR jsonb_typeof(p_payload->'rows') IS DISTINCT FROM 'array' OR jsonb_typeof(p_payload->'sourceRows') IS DISTINCT FROM 'array' OR jsonb_typeof(p_payload->'mapping') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'IMPORT_INVALID';END IF;
 IF jsonb_array_length(p_payload->'rows') NOT BETWEEN 1 AND 100 OR jsonb_array_length(p_payload->'sourceRows')<>jsonb_array_length(p_payload->'rows') OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(p_payload->'sourceRows') v WHERE v !~ '^\d{1,6}$' OR v::integer<1) OR (SELECT count(DISTINCT v) FROM jsonb_array_elements_text(p_payload->'sourceRows') v)<>jsonb_array_length(p_payload->'rows') THEN RAISE EXCEPTION 'IMPORT_INVALID';END IF;
 allowed:=CASE key WHEN 'ORGANIZATIONS' THEN ARRAY['id','legalName','tradeName','roles','email','phone','street','postalCode','city','region','country'] WHEN 'CONTACTS' THEN ARRAY['id','displayName','organizationId','jobTitle','email','phone'] WHEN 'OPPORTUNITIES' THEN ARRAY['id','title','clientId','description','amount','estimatedCost','probability','closeDate','currency'] END;
 IF allowed IS NULL THEN RAISE EXCEPTION 'IMPORT_TEMPLATE_PREVIEW_ONLY';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(p_payload->'mapping') m WHERE jsonb_typeof(m.value)<>'string' OR (m.value#>>'{}')='' OR NOT (m.value#>>'{}')=ANY(allowed)) OR (SELECT count(DISTINCT value) FROM jsonb_each_text(p_payload->'mapping'))<>(SELECT count(*) FROM jsonb_each_text(p_payload->'mapping')) THEN RAISE EXCEPTION 'IMPORT_INVALID';END IF;
 FOR r IN SELECT value FROM jsonb_array_elements(p_payload->'rows') LOOP
 row_number:=row_number+1;
 IF jsonb_typeof(r)<>'object' OR EXISTS(SELECT 1 FROM jsonb_each(r) cell WHERE jsonb_typeof(cell.value)<>'string' OR NOT cell.key=ANY(allowed) OR length(cell.value#>>'{}')>4000 OR NOT EXISTS(SELECT 1 FROM jsonb_each_text(p_payload->'mapping') m WHERE m.value=cell.key)) THEN RAISE EXCEPTION 'IMPORT_INVALID';END IF;
 IF btrim(coalesce(r->>'id',''))<>'' THEN RAISE EXCEPTION 'IMPORT_CREATE_ONLY';END IF;
 IF nullif(r->>'email','') IS NOT NULL AND r->>'email' !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RAISE EXCEPTION 'IMPORT_INVALID';END IF;
 IF key='ORGANIZATIONS' THEN
 IF btrim(coalesce(r->>'legalName',''))='' OR (nullif(r->>'country','') IS NOT NULL AND r->>'country' !~ '^[A-Z]{2}$') THEN RAISE EXCEPTION 'IMPORT_INVALID';END IF;
 identity:=lower(btrim(r->>'legalName'));IF EXISTS(SELECT 1 FROM public.external_organizations WHERE organization_id=p_tenant AND lower(btrim(legal_name))=identity) THEN RAISE EXCEPTION 'IMPORT_IDENTITY_CONFLICT';END IF;
 body:=jsonb_build_object('legalName',btrim(r->>'legalName'),'tradeName',nullif(r->>'tradeName',''),'roles',CASE WHEN btrim(coalesce(r->>'roles',''))='' THEN '[]'::jsonb ELSE to_jsonb(string_to_array(replace(r->>'roles',' ',''),',')) END,'email',nullif(r->>'email',''),'phone',nullif(r->>'phone',''),'status','ACTIVE','address',jsonb_strip_nulls(jsonb_build_object('street',nullif(r->>'street',''),'postalCode',nullif(r->>'postalCode',''),'city',nullif(r->>'city',''),'region',nullif(r->>'region',''),'country',nullif(r->>'country',''))));
 IF EXISTS(SELECT 1 FROM jsonb_array_elements_text(body->'roles') role_key WHERE role_key NOT IN ('prospect','client','supplier','partner','subcontractor','provider')) THEN RAISE EXCEPTION 'IMPORT_INVALID';END IF;
 planned:=planned||jsonb_build_array(jsonb_build_object('operation','CREATE_ORGANIZATION','body',body));
 ELSIF key='CONTACTS' THEN
 IF btrim(coalesce(r->>'displayName',''))='' THEN RAISE EXCEPTION 'IMPORT_INVALID';END IF;
 IF nullif(r->>'organizationId','') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.external_organizations WHERE id=(r->>'organizationId')::uuid AND organization_id=p_tenant AND status='ACTIVE') THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 identity:=lower(btrim(r->>'displayName'))||':'||coalesce(r->>'organizationId','');IF EXISTS(SELECT 1 FROM public.contacts WHERE organization_id=p_tenant AND lower(btrim(display_name))=lower(btrim(r->>'displayName')) AND external_organization_id IS NOT DISTINCT FROM nullif(r->>'organizationId','')::uuid) THEN RAISE EXCEPTION 'IMPORT_IDENTITY_CONFLICT';END IF;
 body:=jsonb_build_object('displayName',btrim(r->>'displayName'),'organizationId',nullif(r->>'organizationId',''),'jobTitle',nullif(r->>'jobTitle',''),'email',nullif(r->>'email',''),'phone',nullif(r->>'phone',''),'status','ACTIVE');
 planned:=planned||jsonb_build_array(jsonb_build_object('operation','CREATE_CONTACT','body',body));
 ELSE
 IF btrim(coalesce(r->>'title',''))='' OR coalesce(r->>'currency','') !~ '^[A-Z]{3}$' OR coalesce(r->>'amount','') !~ '^\d{1,12}(\.\d{1,2})?$' OR coalesce(r->>'probability','') !~ '^\d{1,3}$' OR (r->>'probability')::integer>100 OR (nullif(r->>'estimatedCost','') IS NOT NULL AND r->>'estimatedCost' !~ '^\d{1,12}(\.\d{1,2})?$') OR (nullif(r->>'closeDate','') IS NOT NULL AND r->>'closeDate' !~ '^\d{4}-\d{2}-\d{2}$') THEN RAISE EXCEPTION 'IMPORT_INVALID';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.external_organizations WHERE id=(r->>'clientId')::uuid AND organization_id=p_tenant AND status='ACTIVE') THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 identity:=lower(btrim(r->>'title'))||':'||(r->>'clientId');IF EXISTS(SELECT 1 FROM public.commercial_opportunities WHERE organization_id=p_tenant AND lower(btrim(title))=lower(btrim(r->>'title')) AND third_party_id=(r->>'clientId')::uuid) THEN RAISE EXCEPTION 'IMPORT_IDENTITY_CONFLICT';END IF;
 IF nullif(r->>'closeDate','') IS NOT NULL THEN PERFORM (r->>'closeDate')::date;END IF;
 body:=(r-'id')||jsonb_build_object('estimatedCost',nullif(r->>'estimatedCost',''),'closeDate',nullif(r->>'closeDate',''));planned:=planned||jsonb_build_array(jsonb_build_object('operation','CREATE_OPPORTUNITY','body',body));
 END IF;
 IF identity=ANY(seen) THEN RAISE EXCEPTION 'IMPORT_IDENTITY_CONFLICT';END IF;seen:=array_append(seen,identity);
 END LOOP;
 RETURN jsonb_build_object('valid',true,'rowsTotal',row_number,'rowsAccepted',row_number,'rowsRejected',0,'planned',planned);
END $$;
CREATE FUNCTION p6one_delivery.command(p_tenant uuid,p_operation text,p_request uuid,p_target uuid,p_payload jsonb,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE result jsonb;previous p6one_delivery.commands%ROWTYPE;g p6one_delivery.gate_reviews%ROWTYPE;t p6one_delivery.gate_templates%ROWTYPE;e jsonb;
 o public.commercial_opportunities%ROWTYPE;doc public.commercial_documents%ROWTYPE;order_doc public.commercial_documents%ROWTYPE;pj public.project_projects%ROWTYPE;delivery public.project_deliverables%ROWTYPE;client_date date;dp p6one_delivery.delivery_policies%ROWTYPE;cv p6one_delivery.costing_versions%ROWTYPE;ov p6one_delivery.order_versions%ROWTYPE;costing_totals jsonb;snapshot jsonb;number text;new_id uuid;mod text;import_check jsonb;import_links jsonb;import_result jsonb;import_index integer;
BEGIN
 mod:=CASE WHEN p_operation IN ('CREATE_PROJECT','DELIVERY_POLICY','SEND_DELIVERABLE','RECORD_DELIVERABLE_DECISION') THEN 'projects' ELSE 'commerce' END;
 IF p_operation IN ('SAVE_GATE','DECIDE_GATE') THEN
 SELECT * INTO g FROM p6one_delivery.gate_reviews WHERE id=p_target AND organization_id=p_tenant;
 IF g.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM p6one_delivery.target_guard(p_tenant,g.target_type,g.target_id,CASE WHEN p_operation='DECIDE_GATE' AND (SELECT kind FROM p6one_delivery.gate_templates WHERE id=g.template_id)<>'SELF_CHECK' THEN 'APPROVE' ELSE 'WRITE' END);
 PERFORM p6one_delivery.lock_target(p_tenant,g.target_type,g.target_id);
 SELECT * INTO g FROM p6one_delivery.gate_reviews WHERE id=p_target AND organization_id=p_tenant FOR UPDATE;
 ELSIF p_operation='START_GATE' THEN PERFORM p6one_delivery.target_guard(p_tenant,p_payload->>'targetType',p_target,'WRITE');PERFORM p6one_delivery.lock_target(p_tenant,p_payload->>'targetType',p_target);
 ELSIF p_operation IN ('CONFIGURE_NUMBERING','PUBLISH_GATE_TEMPLATE','CONFIGURE_MARGIN_POLICY') THEN PERFORM p6one_delivery.guard(p_tenant,'admin','ADMIN');
 ELSE PERFORM p6one_delivery.guard(p_tenant,mod,CASE WHEN p_operation IN ('ACCEPT_QUOTE','PUBLISH_COSTING_VERSION','PUBLISH_ORDER_VERSION','RECORD_DELIVERABLE_DECISION') THEN 'APPROVE' ELSE 'WRITE' END); END IF;
 IF p_request IS NULL OR p_operation IS NULL OR p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR length(p_payload::text)>100000 THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant::text||auth.uid()::text||p_request::text,0));
 SELECT * INTO previous FROM p6one_delivery.commands WHERE organization_id=p_tenant AND actor_id=auth.uid() AND request_id=p_request;
 IF FOUND THEN IF previous.operation<>p_operation OR previous.payload<>jsonb_build_object('target',p_target,'body',p_payload,'reason',p_reason) THEN RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT'; END IF;RETURN previous.result;END IF;
 IF btrim(coalesce(p_reason,''))='' THEN RAISE EXCEPTION 'REASON_REQUIRED'; END IF;
 CASE p_operation
 WHEN 'CONFIRM_IMPORT' THEN
 IF p_target IS NOT NULL THEN RAISE EXCEPTION 'IMPORT_INVALID';END IF;
 -- One lock serializes import identity checks; nested canonical commands retain all own guards.
 PERFORM pg_advisory_xact_lock(hashtextextended('import:'||p_tenant::text,0));
 IF EXISTS(SELECT 1 FROM p6one_delivery.import_batches WHERE organization_id=p_tenant AND source_hash=p_payload->>'sourceHash' AND template_key=p_payload->>'templateKey' AND mapping_fingerprint=md5((p_payload->'mapping')::text)) THEN RAISE EXCEPTION 'IMPORT_ALREADY_CONFIRMED';END IF;
 import_check:=p6one_delivery.validate_import(p_tenant,p_payload);new_id:=gen_random_uuid();import_links:='[]';import_index:=0;
 FOR e IN SELECT value FROM jsonb_array_elements(import_check->'planned') LOOP
 import_result:=p6one_delivery.command(p_tenant,e->>'operation',md5(p_request::text||':'||import_index::text)::uuid,NULL,e->'body',p_reason||' [Import '||new_id::text||']');
 import_links:=import_links||jsonb_build_array(jsonb_build_object('sourceRow',p_payload->'sourceRows'->import_index,'operation',e->>'operation','id',import_result->'id','number',import_result->'number'));import_index:=import_index+1;
 END LOOP;
 INSERT INTO p6one_delivery.import_batches(id,organization_id,actor_id,source_file,source_hash,template_key,template_version,rows_total,rows_accepted,mapping,source_rows,linked_objects,mapping_fingerprint)
 VALUES(new_id,p_tenant,auth.uid(),p_payload->>'sourceFile',p_payload->>'sourceHash',p_payload->>'templateKey',1,import_index,import_index,p_payload->'mapping',p_payload->'sourceRows',import_links,md5((p_payload->'mapping')::text));
 result:=jsonb_build_object('id',new_id,'rowsTotal',import_index,'rowsAccepted',import_index,'rowsRejected',0,'linkedObjects',import_links);
 WHEN 'CONFIGURE_MARGIN_POLICY' THEN
 IF (p_payload->>'greenFrom') IS NULL OR (p_payload->>'amberFrom') IS NULL OR (p_payload->>'greenFrom')::numeric>100 OR (p_payload->>'greenFrom')::numeric<=(p_payload->>'amberFrom')::numeric OR (p_payload->>'amberFrom')::numeric<0 OR (p_payload->>'greenFrom') !~ '^\d{1,3}(\.\d{1,2})?$' OR (p_payload->>'amberFrom') !~ '^\d{1,3}(\.\d{1,2})?$' THEN RAISE EXCEPTION 'INVALID_MARGIN_POLICY';END IF;
 PERFORM 1 FROM public.organizations WHERE id=p_tenant FOR UPDATE;
 INSERT INTO p6one_delivery.margin_policies(organization_id,version,green_from,amber_from,created_by)
 SELECT p_tenant,coalesce(max(version),1)+1,(p_payload->>'greenFrom')::numeric,(p_payload->>'amberFrom')::numeric,auth.uid() FROM p6one_delivery.margin_policies WHERE organization_id=p_tenant;
 result:=p6one_delivery.margin_policy(p_tenant);new_id:=p_tenant;
 WHEN 'CREATE_ORGANIZATION','UPDATE_ORGANIZATION' THEN
 IF btrim(coalesce(p_payload->>'legalName',''))='' OR jsonb_typeof(p_payload->'roles') IS DISTINCT FROM 'array' OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(p_payload->'roles')v WHERE v NOT IN ('prospect','client','supplier','partner','subcontractor','provider')) OR coalesce(p_payload->>'status','ACTIVE') NOT IN ('ACTIVE','PENDING','SUSPENDED','ARCHIVED') OR jsonb_typeof(p_payload->'address') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF p_operation='CREATE_ORGANIZATION' THEN
 INSERT INTO public.external_organizations(organization_id,legal_name,trade_name,roles,registration_identifier,vat_number,email,phone,address,status)
 VALUES(p_tenant,btrim(p_payload->>'legalName'),nullif(btrim(p_payload->>'tradeName'),''),ARRAY(SELECT DISTINCT jsonb_array_elements_text(p_payload->'roles')),nullif(btrim(p_payload->>'registrationIdentifier'),''),nullif(btrim(p_payload->>'vatNumber'),''),nullif(btrim(p_payload->>'email'),''),nullif(btrim(p_payload->>'phone'),''),p_payload->'address',coalesce(p_payload->>'status','ACTIVE')) RETURNING id INTO new_id;
 ELSE
 PERFORM 1 FROM public.external_organizations WHERE id=p_target AND organization_id=p_tenant FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 UPDATE public.external_organizations SET legal_name=btrim(p_payload->>'legalName'),trade_name=nullif(btrim(p_payload->>'tradeName'),''),roles=ARRAY(SELECT DISTINCT jsonb_array_elements_text(p_payload->'roles')),registration_identifier=nullif(btrim(p_payload->>'registrationIdentifier'),''),vat_number=nullif(btrim(p_payload->>'vatNumber'),''),email=nullif(btrim(p_payload->>'email'),''),phone=nullif(btrim(p_payload->>'phone'),''),address=coalesce(address,'{}')||p_payload->'address',status=coalesce(p_payload->>'status','ACTIVE'),updated_at=statement_timestamp() WHERE id=p_target AND organization_id=p_tenant;
 new_id:=p_target;END IF;result:=jsonb_build_object('id',new_id);
 WHEN 'CREATE_CONTACT','UPDATE_CONTACT' THEN
 IF btrim(coalesce(p_payload->>'displayName',''))='' OR coalesce(p_payload->>'status','ACTIVE') NOT IN ('ACTIVE','PENDING','SUSPENDED','ARCHIVED') THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF p_payload->>'organizationId' IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.external_organizations WHERE id=(p_payload->>'organizationId')::uuid AND organization_id=p_tenant AND status='ACTIVE') THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 IF p_operation='CREATE_CONTACT' THEN
 INSERT INTO public.contacts(organization_id,external_organization_id,display_name,job_title,email,phone,status) VALUES(p_tenant,(p_payload->>'organizationId')::uuid,btrim(p_payload->>'displayName'),nullif(btrim(p_payload->>'jobTitle'),''),nullif(btrim(p_payload->>'email'),''),nullif(btrim(p_payload->>'phone'),''),coalesce(p_payload->>'status','ACTIVE')) RETURNING id INTO new_id;
 ELSE
 PERFORM 1 FROM public.contacts WHERE id=p_target AND organization_id=p_tenant FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 UPDATE public.contacts SET external_organization_id=(p_payload->>'organizationId')::uuid,display_name=btrim(p_payload->>'displayName'),job_title=nullif(btrim(p_payload->>'jobTitle'),''),email=nullif(btrim(p_payload->>'email'),''),phone=nullif(btrim(p_payload->>'phone'),''),status=coalesce(p_payload->>'status','ACTIVE'),updated_at=statement_timestamp() WHERE id=p_target AND organization_id=p_tenant;
 new_id:=p_target;END IF;result:=jsonb_build_object('id',new_id);
 WHEN 'CONFIGURE_NUMBERING' THEN
 PERFORM p6one_delivery.guard(p_tenant,'admin','ADMIN');
 IF EXISTS(SELECT 1 FROM p6one_delivery.counters WHERE organization_id=p_tenant AND entity_type=p_payload->>'entity') THEN RAISE EXCEPTION 'NUMBERING_ALREADY_STARTED';END IF;
 INSERT INTO p6one_delivery.number_policies(organization_id,entity_type,prefix,padding,reset_policy)VALUES(p_tenant,p_payload->>'entity',p_payload->>'prefix',coalesce((p_payload->>'padding')::integer,6),coalesce(p_payload->>'reset','ANNUAL'))
 ON CONFLICT(organization_id,entity_type)DO UPDATE SET prefix=EXCLUDED.prefix,padding=EXCLUDED.padding,reset_policy=EXCLUDED.reset_policy;
 result:=jsonb_build_object('configured',true,'entity',p_payload->>'entity');
 WHEN 'PUBLISH_GATE_TEMPLATE' THEN
 IF NOT public.is_platform_superadmin() THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501';END IF;
 IF btrim(coalesce(p_payload->>'title',''))='' OR coalesce((p_payload->>'go')::numeric,80)>100 OR coalesce((p_payload->>'conditional')::numeric,60)<0 OR coalesce((p_payload->>'go')::numeric,80)<=coalesce((p_payload->>'conditional')::numeric,60) THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 PERFORM p6one_delivery.evaluate(p_payload->'criteria','[]',coalesce((p_payload->>'go')::numeric,80),coalesce((p_payload->>'conditional')::numeric,60));
 PERFORM pg_advisory_xact_lock(hashtextextended('gate-template:'||(p_payload->>'kind'),0));
 INSERT INTO p6one_delivery.gate_templates(kind,version,title,criteria,go_threshold,conditional_threshold,allow_waiver)
 SELECT p_payload->>'kind',coalesce(max(version),0)+1,btrim(p_payload->>'title'),p_payload->'criteria',coalesce((p_payload->>'go')::numeric,80),coalesce((p_payload->>'conditional')::numeric,60),coalesce((p_payload->>'allowWaiver')::boolean,false) FROM p6one_delivery.gate_templates WHERE kind=p_payload->>'kind' RETURNING id INTO new_id;
 result:=jsonb_build_object('id',new_id);
 WHEN 'CREATE_OPPORTUNITY' THEN
 IF btrim(coalesce(p_payload->>'title',''))='' OR coalesce((p_payload->>'probability')::integer,0) NOT BETWEEN 0 AND 100 OR coalesce((p_payload->>'amount')::numeric,0)<0 THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;
 IF p_payload->>'clientId' IS NULL THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.external_organizations WHERE id=(p_payload->>'clientId')::uuid AND organization_id=p_tenant) THEN RAISE EXCEPTION 'TENANT_DENIED'; END IF;
 number:=NULL;
 INSERT INTO public.commercial_opportunities(organization_id,title,third_party_id,probability_percent,estimated_revenue,status,stage,code,estimated_cost,currency,target_date,description)
 VALUES(p_tenant,btrim(p_payload->>'title'),(p_payload->>'clientId')::uuid,coalesce((p_payload->>'probability')::integer,0),coalesce((p_payload->>'amount')::numeric,0),'ACTIVE','qualification',number,(p_payload->>'estimatedCost')::numeric,coalesce(p_payload->>'currency','EUR'),(p_payload->>'closeDate')::date,p_payload->>'description') RETURNING id,code INTO new_id,number;
 result:=jsonb_build_object('id',new_id,'number',number);
 WHEN 'UPDATE_OPPORTUNITY' THEN
 PERFORM p6one_delivery.target_guard(p_tenant,'opportunity',p_target,'WRITE');
 IF btrim(coalesce(p_payload->>'title',''))='' OR coalesce((p_payload->>'probability')::integer,0) NOT BETWEEN 0 AND 100 OR coalesce((p_payload->>'amount')::numeric,0)<0 THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;
 UPDATE public.commercial_opportunities SET title=btrim(p_payload->>'title'),probability_percent=CASE WHEN p_payload?'probability' THEN (p_payload->>'probability')::integer ELSE probability_percent END,estimated_revenue=CASE WHEN p_payload?'amount' THEN coalesce((p_payload->>'amount')::numeric,0) ELSE estimated_revenue END,estimated_cost=CASE WHEN p_payload?'estimatedCost' THEN (p_payload->>'estimatedCost')::numeric ELSE estimated_cost END,target_date=CASE WHEN p_payload?'closeDate' THEN (p_payload->>'closeDate')::date ELSE target_date END,description=CASE WHEN p_payload?'description' THEN p_payload->>'description' ELSE description END,updated_at=statement_timestamp() WHERE id=p_target AND organization_id=p_tenant;
 new_id:=p_target;result:=jsonb_build_object('id',new_id);
 WHEN 'CREATE_COMMERCIAL_DOCUMENT' THEN
 IF coalesce(p_payload->>'type','') NOT IN ('quote','order','contract') OR btrim(coalesce(p_payload->>'title',''))='' OR p_payload->>'clientId' IS NULL OR p_payload->>'issuedOn' IS NULL OR p_payload->>'amount' IS NULL OR (p_payload->>'amount')::numeric<0 OR ((p_payload->>'validUntil')::date<(p_payload->>'issuedOn')::date) THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.external_organizations WHERE id=(p_payload->>'clientId')::uuid AND organization_id=p_tenant AND status='ACTIVE') THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 IF p_payload->>'opportunityId' IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.commercial_opportunities WHERE id=(p_payload->>'opportunityId')::uuid AND organization_id=p_tenant AND third_party_id=(p_payload->>'clientId')::uuid) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 INSERT INTO public.commercial_documents(organization_id,third_party_id,opportunity_id,document_type,reference,title,amount,issued_on,valid_until,status)
 VALUES(p_tenant,(p_payload->>'clientId')::uuid,(p_payload->>'opportunityId')::uuid,p_payload->>'type',NULL,btrim(p_payload->>'title'),(p_payload->>'amount')::numeric,(p_payload->>'issuedOn')::date,(p_payload->>'validUntil')::date,'PENDING') RETURNING id,reference INTO new_id,number;
 result:=jsonb_build_object('id',new_id,'number',number);
 WHEN 'UPDATE_COMMERCIAL_DOCUMENT','ACCEPT_QUOTE' THEN
 SELECT * INTO doc FROM public.commercial_documents WHERE id=p_target AND organization_id=p_tenant;
 IF doc.id IS NULL OR (p_operation='ACCEPT_QUOTE' AND doc.document_type<>'quote') THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 PERFORM p6one_delivery.lock_target(p_tenant,doc.document_type,doc.id);
 SELECT * INTO doc FROM public.commercial_documents WHERE id=p_target AND organization_id=p_tenant;
 IF doc.client_accepted_at IS NOT NULL THEN RAISE EXCEPTION 'ACCEPTED_DOCUMENT_IMMUTABLE';END IF;
 IF p_operation='UPDATE_COMMERCIAL_DOCUMENT' THEN
 IF btrim(coalesce(p_payload->>'title',''))='' OR p_payload->>'amount' IS NULL OR (p_payload->>'amount')::numeric<0 OR p_payload->>'issuedOn' IS NULL OR ((p_payload->>'validUntil')::date<(p_payload->>'issuedOn')::date) THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF EXISTS(SELECT 1 FROM p6one_delivery.gate_reviews WHERE organization_id=p_tenant AND target_id=doc.id AND target_type=doc.document_type AND decision IS NOT NULL) THEN RAISE EXCEPTION 'REVIEWED_DOCUMENT_IMMUTABLE';END IF;
 UPDATE public.commercial_documents SET title=btrim(p_payload->>'title'),amount=(p_payload->>'amount')::numeric,issued_on=(p_payload->>'issuedOn')::date,valid_until=(p_payload->>'validUntil')::date WHERE id=doc.id AND organization_id=p_tenant;
 ELSE
 IF btrim(coalesce(p_payload->>'evidenceReference',''))='' THEN RAISE EXCEPTION 'CLIENT_EVIDENCE_REQUIRED';END IF;
 IF doc.opportunity_id IS NULL OR doc.status IN ('ARCHIVED','REVOKED','SUSPENDED') OR (doc.valid_until IS NOT NULL AND doc.valid_until<current_date) THEN RAISE EXCEPTION 'QUOTE_NOT_ELIGIBLE';END IF;
 IF NOT p6one_delivery.gate_approved(p_tenant,'quote',doc.id,'QUOTE') THEN RAISE EXCEPTION 'QUOTE_REVIEW_REQUIRED';END IF;
 UPDATE public.commercial_documents SET client_accepted_at=statement_timestamp(),client_acceptance_reference=btrim(p_payload->>'evidenceReference'),status='ACTIVE' WHERE id=doc.id AND organization_id=p_tenant;
 END IF;
 new_id:=doc.id;result:=jsonb_build_object('id',new_id,'number',doc.reference,'clientAccepted',p_operation='ACCEPT_QUOTE');
 WHEN 'CREATE_PROJECT','CONVERT_OPPORTUNITY' THEN
 IF p_operation='CONVERT_OPPORTUNITY' THEN
 PERFORM p6one_delivery.target_guard(p_tenant,'opportunity',p_target,'WRITE');PERFORM p6one_delivery.guard(p_tenant,'projects','WRITE');
 SELECT * INTO o FROM public.commercial_opportunities WHERE id=p_target AND organization_id=p_tenant FOR UPDATE;
 SELECT * INTO pj FROM public.project_projects WHERE organization_id=p_tenant AND opportunity_id=o.id AND source_type='opportunity';
 IF FOUND THEN result:=jsonb_build_object('id',pj.id,'number',pj.code,'alreadyCreated',true); ELSE
 SELECT * INTO doc FROM public.commercial_documents c WHERE c.organization_id=p_tenant AND c.opportunity_id=o.id AND c.document_type='quote' AND c.client_accepted_at IS NOT NULL AND c.status='ACTIVE' AND (c.valid_until IS NULL OR c.valid_until>=current_date) AND p6one_delivery.gate_approved(p_tenant,'quote',c.id,'QUOTE') ORDER BY c.client_accepted_at DESC,c.id LIMIT 1 FOR UPDATE;
 -- Recheck after acquiring the quote lock: a concurrent newer review invalidates it.
 IF doc.id IS NOT NULL AND NOT p6one_delivery.gate_approved(p_tenant,'quote',doc.id,'QUOTE') THEN RAISE EXCEPTION 'AVV_NOT_READY';END IF;
 IF doc.id IS NULL OR NOT p6one_delivery.gate_approved(p_tenant,'opportunity',o.id,'AVV') THEN RAISE EXCEPTION 'AVV_NOT_READY'; END IF;
 SELECT r.economic_snapshot INTO snapshot FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates ht ON ht.id=r.template_id WHERE r.organization_id=p_tenant AND r.target_type='opportunity' AND r.target_id=o.id AND ht.kind='HANDOVER' ORDER BY r.revision DESC LIMIT 1;
 IF NOT p6one_delivery.gate_approved(p_tenant,'opportunity',o.id,'HANDOVER') OR snapshot->>'quote_id' IS DISTINCT FROM doc.id::text THEN RAISE EXCEPTION 'HANDOVER_NOT_READY';END IF;
 PERFORM p6one_delivery.lock_target(p_tenant,'order',(snapshot->>'order_id')::uuid);
 IF NOT p6one_delivery.handover_fresh(p_tenant,snapshot) THEN RAISE EXCEPTION 'HANDOVER_NOT_READY';END IF;
 number:=NULL;
 INSERT INTO public.project_projects(organization_id,code,name,description,project_origin,opportunity_id,opportunity_number,source_type,source_id,source_reference,source_snapshot,sold_amount,budget_amount,currency,start_date,end_date,client_name)
 VALUES(p_tenant,number,o.title,o.description,'COMMERCIAL',o.id,o.code,'opportunity',o.id,o.code,jsonb_build_object('opportunity_id',o.id,'opportunity_number',o.code,'third_party_id',o.third_party_id,'accepted_quote',to_jsonb(doc),'estimated_cost',o.estimated_cost,'estimated_revenue',o.estimated_revenue,'selling_price',doc.amount,'currency',o.currency,'margin',CASE WHEN o.estimated_cost IS NOT NULL THEN doc.amount-o.estimated_cost END,'linked_documents',coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.created_at,c.id) FROM public.commercial_documents c WHERE c.organization_id=p_tenant AND c.opportunity_id=o.id AND c.document_type IN ('order','contract')),'[]'),'captured_at',statement_timestamp()),doc.amount,o.estimated_cost,o.currency,(p_payload->>'startDate')::date,(p_payload->>'endDate')::date,(SELECT legal_name FROM public.external_organizations WHERE id=o.third_party_id AND organization_id=p_tenant)) RETURNING id,code INTO new_id,number;
 UPDATE public.project_projects SET budget_amount=(snapshot->'totals'->>'costMinor')::numeric/100,
 sold_amount=(snapshot->'order_totals'->>'saleMinor')::numeric/100,
 source_snapshot=source_snapshot||jsonb_build_object('handover',snapshot,'costing_version_id',snapshot->'costing_version_id','quote_version_id',snapshot->'quote_version_id','order_version_id',snapshot->'order_version_id','selling_price',(snapshot->'order_totals'->>'saleMinor')::numeric/100,'estimated_cost',(snapshot->'totals'->>'costMinor')::numeric/100,'margin',((snapshot->'order_totals'->>'saleMinor')::numeric-(snapshot->'totals'->>'costMinor')::numeric)/100,'cost_basis','REVIEWED_QUOTE_COSTING','scope',snapshot->'order_scope','commercial_terms',snapshot->'order_terms','order_variance',snapshot->'order_variance','planning',snapshot->'planning','assumptions',snapshot->'assumptions','risks',snapshot->'risks') WHERE id=new_id AND organization_id=p_tenant;
 result:=jsonb_build_object('id',new_id,'number',number,'sourceOpportunityId',o.id);END IF;
 ELSE
 IF btrim(coalesce(p_payload->>'title',''))='' OR coalesce(p_payload->>'origin','INTERNAL') NOT IN ('INTERNAL','R_AND_D','QUALITY','STRATEGIC','OTHER') THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;
 number:=NULL;
 INSERT INTO public.project_projects(organization_id,code,name,description,project_origin,currency,start_date,end_date) VALUES(p_tenant,number,btrim(p_payload->>'title'),p_payload->>'description',coalesce(p_payload->>'origin','INTERNAL'),coalesce(p_payload->>'currency','EUR'),(p_payload->>'startDate')::date,(p_payload->>'endDate')::date) RETURNING id,code INTO new_id,number;
 result:=jsonb_build_object('id',new_id,'number',number);END IF;
 WHEN 'CREATE_COSTING_VERSION' THEN
 PERFORM p6one_delivery.target_guard(p_tenant,'quote',p_target,'WRITE');PERFORM p6one_delivery.lock_target(p_tenant,'quote',p_target);
 SELECT * INTO doc FROM public.commercial_documents WHERE id=p_target AND organization_id=p_tenant;
 IF doc.client_accepted_at IS NOT NULL OR doc.status IN ('ARCHIVED','REVOKED','SUSPENDED') THEN RAISE EXCEPTION 'ACCEPTED_DOCUMENT_IMMUTABLE';END IF;
 IF btrim(coalesce(p_payload->>'scope',''))='' OR btrim(coalesce(p_payload->>'planning',''))='' OR jsonb_typeof(p_payload->'assumptions') IS DISTINCT FROM 'array' OR jsonb_typeof(p_payload->'risks') IS DISTINCT FROM 'array' OR EXISTS(SELECT 1 FROM jsonb_array_elements((p_payload->'assumptions')||(p_payload->'risks'))v WHERE jsonb_typeof(v)<>'string' OR btrim(v#>>'{}')='') THEN RAISE EXCEPTION 'INVALID_COSTING_VERSION';END IF;
 SELECT * INTO o FROM public.commercial_opportunities WHERE id=doc.opportunity_id AND organization_id=p_tenant;
 IF o.id IS NOT NULL AND NOT p6one_delivery.gate_approved(p_tenant,'opportunity',o.id,'QUALIFICATION') THEN RAISE EXCEPTION 'QUALIFICATION_REQUIRED';END IF;
 IF coalesce(p_payload->>'currency','') IS DISTINCT FROM coalesce(o.currency,'EUR') THEN RAISE EXCEPTION 'COSTING_CURRENCY_MISMATCH';END IF;
 costing_totals:=p6one_delivery.calculate_costing(p_tenant,p_payload->'lines',p_payload->>'currency');
 PERFORM p6one_delivery.validate_terms(coalesce(p_payload->'commercialTerms','{}'));
 INSERT INTO p6one_delivery.costing_versions(organization_id,quote_id,quote_version_id,version,currency,lines,scope,planning,assumptions,risks,totals,margin_policy,commercial_terms,created_by)
 SELECT p_tenant,doc.id,(SELECT id FROM p6one_delivery.quote_versions WHERE organization_id=p_tenant AND quote_id=doc.id ORDER BY version DESC LIMIT 1),coalesce(max(version),0)+1,p_payload->>'currency',p_payload->'lines',btrim(p_payload->>'scope'),btrim(p_payload->>'planning'),p_payload->'assumptions',p_payload->'risks',costing_totals,p6one_delivery.margin_policy(p_tenant),coalesce(p_payload->'commercialTerms','{}'),auth.uid() FROM p6one_delivery.costing_versions WHERE organization_id=p_tenant AND quote_id=doc.id RETURNING * INTO cv;
 new_id:=cv.id;result:=jsonb_build_object('id',cv.id,'quoteId',cv.quote_id,'version',cv.version,'status',cv.status,'totals',cv.totals);
 WHEN 'PUBLISH_COSTING_VERSION' THEN
 SELECT * INTO cv FROM p6one_delivery.costing_versions WHERE id=p_target AND organization_id=p_tenant;
 IF cv.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 PERFORM p6one_delivery.target_guard(p_tenant,'quote',cv.quote_id,'APPROVE');PERFORM p6one_delivery.lock_target(p_tenant,'quote',cv.quote_id);
 SELECT * INTO cv FROM p6one_delivery.costing_versions WHERE id=p_target AND organization_id=p_tenant FOR UPDATE;
 SELECT * INTO doc FROM public.commercial_documents WHERE id=cv.quote_id AND organization_id=p_tenant;
 IF cv.status<>'DRAFT' THEN RAISE EXCEPTION 'IMMUTABLE_COSTING_CREATE_NEW_VERSION';END IF;
 IF doc.client_accepted_at IS NOT NULL OR doc.status IN ('ARCHIVED','REVOKED','SUSPENDED') THEN RAISE EXCEPTION 'ACCEPTED_DOCUMENT_IMMUTABLE';END IF;
 IF cv.version<>(SELECT max(version) FROM p6one_delivery.costing_versions WHERE organization_id=p_tenant AND quote_id=cv.quote_id) THEN RAISE EXCEPTION 'STALE_COSTING_VERSION';END IF;
 IF doc.opportunity_id IS NOT NULL AND NOT p6one_delivery.gate_approved(p_tenant,'opportunity',doc.opportunity_id,'QUALIFICATION') THEN RAISE EXCEPTION 'QUALIFICATION_REQUIRED';END IF;
 costing_totals:=p6one_delivery.calculate_costing(p_tenant,cv.lines,cv.currency);
 IF cv.totals IS DISTINCT FROM costing_totals THEN RAISE EXCEPTION 'INVALID_COSTING_VERSION';END IF;
 IF doc.amount*100<>(cv.totals->>'saleMinor')::numeric THEN RAISE EXCEPTION 'COSTING_QUOTE_AMOUNT_MISMATCH';END IF;
 IF cv.quote_version_id IS DISTINCT FROM (SELECT id FROM p6one_delivery.quote_versions WHERE organization_id=p_tenant AND quote_id=cv.quote_id ORDER BY version DESC LIMIT 1) THEN RAISE EXCEPTION 'STALE_ECONOMIC_DOSSIER';END IF;
 UPDATE p6one_delivery.costing_versions SET status='PUBLISHED',published_by=auth.uid(),published_at=statement_timestamp() WHERE id=cv.id;
 new_id:=cv.id;result:=jsonb_build_object('id',cv.id,'quoteId',cv.quote_id,'version',cv.version,'status','PUBLISHED','totals',cv.totals);
 WHEN 'CREATE_ORDER_VERSION' THEN
 PERFORM p6one_delivery.target_guard(p_tenant,'order',p_target,'WRITE');
 SELECT * INTO cv FROM p6one_delivery.costing_versions WHERE id=(p_payload->>'costingVersionId')::uuid AND organization_id=p_tenant;
 IF cv.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 PERFORM p6one_delivery.lock_target(p_tenant,'quote',cv.quote_id);PERFORM p6one_delivery.lock_target(p_tenant,'order',p_target);
 SELECT * INTO order_doc FROM public.commercial_documents WHERE id=p_target AND organization_id=p_tenant AND document_type='order';
 SELECT * INTO doc FROM public.commercial_documents WHERE id=cv.quote_id AND organization_id=p_tenant;
 IF order_doc.opportunity_id IS DISTINCT FROM doc.opportunity_id OR order_doc.third_party_id IS DISTINCT FROM doc.third_party_id THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 snapshot:=p6one_delivery.economic_snapshot(p_tenant,'quote',doc.id,cv.id);
 IF order_doc.status IN ('ARCHIVED','REVOKED','SUSPENDED') THEN RAISE EXCEPTION 'ORDER_NOT_ELIGIBLE';END IF;
 costing_totals:=p6one_delivery.calculate_order(cv.id,p_payload->'lines',p_payload->>'scope',p_payload->'commercialTerms');
 IF order_doc.amount*100<>(costing_totals->'totals'->>'saleMinor')::numeric THEN RAISE EXCEPTION 'ORDER_AMOUNT_MISMATCH';END IF;
 INSERT INTO p6one_delivery.order_versions(organization_id,order_id,costing_version_id,version,lines,scope,commercial_terms,totals,variance,created_by)
 SELECT p_tenant,order_doc.id,cv.id,coalesce(max(version),0)+1,p_payload->'lines',btrim(p_payload->>'scope'),p_payload->'commercialTerms',costing_totals->'totals',costing_totals->'variance',auth.uid() FROM p6one_delivery.order_versions WHERE organization_id=p_tenant AND order_id=order_doc.id RETURNING * INTO ov;
 new_id:=ov.id;result:=jsonb_build_object('id',ov.id,'orderId',ov.order_id,'version',ov.version,'status',ov.status,'totals',ov.totals,'variance',ov.variance);
 WHEN 'PUBLISH_ORDER_VERSION' THEN
 SELECT * INTO ov FROM p6one_delivery.order_versions WHERE id=p_target AND organization_id=p_tenant;
 IF ov.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 SELECT * INTO cv FROM p6one_delivery.costing_versions WHERE id=ov.costing_version_id AND organization_id=p_tenant;
 PERFORM p6one_delivery.lock_target(p_tenant,'quote',cv.quote_id);PERFORM p6one_delivery.lock_target(p_tenant,'order',ov.order_id);
 SELECT * INTO ov FROM p6one_delivery.order_versions WHERE id=p_target AND organization_id=p_tenant FOR UPDATE;
 snapshot:=p6one_delivery.economic_snapshot(p_tenant,'quote',cv.quote_id,cv.id);
 SELECT * INTO order_doc FROM public.commercial_documents WHERE id=ov.order_id AND organization_id=p_tenant;
 IF ov.status<>'DRAFT' OR ov.version<>(SELECT max(version) FROM p6one_delivery.order_versions WHERE organization_id=p_tenant AND order_id=ov.order_id) THEN RAISE EXCEPTION 'STALE_ORDER_VERSION';END IF;
 costing_totals:=p6one_delivery.calculate_order(cv.id,ov.lines,ov.scope,ov.commercial_terms);
 IF order_doc.status IN ('ARCHIVED','REVOKED','SUSPENDED') OR order_doc.amount*100<>(costing_totals->'totals'->>'saleMinor')::numeric OR ov.totals<>costing_totals->'totals' OR ov.variance<>costing_totals->'variance' THEN RAISE EXCEPTION 'ORDER_AMOUNT_MISMATCH';END IF;
 UPDATE p6one_delivery.order_versions SET status='PUBLISHED',published_at=statement_timestamp(),published_by=auth.uid() WHERE id=ov.id;
 new_id:=ov.id;result:=jsonb_build_object('id',ov.id,'orderId',ov.order_id,'version',ov.version,'status','PUBLISHED','variance',ov.variance);
 WHEN 'START_GATE' THEN
 SELECT * INTO t FROM p6one_delivery.gate_templates WHERE id=(p_payload->>'templateId')::uuid;
 IF t.id IS NULL THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 IF NOT ((p_payload->>'targetType'='opportunity' AND t.kind IN ('QUALIFICATION','AVV','HANDOVER')) OR (p_payload->>'targetType'='quote' AND t.kind='QUOTE') OR (p_payload->>'targetType'='order' AND t.kind='ORDER') OR (p_payload->>'targetType'='project' AND t.kind IN ('LAUNCH','DESIGN','READY_FOR_DELIVERY','CLOSURE')) OR (p_payload->>'targetType'='deliverable' AND t.kind IN ('SELF_CHECK','CROSS_CHECK','MANAGER_APPROVAL','QUALITY_APPROVAL'))) THEN RAISE EXCEPTION 'GATE_TARGET_MISMATCH'; END IF;
 IF t.kind IN ('DESIGN','READY_FOR_DELIVERY','CLOSURE') THEN snapshot:=p6one_delivery.project_gate_snapshot(p_tenant,p_target,t.kind);END IF;
 IF t.kind IN ('AVV','QUOTE','HANDOVER') THEN snapshot:=p6one_delivery.economic_snapshot(p_tenant,p_payload->>'targetType',p_target,(p_payload->>'costingVersionId')::uuid);END IF;
 IF t.kind='ORDER' THEN snapshot:=p6one_delivery.order_snapshot(p_tenant,p_target);END IF;
 IF t.kind='HANDOVER' THEN
 SELECT * INTO order_doc FROM public.commercial_documents WHERE id=(p_payload->>'orderId')::uuid AND organization_id=p_tenant AND document_type='order' AND opportunity_id=p_target;
 IF order_doc.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 PERFORM p6one_delivery.lock_target(p_tenant,'order',order_doc.id);
 SELECT * INTO order_doc FROM public.commercial_documents WHERE id=order_doc.id AND organization_id=p_tenant;
 snapshot:=p6one_delivery.order_snapshot(p_tenant,order_doc.id);
 IF snapshot->>'costing_version_id' IS DISTINCT FROM p_payload->>'costingVersionId' THEN RAISE EXCEPTION 'STALE_ECONOMIC_DOSSIER';END IF;
 IF NOT p6one_delivery.handover_fresh(p_tenant,snapshot) THEN RAISE EXCEPTION 'HANDOVER_NOT_READY';END IF;
 END IF;
 INSERT INTO p6one_delivery.gate_reviews(organization_id,template_id,target_type,target_id,owner_id,criteria,economic_snapshot) VALUES(p_tenant,t.id,p_payload->>'targetType',p_target,auth.uid(),t.criteria,snapshot) RETURNING id INTO new_id;
 result:=jsonb_build_object('id',new_id);
 WHEN 'SAVE_GATE','DECIDE_GATE' THEN
 IF g.decision IS NOT NULL THEN RAISE EXCEPTION 'IMMUTABLE_DECISION_START_NEW_REVIEW'; END IF;
 SELECT * INTO t FROM p6one_delivery.gate_templates WHERE id=g.template_id;
 IF p_operation='SAVE_GATE' THEN
 e:=p6one_delivery.evaluate(g.criteria,p_payload->'answers',t.go_threshold,t.conditional_threshold);
 UPDATE p6one_delivery.gate_reviews SET answers=p_payload->'answers',score=(e->>'score')::numeric,recommendation=e->>'recommendation',updated_at=statement_timestamp() WHERE id=g.id;
 ELSE
 IF t.kind IN ('DESIGN','READY_FOR_DELIVERY','CLOSURE') THEN
 IF g.economic_snapshot IS DISTINCT FROM p6one_delivery.project_gate_snapshot(p_tenant,g.target_id,t.kind) THEN RAISE EXCEPTION 'STALE_PROJECT_DOSSIER';END IF;
 IF p_payload->>'decision'<>'NO_GO' AND NOT p6one_delivery.project_gate_ready(p_tenant,g.target_id,t.kind) THEN RAISE EXCEPTION 'PROJECT_GATE_NOT_READY';END IF;
 END IF;
 IF t.kind IN ('AVV','QUOTE','ORDER','HANDOVER') THEN
 PERFORM p6one_delivery.lock_target(p_tenant,'quote',(g.economic_snapshot->>'quote_id')::uuid);
 IF NOT p6one_delivery.economic_fresh(p_tenant,g.economic_snapshot) THEN RAISE EXCEPTION 'STALE_ECONOMIC_DOSSIER';END IF;
 IF t.kind='ORDER' THEN
 PERFORM p6one_delivery.lock_target(p_tenant,'order',g.target_id);
 IF NOT p6one_delivery.order_fresh(p_tenant,g.economic_snapshot) THEN RAISE EXCEPTION 'STALE_ORDER_VERSION';END IF;
 IF g.economic_snapshot->'order_variance'->>'status'='CRITICAL_VARIANCE' AND p_payload->>'decision'<>'NO_GO' AND NOT(t.allow_waiver AND coalesce((p_payload->>'override')::boolean,false)) THEN RAISE EXCEPTION 'CRITICAL_ORDER_VARIANCE';END IF;
 END IF;
 IF t.kind='HANDOVER' THEN
 PERFORM p6one_delivery.lock_target(p_tenant,'order',(g.economic_snapshot->>'order_id')::uuid);
 IF NOT p6one_delivery.handover_fresh(p_tenant,g.economic_snapshot) THEN RAISE EXCEPTION 'HANDOVER_NOT_READY';END IF;
 END IF;
 END IF;
 IF coalesce((p_payload->>'override')::boolean,false) AND NOT t.allow_waiver THEN RAISE EXCEPTION 'WAIVER_NOT_ALLOWED';END IF;
 e:=p6one_delivery.evaluate(g.criteria,g.answers,t.go_threshold,t.conditional_threshold);
 IF p_payload->>'decision' NOT IN ('GO','CONDITIONAL_GO','NO_GO') OR p_payload->>'decision' IS NULL THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF (e->>'missing')::integer>0 OR (e->>'score' IS NULL AND p_payload->>'decision'<>'NO_GO') THEN RAISE EXCEPTION 'GATE_INCOMPLETE'; END IF;
 IF (e->>'blockers')::integer>0 AND p_payload->>'decision'<>'NO_GO' AND NOT(t.allow_waiver AND coalesce((p_payload->>'override')::boolean,false)) THEN RAISE EXCEPTION 'CRITICAL_BLOCKER'; END IF;
 IF p_payload->>'decision'<>(CASE e->>'recommendation' WHEN 'GO_RECOMMENDED' THEN 'GO' WHEN 'CONDITIONAL_GO' THEN 'CONDITIONAL_GO' ELSE 'NO_GO' END) AND NOT coalesce((p_payload->>'override')::boolean,false) THEN RAISE EXCEPTION 'OVERRIDE_REQUIRED'; END IF;
 IF g.target_type='deliverable' THEN
 SELECT * INTO dp FROM p6one_delivery.delivery_policies WHERE deliverable_id=g.target_id AND organization_id=p_tenant;
 IF dp.deliverable_id IS NULL THEN RAISE EXCEPTION 'DELIVERY_POLICY_REQUIRED'; END IF;
 IF (t.kind='SELF_CHECK' AND auth.uid()<>dp.producer_id) OR (t.kind='CROSS_CHECK' AND dp.segregated AND auth.uid()=dp.producer_id) THEN RAISE EXCEPTION 'SEGREGATION_DENIED' USING ERRCODE='42501'; END IF;
 IF p_payload->>'decision'='GO' AND EXISTS(SELECT 1 FROM jsonb_array_elements(g.answers) a WHERE a->>'result'='KO') THEN RAISE EXCEPTION 'CORRECTION_REQUIRED'; END IF;
 END IF;
 UPDATE p6one_delivery.gate_reviews SET decision=p_payload->>'decision',reviewer_id=auth.uid(),reason=btrim(p_reason),waiver=coalesce((p_payload->>'override')::boolean,false),decided_at=statement_timestamp(),updated_at=statement_timestamp() WHERE id=g.id;
 END IF;new_id:=g.id;result:=e||jsonb_build_object('id',g.id);
 WHEN 'DELIVERY_POLICY' THEN
 PERFORM p6one_delivery.target_guard(p_tenant,'deliverable',p_target,'ADMIN');
 IF NOT EXISTS(SELECT 1 FROM public.organization_members WHERE organization_id=p_tenant AND user_id=(p_payload->>'producerId')::uuid AND status='active') THEN RAISE EXCEPTION 'TENANT_DENIED'; END IF;
 IF EXISTS(SELECT 1 FROM p6one_delivery.delivery_policies WHERE deliverable_id=p_target) THEN RAISE EXCEPTION 'IMMUTABLE_DELIVERY_POLICY'; END IF;
 INSERT INTO p6one_delivery.delivery_policies(deliverable_id,organization_id,producer_id,required_levels,segregated) VALUES(p_target,p_tenant,(p_payload->>'producerId')::uuid,ARRAY(SELECT jsonb_array_elements_text(p_payload->'requiredLevels')),coalesce((p_payload->>'segregated')::boolean,true));
 new_id:=p_target;result:=jsonb_build_object('id',new_id);
 WHEN 'RECORD_DELIVERABLE_DECISION' THEN
 PERFORM p6one_delivery.target_guard(p_tenant,'deliverable',p_target,'APPROVE');PERFORM p6one_delivery.lock_target(p_tenant,'deliverable',p_target);
 SELECT * INTO delivery FROM public.project_deliverables WHERE id=p_target AND organization_id=p_tenant FOR UPDATE;
 IF delivery.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 IF delivery.internal_validation_status<>'SENT_TO_CLIENT' OR delivery.archived_at IS NOT NULL THEN RAISE EXCEPTION 'DELIVERY_NOT_TRANSMITTED';END IF;
 IF delivery.accepted_date IS NOT NULL OR coalesce(btrim(delivery.acceptance_decision),'')<>'' THEN RAISE EXCEPTION 'IMMUTABLE_CLIENT_DECISION';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('decision','decidedOn','evidenceReference','approverName','comment','rejectionReason')) OR coalesce(p_payload->>'decision','') NOT IN ('accepted','rejected') OR EXISTS(SELECT 1 FROM jsonb_each(p_payload) kv WHERE kv.key IN ('comment','rejectionReason') AND jsonb_typeof(kv.value) IS DISTINCT FROM 'string') THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF jsonb_typeof(p_payload->'evidenceReference') IS DISTINCT FROM 'string' OR btrim(coalesce(p_payload->>'evidenceReference',''))='' OR length(p_payload->>'evidenceReference')>2000 THEN RAISE EXCEPTION 'CLIENT_EVIDENCE_REQUIRED';END IF;
 IF jsonb_typeof(p_payload->'approverName') IS DISTINCT FROM 'string' OR btrim(coalesce(p_payload->>'approverName',''))='' OR length(p_payload->>'approverName')>160 OR coalesce(p_payload->>'decidedOn','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 BEGIN client_date:=(p_payload->>'decidedOn')::date;EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN RAISE EXCEPTION 'VALIDATION_ERROR';END;
 IF client_date>current_date OR (delivery.actual_delivery_date IS NOT NULL AND client_date<delivery.actual_delivery_date) OR (p_payload->>'decision'='rejected' AND btrim(coalesce(p_payload->>'rejectionReason',''))='') OR length(coalesce(p_payload->>'comment',''))>2000 OR length(coalesce(p_payload->>'rejectionReason',''))>2000 THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 UPDATE public.project_deliverables SET acceptance_decision=p_payload->>'decision',accepted_date=CASE WHEN p_payload->>'decision'='accepted' THEN client_date END,approver_name=btrim(p_payload->>'approverName'),acceptance_comment='Preuve : '||btrim(p_payload->>'evidenceReference')||chr(10)||coalesce(p_payload->>'comment',''),rejection_reason=CASE WHEN p_payload->>'decision'='rejected' THEN btrim(p_payload->>'rejectionReason') END WHERE id=delivery.id;
 new_id:=delivery.id;result:=jsonb_build_object('id',new_id,'decision',p_payload->>'decision','decidedOn',client_date);
 WHEN 'SEND_DELIVERABLE' THEN
 PERFORM p6one_delivery.target_guard(p_tenant,'deliverable',p_target,'SHARE');
 UPDATE public.project_deliverables SET internal_validation_status='SENT_TO_CLIENT',actual_delivery_date=current_date WHERE id=p_target AND organization_id=p_tenant;
 IF btrim(coalesce(p_payload->>'evidenceReference',''))='' THEN RAISE EXCEPTION 'CLIENT_TRANSMISSION_EVIDENCE_REQUIRED';END IF;
 new_id:=p_target;result:=jsonb_build_object('id',new_id,'status','SENT_TO_CLIENT');
 ELSE RAISE EXCEPTION 'UNSUPPORTED_OPERATION'; END CASE;
 PERFORM p6one_delivery.audit(p_tenant,p_operation,CASE WHEN g.id IS NOT NULL THEN 'gate_review' WHEN ov.id IS NOT NULL THEN 'order_version' WHEN cv.id IS NOT NULL THEN 'costing_version' WHEN p_operation IN ('CREATE_ORGANIZATION','UPDATE_ORGANIZATION') THEN 'external_organization' WHEN p_operation IN ('CREATE_CONTACT','UPDATE_CONTACT') THEN 'contact' WHEN p_operation IN ('CREATE_COMMERCIAL_DOCUMENT','UPDATE_COMMERCIAL_DOCUMENT','ACCEPT_QUOTE') THEN 'commercial_document' ELSE lower(p_operation) END,coalesce(new_id,(result->>'id')::uuid),jsonb_build_object('reason',btrim(p_reason),'target',p_target,'result',result,'before_answers',g.answers,'after_answers',p_payload->'answers','template_id',g.template_id,'client_evidence_reference',CASE WHEN p_operation IN ('ACCEPT_QUOTE','SEND_DELIVERABLE','RECORD_DELIVERABLE_DECISION') THEN btrim(p_payload->>'evidenceReference') END,'document_before',CASE WHEN doc.id IS NOT NULL THEN to_jsonb(doc) END,'costing_version',CASE WHEN cv.id IS NOT NULL THEN cv.version END,'margin_policy',CASE WHEN cv.id IS NOT NULL THEN cv.margin_policy END));
 INSERT INTO p6one_delivery.commands VALUES(p_tenant,auth.uid(),p_request,p_operation,jsonb_build_object('target',p_target,'body',p_payload,'reason',p_reason),result,statement_timestamp());
 RETURN result;END $$;
CREATE FUNCTION p6one_delivery.prevent_unapproved_send() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p p6one_delivery.delivery_policies%ROWTYPE;level text; BEGIN
 SELECT * INTO p FROM p6one_delivery.delivery_policies WHERE deliverable_id=NEW.id AND organization_id=NEW.organization_id;
 IF (NEW.internal_validation_status='SENT_TO_CLIENT' AND (TG_OP='INSERT' OR OLD.internal_validation_status IS DISTINCT FROM NEW.internal_validation_status))
 OR (NEW.status IN ('sent','SENT_TO_CLIENT','delivered') AND (TG_OP='INSERT' OR OLD.status IS DISTINCT FROM NEW.status))
 OR (NEW.actual_delivery_date IS NOT NULL AND (TG_OP='INSERT' OR OLD.actual_delivery_date IS NULL)) THEN
 -- A project which explicitly started a delivery-readiness review must finish
 -- its CURRENT review. Existing per-deliverable policies remain mandatory.
 PERFORM 1 FROM public.project_projects WHERE id=NEW.project_id AND organization_id=NEW.organization_id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id WHERE r.organization_id=NEW.organization_id AND r.target_type='project' AND r.target_id=NEW.project_id AND t.kind='READY_FOR_DELIVERY') AND NOT p6one_delivery.gate_approved(NEW.organization_id,'project',NEW.project_id,'READY_FOR_DELIVERY') THEN RAISE EXCEPTION 'PROJECT_GATE_NOT_READY';END IF;
 IF p.deliverable_id IS NULL THEN
 IF NEW.internal_validation_status='SENT_TO_CLIENT' THEN RAISE EXCEPTION 'DELIVERY_POLICY_REQUIRED'; END IF;
 ELSE
 FOREACH level IN ARRAY p.required_levels LOOP
 IF NOT p6one_delivery.gate_approved(NEW.organization_id,'deliverable',NEW.id,level,p.producer_id,p.segregated) THEN RAISE EXCEPTION 'DELIVERY_NOT_APPROVED'; END IF;
 END LOOP; END IF; END IF;
 IF TG_OP='UPDATE' AND OLD.organization_id IS DISTINCT FROM NEW.organization_id THEN RAISE EXCEPTION 'TENANT_IMMUTABLE'; END IF;
 RETURN NEW;END $$;
CREATE TRIGGER lot6b_delivery_send_guard BEFORE INSERT OR UPDATE ON public.project_deliverables FOR EACH ROW EXECUTE FUNCTION p6one_delivery.prevent_unapproved_send();
CREATE FUNCTION p6one_delivery.number_new_object() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM p6one_delivery.guard(NEW.organization_id,CASE WHEN TG_TABLE_NAME IN ('commercial_opportunities','commercial_documents') THEN 'commerce' ELSE 'projects' END,'WRITE');
 IF TG_TABLE_NAME='commercial_opportunities' THEN NEW.code:=p6one_delivery.next_number(NEW.organization_id,'opportunity');
 ELSIF TG_TABLE_NAME='commercial_documents' THEN NEW.reference:=p6one_delivery.next_number(NEW.organization_id,NEW.document_type);
 ELSE
 IF NEW.status IN ('active','in_progress') THEN RAISE EXCEPTION 'PROJECT_LAUNCH_NOT_APPROVED'; END IF;
 NEW.code:=p6one_delivery.next_number(NEW.organization_id,'project'); END IF;
 RETURN NEW;END $$;
CREATE TRIGGER lot6b_opportunity_number BEFORE INSERT ON public.commercial_opportunities FOR EACH ROW EXECUTE FUNCTION p6one_delivery.number_new_object();
CREATE TRIGGER lot6b_project_number BEFORE INSERT ON public.project_projects FOR EACH ROW EXECUTE FUNCTION p6one_delivery.number_new_object();
CREATE TRIGGER lot6b_commercial_document_number BEFORE INSERT ON public.commercial_documents FOR EACH ROW EXECUTE FUNCTION p6one_delivery.number_new_object();
-- Enforce the same target ownership and review/acceptance rules on direct table writes.
CREATE FUNCTION p6one_delivery.commercial_document_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF TG_OP='DELETE' THEN
 PERFORM p6one_delivery.guard(OLD.organization_id,'commerce','WRITE');
 IF OLD.client_accepted_at IS NOT NULL THEN RAISE EXCEPTION 'ACCEPTED_DOCUMENT_IMMUTABLE';END IF;
 IF EXISTS(SELECT 1 FROM p6one_delivery.gate_reviews WHERE organization_id=OLD.organization_id AND target_id=OLD.id AND target_type=OLD.document_type) THEN RAISE EXCEPTION 'REVIEWED_DOCUMENT_IMMUTABLE';END IF;
 RETURN OLD;END IF;
 IF TG_OP='UPDATE' AND (OLD.organization_id IS DISTINCT FROM NEW.organization_id OR OLD.document_type IS DISTINCT FROM NEW.document_type OR OLD.reference IS DISTINCT FROM NEW.reference) THEN RAISE EXCEPTION 'DOCUMENT_IDENTITY_IMMUTABLE';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.external_organizations WHERE id=NEW.third_party_id AND organization_id=NEW.organization_id) OR (NEW.opportunity_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.commercial_opportunities WHERE id=NEW.opportunity_id AND organization_id=NEW.organization_id AND third_party_id=NEW.third_party_id)) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 IF NEW.amount<0 OR NEW.valid_until<NEW.issued_on THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF TG_OP='INSERT' AND NEW.client_accepted_at IS NOT NULL THEN RAISE EXCEPTION 'QUOTE_REVIEW_REQUIRED';END IF;
 IF TG_OP='UPDATE' THEN
 IF OLD.client_accepted_at IS NOT NULL AND to_jsonb(OLD) IS DISTINCT FROM to_jsonb(NEW) THEN RAISE EXCEPTION 'ACCEPTED_DOCUMENT_IMMUTABLE';END IF;
 IF (OLD.title,OLD.amount,OLD.issued_on,OLD.valid_until,OLD.third_party_id,OLD.opportunity_id) IS DISTINCT FROM (NEW.title,NEW.amount,NEW.issued_on,NEW.valid_until,NEW.third_party_id,NEW.opportunity_id) AND EXISTS(SELECT 1 FROM p6one_delivery.gate_reviews WHERE organization_id=OLD.organization_id AND target_id=OLD.id AND target_type=OLD.document_type AND decision IS NOT NULL) THEN RAISE EXCEPTION 'REVIEWED_DOCUMENT_IMMUTABLE';END IF;
 IF OLD.client_accepted_at IS NULL AND NEW.client_accepted_at IS NOT NULL THEN
 -- Direct table writes take their row lock before this trigger. A conflicting
 -- lock order may abort with 40P01, but cannot validate stale qualification.
 IF NEW.opportunity_id IS NOT NULL THEN PERFORM p6one_delivery.lock_target(NEW.organization_id,'opportunity',NEW.opportunity_id);END IF;
 PERFORM p6one_delivery.guard(NEW.organization_id,'commerce','APPROVE');
 IF btrim(coalesce(NEW.client_acceptance_reference,''))='' THEN RAISE EXCEPTION 'CLIENT_EVIDENCE_REQUIRED';END IF;
 IF NEW.document_type<>'quote' OR NEW.opportunity_id IS NULL OR NEW.status IN ('ARCHIVED','REVOKED','SUSPENDED') OR NEW.valid_until<current_date OR NOT p6one_delivery.gate_approved(NEW.organization_id,'quote',NEW.id,'QUOTE') THEN RAISE EXCEPTION 'QUOTE_REVIEW_REQUIRED';END IF;
 NEW.client_accepted_at:=statement_timestamp();
 PERFORM p6one_delivery.audit(NEW.organization_id,'CLIENT_ACCEPTANCE','commercial_document',NEW.id,jsonb_build_object('source_operation','TABLE_GUARD','accepted_at',NEW.client_accepted_at,'client_evidence_reference',NEW.client_acceptance_reference));
 END IF;END IF;RETURN NEW;END $$;
CREATE TRIGGER lot6b_commercial_document_guard BEFORE INSERT OR UPDATE OR DELETE ON public.commercial_documents FOR EACH ROW EXECUTE FUNCTION p6one_delivery.commercial_document_guard();
CREATE FUNCTION p6one_delivery.contact_tenant_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF TG_OP='UPDATE' AND OLD.organization_id IS DISTINCT FROM NEW.organization_id THEN RAISE EXCEPTION 'TENANT_IMMUTABLE';END IF;
 PERFORM p6one_delivery.guard(NEW.organization_id,'commerce','WRITE');
 IF NEW.external_organization_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.external_organizations WHERE id=NEW.external_organization_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 RETURN NEW;END $$;
CREATE TRIGGER lot6b_contact_tenant_guard BEFORE INSERT OR UPDATE ON public.contacts FOR EACH ROW EXECUTE FUNCTION p6one_delivery.contact_tenant_guard();
CREATE FUNCTION p6one_delivery.opportunity_review_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM p6one_delivery.guard(OLD.organization_id,'commerce','WRITE');
 IF TG_OP='UPDATE' THEN
 IF OLD.organization_id IS DISTINCT FROM NEW.organization_id THEN RAISE EXCEPTION 'TENANT_IMMUTABLE';END IF;
 IF NEW.third_party_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.external_organizations WHERE id=NEW.third_party_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 IF (OLD.title,OLD.third_party_id,OLD.estimated_revenue,OLD.estimated_cost,OLD.currency,OLD.probability_percent,OLD.target_date,OLD.description) IS DISTINCT FROM (NEW.title,NEW.third_party_id,NEW.estimated_revenue,NEW.estimated_cost,NEW.currency,NEW.probability_percent,NEW.target_date,NEW.description) AND EXISTS(SELECT 1 FROM p6one_delivery.gate_reviews WHERE organization_id=OLD.organization_id AND target_type='opportunity' AND target_id=OLD.id AND decision IS NOT NULL AND template_id IN (SELECT id FROM p6one_delivery.gate_templates WHERE kind IN ('AVV','HANDOVER'))) THEN RAISE EXCEPTION 'REVIEWED_OPPORTUNITY_IMMUTABLE';END IF;
 RETURN NEW;
 ELSE
 IF EXISTS(SELECT 1 FROM p6one_delivery.gate_reviews WHERE organization_id=OLD.organization_id AND target_type='opportunity' AND target_id=OLD.id) THEN RAISE EXCEPTION 'REVIEWED_OPPORTUNITY_IMMUTABLE';END IF;
 RETURN OLD;END IF;END $$;
CREATE TRIGGER lot6b_opportunity_review_guard BEFORE UPDATE OR DELETE ON public.commercial_opportunities FOR EACH ROW EXECUTE FUNCTION p6one_delivery.opportunity_review_guard();
CREATE FUNCTION p6one_delivery.prevent_unready_launch() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF OLD.organization_id IS DISTINCT FROM NEW.organization_id THEN RAISE EXCEPTION 'TENANT_IMMUTABLE'; END IF;
 IF NEW.status IN ('active','in_progress') AND OLD.status IS DISTINCT FROM NEW.status THEN
 IF NOT p6one_delivery.gate_approved(NEW.organization_id,'project',NEW.id,'LAUNCH') THEN RAISE EXCEPTION 'PROJECT_LAUNCH_NOT_APPROVED'; END IF;
 IF NEW.project_origin='COMMERCIAL' AND NOT EXISTS(SELECT 1 FROM public.commercial_documents c WHERE c.organization_id=NEW.organization_id AND c.opportunity_id=NEW.opportunity_id AND c.document_type='order' AND c.status NOT IN ('ARCHIVED','REVOKED','SUSPENDED') AND p6one_delivery.gate_approved(NEW.organization_id,'order',c.id,'ORDER')) THEN RAISE EXCEPTION 'ORDER_REVIEW_REQUIRED';END IF;
 END IF;RETURN NEW;END $$;
CREATE TRIGGER lot6b_project_launch_guard BEFORE UPDATE ON public.project_projects FOR EACH ROW EXECUTE FUNCTION p6one_delivery.prevent_unready_launch();
-- The existing acceptance fields remain canonical; direct writes obey the same rule.
CREATE FUNCTION p6one_delivery.deliverable_client_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF TG_OP='INSERT' THEN
 IF NEW.accepted_date IS NOT NULL OR btrim(coalesce(NEW.acceptance_decision,''))<>'' OR btrim(coalesce(NEW.acceptance_comment,''))<>'' OR btrim(coalesce(NEW.approver_name,''))<>'' OR btrim(coalesce(NEW.rejection_reason,''))<>'' THEN RAISE EXCEPTION 'DELIVERY_NOT_TRANSMITTED';END IF;
 RETURN NEW;END IF;
 IF TG_OP='DELETE' THEN
 IF OLD.accepted_date IS NOT NULL OR btrim(coalesce(OLD.acceptance_decision,''))<>'' THEN RAISE EXCEPTION 'IMMUTABLE_CLIENT_DECISION';END IF;
 RETURN OLD;END IF;
 IF (OLD.accepted_date IS NOT NULL OR btrim(coalesce(OLD.acceptance_decision,''))<>'') AND ROW(OLD.organization_id,OLD.project_id,OLD.id) IS DISTINCT FROM ROW(NEW.organization_id,NEW.project_id,NEW.id) THEN RAISE EXCEPTION 'IMMUTABLE_CLIENT_DECISION';END IF;
 IF ROW(NEW.accepted_date,NEW.acceptance_decision,NEW.acceptance_comment,NEW.approver_name,NEW.rejection_reason) IS NOT DISTINCT FROM ROW(OLD.accepted_date,OLD.acceptance_decision,OLD.acceptance_comment,OLD.approver_name,OLD.rejection_reason) THEN RETURN NEW;END IF;
 PERFORM p6one_delivery.target_guard(NEW.organization_id,'deliverable',NEW.id,'APPROVE');
 IF OLD.accepted_date IS NOT NULL OR coalesce(btrim(OLD.acceptance_decision),'')<>'' THEN RAISE EXCEPTION 'IMMUTABLE_CLIENT_DECISION';END IF;
 IF OLD.internal_validation_status<>'SENT_TO_CLIENT' OR OLD.archived_at IS NOT NULL THEN RAISE EXCEPTION 'DELIVERY_NOT_TRANSMITTED';END IF;
 IF coalesce(NEW.acceptance_decision,'') NOT IN ('accepted','rejected') OR btrim(coalesce(NEW.approver_name,''))='' OR coalesce(NEW.acceptance_comment,'') NOT LIKE 'Preuve : %' OR btrim(substr(NEW.acceptance_comment,10))='' THEN RAISE EXCEPTION 'CLIENT_EVIDENCE_REQUIRED';END IF;
 IF NEW.acceptance_decision='accepted' AND (NEW.accepted_date IS NULL OR NEW.accepted_date>current_date OR (OLD.actual_delivery_date IS NOT NULL AND NEW.accepted_date<OLD.actual_delivery_date) OR btrim(coalesce(NEW.rejection_reason,''))<>'') THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF NEW.acceptance_decision='rejected' AND (NEW.accepted_date IS NOT NULL OR btrim(coalesce(NEW.rejection_reason,''))='') THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 PERFORM p6one_delivery.audit(NEW.organization_id,'DELIVERABLE_CLIENT_DECISION','deliverable',NEW.id,jsonb_build_object('source_operation','TABLE_GUARD','before',jsonb_build_object('decision',OLD.acceptance_decision,'accepted_date',OLD.accepted_date),'after',jsonb_build_object('decision',NEW.acceptance_decision,'accepted_date',NEW.accepted_date,'approver',NEW.approver_name,'evidence',NEW.acceptance_comment,'rejection_reason',NEW.rejection_reason)));
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.deliverable_client_guard() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER lot6b_deliverable_client_guard BEFORE INSERT OR UPDATE OR DELETE ON public.project_deliverables FOR EACH ROW EXECUTE FUNCTION p6one_delivery.deliverable_client_guard();
CREATE FUNCTION p6one_delivery.read_model(p_tenant uuid,p_module text,p_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE rows jsonb;reviews jsonb;templates jsonb;targets jsonb;parties jsonb:='[]';documents jsonb:='[]';costings jsonb:='[]';deliveries jsonb:='[]';producers jsonb:='[]';imports jsonb:='[]';configuration jsonb:=NULL;numbering jsonb;documents_total integer:=0;total integer; BEGIN
 IF p_module NOT IN ('commerce','projects') OR p_offset<0 THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;
 PERFORM p6one_delivery.guard(p_tenant,p_module,'READ');
 IF p_module='commerce' THEN
 SELECT coalesce(jsonb_agg(to_jsonb(v)),'[]') INTO parties FROM (SELECT id,legal_name label FROM public.external_organizations WHERE organization_id=p_tenant AND status='ACTIVE' ORDER BY legal_name,id LIMIT 250)v;
 SELECT count(*) INTO documents_total FROM public.commercial_documents WHERE organization_id=p_tenant;
 SELECT coalesce(jsonb_agg(to_jsonb(v)),'[]') INTO documents FROM (SELECT c.*,public.p6one_authorize(p_tenant,'commerce','WRITE') AND c.client_accepted_at IS NULL AND NOT EXISTS(SELECT 1 FROM p6one_delivery.gate_reviews WHERE organization_id=p_tenant AND target_id=c.id AND target_type=c.document_type AND decision IS NOT NULL) "canWrite",c.document_type='quote' AND c.opportunity_id IS NOT NULL AND c.client_accepted_at IS NULL AND (c.valid_until IS NULL OR c.valid_until>=current_date) AND c.status NOT IN ('ARCHIVED','REVOKED','SUSPENDED') AND public.p6one_authorize(p_tenant,'commerce','APPROVE') AND p6one_delivery.gate_approved(p_tenant,'quote',c.id,'QUOTE') "canAccept" FROM public.commercial_documents c WHERE c.organization_id=p_tenant ORDER BY c.created_at DESC,c.id LIMIT 50 OFFSET p_offset)v;
 SELECT coalesce(jsonb_agg(to_jsonb(v)),'[]') INTO costings FROM (
 SELECT DISTINCT ON (cv.quote_id) cv.id,cv.organization_id,cv.quote_id,cv.quote_version_id,c.opportunity_id,cv.version,cv.currency,cv.totals,cv.margin_policy,cv.status,cv.created_at,cv.published_at,
public.p6one_authorize(p_tenant,'commerce','APPROVE') AND cv.status='DRAFT' AND cv.version=(SELECT max(version) FROM p6one_delivery.costing_versions newest WHERE newest.organization_id=p_tenant AND newest.quote_id=cv.quote_id) AND cv.quote_version_id=(SELECT id FROM p6one_delivery.quote_versions qv WHERE qv.organization_id=p_tenant AND qv.quote_id=cv.quote_id ORDER BY version DESC LIMIT 1) AND c.client_accepted_at IS NULL AND c.status NOT IN ('ARCHIVED','REVOKED','SUSPENDED') AND c.amount*100=(cv.totals->>'saleMinor')::numeric AND (c.opportunity_id IS NULL OR p6one_delivery.gate_approved(p_tenant,'opportunity',c.opportunity_id,'QUALIFICATION')) "canPublish",
 cv.status='PUBLISHED' AND cv.version=(SELECT max(version) FROM p6one_delivery.costing_versions newest WHERE newest.organization_id=p_tenant AND newest.quote_id=cv.quote_id) AND cv.quote_version_id=(SELECT id FROM p6one_delivery.quote_versions qv WHERE qv.organization_id=p_tenant AND qv.quote_id=cv.quote_id ORDER BY version DESC LIMIT 1) AND c.status NOT IN ('ARCHIVED','REVOKED','SUSPENDED') AND (c.valid_until IS NULL OR c.valid_until>=current_date) AND c.amount*100=(cv.totals->>'saleMinor')::numeric AND (c.opportunity_id IS NULL OR p6one_delivery.gate_approved(p_tenant,'opportunity',c.opportunity_id,'QUALIFICATION')) "canReview"
 FROM p6one_delivery.costing_versions cv JOIN public.commercial_documents c ON c.id=cv.quote_id AND c.organization_id=p_tenant WHERE cv.organization_id=p_tenant AND EXISTS(SELECT 1 FROM jsonb_array_elements(documents)d WHERE (d->>'id')::uuid=cv.quote_id) ORDER BY cv.quote_id,cv.version DESC)v;
 SELECT count(*) INTO total FROM public.commercial_opportunities WHERE organization_id=p_tenant;
 SELECT coalesce(jsonb_agg(to_jsonb(r)),'[]') INTO rows FROM(SELECT id,title,third_party_id,code number,code reference,status,stage,probability_percent probability,estimated_revenue amount,estimated_cost,currency,target_date close_date,description,archived_at,public.p6one_authorize(p_tenant,'commerce','WRITE') AND NOT EXISTS(SELECT 1 FROM p6one_delivery.gate_reviews WHERE organization_id=p_tenant AND target_type='opportunity' AND target_id=o.id AND decision IS NOT NULL AND template_id IN (SELECT id FROM p6one_delivery.gate_templates WHERE kind IN ('AVV','HANDOVER'))) "canWrite",
 public.p6one_authorize(p_tenant,'commerce','WRITE') AND public.p6one_authorize(p_tenant,'projects','WRITE') AND EXISTS(SELECT 1 FROM public.commercial_documents c WHERE c.organization_id=p_tenant AND c.opportunity_id=o.id AND c.document_type='quote' AND c.client_accepted_at IS NOT NULL AND c.status='ACTIVE' AND (c.valid_until IS NULL OR c.valid_until>=current_date) AND p6one_delivery.gate_approved(p_tenant,'quote',c.id,'QUOTE')) AND p6one_delivery.gate_approved(p_tenant,'opportunity',o.id,'AVV') AND p6one_delivery.gate_approved(p_tenant,'opportunity',o.id,'HANDOVER') "canConvert" FROM public.commercial_opportunities o WHERE organization_id=p_tenant ORDER BY created_at,id LIMIT 50 OFFSET p_offset)r;
 ELSE
 SELECT count(*) INTO total FROM public.project_projects WHERE organization_id=p_tenant AND public.p6one_authorize(p_tenant,'projects','READ','project',id);
 SELECT coalesce(jsonb_agg(to_jsonb(r)),'[]') INTO rows FROM(SELECT id,name title,code number,status,currency,project_origin,opportunity_id,description,start_date,end_date,public.p6one_authorize(p_tenant,'projects','WRITE','project',id) "canWrite" FROM public.project_projects WHERE organization_id=p_tenant AND public.p6one_authorize(p_tenant,'projects','READ','project',id) ORDER BY created_at,id LIMIT 50 OFFSET p_offset)r;
 END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(r)),'[]') INTO reviews FROM(SELECT r.*,gt.kind,gt.go_threshold,gt.conditional_threshold,gt.allow_waiver,public.p6one_authorize(p_tenant,p_module,'WRITE',CASE WHEN r.target_type IN ('project','deliverable') THEN 'project' ELSE 'tenant' END,CASE WHEN r.target_type='project' THEN r.target_id WHEN r.target_type='deliverable' THEN (SELECT project_id FROM public.project_deliverables WHERE id=r.target_id AND organization_id=p_tenant) END) "canWrite",public.p6one_authorize(p_tenant,p_module,CASE WHEN gt.kind='SELF_CHECK' THEN 'WRITE' ELSE 'APPROVE' END,CASE WHEN r.target_type IN ('project','deliverable') THEN 'project' ELSE 'tenant' END,CASE WHEN r.target_type='project' THEN r.target_id WHEN r.target_type='deliverable' THEN (SELECT project_id FROM public.project_deliverables WHERE id=r.target_id AND organization_id=p_tenant) END) AND CASE WHEN gt.kind IN ('SELF_CHECK','CROSS_CHECK') THEN EXISTS(SELECT 1 FROM p6one_delivery.delivery_policies dp WHERE dp.organization_id=p_tenant AND dp.deliverable_id=r.target_id AND ((gt.kind='SELF_CHECK' AND dp.producer_id=auth.uid()) OR (gt.kind='CROSS_CHECK' AND (NOT dp.segregated OR dp.producer_id<>auth.uid())))) ELSE true END "canApprove" FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates gt ON gt.id=r.template_id WHERE r.organization_id=p_tenant AND CASE WHEN p_module='commerce' THEN r.target_type IN ('opportunity','quote','order') ELSE r.target_type IN ('project','deliverable') END AND (r.target_type NOT IN ('project','deliverable') OR public.p6one_authorize(p_tenant,'projects','READ','project',CASE WHEN r.target_type='project' THEN r.target_id ELSE (SELECT project_id FROM public.project_deliverables WHERE id=r.target_id AND organization_id=p_tenant) END)) ORDER BY r.created_at DESC LIMIT 100)r;
 SELECT coalesce(jsonb_agg(v||jsonb_build_object('snapshotFresh',fresh,'canApprove',(v->>'canApprove')::boolean AND fresh)),'[]') INTO reviews FROM (
 SELECT value v,CASE WHEN value->>'kind' IN ('AVV','QUOTE','ORDER','HANDOVER') THEN p6one_delivery.economic_fresh(p_tenant,value->'economic_snapshot') AND (value->>'kind'<>'ORDER' OR p6one_delivery.order_fresh(p_tenant,value->'economic_snapshot')) AND (value->>'kind'<>'HANDOVER' OR p6one_delivery.handover_fresh(p_tenant,value->'economic_snapshot')) WHEN value->>'kind' IN ('DESIGN','READY_FOR_DELIVERY','CLOSURE') THEN value->'economic_snapshot'=p6one_delivery.project_gate_snapshot(p_tenant,(value->>'target_id')::uuid,value->>'kind') ELSE true END fresh FROM jsonb_array_elements(reviews)) checked;
 SELECT jsonb_agg(to_jsonb(t) ORDER BY kind,version DESC) INTO templates FROM p6one_delivery.gate_templates t;
 IF p_module='commerce' THEN
 SELECT coalesce(jsonb_agg(to_jsonb(v)),'[]') INTO targets FROM (
 SELECT id,'opportunity'::text type,title,ARRAY['QUALIFICATION','AVV','HANDOVER'] kinds FROM public.commercial_opportunities WHERE organization_id=p_tenant
 UNION ALL SELECT id,'quote',title,ARRAY['QUOTE'] FROM public.commercial_documents WHERE organization_id=p_tenant AND document_type='quote'
 UNION ALL SELECT id,'order',title,ARRAY['ORDER'] FROM public.commercial_documents WHERE organization_id=p_tenant AND document_type='order'
 ORDER BY title,id LIMIT 250
 )v WHERE public.p6one_authorize(p_tenant,p_module,'WRITE');
 ELSE
 SELECT coalesce(jsonb_agg(to_jsonb(v)),'[]') INTO targets FROM (
 SELECT id,'project'::text type,name title,ARRAY['LAUNCH','DESIGN','READY_FOR_DELIVERY','CLOSURE'] kinds FROM public.project_projects WHERE organization_id=p_tenant AND public.p6one_authorize(p_tenant,'projects','WRITE','project',id)
 UNION ALL SELECT id,'deliverable',name,ARRAY['SELF_CHECK','CROSS_CHECK','MANAGER_APPROVAL','QUALITY_APPROVAL'] FROM public.project_deliverables WHERE organization_id=p_tenant AND public.p6one_authorize(p_tenant,'projects','WRITE','project',project_id)
 ORDER BY title,id LIMIT 250
 )v;
 END IF;
 IF p_module='projects' THEN
 SELECT coalesce(jsonb_agg(to_jsonb(v)),'[]') INTO deliveries FROM (
 SELECT d.id,d.name title,d.code reference,d.planned_date,d.internal_validation_status status,d.project_id,d.accepted_date,d.acceptance_decision,d.acceptance_comment,d.approver_name,d.rejection_reason,public.p6one_authorize(p_tenant,'projects','APPROVE','project',d.project_id) AND d.internal_validation_status='SENT_TO_CLIENT' AND d.archived_at IS NULL AND d.accepted_date IS NULL AND coalesce(btrim(d.acceptance_decision),'')='' "canRecordClientDecision",p.producer_id,p.required_levels,
 p.segregated,p.deliverable_id IS NOT NULL "policyConfigured",
 public.p6one_authorize(p_tenant,'projects','ADMIN','project',d.project_id) AND p.deliverable_id IS NULL "canConfigure",
 public.p6one_authorize(p_tenant,'projects','SHARE','project',d.project_id) AND d.internal_validation_status<>'SENT_TO_CLIENT' AND p.deliverable_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM unnest(p.required_levels) level WHERE NOT p6one_delivery.gate_approved(p_tenant,'deliverable',d.id,level,p.producer_id,p.segregated))
 AND (NOT EXISTS(SELECT 1 FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id WHERE r.organization_id=p_tenant AND r.target_type='project' AND r.target_id=d.project_id AND t.kind='READY_FOR_DELIVERY') OR p6one_delivery.gate_approved(p_tenant,'project',d.project_id,'READY_FOR_DELIVERY')) "canSend"
 FROM public.project_deliverables d LEFT JOIN p6one_delivery.delivery_policies p ON p.deliverable_id=d.id AND p.organization_id=p_tenant
 WHERE d.organization_id=p_tenant AND public.p6one_authorize(p_tenant,'projects','READ','project',d.project_id) ORDER BY d.planned_date NULLS LAST,d.id LIMIT 50 OFFSET p_offset)v;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(deliveries)v WHERE (v->>'canConfigure')::boolean) THEN
 SELECT coalesce(jsonb_agg(to_jsonb(v)),'[]') INTO producers FROM (SELECT m.user_id id,coalesce(nullif(p.full_name,''),'Compte autorisé') label FROM public.organization_members m LEFT JOIN public.profiles p ON p.id=m.user_id WHERE m.organization_id=p_tenant AND m.status='active' ORDER BY label,m.user_id LIMIT 250)v;
 END IF;END IF;
 -- Bound selector payloads; dataset tables remain paginated, never one query per row.
 targets:=coalesce((SELECT jsonb_agg(v) FROM (SELECT value v FROM jsonb_array_elements(targets) LIMIT 250)x),'[]');
 -- Configuration never includes neighbouring tenant policies or counters.
 IF public.p6one_authorize(p_tenant,'admin','ADMIN') THEN
 SELECT jsonb_agg(jsonb_build_object('entity',s.entity,'prefix',coalesce(p.prefix,s.prefix),'padding',coalesce(p.padding,6),'reset',coalesce(p.reset_policy,'ANNUAL'),'started',EXISTS(SELECT 1 FROM p6one_delivery.counters c WHERE c.organization_id=p_tenant AND c.entity_type=s.entity)) ORDER BY s.entity) INTO numbering
 FROM (VALUES('opportunity','OPP'),('project','PRJ'),('quote','QUOTE'),('order','ORDER'),('contract','CONTRACT'),('document','DOCUMENT'),('deliverable','DELIVERABLE'),('risk','RISK'),('audit','AUDIT'),('ncr','NCR'),('capa','CAPA'))s(entity,prefix)
 LEFT JOIN p6one_delivery.number_policies p ON p.organization_id=p_tenant AND p.entity_type=s.entity;
 configuration:=jsonb_build_object('numbering',numbering,'canPublishTemplate',public.is_platform_superadmin());
 END IF;
 IF p_module='commerce' AND public.p6one_authorize(p_tenant,'commerce','WRITE') THEN SELECT coalesce(jsonb_agg(to_jsonb(batch)),'[]') INTO imports FROM (SELECT id,source_file,source_hash,template_key,template_version,rows_total,rows_accepted,rows_rejected,mapping,source_rows,linked_objects,created_at FROM p6one_delivery.import_batches WHERE organization_id=p_tenant ORDER BY created_at DESC,id LIMIT 50 OFFSET p_offset) batch;END IF;
 RETURN jsonb_build_object('rows',rows,'documents',documents,'documentsTotal',documents_total,'costings',costings,'deliveries',deliveries,'producers',producers,'reviews',reviews,'templates',templates,'gateTargets',targets,'thirdParties',parties,'configuration',configuration,'imports',imports,'total',total,'offset',p_offset,'pageSize',50,'module',p_module,'canWrite',public.p6one_authorize(p_tenant,p_module,'WRITE'),'canApprove',public.p6one_authorize(p_tenant,p_module,'APPROVE')); END $$;
-- Targeted detail avoids serializing every costing line in list read-models.
CREATE FUNCTION p6one_delivery.costing_detail(p_tenant uuid,p_quote uuid,p_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE q public.commercial_documents%ROWTYPE;versions jsonb;vendors jsonb;total integer;BEGIN
 PERFORM p6one_delivery.guard(p_tenant,'commerce','READ');
 IF p_offset IS NULL OR p_offset<0 THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 SELECT * INTO q FROM public.commercial_documents WHERE id=p_quote AND organization_id=p_tenant AND document_type='quote';
 IF q.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 SELECT count(*) INTO total FROM p6one_delivery.costing_versions WHERE organization_id=p_tenant AND quote_id=p_quote;
 SELECT coalesce(jsonb_agg(to_jsonb(v)),'[]') INTO versions FROM (
 SELECT cv.*,qv.version quote_version,
 p6one_delivery.economic_fresh(p_tenant,to_jsonb(cv)||jsonb_build_object('costing_version_id',cv.id)) "canGenerate",
 public.p6one_authorize(p_tenant,'commerce','APPROVE') AND cv.status='DRAFT' AND cv.version=(SELECT max(n.version) FROM p6one_delivery.costing_versions n WHERE n.organization_id=p_tenant AND n.quote_id=p_quote)
 AND cv.quote_version_id=(SELECT n.id FROM p6one_delivery.quote_versions n WHERE n.organization_id=p_tenant AND n.quote_id=p_quote ORDER BY n.version DESC LIMIT 1)
 AND q.client_accepted_at IS NULL AND q.status NOT IN ('ARCHIVED','REVOKED','SUSPENDED') AND q.amount*100=(cv.totals->>'saleMinor')::numeric AND (q.opportunity_id IS NULL OR p6one_delivery.gate_approved(p_tenant,'opportunity',q.opportunity_id,'QUALIFICATION')) "canPublish"
 FROM p6one_delivery.costing_versions cv JOIN p6one_delivery.quote_versions qv ON qv.id=cv.quote_version_id AND qv.organization_id=p_tenant
 WHERE cv.organization_id=p_tenant AND cv.quote_id=p_quote ORDER BY cv.version DESC LIMIT 10 OFFSET p_offset)v;
 SELECT coalesce(jsonb_agg(to_jsonb(v)),'[]') INTO vendors FROM (SELECT id,legal_name label FROM public.external_organizations WHERE organization_id=p_tenant AND status='ACTIVE' ORDER BY legal_name,id LIMIT 250)v;
 RETURN jsonb_build_object('quote',q,'currency',coalesce((SELECT currency FROM public.commercial_opportunities WHERE id=q.opportunity_id AND organization_id=p_tenant),'EUR'),'versions',versions,'versionsTotal',total,'offset',p_offset,'vendors',vendors,'marginPolicy',p6one_delivery.margin_policy(p_tenant),'canConfigureMargin',public.p6one_authorize(p_tenant,'admin','ADMIN'),
 'canGenerateClient',public.p6one_authorize(p_tenant,'documents','WRITE') AND public.p6one_authorize(p_tenant,'commerce','WRITE'),
 'canGenerateInternal',public.p6one_authorize(p_tenant,'documents','WRITE') AND public.p6one_authorize(p_tenant,'commerce','APPROVE'),
 'generatedDocuments',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',dv.document_id,'kind',dv.metadata->>'kind','costingVersionId',dv.metadata->>'costingVersionId','generatedAt',dv.metadata->>'generatedAt','classification',dv.classification)),'[]') FROM public.document_versions dv WHERE dv.organization_id=p_tenant AND dv.metadata->>'source'='LOT6B_GENERATED' AND dv.metadata->>'quoteId'=q.id::text AND p6one_delivery.generated_access(p_tenant,dv.classification)),
 'canCreate',public.p6one_authorize(p_tenant,'commerce','WRITE') AND q.client_accepted_at IS NULL AND q.status NOT IN ('ARCHIVED','REVOKED','SUSPENDED') AND (q.opportunity_id IS NULL OR p6one_delivery.gate_approved(p_tenant,'opportunity',q.opportunity_id,'QUALIFICATION')));
END $$;
CREATE FUNCTION p6one_delivery.order_detail(p_tenant uuid,p_order uuid,p_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE d public.commercial_documents%ROWTYPE;versions jsonb;choices jsonb;total integer;BEGIN
 PERFORM p6one_delivery.guard(p_tenant,'commerce','READ');
 IF p_offset IS NULL OR p_offset<0 THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 SELECT * INTO d FROM public.commercial_documents WHERE id=p_order AND organization_id=p_tenant AND document_type='order';
 IF d.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 SELECT count(*) INTO total FROM p6one_delivery.order_versions WHERE organization_id=p_tenant AND order_id=p_order;
 SELECT coalesce(jsonb_agg(to_jsonb(v)),'[]') INTO versions FROM (
 SELECT ov.*,cv.quote_id,q.reference quote_reference,cv.version costing_version,
 -- Accepted quotes are the normal source of an order, not an impediment to publication.
 public.p6one_authorize(p_tenant,'commerce','APPROVE') AND ov.status='DRAFT' AND ov.version=(SELECT max(version) FROM p6one_delivery.order_versions WHERE organization_id=p_tenant AND order_id=p_order) AND cv.status='PUBLISHED' AND cv.version=(SELECT max(version) FROM p6one_delivery.costing_versions WHERE organization_id=p_tenant AND quote_id=cv.quote_id) AND cv.quote_version_id=(SELECT id FROM p6one_delivery.quote_versions WHERE organization_id=p_tenant AND quote_id=cv.quote_id ORDER BY version DESC LIMIT 1) AND d.status NOT IN ('ARCHIVED','REVOKED','SUSPENDED') AND d.amount*100=(ov.totals->>'saleMinor')::numeric AND q.status NOT IN ('ARCHIVED','REVOKED','SUSPENDED') AND (q.valid_until IS NULL OR q.valid_until>=current_date) AND q.amount*100=(cv.totals->>'saleMinor')::numeric AND (q.opportunity_id IS NULL OR p6one_delivery.gate_approved(p_tenant,'opportunity',q.opportunity_id,'QUALIFICATION')) "canPublish"
 FROM p6one_delivery.order_versions ov JOIN p6one_delivery.costing_versions cv ON cv.id=ov.costing_version_id AND cv.organization_id=p_tenant JOIN public.commercial_documents q ON q.id=cv.quote_id AND q.organization_id=p_tenant
 WHERE ov.organization_id=p_tenant AND ov.order_id=p_order ORDER BY ov.version DESC LIMIT 10 OFFSET p_offset)v;
 SELECT coalesce(jsonb_agg(to_jsonb(v)),'[]') INTO choices FROM (
 SELECT DISTINCT ON (q.id) cv.id,cv.quote_id,q.reference,q.title,cv.version,cv.currency FROM p6one_delivery.costing_versions cv JOIN public.commercial_documents q ON q.id=cv.quote_id AND q.organization_id=p_tenant
 WHERE cv.organization_id=p_tenant AND q.document_type='quote' AND q.third_party_id=d.third_party_id AND q.opportunity_id IS NOT DISTINCT FROM d.opportunity_id AND q.status NOT IN ('ARCHIVED','REVOKED','SUSPENDED') AND (q.valid_until IS NULL OR q.valid_until>=current_date) AND (q.opportunity_id IS NULL OR p6one_delivery.gate_approved(p_tenant,'opportunity',q.opportunity_id,'QUALIFICATION')) AND cv.status='PUBLISHED' AND cv.version=(SELECT max(version) FROM p6one_delivery.costing_versions WHERE organization_id=p_tenant AND quote_id=q.id) AND cv.quote_version_id=(SELECT id FROM p6one_delivery.quote_versions WHERE organization_id=p_tenant AND quote_id=q.id ORDER BY version DESC LIMIT 1) ORDER BY q.id,cv.version DESC LIMIT 50)v;
 RETURN jsonb_build_object('order',d,'versions',versions,'versionsTotal',total,'offset',p_offset,'quoteOptions',choices,'canCreate',public.p6one_authorize(p_tenant,'commerce','WRITE') AND d.status NOT IN ('ARCHIVED','REVOKED','SUSPENDED'));
END $$;
CREATE FUNCTION public.p6_import_validate(p_tenant uuid,p_payload jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT p6one_delivery.validate_import($1,$2)-'planned'; $$;
CREATE FUNCTION public.p6_order_detail(p_tenant uuid,p_order uuid,p_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT p6one_delivery.order_detail($1,$2,$3); $$;
CREATE FUNCTION public.p6_costing_detail(p_tenant uuid,p_quote uuid,p_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT p6one_delivery.costing_detail($1,$2,$3); $$;
CREATE FUNCTION public.p6_business_read(p_tenant uuid,p_module text,p_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT p6one_delivery.read_model($1,$2,$3); $$;
CREATE FUNCTION public.p6_business_command(p_tenant uuid,p_operation text,p_request uuid,p_target uuid,p_payload jsonb,p_reason text) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT p6one_delivery.command($1,$2,$3,$4,$5,$6); $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA p6one_delivery FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION p6one_delivery.validate_import(uuid,jsonb),p6one_delivery.read_model(uuid,text,integer),p6one_delivery.costing_detail(uuid,uuid,integer),p6one_delivery.order_detail(uuid,uuid,integer),p6one_delivery.command(uuid,text,uuid,uuid,jsonb,text) TO authenticated;
REVOKE ALL ON FUNCTION public.p6_business_read(uuid,text,integer),public.p6_order_detail(uuid,uuid,integer),public.p6_costing_detail(uuid,uuid,integer),public.p6_business_command(uuid,text,uuid,uuid,jsonb,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.p6_import_validate(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6_import_validate(uuid,jsonb),public.p6_business_read(uuid,text,integer),public.p6_order_detail(uuid,uuid,integer),public.p6_costing_detail(uuid,uuid,integer),public.p6_business_command(uuid,text,uuid,uuid,jsonb,text) TO authenticated;
-- Tenant adaptations never overwrite the shipped P6ONE_STANDARD definition.
CREATE TABLE p6one_delivery.process_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL REFERENCES public.organizations(id),family_id uuid NOT NULL,
 source_key text NOT NULL CHECK(source_key IN ('COMMERCE','AVV','PROJECT','DELIVERABLE','DOCUMENT','ACTION')),
 domain text NOT NULL CHECK(domain IN ('commerce','projects','documents','all')),version integer NOT NULL CHECK(version>0),revision integer NOT NULL DEFAULT 1,
 content jsonb NOT NULL,status text NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','ACTIVE','RETIRED')),
 created_by uuid NOT NULL REFERENCES auth.users(id),created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 published_by uuid REFERENCES auth.users(id),effective_from timestamptz,effective_to timestamptz,
 UNIQUE(organization_id,family_id,version),CHECK((status='DRAFT' AND published_by IS NULL AND effective_from IS NULL AND effective_to IS NULL) OR (status='ACTIVE' AND published_by IS NOT NULL AND effective_from IS NOT NULL AND effective_to IS NULL) OR (status='RETIRED' AND published_by IS NOT NULL AND effective_from IS NOT NULL AND effective_to IS NOT NULL))
);
CREATE UNIQUE INDEX lot6b_process_one_draft ON p6one_delivery.process_versions(organization_id,family_id) WHERE status='DRAFT';
CREATE UNIQUE INDEX lot6b_process_one_active ON p6one_delivery.process_versions(organization_id,family_id) WHERE status='ACTIVE';
ALTER TABLE p6one_delivery.process_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE p6one_delivery.process_versions FROM PUBLIC,anon,authenticated;
CREATE FUNCTION p6one_delivery.validate_process(p jsonb) RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE s jsonb;r jsonb;e jsonb;v jsonb;k text;ids text[]:=ARRAY[]::text[];rids text[]:=ARRAY[]::text[]; BEGIN
 IF jsonb_typeof(p) IS DISTINCT FROM 'object' OR octet_length(p::text)>90000 OR p->>'domain' NOT IN ('commerce','projects','documents','all') THEN RAISE EXCEPTION 'PROCESS_INVALID';END IF;
 FOREACH k IN ARRAY ARRAY['name','objective','trigger','owner','audit','responsibilities'] LOOP IF jsonb_typeof(p->k) IS DISTINCT FROM 'string' OR coalesce(btrim(p->>k),'')='' OR length(p->>k)>(CASE WHEN k IN ('name','owner') THEN 160 ELSE 2000 END) THEN RAISE EXCEPTION 'PROCESS_INVALID';END IF;END LOOP;
 FOREACH k IN ARRAY ARRAY['prerequisites','roles','inputs','outputs','kpis','alerts','exceptions','canonicalObjects'] LOOP
 IF jsonb_typeof(p->k) IS DISTINCT FROM 'array' OR jsonb_array_length(p->k)>50 THEN RAISE EXCEPTION 'PROCESS_INVALID';END IF;
 FOR v IN SELECT value FROM jsonb_array_elements(p->k) LOOP IF jsonb_typeof(v)<>'string' OR coalesce(btrim(v#>>'{}'),'')='' OR length(v#>>'{}')>500 THEN RAISE EXCEPTION 'PROCESS_INVALID';END IF;END LOOP;END LOOP;
 IF jsonb_typeof(p->'stages') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'stages') NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'PROCESS_INVALID';END IF;
 FOR s IN SELECT value FROM jsonb_array_elements(p->'stages') LOOP
 IF jsonb_typeof(s) IS DISTINCT FROM 'object' OR coalesce(s->>'id','')!~'^[a-z][a-z0-9_-]{0,63}$' OR s->>'id'=ANY(ids) OR jsonb_typeof(s->'label') IS DISTINCT FROM 'string' OR coalesce(btrim(s->>'label'),'')='' OR length(s->>'label')>160 OR coalesce(s->>'kind','') NOT IN ('step','gate','decision') THEN RAISE EXCEPTION 'PROCESS_INVALID';END IF;
 ids:=array_append(ids,s->>'id');
 FOREACH k IN ARRAY ARRAY['phase','objective','criteria','risks','onRefusal','businessLink'] LOOP IF s ? k AND (jsonb_typeof(s->k) IS DISTINCT FROM 'string' OR length(s->>k)>2000) THEN RAISE EXCEPTION 'PROCESS_INVALID';END IF;END LOOP;
 IF coalesce(s->>'businessLink','')<>'' AND s->>'businessLink' NOT IN ('/commerce','/commerce/tiers','/commerce/workflow?section=reviews','/commerce/workflow?section=documents','/avant-vente','/commandes','/projects','/projects/gantt','/projects/workflow?section=reviews','/projects/workflow?section=deliveries','/documents/bibliotheque') THEN RAISE EXCEPTION 'PROCESS_INVALID';END IF;
 IF s ? 'gate' AND NOT EXISTS(SELECT 1 FROM p6one_delivery.gate_templates WHERE kind=s->>'gate') THEN RAISE EXCEPTION 'PROCESS_INVALID';END IF;
 FOREACH k IN ARRAY ARRAY['inputs','outputs','roles'] LOOP IF jsonb_typeof(s->k) IS DISTINCT FROM 'array' OR jsonb_array_length(s->k)>50 THEN RAISE EXCEPTION 'PROCESS_INVALID';END IF;FOR v IN SELECT value FROM jsonb_array_elements(s->k) LOOP IF jsonb_typeof(v)<>'string' OR coalesce(btrim(v#>>'{}'),'')='' OR length(v#>>'{}')>500 THEN RAISE EXCEPTION 'PROCESS_INVALID';END IF;END LOOP;END LOOP;
 END LOOP;
 IF jsonb_typeof(p->'transitions') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'transitions')>150 THEN RAISE EXCEPTION 'PROCESS_INVALID';END IF;
 FOR e IN SELECT value FROM jsonb_array_elements(p->'transitions') LOOP IF NOT coalesce(e->>'from'=ANY(ids),false) OR NOT coalesce(e->>'to'=ANY(ids),false) OR e->>'from'=e->>'to' OR coalesce(e->>'kind','') NOT IN ('forward','branch','loop') OR (e ? 'label' AND (jsonb_typeof(e->'label') IS DISTINCT FROM 'string' OR length(e->>'label')>500)) THEN RAISE EXCEPTION 'PROCESS_INVALID';END IF;END LOOP;
 IF jsonb_typeof(p->'raci') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'raci')<>cardinality(ids) THEN RAISE EXCEPTION 'PROCESS_RACI_INVALID';END IF;
 FOR r IN SELECT value FROM jsonb_array_elements(p->'raci') LOOP
 IF NOT coalesce(r->>'id'=ANY(ids),false) OR r->>'id'=ANY(rids) OR jsonb_typeof(r->'assignments') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'PROCESS_RACI_INVALID';END IF;rids:=array_append(rids,r->>'id');
 IF EXISTS(SELECT 1 FROM jsonb_each(r->'assignments') a WHERE a.key NOT IN ('Commercial','Expert','Chef de projet','PMO','Opérations','Finance','Qualité','Ressources','Client','Fournisseur','Sous-traitant') OR jsonb_typeof(a.value) IS DISTINCT FROM 'string' OR (a.value#>>'{}') NOT IN ('R','A','C','I')) OR (SELECT count(*) FROM jsonb_each_text(r->'assignments') WHERE value='A')>1 OR NOT EXISTS(SELECT 1 FROM jsonb_each_text(r->'assignments') WHERE value='R') THEN RAISE EXCEPTION 'PROCESS_RACI_INVALID';END IF;
 END LOOP;END $$;
CREATE FUNCTION p6one_delivery.process_read(p_tenant uuid,p_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE rows jsonb;total integer;BEGIN
 PERFORM p6one_delivery.guard(p_tenant,'documents','READ');IF p_offset<0 THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 SELECT count(*) INTO total FROM p6one_delivery.process_versions v WHERE v.organization_id=p_tenant AND (v.domain='all' OR public.p6one_authorize(p_tenant,v.domain,'READ'));
 SELECT coalesce(jsonb_agg(row_to_json(x)),'[]') INTO rows FROM (SELECT v.*,public.p6one_authorize(p_tenant,'documents','WRITE') AND (v.domain='all' OR public.p6one_authorize(p_tenant,v.domain,'WRITE')) "canEdit",public.p6one_authorize(p_tenant,'documents','WRITE') AND (v.domain='all' OR public.p6one_authorize(p_tenant,v.domain,'WRITE')) AND v.version=(SELECT max(pv.version) FROM p6one_delivery.process_versions pv WHERE pv.organization_id=p_tenant AND pv.family_id=v.family_id) AND NOT EXISTS(SELECT 1 FROM p6one_delivery.process_versions pv WHERE pv.organization_id=p_tenant AND pv.family_id=v.family_id AND pv.status='DRAFT') "canVersion",public.p6one_authorize(p_tenant,'documents','WRITE') AND (v.domain='all' OR public.p6one_authorize(p_tenant,v.domain,'WRITE')) AND public.p6one_authorize(p_tenant,'admin','ADMIN') AND public.p6one_authorize(p_tenant,'documents','APPROVE') "canPublish" FROM p6one_delivery.process_versions v WHERE v.organization_id=p_tenant AND (v.domain='all' OR public.p6one_authorize(p_tenant,v.domain,'READ')) ORDER BY v.created_at DESC,v.id LIMIT 50 OFFSET p_offset)x;
 PERFORM p6one_delivery.audit(p_tenant,'READ_PROCESSES','process',NULL,jsonb_build_object('offset',p_offset));
 RETURN jsonb_build_object('versions',rows,'total',total,'offset',p_offset,'canAdapt',public.p6one_authorize(p_tenant,'documents','WRITE'),'adaptableDomains',(SELECT coalesce(jsonb_agg(m),'[]') FROM unnest(ARRAY['commerce','projects','documents','all'])m WHERE public.p6one_authorize(p_tenant,'documents','WRITE') AND (m='all' OR public.p6one_authorize(p_tenant,m,'WRITE'))),'canPublish',public.p6one_authorize(p_tenant,'admin','ADMIN') AND public.p6one_authorize(p_tenant,'documents','APPROVE'));END $$;
CREATE FUNCTION p6one_delivery.process_command(p_tenant uuid,p_operation text,p_request uuid,p_target uuid,p_payload jsonb,p_reason text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
<<process_mutation>> DECLARE v p6one_delivery.process_versions%ROWTYPE;previous p6one_delivery.commands%ROWTYPE;content jsonb;family uuid;new_id uuid;source_key text;domain_key text;version_no integer;result jsonb;body jsonb;BEGIN
 PERFORM p6one_delivery.guard(p_tenant,'documents','WRITE');
 IF p_request IS NULL OR coalesce(btrim(p_reason),'')='' OR length(p_reason)>2000 OR coalesce(p_operation,'') NOT IN ('ADAPT','SAVE','VERSION','PUBLISH','RETIRE') OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 body:=jsonb_build_object('target',p_target,'body',p_payload,'reason',btrim(p_reason));
 PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant::text||auth.uid()::text||p_request::text,0));
 SELECT * INTO previous FROM p6one_delivery.commands WHERE organization_id=p_tenant AND actor_id=auth.uid() AND request_id=p_request;
 IF FOUND THEN IF previous.operation<>('PROCESS_'||p_operation) OR previous.payload<>body THEN RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT';END IF;RETURN previous.result;END IF;
 IF p_operation='ADAPT' THEN
 source_key:=p_payload->>'sourceKey';domain_key:=CASE source_key WHEN 'COMMERCE' THEN 'commerce' WHEN 'AVV' THEN 'commerce' WHEN 'PROJECT' THEN 'projects' WHEN 'DELIVERABLE' THEN 'projects' WHEN 'DOCUMENT' THEN 'documents' WHEN 'ACTION' THEN 'all' END;
 IF domain_key IS NULL OR p_target IS NOT NULL THEN RAISE EXCEPTION 'PROCESS_INVALID';END IF;family:=gen_random_uuid();content:=p_payload->'content';version_no:=1;
 ELSE
 SELECT * INTO v FROM p6one_delivery.process_versions WHERE id=p_target AND organization_id=p_tenant;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;family:=v.family_id;source_key:=v.source_key;domain_key:=v.domain;
 END IF;
 IF domain_key<>'all' THEN PERFORM p6one_delivery.guard(p_tenant,domain_key,'WRITE');END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant::text||'PROCESS'||family::text,0));
 IF p_operation<>'ADAPT' THEN SELECT * INTO v FROM p6one_delivery.process_versions WHERE id=p_target AND organization_id=p_tenant FOR UPDATE;IF coalesce(p_payload->>'revision','')<>v.revision::text THEN RAISE EXCEPTION 'PROCESS_STALE';END IF;END IF;
 CASE p_operation
 WHEN 'ADAPT','VERSION' THEN
 IF p_operation='VERSION' THEN
 IF EXISTS(SELECT 1 FROM p6one_delivery.process_versions WHERE organization_id=p_tenant AND family_id=family AND status='DRAFT') THEN RAISE EXCEPTION 'PROCESS_DRAFT_EXISTS';END IF;
 IF v.version<>(SELECT max(version) FROM p6one_delivery.process_versions WHERE organization_id=p_tenant AND family_id=family) THEN RAISE EXCEPTION 'PROCESS_STALE';END IF;
 content:=v.content;version_no:=v.version+1;
 END IF;
 PERFORM p6one_delivery.validate_process(content);IF content->>'domain' IS DISTINCT FROM domain_key THEN RAISE EXCEPTION 'PROCESS_INVALID';END IF;
 INSERT INTO p6one_delivery.process_versions(organization_id,family_id,source_key,domain,version,content,created_by) VALUES(p_tenant,family,source_key,domain_key,version_no,content,auth.uid()) RETURNING id INTO new_id;
 WHEN 'SAVE' THEN
 IF v.status<>'DRAFT' THEN RAISE EXCEPTION 'PROCESS_PUBLISHED_IMMUTABLE';END IF;content:=p_payload->'content';PERFORM p6one_delivery.validate_process(content);IF content->>'domain' IS DISTINCT FROM domain_key THEN RAISE EXCEPTION 'PROCESS_INVALID';END IF;
 UPDATE p6one_delivery.process_versions SET content=process_mutation.content,revision=revision+1 WHERE id=v.id;new_id:=v.id;
 WHEN 'PUBLISH','RETIRE' THEN
 PERFORM p6one_delivery.guard(p_tenant,'admin','ADMIN');PERFORM p6one_delivery.guard(p_tenant,'documents','APPROVE');
 IF p_operation='PUBLISH' THEN IF v.status<>'DRAFT' THEN RAISE EXCEPTION 'PROCESS_PUBLISHED_IMMUTABLE';END IF;PERFORM p6one_delivery.validate_process(v.content);
 UPDATE p6one_delivery.process_versions SET status='RETIRED',effective_to=statement_timestamp(),revision=revision+1 WHERE organization_id=p_tenant AND family_id=family AND status='ACTIVE';
 UPDATE p6one_delivery.process_versions SET status='ACTIVE',published_by=auth.uid(),effective_from=statement_timestamp(),revision=revision+1 WHERE id=v.id;
 ELSE IF v.status<>'ACTIVE' THEN RAISE EXCEPTION 'PROCESS_PUBLISHED_IMMUTABLE';END IF;UPDATE p6one_delivery.process_versions SET status='RETIRED',effective_to=statement_timestamp(),revision=revision+1 WHERE id=v.id;END IF;new_id:=v.id;
 END CASE;
 result:=jsonb_build_object('id',new_id,'familyId',family);
 PERFORM p6one_delivery.audit(p_tenant,'PROCESS_'||p_operation,'process',new_id,jsonb_build_object('reason',btrim(p_reason),'family_id',family,'source_key',source_key,'before',to_jsonb(v),'after',(SELECT to_jsonb(t) FROM p6one_delivery.process_versions t WHERE id=new_id)));
 INSERT INTO p6one_delivery.commands VALUES(p_tenant,auth.uid(),p_request,'PROCESS_'||p_operation,body,result,statement_timestamp());RETURN result;END $$;
CREATE FUNCTION public.p6_process_read(p_tenant uuid,p_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT p6one_delivery.process_read($1,$2); $$;
CREATE FUNCTION public.p6_process_command(p_tenant uuid,p_operation text,p_request uuid,p_target uuid,p_payload jsonb,p_reason text) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT p6one_delivery.process_command($1,$2,$3,$4,$5,$6); $$;
REVOKE ALL ON FUNCTION p6one_delivery.validate_process(jsonb),p6one_delivery.process_read(uuid,integer),p6one_delivery.process_command(uuid,text,uuid,uuid,jsonb,text),public.p6_process_read(uuid,integer),public.p6_process_command(uuid,text,uuid,uuid,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION p6one_delivery.process_read(uuid,integer),p6one_delivery.process_command(uuid,text,uuid,uuid,jsonb,text),public.p6_process_read(uuid,integer),public.p6_process_command(uuid,text,uuid,uuid,jsonb,text) TO authenticated;
-- Generated artefacts reuse the canonical catalogue and versions, not a parallel GED.
-- The durable file reference regenerates from the frozen, classified projection.
CREATE FUNCTION p6one_delivery.generated_access(p_tenant uuid,p_classification text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT auth.uid() IS NOT NULL AND public.p6one_authorize(p_tenant,'documents','READ')
 AND public.p6one_authorize(p_tenant,'commerce',CASE WHEN p_classification='INTERNAL' THEN 'APPROVE' ELSE 'READ' END);
$$;
CREATE POLICY lot6b_generated_version_read ON public.document_versions AS RESTRICTIVE FOR SELECT TO authenticated
 USING (metadata->>'source' IS DISTINCT FROM 'LOT6B_GENERATED' OR p6one_delivery.generated_access(organization_id,classification));
CREATE FUNCTION p6one_delivery.generated_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF TG_TABLE_NAME='document_versions' THEN
  IF TG_OP<>'INSERT' AND OLD.metadata->>'source'='LOT6B_GENERATED' THEN RAISE EXCEPTION 'GENERATED_DOCUMENT_IMMUTABLE';END IF;
  IF TG_OP<>'DELETE' AND NEW.metadata->>'source'='LOT6B_GENERATED' AND current_user<>'postgres' THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501';END IF;
 ELSE
  IF TG_OP<>'INSERT' AND OLD.category='lot6b_generated' THEN RAISE EXCEPTION 'GENERATED_DOCUMENT_IMMUTABLE';END IF;
  IF TG_OP<>'DELETE' AND NEW.category='lot6b_generated' AND current_user<>'postgres' THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501';END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD;END IF;RETURN NEW;
END $$;
CREATE TRIGGER lot6b_generated_version_guard BEFORE INSERT OR UPDATE OR DELETE ON public.document_versions FOR EACH ROW EXECUTE FUNCTION p6one_delivery.generated_immutable();
CREATE TRIGGER lot6b_generated_catalog_guard BEFORE INSERT OR UPDATE OR DELETE ON public.platform_document_catalog FOR EACH ROW EXECUTE FUNCTION p6one_delivery.generated_immutable();
CREATE UNIQUE INDEX lot6b_generated_source ON public.document_versions(organization_id,(metadata->>'costingVersionId'),(metadata->>'kind')) WHERE metadata->>'source'='LOT6B_GENERATED';
CREATE FUNCTION p6one_delivery.generated_document(p_tenant uuid,p_document uuid,p_costing uuid,p_kind text,p_request uuid,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE cv p6one_delivery.costing_versions%ROWTYPE;q public.commercial_documents%ROWTYPE;dv public.document_versions%ROWTYPE;
 previous p6one_delivery.commands%ROWTYPE;body jsonb;result jsonb;data jsonb;items jsonb;doc_id uuid;class text;stamp timestamptz;code text;
BEGIN
 PERFORM p6one_delivery.guard(p_tenant,'documents','READ');PERFORM p6one_delivery.guard(p_tenant,'commerce','READ');
 IF p_document IS NOT NULL THEN
  SELECT * INTO dv FROM public.document_versions WHERE document_id=p_document AND organization_id=p_tenant AND metadata->>'source'='LOT6B_GENERATED' ORDER BY version_number DESC LIMIT 1;
  IF dv.id IS NULL OR NOT p6one_delivery.generated_access(p_tenant,dv.classification) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
  PERFORM p6one_delivery.audit(p_tenant,'READ_GENERATED_DOCUMENT','document',p_document,jsonb_build_object('version',dv.version_number));
  RETURN jsonb_build_object('documentId',p_document,'pdfData',dv.metadata->'pdfData');
 END IF;
 IF p_kind IS NULL OR p_kind NOT IN ('TECHNICAL_SHEET','CLIENT_PROPOSAL') OR p_request IS NULL OR p_costing IS NULL OR coalesce(btrim(p_reason),'')='' OR length(p_reason)>2000 THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 class:=CASE WHEN p_kind='TECHNICAL_SHEET' THEN 'INTERNAL' ELSE 'CLIENT' END;
 PERFORM p6one_delivery.guard(p_tenant,'documents','WRITE');PERFORM p6one_delivery.guard(p_tenant,'commerce',CASE WHEN class='INTERNAL' THEN 'APPROVE' ELSE 'WRITE' END);
 body:=jsonb_build_object('costingId',p_costing,'kind',p_kind,'reason',btrim(p_reason));
 PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant::text||auth.uid()::text||p_request::text,0));
 SELECT * INTO previous FROM p6one_delivery.commands WHERE organization_id=p_tenant AND actor_id=auth.uid() AND request_id=p_request;
 IF FOUND THEN IF previous.operation<>'GENERATE_DOCUMENT' OR previous.payload<>body THEN RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT';END IF;RETURN previous.result;END IF;
 SELECT * INTO cv FROM p6one_delivery.costing_versions WHERE id=p_costing AND organization_id=p_tenant;
 IF cv.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 PERFORM p6one_delivery.lock_target(p_tenant,'quote',cv.quote_id);
 IF cv.status<>'PUBLISHED' THEN RAISE EXCEPTION 'COSTING_NOT_PUBLISHED';END IF;
 PERFORM p6one_delivery.economic_snapshot(p_tenant,'quote',cv.quote_id,cv.id);
 PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant::text||p_costing::text||p_kind,0));
 SELECT * INTO dv FROM public.document_versions WHERE organization_id=p_tenant AND metadata->>'source'='LOT6B_GENERATED' AND metadata->>'costingVersionId'=p_costing::text AND metadata->>'kind'=p_kind;
 IF dv.id IS NOT NULL THEN result:=jsonb_build_object('documentId',dv.document_id,'pdfData',dv.metadata->'pdfData');
 ELSE
  SELECT * INTO q FROM public.commercial_documents WHERE id=cv.quote_id AND organization_id=p_tenant;
  stamp:=statement_timestamp();doc_id:=gen_random_uuid();code:=p6one_delivery.next_number(p_tenant,'document');
  SELECT jsonb_agg(jsonb_build_object('lot',l->>'lot','designation',l->>'designation','quantity',l->>'quantity','unit',l->>'unit','unitSalePrice',l->>'unitSalePrice')||CASE WHEN class='INTERNAL' THEN jsonb_build_object('unitCost',l->>'unitCost') ELSE '{}'::jsonb END ORDER BY n) INTO items FROM jsonb_array_elements(cv.lines) WITH ORDINALITY x(l,n);
  data:=jsonb_build_object('kind',p_kind,'reference',q.reference,'version',cv.version,'generatedAt',stamp,'client',(SELECT legal_name FROM public.external_organizations WHERE id=q.third_party_id AND organization_id=p_tenant),'opportunity',coalesce((SELECT o.code FROM public.commercial_opportunities o WHERE id=q.opportunity_id AND organization_id=p_tenant),'Non rattachée'),'author',coalesce((SELECT full_name FROM public.profiles WHERE id=auth.uid()),'Utilisateur autorisé'),'currency',cv.currency,'validUntil',q.valid_until,'scope',cv.scope,'planning',cv.planning,'terms',cv.commercial_terms,'lines',items,'saleMinor',cv.totals->'saleMinor');
  IF class='INTERNAL' THEN data:=data||jsonb_build_object('costMinor',cv.totals->'costMinor','marginMinor',cv.totals->'marginMinor','risks',cv.risks,'assumptions',cv.assumptions);END IF;
  INSERT INTO public.platform_document_catalog(id,organization_id,code,title,module_key,phase,category,file_format,version,status,owner_name,source_reference,download_url,tags)
  VALUES(doc_id,p_tenant,code,CASE WHEN class='INTERNAL' THEN 'Fiche technique interne' ELSE 'Proposition client' END||' · '||q.reference,'commerce','avv','lot6b_generated','PDF',cv.version::text,'approved',data->>'author',q.id::text,'/api/organizations/'||p_tenant::text||'/generated-documents?documentId='||doc_id::text,ARRAY[p_kind,class]);
  INSERT INTO public.document_versions(organization_id,document_id,version_number,classification,status,metadata)
  VALUES(p_tenant,doc_id,1,class,'ACTIVE',jsonb_build_object('source','LOT6B_GENERATED','costingVersionId',cv.id,'quoteId',q.id,'opportunityId',q.opportunity_id,'kind',p_kind,'templateKey',p_kind,'templateVersion',2,'creatorId',auth.uid(),'generatedAt',stamp,'fileReference','/api/organizations/'||p_tenant::text||'/generated-documents?documentId='||doc_id::text,'pdfData',data));
  result:=jsonb_build_object('documentId',doc_id,'pdfData',data);
 END IF;
 PERFORM p6one_delivery.audit(p_tenant,'GENERATE_DOCUMENT','document',(result->>'documentId')::uuid,jsonb_build_object('reason',btrim(p_reason),'costing_version_id',cv.id,'kind',p_kind,'classification',class,'template_version',coalesce((dv.metadata->>'templateVersion')::integer,2)));
 INSERT INTO p6one_delivery.commands VALUES(p_tenant,auth.uid(),p_request,'GENERATE_DOCUMENT',body,result,statement_timestamp());RETURN result;
END $$;
CREATE FUNCTION public.p6_generated_document(p_tenant uuid,p_document uuid,p_costing uuid,p_kind text,p_request uuid,p_reason text) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$SELECT p6one_delivery.generated_document($1,$2,$3,$4,$5,$6);$$;
REVOKE ALL ON FUNCTION p6one_delivery.generated_access(uuid,text),p6one_delivery.generated_immutable(),p6one_delivery.generated_document(uuid,uuid,uuid,text,uuid,text),public.p6_generated_document(uuid,uuid,uuid,text,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION p6one_delivery.generated_access(uuid,text),p6one_delivery.generated_document(uuid,uuid,uuid,text,uuid,text),public.p6_generated_document(uuid,uuid,uuid,text,uuid,text) TO authenticated;
COMMIT;
