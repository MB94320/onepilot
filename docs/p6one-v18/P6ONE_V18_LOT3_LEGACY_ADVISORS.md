# P6ONE V18 LOT3 — advisors DEV (2026-10-01)

Source : contrôle Supabase security 2026-10-01T11:14:06.266Z ; aucune remediation legacy distante sous la recette. A = dépendance du noyau Admin V18, B = backlog hors surfaces Admin V18 actuellement montées. B ne signifie PAS sans risque ni acceptation globale de sécurité. Le forward-fix final LOT3 est appliqué ; les findings legacy listés ici n’ont pas été modifiés par ce cutover.

## LEGACY_RH_DELETE_AUDIT_FK_DEFECT — backlog RH

- Reproduction DEV : la suppression physique d’une ressource appelle `audit_hr_employee_changes()` après disparition de la ligne ; l’insertion dans `hr_audit_logs` référence alors l’employé supprimé et la FK annule toute la transaction.
- Classement : B, legacy RH, hors actions Admin LOT3. Admin LOT3 n’expose ni suppression physique ni archivage artificiel de ressource.
- Décision : ne pas modifier le trigger/FK dans LOT3. Les ressources synthétiques ASTERIA `AST-1127 Élise Morel` et `AST-1134 Marc Weber` restent non rattachées et intégrées au dataset de test.
- Backlog exact : redéfinir l’ordre et/ou le modèle de référence de l’audit de suppression, puis prouver historique, FK, RLS, rollback et non-régression RH dans le lot RH dédié.

A : trois tables RLS sans policies sont fermées par défaut ; accès privé SECDEF via garde de registre/session/tenant. Exécution authenticated des helpers explicitement nécessaires est intentionnelle, gardes testées. Aucun finding p6_admin_* ou p6one_admin. Le statut Founder erroné est un défaut de projection, traité dans le candidat produit.

B : vues RH/Projects definer, neuf tables legacy sans RLS et fonctions HR/Projects exposées doivent être reprises dans le backlog sécurité exact ci-dessous (priorité élevée pour ERROR et anon SECDEF). Ne pas les masquer ni désactiver automatiquement sous recette Admin. Triggers et helpers à auditer individuellement : un RETURNS trigger ne constitue pas une RPC métier appelable mais ses ACL restent à durcir. set_updated_at est un helper commun ; pas de nom dynamique ni DML dans sa définition, hardening search_path conservé au backlog transversal. Auth leaked-password protection : changement de configuration Auth hors autorisation présente.

## rls_enabled_no_policy — INFO — 3

Remédiation : [documentation Supabase](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy).

- A : public.authorization_audit_logs.
- A : public.platform_role_simulation_sessions.
- A : public.platform_superadmins.

## security_definer_view — ERROR — 4

