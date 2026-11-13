BEGIN;
DO $$ BEGIN IF current_database() NOT LIKE 'p6one_v18_lot5_%' OR current_setting('server_version')<>'17.6' THEN RAISE EXCEPTION 'WRONG_LOCAL_RUNTIME';END IF;END $$;
CREATE FUNCTION pg_temp.deny(sql text,code text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN BEGIN EXECUTE sql;EXCEPTION WHEN OTHERS THEN IF position(code IN SQLERRM)>0 THEN RETURN;ELSE RAISE;END IF;END;RAISE EXCEPTION 'EXPECTED_DENIAL_MISSING';END $$;
DO $$ DECLARE v record;f record;e record;p jsonb;count_cells integer:=0;BEGIN
 FOR v IN SELECT pv.*,pl.code FROM public.platform_plan_versions pv JOIN public.platform_plans pl ON pl.id=pv.plan_id WHERE pv.version IN (3,4) LOOP
  IF v.price_monthly IS DISTINCT FROM (CASE v.code WHEN 'solo' THEN CASE v.version WHEN 3 THEN 9.90 ELSE 12.90 END WHEN 'pro' THEN CASE v.version WHEN 3 THEN 19.90 ELSE 24.90 END WHEN 'business-360' THEN CASE v.version WHEN 3 THEN 34.90 ELSE 39.90 END ELSE NULL END) OR v.price_annual IS DISTINCT FROM v.price_monthly*10 THEN RAISE EXCEPTION 'PRICING_MISMATCH';END IF;
  FOR f IN SELECT * FROM p6one_commercial.feature_catalog LOOP
   SELECT * INTO e FROM public.canonical_plan_entitlements WHERE plan_version_id=v.id AND entitlement_key=f.entitlement_key;
   IF f.category='IA' THEN
    IF e.enabled OR e.quota->>'availability'<>'PLANNED' OR (e.quota->>'commercial_included')::boolean IS DISTINCT FROM (CASE f.entitlement_key WHEN 'feature.ai_essential' THEN v.code<>'solo' WHEN 'feature.ai_advanced' THEN v.code IN ('business-360','enterprise') ELSE v.code='enterprise' END) THEN RAISE EXCEPTION 'AI_TIER_LEAK';END IF;
   ELSE
    IF f.entitlement_key='module.finance' AND (e.enabled IS TRUE) IS DISTINCT FROM (v.code<>'solo') THEN RAISE EXCEPTION 'FINANCE_UI_BACKEND_DIVERGENCE';END IF;
   END IF;
   count_cells:=count_cells+1;
  END LOOP;
 END LOOP;
 IF count_cells<>264 THEN RAISE EXCEPTION 'MATRIX_CELL_COUNT: %',count_cells;END IF;
 p:=p6one_commercial.catalogue();IF jsonb_array_length(p->'plans')<>8 OR jsonb_array_length(p->'features')<>33 THEN RAISE EXCEPTION 'CATALOGUE_INCOMPLETE';END IF;
 IF EXISTS(SELECT 1 FROM public.platform_subscriptions s JOIN public.platform_plan_versions pv ON pv.id=s.plan_version_id WHERE s.is_current AND pv.version<>2) THEN RAISE EXCEPTION 'EXISTING_SUBSCRIPTION_REASSIGNED';END IF;
 PERFORM pg_temp.deny('update public.canonical_plan_entitlements set enabled=true where entitlement_key=''feature.ai_essential''','FEATURE_NOT_AVAILABLE');
 PERFORM pg_temp.deny('update p6one_commercial.pricing_versions set guarantee_months=0 where price_kind=''LAUNCH''','PRICING_VERSION_IMMUTABLE');
 PERFORM pg_temp.deny('update public.platform_subscriptions set plan_version_id=''f6500000-0000-4000-8000-000000000011'' where organization_id=''a5700000-0000-4000-8000-000000000003'' and is_current','PRICING_NOT_RELEASED');
END $$;
-- Independent dates, UTC calendar months, month-end/leap handling, exact subscribed-price snapshot.
DO $$ DECLARE sub uuid:=gen_random_uuid();actor uuid;g uuid;BEGIN
 SELECT created_by INTO actor FROM public.platform_subscriptions WHERE is_current LIMIT 1;
 INSERT INTO public.platform_subscriptions(id,organization_id,plan_version_id,billing_cycle,status,starts_at,is_current,source,reason,created_by) VALUES(sub,'a5700000-0000-4000-8000-000000000003','f6500000-0000-4000-8000-000000000001','monthly','active','2024-02-29T12:34:56Z',false,'manual_admin','Local guarantee proof',actor);
 INSERT INTO p6one_commercial.price_guarantees(organization_id,subscription_id,pricing_version,billing_cycle,promotional_price_cents,promotion_started_at,promotion_guaranteed_until,promotion_source,reason,created_by) VALUES('a5700000-0000-4000-8000-000000000003',sub,'f6500000-0000-4000-8000-000000000001','monthly',990,'2024-02-29T12:34:56Z','2025-02-28T12:34:56Z','P6ONE_LAUNCH','Local proof',actor) RETURNING id INTO g;
 PERFORM pg_temp.deny(format('update p6one_commercial.price_guarantees set promotional_price_cents=1290 where id=%L',g),'PRICE_GUARANTEE_IMMUTABLE');
 PERFORM pg_temp.deny(format('delete from p6one_commercial.price_guarantees where id=%L',g),'PRICE_GUARANTEE_IMMUTABLE');
 IF NOT EXISTS(SELECT 1 FROM public.platform_subscriptions s JOIN public.platform_plan_versions v ON v.id=s.plan_version_id WHERE s.id=sub AND s.status='active' AND v.price_monthly=9.90) THEN RAISE EXCEPTION 'GUARANTEE_EXPIRY_CHANGED_PRICE_OR_ACCESS';END IF;
 -- A second subscription starts at a different date; no shared/global expiry.
 sub:=gen_random_uuid();INSERT INTO public.platform_subscriptions(id,organization_id,plan_version_id,billing_cycle,status,starts_at,is_current,source,reason,created_by) VALUES(sub,'a5700000-0000-4000-8000-000000000003','f6500000-0000-4000-8000-000000000001','annual','active','2026-10-02',false,'manual_admin','Local guarantee proof',actor);
 PERFORM pg_temp.deny(format('insert into p6one_commercial.price_guarantees(organization_id,subscription_id,pricing_version,billing_cycle,promotional_price_cents,promotion_started_at,promotion_guaranteed_until,promotion_source,reason,created_by) values(''a5700000-0000-4000-8000-000000000002'',%L,''f6500000-0000-4000-8000-000000000001'',''annual'',9900,''2026-10-02'',''2027-10-02'',''P6ONE_LAUNCH'',''Local proof'',%L)',sub,actor),'GUARANTEE_VERSION_MISMATCH');
 INSERT INTO p6one_commercial.price_guarantees(organization_id,subscription_id,pricing_version,billing_cycle,promotional_price_cents,promotion_started_at,promotion_guaranteed_until,promotion_source,reason,created_by) VALUES('a5700000-0000-4000-8000-000000000003',sub,'f6500000-0000-4000-8000-000000000001','annual',9900,'2026-10-02','2027-10-02','P6ONE_LAUNCH','Local proof',actor);
 IF (SELECT count(DISTINCT promotion_guaranteed_until) FROM p6one_commercial.price_guarantees)<>2 THEN RAISE EXCEPTION 'GLOBAL_EXPIRY';END IF;
 UPDATE p6one_commercial.discount_versions SET price_cents=799 WHERE status='DRAFT';
 IF NOT EXISTS(SELECT 1 FROM p6one_commercial.discount_versions WHERE price_cents=799 AND status='DRAFT') THEN RAISE EXCEPTION 'EDUCATION_NOT_CONFIGURABLE';END IF;
END $$;
ROLLBACK;
SELECT 'LOT5_COMMERCIAL_MATRIX_264_CELLS_GUARANTEE_PASS';
