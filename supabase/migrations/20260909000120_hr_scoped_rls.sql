-- S1.2 derived candidate: historical 20260707004000_replace_29_hr_universal_policies.sql with Platform Superadmin bypass removed.
-- Superadmin remains subject to organization membership, explicit ACL/ABAC and RLS.
-- CANDIDATE ONLY - CLONE VALIDATED, NEVER APPLIED TO ONEPILOT REMOTE IN PHASE 1A.4.
-- Removes the exact 29 universal HR policies plus six overlapping permissive
-- absence policies whose OR semantics would otherwise defeat the scoped replacements.
BEGIN;

CREATE OR REPLACE FUNCTION public.current_hr_employee_id(target_organization_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
SET row_security = off
AS $function$
  SELECT employee.id
  FROM public.hr_employees AS employee
  WHERE employee.organization_id = target_organization_id
    AND employee.user_id = auth.uid()
    AND employee.is_active
  LIMIT 1
$function$;

REVOKE ALL ON FUNCTION public.current_hr_employee_id(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_hr_employee_id(uuid) TO authenticated, service_role;

-- Exact 29 universal policies from the 1A.3 inventory.
DROP POLICY IF EXISTS hr_absence_approvals_select_authenticated ON public.hr_absence_approvals;
DROP POLICY IF EXISTS hr_absence_requests_select_authenticated ON public.hr_absence_requests;
DROP POLICY IF EXISTS hr_employee_skills_select_authenticated ON public.hr_employee_skills;
DROP POLICY IF EXISTS onepilot_lot2_delete_hr_employee_skills ON public.hr_employee_skills;
DROP POLICY IF EXISTS onepilot_lot2_insert_hr_employee_skills ON public.hr_employee_skills;
DROP POLICY IF EXISTS onepilot_lot2_select_hr_employee_skills ON public.hr_employee_skills;
DROP POLICY IF EXISTS onepilot_lot2_update_hr_employee_skills ON public.hr_employee_skills;
DROP POLICY IF EXISTS onepilot_lot2_delete_hr_onboarding_plans ON public.hr_onboarding_plans;
DROP POLICY IF EXISTS onepilot_lot2_insert_hr_onboarding_plans ON public.hr_onboarding_plans;
DROP POLICY IF EXISTS onepilot_lot2_select_hr_onboarding_plans ON public.hr_onboarding_plans;
DROP POLICY IF EXISTS onepilot_lot2_update_hr_onboarding_plans ON public.hr_onboarding_plans;
DROP POLICY IF EXISTS onepilot_lot2_delete_hr_review_cycles ON public.hr_review_cycles;
DROP POLICY IF EXISTS onepilot_lot2_insert_hr_review_cycles ON public.hr_review_cycles;
DROP POLICY IF EXISTS onepilot_lot2_select_hr_review_cycles ON public.hr_review_cycles;
DROP POLICY IF EXISTS onepilot_lot2_update_hr_review_cycles ON public.hr_review_cycles;
DROP POLICY IF EXISTS onepilot_lot2_delete_hr_review_items ON public.hr_review_items;
DROP POLICY IF EXISTS onepilot_lot2_insert_hr_review_items ON public.hr_review_items;
DROP POLICY IF EXISTS onepilot_lot2_select_hr_review_items ON public.hr_review_items;
DROP POLICY IF EXISTS onepilot_lot2_update_hr_review_items ON public.hr_review_items;
DROP POLICY IF EXISTS onepilot_lot2_delete_hr_skill_catalog ON public.hr_skill_catalog;
DROP POLICY IF EXISTS onepilot_lot2_insert_hr_skill_catalog ON public.hr_skill_catalog;
DROP POLICY IF EXISTS onepilot_lot2_select_hr_skill_catalog ON public.hr_skill_catalog;
DROP POLICY IF EXISTS onepilot_lot2_update_hr_skill_catalog ON public.hr_skill_catalog;
DROP POLICY IF EXISTS hr_skill_domains_select_authenticated ON public.hr_skill_domains;
DROP POLICY IF EXISTS hr_skills_select_authenticated ON public.hr_skills;
DROP POLICY IF EXISTS onepilot_lot2_delete_hr_time_activity_entries ON public.hr_time_activity_entries;
DROP POLICY IF EXISTS onepilot_lot2_insert_hr_time_activity_entries ON public.hr_time_activity_entries;
DROP POLICY IF EXISTS onepilot_lot2_select_hr_time_activity_entries ON public.hr_time_activity_entries;
DROP POLICY IF EXISTS onepilot_lot2_update_hr_time_activity_entries ON public.hr_time_activity_entries;

-- Existing permissive overlaps on absence tables must also be replaced.
DROP POLICY IF EXISTS organization_members_can_insert ON public.hr_absence_approvals;
DROP POLICY IF EXISTS organization_members_can_read ON public.hr_absence_approvals;
DROP POLICY IF EXISTS organization_hr_can_delete ON public.hr_absence_requests;
DROP POLICY IF EXISTS organization_members_can_insert ON public.hr_absence_requests;
DROP POLICY IF EXISTS organization_members_can_read ON public.hr_absence_requests;
DROP POLICY IF EXISTS organization_members_can_update ON public.hr_absence_requests;

DROP POLICY IF EXISTS hr_absence_requests_scoped_select ON public.hr_absence_requests;
DROP POLICY IF EXISTS hr_absence_requests_scoped_insert ON public.hr_absence_requests;
DROP POLICY IF EXISTS hr_absence_requests_scoped_update ON public.hr_absence_requests;
DROP POLICY IF EXISTS hr_absence_requests_hr_delete ON public.hr_absence_requests;
DROP POLICY IF EXISTS hr_absence_approvals_scoped_select ON public.hr_absence_approvals;
DROP POLICY IF EXISTS hr_employee_skills_scoped_select ON public.hr_employee_skills;
DROP POLICY IF EXISTS hr_employee_skills_scoped_insert ON public.hr_employee_skills;
DROP POLICY IF EXISTS hr_employee_skills_scoped_update ON public.hr_employee_skills;
DROP POLICY IF EXISTS hr_employee_skills_hr_delete ON public.hr_employee_skills;
DROP POLICY IF EXISTS hr_skill_catalog_member_select ON public.hr_skill_catalog;
DROP POLICY IF EXISTS hr_skill_catalog_hr_insert ON public.hr_skill_catalog;
DROP POLICY IF EXISTS hr_skill_catalog_hr_update ON public.hr_skill_catalog;
DROP POLICY IF EXISTS hr_skill_catalog_admin_delete ON public.hr_skill_catalog;
DROP POLICY IF EXISTS hr_skill_domains_member_select ON public.hr_skill_domains;
DROP POLICY IF EXISTS hr_skills_member_select ON public.hr_skills;
DROP POLICY IF EXISTS hr_review_cycles_member_select ON public.hr_review_cycles;
DROP POLICY IF EXISTS hr_review_cycles_hr_insert ON public.hr_review_cycles;
DROP POLICY IF EXISTS hr_review_cycles_hr_update ON public.hr_review_cycles;
DROP POLICY IF EXISTS hr_review_cycles_admin_delete ON public.hr_review_cycles;
DROP POLICY IF EXISTS hr_onboarding_plans_scoped_select ON public.hr_onboarding_plans;
DROP POLICY IF EXISTS hr_onboarding_plans_hr_insert ON public.hr_onboarding_plans;
DROP POLICY IF EXISTS hr_onboarding_plans_manager_hr_update ON public.hr_onboarding_plans;
DROP POLICY IF EXISTS hr_onboarding_plans_hr_delete ON public.hr_onboarding_plans;
DROP POLICY IF EXISTS hr_review_items_scoped_select ON public.hr_review_items;
DROP POLICY IF EXISTS hr_review_items_manager_hr_insert ON public.hr_review_items;
DROP POLICY IF EXISTS hr_review_items_manager_hr_update ON public.hr_review_items;
DROP POLICY IF EXISTS hr_review_items_hr_delete ON public.hr_review_items;
DROP POLICY IF EXISTS hr_time_entries_scoped_select ON public.hr_time_activity_entries;
DROP POLICY IF EXISTS hr_time_entries_self_insert ON public.hr_time_activity_entries;
DROP POLICY IF EXISTS hr_time_entries_scoped_update ON public.hr_time_activity_entries;
DROP POLICY IF EXISTS hr_time_entries_scoped_delete ON public.hr_time_activity_entries;

CREATE POLICY hr_absence_requests_scoped_select
  ON public.hr_absence_requests FOR SELECT TO authenticated
  USING (
    (
      public.is_organization_member(organization_id)
      AND (
        employee_id = public.current_hr_employee_id(organization_id)
        OR manager_employee_id = public.current_hr_employee_id(organization_id)
        OR public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh', 'direction'])
      )
    )
  );

CREATE POLICY hr_absence_requests_scoped_insert
  ON public.hr_absence_requests FOR INSERT TO authenticated
  WITH CHECK (
    (
      public.is_organization_member(organization_id)
      AND (
        (employee_id = public.current_hr_employee_id(organization_id) AND created_by = auth.uid())
        OR public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh'])
      )
    )
  );

CREATE POLICY hr_absence_requests_scoped_update
  ON public.hr_absence_requests FOR UPDATE TO authenticated
  USING (
    (
      public.is_organization_member(organization_id)
      AND (
        (employee_id = public.current_hr_employee_id(organization_id) AND status IN ('draft', 'submitted', 'cancelled'))
        OR public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh'])
      )
    )
  )
  WITH CHECK (
    (
      public.is_organization_member(organization_id)
      AND (
        (
          employee_id = public.current_hr_employee_id(organization_id)
          AND created_by = auth.uid()
          AND status IN ('draft', 'submitted', 'cancelled')
        )
        OR public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh'])
      )
    )
  );

CREATE POLICY hr_absence_requests_hr_delete
  ON public.hr_absence_requests FOR DELETE TO authenticated
  USING (
    public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh'])
  );

CREATE POLICY hr_absence_approvals_scoped_select
  ON public.hr_absence_approvals FOR SELECT TO authenticated
  USING (
    (
      public.is_organization_member(organization_id)
      AND EXISTS (
        SELECT 1
        FROM public.hr_absence_requests AS request
        WHERE request.id = request_id
          AND request.organization_id = organization_id
          AND (
            request.employee_id = public.current_hr_employee_id(organization_id)
            OR request.manager_employee_id = public.current_hr_employee_id(organization_id)
            OR public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh', 'direction'])
          )
      )
    )
  );

-- Approval rows are written only by the controlled SECURITY DEFINER RPC.
REVOKE INSERT, UPDATE, DELETE ON TABLE public.hr_absence_approvals FROM authenticated;
GRANT SELECT ON TABLE public.hr_absence_approvals TO authenticated;

CREATE POLICY hr_employee_skills_scoped_select
  ON public.hr_employee_skills FOR SELECT TO authenticated
  USING (
    (
      public.is_organization_member(organization_id)
      AND (
        employee_id = public.current_hr_employee_id(organization_id)
        OR EXISTS (
          SELECT 1 FROM public.hr_employees AS employee
          WHERE employee.id = employee_id
            AND employee.organization_id = organization_id
            AND employee.manager_employee_id = public.current_hr_employee_id(organization_id)
        )
        OR public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh', 'direction'])
      )
    )
  );

CREATE POLICY hr_employee_skills_scoped_insert
  ON public.hr_employee_skills FOR INSERT TO authenticated
  WITH CHECK (
    (
      public.is_organization_member(organization_id)
      AND (
        employee_id = public.current_hr_employee_id(organization_id)
        OR public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh'])
      )
    )
  );

CREATE POLICY hr_employee_skills_scoped_update
  ON public.hr_employee_skills FOR UPDATE TO authenticated
  USING (
    (
      public.is_organization_member(organization_id)
      AND (
        employee_id = public.current_hr_employee_id(organization_id)
        OR public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh'])
      )
    )
  )
  WITH CHECK (
    (
      public.is_organization_member(organization_id)
      AND (
        employee_id = public.current_hr_employee_id(organization_id)
        OR public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh'])
      )
    )
  );

CREATE POLICY hr_employee_skills_hr_delete
  ON public.hr_employee_skills FOR DELETE TO authenticated
  USING (
    public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh'])
  );

CREATE POLICY hr_skill_catalog_member_select
  ON public.hr_skill_catalog FOR SELECT TO authenticated
  USING (public.is_organization_member(organization_id));
CREATE POLICY hr_skill_catalog_hr_insert
  ON public.hr_skill_catalog FOR INSERT TO authenticated
  WITH CHECK (public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh']));
CREATE POLICY hr_skill_catalog_hr_update
  ON public.hr_skill_catalog FOR UPDATE TO authenticated
  USING (public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh']))
  WITH CHECK (public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh']));
CREATE POLICY hr_skill_catalog_admin_delete
  ON public.hr_skill_catalog FOR DELETE TO authenticated
  USING (public.has_organization_role(organization_id, ARRAY['owner', 'admin']));

CREATE POLICY hr_skill_domains_member_select
  ON public.hr_skill_domains FOR SELECT TO authenticated
  USING (public.is_organization_member(organization_id));
CREATE POLICY hr_skills_member_select
  ON public.hr_skills FOR SELECT TO authenticated
  USING (public.is_organization_member(organization_id));

CREATE POLICY hr_review_cycles_member_select
  ON public.hr_review_cycles FOR SELECT TO authenticated
  USING (public.is_organization_member(organization_id));
CREATE POLICY hr_review_cycles_hr_insert
  ON public.hr_review_cycles FOR INSERT TO authenticated
  WITH CHECK (public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh', 'direction']));
CREATE POLICY hr_review_cycles_hr_update
  ON public.hr_review_cycles FOR UPDATE TO authenticated
  USING (public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh', 'direction']))
  WITH CHECK (public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh', 'direction']));
CREATE POLICY hr_review_cycles_admin_delete
  ON public.hr_review_cycles FOR DELETE TO authenticated
  USING (public.has_organization_role(organization_id, ARRAY['owner', 'admin']));

CREATE POLICY hr_onboarding_plans_scoped_select
  ON public.hr_onboarding_plans FOR SELECT TO authenticated
  USING (
    (
      public.is_organization_member(organization_id)
      AND (
        employee_id = public.current_hr_employee_id(organization_id)
        OR manager_employee_id = public.current_hr_employee_id(organization_id)
        OR public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh', 'direction'])
      )
    )
  );
CREATE POLICY hr_onboarding_plans_hr_insert
  ON public.hr_onboarding_plans FOR INSERT TO authenticated
  WITH CHECK (public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh']));
CREATE POLICY hr_onboarding_plans_manager_hr_update
  ON public.hr_onboarding_plans FOR UPDATE TO authenticated
  USING (
    (
      public.is_organization_member(organization_id)
      AND (
        manager_employee_id = public.current_hr_employee_id(organization_id)
        OR public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh'])
      )
    )
  )
  WITH CHECK (
    (
      public.is_organization_member(organization_id)
      AND (
        manager_employee_id = public.current_hr_employee_id(organization_id)
        OR public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh'])
      )
    )
  );
CREATE POLICY hr_onboarding_plans_hr_delete
  ON public.hr_onboarding_plans FOR DELETE TO authenticated
  USING (public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh']));

CREATE POLICY hr_review_items_scoped_select
  ON public.hr_review_items FOR SELECT TO authenticated
  USING (
    (
      public.is_organization_member(organization_id)
      AND (
        employee_id = public.current_hr_employee_id(organization_id)
        OR manager_employee_id = public.current_hr_employee_id(organization_id)
        OR public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh', 'direction'])
      )
    )
  );
CREATE POLICY hr_review_items_manager_hr_insert
  ON public.hr_review_items FOR INSERT TO authenticated
  WITH CHECK (
    (
      public.is_organization_member(organization_id)
      AND (
        manager_employee_id = public.current_hr_employee_id(organization_id)
        OR public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh'])
      )
    )
  );
CREATE POLICY hr_review_items_manager_hr_update
  ON public.hr_review_items FOR UPDATE TO authenticated
  USING (
    (
      public.is_organization_member(organization_id)
      AND (
        manager_employee_id = public.current_hr_employee_id(organization_id)
        OR public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh'])
      )
    )
  )
  WITH CHECK (
    (
      public.is_organization_member(organization_id)
      AND (
        manager_employee_id = public.current_hr_employee_id(organization_id)
        OR public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh'])
      )
    )
  );
CREATE POLICY hr_review_items_hr_delete
  ON public.hr_review_items FOR DELETE TO authenticated
  USING (public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh']));

CREATE POLICY hr_time_entries_scoped_select
  ON public.hr_time_activity_entries FOR SELECT TO authenticated
  USING (
    (
      public.is_organization_member(organization_id)
      AND (
        employee_id = public.current_hr_employee_id(organization_id)
        OR EXISTS (
          SELECT 1 FROM public.hr_employees AS employee
          WHERE employee.id = employee_id
            AND employee.organization_id = organization_id
            AND employee.manager_employee_id = public.current_hr_employee_id(organization_id)
        )
        OR public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh', 'direction'])
      )
    )
  );
CREATE POLICY hr_time_entries_self_insert
  ON public.hr_time_activity_entries FOR INSERT TO authenticated
  WITH CHECK (
    (
      public.is_organization_member(organization_id)
      AND employee_id = public.current_hr_employee_id(organization_id)
      AND created_by = auth.uid()
    )
  );
CREATE POLICY hr_time_entries_scoped_update
  ON public.hr_time_activity_entries FOR UPDATE TO authenticated
  USING (
    (
      public.is_organization_member(organization_id)
      AND (
        (employee_id = public.current_hr_employee_id(organization_id) AND COALESCE(time_entry_status, status, 'draft') = 'draft')
        OR EXISTS (
          SELECT 1 FROM public.hr_employees AS employee
          WHERE employee.id = employee_id
            AND employee.organization_id = organization_id
            AND employee.manager_employee_id = public.current_hr_employee_id(organization_id)
        )
        OR public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh'])
      )
    )
  )
  WITH CHECK (
    (
      public.is_organization_member(organization_id)
      AND (
        (employee_id = public.current_hr_employee_id(organization_id) AND COALESCE(time_entry_status, status, 'draft') = 'draft')
        OR EXISTS (
          SELECT 1 FROM public.hr_employees AS employee
          WHERE employee.id = employee_id
            AND employee.organization_id = organization_id
            AND employee.manager_employee_id = public.current_hr_employee_id(organization_id)
        )
        OR public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh'])
      )
    )
  );
CREATE POLICY hr_time_entries_scoped_delete
  ON public.hr_time_activity_entries FOR DELETE TO authenticated
  USING (
    (
      public.is_organization_member(organization_id)
      AND (
        (employee_id = public.current_hr_employee_id(organization_id) AND COALESCE(time_entry_status, status, 'draft') = 'draft')
        OR public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'rh'])
      )
    )
  );

COMMIT;