Remédiation : [documentation Supabase](https://supabase.com/docs/guides/database/database-linter?lint=0010_security_definer_view).

- B : public.hr_employee_audit_history.
- B : public.project_staffing_project_overview.
- B : public.project_staffing_employee_overview.
- B : public.project_staffing_skill_match_overview.

## function_search_path_mutable — WARN — 10

Remédiation : [documentation Supabase](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable).

- B : public.set_updated_at.
- B : public.log_project_staffing_audit_event.
- B : public.get_french_easter_date.
- B : public.is_french_public_holiday.
- B : public.is_hr_absence_non_working_day.
- B : public.hr_table_has_column.
- B : public.is_hr_capacity_working_day.
- B : public.get_hr_absence_day_amount.
- B : public.calculate_hr_absence_amount.
- B : public.hr_absence_request_has_column.

## rls_disabled_in_public — ERROR — 9

Remédiation : [documentation Supabase](https://supabase.com/docs/guides/database/database-linter?lint=0013_rls_disabled_in_public).

- B : public.audit_logs.
- B : public.commandes.
- B : public.fournisseurs.
- B : public.offres.
- B : public.prospects.
- B : public.offres_gonogo.
- B : public.offres_fiche_technique.
- B : public.commande_lignes.
- B : public.commande_revues.

## anon_security_definer_function_executable — WARN — 29

Remédiation : [documentation Supabase](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable).

- B : public.audit_hr_contract_changes.
- B : public.audit_hr_employee_changes.
- B : public.auto_archive_completed_hr_absence_requests.
- B : public.create_hr_employee_with_contract(target_organization_id uuid, employee_first_name text, employee_last_name text, employee_title text, employee_preferred_name text, employee_birth_date date, employee_birth_city text, employee_birth_country_code text, employee_professional_email text, employee_personal_email text, employee_professional_phone text, employee_personal_phone text, employee_address_line_1 text, employee_address_line_2 text, employee_postal_code text, employee_city text, employee_region text, employee_country_code text, employee_site_id uuid, employee_department_id uuid, employee_job_id uuid, employee_function_id uuid, employee_manager_id uuid, employee_arrival_date date, employee_experience_years numeric, employee_employment_status text, employee_comments text, contract_type_id_value uuid, work_schedule_id_value uuid, contract_start_date date, contract_end_date date, contract_employment_status text, contract_working_time_type text, contract_activity_rate numeric, contract_weekly_hours numeric, contract_annual_working_days integer, contract_daily_working_hours numeric, contract_compensation_mode text, contract_annual_gross_salary numeric, contract_employer_charge_profile_id uuid, contract_employer_charge_rate numeric, contract_external_daily_rate numeric, contract_external_hourly_rate numeric, contract_external_overhead_rate numeric, contract_probation_start_date date, contract_probation_end_date date, contract_probation_duration_months numeric, contract_probation_renewable boolean, contract_notice_duration_months numeric, contract_status text, contract_comments text).
- B : public.ensure_default_absence_balances_2026_2027(target_organization_id uuid).
- B : public.generate_hr_employee_number(target_organization_id uuid).
- B : public.hr_absence_recalculate_balances_trigger_v5_8.
- B : public.initialize_hr_after_organization_insert.
- B : public.log_project_audit_event.
- B : public.log_project_staffing_audit_event.
- B : public.next_project_code(target_organization_id uuid, target_year integer, code_prefix text).
- B : public.recalculate_existing_hr_absence_requests_v4.
- B : public.recalculate_existing_hr_absence_requests_v5.
- B : public.recalculate_expense_report_totals(target_report_id uuid).
- B : public.recalculate_hr_absence_balances_v5_8(target_organization_id uuid).
- B : public.recalculate_hr_absence_balances_v5_9(target_organization_id uuid).
- B : public.recalculate_project_physical_progress(target_project_id uuid).
- B : public.refresh_project_audit_score(target_audit_id uuid).
- B : public.refresh_project_audit_score_trigger.
- B : public.refresh_project_progress_from_task.
- B : public.seed_default_hr_architecture(target_organization_id uuid).
- B : public.seed_default_hr_charge_profiles(target_organization_id uuid).
- B : public.set_hr_absence_request_archived(target_request_id uuid, archived boolean).
- B : public.set_hr_employee_archived(target_employee_id uuid, archived boolean).
- B : public.set_hr_employee_number.
- B : public.sync_project_from_opportunity.
- B : public.update_hr_absence_request_status_dynamic(target_request_id uuid, next_status text, actor_user_id uuid, action_comment text).
- B : public.update_hr_absence_request_status_dynamic_v6(target_request_id uuid, next_status text, actor_user_id uuid, action_comment text).
- B : public.update_hr_employee_with_contract(target_employee_id uuid, changes jsonb).

## authenticated_security_definer_function_executable — WARN — 59

Remédiation : [documentation Supabase](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable).

- B : public.assign_platform_subscription(p_organization_id uuid, p_plan_version_id uuid, p_billing_cycle text, p_status text, p_starts_at timestamp with time zone, p_renews_at timestamp with time zone, p_ends_at timestamp with time zone, p_reason text).
- B : public.audit_hr_contract_changes.
- B : public.audit_hr_employee_changes.
- B : public.auto_archive_completed_hr_absence_requests.
- B : public.create_hr_employee_with_contract(target_organization_id uuid, employee_first_name text, employee_last_name text, employee_title text, employee_preferred_name text, employee_birth_date date, employee_birth_city text, employee_birth_country_code text, employee_professional_email text, employee_personal_email text, employee_professional_phone text, employee_personal_phone text, employee_address_line_1 text, employee_address_line_2 text, employee_postal_code text, employee_city text, employee_region text, employee_country_code text, employee_site_id uuid, employee_department_id uuid, employee_job_id uuid, employee_function_id uuid, employee_manager_id uuid, employee_arrival_date date, employee_experience_years numeric, employee_employment_status text, employee_comments text, contract_type_id_value uuid, work_schedule_id_value uuid, contract_start_date date, contract_end_date date, contract_employment_status text, contract_working_time_type text, contract_activity_rate numeric, contract_weekly_hours numeric, contract_annual_working_days integer, contract_daily_working_hours numeric, contract_compensation_mode text, contract_annual_gross_salary numeric, contract_employer_charge_profile_id uuid, contract_employer_charge_rate numeric, contract_external_daily_rate numeric, contract_external_hourly_rate numeric, contract_external_overhead_rate numeric, contract_probation_start_date date, contract_probation_end_date date, contract_probation_duration_months numeric, contract_probation_renewable boolean, contract_notice_duration_months numeric, contract_status text, contract_comments text).
- B : public.current_hr_employee_id(target_organization_id uuid).
- A : public.current_organization_role(target_organization_id uuid).
- B : public.ensure_default_absence_balances_2026_2027(target_organization_id uuid).
- B : public.finalize_admin_user_invitation(p_invitation_id uuid, p_invited_user_id uuid, p_outcome text, p_reason text).
- B : public.generate_hr_employee_number(target_organization_id uuid).
- B : public.get_account_subscription_summary(p_organization_id uuid).
- B : public.get_platform_admin_control_plane.
- B : public.get_public_plan_catalog.
- A : public.has_organization_role(target_organization_id uuid, allowed_roles text[]).
- B : public.has_platform_access(target_organization_id uuid, target_module text, target_submodule text, target_action text).
- B : public.hr_absence_recalculate_balances_trigger_v5_8.
- B : public.initialize_hr_after_organization_insert.
- A : public.is_organization_member(target_organization_id uuid).
- A : public.is_platform_superadmin.
- B : public.list_my_applicable_retention_policies.
- B : public.log_project_audit_event.
- B : public.log_project_staffing_audit_event.
- B : public.manage_platform_plan(p_plan_id uuid, p_code text, p_name text, p_description text, p_status text, p_currency text, p_price_monthly numeric, p_price_annual numeric, p_included_seats integer, p_trial_days integer, p_entitlements jsonb, p_quotas jsonb, p_featured boolean, p_display_order integer, p_reason text).
- B : public.manage_platform_plan_v2(p_plan_id uuid, p_code text, p_name text, p_description text, p_status text, p_currency text, p_price_monthly numeric, p_price_annual numeric, p_included_seats integer, p_trial_days integer, p_entitlements jsonb, p_quotas jsonb, p_benefits jsonb, p_featured boolean, p_display_order integer, p_is_public boolean, p_is_qa_only boolean, p_self_service_enabled boolean, p_quote_only boolean, p_reason text).
- B : public.manage_privacy_retention_policy(p_policy_id uuid, p_organization_id uuid, p_data_category text, p_legal_basis text, p_retention_months integer, p_action_after_expiry text, p_status text, p_reason text).
- B : public.next_project_code(target_organization_id uuid, target_year integer, code_prefix text).
- A : public.operate_admin_user_access(p_organization_id uuid, p_target_user_id uuid, p_source_type text, p_operation text, p_reason text, p_grant_id uuid, p_role text, p_access_type text, p_module_key text, p_module_keys text[], p_entitlement_keys text[], p_scope_keys text[], p_access_level text, p_can_export boolean, p_can_share boolean, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone, p_clear_ends_at boolean).
- B : public.operate_platform_access_grant(p_grant_id uuid, p_operation text, p_reason text, p_access_level text, p_submodule_keys text[], p_action_keys text[], p_can_export boolean, p_can_share boolean, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone, p_clear_ends_at boolean).
- A : public.operate_tenant_subscription(p_organization_id uuid, p_operation text, p_plan_version_id uuid, p_billing_cycle text, p_reason text).
- A : public.p6one_authorization_decision(p_organization_id uuid, p_module_key text, p_permission_key text, p_scope_key text, p_scope_id uuid).
- A : public.p6one_authorize(p_organization_id uuid, p_module_key text, p_permission_key text, p_scope_key text, p_scope_id uuid).
- B : public.prepare_admin_user_invitation(p_organization_id uuid, p_email text, p_first_name text, p_last_name text, p_role text, p_access_type text, p_module_keys text[], p_entitlement_keys text[], p_scope_keys text[], p_starts_at timestamp with time zone, p_ends_at timestamp with time zone, p_reason text).
- B : public.provision_admin_resource_account(p_organization_id uuid, p_target_user_id uuid, p_invitation_id uuid, p_resource_id uuid, p_access_record_id uuid, p_role text, p_access_type text, p_module_keys text[], p_entitlement_keys text[], p_scope_keys text[], p_starts_at timestamp with time zone, p_ends_at timestamp with time zone, p_reason text).
- B : public.provision_admin_resource_account_v2(p_organization_id uuid, p_target_user_id uuid, p_expected_email text, p_invitation_id uuid, p_resource_id uuid, p_access_record_id uuid, p_role text, p_access_type text, p_module_keys text[], p_entitlement_keys text[], p_scope_keys text[], p_starts_at timestamp with time zone, p_ends_at timestamp with time zone, p_reason text).
- B : public.recalculate_existing_hr_absence_requests_v4.
- B : public.recalculate_existing_hr_absence_requests_v5.
- B : public.recalculate_expense_report_totals(target_report_id uuid).
- B : public.recalculate_hr_absence_balances_v5_8(target_organization_id uuid).
- B : public.recalculate_hr_absence_balances_v5_9(target_organization_id uuid).
- B : public.recalculate_project_physical_progress(target_project_id uuid).
- B : public.reconcile_admin_account_lifecycle(p_invitation_id uuid, p_target_user_id uuid, p_reason text).
- B : public.record_admin_auth_event(p_organization_id uuid, p_target_user_id uuid, p_action text, p_reason text, p_metadata jsonb).
- B : public.refresh_project_audit_score(target_audit_id uuid).
- B : public.refresh_project_audit_score_trigger.
- B : public.refresh_project_progress_from_task.
- B : public.resolve_platform_role_simulation(session_token text).
- B : public.seed_default_hr_architecture(target_organization_id uuid).
- B : public.seed_default_hr_charge_profiles(target_organization_id uuid).
- B : public.set_hr_absence_request_archived(target_request_id uuid, archived boolean).
- B : public.set_hr_employee_archived(target_employee_id uuid, archived boolean).
- B : public.set_hr_employee_number.
- B : public.start_platform_role_simulation(target_organization_id uuid, target_role text).
- B : public.stop_platform_role_simulation(session_token text).
- B : public.submit_account_privacy_request(p_organization_id uuid, p_request_type text, p_reason text).
- B : public.sync_project_from_opportunity.
- B : public.transition_hr_absence_request_v2(target_request_id uuid, target_action text, action_comment text).
- B : public.update_hr_absence_request_status_dynamic(target_request_id uuid, next_status text, actor_user_id uuid, action_comment text).
- B : public.update_hr_absence_request_status_dynamic_v6(target_request_id uuid, next_status text, actor_user_id uuid, action_comment text).
- B : public.update_hr_employee_with_contract(target_employee_id uuid, changes jsonb).

## auth_leaked_password_protection — WARN — 1

Remédiation : [documentation Supabase](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

- B : Auth.

