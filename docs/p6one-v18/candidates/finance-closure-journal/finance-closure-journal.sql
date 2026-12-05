BEGIN;

-- Internal adjustment journal. The management-review revisions stay separate.
CREATE TABLE p6one_finance_closure.journal_periods (
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  month date NOT NULL CHECK (extract(day FROM month)=1),
  locked boolean NOT NULL DEFAULT false,
  revision integer NOT NULL CHECK (revision>0),
  PRIMARY KEY (organization_id,month)
);
CREATE TABLE p6one_finance_closure.journal_entries (
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  month date NOT NULL CHECK (extract(day FROM month)=1),
  posted_on date NOT NULL CHECK (posted_on>=month AND posted_on<month+interval '1 month'),
  kind text NOT NULL CHECK (kind IN ('PCA','FAE','FNP','CCA')),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  signed_minor_units bigint NOT NULL CHECK (signed_minor_units BETWEEN -9007199254740991 AND 9007199254740991 AND signed_minor_units<>0),
  source_key text NOT NULL CHECK (length(source_key) BETWEEN 1 AND 150),
  reverses_entry_id uuid,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (organization_id,id),
  UNIQUE (organization_id,reverses_entry_id),
  FOREIGN KEY (organization_id,reverses_entry_id) REFERENCES p6one_finance_closure.journal_entries(organization_id,id)
);
CREATE UNIQUE INDEX finance_closure_journal_original_source
  ON p6one_finance_closure.journal_entries(organization_id,month,kind,source_key)
  WHERE reverses_entry_id IS NULL;
CREATE INDEX finance_closure_journal_month
  ON p6one_finance_closure.journal_entries(organization_id,month,posted_on,id);

CREATE TABLE p6one_finance_closure.journal_commands (
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  command_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  request jsonb NOT NULL,
  response jsonb NOT NULL,
  PRIMARY KEY (organization_id,command_id)
);
ALTER TABLE p6one_finance_closure.journal_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE p6one_finance_closure.journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE p6one_finance_closure.journal_commands ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_finance_closure.journal_periods,p6one_finance_closure.journal_entries,
  p6one_finance_closure.journal_commands FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.p6one_finance_closure_journal(
  p_tenant uuid, p_month date, p_action text, p_command_id uuid DEFAULT NULL,
  p_expected_revision integer DEFAULT NULL, p_kind text DEFAULT NULL, p_currency text DEFAULT NULL,
  p_signed_minor_units bigint DEFAULT NULL, p_source_key text DEFAULT NULL,
  p_original_entry_id uuid DEFAULT NULL, p_reopen_reason text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
  v_actor uuid := auth.uid();
  v_next date;
  v_period p6one_finance_closure.journal_periods%ROWTYPE;
  v_prior p6one_finance_closure.journal_commands%ROWTYPE;
  v_original p6one_finance_closure.journal_entries%ROWTYPE;
  v_entry uuid;
  v_request jsonb;
  v_result jsonb;
  v_required text;
BEGIN
  IF v_actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p_tenant IS NULL
    OR public.is_organization_member(p_tenant) IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
    OR p6one_finance_period.scope_allowed(p_tenant,'finance.margins','view') IS NOT TRUE THEN
    RAISE EXCEPTION 'FINANCE_CLOSURE_JOURNAL_DENIED' USING ERRCODE='42501';
  END IF;
  IF p6one_session_read.require_active(true) IS NULL THEN
    RAISE EXCEPTION 'FINANCE_CLOSURE_JOURNAL_DENIED' USING ERRCODE='42501';
  END IF;
  IF p_month IS NULL OR p_month < DATE '1900-01-01' OR p_month >= DATE '2199-12-01'
    OR extract(day FROM p_month)<>1 OR p_action IS NULL
    OR p_action NOT IN ('get','post','lock','reopen','reverse') THEN
    RAISE EXCEPTION 'FINANCE_CLOSURE_JOURNAL_INPUT' USING ERRCODE='22023';
  END IF;
  v_next := (p_month+interval '1 month')::date;

  IF p_action='get' THEN
    WITH entries AS (
      SELECT e.id,e.posted_on,e.kind,e.currency,e.signed_minor_units,e.source_key,e.reverses_entry_id
      FROM p6one_finance_closure.journal_entries e
      WHERE e.organization_id=p_tenant AND e.month IN (p_month,v_next)
      ORDER BY e.posted_on,e.id LIMIT 501
    ), snapshot AS (
      SELECT count(*) AS entry_count,jsonb_agg(jsonb_build_object(
        'id',e.id,'organizationId',p_tenant,'journalId',p_tenant,'postedOn',e.posted_on,
        'kind',e.kind,'currency',e.currency,'signedMinorUnits',e.signed_minor_units,
        'reconciliationKey',e.source_key,'status','posted','reversesEntryId',e.reverses_entry_id
      ) ORDER BY e.posted_on,e.id) AS rows FROM entries e
    )
    SELECT jsonb_build_object(
      'organizationId',p_tenant,'journalId',p_tenant,'month',p_month,
      'locked',coalesce(p.locked,false),'revision',coalesce(p.revision,0),
      'completeCoverage',CASE WHEN s.entry_count<=500 THEN
        jsonb_build_object('from',p_month,'through',(v_next+interval '1 month')::date-1) END,
      'entries',CASE WHEN s.entry_count<=500 THEN coalesce(s.rows,'[]'::jsonb) ELSE '[]'::jsonb END,
      'limitExceeded',s.entry_count>500
    ) INTO v_result
    FROM snapshot s LEFT JOIN p6one_finance_closure.journal_periods p
      ON p.organization_id=p_tenant AND p.month=p_month;
    RETURN v_result;
  END IF;

  v_required := CASE WHEN p_action IN ('post','reverse') THEN 'VALIDATE' ELSE 'APPROVE' END;
  IF public.p6one_authorize(p_tenant,'finance',v_required) IS NOT TRUE
    OR p6one_finance_period.scope_allowed(p_tenant,'finance.margins','edit') IS NOT TRUE THEN
    RAISE EXCEPTION 'FINANCE_CLOSURE_JOURNAL_DENIED' USING ERRCODE='42501';
  END IF;
  IF p_command_id IS NULL OR p_expected_revision IS NULL OR p_expected_revision<0
    OR (p_action='post' AND (
      p_kind IS NULL OR p_kind NOT IN ('PCA','FAE','FNP','CCA')
      OR p_currency IS NULL OR p_currency !~ '^[A-Z]{3}$'
      OR p_signed_minor_units IS NULL OR p_signed_minor_units=0 OR
        p_signed_minor_units NOT BETWEEN -9007199254740991 AND 9007199254740991
      OR p_source_key IS NULL OR btrim(p_source_key)<>p_source_key OR p_source_key ~ '[[:cntrl:]]'
      OR length(p_source_key) NOT BETWEEN 1 AND 150
    ))
    OR (p_action<>'post' AND (p_kind IS NOT NULL OR p_currency IS NOT NULL OR p_signed_minor_units IS NOT NULL OR p_source_key IS NOT NULL))
    OR ((p_action='reverse')<>(p_original_entry_id IS NOT NULL))
    OR (p_action='reopen' AND (p_reopen_reason IS NULL OR length(btrim(p_reopen_reason)) NOT BETWEEN 1 AND 500))
    OR (p_action<>'reopen' AND p_reopen_reason IS NOT NULL) THEN
    RAISE EXCEPTION 'FINANCE_CLOSURE_JOURNAL_INPUT' USING ERRCODE='22023';
  END IF;

  -- Commands may change both months. Serialize only commands in this tenant's journal.
  PERFORM pg_advisory_xact_lock(hashtextextended('finance-closure-journal:'||p_tenant::text,0));
  v_request := jsonb_build_array(p_month,p_action,p_expected_revision,p_kind,p_currency,
    p_signed_minor_units,p_source_key,p_original_entry_id,btrim(p_reopen_reason));
  SELECT c.* INTO v_prior FROM p6one_finance_closure.journal_commands c
   WHERE c.organization_id=p_tenant AND c.command_id=p_command_id;
  IF FOUND THEN
    IF v_prior.request<>v_request OR v_prior.actor_id<>v_actor THEN
      RAISE EXCEPTION 'FINANCE_CLOSURE_COMMAND_CONFLICT' USING ERRCODE='PT409';
    END IF;
    RETURN v_prior.response;
  END IF;

  SELECT p.* INTO v_period FROM p6one_finance_closure.journal_periods p
    WHERE p.organization_id=p_tenant AND p.month=p_month;
  IF coalesce(v_period.revision,0)<>p_expected_revision THEN
    RAISE EXCEPTION 'FINANCE_CLOSURE_STALE_REVISION' USING ERRCODE='PT409';
  END IF;
  IF p_action IN ('post','lock') AND coalesce(v_period.locked,false)
    OR p_action IN ('reopen','reverse') AND v_period.locked IS NOT TRUE THEN
    RAISE EXCEPTION 'FINANCE_CLOSURE_INVALID_STATE' USING ERRCODE='PT409';
  END IF;

  IF p_action='post' THEN
    INSERT INTO p6one_finance_closure.journal_entries (
      organization_id,month,posted_on,kind,currency,signed_minor_units,source_key
    ) VALUES (p_tenant,p_month,v_next-1,p_kind,p_currency,p_signed_minor_units,p_source_key)
      ON CONFLICT DO NOTHING RETURNING id INTO v_entry;
    IF v_entry IS NULL THEN
      RAISE EXCEPTION 'FINANCE_CLOSURE_DUPLICATE_SOURCE' USING ERRCODE='PT409';
    END IF;
  ELSIF p_action='reverse' THEN
    IF EXISTS (SELECT FROM p6one_finance_closure.journal_periods p
      WHERE p.organization_id=p_tenant AND p.month=v_next AND p.locked) THEN
      RAISE EXCEPTION 'FINANCE_CLOSURE_NEXT_MONTH_LOCKED' USING ERRCODE='PT409';
    END IF;
    SELECT e.* INTO v_original FROM p6one_finance_closure.journal_entries e
      WHERE e.organization_id=p_tenant AND e.id=p_original_entry_id
        AND e.month=p_month AND e.reverses_entry_id IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'FINANCE_CLOSURE_ORIGINAL_NOT_FOUND' USING ERRCODE='PT404';
    END IF;
    INSERT INTO p6one_finance_closure.journal_entries (
      organization_id,month,posted_on,kind,currency,signed_minor_units,source_key,reverses_entry_id
    ) VALUES (p_tenant,v_next,v_next,v_original.kind,v_original.currency,
      -v_original.signed_minor_units,v_original.source_key,v_original.id)
      ON CONFLICT DO NOTHING RETURNING id INTO v_entry;
    IF v_entry IS NULL THEN
      RAISE EXCEPTION 'FINANCE_CLOSURE_DUPLICATE_REVERSAL' USING ERRCODE='PT409';
    END IF;
    INSERT INTO p6one_finance_closure.journal_periods AS period (organization_id,month,locked,revision)
      VALUES (p_tenant,v_next,false,1)
      ON CONFLICT (organization_id,month) DO UPDATE SET revision=period.revision+1;
  END IF;

  INSERT INTO p6one_finance_closure.journal_periods AS period (organization_id,month,locked,revision)
    VALUES (p_tenant,p_month,p_action IN ('lock','reverse'),1)
    ON CONFLICT (organization_id,month) DO UPDATE SET locked=excluded.locked,revision=period.revision+1
    RETURNING * INTO v_period;
  v_result := jsonb_build_object('month',p_month,'locked',v_period.locked,
    'revision',v_period.revision,'entryId',v_entry);
  INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
    VALUES (v_actor,p_tenant,'finance.closure.journal.'||p_action,'finance_closure_journal',
      v_entry,'success',jsonb_strip_nulls(jsonb_build_object('month',p_month,
        'revision',v_period.revision,'commandId',p_command_id,'reopenReason',btrim(p_reopen_reason),
        'reversesEntryId',p_original_entry_id)));
  INSERT INTO p6one_finance_closure.journal_commands(organization_id,command_id,actor_id,request,response)
    VALUES (p_tenant,p_command_id,v_actor,v_request,v_result);
  RETURN v_result;
END;
$body$;
REVOKE ALL ON FUNCTION public.p6one_finance_closure_journal(uuid,date,text,uuid,integer,text,text,bigint,text,uuid,text)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_closure_journal(uuid,date,text,uuid,integer,text,text,bigint,text,uuid,text)
  TO authenticated;

COMMIT;