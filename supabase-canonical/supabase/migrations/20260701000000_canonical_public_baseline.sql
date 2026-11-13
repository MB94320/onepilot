-- ONEPILOT V16 Phase 1A.6 canonical baseline for NEW environments.
-- Derived without data from the verified Phase 1A.3 remote catalogue reconstruction.
-- Table creation is domain-ordered; PK/FK/index objects remain deferred and deterministic.
-- The 39 legacy migrations are intentionally not replayed by this isolated workdir.
-- ONEPILOT V16 - REMOTE PUBLIC SCHEMA (schema-only, no rows)
-- Generated 2026-08-26 from the read-only PostgreSQL catalogue snapshot.
-- pg_dump 17 could not run because Docker Desktop/pg_dump 17 is absent.
-- Function bodies are recovered from the tracked SQL sources; the seven P0 RPC definitions
-- are cross-checked against pg_get_functiondef captured from the remote catalogue.
-- This file contains no business row, user datum, credential, connection string or secret.

SET statement_timeout = 0;
SET lock_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SET check_function_bodies = false;
SET search_path = public, pg_catalog;

-- Supabase-managed extensions required by the remote project.
CREATE EXTENSION IF NOT EXISTS "moddatetime" WITH SCHEMA "extensions";
CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";
CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";
CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";

-- Enum types.
CREATE TYPE "public"."user_role" AS ENUM ('Super Admin', 'Admin', 'Manager', 'User');

-- Sequences.
CREATE SEQUENCE "public"."prospects_opp_number_seq" AS integer INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1 NO CYCLE;

-- Tables (columns only; constraints follow after all tables exist).

-- Canonical tenant and identity foundation.

CREATE TABLE "public"."organizations" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "name" text NOT NULL,
  "slug" text,
  "type" text DEFAULT 'company'::text NOT NULL,
  "owner_user_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."organization_members" (
  "organization_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "role" text DEFAULT 'member'::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."profiles" (
  "id" uuid NOT NULL,
  "company_id" uuid,
  "email" text NOT NULL,
  "full_name" text,
  "avatar_url" text,
  "role" "public"."user_role" DEFAULT 'User'::user_role NOT NULL,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  "updated_at" timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  "plan" text DEFAULT 'DISCOVERY'::text,
  "status" text DEFAULT 'PENDING'::text,
  "override_rights" boolean DEFAULT false,
  "custom_modules" jsonb DEFAULT '{}'::jsonb,
  "company_name" text,
  "password" text,
  "sub_start" date,
  "sub_end" date,
  "name" text
);

CREATE TABLE "public"."companies" (
  "id" uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
  "name" text NOT NULL,
  "slug" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  "updated_at" timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- CRM and commerce core.

CREATE TABLE "public"."prospects" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid,
  "opp_number" integer DEFAULT nextval('prospects_opp_number_seq'::regclass) NOT NULL,
  "titre" text NOT NULL,
  "client_id" uuid,
  "commercial_id" text,
  "statut" text DEFAULT 'découverte'::text,
  "source" text,
  "probabilite_gain" integer DEFAULT 0,
  "ca_estime_k€" numeric(10,2),
  "date_cible" date,
  "commentaire" text,
  "rex_note_global" integer,
  "rex_commentaires" text,
  "is_projet_genere" boolean DEFAULT false,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now()),
  "rex_tech_score" smallint DEFAULT 3,
  "rex_price_score" smallint DEFAULT 3,
  "rex_human_score" smallint DEFAULT 3,
  "rex_timing_score" smallint DEFAULT 3
);

CREATE TABLE "public"."clients" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "sector" text,
  "zip" text,
  "city" text,
  "created_at" timestamp with time zone DEFAULT now(),
  "name" text,
  "email" text,
  "contact" text,
  "organization_id" uuid,
  "phone" text,
  "country" text,
  "service" text,
  "notes" text,
  "address" text,
  "contact_role" text
);

CREATE TABLE "public"."offres" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid,
  "prospect_id" uuid,
  "statut_offre" text DEFAULT 'A faire'::text NOT NULL,
  "date_diffusion_previsionnelle" date,
  "date_diffusion" date,
  "date_validation_client" date,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now()),
  "num_offre" text,
  "sujet" text,
  "entreprise" text,
  "contact_client" text,
  "commercial" text,
  "ville" text,
  "pays" text DEFAULT 'France'::text,
  "commentaire" text,
  "statut_gonogo" text DEFAULT 'A faire'::text
);

CREATE TABLE "public"."offres_fiche_technique" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "offre_id" uuid,
  "num_ft" text NOT NULL,
  "total_jours_charge" numeric(10,2) DEFAULT 0.0,
  "total_couts_ressources" numeric(10,2) DEFAULT 0.0,
  "total_couts_achats" numeric(10,2) DEFAULT 0.0,
  "total_prix_vente_ca" numeric(10,2) DEFAULT 0.0,
  "marge_brute_calculee_pourcent" numeric(5,2) DEFAULT 0.0,
  "lignes_analyse_couts" jsonb DEFAULT '[]'::jsonb,
  "lignes_frais_annexes" jsonb DEFAULT '[]'::jsonb,
  "lignes_prix_vente" jsonb DEFAULT '[]'::jsonb,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now())
);

CREATE TABLE "public"."offres_gonogo" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "offre_id" uuid,
  "num_cl_gonogo" text NOT NULL,
  "client_nom_service" text,
  "num_cdc_mail" text,
  "intitule_travaux" text,
  "localisation_travaux" text,
  "interlocuteur_technique" text,
  "interlocuteur_achat" text,
  "critere_interet_strategique" text DEFAULT 'NA'::text,
  "critere_importance_projet" text DEFAULT 'NA'::text,
  "critere_volume_annuel" text DEFAULT 'NA'::text,
  "critere_existence_budget" text DEFAULT 'NA'::text,
  "critere_societes_concurrentes" text DEFAULT 'NA'::text,
  "critere_projets_similaires" text DEFAULT 'NA'::text,
  "critere_export_controle" text DEFAULT 'NA'::text,
  "critere_mode_engagement" text DEFAULT 'NA'::text,
  "critere_nearshore_offshore" text DEFAULT 'NA'::text,
  "critere_duree_travaux" text DEFAULT 'NA'::text,
  "critere_date_demarrage" text DEFAULT 'NA'::text,
  "critere_date_remise" text DEFAULT 'NA'::text,
  "score_ca_conforme" text DEFAULT 'NA'::text,
  "score_marge_conforme" text DEFAULT 'NA'::text,
  "score_risque_maitrise" text DEFAULT 'NA'::text,
  "commentaires_opportunite" text,
  "score_global_pourcent" numeric(5,2) DEFAULT 0.0,
  "decision_calculee" text DEFAULT 'NoGo'::text,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now()),
  "date_passage_gonogo" date,
  "comm_interet_strategique" text,
  "comm_importance_projet" text,
  "comm_volume_annuel" text,
  "comm_existence_budget" text,
  "comm_societes_concurrentes" text,
  "comm_projets_similaires" text,
  "comm_export_controle" text,
  "comm_ca_conforme" text,
  "comm_marge_conforme" text,
  "comm_risque_maitrise" text,
  "comm_competences_internes" text,
  "comm_charge_capacite" text,
  "score_competences_internes" text DEFAULT 'NA'::text,
  "score_charge_capacite" text DEFAULT 'NA'::text,
  "score_alignement_technique" text DEFAULT 'NA'::text,
  "score_coherence_delais" text DEFAULT 'NA'::text,
  "comm_alignement_technique" text,
  "comm_coherence_delais" text,
  "date_demarrage_prevue" date,
  "date_remise_offre" date,
  "info_nb_ressources" text DEFAULT 'NA'::text,
  "info_potentiel_st" text DEFAULT 'NA'::text,
  "info_couts_avv" text DEFAULT 'NA'::text,
  "info_ca" text DEFAULT 'NA'::text,
  "info_pourcent_risques" text DEFAULT 'NA'::text,
  "info_liste_penalites" text DEFAULT 'NA'::text,
  "info_limites_responsabilite" text DEFAULT 'NA'::text,
  "info_ref_projet" text DEFAULT 'NA'::text,
  "info_num_ptf" text DEFAULT 'NA'::text,
  "info_conformite_besoin" text DEFAULT 'NA'::text,
  "info_relecture_offre" text DEFAULT 'NA'::text,
  "comm_intitule_travaux" text,
  "comm_localisation_travaux" text,
  "comm_interlocuteur_technique" text,
  "comm_interlocuteur_achat" text,
  "comm_mode_engagement" text,
  "comm_nearshore_offshore" text,
  "comm_duree_travaux" text,
  "comm_date_demarrage" text,
  "comm_date_remise" text,
  "comm_nb_ressources" text,
  "comm_potentiel_st" text,
  "comm_couts_avv" text,
  "comm_ca" text,
  "comm_marge" text,
  "comm_pourcent_risques" text,
  "comm_liste_penalites" text,
  "comm_limites_responsabilite" text,
  "comm_ref_projet" text,
  "comm_num_ptf" text,
  "comm_conformite_besoin" text,
  "comm_relecture_offre" text
);

CREATE TABLE "public"."commandes" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid,
  "type_commande" text,
  "numero_commande" text,
  "client_id" uuid,
  "projet_id" uuid,
  "statut" text,
  "montant_total" numeric(15,2),
  "date_commande" date,
  "date_livraison_prevue" date,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now()),
  "fournisseur_id" uuid,
  "titre_commande" text,
  "prospect_id" uuid,
  "commentaire" text,
  "date_validation_ptf" date
);

CREATE TABLE "public"."commande_lignes" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "commande_id" uuid NOT NULL,
  "num_lot" text,
  "designation" text NOT NULL,
  "quantite" numeric(10,2) DEFAULT 1 NOT NULL,
  "montant_unitaire" numeric(15,2) DEFAULT 0 NOT NULL,
  "montant_total" numeric(15,2) DEFAULT 0 NOT NULL,
  "date_livraison" date,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now())
);

CREATE TABLE "public"."commande_revues" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "commande_id" uuid NOT NULL,
  "date_revue" date,
  "commentaire_general" text,
  "critere_valeurs" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "critere_commentaires" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "score_pourcent" numeric(5,2) DEFAULT 0 NOT NULL,
  "statut_conformite" text DEFAULT 'Non-conforme'::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now())
);

CREATE TABLE "public"."fournisseurs" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid,
  "name" text NOT NULL,
  "contact" text,
  "email" text,
  "phone" text,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now()),
  "sector" text,
  "address" text,
  "zip" text,
  "service" text,
  "notes" text,
  "contact_role" text,
  "city" text,
  "country" text
);

-- Projects and delivery.

CREATE TABLE "public"."project_access_grants" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "project_id" uuid NOT NULL,
  "employee_id" uuid,
  "user_id" uuid,
  "external_name" text,
  "external_email" text,
  "access_level" text DEFAULT 'view'::text NOT NULL,
  "scopes" text[] DEFAULT ARRAY['cockpit'::text, 'planning'::text, 'team'::text, 'quality'::text, 'finance'::text] NOT NULL,
  "granted_by" uuid DEFAULT auth.uid(),
  "starts_at" timestamp with time zone DEFAULT now() NOT NULL,
  "ends_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone
);

CREATE TABLE "public"."project_actions" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "project_id" uuid,
  "code" text NOT NULL,
  "action_type" text DEFAULT 'action'::text NOT NULL,
  "title" text NOT NULL,
  "description" text,
  "status" text DEFAULT 'todo'::text NOT NULL,
  "priority" text DEFAULT 'normal'::text NOT NULL,
  "owner_employee_id" uuid,
  "opened_at" date DEFAULT CURRENT_DATE NOT NULL,
  "due_date" date,
  "closed_at" date,
  "progress_percent" numeric(5,2) DEFAULT 0 NOT NULL,
  "impact" text,
  "root_cause" text,
  "recommendation" text,
  "decision" text,
  "evidence_url" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone,
  "origin_type" text DEFAULT 'project'::text NOT NULL,
  "origin_id" uuid,
  "origin_reference" text,
  "owner_name" text,
  "replanned_due_date" date,
  "expected_result" text,
  "actual_result" text,
  "effectiveness_status" text,
  "effectiveness_comment" text,
  "actual_completion_date" date,
  "comments" text,
  "contributor_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "generic_reason" text,
  "closure_validated" boolean DEFAULT false NOT NULL,
  "closure_validated_by" uuid,
  "closure_validated_at" timestamp with time zone,
  "effectiveness_review_date" date,
  "reopened_count" integer DEFAULT 0 NOT NULL,
  "proof_reference" text,
  "root_cause_method" text,
  "action_category" text DEFAULT 'corrective'::text NOT NULL,
  "contributors_text" text,
  "closure_comment" text,
  "source_entity_type" text,
  "source_entity_id" uuid,
  "source_reference" text,
  "synchronization_status" text DEFAULT 'synchronized'::text NOT NULL
);

CREATE TABLE "public"."project_audit_events" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "project_id" uuid,
  "entity_table" text NOT NULL,
  "entity_id" uuid,
  "action" text NOT NULL,
  "actor_user_id" uuid,
  "before_data" jsonb,
  "after_data" jsonb,
  "business_context" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."project_audit_questions" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "theme_id" uuid NOT NULL,
  "code" text NOT NULL,
  "question_order" integer NOT NULL,
  "question_text" text NOT NULL,
  "weight" numeric(8,2) DEFAULT 1 NOT NULL,
  "default_answer" text,
  "default_comment" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone
);

CREATE TABLE "public"."project_audit_responses" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "project_id" uuid NOT NULL,
  "audit_id" uuid NOT NULL,
  "theme_id" uuid NOT NULL,
  "question_id" uuid NOT NULL,
  "answer" text NOT NULL,
  "score" numeric(7,2),
  "comment" text,
  "evidence_reference" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone
);

CREATE TABLE "public"."project_audit_themes" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "display_order" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone,
  "audit_scope" text DEFAULT 'delivery'::text NOT NULL
);

CREATE TABLE "public"."project_audits" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "project_id" uuid NOT NULL,
  "audit_number" text NOT NULL,
  "audit_type" text DEFAULT 'delivery'::text NOT NULL,
  "audit_date" date NOT NULL,
  "auditor_name" text,
  "status" text DEFAULT 'completed'::text NOT NULL,
  "overall_score" numeric(7,2),
  "previous_score" numeric(7,2),
  "decision" text,
  "comments" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone,
  "responsible_employee_id" uuid,
  "responsible_name" text,
  "checklist_status" text DEFAULT 'not_started'::text NOT NULL,
  "action_plan_required" boolean DEFAULT false NOT NULL,
  "action_plan_status" text DEFAULT 'open'::text NOT NULL
);

CREATE TABLE "public"."project_baselines" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "project_id" uuid NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "label" text NOT NULL,
  "status" text DEFAULT 'draft'::text NOT NULL,
  "baseline_date" date DEFAULT CURRENT_DATE NOT NULL,
  "planned_start_date" date,
  "planned_end_date" date,
  "budget_amount" numeric(14,2),
  "planned_hours" numeric(14,2),
  "snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "approved_by_employee_id" uuid,
  "approved_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."project_clients" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "legal_name" text,
  "client_type" text DEFAULT 'customer'::text NOT NULL,
  "status" text DEFAULT 'active'::text NOT NULL,
  "billing_currency" text DEFAULT 'EUR'::text NOT NULL,
  "default_payment_terms_days" integer DEFAULT 30 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."project_commerce_links" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "project_id" uuid NOT NULL,
  "source_module" text DEFAULT 'commerce'::text NOT NULL,
  "source_entity_type" text NOT NULL,
  "source_entity_id" uuid,
  "source_reference" text,
  "source_label" text,
  "client_id" uuid,
  "client_name" text,
  "ordered_amount" numeric(16,2),
  "currency" text DEFAULT 'EUR'::text NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone
);

CREATE TABLE "public"."project_deliverables" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "project_id" uuid NOT NULL,
  "task_id" uuid,
  "milestone_id" uuid,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "deliverable_type" text DEFAULT 'document'::text NOT NULL,
  "status" text DEFAULT 'planned'::text NOT NULL,
  "quality_status" text DEFAULT 'pending'::text NOT NULL,
  "planned_date" date NOT NULL,
  "replanned_date" date,
  "actual_delivery_date" date,
  "accepted_date" date,
  "first_time_right" boolean,
  "owner_employee_id" uuid,
  "owner_name" text,
  "approver_employee_id" uuid,
  "approver_name" text,
  "acceptance_criteria" text,
  "evidence_url" text,
  "rejection_reason" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone,
  "delay_business_days" integer DEFAULT 0 NOT NULL,
  "first_time_right_date" date,
  "acceptance_decision" text,
  "acceptance_comment" text
);

CREATE TABLE "public"."project_dependencies" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "project_id" uuid NOT NULL,
  "predecessor_task_id" uuid NOT NULL,
  "successor_task_id" uuid NOT NULL,
  "dependency_type" text DEFAULT 'FS'::text NOT NULL,
  "lag_days" integer DEFAULT 0 NOT NULL,
  "is_critical" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."project_financial_periods" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "project_id" uuid NOT NULL,
  "period_start" date NOT NULL,
  "period_end" date NOT NULL,
  "baseline_budget" numeric(16,2) DEFAULT 0 NOT NULL,
  "planned_value" numeric(16,2) DEFAULT 0 NOT NULL,
  "earned_value" numeric(16,2) DEFAULT 0 NOT NULL,
  "actual_cost" numeric(16,2) DEFAULT 0 NOT NULL,
  "production_amount" numeric(16,2) DEFAULT 0 NOT NULL,
  "invoiced_amount" numeric(16,2) DEFAULT 0 NOT NULL,
  "collected_amount" numeric(16,2) DEFAULT 0 NOT NULL,
  "purchase_amount" numeric(16,2) DEFAULT 0 NOT NULL,
  "expense_amount" numeric(16,2) DEFAULT 0 NOT NULL,
  "forecast_to_complete" numeric(16,2),
  "comment" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone,
  "delivery_note_amount" numeric(16,2) DEFAULT 0 NOT NULL,
  "billing_authorization_amount" numeric(16,2) DEFAULT 0 NOT NULL,
  "outstanding_amount" numeric(16,2) DEFAULT 0 NOT NULL,
  "target_margin_rate" numeric(9,4),
  "reporting_reliability_percent" numeric(7,4) DEFAULT 60 NOT NULL,
  "payment_terms_days" integer DEFAULT 30 NOT NULL,
  "next_invoice_date" date,
  "pca_amount" numeric(16,2) DEFAULT 0 NOT NULL,
  "unbilled_revenue_amount" numeric(16,2) DEFAULT 0 NOT NULL,
  "period_margin_amount" numeric(16,2) DEFAULT 0 NOT NULL,
  "period_margin_percent" numeric(9,4) DEFAULT 0 NOT NULL,
  "forecast_production_amount" numeric(16,2) DEFAULT 0 NOT NULL,
  "forecast_cost_amount" numeric(16,2) DEFAULT 0 NOT NULL,
  "forecast_invoice_amount" numeric(16,2) DEFAULT 0 NOT NULL,
  "invoice_reference" text,
  "invoice_date" date,
  "invoice_due_date" date,
  "forecast_collection_date" date,
  "collection_status" text DEFAULT 'not_due'::text NOT NULL,
  "last_reminder_at" timestamp with time zone,
  "next_reminder_date" date,
  "collection_owner_name" text,
  "dispute_reason" text,
  "cash_outflow_amount" numeric(16,2) DEFAULT 0 NOT NULL
);

CREATE TABLE "public"."project_health_snapshots" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "project_id" uuid NOT NULL,
  "snapshot_date" date DEFAULT CURRENT_DATE NOT NULL,
  "progress_percent" numeric(5,2) DEFAULT 0 NOT NULL,
  "schedule_score" numeric(5,2) DEFAULT 100 NOT NULL,
  "cost_score" numeric(5,2) DEFAULT 100 NOT NULL,
  "scope_score" numeric(5,2) DEFAULT 100 NOT NULL,
  "quality_score" numeric(5,2) DEFAULT 100 NOT NULL,
  "resource_score" numeric(5,2) DEFAULT 100 NOT NULL,
  "risk_score" numeric(5,2) DEFAULT 100 NOT NULL,
  "spi" numeric(8,4),
  "cpi" numeric(8,4),
  "estimate_at_completion" numeric(14,2),
  "estimate_to_complete" numeric(14,2),
  "variance_at_completion" numeric(14,2),
  "health_status" text DEFAULT 'green'::text NOT NULL,
  "executive_comment" text,
  "recommendation" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone,
  "customer_score" numeric(7,4),
  "margin_score" numeric(7,4),
  "data_reliability_score" numeric(7,4),
  "project_health_score" numeric(7,4),
  "health_score_details" jsonb DEFAULT '{}'::jsonb NOT NULL
);

CREATE TABLE "public"."project_milestones" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "project_id" uuid NOT NULL,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "milestone_type" text DEFAULT 'delivery'::text NOT NULL,
  "status" text DEFAULT 'planned'::text NOT NULL,
  "planned_date" date NOT NULL,
  "forecast_date" date,
  "actual_date" date,
  "critical" boolean DEFAULT false NOT NULL,
  "owner_employee_id" uuid,
  "acceptance_criteria" text,
  "evidence_url" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone
);

CREATE TABLE "public"."project_nonconformities" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "project_id" uuid NOT NULL,
  "code" text NOT NULL,
  "title" text NOT NULL,
  "description" text,
  "nonconformity_type" text DEFAULT 'project'::text NOT NULL,
  "severity" text DEFAULT 'minor'::text NOT NULL,
  "status" text DEFAULT 'open'::text NOT NULL,
  "detected_at" date DEFAULT CURRENT_DATE NOT NULL,
  "due_date" date,
  "closed_at" date,
  "owner_employee_id" uuid,
  "owner_name" text,
  "impact_description" text,
  "root_cause" text,
  "corrective_action" text,
  "recurrence_count" integer DEFAULT 0 NOT NULL,
  "effectiveness_status" text,
  "evidence_url" text,
  "quality_entity_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone,
  "containment_action" text,
  "correction_action" text,
  "preventive_action" text,
  "analysis_method" text DEFAULT '8D'::text NOT NULL,
  "five_whys" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "eight_d" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "effectiveness_date" date,
  "effectiveness_comment" text
);

CREATE TABLE "public"."project_number_sequences" (
  "organization_id" uuid NOT NULL,
  "sequence_year" integer NOT NULL,
  "sequence_kind" text DEFAULT 'project'::text NOT NULL,
  "last_value" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."project_portfolios" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "status" text DEFAULT 'active'::text NOT NULL,
  "owner_employee_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."project_programs" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "portfolio_id" uuid,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "status" text DEFAULT 'active'::text NOT NULL,
  "sponsor_employee_id" uuid,
  "sponsor_name" text,
  "program_manager_employee_id" uuid,
  "program_manager_name" text,
  "start_date" date,
  "end_date" date,
  "budget_amount" numeric(16,2) DEFAULT 0 NOT NULL,
  "currency" text DEFAULT 'EUR'::text NOT NULL,
  "objectives" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "governance" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone
);

CREATE TABLE "public"."project_projects" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "client_id" uuid,
  "portfolio_id" uuid,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "project_type" text DEFAULT 'delivery'::text NOT NULL,
  "status" text DEFAULT 'draft'::text NOT NULL,
  "priority" text DEFAULT 'normal'::text NOT NULL,
  "start_date" date,
  "end_date" date,
  "project_manager_employee_id" uuid,
  "sponsor_employee_id" uuid,
  "budget_amount" numeric(14,2),
  "sold_amount" numeric(14,2),
  "target_margin_rate" numeric(8,4),
  "billing_model" text DEFAULT 'time_and_material'::text NOT NULL,
  "currency" text DEFAULT 'EUR'::text NOT NULL,
  "iso9001_critical" boolean DEFAULT false NOT NULL,
  "quality_plan_required" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "progress_percent" numeric(5,2) DEFAULT 0 NOT NULL,
  "health_status" text DEFAULT 'green'::text NOT NULL,
  "risk_level" text DEFAULT 'normal'::text NOT NULL,
  "quality_status" text DEFAULT 'compliant'::text NOT NULL,
  "actual_hours" numeric(14,2) DEFAULT 0 NOT NULL,
  "remaining_hours" numeric(14,2) DEFAULT 0 NOT NULL,
  "actual_cost" numeric(14,2) DEFAULT 0 NOT NULL,
  "forecast_cost" numeric(14,2),
  "archived_at" timestamp with time zone,
  "program_id" uuid,
  "client_name" text,
  "sector_name" text,
  "project_manager_name" text,
  "sponsor_name" text,
  "source_type" text,
  "source_id" uuid,
  "source_reference" text,
  "ordered_budget" numeric(16,2) DEFAULT 0 NOT NULL,
  "consumed_budget" numeric(16,2) DEFAULT 0 NOT NULL,
  "baseline_budget" numeric(16,2) DEFAULT 0 NOT NULL,
  "planned_value" numeric(16,2) DEFAULT 0 NOT NULL,
  "earned_value" numeric(16,2) DEFAULT 0 NOT NULL,
  "actual_cost_total" numeric(16,2) DEFAULT 0 NOT NULL,
  "physical_progress_percent" numeric(7,4) DEFAULT 0 NOT NULL,
  "schedule_progress_percent" numeric(7,4) DEFAULT 0 NOT NULL,
  "governance_status" text DEFAULT 'standard'::text NOT NULL,
  "executive_comment" text,
  "last_reviewed_at" timestamp with time zone,
  "next_review_date" date,
  "baseline_start_date" date,
  "baseline_end_date" date,
  "business_unit_name" text,
  "ptf_reference" text,
  "reporting_reliability_percent" numeric(7,4) DEFAULT 60 NOT NULL,
  "data_confidence_percent" numeric(7,4) DEFAULT 60 NOT NULL,
  "last_reporting_at" timestamp with time zone,
  "schedule_variance_days" integer DEFAULT 0 NOT NULL,
  "reporting_comment" text,
  "opportunity_id" uuid,
  "opportunity_number" text,
  "source_sync_status" text DEFAULT 'autonomous'::text NOT NULL,
  "source_sync_at" timestamp with time zone,
  "source_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL
);

CREATE TABLE "public"."project_risks" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "project_id" uuid NOT NULL,
  "task_id" uuid,
  "code" text NOT NULL,
  "title" text NOT NULL,
  "description" text,
  "category" text DEFAULT 'project'::text NOT NULL,
  "risk_type" text DEFAULT 'threat'::text NOT NULL,
  "status" text DEFAULT 'open'::text NOT NULL,
  "probability" integer DEFAULT 1 NOT NULL,
  "impact" integer DEFAULT 1 NOT NULL,
  "revenue_impact_amount" numeric(16,2) DEFAULT 0 NOT NULL,
  "cost_impact_amount" numeric(16,2) DEFAULT 0 NOT NULL,
  "schedule_impact_days" integer DEFAULT 0 NOT NULL,
  "inherent_score" integer GENERATED ALWAYS AS ((probability * impact)) STORED,
  "residual_probability" integer,
  "residual_impact" integer,
  "owner_employee_id" uuid,
  "owner_name" text,
  "response_strategy" text,
  "mitigation_plan" text,
  "contingency_plan" text,
  "trigger_condition" text,
  "review_date" date,
  "closed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone
);

CREATE TABLE "public"."project_satisfaction_surveys" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "project_id" uuid NOT NULL,
  "survey_month" date NOT NULL,
  "respondent_name" text,
  "respondent_role" text,
  "customer_listening_score" numeric(3,2),
  "planning_score" numeric(3,2),
  "technical_skills_score" numeric(3,2),
  "monitoring_score" numeric(3,2),
  "risk_management_score" numeric(3,2),
  "overall_score" numeric(3,2) GENERATED ALWAYS AS (round((((((COALESCE(customer_listening_score, (0)::numeric) + COALESCE(planning_score, (0)::numeric)) + COALESCE(technical_skills_score, (0)::numeric)) + COALESCE(monitoring_score, (0)::numeric)) + COALESCE(risk_management_score, (0)::numeric)) / (NULLIF(((((((customer_listening_score IS NOT NULL))::integer + ((planning_score IS NOT NULL))::integer) + ((technical_skills_score IS NOT NULL))::integer) + ((monitoring_score IS NOT NULL))::integer) + ((risk_management_score IS NOT NULL))::integer), 0))::numeric), 2)) STORED,
  "verbatim" text,
  "improvement_actions" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone
);

CREATE TABLE "public"."project_skill_requirements" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "project_id" uuid NOT NULL,
  "task_id" uuid,
  "staffing_need_id" uuid,
  "skill_id" uuid,
  "skill_code" text,
  "skill_name" text NOT NULL,
  "skill_family" text,
  "required_level" integer DEFAULT 2 NOT NULL,
  "minimum_people" integer DEFAULT 1 NOT NULL,
  "importance" text DEFAULT 'required'::text NOT NULL,
  "planned_hours" numeric(14,2) DEFAULT 0 NOT NULL,
  "coverage_percent" numeric(7,4) DEFAULT 0 NOT NULL,
  "justification" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone,
  "skill_chapter" text,
  "skill_subchapter" text
);

CREATE TABLE "public"."project_staffing_assignments" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "staffing_need_id" uuid,
  "project_id" uuid NOT NULL,
  "work_package_id" uuid,
  "task_id" uuid,
  "employee_id" uuid NOT NULL,
  "assignment_status" text DEFAULT 'planned'::text NOT NULL,
  "start_date" date NOT NULL,
  "end_date" date NOT NULL,
  "allocation_percent" numeric(8,4) DEFAULT 1 NOT NULL,
  "planned_hours" numeric(12,2) DEFAULT 0 NOT NULL,
  "planned_hourly_cost" numeric(12,2),
  "planned_daily_cost" numeric(12,2),
  "planned_daily_rate" numeric(12,2),
  "billable" boolean DEFAULT true NOT NULL,
  "margin_rate" numeric(8,4),
  "proposed_by_employee_id" uuid,
  "approved_by_employee_id" uuid,
  "approved_at" timestamp with time zone,
  "assignment_reason" text,
  "iso9001_decision_trace" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."project_staffing_audit_events" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "entity_table" text NOT NULL,
  "entity_id" uuid,
  "action" text NOT NULL,
  "actor_user_id" uuid,
  "event_title" text,
  "event_description" text,
  "before_data" jsonb,
  "after_data" jsonb,
  "iso9001_control_point" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."project_staffing_need_skills" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "staffing_need_id" uuid NOT NULL,
  "skill_id" uuid NOT NULL,
  "required_level" integer DEFAULT 3 NOT NULL,
  "importance" text DEFAULT 'required'::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."project_staffing_needs" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "project_id" uuid NOT NULL,
  "work_package_id" uuid,
  "task_id" uuid,
  "code" text NOT NULL,
  "title" text NOT NULL,
  "description" text,
  "requested_job_id" uuid,
  "requested_function_id" uuid,
  "seniority_level" text DEFAULT 'confirmed'::text NOT NULL,
  "staffing_status" text DEFAULT 'open'::text NOT NULL,
  "priority" text DEFAULT 'normal'::text NOT NULL,
  "start_date" date NOT NULL,
  "end_date" date NOT NULL,
  "requested_capacity_percent" numeric(8,4) DEFAULT 1 NOT NULL,
  "requested_hours" numeric(12,2) DEFAULT 0 NOT NULL,
  "target_daily_rate" numeric(12,2),
  "maximum_daily_cost" numeric(12,2),
  "target_margin_rate" numeric(8,4),
  "remote_allowed" boolean DEFAULT true NOT NULL,
  "location_requirement" text,
  "requested_by_employee_id" uuid,
  "approved_by_employee_id" uuid,
  "approved_at" timestamp with time zone,
  "iso9001_justification" text,
  "decision_comment" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."project_task_assignments" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "project_id" uuid NOT NULL,
  "task_id" uuid NOT NULL,
  "employee_id" uuid,
  "resource_name" text NOT NULL,
  "assignment_role" text,
  "assignment_status" text DEFAULT 'planned'::text NOT NULL,
  "start_date" date,
  "end_date" date,
  "allocation_percent" numeric(7,4) DEFAULT 1 NOT NULL,
  "planned_hours" numeric(14,2) DEFAULT 0 NOT NULL,
  "actual_hours" numeric(14,2) DEFAULT 0 NOT NULL,
  "planned_hourly_cost" numeric(14,2),
  "actual_hourly_cost" numeric(14,2),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone
);

CREATE TABLE "public"."project_tasks" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "project_id" uuid NOT NULL,
  "work_package_id" uuid,
  "parent_task_id" uuid,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "task_type" text DEFAULT 'delivery'::text NOT NULL,
  "status" text DEFAULT 'todo'::text NOT NULL,
  "priority" text DEFAULT 'normal'::text NOT NULL,
  "start_date" date,
  "due_date" date,
  "planned_hours" numeric(12,2) DEFAULT 0 NOT NULL,
  "remaining_hours" numeric(12,2) DEFAULT 0 NOT NULL,
  "assignee_employee_id" uuid,
  "reviewer_employee_id" uuid,
  "iso9001_evidence_required" boolean DEFAULT false NOT NULL,
  "acceptance_criteria" text,
  "quality_evidence_url" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone,
  "task_kind" text DEFAULT 'task'::text NOT NULL,
  "wbs_code" text,
  "sequence_order" integer DEFAULT 0 NOT NULL,
  "baseline_start_date" date,
  "baseline_end_date" date,
  "actual_start_date" date,
  "actual_end_date" date,
  "progress_percent" numeric(7,4) DEFAULT 0 NOT NULL,
  "physical_weight" numeric(12,4) DEFAULT 1 NOT NULL,
  "actual_hours" numeric(14,2) DEFAULT 0 NOT NULL,
  "planned_cost" numeric(16,2) DEFAULT 0 NOT NULL,
  "actual_cost" numeric(16,2) DEFAULT 0 NOT NULL,
  "constraint_type" text,
  "constraint_date" date,
  "total_float_days" integer,
  "free_float_days" integer,
  "is_critical" boolean DEFAULT false NOT NULL,
  "owner_name" text,
  "deliverable_reference" text
);

CREATE TABLE "public"."project_time_entries" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "project_id" uuid NOT NULL,
  "work_package_id" uuid,
  "task_id" uuid,
  "assignment_id" uuid,
  "employee_id" uuid NOT NULL,
  "entry_date" date NOT NULL,
  "hours" numeric(10,2) NOT NULL,
  "status" text DEFAULT 'draft'::text NOT NULL,
  "description" text,
  "submitted_at" timestamp with time zone,
  "manager_approved_by_employee_id" uuid,
  "manager_approved_at" timestamp with time zone,
  "hr_approved_by_employee_id" uuid,
  "hr_approved_at" timestamp with time zone,
  "rejection_reason" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."project_work_packages" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "project_id" uuid NOT NULL,
  "parent_work_package_id" uuid,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "status" text DEFAULT 'planned'::text NOT NULL,
  "start_date" date,
  "end_date" date,
  "planned_hours" numeric(12,2) DEFAULT 0 NOT NULL,
  "planned_amount" numeric(14,2),
  "owner_employee_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."projects" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "created_by" uuid NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "status" text DEFAULT 'draft'::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."tasks" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "project_id" uuid NOT NULL,
  "created_by" uuid NOT NULL,
  "title" text NOT NULL,
  "details" text,
  "status" text DEFAULT 'todo'::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

-- Human resources.

CREATE TABLE "public"."hr_absence_approvals" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "request_id" uuid NOT NULL,
  "action" text NOT NULL,
  "previous_status" text,
  "next_status" text NOT NULL,
  "actor_user_id" uuid,
  "actor_employee_id" uuid,
  "actor_role" text,
  "comment" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."hr_absence_balances" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "employee_id" uuid NOT NULL,
  "absence_type_id" uuid NOT NULL,
  "period_start" date NOT NULL,
  "period_end" date NOT NULL,
  "opening_balance" numeric(10,2) DEFAULT 0 NOT NULL,
  "accrued_amount" numeric(10,2) DEFAULT 0 NOT NULL,
  "adjustment_amount" numeric(10,2) DEFAULT 0 NOT NULL,
  "consumed_amount" numeric(10,2) DEFAULT 0 NOT NULL,
  "pending_amount" numeric(10,2) DEFAULT 0 NOT NULL,
  "notes" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "updated_by" uuid,
  "entitlement_rule_id" uuid,
  "annual_entitlement" numeric(10,2) DEFAULT 0 NOT NULL,
  "carried_over_amount" numeric(10,2) DEFAULT 0 NOT NULL,
  "calculated_at" timestamp with time zone
);

CREATE TABLE "public"."hr_absence_entitlement_rules" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "contract_type_id" uuid,
  "absence_type_id" uuid NOT NULL,
  "annual_entitlement" numeric(10,2) DEFAULT 0 NOT NULL,
  "accrual_frequency" text DEFAULT 'annual'::text NOT NULL,
  "accrual_start_month" integer DEFAULT 1 NOT NULL,
  "carryover_allowed" boolean DEFAULT false NOT NULL,
  "maximum_carryover" numeric(10,2),
  "prorata_on_arrival" boolean DEFAULT true NOT NULL,
  "prorata_on_departure" boolean DEFAULT true NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "notes" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "updated_by" uuid
);

CREATE TABLE "public"."hr_absence_requests" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "employee_id" uuid NOT NULL,
  "absence_type_id" uuid NOT NULL,
  "balance_id" uuid,
  "start_date" date NOT NULL,
  "end_date" date NOT NULL,
  "start_period" text DEFAULT 'full_day'::text NOT NULL,
  "end_period" text DEFAULT 'full_day'::text NOT NULL,
  "requested_amount" numeric(10,2) NOT NULL,
  "reason" text,
  "employee_comment" text,
  "manager_comment" text,
  "hr_comment" text,
  "document_url" text,
  "document_name" text,
  "status" text DEFAULT 'draft'::text NOT NULL,
  "manager_employee_id" uuid,
  "submitted_at" timestamp with time zone,
  "manager_reviewed_at" timestamp with time zone,
  "manager_reviewed_by" uuid,
  "hr_reviewed_at" timestamp with time zone,
  "hr_reviewed_by" uuid,
  "approved_at" timestamp with time zone,
  "rejected_at" timestamp with time zone,
  "cancelled_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "updated_by" uuid,
  "holiday_calendar_id" uuid,
  "work_schedule_id" uuid,
  "contract_type_id" uuid,
  "calendar_days" numeric(10,2) DEFAULT 0 NOT NULL,
  "working_days" numeric(10,2) DEFAULT 0 NOT NULL,
  "holiday_days" numeric(10,2) DEFAULT 0 NOT NULL,
  "non_working_days" numeric(10,2) DEFAULT 0 NOT NULL,
  "calculation_details" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "is_archived" boolean DEFAULT false NOT NULL,
  "archived_at" timestamp with time zone,
  "archived_by" uuid
);

CREATE TABLE "public"."hr_absence_types" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "category" text DEFAULT 'leave'::text NOT NULL,
  "unit" text DEFAULT 'day'::text NOT NULL,
  "reduces_capacity" boolean DEFAULT true NOT NULL,
  "requires_manager_approval" boolean DEFAULT true NOT NULL,
  "requires_hr_review" boolean DEFAULT false NOT NULL,
  "hr_review_is_blocking" boolean DEFAULT false NOT NULL,
  "requires_document" boolean DEFAULT false NOT NULL,
  "is_paid" boolean DEFAULT true NOT NULL,
  "is_visible_to_employee" boolean DEFAULT true NOT NULL,
  "color" text DEFAULT '#64748B'::text NOT NULL,
  "display_order" integer DEFAULT 0 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "updated_by" uuid
);

CREATE TABLE "public"."hr_audit_logs" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "employee_id" uuid,
  "entity_type" text NOT NULL,
  "entity_id" uuid NOT NULL,
  "action" text NOT NULL,
  "old_values" jsonb,
  "new_values" jsonb,
  "changed_fields" text[] DEFAULT ARRAY[]::text[] NOT NULL,
  "performed_by" uuid,
  "performed_at" timestamp with time zone DEFAULT now() NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE "public"."hr_contract_types" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "employment_category" text DEFAULT 'employee'::text NOT NULL,
  "employment_status" text DEFAULT 'non_cadre'::text NOT NULL,
  "is_permanent" boolean DEFAULT true NOT NULL,
  "is_external" boolean DEFAULT false NOT NULL,
  "default_probation_months" numeric(4,2) DEFAULT 0 NOT NULL,
  "default_notice_months" numeric(4,2) DEFAULT 0 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "display_order" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "updated_by" uuid
);

CREATE TABLE "public"."hr_departments" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "parent_department_id" uuid,
  "site_id" uuid,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "cost_center_code" text,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "updated_by" uuid
);

CREATE TABLE "public"."hr_employee_contracts" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "employee_id" uuid NOT NULL,
  "contract_type_id" uuid,
  "work_schedule_id" uuid,
  "contract_number" text,
  "start_date" date NOT NULL,
  "end_date" date,
  "employment_status" text DEFAULT 'non_cadre'::text NOT NULL,
  "working_time_type" text DEFAULT 'full_time'::text NOT NULL,
  "activity_rate" numeric(6,3) DEFAULT 1 NOT NULL,
  "weekly_hours" numeric(5,2),
  "annual_working_days" integer,
  "annual_gross_salary" numeric(14,2),
  "monthly_gross_salary" numeric(14,2),
  "employer_charge_rate" numeric(6,3) DEFAULT 0 NOT NULL,
  "annual_employer_cost" numeric(14,2),
  "monthly_employer_cost" numeric(14,2),
  "daily_cost" numeric(14,2),
  "hourly_cost" numeric(14,2),
  "probation_start_date" date,
  "probation_end_date" date,
  "probation_duration_months" numeric(4,2),
  "probation_renewable" boolean DEFAULT false NOT NULL,
  "probation_renewed" boolean DEFAULT false NOT NULL,
  "notice_duration_months" numeric(4,2),
  "status" text DEFAULT 'draft'::text NOT NULL,
  "is_primary" boolean DEFAULT true NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "comments" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "updated_by" uuid,
  "compensation_mode" text DEFAULT 'salary'::text NOT NULL,
  "employer_charge_profile_id" uuid,
  "external_daily_rate" numeric(14,2),
  "external_hourly_rate" numeric(14,2),
  "external_overhead_rate" numeric(6,3) DEFAULT 0 NOT NULL,
  "gross_hourly_rate" numeric(14,2),
  "loaded_hourly_cost" numeric(14,2),
  "loaded_daily_cost" numeric(14,2),
  "daily_working_hours" numeric(5,2),
  "leave_acquisition_start_month" integer DEFAULT 6,
  "paid_leave_annual_entitlement" numeric(8,2) DEFAULT 25,
  "rtt_annual_entitlement" numeric(8,2) DEFAULT 10,
  "leave_prorata_on_arrival" boolean DEFAULT true,
  "leave_prorata_on_departure" boolean DEFAULT true,
  "leave_carryover_allowed" boolean DEFAULT true,
  "maximum_leave_carryover" numeric(8,2),
  "rtt_employer_annual_entitlement" numeric DEFAULT 10,
  "rtt_employee_annual_entitlement" numeric DEFAULT 0,
  "paid_leave_annual_days" numeric(8,2) DEFAULT 25,
  "rtt_employee_annual_days" numeric(8,2) DEFAULT 7,
  "rtt_employer_annual_days" numeric(8,2) DEFAULT 3,
  "leave_acquisition_start_day" integer DEFAULT 1,
  "leave_acquisition_end_month" integer DEFAULT 5,
  "leave_acquisition_end_day" integer DEFAULT 31,
  "leave_prorate_on_entry" boolean DEFAULT true,
  "leave_prorate_on_exit" boolean DEFAULT true,
  "leave_carryover_max_days" numeric(8,2) DEFAULT 0,
  "weekly_pattern" jsonb,
  "weekly_work_pattern" jsonb
);

CREATE TABLE "public"."hr_employee_sequences" (
  "organization_id" uuid NOT NULL,
  "last_value" bigint DEFAULT 0 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."hr_employee_skills" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "employee_id" uuid NOT NULL,
  "skill_id" uuid NOT NULL,
  "level" integer DEFAULT 1 NOT NULL,
  "interest_level" integer,
  "years_experience" numeric(6,2),
  "last_used_on" date,
  "validation_status" text DEFAULT 'declared'::text NOT NULL,
  "validated_by_employee_id" uuid,
  "validated_at" timestamp with time zone,
  "evidence_url" text,
  "comments" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "status" text DEFAULT 'active'::text,
  "archived_at" timestamp with time zone,
  "evidence" text,
  "current_level" integer,
  "target_level" integer,
  "assessment_date" date,
  "project_context" text,
  "last_self_assessment_at" date,
  "assessor_type" text DEFAULT 'self'::text,
  "initial_level" integer
);

CREATE TABLE "public"."hr_employees" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "user_id" uuid,
  "employee_number" text NOT NULL,
  "title" text,
  "first_name" text NOT NULL,
  "last_name" text NOT NULL,
  "preferred_name" text,
  "birth_date" date,
  "birth_city" text,
  "birth_country_code" text,
  "professional_email" text,
  "personal_email" text,
  "professional_phone" text,
  "personal_phone" text,
  "address_line_1" text,
  "address_line_2" text,
  "postal_code" text,
  "city" text,
  "region" text,
  "country_code" text DEFAULT 'FR'::text NOT NULL,
  "photo_url" text,
  "site_id" uuid,
  "department_id" uuid,
  "job_id" uuid,
  "function_id" uuid,
  "manager_employee_id" uuid,
  "arrival_date" date,
  "departure_date" date,
  "experience_years" numeric(5,2) DEFAULT 0 NOT NULL,
  "employment_status" text DEFAULT 'active'::text NOT NULL,
  "profile_visibility" text DEFAULT 'organization'::text NOT NULL,
  "comments" text,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "updated_by" uuid,
  "site_free_text" text,
  "department_free_text" text,
  "job_free_text" text,
  "function_free_text" text
);

CREATE TABLE "public"."hr_employer_charge_profiles" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "charge_rate" numeric(6,3) DEFAULT 0 NOT NULL,
  "is_default" boolean DEFAULT false NOT NULL,
  "is_system_preset" boolean DEFAULT false NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "display_order" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "updated_by" uuid
);

CREATE TABLE "public"."hr_functions" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "job_id" uuid,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "management_level" integer DEFAULT 0 NOT NULL,
  "is_managerial" boolean DEFAULT false NOT NULL,
  "display_order" integer DEFAULT 0 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "updated_by" uuid
);

CREATE TABLE "public"."hr_holiday_calendars" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "site_id" uuid,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "country_code" text DEFAULT 'FR'::text NOT NULL,
  "region_code" text,
  "is_default" boolean DEFAULT false NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "updated_by" uuid
);

CREATE TABLE "public"."hr_holidays" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "calendar_id" uuid NOT NULL,
  "holiday_date" date NOT NULL,
  "name" text NOT NULL,
  "is_working_day" boolean DEFAULT false NOT NULL,
  "hours_override" numeric(5,2),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "updated_by" uuid
);

CREATE TABLE "public"."hr_job_families" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "display_order" integer DEFAULT 0 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "updated_by" uuid
);

CREATE TABLE "public"."hr_jobs" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "job_family_id" uuid,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "default_experience_years" numeric(5,2),
  "display_order" integer DEFAULT 0 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "updated_by" uuid
);

CREATE TABLE "public"."hr_onboarding_plans" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "employee_id" uuid NOT NULL,
  "manager_employee_id" uuid,
  "recruiter_employee_id" uuid,
  "start_date" date,
  "target_end_date" date,
  "status" text DEFAULT 'draft'::text NOT NULL,
  "progress_percent" numeric(5,2) DEFAULT 0 NOT NULL,
  "risk_level" text DEFAULT 'normal'::text NOT NULL,
  "notes" text,
  "created_by" uuid,
  "updated_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone,
  "checklist_items" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "probation_validation_status" text DEFAULT 'to_do'::text,
  "probation_validation_comment" text,
  "manager_validation_status" text DEFAULT 'to_do'::text,
  "hr_validation_status" text DEFAULT 'to_do'::text,
  "onboarding_decision_note" text,
  "onboarding_risk_comment" text,
  "decision_score" numeric(5,2),
  "decision_comment" text,
  "risk_comment" text
);

CREATE TABLE "public"."hr_review_cycles" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "name" text NOT NULL,
  "review_type" text DEFAULT 'annual'::text NOT NULL,
  "period_start" date,
  "period_end" date,
  "status" text DEFAULT 'draft'::text NOT NULL,
  "created_by" uuid,
  "updated_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone
);

CREATE TABLE "public"."hr_review_items" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "cycle_id" uuid,
  "employee_id" uuid NOT NULL,
  "manager_employee_id" uuid,
  "status" text DEFAULT 'not_started'::text NOT NULL,
  "objective_count" integer DEFAULT 0 NOT NULL,
  "completed_objective_count" integer DEFAULT 0 NOT NULL,
  "global_rating" numeric(4,2),
  "employee_comment" text,
  "manager_comment" text,
  "created_by" uuid,
  "updated_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone,
  "review_details" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "review_year" integer DEFAULT (EXTRACT(year FROM CURRENT_DATE))::integer NOT NULL,
  "interview_date" date,
  "employee_validated_at" timestamp with time zone,
  "sent_to_manager_at" timestamp with time zone,
  "manager_validated_at" timestamp with time zone,
  "hr_validated_at" timestamp with time zone,
  "completed_at" timestamp with time zone
);

CREATE TABLE "public"."hr_settings" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "default_country_code" text DEFAULT 'FR'::text NOT NULL,
  "default_currency" text DEFAULT 'EUR'::text NOT NULL,
  "default_locale" text DEFAULT 'fr-FR'::text NOT NULL,
  "default_timezone" text DEFAULT 'Europe/Paris'::text NOT NULL,
  "default_weekly_hours" numeric(5,2) DEFAULT 35 NOT NULL,
  "default_working_days_per_week" numeric(3,2) DEFAULT 5 NOT NULL,
  "default_annual_working_days" integer DEFAULT 218 NOT NULL,
  "default_employer_charge_rate" numeric(6,3) DEFAULT 0 NOT NULL,
  "default_daily_hours" numeric(5,2) DEFAULT 7 NOT NULL,
  "absence_manager_approval_required" boolean DEFAULT true NOT NULL,
  "absence_hr_approval_optional" boolean DEFAULT true NOT NULL,
  "project_time_manager_approval_required" boolean DEFAULT true NOT NULL,
  "project_time_hr_approval_required" boolean DEFAULT false NOT NULL,
  "probation_review_automation_enabled" boolean DEFAULT true NOT NULL,
  "annual_review_automation_enabled" boolean DEFAULT true NOT NULL,
  "professional_review_automation_enabled" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "updated_by" uuid
);

CREATE TABLE "public"."hr_sites" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "address_line_1" text,
  "address_line_2" text,
  "postal_code" text,
  "city" text,
  "region" text,
  "country_code" text DEFAULT 'FR'::text NOT NULL,
  "timezone" text DEFAULT 'Europe/Paris'::text NOT NULL,
  "is_head_office" boolean DEFAULT false NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "updated_by" uuid
);

CREATE TABLE "public"."hr_skill_catalog" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "code" text,
  "name" text NOT NULL,
  "family" text,
  "category" text,
  "description" text,
  "criticality" text DEFAULT 'standard'::text NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_by" uuid,
  "updated_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone,
  "level_expectations" jsonb DEFAULT '{}'::jsonb,
  "chapter_code" text,
  "subchapter_code" text,
  "level_evidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "source_version" text
);

CREATE TABLE "public"."hr_skill_domains" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."hr_skills" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "domain_id" uuid,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "skill_type" text DEFAULT 'technical'::text NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."hr_time_activity_entries" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "employee_id" uuid,
  "project_id" uuid,
  "activity_date" date NOT NULL,
  "activity_type" text DEFAULT 'work'::text NOT NULL,
  "duration_hours" numeric(8,2) DEFAULT 0 NOT NULL,
  "status" text DEFAULT 'draft'::text NOT NULL,
  "description" text,
  "manager_comment" text,
  "created_by" uuid,
  "updated_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone,
  "project_number" text,
  "project_designation" text,
  "project_assignment_reference" text,
  "avv_hours" numeric DEFAULT 0,
  "management_hours" numeric DEFAULT 0,
  "production_hours" numeric DEFAULT 0,
  "rework_hours" numeric DEFAULT 0,
  "training_hours" numeric DEFAULT 0,
  "intercontract_hours" numeric DEFAULT 0,
  "avv_cost" numeric DEFAULT 0,
  "management_cost" numeric DEFAULT 0,
  "production_cost" numeric DEFAULT 0,
  "rework_cost" numeric DEFAULT 0,
  "purchase_cost" numeric DEFAULT 0,
  "expense_hours" numeric DEFAULT 0,
  "total_hours" numeric DEFAULT 0,
  "total_cost" numeric DEFAULT 0,
  "comments" text,
  "validation_manager_status" text DEFAULT 'submitted'::text,
  "validation_manager_comment" text,
  "finalized_at" timestamp with time zone,
  "manager_validation_due_at" date,
  "week_number" integer,
  "month_number" integer,
  "month_label" text,
  "expense_cost" numeric DEFAULT 0,
  "time_entry_status" text DEFAULT 'draft'::text,
  "training_cost" numeric,
  "intercontract_cost" numeric,
  "loaded_hourly_rate" numeric,
  "absence_label" text,
  "project_status" text DEFAULT 'in_progress'::text,
  "project_start_date" date,
  "project_end_date" date,
  "manager_validated_at" timestamp with time zone,
  "manager_validated_by" uuid,
  "manager_rejected_at" timestamp with time zone,
  "manager_rejection_reason" text,
  "submitted_at" timestamp with time zone
);

CREATE TABLE "public"."hr_work_schedules" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "schedule_type" text DEFAULT 'weekly_hours'::text NOT NULL,
  "weekly_hours" numeric(5,2),
  "annual_working_days" integer,
  "working_days_per_week" numeric(3,2) DEFAULT 5 NOT NULL,
  "monday_hours" numeric(5,2) DEFAULT 7 NOT NULL,
  "tuesday_hours" numeric(5,2) DEFAULT 7 NOT NULL,
  "wednesday_hours" numeric(5,2) DEFAULT 7 NOT NULL,
  "thursday_hours" numeric(5,2) DEFAULT 7 NOT NULL,
  "friday_hours" numeric(5,2) DEFAULT 7 NOT NULL,
  "saturday_hours" numeric(5,2) DEFAULT 0 NOT NULL,
  "sunday_hours" numeric(5,2) DEFAULT 0 NOT NULL,
  "is_default" boolean DEFAULT false NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "updated_by" uuid
);

-- Finance.

CREATE TABLE "public"."finance_expense_items" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "report_id" uuid NOT NULL,
  "receipt_number" text,
  "expense_date" date NOT NULL,
  "nature" text NOT NULL,
  "justification" text,
  "travel_location" text,
  "mission_reference" text,
  "meeting_purpose" text,
  "guest_names" text,
  "payment_method" text DEFAULT 'personal'::text NOT NULL,
  "amount_excluding_tax" numeric(16,2) DEFAULT 0 NOT NULL,
  "vat_amount" numeric(16,2) DEFAULT 0 NOT NULL,
  "amount_including_tax" numeric(16,2) DEFAULT 0 NOT NULL,
  "mileage_km" numeric(12,2) DEFAULT 0 NOT NULL,
  "receipt_url" text,
  "is_compliant" boolean,
  "control_comment" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone,
  "supplier_name" text,
  "project_id" uuid,
  "client_name" text,
  "billable_to_client" boolean DEFAULT false NOT NULL,
  "currency" text DEFAULT 'EUR'::text NOT NULL,
  "exchange_rate" numeric(14,6) DEFAULT 1 NOT NULL,
  "amount_eur" numeric(16,2) DEFAULT 0 NOT NULL,
  "receipt_status" text DEFAULT 'missing'::text NOT NULL
);

CREATE TABLE "public"."finance_expense_reports" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "employee_id" uuid,
  "employee_name" text NOT NULL,
  "employee_number" text,
  "report_number" text NOT NULL,
  "expense_month" date NOT NULL,
  "company_name" text,
  "agency_name" text,
  "project_id" uuid,
  "client_name" text,
  "training_related" boolean DEFAULT false NOT NULL,
  "billable_to_client" boolean DEFAULT false NOT NULL,
  "status" text DEFAULT 'draft'::text NOT NULL,
  "total_amount" numeric(16,2) DEFAULT 0 NOT NULL,
  "reimbursable_amount" numeric(16,2) DEFAULT 0 NOT NULL,
  "manager_comment" text,
  "finance_comment" text,
  "submitted_at" timestamp with time zone,
  "approved_at" timestamp with time zone,
  "paid_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone,
  "manager_approved_at" timestamp with time zone,
  "finance_approved_at" timestamp with time zone,
  "manager_approved_by" uuid,
  "finance_approved_by" uuid,
  "payment_method" text,
  "reimbursement_reference" text
);

-- Pilotage.

CREATE TABLE "public"."pilotage_objective_measurements" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "objective_id" uuid NOT NULL,
  "measured_on" date NOT NULL,
  "measured_value" numeric(18,4) DEFAULT 0 NOT NULL,
  "target_value" numeric(18,4),
  "confidence_percent" numeric(7,2) DEFAULT 60 NOT NULL,
  "source_module" text,
  "source_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "management_comment" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."pilotage_objectives" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "code" text NOT NULL,
  "title" text NOT NULL,
  "description" text,
  "strategic_axis" text DEFAULT 'performance'::text NOT NULL,
  "status" text DEFAULT 'open'::text NOT NULL,
  "priority" text DEFAULT 'medium'::text NOT NULL,
  "owner_employee_id" uuid,
  "owner_name" text,
  "start_date" date,
  "target_date" date,
  "baseline_value" numeric(18,4) DEFAULT 0 NOT NULL,
  "current_value" numeric(18,4) DEFAULT 0 NOT NULL,
  "target_value" numeric(18,4) DEFAULT 0 NOT NULL,
  "unit" text DEFAULT '%'::text NOT NULL,
  "confidence_percent" numeric(7,2) DEFAULT 60 NOT NULL,
  "source_module" text,
  "source_entity_id" uuid,
  "last_review_at" timestamp with time zone,
  "management_comment" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone,
  "source_metric_key" text,
  "calculation_rule" text,
  "improvement_direction" text DEFAULT 'increase'::text NOT NULL,
  "warning_threshold" numeric(18,4),
  "critical_threshold" numeric(18,4),
  "refresh_frequency" text DEFAULT 'monthly'::text NOT NULL
);

CREATE TABLE "public"."pilotage_reports" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "code" text NOT NULL,
  "title" text NOT NULL,
  "report_type" text DEFAULT 'executive'::text NOT NULL,
  "frequency" text DEFAULT 'monthly'::text NOT NULL,
  "status" text DEFAULT 'planned'::text NOT NULL,
  "owner_employee_id" uuid,
  "owner_name" text,
  "period_start" date,
  "period_end" date,
  "reliability_percent" numeric(7,2) DEFAULT 60 NOT NULL,
  "executive_summary" text,
  "decisions" text,
  "recommended_actions" text,
  "source_modules" text[] DEFAULT '{}'::text[] NOT NULL,
  "generated_at" timestamp with time zone,
  "approved_at" timestamp with time zone,
  "published_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone,
  "scope_filter" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "sections" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "last_refresh_at" timestamp with time zone
);

-- Platform and audit.

CREATE TABLE "public"."audit_logs" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid,
  "user_email" text NOT NULL,
  "action" text NOT NULL,
  "details" text,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now())
);

CREATE TABLE "public"."platform_access_grants" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "employee_id" uuid,
  "user_id" uuid,
  "external_name" text,
  "external_email" text,
  "module_key" text NOT NULL,
  "submodule_keys" text[] DEFAULT '{}'::text[] NOT NULL,
  "access_level" text DEFAULT 'view'::text NOT NULL,
  "can_export" boolean DEFAULT false NOT NULL,
  "can_share" boolean DEFAULT false NOT NULL,
  "status" text DEFAULT 'active'::text NOT NULL,
  "granted_by" uuid DEFAULT auth.uid(),
  "starts_at" timestamp with time zone DEFAULT now() NOT NULL,
  "ends_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone,
  "permission_matrix" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "justification" text,
  "reviewed_at" timestamp with time zone,
  "reviewed_by" uuid
);

CREATE TABLE "public"."platform_ai_agents" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "domain" text NOT NULL,
  "description" text,
  "trigger_type" text DEFAULT 'manual'::text NOT NULL,
  "autonomy_level" text DEFAULT 'assisted'::text NOT NULL,
  "status" text DEFAULT 'draft'::text NOT NULL,
  "input_contract" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "output_contract" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "safeguards" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "last_run_at" timestamp with time zone,
  "next_run_at" timestamp with time zone,
  "success_rate_percent" numeric(7,2) DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone
);

CREATE TABLE "public"."platform_document_catalog" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "code" text NOT NULL,
  "title" text NOT NULL,
  "description" text,
  "module_key" text NOT NULL,
  "phase" text DEFAULT 'transverse'::text NOT NULL,
  "category" text DEFAULT 'template'::text NOT NULL,
  "file_format" text DEFAULT 'DOCX'::text NOT NULL,
  "version" text DEFAULT '1.0'::text NOT NULL,
  "status" text DEFAULT 'approved'::text NOT NULL,
  "owner_name" text,
  "source_reference" text,
  "download_url" text,
  "is_mandatory" boolean DEFAULT false NOT NULL,
  "ai_generation_supported" boolean DEFAULT false NOT NULL,
  "tags" text[] DEFAULT '{}'::text[] NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone
);

-- Non-FK constraints.
ALTER TABLE ONLY "public"."audit_logs" ADD CONSTRAINT "audit_logs_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."clients" ADD CONSTRAINT "clients_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."commande_lignes" ADD CONSTRAINT "commande_lignes_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."commande_revues" ADD CONSTRAINT "commande_revues_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."commande_revues" ADD CONSTRAINT "commande_revues_commande_id_key" UNIQUE (commande_id);
ALTER TABLE ONLY "public"."commandes" ADD CONSTRAINT "commandes_type_commande_check" CHECK (type_commande = ANY (ARRAY['CLIENT'::text, 'FOURNISSEUR'::text]));
ALTER TABLE ONLY "public"."commandes" ADD CONSTRAINT "commandes_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."commandes" ADD CONSTRAINT "commandes_numero_commande_key" UNIQUE (numero_commande);
ALTER TABLE ONLY "public"."companies" ADD CONSTRAINT "companies_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."companies" ADD CONSTRAINT "companies_slug_key" UNIQUE (slug);
ALTER TABLE ONLY "public"."finance_expense_items" ADD CONSTRAINT "finance_expense_items_receipt_status_check" CHECK (receipt_status = ANY (ARRAY['missing'::text, 'received'::text, 'verified'::text, 'rejected'::text]));
ALTER TABLE ONLY "public"."finance_expense_items" ADD CONSTRAINT "finance_expense_items_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."finance_expense_reports" ADD CONSTRAINT "finance_expense_reports_status_check" CHECK (status = ANY (ARRAY['draft'::text, 'submitted'::text, 'manager_approved'::text, 'finance_approved'::text, 'rejected'::text, 'paid'::text, 'archived'::text]));
ALTER TABLE ONLY "public"."finance_expense_reports" ADD CONSTRAINT "finance_expense_reports_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."finance_expense_reports" ADD CONSTRAINT "finance_expense_reports_organization_id_employee_id_expense_key" UNIQUE (organization_id, employee_id, expense_month);
ALTER TABLE ONLY "public"."finance_expense_reports" ADD CONSTRAINT "finance_expense_reports_organization_id_report_number_key" UNIQUE (organization_id, report_number);
ALTER TABLE ONLY "public"."fournisseurs" ADD CONSTRAINT "fournisseurs_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_absence_approvals" ADD CONSTRAINT "hr_absence_approvals_action_valid" CHECK (action = ANY (ARRAY['created'::text, 'submitted'::text, 'manager_approve'::text, 'manager_approved'::text, 'hr_approve'::text, 'approved'::text, 'reject'::text, 'rejected'::text, 'cancel'::text, 'cancelled'::text, 'archive'::text, 'archived'::text, 'restore'::text, 'restored'::text]));
ALTER TABLE ONLY "public"."hr_absence_approvals" ADD CONSTRAINT "hr_absence_approvals_next_status_valid" CHECK (next_status = ANY (ARRAY['draft'::text, 'submitted'::text, 'manager_approved'::text, 'approved'::text, 'rejected'::text, 'cancelled'::text]));
ALTER TABLE ONLY "public"."hr_absence_approvals" ADD CONSTRAINT "hr_absence_approvals_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_absence_balances" ADD CONSTRAINT "hr_absence_balances_period_valid" CHECK (period_end >= period_start);
ALTER TABLE ONLY "public"."hr_absence_balances" ADD CONSTRAINT "hr_absence_balances_values_valid" CHECK (opening_balance >= 0::numeric AND accrued_amount >= 0::numeric AND consumed_amount >= 0::numeric AND pending_amount >= 0::numeric);
ALTER TABLE ONLY "public"."hr_absence_balances" ADD CONSTRAINT "hr_absence_balances_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_absence_balances" ADD CONSTRAINT "hr_absence_balances_unique" UNIQUE (organization_id, employee_id, absence_type_id, period_start, period_end);
ALTER TABLE ONLY "public"."hr_absence_entitlement_rules" ADD CONSTRAINT "hr_absence_entitlement_rules_carryover_valid" CHECK (maximum_carryover IS NULL OR maximum_carryover >= 0::numeric);
ALTER TABLE ONLY "public"."hr_absence_entitlement_rules" ADD CONSTRAINT "hr_absence_entitlement_rules_entitlement_valid" CHECK (annual_entitlement >= 0::numeric);
ALTER TABLE ONLY "public"."hr_absence_entitlement_rules" ADD CONSTRAINT "hr_absence_entitlement_rules_frequency_valid" CHECK (accrual_frequency = ANY (ARRAY['annual'::text, 'monthly'::text, 'none'::text]));
ALTER TABLE ONLY "public"."hr_absence_entitlement_rules" ADD CONSTRAINT "hr_absence_entitlement_rules_start_month_valid" CHECK (accrual_start_month >= 1 AND accrual_start_month <= 12);
ALTER TABLE ONLY "public"."hr_absence_entitlement_rules" ADD CONSTRAINT "hr_absence_entitlement_rules_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_absence_requests" ADD CONSTRAINT "hr_absence_requests_amount_valid" CHECK (requested_amount > 0::numeric);
ALTER TABLE ONLY "public"."hr_absence_requests" ADD CONSTRAINT "hr_absence_requests_dates_valid" CHECK (end_date >= start_date);
ALTER TABLE ONLY "public"."hr_absence_requests" ADD CONSTRAINT "hr_absence_requests_document_consistent" CHECK (document_url IS NOT NULL OR document_name IS NULL);
ALTER TABLE ONLY "public"."hr_absence_requests" ADD CONSTRAINT "hr_absence_requests_end_period_valid" CHECK (end_period = ANY (ARRAY['full_day'::text, 'morning'::text, 'afternoon'::text]));
ALTER TABLE ONLY "public"."hr_absence_requests" ADD CONSTRAINT "hr_absence_requests_start_period_valid" CHECK (start_period = ANY (ARRAY['full_day'::text, 'morning'::text, 'afternoon'::text]));
ALTER TABLE ONLY "public"."hr_absence_requests" ADD CONSTRAINT "hr_absence_requests_status_valid" CHECK (status = ANY (ARRAY['draft'::text, 'submitted'::text, 'manager_approved'::text, 'approved'::text, 'rejected'::text, 'cancelled'::text]));
ALTER TABLE ONLY "public"."hr_absence_requests" ADD CONSTRAINT "hr_absence_requests_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_absence_types" ADD CONSTRAINT "hr_absence_types_category_valid" CHECK (category = ANY (ARRAY['leave'::text, 'rtt'::text, 'sickness'::text, 'training'::text, 'remote_work'::text, 'business_trip'::text, 'family_event'::text, 'unpaid_leave'::text, 'maternity'::text, 'paternity'::text, 'compensatory_time'::text, 'other'::text]));
ALTER TABLE ONLY "public"."hr_absence_types" ADD CONSTRAINT "hr_absence_types_code_not_empty" CHECK (length(TRIM(BOTH FROM code)) > 0);
ALTER TABLE ONLY "public"."hr_absence_types" ADD CONSTRAINT "hr_absence_types_color_valid" CHECK (color ~ '^#[0-9A-Fa-f]{6}$'::text);
ALTER TABLE ONLY "public"."hr_absence_types" ADD CONSTRAINT "hr_absence_types_name_not_empty" CHECK (length(TRIM(BOTH FROM name)) > 0);
ALTER TABLE ONLY "public"."hr_absence_types" ADD CONSTRAINT "hr_absence_types_unit_valid" CHECK (unit = ANY (ARRAY['hour'::text, 'half_day'::text, 'day'::text]));
ALTER TABLE ONLY "public"."hr_absence_types" ADD CONSTRAINT "hr_absence_types_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_absence_types" ADD CONSTRAINT "hr_absence_types_code_unique" UNIQUE (organization_id, code);
ALTER TABLE ONLY "public"."hr_audit_logs" ADD CONSTRAINT "hr_audit_logs_action_check" CHECK (action = ANY (ARRAY['created'::text, 'updated'::text, 'archived'::text, 'reactivated'::text, 'deleted'::text]));
ALTER TABLE ONLY "public"."hr_audit_logs" ADD CONSTRAINT "hr_audit_logs_entity_type_check" CHECK (entity_type = ANY (ARRAY['employee'::text, 'contract'::text]));
ALTER TABLE ONLY "public"."hr_audit_logs" ADD CONSTRAINT "hr_audit_logs_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_contract_types" ADD CONSTRAINT "hr_contract_types_category_valid" CHECK (employment_category = ANY (ARRAY['employee'::text, 'intern'::text, 'apprentice'::text, 'freelance'::text, 'subcontractor'::text, 'temporary_worker'::text, 'other'::text]));
ALTER TABLE ONLY "public"."hr_contract_types" ADD CONSTRAINT "hr_contract_types_code_not_empty" CHECK (length(TRIM(BOTH FROM code)) > 0);
ALTER TABLE ONLY "public"."hr_contract_types" ADD CONSTRAINT "hr_contract_types_name_not_empty" CHECK (length(TRIM(BOTH FROM name)) > 0);
ALTER TABLE ONLY "public"."hr_contract_types" ADD CONSTRAINT "hr_contract_types_notice_valid" CHECK (default_notice_months >= 0::numeric);
ALTER TABLE ONLY "public"."hr_contract_types" ADD CONSTRAINT "hr_contract_types_probation_valid" CHECK (default_probation_months >= 0::numeric);
ALTER TABLE ONLY "public"."hr_contract_types" ADD CONSTRAINT "hr_contract_types_status_valid" CHECK (employment_status = ANY (ARRAY['cadre'::text, 'non_cadre'::text, 'dirigeant'::text, 'independent'::text, 'not_applicable'::text]));
ALTER TABLE ONLY "public"."hr_contract_types" ADD CONSTRAINT "hr_contract_types_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_contract_types" ADD CONSTRAINT "hr_contract_types_code_unique" UNIQUE (organization_id, code);
ALTER TABLE ONLY "public"."hr_departments" ADD CONSTRAINT "hr_departments_code_not_empty" CHECK (length(TRIM(BOTH FROM code)) > 0);
ALTER TABLE ONLY "public"."hr_departments" ADD CONSTRAINT "hr_departments_name_not_empty" CHECK (length(TRIM(BOTH FROM name)) > 0);
ALTER TABLE ONLY "public"."hr_departments" ADD CONSTRAINT "hr_departments_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_departments" ADD CONSTRAINT "hr_departments_code_unique" UNIQUE (organization_id, code);
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_activity_rate_valid" CHECK (activity_rate > 0::numeric AND activity_rate <= 1::numeric);
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_annual_days_valid" CHECK (annual_working_days IS NULL OR annual_working_days > 0 AND annual_working_days <= 366);
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_calculated_rates_valid" CHECK ((gross_hourly_rate IS NULL OR gross_hourly_rate >= 0::numeric) AND (loaded_hourly_cost IS NULL OR loaded_hourly_cost >= 0::numeric) AND (loaded_daily_cost IS NULL OR loaded_daily_cost >= 0::numeric));
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_charge_rate_valid" CHECK (employer_charge_rate >= 0::numeric AND employer_charge_rate <= 5::numeric);
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_compensation_mode_valid" CHECK (compensation_mode = ANY (ARRAY['salary'::text, 'daily_rate'::text, 'hourly_rate'::text, 'fixed_fee'::text]));
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_costs_valid" CHECK ((annual_employer_cost IS NULL OR annual_employer_cost >= 0::numeric) AND (monthly_employer_cost IS NULL OR monthly_employer_cost >= 0::numeric) AND (daily_cost IS NULL OR daily_cost >= 0::numeric) AND (hourly_cost IS NULL OR hourly_cost >= 0::numeric));
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_daily_working_hours_valid" CHECK (daily_working_hours IS NULL OR daily_working_hours > 0::numeric AND daily_working_hours <= 24::numeric);
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_dates_valid" CHECK (end_date IS NULL OR end_date >= start_date);
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_employment_status_valid" CHECK (employment_status = ANY (ARRAY['cadre'::text, 'non_cadre'::text, 'dirigeant'::text, 'independent'::text, 'not_applicable'::text]));
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_external_daily_rate_valid" CHECK (external_daily_rate IS NULL OR external_daily_rate >= 0::numeric);
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_external_hourly_rate_valid" CHECK (external_hourly_rate IS NULL OR external_hourly_rate >= 0::numeric);
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_external_overhead_rate_valid" CHECK (external_overhead_rate >= 0::numeric AND external_overhead_rate <= 5::numeric);
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_monthly_salary_valid" CHECK (monthly_gross_salary IS NULL OR monthly_gross_salary >= 0::numeric);
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_notice_duration_valid" CHECK (notice_duration_months IS NULL OR notice_duration_months >= 0::numeric);
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_probation_dates_valid" CHECK (probation_end_date IS NULL OR probation_start_date IS NULL OR probation_end_date >= probation_start_date);
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_probation_duration_valid" CHECK (probation_duration_months IS NULL OR probation_duration_months >= 0::numeric);
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_salary_valid" CHECK (annual_gross_salary IS NULL OR annual_gross_salary >= 0::numeric);
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_status_valid" CHECK (status = ANY (ARRAY['draft'::text, 'pending_signature'::text, 'signed'::text, 'active'::text, 'suspended'::text, 'ended'::text, 'cancelled'::text, 'archived'::text]));
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_weekly_hours_valid" CHECK (weekly_hours IS NULL OR weekly_hours > 0::numeric AND weekly_hours <= 80::numeric);
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_working_time_valid" CHECK (working_time_type = ANY (ARRAY['full_time'::text, 'part_time'::text, 'annual_days'::text, 'custom'::text]));
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_number_unique" UNIQUE (organization_id, contract_number);
ALTER TABLE ONLY "public"."hr_employee_sequences" ADD CONSTRAINT "hr_employee_sequences_last_value_valid" CHECK (last_value >= 0);
ALTER TABLE ONLY "public"."hr_employee_sequences" ADD CONSTRAINT "hr_employee_sequences_pkey" PRIMARY KEY (organization_id);
ALTER TABLE ONLY "public"."hr_employee_skills" ADD CONSTRAINT "hr_employee_skills_current_level_check" CHECK (current_level IS NULL OR current_level >= 0 AND current_level <= 4);
ALTER TABLE ONLY "public"."hr_employee_skills" ADD CONSTRAINT "hr_employee_skills_initial_level_check" CHECK (initial_level >= 0 AND initial_level <= 4);
ALTER TABLE ONLY "public"."hr_employee_skills" ADD CONSTRAINT "hr_employee_skills_interest_level_check" CHECK (interest_level >= 1 AND interest_level <= 5);
ALTER TABLE ONLY "public"."hr_employee_skills" ADD CONSTRAINT "hr_employee_skills_level_check" CHECK (level >= 0 AND level <= 4);
ALTER TABLE ONLY "public"."hr_employee_skills" ADD CONSTRAINT "hr_employee_skills_target_level_check" CHECK (target_level IS NULL OR target_level >= 0 AND target_level <= 4);
ALTER TABLE ONLY "public"."hr_employee_skills" ADD CONSTRAINT "hr_employee_skills_validation_status_check" CHECK (validation_status = ANY (ARRAY['declared'::text, 'manager_validated'::text, 'hr_validated'::text, 'expired'::text, 'rejected'::text]));
ALTER TABLE ONLY "public"."hr_employee_skills" ADD CONSTRAINT "hr_employee_skills_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_employee_skills" ADD CONSTRAINT "hr_employee_skills_organization_id_employee_id_skill_id_key" UNIQUE (organization_id, employee_id, skill_id);
ALTER TABLE ONLY "public"."hr_employees" ADD CONSTRAINT "hr_employees_dates_valid" CHECK (departure_date IS NULL OR arrival_date IS NULL OR departure_date >= arrival_date);
ALTER TABLE ONLY "public"."hr_employees" ADD CONSTRAINT "hr_employees_experience_valid" CHECK (experience_years >= 0::numeric);
ALTER TABLE ONLY "public"."hr_employees" ADD CONSTRAINT "hr_employees_first_name_not_empty" CHECK (length(TRIM(BOTH FROM first_name)) > 0);
ALTER TABLE ONLY "public"."hr_employees" ADD CONSTRAINT "hr_employees_last_name_not_empty" CHECK (length(TRIM(BOTH FROM last_name)) > 0);
ALTER TABLE ONLY "public"."hr_employees" ADD CONSTRAINT "hr_employees_manager_not_self" CHECK (manager_employee_id IS NULL OR manager_employee_id <> id);
ALTER TABLE ONLY "public"."hr_employees" ADD CONSTRAINT "hr_employees_personal_email_valid" CHECK (personal_email IS NULL OR personal_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'::text);
ALTER TABLE ONLY "public"."hr_employees" ADD CONSTRAINT "hr_employees_professional_email_valid" CHECK (professional_email IS NULL OR professional_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'::text);
ALTER TABLE ONLY "public"."hr_employees" ADD CONSTRAINT "hr_employees_status_valid" CHECK (employment_status = ANY (ARRAY['draft'::text, 'preboarding'::text, 'active'::text, 'probation'::text, 'suspended'::text, 'notice_period'::text, 'departed'::text, 'archived'::text]));
ALTER TABLE ONLY "public"."hr_employees" ADD CONSTRAINT "hr_employees_visibility_valid" CHECK (profile_visibility = ANY (ARRAY['private'::text, 'manager'::text, 'department'::text, 'organization'::text]));
ALTER TABLE ONLY "public"."hr_employees" ADD CONSTRAINT "hr_employees_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_employees" ADD CONSTRAINT "hr_employees_number_unique" UNIQUE (organization_id, employee_number);
ALTER TABLE ONLY "public"."hr_employees" ADD CONSTRAINT "hr_employees_user_unique" UNIQUE (organization_id, user_id);
ALTER TABLE ONLY "public"."hr_employer_charge_profiles" ADD CONSTRAINT "hr_employer_charge_profiles_code_not_empty" CHECK (length(TRIM(BOTH FROM code)) > 0);
ALTER TABLE ONLY "public"."hr_employer_charge_profiles" ADD CONSTRAINT "hr_employer_charge_profiles_name_not_empty" CHECK (length(TRIM(BOTH FROM name)) > 0);
ALTER TABLE ONLY "public"."hr_employer_charge_profiles" ADD CONSTRAINT "hr_employer_charge_profiles_rate_valid" CHECK (charge_rate >= 0::numeric AND charge_rate <= 5::numeric);
ALTER TABLE ONLY "public"."hr_employer_charge_profiles" ADD CONSTRAINT "hr_employer_charge_profiles_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_employer_charge_profiles" ADD CONSTRAINT "hr_employer_charge_profiles_code_unique" UNIQUE (organization_id, code);
ALTER TABLE ONLY "public"."hr_functions" ADD CONSTRAINT "hr_functions_code_not_empty" CHECK (length(TRIM(BOTH FROM code)) > 0);
ALTER TABLE ONLY "public"."hr_functions" ADD CONSTRAINT "hr_functions_management_level_valid" CHECK (management_level >= 0 AND management_level <= 20);
ALTER TABLE ONLY "public"."hr_functions" ADD CONSTRAINT "hr_functions_name_not_empty" CHECK (length(TRIM(BOTH FROM name)) > 0);
ALTER TABLE ONLY "public"."hr_functions" ADD CONSTRAINT "hr_functions_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_functions" ADD CONSTRAINT "hr_functions_code_unique" UNIQUE (organization_id, code);
ALTER TABLE ONLY "public"."hr_holiday_calendars" ADD CONSTRAINT "hr_holiday_calendars_code_not_empty" CHECK (length(TRIM(BOTH FROM code)) > 0);
ALTER TABLE ONLY "public"."hr_holiday_calendars" ADD CONSTRAINT "hr_holiday_calendars_name_not_empty" CHECK (length(TRIM(BOTH FROM name)) > 0);
ALTER TABLE ONLY "public"."hr_holiday_calendars" ADD CONSTRAINT "hr_holiday_calendars_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_holiday_calendars" ADD CONSTRAINT "hr_holiday_calendars_code_unique" UNIQUE (organization_id, code);
ALTER TABLE ONLY "public"."hr_holidays" ADD CONSTRAINT "hr_holidays_hours_valid" CHECK (hours_override IS NULL OR hours_override >= 0::numeric AND hours_override <= 24::numeric);
ALTER TABLE ONLY "public"."hr_holidays" ADD CONSTRAINT "hr_holidays_name_not_empty" CHECK (length(TRIM(BOTH FROM name)) > 0);
ALTER TABLE ONLY "public"."hr_holidays" ADD CONSTRAINT "hr_holidays_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_holidays" ADD CONSTRAINT "hr_holidays_calendar_date_unique" UNIQUE (calendar_id, holiday_date);
ALTER TABLE ONLY "public"."hr_job_families" ADD CONSTRAINT "hr_job_families_code_not_empty" CHECK (length(TRIM(BOTH FROM code)) > 0);
ALTER TABLE ONLY "public"."hr_job_families" ADD CONSTRAINT "hr_job_families_name_not_empty" CHECK (length(TRIM(BOTH FROM name)) > 0);
ALTER TABLE ONLY "public"."hr_job_families" ADD CONSTRAINT "hr_job_families_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_job_families" ADD CONSTRAINT "hr_job_families_code_unique" UNIQUE (organization_id, code);
ALTER TABLE ONLY "public"."hr_jobs" ADD CONSTRAINT "hr_jobs_code_not_empty" CHECK (length(TRIM(BOTH FROM code)) > 0);
ALTER TABLE ONLY "public"."hr_jobs" ADD CONSTRAINT "hr_jobs_experience_valid" CHECK (default_experience_years IS NULL OR default_experience_years >= 0::numeric);
ALTER TABLE ONLY "public"."hr_jobs" ADD CONSTRAINT "hr_jobs_name_not_empty" CHECK (length(TRIM(BOTH FROM name)) > 0);
ALTER TABLE ONLY "public"."hr_jobs" ADD CONSTRAINT "hr_jobs_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_jobs" ADD CONSTRAINT "hr_jobs_code_unique" UNIQUE (organization_id, code);
ALTER TABLE ONLY "public"."hr_onboarding_plans" ADD CONSTRAINT "hr_onboarding_plans_risk_level_check" CHECK (risk_level = ANY (ARRAY['normal'::text, 'watch'::text, 'high'::text]));
ALTER TABLE ONLY "public"."hr_onboarding_plans" ADD CONSTRAINT "hr_onboarding_plans_status_check" CHECK (status = ANY (ARRAY['draft'::text, 'prepared'::text, 'in_progress'::text, 'completed'::text, 'delayed'::text, 'cancelled'::text, 'archived'::text]));
ALTER TABLE ONLY "public"."hr_onboarding_plans" ADD CONSTRAINT "hr_onboarding_plans_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_review_cycles" ADD CONSTRAINT "hr_review_cycles_review_type_check" CHECK (review_type = ANY (ARRAY['annual'::text, 'professional'::text, 'objective'::text, 'mid_year'::text, 'probation'::text, 'custom'::text]));
ALTER TABLE ONLY "public"."hr_review_cycles" ADD CONSTRAINT "hr_review_cycles_status_check" CHECK (status = ANY (ARRAY['draft'::text, 'open'::text, 'in_progress'::text, 'closed'::text, 'archived'::text]));
ALTER TABLE ONLY "public"."hr_review_cycles" ADD CONSTRAINT "hr_review_cycles_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_review_items" ADD CONSTRAINT "hr_review_items_review_year_check" CHECK (review_year >= 2000 AND review_year <= 2200);
ALTER TABLE ONLY "public"."hr_review_items" ADD CONSTRAINT "hr_review_items_status_check" CHECK (status = ANY (ARRAY['in_progress'::text, 'sent_to_manager'::text, 'manager_approved'::text, 'hr_provisional'::text, 'completed'::text, 'archived'::text]));
ALTER TABLE ONLY "public"."hr_review_items" ADD CONSTRAINT "hr_review_items_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_settings" ADD CONSTRAINT "hr_settings_annual_days_valid" CHECK (default_annual_working_days > 0 AND default_annual_working_days <= 366);
ALTER TABLE ONLY "public"."hr_settings" ADD CONSTRAINT "hr_settings_charge_rate_valid" CHECK (default_employer_charge_rate >= 0::numeric AND default_employer_charge_rate <= 5::numeric);
ALTER TABLE ONLY "public"."hr_settings" ADD CONSTRAINT "hr_settings_daily_hours_valid" CHECK (default_daily_hours > 0::numeric AND default_daily_hours <= 24::numeric);
ALTER TABLE ONLY "public"."hr_settings" ADD CONSTRAINT "hr_settings_weekly_hours_valid" CHECK (default_weekly_hours > 0::numeric AND default_weekly_hours <= 80::numeric);
ALTER TABLE ONLY "public"."hr_settings" ADD CONSTRAINT "hr_settings_working_days_valid" CHECK (default_working_days_per_week > 0::numeric AND default_working_days_per_week <= 7::numeric);
ALTER TABLE ONLY "public"."hr_settings" ADD CONSTRAINT "hr_settings_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_settings" ADD CONSTRAINT "hr_settings_organization_unique" UNIQUE (organization_id);
ALTER TABLE ONLY "public"."hr_sites" ADD CONSTRAINT "hr_sites_code_not_empty" CHECK (length(TRIM(BOTH FROM code)) > 0);
ALTER TABLE ONLY "public"."hr_sites" ADD CONSTRAINT "hr_sites_name_not_empty" CHECK (length(TRIM(BOTH FROM name)) > 0);
ALTER TABLE ONLY "public"."hr_sites" ADD CONSTRAINT "hr_sites_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_sites" ADD CONSTRAINT "hr_sites_code_unique" UNIQUE (organization_id, code);
ALTER TABLE ONLY "public"."hr_skill_catalog" ADD CONSTRAINT "hr_skill_catalog_criticality_check" CHECK (criticality = ANY (ARRAY['standard'::text, 'important'::text, 'critical'::text]));
ALTER TABLE ONLY "public"."hr_skill_catalog" ADD CONSTRAINT "hr_skill_catalog_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_skill_domains" ADD CONSTRAINT "hr_skill_domains_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_skill_domains" ADD CONSTRAINT "hr_skill_domains_organization_id_code_key" UNIQUE (organization_id, code);
ALTER TABLE ONLY "public"."hr_skills" ADD CONSTRAINT "hr_skills_skill_type_check" CHECK (skill_type = ANY (ARRAY['technical'::text, 'functional'::text, 'methodology'::text, 'language'::text, 'management'::text, 'certification'::text, 'tool'::text, 'other'::text]));
ALTER TABLE ONLY "public"."hr_skills" ADD CONSTRAINT "hr_skills_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_skills" ADD CONSTRAINT "hr_skills_organization_id_code_key" UNIQUE (organization_id, code);
ALTER TABLE ONLY "public"."hr_time_activity_entries" ADD CONSTRAINT "hr_time_activity_entries_status_check" CHECK (status = ANY (ARRAY['draft'::text, 'submitted'::text, 'manager_approved'::text, 'approved'::text, 'rejected'::text, 'archived'::text]));
ALTER TABLE ONLY "public"."hr_time_activity_entries" ADD CONSTRAINT "hr_time_activity_entries_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_work_schedules" ADD CONSTRAINT "hr_work_schedules_annual_days_valid" CHECK (annual_working_days IS NULL OR annual_working_days > 0 AND annual_working_days <= 366);
ALTER TABLE ONLY "public"."hr_work_schedules" ADD CONSTRAINT "hr_work_schedules_code_not_empty" CHECK (length(TRIM(BOTH FROM code)) > 0);
ALTER TABLE ONLY "public"."hr_work_schedules" ADD CONSTRAINT "hr_work_schedules_day_hours_valid" CHECK (monday_hours >= 0::numeric AND monday_hours <= 24::numeric AND tuesday_hours >= 0::numeric AND tuesday_hours <= 24::numeric AND wednesday_hours >= 0::numeric AND wednesday_hours <= 24::numeric AND thursday_hours >= 0::numeric AND thursday_hours <= 24::numeric AND friday_hours >= 0::numeric AND friday_hours <= 24::numeric AND saturday_hours >= 0::numeric AND saturday_hours <= 24::numeric AND sunday_hours >= 0::numeric AND sunday_hours <= 24::numeric);
ALTER TABLE ONLY "public"."hr_work_schedules" ADD CONSTRAINT "hr_work_schedules_days_per_week_valid" CHECK (working_days_per_week > 0::numeric AND working_days_per_week <= 7::numeric);
ALTER TABLE ONLY "public"."hr_work_schedules" ADD CONSTRAINT "hr_work_schedules_name_not_empty" CHECK (length(TRIM(BOTH FROM name)) > 0);
ALTER TABLE ONLY "public"."hr_work_schedules" ADD CONSTRAINT "hr_work_schedules_type_valid" CHECK (schedule_type = ANY (ARRAY['weekly_hours'::text, 'annual_days'::text, 'part_time'::text, 'custom'::text]));
ALTER TABLE ONLY "public"."hr_work_schedules" ADD CONSTRAINT "hr_work_schedules_weekly_hours_valid" CHECK (weekly_hours IS NULL OR weekly_hours > 0::numeric AND weekly_hours <= 80::numeric);
ALTER TABLE ONLY "public"."hr_work_schedules" ADD CONSTRAINT "hr_work_schedules_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."hr_work_schedules" ADD CONSTRAINT "hr_work_schedules_code_unique" UNIQUE (organization_id, code);
ALTER TABLE ONLY "public"."offres" ADD CONSTRAINT "offres_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."offres_fiche_technique" ADD CONSTRAINT "offres_fiche_technique_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."offres_fiche_technique" ADD CONSTRAINT "offres_fiche_technique_offre_id_key" UNIQUE (offre_id);
ALTER TABLE ONLY "public"."offres_gonogo" ADD CONSTRAINT "offres_gonogo_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."offres_gonogo" ADD CONSTRAINT "offres_gonogo_offre_id_key" UNIQUE (offre_id);
ALTER TABLE ONLY "public"."organization_members" ADD CONSTRAINT "organization_members_pkey" PRIMARY KEY (organization_id, user_id);
ALTER TABLE ONLY "public"."organizations" ADD CONSTRAINT "organizations_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."organizations" ADD CONSTRAINT "organizations_slug_key" UNIQUE (slug);
ALTER TABLE ONLY "public"."pilotage_objective_measurements" ADD CONSTRAINT "pilotage_objective_measurements_confidence_percent_check" CHECK (confidence_percent >= 0::numeric AND confidence_percent <= 100::numeric);
ALTER TABLE ONLY "public"."pilotage_objective_measurements" ADD CONSTRAINT "pilotage_objective_measurements_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."pilotage_objective_measurements" ADD CONSTRAINT "pilotage_objective_measuremen_organization_id_objective_id__key" UNIQUE (organization_id, objective_id, measured_on);
ALTER TABLE ONLY "public"."pilotage_objectives" ADD CONSTRAINT "pilotage_objectives_confidence_percent_check" CHECK (confidence_percent >= 0::numeric AND confidence_percent <= 100::numeric);
ALTER TABLE ONLY "public"."pilotage_objectives" ADD CONSTRAINT "pilotage_objectives_priority_check" CHECK (priority = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text]));
ALTER TABLE ONLY "public"."pilotage_objectives" ADD CONSTRAINT "pilotage_objectives_status_check" CHECK (status = ANY (ARRAY['open'::text, 'in_progress'::text, 'blocked'::text, 'completed'::text, 'cancelled'::text]));
ALTER TABLE ONLY "public"."pilotage_objectives" ADD CONSTRAINT "pilotage_objectives_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."pilotage_objectives" ADD CONSTRAINT "pilotage_objectives_organization_id_code_key" UNIQUE (organization_id, code);
ALTER TABLE ONLY "public"."pilotage_reports" ADD CONSTRAINT "pilotage_reports_check" CHECK (period_end IS NULL OR period_start IS NULL OR period_end >= period_start);
ALTER TABLE ONLY "public"."pilotage_reports" ADD CONSTRAINT "pilotage_reports_frequency_check" CHECK (frequency = ANY (ARRAY['weekly'::text, 'monthly'::text, 'quarterly'::text, 'annual'::text, 'on_demand'::text]));
ALTER TABLE ONLY "public"."pilotage_reports" ADD CONSTRAINT "pilotage_reports_reliability_percent_check" CHECK (reliability_percent >= 0::numeric AND reliability_percent <= 100::numeric);
ALTER TABLE ONLY "public"."pilotage_reports" ADD CONSTRAINT "pilotage_reports_status_check" CHECK (status = ANY (ARRAY['planned'::text, 'in_progress'::text, 'review'::text, 'approved'::text, 'published'::text, 'archived'::text]));
ALTER TABLE ONLY "public"."pilotage_reports" ADD CONSTRAINT "pilotage_reports_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."pilotage_reports" ADD CONSTRAINT "pilotage_reports_organization_id_code_key" UNIQUE (organization_id, code);
ALTER TABLE ONLY "public"."platform_access_grants" ADD CONSTRAINT "platform_access_grants_access_level_check" CHECK (access_level = ANY (ARRAY['view'::text, 'edit'::text, 'admin'::text]));
ALTER TABLE ONLY "public"."platform_access_grants" ADD CONSTRAINT "platform_access_grants_dates_check" CHECK (ends_at IS NULL OR ends_at >= starts_at);
ALTER TABLE ONLY "public"."platform_access_grants" ADD CONSTRAINT "platform_access_grants_identity_check" CHECK (employee_id IS NOT NULL OR user_id IS NOT NULL OR NULLIF(TRIM(BOTH FROM external_email), ''::text) IS NOT NULL);
ALTER TABLE ONLY "public"."platform_access_grants" ADD CONSTRAINT "platform_access_grants_module_key_check" CHECK (module_key = ANY (ARRAY['pilotage'::text, 'commerce'::text, 'projects'::text, 'hr'::text, 'quality'::text, 'finance'::text, 'workspace'::text]));
ALTER TABLE ONLY "public"."platform_access_grants" ADD CONSTRAINT "platform_access_grants_status_check" CHECK (status = ANY (ARRAY['active'::text, 'suspended'::text]));
ALTER TABLE ONLY "public"."platform_access_grants" ADD CONSTRAINT "platform_access_grants_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."platform_ai_agents" ADD CONSTRAINT "platform_ai_agents_autonomy_level_check" CHECK (autonomy_level = ANY (ARRAY['assisted'::text, 'supervised'::text, 'automatic'::text]));
ALTER TABLE ONLY "public"."platform_ai_agents" ADD CONSTRAINT "platform_ai_agents_status_check" CHECK (status = ANY (ARRAY['draft'::text, 'active'::text, 'paused'::text, 'error'::text, 'archived'::text]));
ALTER TABLE ONLY "public"."platform_ai_agents" ADD CONSTRAINT "platform_ai_agents_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."platform_ai_agents" ADD CONSTRAINT "platform_ai_agents_organization_id_code_key" UNIQUE (organization_id, code);
ALTER TABLE ONLY "public"."platform_document_catalog" ADD CONSTRAINT "platform_document_catalog_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."platform_document_catalog" ADD CONSTRAINT "platform_document_catalog_organization_id_code_key" UNIQUE (organization_id, code);
ALTER TABLE ONLY "public"."profiles" ADD CONSTRAINT "profiles_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."profiles" ADD CONSTRAINT "profiles_email_key" UNIQUE (email);
ALTER TABLE ONLY "public"."project_access_grants" ADD CONSTRAINT "project_access_grants_access_level_check" CHECK (access_level = ANY (ARRAY['view'::text, 'edit'::text, 'admin'::text]));
ALTER TABLE ONLY "public"."project_access_grants" ADD CONSTRAINT "project_access_grants_identity_check" CHECK (employee_id IS NOT NULL OR user_id IS NOT NULL OR external_email IS NOT NULL);
ALTER TABLE ONLY "public"."project_access_grants" ADD CONSTRAINT "project_access_grants_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_actions" ADD CONSTRAINT "project_actions_status_check" CHECK (status = ANY (ARRAY['draft'::text, 'open'::text, 'todo'::text, 'planned'::text, 'active'::text, 'in_progress'::text, 'pending'::text, 'on_hold'::text, 'blocked'::text, 'review'::text, 'done'::text, 'completed'::text, 'closed'::text, 'cancelled'::text, 'archived'::text]));
ALTER TABLE ONLY "public"."project_actions" ADD CONSTRAINT "project_actions_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_actions" ADD CONSTRAINT "project_actions_organization_id_project_id_code_key" UNIQUE (organization_id, project_id, code);
ALTER TABLE ONLY "public"."project_audit_events" ADD CONSTRAINT "project_audit_events_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_audit_questions" ADD CONSTRAINT "project_audit_questions_default_answer_check" CHECK (default_answer = ANY (ARRAY['yes'::text, 'no'::text, 'na'::text]));
ALTER TABLE ONLY "public"."project_audit_questions" ADD CONSTRAINT "project_audit_questions_weight_check" CHECK (weight > 0::numeric);
ALTER TABLE ONLY "public"."project_audit_questions" ADD CONSTRAINT "project_audit_questions_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_audit_questions" ADD CONSTRAINT "project_audit_questions_organization_id_code_key" UNIQUE (organization_id, code);
ALTER TABLE ONLY "public"."project_audit_responses" ADD CONSTRAINT "project_audit_responses_answer_check" CHECK (answer = ANY (ARRAY['yes'::text, 'no'::text, 'na'::text]));
ALTER TABLE ONLY "public"."project_audit_responses" ADD CONSTRAINT "project_audit_responses_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_audit_responses" ADD CONSTRAINT "project_audit_responses_organization_id_audit_id_question_i_key" UNIQUE (organization_id, audit_id, question_id);
ALTER TABLE ONLY "public"."project_audit_themes" ADD CONSTRAINT "project_audit_themes_audit_scope_check" CHECK (audit_scope = ANY (ARRAY['avv'::text, 'delivery'::text]));
ALTER TABLE ONLY "public"."project_audit_themes" ADD CONSTRAINT "project_audit_themes_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_audit_themes" ADD CONSTRAINT "project_audit_themes_organization_id_code_key" UNIQUE (organization_id, code);
ALTER TABLE ONLY "public"."project_audits" ADD CONSTRAINT "project_audits_audit_type_check" CHECK (audit_type = ANY (ARRAY['avv'::text, 'delivery'::text, 'closure'::text, 'internal'::text, 'client'::text]));
ALTER TABLE ONLY "public"."project_audits" ADD CONSTRAINT "project_audits_overall_score_check" CHECK (overall_score >= 0::numeric AND overall_score <= 100::numeric);
ALTER TABLE ONLY "public"."project_audits" ADD CONSTRAINT "project_audits_previous_score_check" CHECK (previous_score >= 0::numeric AND previous_score <= 100::numeric);
ALTER TABLE ONLY "public"."project_audits" ADD CONSTRAINT "project_audits_status_check" CHECK (status = ANY (ARRAY['planned'::text, 'in_progress'::text, 'completed'::text, 'blocked'::text, 'cancelled'::text]));
ALTER TABLE ONLY "public"."project_audits" ADD CONSTRAINT "project_audits_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_audits" ADD CONSTRAINT "project_audits_organization_id_audit_number_key" UNIQUE (organization_id, audit_number);
ALTER TABLE ONLY "public"."project_baselines" ADD CONSTRAINT "project_baselines_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_baselines" ADD CONSTRAINT "project_baselines_organization_id_project_id_version_key" UNIQUE (organization_id, project_id, version);
ALTER TABLE ONLY "public"."project_clients" ADD CONSTRAINT "project_clients_client_type_check" CHECK (client_type = ANY (ARRAY['customer'::text, 'internal'::text, 'partner'::text, 'supplier'::text]));
ALTER TABLE ONLY "public"."project_clients" ADD CONSTRAINT "project_clients_status_check" CHECK (status = ANY (ARRAY['active'::text, 'inactive'::text, 'archived'::text]));
ALTER TABLE ONLY "public"."project_clients" ADD CONSTRAINT "project_clients_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_clients" ADD CONSTRAINT "project_clients_organization_id_code_key" UNIQUE (organization_id, code);
ALTER TABLE ONLY "public"."project_commerce_links" ADD CONSTRAINT "project_commerce_links_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_deliverables" ADD CONSTRAINT "project_deliverables_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_deliverables" ADD CONSTRAINT "project_deliverables_organization_id_project_id_code_key" UNIQUE (organization_id, project_id, code);
ALTER TABLE ONLY "public"."project_dependencies" ADD CONSTRAINT "project_dependencies_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_dependencies" ADD CONSTRAINT "project_dependencies_organization_id_predecessor_task_id_su_key" UNIQUE (organization_id, predecessor_task_id, successor_task_id);
ALTER TABLE ONLY "public"."project_financial_periods" ADD CONSTRAINT "project_financial_periods_check" CHECK (period_end >= period_start);
ALTER TABLE ONLY "public"."project_financial_periods" ADD CONSTRAINT "project_financial_periods_collection_status_check" CHECK (collection_status = ANY (ARRAY['not_due'::text, 'due'::text, 'reminded'::text, 'promise_received'::text, 'disputed'::text, 'collected'::text, 'written_off'::text]));
ALTER TABLE ONLY "public"."project_financial_periods" ADD CONSTRAINT "project_financial_periods_payment_terms_days_check" CHECK (payment_terms_days = ANY (ARRAY[0, 30, 45, 60, 90]));
ALTER TABLE ONLY "public"."project_financial_periods" ADD CONSTRAINT "project_financial_periods_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_financial_periods" ADD CONSTRAINT "project_financial_periods_organization_id_project_id_period_key" UNIQUE (organization_id, project_id, period_start);
ALTER TABLE ONLY "public"."project_health_snapshots" ADD CONSTRAINT "project_health_snapshots_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_health_snapshots" ADD CONSTRAINT "project_health_snapshots_organization_id_project_id_snapsho_key" UNIQUE (organization_id, project_id, snapshot_date);
ALTER TABLE ONLY "public"."project_milestones" ADD CONSTRAINT "project_milestones_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_milestones" ADD CONSTRAINT "project_milestones_organization_id_project_id_code_key" UNIQUE (organization_id, project_id, code);
ALTER TABLE ONLY "public"."project_nonconformities" ADD CONSTRAINT "project_nonconformities_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_nonconformities" ADD CONSTRAINT "project_nonconformities_organization_id_project_id_code_key" UNIQUE (organization_id, project_id, code);
ALTER TABLE ONLY "public"."project_number_sequences" ADD CONSTRAINT "project_number_sequences_pkey" PRIMARY KEY (organization_id, sequence_year, sequence_kind);
ALTER TABLE ONLY "public"."project_portfolios" ADD CONSTRAINT "project_portfolios_status_check" CHECK (status = ANY (ARRAY['active'::text, 'inactive'::text, 'archived'::text]));
ALTER TABLE ONLY "public"."project_portfolios" ADD CONSTRAINT "project_portfolios_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_portfolios" ADD CONSTRAINT "project_portfolios_organization_id_code_key" UNIQUE (organization_id, code);
ALTER TABLE ONLY "public"."project_programs" ADD CONSTRAINT "project_programs_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_programs" ADD CONSTRAINT "project_programs_organization_id_code_key" UNIQUE (organization_id, code);
ALTER TABLE ONLY "public"."project_projects" ADD CONSTRAINT "project_projects_billing_model_check" CHECK (billing_model = ANY (ARRAY['fixed_price'::text, 'time_and_material'::text, 'internal'::text, 'retainer'::text, 'non_billable'::text]));
ALTER TABLE ONLY "public"."project_projects" ADD CONSTRAINT "project_projects_data_confidence_check" CHECK (data_confidence_percent >= 0::numeric AND data_confidence_percent <= 100::numeric);
ALTER TABLE ONLY "public"."project_projects" ADD CONSTRAINT "project_projects_priority_check" CHECK (priority = ANY (ARRAY['low'::text, 'normal'::text, 'high'::text, 'critical'::text]));
ALTER TABLE ONLY "public"."project_projects" ADD CONSTRAINT "project_projects_project_type_check" CHECK (project_type = ANY (ARRAY['delivery'::text, 'internal'::text, 'run'::text, 'support'::text, 'investment'::text, 'pre_sales'::text]));
ALTER TABLE ONLY "public"."project_projects" ADD CONSTRAINT "project_projects_reporting_reliability_check" CHECK (reporting_reliability_percent >= 0::numeric AND reporting_reliability_percent <= 100::numeric);
ALTER TABLE ONLY "public"."project_projects" ADD CONSTRAINT "project_projects_status_check" CHECK (status = ANY (ARRAY['draft'::text, 'open'::text, 'planned'::text, 'active'::text, 'in_progress'::text, 'on_hold'::text, 'blocked'::text, 'completed'::text, 'closed'::text, 'cancelled'::text, 'archived'::text]));
ALTER TABLE ONLY "public"."project_projects" ADD CONSTRAINT "project_projects_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_projects" ADD CONSTRAINT "project_projects_organization_id_code_key" UNIQUE (organization_id, code);
ALTER TABLE ONLY "public"."project_risks" ADD CONSTRAINT "project_risks_impact_check" CHECK (impact >= 1 AND impact <= 4);
ALTER TABLE ONLY "public"."project_risks" ADD CONSTRAINT "project_risks_probability_check" CHECK (probability >= 1 AND probability <= 4);
ALTER TABLE ONLY "public"."project_risks" ADD CONSTRAINT "project_risks_residual_impact_check" CHECK (residual_impact >= 1 AND residual_impact <= 4);
ALTER TABLE ONLY "public"."project_risks" ADD CONSTRAINT "project_risks_residual_probability_check" CHECK (residual_probability >= 1 AND residual_probability <= 4);
ALTER TABLE ONLY "public"."project_risks" ADD CONSTRAINT "project_risks_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_risks" ADD CONSTRAINT "project_risks_organization_id_project_id_code_key" UNIQUE (organization_id, project_id, code);
ALTER TABLE ONLY "public"."project_satisfaction_surveys" ADD CONSTRAINT "project_satisfaction_integer_scores_check" CHECK ((customer_listening_score IS NULL OR customer_listening_score = round(customer_listening_score)) AND (planning_score IS NULL OR planning_score = round(planning_score)) AND (technical_skills_score IS NULL OR technical_skills_score = round(technical_skills_score)) AND (monitoring_score IS NULL OR monitoring_score = round(monitoring_score)) AND (risk_management_score IS NULL OR risk_management_score = round(risk_management_score)));
ALTER TABLE ONLY "public"."project_satisfaction_surveys" ADD CONSTRAINT "project_satisfaction_surveys_customer_listening_score_check" CHECK (customer_listening_score >= 0::numeric AND customer_listening_score <= 5::numeric);
ALTER TABLE ONLY "public"."project_satisfaction_surveys" ADD CONSTRAINT "project_satisfaction_surveys_monitoring_score_check" CHECK (monitoring_score >= 0::numeric AND monitoring_score <= 5::numeric);
ALTER TABLE ONLY "public"."project_satisfaction_surveys" ADD CONSTRAINT "project_satisfaction_surveys_planning_score_check" CHECK (planning_score >= 0::numeric AND planning_score <= 5::numeric);
ALTER TABLE ONLY "public"."project_satisfaction_surveys" ADD CONSTRAINT "project_satisfaction_surveys_risk_management_score_check" CHECK (risk_management_score >= 0::numeric AND risk_management_score <= 5::numeric);
ALTER TABLE ONLY "public"."project_satisfaction_surveys" ADD CONSTRAINT "project_satisfaction_surveys_technical_skills_score_check" CHECK (technical_skills_score >= 0::numeric AND technical_skills_score <= 5::numeric);
ALTER TABLE ONLY "public"."project_satisfaction_surveys" ADD CONSTRAINT "project_satisfaction_surveys_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_satisfaction_surveys" ADD CONSTRAINT "project_satisfaction_surveys_organization_id_project_id_sur_key" UNIQUE (organization_id, project_id, survey_month);
ALTER TABLE ONLY "public"."project_skill_requirements" ADD CONSTRAINT "project_skill_requirements_minimum_people_check" CHECK (minimum_people >= 0);
ALTER TABLE ONLY "public"."project_skill_requirements" ADD CONSTRAINT "project_skill_requirements_required_level_check" CHECK (required_level >= 0 AND required_level <= 4);
ALTER TABLE ONLY "public"."project_skill_requirements" ADD CONSTRAINT "project_skill_requirements_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_staffing_assignments" ADD CONSTRAINT "project_staffing_assignments_allocation_percent_check" CHECK (allocation_percent >= 0::numeric AND allocation_percent <= 2::numeric);
ALTER TABLE ONLY "public"."project_staffing_assignments" ADD CONSTRAINT "project_staffing_assignments_assignment_status_check" CHECK (assignment_status = ANY (ARRAY['draft'::text, 'proposed'::text, 'planned'::text, 'confirmed'::text, 'active'::text, 'completed'::text, 'cancelled'::text, 'archived'::text]));
ALTER TABLE ONLY "public"."project_staffing_assignments" ADD CONSTRAINT "project_staffing_assignments_check" CHECK (end_date >= start_date);
ALTER TABLE ONLY "public"."project_staffing_assignments" ADD CONSTRAINT "project_staffing_assignments_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_staffing_audit_events" ADD CONSTRAINT "project_staffing_audit_events_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_staffing_need_skills" ADD CONSTRAINT "project_staffing_need_skills_importance_check" CHECK (importance = ANY (ARRAY['required'::text, 'important'::text, 'nice_to_have'::text]));
ALTER TABLE ONLY "public"."project_staffing_need_skills" ADD CONSTRAINT "project_staffing_need_skills_required_level_check" CHECK (required_level >= 1 AND required_level <= 5);
ALTER TABLE ONLY "public"."project_staffing_need_skills" ADD CONSTRAINT "project_staffing_need_skills_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_staffing_need_skills" ADD CONSTRAINT "project_staffing_need_skills_organization_id_staffing_need__key" UNIQUE (organization_id, staffing_need_id, skill_id);
ALTER TABLE ONLY "public"."project_staffing_needs" ADD CONSTRAINT "project_staffing_needs_check" CHECK (end_date >= start_date);
ALTER TABLE ONLY "public"."project_staffing_needs" ADD CONSTRAINT "project_staffing_needs_priority_check" CHECK (priority = ANY (ARRAY['low'::text, 'normal'::text, 'high'::text, 'critical'::text]));
ALTER TABLE ONLY "public"."project_staffing_needs" ADD CONSTRAINT "project_staffing_needs_seniority_level_check" CHECK (seniority_level = ANY (ARRAY['junior'::text, 'confirmed'::text, 'senior'::text, 'lead'::text, 'expert'::text]));
ALTER TABLE ONLY "public"."project_staffing_needs" ADD CONSTRAINT "project_staffing_needs_staffing_status_check" CHECK (staffing_status = ANY (ARRAY['draft'::text, 'open'::text, 'partially_staffed'::text, 'staffed'::text, 'cancelled'::text, 'closed'::text]));
ALTER TABLE ONLY "public"."project_staffing_needs" ADD CONSTRAINT "project_staffing_needs_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_staffing_needs" ADD CONSTRAINT "project_staffing_needs_organization_id_project_id_code_key" UNIQUE (organization_id, project_id, code);
ALTER TABLE ONLY "public"."project_task_assignments" ADD CONSTRAINT "project_task_assignments_allocation_percent_check" CHECK (allocation_percent >= 0::numeric AND allocation_percent <= 2::numeric);
ALTER TABLE ONLY "public"."project_task_assignments" ADD CONSTRAINT "project_task_assignments_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_task_assignments" ADD CONSTRAINT "project_task_assignments_organization_id_task_id_resource_n_key" UNIQUE (organization_id, task_id, resource_name);
ALTER TABLE ONLY "public"."project_tasks" ADD CONSTRAINT "project_tasks_priority_check" CHECK (priority = ANY (ARRAY['low'::text, 'normal'::text, 'high'::text, 'critical'::text]));
ALTER TABLE ONLY "public"."project_tasks" ADD CONSTRAINT "project_tasks_status_check" CHECK (status = ANY (ARRAY['draft'::text, 'open'::text, 'todo'::text, 'planned'::text, 'active'::text, 'in_progress'::text, 'pending'::text, 'on_hold'::text, 'blocked'::text, 'review'::text, 'done'::text, 'completed'::text, 'closed'::text, 'cancelled'::text, 'archived'::text]));
ALTER TABLE ONLY "public"."project_tasks" ADD CONSTRAINT "project_tasks_task_type_check" CHECK (task_type = ANY (ARRAY['delivery'::text, 'analysis'::text, 'design'::text, 'build'::text, 'test'::text, 'run'::text, 'support'::text, 'management'::text, 'quality'::text, 'other'::text]));
ALTER TABLE ONLY "public"."project_tasks" ADD CONSTRAINT "project_tasks_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_tasks" ADD CONSTRAINT "project_tasks_organization_id_project_id_code_key" UNIQUE (organization_id, project_id, code);
ALTER TABLE ONLY "public"."project_time_entries" ADD CONSTRAINT "project_time_entries_hours_check" CHECK (hours >= 0::numeric AND hours <= 24::numeric);
ALTER TABLE ONLY "public"."project_time_entries" ADD CONSTRAINT "project_time_entries_status_check" CHECK (status = ANY (ARRAY['draft'::text, 'submitted'::text, 'manager_approved'::text, 'hr_approved'::text, 'rejected'::text, 'cancelled'::text]));
ALTER TABLE ONLY "public"."project_time_entries" ADD CONSTRAINT "project_time_entries_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_work_packages" ADD CONSTRAINT "project_work_packages_status_check" CHECK (status = ANY (ARRAY['planned'::text, 'active'::text, 'on_hold'::text, 'completed'::text, 'cancelled'::text, 'archived'::text]));
ALTER TABLE ONLY "public"."project_work_packages" ADD CONSTRAINT "project_work_packages_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."project_work_packages" ADD CONSTRAINT "project_work_packages_organization_id_project_id_code_key" UNIQUE (organization_id, project_id, code);
ALTER TABLE ONLY "public"."projects" ADD CONSTRAINT "projects_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."prospects" ADD CONSTRAINT "prospects_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "public"."prospects" ADD CONSTRAINT "prospects_opp_number_key" UNIQUE (opp_number);
ALTER TABLE ONLY "public"."tasks" ADD CONSTRAINT "tasks_pkey" PRIMARY KEY (id);

-- Unique indexes required by composite foreign keys.
CREATE UNIQUE INDEX hr_absence_entitlement_rules_unique_contract_type ON public.hr_absence_entitlement_rules USING btree (organization_id, contract_type_id, absence_type_id) WHERE (contract_type_id IS NOT NULL);
CREATE UNIQUE INDEX hr_absence_entitlement_rules_unique_default ON public.hr_absence_entitlement_rules USING btree (organization_id, absence_type_id) WHERE (contract_type_id IS NULL);
CREATE UNIQUE INDEX hr_employee_contracts_one_primary_active_idx ON public.hr_employee_contracts USING btree (employee_id) WHERE ((is_primary = true) AND (is_active = true) AND (status <> ALL (ARRAY['ended'::text, 'cancelled'::text, 'archived'::text])));
CREATE UNIQUE INDEX uq_hr_onboarding_active_employee ON public.hr_onboarding_plans USING btree (organization_id, employee_id) WHERE (archived_at IS NULL);
CREATE UNIQUE INDEX ux_hr_review_items_active_employee_year ON public.hr_review_items USING btree (organization_id, employee_id, review_year) WHERE (archived_at IS NULL);
CREATE UNIQUE INDEX hr_skill_catalog_org_code_uq ON public.hr_skill_catalog USING btree (organization_id, code) WHERE (code IS NOT NULL);
CREATE UNIQUE INDEX uq_hr_time_activity_active_employee_project_day ON public.hr_time_activity_entries USING btree (organization_id, employee_id, COALESCE(project_number, 'NON-RENSEIGNE'::text), activity_date) WHERE (archived_at IS NULL);
CREATE UNIQUE INDEX pilotage_objectives_organization_id_id_key ON public.pilotage_objectives USING btree (organization_id, id);
CREATE UNIQUE INDEX platform_access_grants_email_uq ON public.platform_access_grants USING btree (organization_id, module_key, lower(external_email)) WHERE ((external_email IS NOT NULL) AND (archived_at IS NULL));
CREATE UNIQUE INDEX platform_access_grants_employee_uq ON public.platform_access_grants USING btree (organization_id, module_key, employee_id) WHERE ((employee_id IS NOT NULL) AND (archived_at IS NULL));
CREATE UNIQUE INDEX platform_access_grants_user_uq ON public.platform_access_grants USING btree (organization_id, module_key, user_id) WHERE ((user_id IS NOT NULL) AND (archived_at IS NULL));
CREATE UNIQUE INDEX project_access_grants_email_uq ON public.project_access_grants USING btree (organization_id, project_id, lower(external_email)) WHERE (external_email IS NOT NULL);
CREATE UNIQUE INDEX project_access_grants_employee_uq ON public.project_access_grants USING btree (organization_id, project_id, employee_id) WHERE (employee_id IS NOT NULL);
CREATE UNIQUE INDEX project_access_grants_user_uq ON public.project_access_grants USING btree (organization_id, project_id, user_id) WHERE (user_id IS NOT NULL);
CREATE UNIQUE INDEX project_actions_org_code_uq ON public.project_actions USING btree (organization_id, code);
CREATE UNIQUE INDEX project_commerce_links_source_uq ON public.project_commerce_links USING btree (organization_id, project_id, source_entity_type, COALESCE(source_reference, (source_entity_id)::text, ''::text));
CREATE UNIQUE INDEX project_projects_org_opportunity_uq ON public.project_projects USING btree (organization_id, opportunity_number) WHERE ((opportunity_number IS NOT NULL) AND (archived_at IS NULL));
CREATE UNIQUE INDEX project_skill_requirements_scope_uq ON public.project_skill_requirements USING btree (organization_id, project_id, COALESCE(task_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(skill_name));

-- Foreign keys.
ALTER TABLE ONLY "public"."audit_logs" ADD CONSTRAINT "audit_logs_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."clients" ADD CONSTRAINT "clients_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id);
ALTER TABLE ONLY "public"."commande_lignes" ADD CONSTRAINT "commande_lignes_commande_id_fkey" FOREIGN KEY (commande_id) REFERENCES commandes(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."commande_revues" ADD CONSTRAINT "commande_revues_commande_id_fkey" FOREIGN KEY (commande_id) REFERENCES commandes(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."commandes" ADD CONSTRAINT "commandes_client_id_fkey" FOREIGN KEY (client_id) REFERENCES clients(id);
ALTER TABLE ONLY "public"."commandes" ADD CONSTRAINT "commandes_fournisseur_id_fkey" FOREIGN KEY (fournisseur_id) REFERENCES fournisseurs(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."commandes" ADD CONSTRAINT "commandes_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."commandes" ADD CONSTRAINT "commandes_projet_id_fkey" FOREIGN KEY (projet_id) REFERENCES projects(id);
ALTER TABLE ONLY "public"."commandes" ADD CONSTRAINT "commandes_prospect_id_fkey" FOREIGN KEY (prospect_id) REFERENCES prospects(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."finance_expense_items" ADD CONSTRAINT "finance_expense_items_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."finance_expense_items" ADD CONSTRAINT "finance_expense_items_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."finance_expense_items" ADD CONSTRAINT "finance_expense_items_report_id_fkey" FOREIGN KEY (report_id) REFERENCES finance_expense_reports(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."finance_expense_reports" ADD CONSTRAINT "finance_expense_reports_employee_id_fkey" FOREIGN KEY (employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."finance_expense_reports" ADD CONSTRAINT "finance_expense_reports_finance_approved_by_fkey" FOREIGN KEY (finance_approved_by) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."finance_expense_reports" ADD CONSTRAINT "finance_expense_reports_manager_approved_by_fkey" FOREIGN KEY (manager_approved_by) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."finance_expense_reports" ADD CONSTRAINT "finance_expense_reports_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."finance_expense_reports" ADD CONSTRAINT "finance_expense_reports_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."fournisseurs" ADD CONSTRAINT "fournisseurs_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_absence_approvals" ADD CONSTRAINT "hr_absence_approvals_actor_employee_id_fkey" FOREIGN KEY (actor_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_absence_approvals" ADD CONSTRAINT "hr_absence_approvals_actor_user_id_fkey" FOREIGN KEY (actor_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_absence_approvals" ADD CONSTRAINT "hr_absence_approvals_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_absence_approvals" ADD CONSTRAINT "hr_absence_approvals_request_id_fkey" FOREIGN KEY (request_id) REFERENCES hr_absence_requests(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_absence_balances" ADD CONSTRAINT "hr_absence_balances_absence_type_id_fkey" FOREIGN KEY (absence_type_id) REFERENCES hr_absence_types(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "public"."hr_absence_balances" ADD CONSTRAINT "hr_absence_balances_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_absence_balances" ADD CONSTRAINT "hr_absence_balances_employee_id_fkey" FOREIGN KEY (employee_id) REFERENCES hr_employees(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_absence_balances" ADD CONSTRAINT "hr_absence_balances_entitlement_rule_id_fkey" FOREIGN KEY (entitlement_rule_id) REFERENCES hr_absence_entitlement_rules(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_absence_balances" ADD CONSTRAINT "hr_absence_balances_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_absence_balances" ADD CONSTRAINT "hr_absence_balances_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_absence_entitlement_rules" ADD CONSTRAINT "hr_absence_entitlement_rules_absence_type_id_fkey" FOREIGN KEY (absence_type_id) REFERENCES hr_absence_types(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_absence_entitlement_rules" ADD CONSTRAINT "hr_absence_entitlement_rules_contract_type_id_fkey" FOREIGN KEY (contract_type_id) REFERENCES hr_contract_types(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_absence_entitlement_rules" ADD CONSTRAINT "hr_absence_entitlement_rules_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_absence_entitlement_rules" ADD CONSTRAINT "hr_absence_entitlement_rules_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_absence_entitlement_rules" ADD CONSTRAINT "hr_absence_entitlement_rules_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_absence_requests" ADD CONSTRAINT "hr_absence_requests_absence_type_id_fkey" FOREIGN KEY (absence_type_id) REFERENCES hr_absence_types(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "public"."hr_absence_requests" ADD CONSTRAINT "hr_absence_requests_archived_by_fkey" FOREIGN KEY (archived_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_absence_requests" ADD CONSTRAINT "hr_absence_requests_balance_id_fkey" FOREIGN KEY (balance_id) REFERENCES hr_absence_balances(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_absence_requests" ADD CONSTRAINT "hr_absence_requests_contract_type_id_fkey" FOREIGN KEY (contract_type_id) REFERENCES hr_contract_types(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_absence_requests" ADD CONSTRAINT "hr_absence_requests_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_absence_requests" ADD CONSTRAINT "hr_absence_requests_employee_id_fkey" FOREIGN KEY (employee_id) REFERENCES hr_employees(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_absence_requests" ADD CONSTRAINT "hr_absence_requests_holiday_calendar_id_fkey" FOREIGN KEY (holiday_calendar_id) REFERENCES hr_holiday_calendars(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_absence_requests" ADD CONSTRAINT "hr_absence_requests_hr_reviewed_by_fkey" FOREIGN KEY (hr_reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_absence_requests" ADD CONSTRAINT "hr_absence_requests_manager_employee_id_fkey" FOREIGN KEY (manager_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_absence_requests" ADD CONSTRAINT "hr_absence_requests_manager_reviewed_by_fkey" FOREIGN KEY (manager_reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_absence_requests" ADD CONSTRAINT "hr_absence_requests_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_absence_requests" ADD CONSTRAINT "hr_absence_requests_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_absence_requests" ADD CONSTRAINT "hr_absence_requests_work_schedule_id_fkey" FOREIGN KEY (work_schedule_id) REFERENCES hr_work_schedules(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_absence_types" ADD CONSTRAINT "hr_absence_types_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_absence_types" ADD CONSTRAINT "hr_absence_types_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_absence_types" ADD CONSTRAINT "hr_absence_types_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_audit_logs" ADD CONSTRAINT "hr_audit_logs_employee_id_fkey" FOREIGN KEY (employee_id) REFERENCES hr_employees(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_audit_logs" ADD CONSTRAINT "hr_audit_logs_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_audit_logs" ADD CONSTRAINT "hr_audit_logs_performed_by_fkey" FOREIGN KEY (performed_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_contract_types" ADD CONSTRAINT "hr_contract_types_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_contract_types" ADD CONSTRAINT "hr_contract_types_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_contract_types" ADD CONSTRAINT "hr_contract_types_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_departments" ADD CONSTRAINT "hr_departments_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_departments" ADD CONSTRAINT "hr_departments_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_departments" ADD CONSTRAINT "hr_departments_parent_department_id_fkey" FOREIGN KEY (parent_department_id) REFERENCES hr_departments(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_departments" ADD CONSTRAINT "hr_departments_site_id_fkey" FOREIGN KEY (site_id) REFERENCES hr_sites(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_departments" ADD CONSTRAINT "hr_departments_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_contract_type_id_fkey" FOREIGN KEY (contract_type_id) REFERENCES hr_contract_types(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_employee_id_fkey" FOREIGN KEY (employee_id) REFERENCES hr_employees(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_employer_charge_profile_id_fkey" FOREIGN KEY (employer_charge_profile_id) REFERENCES hr_employer_charge_profiles(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_work_schedule_id_fkey" FOREIGN KEY (work_schedule_id) REFERENCES hr_work_schedules(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "public"."hr_employee_sequences" ADD CONSTRAINT "hr_employee_sequences_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_employee_skills" ADD CONSTRAINT "hr_employee_skills_employee_id_fkey" FOREIGN KEY (employee_id) REFERENCES hr_employees(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_employee_skills" ADD CONSTRAINT "hr_employee_skills_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_employee_skills" ADD CONSTRAINT "hr_employee_skills_skill_id_fkey" FOREIGN KEY (skill_id) REFERENCES hr_skills(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_employee_skills" ADD CONSTRAINT "hr_employee_skills_validated_by_employee_id_fkey" FOREIGN KEY (validated_by_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_employees" ADD CONSTRAINT "hr_employees_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_employees" ADD CONSTRAINT "hr_employees_department_id_fkey" FOREIGN KEY (department_id) REFERENCES hr_departments(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_employees" ADD CONSTRAINT "hr_employees_function_id_fkey" FOREIGN KEY (function_id) REFERENCES hr_functions(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_employees" ADD CONSTRAINT "hr_employees_job_id_fkey" FOREIGN KEY (job_id) REFERENCES hr_jobs(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_employees" ADD CONSTRAINT "hr_employees_manager_employee_id_fkey" FOREIGN KEY (manager_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_employees" ADD CONSTRAINT "hr_employees_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_employees" ADD CONSTRAINT "hr_employees_site_id_fkey" FOREIGN KEY (site_id) REFERENCES hr_sites(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_employees" ADD CONSTRAINT "hr_employees_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_employees" ADD CONSTRAINT "hr_employees_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_employer_charge_profiles" ADD CONSTRAINT "hr_employer_charge_profiles_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_employer_charge_profiles" ADD CONSTRAINT "hr_employer_charge_profiles_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_employer_charge_profiles" ADD CONSTRAINT "hr_employer_charge_profiles_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_functions" ADD CONSTRAINT "hr_functions_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_functions" ADD CONSTRAINT "hr_functions_job_id_fkey" FOREIGN KEY (job_id) REFERENCES hr_jobs(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_functions" ADD CONSTRAINT "hr_functions_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_functions" ADD CONSTRAINT "hr_functions_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_holiday_calendars" ADD CONSTRAINT "hr_holiday_calendars_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_holiday_calendars" ADD CONSTRAINT "hr_holiday_calendars_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_holiday_calendars" ADD CONSTRAINT "hr_holiday_calendars_site_id_fkey" FOREIGN KEY (site_id) REFERENCES hr_sites(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_holiday_calendars" ADD CONSTRAINT "hr_holiday_calendars_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_holidays" ADD CONSTRAINT "hr_holidays_calendar_id_fkey" FOREIGN KEY (calendar_id) REFERENCES hr_holiday_calendars(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_holidays" ADD CONSTRAINT "hr_holidays_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_holidays" ADD CONSTRAINT "hr_holidays_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_holidays" ADD CONSTRAINT "hr_holidays_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_job_families" ADD CONSTRAINT "hr_job_families_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_job_families" ADD CONSTRAINT "hr_job_families_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_job_families" ADD CONSTRAINT "hr_job_families_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_jobs" ADD CONSTRAINT "hr_jobs_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_jobs" ADD CONSTRAINT "hr_jobs_job_family_id_fkey" FOREIGN KEY (job_family_id) REFERENCES hr_job_families(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_jobs" ADD CONSTRAINT "hr_jobs_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_jobs" ADD CONSTRAINT "hr_jobs_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_onboarding_plans" ADD CONSTRAINT "hr_onboarding_plans_employee_id_fkey" FOREIGN KEY (employee_id) REFERENCES hr_employees(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_onboarding_plans" ADD CONSTRAINT "hr_onboarding_plans_manager_employee_id_fkey" FOREIGN KEY (manager_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_onboarding_plans" ADD CONSTRAINT "hr_onboarding_plans_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_onboarding_plans" ADD CONSTRAINT "hr_onboarding_plans_recruiter_employee_id_fkey" FOREIGN KEY (recruiter_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_review_cycles" ADD CONSTRAINT "hr_review_cycles_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_review_items" ADD CONSTRAINT "hr_review_items_cycle_id_fkey" FOREIGN KEY (cycle_id) REFERENCES hr_review_cycles(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_review_items" ADD CONSTRAINT "hr_review_items_employee_id_fkey" FOREIGN KEY (employee_id) REFERENCES hr_employees(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_review_items" ADD CONSTRAINT "hr_review_items_manager_employee_id_fkey" FOREIGN KEY (manager_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_review_items" ADD CONSTRAINT "hr_review_items_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_settings" ADD CONSTRAINT "hr_settings_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_settings" ADD CONSTRAINT "hr_settings_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_settings" ADD CONSTRAINT "hr_settings_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_sites" ADD CONSTRAINT "hr_sites_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_sites" ADD CONSTRAINT "hr_sites_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_sites" ADD CONSTRAINT "hr_sites_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_skill_catalog" ADD CONSTRAINT "hr_skill_catalog_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_skill_domains" ADD CONSTRAINT "hr_skill_domains_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_skills" ADD CONSTRAINT "hr_skills_domain_id_fkey" FOREIGN KEY (domain_id) REFERENCES hr_skill_domains(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_skills" ADD CONSTRAINT "hr_skills_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_time_activity_entries" ADD CONSTRAINT "hr_time_activity_entries_employee_id_fkey" FOREIGN KEY (employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_time_activity_entries" ADD CONSTRAINT "hr_time_activity_entries_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_time_activity_entries" ADD CONSTRAINT "hr_time_activity_entries_project_id_fkey" FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_work_schedules" ADD CONSTRAINT "hr_work_schedules_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."hr_work_schedules" ADD CONSTRAINT "hr_work_schedules_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."hr_work_schedules" ADD CONSTRAINT "hr_work_schedules_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."offres" ADD CONSTRAINT "offres_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."offres" ADD CONSTRAINT "offres_prospect_id_fkey" FOREIGN KEY (prospect_id) REFERENCES prospects(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."offres_fiche_technique" ADD CONSTRAINT "offres_fiche_technique_offre_id_fkey" FOREIGN KEY (offre_id) REFERENCES offres(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."offres_gonogo" ADD CONSTRAINT "offres_gonogo_offre_id_fkey" FOREIGN KEY (offre_id) REFERENCES offres(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."organization_members" ADD CONSTRAINT "organization_members_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."organization_members" ADD CONSTRAINT "organization_members_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."organizations" ADD CONSTRAINT "organizations_owner_user_id_fkey" FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."pilotage_objective_measurements" ADD CONSTRAINT "pilotage_objective_measurements_objective_id_fkey" FOREIGN KEY (objective_id) REFERENCES pilotage_objectives(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."pilotage_objective_measurements" ADD CONSTRAINT "pilotage_objective_measurements_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."pilotage_objective_measurements" ADD CONSTRAINT "pilotage_objective_measurements_tenant_objective_fkey" FOREIGN KEY (organization_id, objective_id) REFERENCES pilotage_objectives(organization_id, id) ON DELETE CASCADE NOT VALID NOT VALID;
ALTER TABLE ONLY "public"."pilotage_objectives" ADD CONSTRAINT "pilotage_objectives_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."pilotage_objectives" ADD CONSTRAINT "pilotage_objectives_owner_employee_id_fkey" FOREIGN KEY (owner_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."pilotage_reports" ADD CONSTRAINT "pilotage_reports_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."pilotage_reports" ADD CONSTRAINT "pilotage_reports_owner_employee_id_fkey" FOREIGN KEY (owner_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."platform_access_grants" ADD CONSTRAINT "platform_access_grants_granted_by_fkey" FOREIGN KEY (granted_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."platform_access_grants" ADD CONSTRAINT "platform_access_grants_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."platform_access_grants" ADD CONSTRAINT "platform_access_grants_reviewed_by_fkey" FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."platform_access_grants" ADD CONSTRAINT "platform_access_grants_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."platform_ai_agents" ADD CONSTRAINT "platform_ai_agents_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."platform_document_catalog" ADD CONSTRAINT "platform_document_catalog_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."profiles" ADD CONSTRAINT "profiles_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."profiles" ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_access_grants" ADD CONSTRAINT "project_access_grants_granted_by_fkey" FOREIGN KEY (granted_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_access_grants" ADD CONSTRAINT "project_access_grants_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_access_grants" ADD CONSTRAINT "project_access_grants_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_access_grants" ADD CONSTRAINT "project_access_grants_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_actions" ADD CONSTRAINT "project_actions_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_actions" ADD CONSTRAINT "project_actions_owner_employee_id_fkey" FOREIGN KEY (owner_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_actions" ADD CONSTRAINT "project_actions_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_audit_events" ADD CONSTRAINT "project_audit_events_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_audit_events" ADD CONSTRAINT "project_audit_events_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_audit_questions" ADD CONSTRAINT "project_audit_questions_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_audit_questions" ADD CONSTRAINT "project_audit_questions_theme_id_fkey" FOREIGN KEY (theme_id) REFERENCES project_audit_themes(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_audit_responses" ADD CONSTRAINT "project_audit_responses_audit_id_fkey" FOREIGN KEY (audit_id) REFERENCES project_audits(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_audit_responses" ADD CONSTRAINT "project_audit_responses_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_audit_responses" ADD CONSTRAINT "project_audit_responses_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_audit_responses" ADD CONSTRAINT "project_audit_responses_question_id_fkey" FOREIGN KEY (question_id) REFERENCES project_audit_questions(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_audit_responses" ADD CONSTRAINT "project_audit_responses_theme_id_fkey" FOREIGN KEY (theme_id) REFERENCES project_audit_themes(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_audit_themes" ADD CONSTRAINT "project_audit_themes_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_audits" ADD CONSTRAINT "project_audits_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_audits" ADD CONSTRAINT "project_audits_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_audits" ADD CONSTRAINT "project_audits_responsible_employee_id_fkey" FOREIGN KEY (responsible_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_baselines" ADD CONSTRAINT "project_baselines_approved_by_employee_id_fkey" FOREIGN KEY (approved_by_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_baselines" ADD CONSTRAINT "project_baselines_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_baselines" ADD CONSTRAINT "project_baselines_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_clients" ADD CONSTRAINT "project_clients_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_commerce_links" ADD CONSTRAINT "project_commerce_links_client_id_fkey" FOREIGN KEY (client_id) REFERENCES project_clients(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_commerce_links" ADD CONSTRAINT "project_commerce_links_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_commerce_links" ADD CONSTRAINT "project_commerce_links_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_deliverables" ADD CONSTRAINT "project_deliverables_approver_employee_id_fkey" FOREIGN KEY (approver_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_deliverables" ADD CONSTRAINT "project_deliverables_milestone_id_fkey" FOREIGN KEY (milestone_id) REFERENCES project_milestones(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_deliverables" ADD CONSTRAINT "project_deliverables_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_deliverables" ADD CONSTRAINT "project_deliverables_owner_employee_id_fkey" FOREIGN KEY (owner_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_deliverables" ADD CONSTRAINT "project_deliverables_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_deliverables" ADD CONSTRAINT "project_deliverables_task_id_fkey" FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_dependencies" ADD CONSTRAINT "project_dependencies_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_dependencies" ADD CONSTRAINT "project_dependencies_predecessor_task_id_fkey" FOREIGN KEY (predecessor_task_id) REFERENCES project_tasks(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_dependencies" ADD CONSTRAINT "project_dependencies_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_dependencies" ADD CONSTRAINT "project_dependencies_successor_task_id_fkey" FOREIGN KEY (successor_task_id) REFERENCES project_tasks(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_financial_periods" ADD CONSTRAINT "project_financial_periods_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_financial_periods" ADD CONSTRAINT "project_financial_periods_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_health_snapshots" ADD CONSTRAINT "project_health_snapshots_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_health_snapshots" ADD CONSTRAINT "project_health_snapshots_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_milestones" ADD CONSTRAINT "project_milestones_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_milestones" ADD CONSTRAINT "project_milestones_owner_employee_id_fkey" FOREIGN KEY (owner_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_milestones" ADD CONSTRAINT "project_milestones_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_nonconformities" ADD CONSTRAINT "project_nonconformities_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_nonconformities" ADD CONSTRAINT "project_nonconformities_owner_employee_id_fkey" FOREIGN KEY (owner_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_nonconformities" ADD CONSTRAINT "project_nonconformities_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_number_sequences" ADD CONSTRAINT "project_number_sequences_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_portfolios" ADD CONSTRAINT "project_portfolios_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_portfolios" ADD CONSTRAINT "project_portfolios_owner_employee_id_fkey" FOREIGN KEY (owner_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_programs" ADD CONSTRAINT "project_programs_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_programs" ADD CONSTRAINT "project_programs_portfolio_id_fkey" FOREIGN KEY (portfolio_id) REFERENCES project_portfolios(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_programs" ADD CONSTRAINT "project_programs_program_manager_employee_id_fkey" FOREIGN KEY (program_manager_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_programs" ADD CONSTRAINT "project_programs_sponsor_employee_id_fkey" FOREIGN KEY (sponsor_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_projects" ADD CONSTRAINT "project_projects_client_id_fkey" FOREIGN KEY (client_id) REFERENCES project_clients(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_projects" ADD CONSTRAINT "project_projects_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_projects" ADD CONSTRAINT "project_projects_portfolio_id_fkey" FOREIGN KEY (portfolio_id) REFERENCES project_portfolios(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_projects" ADD CONSTRAINT "project_projects_program_id_fkey" FOREIGN KEY (program_id) REFERENCES project_programs(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_projects" ADD CONSTRAINT "project_projects_project_manager_employee_id_fkey" FOREIGN KEY (project_manager_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_projects" ADD CONSTRAINT "project_projects_sponsor_employee_id_fkey" FOREIGN KEY (sponsor_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_risks" ADD CONSTRAINT "project_risks_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_risks" ADD CONSTRAINT "project_risks_owner_employee_id_fkey" FOREIGN KEY (owner_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_risks" ADD CONSTRAINT "project_risks_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_risks" ADD CONSTRAINT "project_risks_task_id_fkey" FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_satisfaction_surveys" ADD CONSTRAINT "project_satisfaction_surveys_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_satisfaction_surveys" ADD CONSTRAINT "project_satisfaction_surveys_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_skill_requirements" ADD CONSTRAINT "project_skill_requirements_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_skill_requirements" ADD CONSTRAINT "project_skill_requirements_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_skill_requirements" ADD CONSTRAINT "project_skill_requirements_staffing_need_id_fkey" FOREIGN KEY (staffing_need_id) REFERENCES project_staffing_needs(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_skill_requirements" ADD CONSTRAINT "project_skill_requirements_task_id_fkey" FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_staffing_assignments" ADD CONSTRAINT "project_staffing_assignments_approved_by_employee_id_fkey" FOREIGN KEY (approved_by_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_staffing_assignments" ADD CONSTRAINT "project_staffing_assignments_employee_id_fkey" FOREIGN KEY (employee_id) REFERENCES hr_employees(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_staffing_assignments" ADD CONSTRAINT "project_staffing_assignments_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_staffing_assignments" ADD CONSTRAINT "project_staffing_assignments_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_staffing_assignments" ADD CONSTRAINT "project_staffing_assignments_proposed_by_employee_id_fkey" FOREIGN KEY (proposed_by_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_staffing_assignments" ADD CONSTRAINT "project_staffing_assignments_staffing_need_id_fkey" FOREIGN KEY (staffing_need_id) REFERENCES project_staffing_needs(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_staffing_assignments" ADD CONSTRAINT "project_staffing_assignments_task_id_fkey" FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_staffing_assignments" ADD CONSTRAINT "project_staffing_assignments_work_package_id_fkey" FOREIGN KEY (work_package_id) REFERENCES project_work_packages(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_staffing_audit_events" ADD CONSTRAINT "project_staffing_audit_events_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_staffing_need_skills" ADD CONSTRAINT "project_staffing_need_skills_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_staffing_need_skills" ADD CONSTRAINT "project_staffing_need_skills_skill_id_fkey" FOREIGN KEY (skill_id) REFERENCES hr_skills(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_staffing_need_skills" ADD CONSTRAINT "project_staffing_need_skills_staffing_need_id_fkey" FOREIGN KEY (staffing_need_id) REFERENCES project_staffing_needs(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_staffing_needs" ADD CONSTRAINT "project_staffing_needs_approved_by_employee_id_fkey" FOREIGN KEY (approved_by_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_staffing_needs" ADD CONSTRAINT "project_staffing_needs_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_staffing_needs" ADD CONSTRAINT "project_staffing_needs_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_staffing_needs" ADD CONSTRAINT "project_staffing_needs_requested_by_employee_id_fkey" FOREIGN KEY (requested_by_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_staffing_needs" ADD CONSTRAINT "project_staffing_needs_requested_function_id_fkey" FOREIGN KEY (requested_function_id) REFERENCES hr_functions(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_staffing_needs" ADD CONSTRAINT "project_staffing_needs_requested_job_id_fkey" FOREIGN KEY (requested_job_id) REFERENCES hr_jobs(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_staffing_needs" ADD CONSTRAINT "project_staffing_needs_task_id_fkey" FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_staffing_needs" ADD CONSTRAINT "project_staffing_needs_work_package_id_fkey" FOREIGN KEY (work_package_id) REFERENCES project_work_packages(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_task_assignments" ADD CONSTRAINT "project_task_assignments_employee_id_fkey" FOREIGN KEY (employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_task_assignments" ADD CONSTRAINT "project_task_assignments_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_task_assignments" ADD CONSTRAINT "project_task_assignments_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_task_assignments" ADD CONSTRAINT "project_task_assignments_task_id_fkey" FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_tasks" ADD CONSTRAINT "project_tasks_assignee_employee_id_fkey" FOREIGN KEY (assignee_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_tasks" ADD CONSTRAINT "project_tasks_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_tasks" ADD CONSTRAINT "project_tasks_parent_task_id_fkey" FOREIGN KEY (parent_task_id) REFERENCES project_tasks(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_tasks" ADD CONSTRAINT "project_tasks_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_tasks" ADD CONSTRAINT "project_tasks_reviewer_employee_id_fkey" FOREIGN KEY (reviewer_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_tasks" ADD CONSTRAINT "project_tasks_work_package_id_fkey" FOREIGN KEY (work_package_id) REFERENCES project_work_packages(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_time_entries" ADD CONSTRAINT "project_time_entries_assignment_id_fkey" FOREIGN KEY (assignment_id) REFERENCES project_staffing_assignments(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_time_entries" ADD CONSTRAINT "project_time_entries_employee_id_fkey" FOREIGN KEY (employee_id) REFERENCES hr_employees(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_time_entries" ADD CONSTRAINT "project_time_entries_hr_approved_by_employee_id_fkey" FOREIGN KEY (hr_approved_by_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_time_entries" ADD CONSTRAINT "project_time_entries_manager_approved_by_employee_id_fkey" FOREIGN KEY (manager_approved_by_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_time_entries" ADD CONSTRAINT "project_time_entries_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_time_entries" ADD CONSTRAINT "project_time_entries_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_time_entries" ADD CONSTRAINT "project_time_entries_task_id_fkey" FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_time_entries" ADD CONSTRAINT "project_time_entries_work_package_id_fkey" FOREIGN KEY (work_package_id) REFERENCES project_work_packages(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_work_packages" ADD CONSTRAINT "project_work_packages_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_work_packages" ADD CONSTRAINT "project_work_packages_owner_employee_id_fkey" FOREIGN KEY (owner_employee_id) REFERENCES hr_employees(id) ON DELETE SET NULL;
ALTER TABLE ONLY "public"."project_work_packages" ADD CONSTRAINT "project_work_packages_parent_work_package_id_fkey" FOREIGN KEY (parent_work_package_id) REFERENCES project_work_packages(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."project_work_packages" ADD CONSTRAINT "project_work_packages_project_id_fkey" FOREIGN KEY (project_id) REFERENCES project_projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."projects" ADD CONSTRAINT "projects_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."projects" ADD CONSTRAINT "projects_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."prospects" ADD CONSTRAINT "prospects_client_id_fkey" FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."prospects" ADD CONSTRAINT "prospects_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."tasks" ADD CONSTRAINT "tasks_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."tasks" ADD CONSTRAINT "tasks_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE ONLY "public"."tasks" ADD CONSTRAINT "tasks_project_id_fkey" FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;

-- Remaining non-constraint indexes.
CREATE INDEX finance_expense_items_report_idx ON public.finance_expense_items USING btree (report_id, expense_date) WHERE (archived_at IS NULL);
CREATE INDEX finance_expense_reports_org_month_idx ON public.finance_expense_reports USING btree (organization_id, expense_month DESC, status) WHERE (archived_at IS NULL);
CREATE INDEX hr_absence_approvals_organization_idx ON public.hr_absence_approvals USING btree (organization_id);
CREATE INDEX hr_absence_approvals_request_idx ON public.hr_absence_approvals USING btree (request_id, created_at);
CREATE INDEX hr_absence_balances_employee_idx ON public.hr_absence_balances USING btree (organization_id, employee_id);
CREATE INDEX hr_absence_balances_organization_idx ON public.hr_absence_balances USING btree (organization_id);
CREATE INDEX hr_absence_balances_period_idx ON public.hr_absence_balances USING btree (organization_id, period_start, period_end);
CREATE INDEX hr_absence_entitlement_rules_organization_idx ON public.hr_absence_entitlement_rules USING btree (organization_id);
CREATE INDEX hr_absence_requests_archived_idx ON public.hr_absence_requests USING btree (organization_id, is_archived);
CREATE INDEX hr_absence_requests_dates_idx ON public.hr_absence_requests USING btree (organization_id, start_date, end_date);
CREATE INDEX hr_absence_requests_employee_idx ON public.hr_absence_requests USING btree (organization_id, employee_id);
CREATE INDEX hr_absence_requests_manager_idx ON public.hr_absence_requests USING btree (organization_id, manager_employee_id, status);
CREATE INDEX hr_absence_requests_organization_idx ON public.hr_absence_requests USING btree (organization_id);
CREATE INDEX hr_absence_requests_status_idx ON public.hr_absence_requests USING btree (organization_id, status);
CREATE INDEX hr_absence_types_organization_idx ON public.hr_absence_types USING btree (organization_id);
CREATE INDEX hr_audit_logs_employee_idx ON public.hr_audit_logs USING btree (employee_id, performed_at DESC);
CREATE INDEX hr_audit_logs_entity_idx ON public.hr_audit_logs USING btree (entity_type, entity_id, performed_at DESC);
CREATE INDEX hr_audit_logs_organization_idx ON public.hr_audit_logs USING btree (organization_id, performed_at DESC);
CREATE INDEX hr_contract_types_organization_idx ON public.hr_contract_types USING btree (organization_id);
CREATE INDEX hr_departments_organization_idx ON public.hr_departments USING btree (organization_id);
CREATE INDEX hr_departments_parent_idx ON public.hr_departments USING btree (parent_department_id);
CREATE INDEX hr_departments_site_idx ON public.hr_departments USING btree (site_id);
CREATE INDEX hr_employee_contracts_charge_profile_idx ON public.hr_employee_contracts USING btree (employer_charge_profile_id);
CREATE INDEX hr_employee_contracts_employee_idx ON public.hr_employee_contracts USING btree (employee_id);
CREATE INDEX hr_employee_contracts_organization_idx ON public.hr_employee_contracts USING btree (organization_id);
CREATE INDEX hr_employee_contracts_schedule_idx ON public.hr_employee_contracts USING btree (work_schedule_id);
CREATE INDEX hr_employee_contracts_status_idx ON public.hr_employee_contracts USING btree (organization_id, status, is_active);
CREATE INDEX hr_employee_contracts_type_idx ON public.hr_employee_contracts USING btree (contract_type_id);
CREATE INDEX hr_employee_skills_employee_idx ON public.hr_employee_skills USING btree (employee_id);
CREATE INDEX idx_hr_employee_skills_org_employee ON public.hr_employee_skills USING btree (organization_id, employee_id);
CREATE INDEX hr_employees_department_idx ON public.hr_employees USING btree (department_id);
CREATE INDEX hr_employees_function_idx ON public.hr_employees USING btree (function_id);
CREATE INDEX hr_employees_job_idx ON public.hr_employees USING btree (job_id);
CREATE INDEX hr_employees_manager_idx ON public.hr_employees USING btree (manager_employee_id);
CREATE INDEX hr_employees_name_idx ON public.hr_employees USING btree (organization_id, last_name, first_name);
CREATE INDEX hr_employees_organization_idx ON public.hr_employees USING btree (organization_id);
CREATE INDEX hr_employees_site_idx ON public.hr_employees USING btree (site_id);
CREATE INDEX hr_employees_status_idx ON public.hr_employees USING btree (organization_id, employment_status, is_active);
CREATE INDEX hr_employer_charge_profiles_organization_idx ON public.hr_employer_charge_profiles USING btree (organization_id);
CREATE INDEX hr_functions_job_idx ON public.hr_functions USING btree (job_id);
CREATE INDEX hr_functions_organization_idx ON public.hr_functions USING btree (organization_id);
CREATE INDEX hr_holiday_calendars_organization_idx ON public.hr_holiday_calendars USING btree (organization_id);
CREATE INDEX hr_holiday_calendars_site_idx ON public.hr_holiday_calendars USING btree (site_id);
CREATE INDEX hr_holidays_calendar_date_idx ON public.hr_holidays USING btree (calendar_id, holiday_date);
CREATE INDEX hr_holidays_organization_idx ON public.hr_holidays USING btree (organization_id);
CREATE INDEX hr_job_families_organization_idx ON public.hr_job_families USING btree (organization_id);
CREATE INDEX hr_jobs_family_idx ON public.hr_jobs USING btree (job_family_id);
CREATE INDEX hr_jobs_organization_idx ON public.hr_jobs USING btree (organization_id);
CREATE INDEX idx_hr_onboarding_plans_org_status ON public.hr_onboarding_plans USING btree (organization_id, status);
CREATE INDEX idx_hr_review_items_org_status ON public.hr_review_items USING btree (organization_id, status);
CREATE INDEX idx_hr_review_items_org_year_status ON public.hr_review_items USING btree (organization_id, review_year, status) WHERE (archived_at IS NULL);
CREATE INDEX hr_settings_organization_idx ON public.hr_settings USING btree (organization_id);
CREATE INDEX hr_sites_active_idx ON public.hr_sites USING btree (organization_id, is_active);
CREATE INDEX hr_sites_organization_idx ON public.hr_sites USING btree (organization_id);
CREATE INDEX hr_skill_catalog_chapter_idx ON public.hr_skill_catalog USING btree (organization_id, chapter_code, subchapter_code, code) WHERE (archived_at IS NULL);
CREATE INDEX hr_skills_org_type_idx ON public.hr_skills USING btree (organization_id, skill_type);
CREATE INDEX idx_hr_time_activity_entries_org_employee_date ON public.hr_time_activity_entries USING btree (organization_id, employee_id, activity_date);
CREATE INDEX hr_work_schedules_organization_idx ON public.hr_work_schedules USING btree (organization_id);
CREATE INDEX idx_offres_geomarketing ON public.offres USING btree (ville, pays);
CREATE INDEX idx_offres_org ON public.offres USING btree (organization_id);
CREATE INDEX idx_offres_prospect ON public.offres USING btree (prospect_id);
CREATE INDEX idx_organization_members_organization_id ON public.organization_members USING btree (organization_id);
CREATE INDEX idx_organization_members_user_id ON public.organization_members USING btree (user_id);
CREATE INDEX pilotage_objective_measurements_org_date_idx ON public.pilotage_objective_measurements USING btree (organization_id, measured_on, objective_id);
CREATE INDEX pilotage_objectives_org_status_idx ON public.pilotage_objectives USING btree (organization_id, status, target_date) WHERE (archived_at IS NULL);
CREATE INDEX pilotage_reports_org_period_idx ON public.pilotage_reports USING btree (organization_id, period_end DESC, status) WHERE (archived_at IS NULL);
CREATE INDEX platform_access_grants_org_idx ON public.platform_access_grants USING btree (organization_id, module_key, access_level) WHERE (archived_at IS NULL);
CREATE INDEX platform_ai_agents_org_idx ON public.platform_ai_agents USING btree (organization_id, domain, status) WHERE (archived_at IS NULL);
CREATE INDEX platform_document_catalog_org_idx ON public.platform_document_catalog USING btree (organization_id, module_key, phase, category) WHERE (archived_at IS NULL);
CREATE INDEX project_access_grants_project_idx ON public.project_access_grants USING btree (project_id, access_level) WHERE (archived_at IS NULL);
CREATE INDEX project_actions_project_status_idx ON public.project_actions USING btree (project_id, status, due_date);
CREATE INDEX project_actions_source_idx ON public.project_actions USING btree (organization_id, source_entity_type, source_entity_id) WHERE (archived_at IS NULL);
CREATE INDEX project_audit_org_date_idx ON public.project_audit_events USING btree (organization_id, created_at DESC);
CREATE INDEX project_audit_questions_theme_idx ON public.project_audit_questions USING btree (organization_id, theme_id, question_order);
CREATE INDEX project_audit_responses_audit_idx ON public.project_audit_responses USING btree (organization_id, audit_id, theme_id);
CREATE INDEX project_audit_themes_order_idx ON public.project_audit_themes USING btree (organization_id, display_order);
CREATE INDEX project_audit_themes_scope_order_idx ON public.project_audit_themes USING btree (organization_id, audit_scope, display_order) WHERE (archived_at IS NULL);
CREATE INDEX project_audits_project_idx ON public.project_audits USING btree (organization_id, project_id, audit_date DESC);
CREATE INDEX project_clients_org_idx ON public.project_clients USING btree (organization_id);
CREATE INDEX project_deliverables_due_idx ON public.project_deliverables USING btree (project_id, planned_date, status);
CREATE INDEX project_dependencies_project_idx ON public.project_dependencies USING btree (project_id);
CREATE INDEX project_financial_periods_project_idx ON public.project_financial_periods USING btree (project_id, period_start);
CREATE INDEX project_health_project_date_idx ON public.project_health_snapshots USING btree (project_id, snapshot_date DESC);
CREATE INDEX project_milestones_project_date_idx ON public.project_milestones USING btree (project_id, planned_date);
CREATE INDEX project_nonconformities_project_status_idx ON public.project_nonconformities USING btree (project_id, status, severity) WHERE (archived_at IS NULL);
CREATE INDEX project_portfolios_org_idx ON public.project_portfolios USING btree (organization_id);
CREATE INDEX project_programs_org_status_idx ON public.project_programs USING btree (organization_id, status);
CREATE INDEX project_projects_manager_idx ON public.project_projects USING btree (project_manager_employee_id);
CREATE INDEX project_projects_org_dates_idx ON public.project_projects USING btree (organization_id, start_date, end_date);
CREATE INDEX project_projects_org_status_idx ON public.project_projects USING btree (organization_id, status);
CREATE INDEX project_projects_program_idx ON public.project_projects USING btree (program_id);
CREATE INDEX project_risks_matrix_idx ON public.project_risks USING btree (project_id, probability, impact) WHERE (archived_at IS NULL);
CREATE INDEX project_satisfaction_project_idx ON public.project_satisfaction_surveys USING btree (project_id, survey_month);
CREATE INDEX project_skill_requirements_project_idx ON public.project_skill_requirements USING btree (project_id, importance);
CREATE INDEX staffing_assignments_employee_period_idx ON public.project_staffing_assignments USING btree (employee_id, start_date, end_date);
CREATE INDEX staffing_assignments_project_idx ON public.project_staffing_assignments USING btree (project_id);
CREATE INDEX staffing_audit_org_created_idx ON public.project_staffing_audit_events USING btree (organization_id, created_at DESC);
CREATE INDEX staffing_needs_period_idx ON public.project_staffing_needs USING btree (organization_id, start_date, end_date);
CREATE INDEX staffing_needs_project_status_idx ON public.project_staffing_needs USING btree (project_id, staffing_status);
CREATE INDEX project_task_assignments_employee_idx ON public.project_task_assignments USING btree (employee_id, start_date, end_date);
CREATE INDEX project_task_assignments_project_idx ON public.project_task_assignments USING btree (project_id, start_date, end_date);
CREATE INDEX project_tasks_critical_idx ON public.project_tasks USING btree (project_id, is_critical) WHERE (archived_at IS NULL);
CREATE INDEX project_tasks_gantt_idx ON public.project_tasks USING btree (project_id, start_date, due_date, sequence_order);
CREATE INDEX project_tasks_project_status_idx ON public.project_tasks USING btree (project_id, status);
CREATE INDEX time_entries_employee_date_idx ON public.project_time_entries USING btree (employee_id, entry_date);
CREATE INDEX time_entries_project_date_idx ON public.project_time_entries USING btree (project_id, entry_date);
CREATE INDEX project_work_packages_project_idx ON public.project_work_packages USING btree (project_id);
CREATE INDEX idx_projects_created_by ON public.projects USING btree (created_by);
CREATE INDEX idx_projects_organization_id ON public.projects USING btree (organization_id);
CREATE INDEX idx_tasks_created_by ON public.tasks USING btree (created_by);
CREATE INDEX idx_tasks_organization_id ON public.tasks USING btree (organization_id);
CREATE INDEX idx_tasks_project_id ON public.tasks USING btree (project_id);

-- Functions. Definitions come from tracked SQL, with remote P0 definitions preferred where captured.
CREATE OR REPLACE FUNCTION public.approve_hr_absence_request_hr(target_request_id uuid, approval_comment text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  request_record record;
  actor_user_id uuid := auth.uid();
begin
  select *
  into request_record
  from public.hr_absence_requests
  where id = target_request_id
  for update;

  if not found then
    raise exception 'Demande d’absence introuvable.';
  end if;

  if request_record.status not in ('manager_approved', 'submitted') then
    raise exception 'La demande doit être validée N+1 ou soumise pour approbation RH.';
  end if;

  update public.hr_absence_requests
  set
    status = 'approved',
    hr_comment = coalesce(approval_comment, hr_comment),
    approved_at = coalesce(approved_at, now()),
    updated_by = actor_user_id,
    updated_at = now()
  where id = target_request_id;

  insert into public.hr_absence_approvals (
    organization_id,
    request_id,
    approver_employee_id,
    action,
    previous_status,
    next_status,
    actor_role,
    comment,
    created_by,
    updated_by
  )
  values (
    request_record.organization_id,
    target_request_id,
    null,
    'hr_approve',
    request_record.status,
    'approved',
    'hr',
    approval_comment,
    actor_user_id,
    actor_user_id
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.approve_hr_absence_request_hr(target_request_id uuid, actor_user_id uuid DEFAULT NULL::uuid, actor_employee_id uuid DEFAULT NULL::uuid, action_comment text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  previous_status text;
begin
  select status
    into previous_status
  from public.hr_absence_requests
  where id = target_request_id
  for update;

  if previous_status is null then
    raise exception 'Demande d’absence introuvable.';
  end if;

  if previous_status not in ('manager_approved', 'submitted') then
    raise exception 'Seules les demandes validées manager ou soumises peuvent être approuvées RH. Statut actuel : %', previous_status;
  end if;

  update public.hr_absence_requests
  set
    status = 'approved',
    approved_at = now(),
    hr_comment = coalesce(nullif(action_comment, ''), hr_comment),
    updated_by = actor_user_id,
    updated_at = now()
  where id = target_request_id;

  insert into public.hr_absence_approvals (
    request_id,
    actor_user_id,
    actor_employee_id,
    action,
    previous_status,
    next_status,
    actor_role,
    comment,
    created_at
  ) values (
    target_request_id,
    actor_user_id,
    actor_employee_id,
    'hr_approve',
    previous_status,
    'approved',
    'hr',
    nullif(action_comment, ''),
    now()
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.approve_hr_absence_request_manager(target_request_id uuid, approval_comment text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  request_record record;
  actor_user_id uuid := auth.uid();
begin
  select *
  into request_record
  from public.hr_absence_requests
  where id = target_request_id
  for update;

  if not found then
    raise exception 'Demande d’absence introuvable.';
  end if;

  if request_record.status <> 'submitted' then
    raise exception 'La demande doit être au statut submitted pour validation N+1.';
  end if;

  update public.hr_absence_requests
  set
    status = 'manager_approved',
    manager_comment = coalesce(approval_comment, manager_comment),
    updated_by = actor_user_id,
    updated_at = now()
  where id = target_request_id;

  insert into public.hr_absence_approvals (
    organization_id,
    request_id,
    approver_employee_id,
    action,
    previous_status,
    next_status,
    actor_role,
    comment,
    created_by,
    updated_by
  )
  values (
    request_record.organization_id,
    target_request_id,
    request_record.manager_employee_id,
    'manager_approve',
    request_record.status,
    'manager_approved',
    'manager',
    approval_comment,
    actor_user_id,
    actor_user_id
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.approve_hr_absence_request_manager(target_request_id uuid, actor_user_id uuid DEFAULT NULL::uuid, actor_employee_id uuid DEFAULT NULL::uuid, action_comment text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  previous_status text;
begin
  select status
    into previous_status
  from public.hr_absence_requests
  where id = target_request_id
  for update;

  if previous_status is null then
    raise exception 'Demande d’absence introuvable.';
  end if;

  if previous_status <> 'submitted' then
    raise exception 'Seules les demandes soumises peuvent être validées par le N+1. Statut actuel : %', previous_status;
  end if;

  update public.hr_absence_requests
  set
    status = 'manager_approved',
    approved_at = null,
    manager_comment = coalesce(nullif(action_comment, ''), manager_comment),
    updated_by = actor_user_id,
    updated_at = now()
  where id = target_request_id;

  insert into public.hr_absence_approvals (
    request_id,
    actor_user_id,
    actor_employee_id,
    action,
    previous_status,
    next_status,
    actor_role,
    comment,
    created_at
  ) values (
    target_request_id,
    actor_user_id,
    actor_employee_id,
    'manager_approve',
    previous_status,
    'manager_approved',
    'manager',
    nullif(action_comment, ''),
    now()
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.archive_hr_absence_request(target_request_id uuid, archive_comment text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  request_record record;
  actor_user_id uuid := auth.uid();
begin
  select *
  into request_record
  from public.hr_absence_requests
  where id = target_request_id
  for update;

  if not found then
    raise exception 'Demande d’absence introuvable.';
  end if;

  update public.hr_absence_requests
  set
    is_archived = true,
    archived_at = coalesce(archived_at, now()),
    updated_by = actor_user_id,
    updated_at = now()
  where id = target_request_id;

  insert into public.hr_absence_approvals (
    organization_id,
    request_id,
    approver_employee_id,
    action,
    previous_status,
    next_status,
    actor_role,
    comment,
    created_by,
    updated_by
  )
  values (
    request_record.organization_id,
    target_request_id,
    null,
    'archived',
    request_record.status,
    request_record.status,
    'system',
    archive_comment,
    actor_user_id,
    actor_user_id
  );
end;
$function$;

create or replace function public.audit_hr_absence_request_transition()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  event_action text;
begin
  if tg_op = 'INSERT' then
    event_action :=
      case new.status
        when 'submitted' then 'submitted'
        else 'created'
      end;

    insert into public.hr_absence_approvals (
      organization_id,
      request_id,
      action,
      previous_status,
      next_status,
      actor_user_id,
      actor_role
    )
    values (
      new.organization_id,
      new.id,
      event_action,
      null,
      new.status,
      auth.uid(),
      'creator'
    );

    return new;
  end if;

  if new.status is distinct from old.status then
    event_action :=
      case new.status
        when 'submitted' then 'submitted'
        when 'manager_approved' then 'manager_approved'
        when 'approved' then 'approved'
        when 'rejected' then 'rejected'
        when 'cancelled' then 'cancelled'
        when 'draft' then 'reopened'
        else 'created'
      end;

    insert into public.hr_absence_approvals (
      organization_id,
      request_id,
      action,
      previous_status,
      next_status,
      actor_user_id
    )
    values (
      new.organization_id,
      new.id,
      event_action,
      old.status,
      new.status,
      auth.uid()
    );
  end if;

  return new;
end;
$$;

create or replace function
public.audit_hr_contract_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  audit_action text;
  target_employee_id uuid;
  target_organization_id uuid;
  target_entity_id uuid;

  old_payload jsonb;
  new_payload jsonb;
  fields text[];
begin
  if tg_op = 'INSERT' then
    audit_action := 'created';

    target_employee_id := new.employee_id;
    target_organization_id := new.organization_id;
    target_entity_id := new.id;
    new_payload := to_jsonb(new);

    insert into public.hr_audit_logs (
      organization_id,
      employee_id,
      entity_type,
      entity_id,
      action,
      old_values,
      new_values,
      changed_fields,
      performed_by,
      performed_at
    )
    values (
      target_organization_id,
      target_employee_id,
      'contract',
      target_entity_id,
      audit_action,
      null,
      new_payload,
      array(
        select jsonb_object_keys(new_payload)
      ),
      coalesce(
        new.created_by,
        auth.uid()
      ),
      now()
    );

    return new;
  end if;

  if tg_op = 'UPDATE' then
    target_employee_id := new.employee_id;
    target_organization_id := new.organization_id;
    target_entity_id := new.id;

    old_payload := to_jsonb(old);
    new_payload := to_jsonb(new);

    fields := public.jsonb_changed_fields(
      old_payload,
      new_payload
    );

    if cardinality(fields) = 0 then
      return new;
    end if;

    if old.is_active = true
       and new.is_active = false
       and new.status = 'archived'
    then
      audit_action := 'archived';

    elsif old.is_active = false
          and new.is_active = true
    then
      audit_action := 'reactivated';

    else
      audit_action := 'updated';
    end if;

    insert into public.hr_audit_logs (
      organization_id,
      employee_id,
      entity_type,
      entity_id,
      action,
      old_values,
      new_values,
      changed_fields,
      performed_by,
      performed_at
    )
    values (
      target_organization_id,
      target_employee_id,
      'contract',
      target_entity_id,
      audit_action,
      old_payload,
      new_payload,
      fields,
      coalesce(
        new.updated_by,
        auth.uid()
      ),
      now()
    );

    return new;
  end if;

  if tg_op = 'DELETE' then
    target_employee_id := old.employee_id;
    target_organization_id := old.organization_id;
    target_entity_id := old.id;
    old_payload := to_jsonb(old);

    insert into public.hr_audit_logs (
      organization_id,
      employee_id,
      entity_type,
      entity_id,
      action,
      old_values,
      new_values,
      changed_fields,
      performed_by,
      performed_at
    )
    values (
      target_organization_id,
      target_employee_id,
      'contract',
      target_entity_id,
      'deleted',
      old_payload,
      null,
      array(
        select jsonb_object_keys(old_payload)
      ),
      auth.uid(),
      now()
    );

    return old;
  end if;

  return null;
end;
$$;

create or replace function
public.audit_hr_employee_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  audit_action text;
  old_payload jsonb;
  new_payload jsonb;
  fields text[];
begin
  if tg_op = 'INSERT' then
    audit_action := 'created';

    new_payload := to_jsonb(new);

    insert into public.hr_audit_logs (
      organization_id,
      employee_id,
      entity_type,
      entity_id,
      action,
      old_values,
      new_values,
      changed_fields,
      performed_by,
      performed_at
    )
    values (
      new.organization_id,
      new.id,
      'employee',
      new.id,
      audit_action,
      null,
      new_payload,
      array(
        select jsonb_object_keys(new_payload)
      ),
      coalesce(
        new.created_by,
        auth.uid()
      ),
      now()
    );

    return new;
  end if;

  if tg_op = 'UPDATE' then
    old_payload := to_jsonb(old);
    new_payload := to_jsonb(new);

    fields := public.jsonb_changed_fields(
      old_payload,
      new_payload
    );

    if cardinality(fields) = 0 then
      return new;
    end if;

    if old.employment_status <> 'archived'
       and new.employment_status = 'archived'
    then
      audit_action := 'archived';

    elsif old.employment_status = 'archived'
          and new.employment_status <> 'archived'
    then
      audit_action := 'reactivated';

    else
      audit_action := 'updated';
    end if;

    insert into public.hr_audit_logs (
      organization_id,
      employee_id,
      entity_type,
      entity_id,
      action,
      old_values,
      new_values,
      changed_fields,
      performed_by,
      performed_at
    )
    values (
      new.organization_id,
      new.id,
      'employee',
      new.id,
      audit_action,
      old_payload,
      new_payload,
      fields,
      coalesce(
        new.updated_by,
        auth.uid()
      ),
      now()
    );

    return new;
  end if;

  if tg_op = 'DELETE' then
    old_payload := to_jsonb(old);

    insert into public.hr_audit_logs (
      organization_id,
      employee_id,
      entity_type,
      entity_id,
      action,
      old_values,
      new_values,
      changed_fields,
      performed_by,
      performed_at
    )
    values (
      old.organization_id,
      old.id,
      'employee',
      old.id,
      'deleted',
      old_payload,
      null,
      array(
        select jsonb_object_keys(old_payload)
      ),
      auth.uid(),
      now()
    );

    return old;
  end if;

  return null;
end;
$$;

create or replace function public.auto_archive_completed_hr_absence_requests()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  affected_count integer := 0;
begin
  if not public.hr_absence_request_has_column('is_archived') then
    return 0;
  end if;

  if public.hr_absence_request_has_column('archived_at') then
    update public.hr_absence_requests
    set
      is_archived = true,
      archived_at = now()
    where coalesce(is_archived, false) = false
      and status in ('approved', 'rejected', 'cancelled')
      and end_date < current_date;
  else
    update public.hr_absence_requests
    set is_archived = true
    where coalesce(is_archived, false) = false
      and status in ('approved', 'rejected', 'cancelled')
      and end_date < current_date;
  end if;

  get diagnostics affected_count = row_count;

  return affected_count;
end;
$$;

create function public.calculate_hr_absence_amount(
  target_employee_id uuid,
  target_start_date date,
  target_end_date date,
  target_start_period text default 'full_day',
  target_end_period text default 'full_day'
)
returns table (
  calendar_days numeric,
  working_days numeric,
  holiday_days numeric,
  non_working_days numeric,
  requested_amount numeric,
  holiday_calendar_id uuid,
  work_schedule_id uuid,
  contract_type_id uuid,
  calculation_details jsonb
)
language plpgsql
stable
as $$
declare
  target_holiday_calendar_id uuid := null;
  target_work_schedule_id uuid := null;
  target_contract_type_id uuid := null;
begin
  if target_start_date is null or target_end_date is null then
    raise exception 'Les dates de début et de fin sont obligatoires.';
  end if;

  if target_end_date < target_start_date then
    raise exception 'La date de fin ne peut pas précéder la date de début.';
  end if;

  return query
  with days as (
    select generate_series(target_start_date, target_end_date, interval '1 day')::date as day_date
  ), calculated as (
    select
      day_date,
      extract(isodow from day_date)::int as iso_weekday,
      extract(isodow from day_date)::int in (6, 7) as is_weekend,
      public.is_french_public_holiday(day_date) as is_holiday,
      case
        when extract(isodow from day_date)::int in (6, 7) then 0::numeric
        when public.is_french_public_holiday(day_date) then 0::numeric
        when target_start_date = target_end_date then
          case
            when coalesce(target_start_period, 'full_day') = 'afternoon'
             and coalesce(target_end_period, 'full_day') = 'morning'
              then 0::numeric
            when coalesce(target_start_period, 'full_day') in ('morning', 'afternoon')
             and coalesce(target_end_period, 'full_day') in ('morning', 'afternoon')
              then 0.5::numeric
            else 1::numeric
          end
        when day_date = target_start_date
         and coalesce(target_start_period, 'full_day') = 'afternoon'
          then 0.5::numeric
        when day_date = target_end_date
         and coalesce(target_end_period, 'full_day') = 'morning'
          then 0.5::numeric
        else 1::numeric
      end as day_amount
    from days
  )
  select
    count(*)::numeric as calendar_days,
    coalesce(sum(day_amount), 0)::numeric as working_days,
    count(*) filter (where is_holiday and not is_weekend)::numeric as holiday_days,
    count(*) filter (where is_weekend)::numeric as non_working_days,
    coalesce(sum(day_amount), 0)::numeric as requested_amount,
    target_holiday_calendar_id,
    target_work_schedule_id,
    target_contract_type_id,
    jsonb_build_object(
      'method', 'fr_public_holidays_and_half_days_v5',
      'calendar_days', count(*)::numeric,
      'working_days', coalesce(sum(day_amount), 0)::numeric,
      'holiday_days', count(*) filter (where is_holiday and not is_weekend)::numeric,
      'non_working_days', count(*) filter (where is_weekend)::numeric,
      'days', coalesce(
        jsonb_agg(
          jsonb_build_object(
            'date', day_date,
            'amount', day_amount,
            'source', case
              when is_weekend then 'weekend_excluded_v5'
              when is_holiday then 'french_public_holiday_excluded_v5'
              when day_amount = 0.5 then 'half_day_v5'
              else 'working_day_v5'
            end,
            'iso_weekday', iso_weekday,
            'is_weekend', is_weekend,
            'is_holiday', is_holiday,
            'is_working_day', day_amount > 0
          )
          order by day_date
        ),
        '[]'::jsonb
      )
    )
  from calculated;
end;
$$;

create or replace function
public.calculate_hr_employee_contract_costs()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  selected_annual_days numeric;
  selected_weekly_hours numeric;
  selected_annual_hours numeric;
  selected_daily_hours numeric;
  selected_charge_rate numeric;
begin
  selected_annual_days :=
    coalesce(
      new.annual_working_days,

      (
        select schedule.annual_working_days
        from public.hr_work_schedules schedule
        where schedule.id = new.work_schedule_id
      ),

      (
        select settings.default_annual_working_days
        from public.hr_settings settings
        where settings.organization_id =
              new.organization_id
      ),

      218
    );

  selected_weekly_hours :=
    coalesce(
      new.weekly_hours,

      (
        select schedule.weekly_hours
        from public.hr_work_schedules schedule
        where schedule.id = new.work_schedule_id
      ),

      (
        select settings.default_weekly_hours
        from public.hr_settings settings
        where settings.organization_id =
              new.organization_id
      ),

      35
    );

  selected_daily_hours :=
    coalesce(
      new.daily_working_hours,

      case
        when selected_annual_days > 0
          and selected_weekly_hours is not null
        then selected_weekly_hours / 5
        else null
      end,

      (
        select settings.default_daily_hours
        from public.hr_settings settings
        where settings.organization_id =
              new.organization_id
      ),

      7
    );

  selected_annual_hours :=
    selected_weekly_hours * 52;

  selected_charge_rate :=
    coalesce(
      (
        select profile.charge_rate
        from public.hr_employer_charge_profiles profile
        where profile.id =
              new.employer_charge_profile_id
          and profile.organization_id =
              new.organization_id
      ),

      new.employer_charge_rate,

      0
    );

  new.employer_charge_rate :=
    selected_charge_rate;

  new.daily_working_hours :=
    selected_daily_hours;

  -- ==========================================================
  -- Salarié
  -- ==========================================================

  if new.compensation_mode = 'salary' then
    new.external_daily_rate := null;
    new.external_hourly_rate := null;

    if new.annual_gross_salary is not null then
      new.monthly_gross_salary :=
        round(
          new.annual_gross_salary / 12,
          2
        );

      new.annual_employer_cost :=
        round(
          new.annual_gross_salary
          * (
            1 + selected_charge_rate
          ),
          2
        );

      new.monthly_employer_cost :=
        round(
          new.annual_employer_cost / 12,
          2
        );

      if selected_annual_days > 0 then
        new.daily_cost :=
          round(
            new.annual_employer_cost
            / selected_annual_days,
            2
          );

        new.loaded_daily_cost :=
          new.daily_cost;
      end if;

      if selected_annual_hours > 0 then
        new.gross_hourly_rate :=
          round(
            new.annual_gross_salary
            / selected_annual_hours,
            2
          );

        new.hourly_cost :=
          round(
            new.annual_employer_cost
            / selected_annual_hours,
            2
          );

        new.loaded_hourly_cost :=
          new.hourly_cost;
      end if;
    else
      new.monthly_gross_salary := null;
      new.annual_employer_cost := null;
      new.monthly_employer_cost := null;
      new.daily_cost := null;
      new.hourly_cost := null;
      new.gross_hourly_rate := null;
      new.loaded_hourly_cost := null;
      new.loaded_daily_cost := null;
    end if;
  end if;

  -- ==========================================================
  -- Freelance ou sous-traitant au TJM
  -- ==========================================================

  if new.compensation_mode = 'daily_rate' then
    new.annual_gross_salary := null;
    new.monthly_gross_salary := null;
    new.annual_employer_cost := null;
    new.monthly_employer_cost := null;

    if new.external_daily_rate is not null then
      new.external_hourly_rate :=
        round(
          new.external_daily_rate
          / selected_daily_hours,
          2
        );

      new.gross_hourly_rate :=
        new.external_hourly_rate;

      new.daily_cost :=
        new.external_daily_rate;

      new.hourly_cost :=
        new.external_hourly_rate;

      new.loaded_daily_cost :=
        round(
          new.external_daily_rate
          * (
            1 + coalesce(
              new.external_overhead_rate,
              0
            )
          ),
          2
        );

      new.loaded_hourly_cost :=
        round(
          new.loaded_daily_cost
          / selected_daily_hours,
          2
        );
    else
      new.external_hourly_rate := null;
      new.daily_cost := null;
      new.hourly_cost := null;
      new.gross_hourly_rate := null;
      new.loaded_daily_cost := null;
      new.loaded_hourly_cost := null;
    end if;
  end if;

  -- ==========================================================
  -- Prestataire au taux horaire
  -- ==========================================================

  if new.compensation_mode = 'hourly_rate' then
    new.annual_gross_salary := null;
    new.monthly_gross_salary := null;
    new.annual_employer_cost := null;
    new.monthly_employer_cost := null;

    if new.external_hourly_rate is not null then
      new.external_daily_rate :=
        round(
          new.external_hourly_rate
          * selected_daily_hours,
          2
        );

      new.gross_hourly_rate :=
        new.external_hourly_rate;

      new.hourly_cost :=
        new.external_hourly_rate;

      new.daily_cost :=
        new.external_daily_rate;

      new.loaded_hourly_cost :=
        round(
          new.external_hourly_rate
          * (
            1 + coalesce(
              new.external_overhead_rate,
              0
            )
          ),
          2
        );

      new.loaded_daily_cost :=
        round(
          new.loaded_hourly_cost
          * selected_daily_hours,
          2
        );
    else
      new.external_daily_rate := null;
      new.daily_cost := null;
      new.hourly_cost := null;
      new.gross_hourly_rate := null;
      new.loaded_daily_cost := null;
      new.loaded_hourly_cost := null;
    end if;
  end if;

  return new;
end;
$$;

create function public.create_hr_employee_with_contract(
  target_organization_id uuid,

  employee_first_name text,
  employee_last_name text,

  employee_title text default null,
  employee_preferred_name text default null,

  employee_birth_date date default null,
  employee_birth_city text default null,
  employee_birth_country_code text default 'FR',

  employee_professional_email text default null,
  employee_personal_email text default null,
  employee_professional_phone text default null,
  employee_personal_phone text default null,

  employee_address_line_1 text default null,
  employee_address_line_2 text default null,
  employee_postal_code text default null,
  employee_city text default null,
  employee_region text default null,
  employee_country_code text default 'FR',

  employee_site_id uuid default null,
  employee_department_id uuid default null,
  employee_job_id uuid default null,
  employee_function_id uuid default null,
  employee_manager_id uuid default null,

  employee_arrival_date date default null,
  employee_experience_years numeric default 0,
  employee_employment_status text default 'active',
  employee_comments text default null,

  contract_type_id_value uuid default null,
  work_schedule_id_value uuid default null,

  contract_start_date date default null,
  contract_end_date date default null,

  contract_employment_status text default 'non_cadre',
  contract_working_time_type text default 'full_time',
  contract_activity_rate numeric default 1,

  contract_weekly_hours numeric default null,
  contract_annual_working_days integer default null,
  contract_daily_working_hours numeric default null,

  contract_compensation_mode text default 'salary',

  contract_annual_gross_salary numeric default null,

  contract_employer_charge_profile_id uuid default null,
  contract_employer_charge_rate numeric default 0,

  contract_external_daily_rate numeric default null,
  contract_external_hourly_rate numeric default null,
  contract_external_overhead_rate numeric default 0,

  contract_probation_start_date date default null,
  contract_probation_end_date date default null,
  contract_probation_duration_months numeric default null,
  contract_probation_renewable boolean default false,

  contract_notice_duration_months numeric default null,
  contract_status text default 'active',

  contract_comments text default null
)
returns table (
  employee_id uuid,
  employee_number text,
  contract_id uuid
)
language plpgsql
security definer
set search_path = public
as $$
declare
  created_employee_id uuid;
  created_employee_number text;
  created_contract_id uuid;

  effective_contract_start_date date;
begin
  -- ==========================================================
  -- 3. Sécurité
  -- ==========================================================

  if auth.uid() is null then
    raise exception
      'Vous devez être authentifié pour créer un collaborateur.';
  end if;

  if not public.has_organization_role(
    target_organization_id,
    array[
      'owner',
      'admin',
      'super_admin',
      'rh',
      'hr',
      'direction'
    ]
  ) then
    raise exception
      'Vous ne disposez pas des droits nécessaires.';
  end if;

  if not exists (
    select 1
    from public.organizations organization_row
    where organization_row.id = target_organization_id
  ) then
    raise exception
      'L''organisation sélectionnée est introuvable.';
  end if;

  -- ==========================================================
  -- 4. Champs obligatoires
  -- ==========================================================

  if employee_first_name is null
     or length(trim(employee_first_name)) = 0 then
    raise exception
      'Le prénom est obligatoire.';
  end if;

  if employee_last_name is null
     or length(trim(employee_last_name)) = 0 then
    raise exception
      'Le nom est obligatoire.';
  end if;

  if employee_experience_years is not null
     and employee_experience_years < 0 then
    raise exception
      'L''expérience ne peut pas être négative.';
  end if;

  if contract_activity_rate is not null
     and (
       contract_activity_rate <= 0
       or contract_activity_rate > 1
     ) then
    raise exception
      'Le taux d''activité doit être compris entre 0 et 1.';
  end if;

  if contract_end_date is not null
     and contract_start_date is not null
     and contract_end_date < contract_start_date then
    raise exception
      'La date de fin du contrat précède sa date de début.';
  end if;

  if contract_probation_end_date is not null
     and contract_probation_start_date is not null
     and contract_probation_end_date
         < contract_probation_start_date then
    raise exception
      'La fin de période d''essai précède son début.';
  end if;

  if contract_compensation_mode not in (
    'salary',
    'daily_rate',
    'hourly_rate',
    'fixed_fee'
  ) then
    raise exception
      'Le mode de rémunération sélectionné est invalide.';
  end if;

  if contract_compensation_mode = 'salary'
     and contract_annual_gross_salary is not null
     and contract_annual_gross_salary < 0 then
    raise exception
      'Le salaire brut annuel ne peut pas être négatif.';
  end if;

  if contract_compensation_mode = 'daily_rate'
     and contract_external_daily_rate is not null
     and contract_external_daily_rate < 0 then
    raise exception
      'Le TJM ne peut pas être négatif.';
  end if;

  if contract_compensation_mode = 'hourly_rate'
     and contract_external_hourly_rate is not null
     and contract_external_hourly_rate < 0 then
    raise exception
      'Le taux horaire ne peut pas être négatif.';
  end if;

  if contract_employer_charge_rate < 0
     or contract_employer_charge_rate > 5 then
    raise exception
      'Le taux de charges employeur est invalide.';
  end if;

  if contract_external_overhead_rate < 0
     or contract_external_overhead_rate > 5 then
    raise exception
      'Le taux de frais externes est invalide.';
  end if;

  -- ==========================================================
  -- 5. Contrôles des référentiels
  -- ==========================================================

  if employee_site_id is not null
     and not exists (
       select 1
       from public.hr_sites site
       where site.id = employee_site_id
         and site.organization_id = target_organization_id
         and site.is_active = true
     ) then
    raise exception
      'Le site sélectionné est invalide.';
  end if;

  if employee_department_id is not null
     and not exists (
       select 1
       from public.hr_departments department
       where department.id = employee_department_id
         and department.organization_id =
             target_organization_id
         and department.is_active = true
     ) then
    raise exception
      'Le département sélectionné est invalide.';
  end if;

  if employee_job_id is not null
     and not exists (
       select 1
       from public.hr_jobs job
       where job.id = employee_job_id
         and job.organization_id = target_organization_id
         and job.is_active = true
     ) then
    raise exception
      'Le métier sélectionné est invalide.';
  end if;

  if employee_function_id is not null
     and not exists (
       select 1
       from public.hr_functions function_row
       where function_row.id = employee_function_id
         and function_row.organization_id =
             target_organization_id
         and function_row.is_active = true
     ) then
    raise exception
      'La fonction sélectionnée est invalide.';
  end if;

  if employee_manager_id is not null
     and not exists (
       select 1
       from public.hr_employees manager
       where manager.id = employee_manager_id
         and manager.organization_id =
             target_organization_id
         and manager.is_active = true
     ) then
    raise exception
      'Le manager sélectionné est invalide.';
  end if;

  if contract_type_id_value is not null
     and not exists (
       select 1
       from public.hr_contract_types contract_type
       where contract_type.id = contract_type_id_value
         and contract_type.organization_id =
             target_organization_id
         and contract_type.is_active = true
     ) then
    raise exception
      'Le type de contrat sélectionné est invalide.';
  end if;

  if work_schedule_id_value is not null
     and not exists (
       select 1
       from public.hr_work_schedules work_schedule
       where work_schedule.id = work_schedule_id_value
         and work_schedule.organization_id =
             target_organization_id
         and work_schedule.is_active = true
     ) then
    raise exception
      'Le rythme de travail sélectionné est invalide.';
  end if;

  if contract_employer_charge_profile_id is not null
     and not exists (
       select 1
       from public.hr_employer_charge_profiles profile
       where profile.id =
             contract_employer_charge_profile_id
         and profile.organization_id =
             target_organization_id
         and profile.is_active = true
     ) then
    raise exception
      'Le profil de charges sélectionné est invalide.';
  end if;

  -- ==========================================================
  -- 6. Unicité de l'email professionnel
  -- ==========================================================

  if employee_professional_email is not null
     and length(trim(employee_professional_email)) > 0
     and exists (
       select 1
       from public.hr_employees existing_employee
       where existing_employee.organization_id =
             target_organization_id
         and lower(existing_employee.professional_email) =
             lower(trim(employee_professional_email))
     ) then
    raise exception
      'Cette adresse email professionnelle est déjà utilisée.';
  end if;

  -- ==========================================================
  -- 7. Création du collaborateur
  -- ==========================================================

  insert into public.hr_employees (
    organization_id,
    employee_number,

    title,
    first_name,
    last_name,
    preferred_name,

    birth_date,
    birth_city,
    birth_country_code,

    professional_email,
    personal_email,
    professional_phone,
    personal_phone,

    address_line_1,
    address_line_2,
    postal_code,
    city,
    region,
    country_code,

    site_id,
    department_id,
    job_id,
    function_id,
    manager_employee_id,

    arrival_date,
    experience_years,
    employment_status,

    comments,
    is_active,

    created_by,
    updated_by
  )
  values (
    target_organization_id,

    public.generate_hr_employee_number(
      target_organization_id
    ),

    nullif(trim(employee_title), ''),
    trim(employee_first_name),
    trim(employee_last_name),
    nullif(trim(employee_preferred_name), ''),

    employee_birth_date,
    nullif(trim(employee_birth_city), ''),
    coalesce(
      nullif(trim(employee_birth_country_code), ''),
      'FR'
    ),

    nullif(lower(trim(employee_professional_email)), ''),
    nullif(lower(trim(employee_personal_email)), ''),
    nullif(trim(employee_professional_phone), ''),
    nullif(trim(employee_personal_phone), ''),

    nullif(trim(employee_address_line_1), ''),
    nullif(trim(employee_address_line_2), ''),
    nullif(trim(employee_postal_code), ''),
    nullif(trim(employee_city), ''),
    nullif(trim(employee_region), ''),
    coalesce(
      nullif(trim(employee_country_code), ''),
      'FR'
    ),

    employee_site_id,
    employee_department_id,
    employee_job_id,
    employee_function_id,
    employee_manager_id,

    employee_arrival_date,
    coalesce(employee_experience_years, 0),
    coalesce(
      nullif(trim(employee_employment_status), ''),
      'active'
    ),

    nullif(trim(employee_comments), ''),
    true,

    auth.uid(),
    auth.uid()
  )
  returning
    id,
    hr_employees.employee_number
  into
    created_employee_id,
    created_employee_number;

  -- ==========================================================
  -- 8. Création du contrat
  -- ==========================================================

  effective_contract_start_date :=
    coalesce(
      contract_start_date,
      employee_arrival_date
    );

  if contract_type_id_value is not null
     or work_schedule_id_value is not null
     or effective_contract_start_date is not null
     or contract_annual_gross_salary is not null
     or contract_external_daily_rate is not null
     or contract_external_hourly_rate is not null then

    if effective_contract_start_date is null then
      raise exception
        'La date de début du contrat est obligatoire.';
    end if;

    insert into public.hr_employee_contracts (
      organization_id,
      employee_id,

      contract_type_id,
      work_schedule_id,

      start_date,
      end_date,

      employment_status,
      working_time_type,
      activity_rate,

      weekly_hours,
      annual_working_days,
      daily_working_hours,

      compensation_mode,

      annual_gross_salary,

      employer_charge_profile_id,
      employer_charge_rate,

      external_daily_rate,
      external_hourly_rate,
      external_overhead_rate,

      probation_start_date,
      probation_end_date,
      probation_duration_months,
      probation_renewable,

      notice_duration_months,

      status,
      is_primary,
      is_active,

      comments,

      created_by,
      updated_by
    )
    values (
      target_organization_id,
      created_employee_id,

      contract_type_id_value,
      work_schedule_id_value,

      effective_contract_start_date,
      contract_end_date,

      coalesce(
        nullif(trim(contract_employment_status), ''),
        'non_cadre'
      ),

      coalesce(
        nullif(trim(contract_working_time_type), ''),
        'full_time'
      ),

      coalesce(contract_activity_rate, 1),

      contract_weekly_hours,
      contract_annual_working_days,
      contract_daily_working_hours,

      contract_compensation_mode,

      case
        when contract_compensation_mode = 'salary'
        then contract_annual_gross_salary
        else null
      end,

      contract_employer_charge_profile_id,
      coalesce(contract_employer_charge_rate, 0),

      case
        when contract_compensation_mode = 'daily_rate'
        then contract_external_daily_rate
        else null
      end,

      case
        when contract_compensation_mode = 'hourly_rate'
        then contract_external_hourly_rate
        else null
      end,

      coalesce(contract_external_overhead_rate, 0),

      contract_probation_start_date,
      contract_probation_end_date,
      contract_probation_duration_months,
      coalesce(contract_probation_renewable, false),

      contract_notice_duration_months,

      coalesce(
        nullif(trim(contract_status), ''),
        'active'
      ),

      true,
      true,

      nullif(trim(contract_comments), ''),

      auth.uid(),
      auth.uid()
    )
    returning id
    into created_contract_id;
  end if;

  return query
  select
    created_employee_id,
    created_employee_number,
    created_contract_id;
end;
$$;

create or replace function public.ensure_default_absence_balances_2026_2027(target_organization_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare inserted_count integer := 0;
begin
  insert into public.hr_absence_balances (
    organization_id, employee_id, absence_type_id, period_start, period_end,
    annual_entitlement, opening_balance, accrued_amount, adjustment_amount,
    carried_over_amount, consumed_amount, pending_amount, notes
  )
  select
    e.organization_id,
    e.id,
    t.id,
    date '2026-06-01',
    date '2027-05-31',
    case
      when upper(coalesce(t.code, '')) in ('RTT', 'JRTT') or lower(coalesce(t.name, '')) like '%rtt%' then coalesce(c.rtt_annual_entitlement, 10)
      else coalesce(c.paid_leave_annual_entitlement, 25)
    end,
    case
      when upper(coalesce(t.code, '')) in ('RTT', 'JRTT') or lower(coalesce(t.name, '')) like '%rtt%' then coalesce(c.rtt_annual_entitlement, 10)
      else coalesce(c.paid_leave_annual_entitlement, 25)
    end,
    0, 0, 0, 0, 0,
    'Solde initial généré pour période 2026-2027.'
  from public.hr_employees e
  join lateral (
    select c.* from public.hr_employee_contracts c
    where c.organization_id = e.organization_id and c.employee_id = e.id
    order by coalesce(c.is_primary, false) desc, c.created_at desc
    limit 1
  ) c on true
  join public.hr_absence_types t on t.organization_id = e.organization_id
  where e.organization_id = target_organization_id
    and coalesce(e.is_active, true) = true
    and (
      upper(coalesce(t.code, '')) in ('CP', 'CONGES_PAYES', 'CONGES', 'PAID_LEAVE', 'RTT', 'JRTT')
      or lower(coalesce(t.name, '')) like '%congé%'
      or lower(coalesce(t.name, '')) like '%conge%'
      or lower(coalesce(t.name, '')) like '%rtt%'
    )
    and not exists (
      select 1 from public.hr_absence_balances b
      where b.organization_id = e.organization_id
        and b.employee_id = e.id
        and b.absence_type_id = t.id
        and b.period_start = date '2026-06-01'
        and b.period_end = date '2027-05-31'
    );

  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

create or replace function public.ensure_hr_absence_balance(
  target_request_id uuid
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  target_request public.hr_absence_requests%rowtype;
  entitlement_rule public.hr_absence_entitlement_rules%rowtype;

  selected_balance_id uuid;

  target_period_start date;
  target_period_end date;

  target_entitlement numeric := 0;
begin
  select *
  into target_request
  from public.hr_absence_requests request
  where request.id = target_request_id;

  if target_request.id is null then
    return null;
  end if;

  target_period_start :=
    make_date(
      extract(
        year from target_request.start_date
      )::integer,
      1,
      1
    );

  target_period_end :=
    make_date(
      extract(
        year from target_request.start_date
      )::integer,
      12,
      31
    );

  entitlement_rule :=
    public.get_hr_absence_entitlement_rule(
      target_request.organization_id,
      target_request.contract_type_id,
      target_request.absence_type_id
    );

  target_entitlement :=
    coalesce(
      entitlement_rule.annual_entitlement,
      0
    );

  insert into public.hr_absence_balances (
    organization_id,
    employee_id,
    absence_type_id,
    period_start,
    period_end,
    entitlement_rule_id,
    annual_entitlement,
    opening_balance,
    accrued_amount,
    adjustment_amount,
    consumed_amount,
    pending_amount,
    calculated_at
  )
  values (
    target_request.organization_id,
    target_request.employee_id,
    target_request.absence_type_id,
    target_period_start,
    target_period_end,
    entitlement_rule.id,
    target_entitlement,
    0,
    target_entitlement,
    0,
    0,
    0,
    now()
  )
  on conflict (
    organization_id,
    employee_id,
    absence_type_id,
    period_start,
    period_end
  )
  do update
  set
    entitlement_rule_id =
      excluded.entitlement_rule_id,

    annual_entitlement =
      excluded.annual_entitlement,

    accrued_amount =
      excluded.accrued_amount,

    calculated_at = now(),

    updated_at = now()
  returning id
  into selected_balance_id;

  update public.hr_absence_requests
  set balance_id =
    selected_balance_id
  where id = target_request_id
    and balance_id is distinct from
      selected_balance_id;

  return selected_balance_id;
end;
$$;

create or replace function public.generate_hr_employee_number(
  target_organization_id uuid
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  generated_value bigint;
begin
  insert into public.hr_employee_sequences (
    organization_id,
    last_value
  )
  values (
    target_organization_id,
    1
  )
  on conflict (organization_id)
  do update
  set
    last_value = public.hr_employee_sequences.last_value + 1,
    updated_at = now()
  returning last_value
  into generated_value;

  return 'EMP-' || lpad(generated_value::text, 6, '0');
end;
$$;

create or replace function public.get_french_easter_date(target_year integer)
returns date
language plpgsql
immutable
as $$
declare
  a integer;
  b integer;
  c integer;
  d integer;
  e integer;
  f integer;
  g integer;
  h integer;
  i integer;
  k integer;
  l integer;
  m integer;
  target_month integer;
  target_day integer;
begin
  a := target_year % 19;
  b := floor(target_year / 100);
  c := target_year % 100;
  d := floor(b / 4);
  e := b % 4;
  f := floor((b + 8) / 25);
  g := floor((b - f + 1) / 3);
  h := (19 * a + b - d - g + 15) % 30;
  i := floor(c / 4);
  k := c % 4;
  l := (32 + 2 * e + 2 * i - h - k) % 7;
  m := floor((a + 11 * h + 22 * l) / 451);
  target_month := floor((h + l - 7 * m + 114) / 31);
  target_day := ((h + l - 7 * m + 114) % 31) + 1;

  return make_date(target_year, target_month, target_day);
end;
$$;

create or replace function public.get_hr_absence_day_amount(
  target_date date,
  target_start_date date,
  target_end_date date,
  target_start_period text,
  target_end_period text
)
returns numeric
language plpgsql
immutable
as $$
declare
  amount numeric := 1;
  start_period text := coalesce(target_start_period, 'full_day');
  end_period text := coalesce(target_end_period, 'full_day');
begin
  if not public.is_hr_capacity_working_day(target_date) then
    return 0;
  end if;

  if target_start_date = target_end_date then
    if start_period = 'afternoon' and end_period = 'morning' then
      return 0;
    end if;

    if start_period = 'morning' and end_period = 'morning' then
      return 0.5;
    end if;

    if start_period = 'afternoon' and end_period = 'afternoon' then
      return 0.5;
    end if;

    return 1;
  end if;

  if target_date = target_start_date and start_period = 'afternoon' then
    amount := amount - 0.5;
  end if;

  if target_date = target_end_date and end_period = 'morning' then
    amount := amount - 0.5;
  end if;

  return greatest(amount, 0);
end;
$$;

create or replace function public.get_hr_absence_entitlement_rule(
  target_organization_id uuid,
  target_contract_type_id uuid,
  target_absence_type_id uuid
)
returns public.hr_absence_entitlement_rules
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  selected_rule public.hr_absence_entitlement_rules%rowtype;
begin
  select rule.*
  into selected_rule
  from public.hr_absence_entitlement_rules rule
  where rule.organization_id =
    target_organization_id
    and rule.absence_type_id =
      target_absence_type_id
    and rule.is_active = true
    and (
      rule.contract_type_id =
        target_contract_type_id
      or rule.contract_type_id is null
    )
  order by
    (
      rule.contract_type_id =
      target_contract_type_id
    ) desc
  limit 1;

  return selected_rule;
end;
$$;

create or replace function public.get_hr_employee_active_contract(
  target_employee_id uuid,
  reference_date date default current_date
)
returns table (
  contract_id uuid,
  contract_type_id uuid,
  work_schedule_id uuid
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    contract.id,
    contract.contract_type_id,
    contract.work_schedule_id
  from public.hr_employee_contracts contract
  where contract.employee_id = target_employee_id
    and contract.start_date <= reference_date
    and (
      contract.end_date is null
      or contract.end_date >= reference_date
    )
    and coalesce(contract.is_active, true) = true
  order by
    contract.is_primary desc,
    contract.start_date desc,
    contract.created_at desc
  limit 1;
$$;

create or replace function public.get_hr_employee_holiday_calendar(
  target_employee_id uuid
)
returns uuid
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  target_organization_id uuid;
  target_site_id uuid;
  target_country_code text;
  selected_calendar_id uuid;
begin
  select
    employee.organization_id,
    employee.site_id,
    coalesce(
      site.country_code,
      employee.country_code
    )
  into
    target_organization_id,
    target_site_id,
    target_country_code
  from public.hr_employees employee
  left join public.hr_sites site
    on site.id = employee.site_id
   and site.organization_id = employee.organization_id
  where employee.id = target_employee_id;

  if target_organization_id is null then
    return null;
  end if;

  -- Priorité 1 : calendrier du site.
  select calendar.id
  into selected_calendar_id
  from public.hr_holiday_calendars calendar
  where calendar.organization_id =
    target_organization_id
    and calendar.is_active = true
    and calendar.site_id = target_site_id
  order by
    calendar.is_default desc,
    calendar.created_at asc
  limit 1;

  if selected_calendar_id is not null then
    return selected_calendar_id;
  end if;

  -- Priorité 2 : calendrier du pays.
  select calendar.id
  into selected_calendar_id
  from public.hr_holiday_calendars calendar
  where calendar.organization_id =
    target_organization_id
    and calendar.is_active = true
    and calendar.site_id is null
    and upper(calendar.country_code) =
      upper(target_country_code)
  order by
    calendar.is_default desc,
    calendar.created_at asc
  limit 1;

  if selected_calendar_id is not null then
    return selected_calendar_id;
  end if;

  -- Priorité 3 : calendrier par défaut de l'organisation.
  select calendar.id
  into selected_calendar_id
  from public.hr_holiday_calendars calendar
  where calendar.organization_id =
    target_organization_id
    and calendar.is_active = true
    and calendar.is_default = true
  order by calendar.created_at asc
  limit 1;

  return selected_calendar_id;
end;
$$;

create or replace function public.has_organization_role(
  target_organization_id uuid,
  allowed_roles text[]
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members membership
    where membership.organization_id = target_organization_id
      and membership.user_id = auth.uid()
      and lower(coalesce(membership.role, '')) = any (
        select lower(role_name)
        from unnest(allowed_roles) as role_name
      )
  );
$$;

create or replace function public.hr_absence_recalculate_balances_trigger_v5_8()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  organization_to_recalculate uuid;
begin
  organization_to_recalculate := coalesce(new.organization_id, old.organization_id);

  if organization_to_recalculate is not null then
    perform public.recalculate_hr_absence_balances_v5_8(organization_to_recalculate);
  end if;

  return coalesce(new, old);
end;
$$;

create or replace function public.hr_absence_request_has_column(column_name text)
returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'hr_absence_requests'
      and information_schema.columns.column_name = $1
  );
$$;

create or replace function public.hr_table_has_column(
  target_table text,
  target_column text
)
returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = target_table
      and column_name = target_column
  );
$$;

create or replace function
public.initialize_hr_after_organization_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.seed_default_hr_architecture(new.id);
  perform public.seed_default_hr_charge_profiles(new.id);

  return new;
end;
$$;

create or replace function public.is_french_public_holiday(target_date date)
returns boolean
language sql
immutable
as $$
  with easter as (
    select public.get_french_easter_date(extract(year from target_date)::int) as date_value
  ), holidays as (
    select make_date(extract(year from target_date)::int, 1, 1) as holiday_date
    union all select (select date_value from easter) + 1
    union all select make_date(extract(year from target_date)::int, 5, 1)
    union all select make_date(extract(year from target_date)::int, 5, 8)
    union all select (select date_value from easter) + 39
    union all select (select date_value from easter) + 50
    union all select make_date(extract(year from target_date)::int, 7, 14)
    union all select make_date(extract(year from target_date)::int, 8, 15)
    union all select make_date(extract(year from target_date)::int, 11, 1)
    union all select make_date(extract(year from target_date)::int, 11, 11)
    union all select make_date(extract(year from target_date)::int, 12, 25)
  )
  select exists (
    select 1
    from holidays
    where holiday_date = target_date
  );
$$;

create or replace function public.is_hr_absence_non_working_day(target_date date)
returns boolean
language sql
immutable
as $$
  select extract(isodow from target_date)::int in (6, 7)
      or public.is_french_public_holiday(target_date);
$$;

create or replace function public.is_hr_capacity_working_day(target_date date)
returns boolean
language sql
immutable
as $$
  select extract(isodow from target_date)::int between 1 and 5
     and not public.is_french_public_holiday(target_date);
$$;

create or replace function public.is_organization_member(
  target_organization_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members membership
    where membership.organization_id = target_organization_id
      and membership.user_id = auth.uid()
  );
$$;

create or replace function
public.jsonb_changed_fields(
  old_values jsonb,
  new_values jsonb
)
returns text[]
language sql
immutable
set search_path = public
as $$
  select coalesce(
    array_agg(key order by key),
    array[]::text[]
  )
  from (
    select key
    from jsonb_object_keys(
      coalesce(old_values, '{}'::jsonb)
      ||
      coalesce(new_values, '{}'::jsonb)
    ) as key
    where
      coalesce(old_values -> key, 'null'::jsonb)
      is distinct from
      coalesce(new_values -> key, 'null'::jsonb)
  ) changed;
$$;

create or replace function public.log_project_audit_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  source_row jsonb;
  target_org uuid;
  target_project uuid;
  target_id uuid;
begin
  source_row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  target_org := nullif(source_row ->> 'organization_id', '')::uuid;
  target_id := nullif(source_row ->> 'id', '')::uuid;
  target_project := case
    when tg_table_name = 'project_projects' then target_id
    else nullif(source_row ->> 'project_id', '')::uuid
  end;

  insert into public.project_audit_events (
    organization_id, project_id, entity_table, entity_id, action,
    actor_user_id, before_data, after_data, business_context
  ) values (
    target_org, target_project, tg_table_name, target_id, lower(tg_op), auth.uid(),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end,
    'Traçabilité projet, PMO, qualité et décision'
  );

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create or replace function public.log_project_staffing_audit_event()
returns trigger
language plpgsql
security definer
as $$
declare
  target_organization_id uuid;
  target_entity_id uuid;
  event_title text;
begin
  if tg_op = 'DELETE' then
    target_organization_id := old.organization_id;
    target_entity_id := old.id;
  else
    target_organization_id := new.organization_id;
    target_entity_id := new.id;
  end if;

  event_title :=
    case tg_op
      when 'INSERT' then 'Création'
      when 'UPDATE' then 'Modification'
      when 'DELETE' then 'Suppression'
      else tg_op
    end || ' — ' || tg_table_name;

  insert into public.project_staffing_audit_events (
    organization_id,
    entity_table,
    entity_id,
    action,
    actor_user_id,
    event_title,
    event_description,
    before_data,
    after_data,
    iso9001_control_point
  )
  values (
    target_organization_id,
    tg_table_name,
    target_entity_id,
    lower(tg_op),
    auth.uid(),
    event_title,
    'Événement automatiquement historisé pour traçabilité projet, staffing, capacité et ISO 9001.',
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end,
    'Traçabilité des modifications critiques projet / capacité / staffing'
  );

  if tg_op = 'DELETE' then
    return old;
  end if;

  return new;
end;
$$;

create or replace function public.next_project_code(
  target_organization_id uuid,
  target_year integer default extract(year from current_date)::integer,
  code_prefix text default 'P'
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_prefix text := coalesce(nullif(regexp_replace(upper(trim(coalesce(code_prefix, 'P'))), '[^A-Z0-9]', '', 'g'), ''), 'P');
  sequence_key text;
  current_value integer := 0;
  existing_value integer := 0;
  next_value integer;
begin
  if not public.is_organization_member(target_organization_id) then
    raise exception 'Accès refusé à l’organisation %.', target_organization_id using errcode = '42501';
  end if;

  sequence_key := lower(normalized_prefix);
  insert into public.project_number_sequences(organization_id, sequence_year, sequence_kind, last_value)
  values (target_organization_id, target_year, sequence_key, 0)
  on conflict (organization_id, sequence_year, sequence_kind) do nothing;

  select last_value into current_value
  from public.project_number_sequences
  where organization_id = target_organization_id
    and sequence_year = target_year
    and sequence_kind = sequence_key
  for update;

  if normalized_prefix = 'P' then
    select coalesce(max(substring(code from ('^P-' || target_year::text || '-([0-9]+)$'))::integer), 0)
      into existing_value from public.project_projects
      where organization_id = target_organization_id and code ~ ('^P-' || target_year::text || '-[0-9]+$');
  elsif normalized_prefix = 'T' then
    select coalesce(max(substring(code from ('^T-' || target_year::text || '-([0-9]+)$'))::integer), 0)
      into existing_value from public.project_tasks
      where organization_id = target_organization_id and code ~ ('^T-' || target_year::text || '-[0-9]+$');
  elsif normalized_prefix = 'J' then
    select coalesce(max(substring(code from ('^J-' || target_year::text || '-([0-9]+)$'))::integer), 0)
      into existing_value from public.project_milestones
      where organization_id = target_organization_id and code ~ ('^J-' || target_year::text || '-[0-9]+$');
  elsif normalized_prefix = 'ACT' then
    select coalesce(max(substring(code from ('^ACT-' || target_year::text || '-([0-9]+)$'))::integer), 0)
      into existing_value from public.project_actions
      where organization_id = target_organization_id and code ~ ('^ACT-' || target_year::text || '-[0-9]+$');
  end if;

  next_value := greatest(coalesce(current_value, 0), coalesce(existing_value, 0)) + 1;
  update public.project_number_sequences
  set last_value = next_value, updated_at = now()
  where organization_id = target_organization_id
    and sequence_year = target_year
    and sequence_kind = sequence_key;

  return normalized_prefix || '-' || target_year::text || '-' || lpad(next_value::text, 4, '0');
end;
$$;

create or replace function public.recalculate_existing_hr_absence_requests_v4() returns integer language plpgsql security definer set search_path=public as $$
declare request_record record; calculated record; set_clause text; affected_count integer := 0;
begin
  for request_record in select id, employee_id, start_date, end_date, coalesce(start_period,'full_day') as start_period, coalesce(end_period,'full_day') as end_period from public.hr_absence_requests where employee_id is not null and start_date is not null and end_date is not null loop
    select * into calculated from public.calculate_hr_absence_amount(request_record.employee_id, request_record.start_date, request_record.end_date, request_record.start_period, request_record.end_period);
    set_clause := format('requested_amount = %s', calculated.requested_amount);
    if public.hr_absence_request_has_column('calendar_days') then set_clause := set_clause || format(', calendar_days = %s', calculated.calendar_days); end if;
    if public.hr_absence_request_has_column('working_days') then set_clause := set_clause || format(', working_days = %s', calculated.working_days); end if;
    if public.hr_absence_request_has_column('holiday_days') then set_clause := set_clause || format(', holiday_days = %s', calculated.holiday_days); end if;
    if public.hr_absence_request_has_column('non_working_days') then set_clause := set_clause || format(', non_working_days = %s', calculated.non_working_days); end if;
    if public.hr_absence_request_has_column('calculation_details') then set_clause := set_clause || format(', calculation_details = %L::jsonb', calculated.calculation_details::text); end if;
    if public.hr_absence_request_has_column('updated_at') then set_clause := set_clause || ', updated_at = now()'; end if;
    execute format('update public.hr_absence_requests set %s where id = %L::uuid', set_clause, request_record.id);
    affected_count := affected_count + 1;
  end loop;
  return affected_count;
end; $$;

create or replace function public.recalculate_existing_hr_absence_requests_v5()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  request_record record;
  calculated record;
  set_clause text;
  affected_count integer := 0;
begin
  for request_record in
    select
      id,
      employee_id,
      start_date,
      end_date,
      coalesce(start_period, 'full_day') as start_period,
      coalesce(end_period, 'full_day') as end_period
    from public.hr_absence_requests
    where employee_id is not null
      and start_date is not null
      and end_date is not null
  loop
    select *
    into calculated
    from public.calculate_hr_absence_amount(
      request_record.employee_id,
      request_record.start_date,
      request_record.end_date,
      request_record.start_period,
      request_record.end_period
    );

    set_clause := format('requested_amount = %s', calculated.requested_amount);

    if public.hr_absence_request_has_column('calendar_days') then
      set_clause := set_clause || format(', calendar_days = %s', calculated.calendar_days);
    end if;

    if public.hr_absence_request_has_column('working_days') then
      set_clause := set_clause || format(', working_days = %s', calculated.working_days);
    end if;

    if public.hr_absence_request_has_column('holiday_days') then
      set_clause := set_clause || format(', holiday_days = %s', calculated.holiday_days);
    end if;

    if public.hr_absence_request_has_column('non_working_days') then
      set_clause := set_clause || format(', non_working_days = %s', calculated.non_working_days);
    end if;

    if public.hr_absence_request_has_column('calculation_details') then
      set_clause := set_clause || format(', calculation_details = %L::jsonb', calculated.calculation_details::text);
    end if;

    if public.hr_absence_request_has_column('updated_at') then
      set_clause := set_clause || ', updated_at = now()';
    end if;

    execute format(
      'update public.hr_absence_requests set %s where id = %L::uuid',
      set_clause,
      request_record.id
    );

    affected_count := affected_count + 1;
  end loop;

  return affected_count;
end;
$$;

create or replace function public.recalculate_expense_report_totals(target_report_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target_organization_id uuid;
begin
  select organization_id into target_organization_id
  from public.finance_expense_reports
  where id = target_report_id;
  if target_organization_id is null then return; end if;
  if auth.uid() is not null and not public.is_organization_member(target_organization_id) then
    raise exception 'Accès refusé à l’organisation %.', target_organization_id using errcode = '42501';
  end if;
  update public.finance_expense_reports report
  set total_amount = coalesce((
        select round(sum(coalesce(nullif(item.amount_eur, 0), item.amount_including_tax * item.exchange_rate, 0)), 2)
        from public.finance_expense_items item
        where item.report_id = target_report_id and item.archived_at is null
      ), 0),
      reimbursable_amount = coalesce((
        select round(sum(case when coalesce(item.is_compliant, true) then coalesce(nullif(item.amount_eur, 0), item.amount_including_tax * item.exchange_rate, 0) else 0 end), 2)
        from public.finance_expense_items item
        where item.report_id = target_report_id and item.archived_at is null
      ), 0),
      updated_at = now()
  where report.id = target_report_id;
end;
$$;

create or replace function public.recalculate_hr_absence_balance(
  target_balance_id uuid
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  target_balance public.hr_absence_balances%rowtype;
  calculated_consumed numeric := 0;
  calculated_pending numeric := 0;
begin
  select *
  into target_balance
  from public.hr_absence_balances balance
  where balance.id = target_balance_id;

  if target_balance.id is null then
    return;
  end if;

  select
    coalesce(
      sum(request.requested_amount)
        filter (
          where request.status = 'approved'
            and request.is_archived = false
        ),
      0
    ),

    coalesce(
      sum(request.requested_amount)
        filter (
          where request.status in (
            'submitted',
            'manager_approved'
          )
            and request.is_archived = false
        ),
      0
    )
  into
    calculated_consumed,
    calculated_pending
  from public.hr_absence_requests request
  where request.balance_id =
    target_balance_id;

  update public.hr_absence_balances
  set
    consumed_amount =
      calculated_consumed,

    pending_amount =
      calculated_pending,

    calculated_at = now(),

    updated_at = now()
  where id = target_balance_id;
end;
$$;

create or replace function public.recalculate_hr_absence_balances_v5_8(
  target_organization_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.hr_absence_balances as balance
  set
    consumed_amount = coalesce((
      select sum(coalesce(request.requested_amount, 0))
      from public.hr_absence_requests as request
      where request.organization_id = balance.organization_id
        and request.employee_id = balance.employee_id
        and request.absence_type_id = balance.absence_type_id
        and request.status = 'approved'
        and coalesce(request.is_archived, false) = false
        and request.start_date <= balance.period_end
        and request.end_date >= balance.period_start
    ), 0),
    pending_amount = coalesce((
      select sum(coalesce(request.requested_amount, 0))
      from public.hr_absence_requests as request
      where request.organization_id = balance.organization_id
        and request.employee_id = balance.employee_id
        and request.absence_type_id = balance.absence_type_id
        and request.status in ('submitted', 'manager_approved')
        and coalesce(request.is_archived, false) = false
        and request.start_date <= balance.period_end
        and request.end_date >= balance.period_start
    ), 0),
    updated_at = now()
  from public.hr_absence_types as absence_type
  where absence_type.id = balance.absence_type_id
    and (target_organization_id is null or balance.organization_id = target_organization_id)
    and coalesce(absence_type.code, '') in ('CP', 'RTT_EMPLOYE', 'RTT_EMPLOYEUR');
end;
$$;

create or replace function public.recalculate_hr_absence_balances_v5_9(
  target_organization_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.hr_absence_balances as balance
  set
    consumed_amount = coalesce((
      select sum(coalesce(request.requested_amount, 0))
      from public.hr_absence_requests as request
      where request.organization_id = balance.organization_id
        and request.employee_id = balance.employee_id
        and request.absence_type_id = balance.absence_type_id
        and request.status = 'approved'
        and coalesce(request.is_archived, false) = false
        and request.start_date <= balance.period_end
        and request.end_date >= balance.period_start
    ), 0),
    pending_amount = coalesce((
      select sum(coalesce(request.requested_amount, 0))
      from public.hr_absence_requests as request
      where request.organization_id = balance.organization_id
        and request.employee_id = balance.employee_id
        and request.absence_type_id = balance.absence_type_id
        and request.status in ('submitted', 'manager_approved')
        and coalesce(request.is_archived, false) = false
        and request.start_date <= balance.period_end
        and request.end_date >= balance.period_start
    ), 0),
    updated_at = now()
  from public.hr_absence_types as absence_type
  where absence_type.id = balance.absence_type_id
    and (target_organization_id is null or balance.organization_id = target_organization_id)
    and coalesce(absence_type.code, '') in ('CP', 'RTT_EMPLOYE', 'RTT_EMPLOYEUR');
end;
$$;

create or replace function public.recalculate_project_physical_progress(target_project_id uuid)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  calculated_progress numeric(7,4);
begin
  if auth.uid() is not null and not public.is_organization_member(
    (select organization_id from public.project_projects where id = target_project_id)
  ) then
    raise exception 'Accès refusé au projet %.', target_project_id using errcode = '42501';
  end if;

  select coalesce(
    sum(greatest(0, least(100, task.progress_percent)) * greatest(task.physical_weight, 0)) /
      nullif(sum(greatest(task.physical_weight, 0)), 0),
    0
  )
  into calculated_progress
  from public.project_tasks task
  where task.project_id = target_project_id
    and task.archived_at is null
    and coalesce(task.task_kind, 'task') <> 'summary';

  update public.project_projects
  set physical_progress_percent = round(calculated_progress, 4),
      progress_percent = round(calculated_progress, 2),
      updated_at = now()
  where id = target_project_id;

  return round(calculated_progress, 4);
end;
$$;

create or replace function public.refresh_project_audit_score(target_audit_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target_scope text;
  target_organization_id uuid;
  target_project_id uuid;
  target_audit_type text;
  target_audit_date date;
  computed_score numeric(7,2);
  question_count integer;
  response_count integer;
  gap_count integer;
begin
  select case when audit_type = 'avv' then 'avv' else 'delivery' end,
         organization_id, project_id, audit_type, audit_date
  into target_scope, target_organization_id, target_project_id, target_audit_type, target_audit_date
  from public.project_audits
  where id = target_audit_id;

  if target_scope is null then return; end if;
  if auth.uid() is not null and not public.is_organization_member(target_organization_id) then
    raise exception 'Accès refusé à l’organisation %.', target_organization_id using errcode = '42501';
  end if;

  select count(*) into question_count
  from public.project_audit_questions question
  join public.project_audit_themes theme on theme.id = question.theme_id
  where theme.audit_scope = target_scope
    and theme.organization_id = target_organization_id
    and ((target_scope = 'avv' and theme.code in ('AVV-OPP','AVV-REP','AVV-CTR','AVV-PRO'))
      or (target_scope = 'delivery' and theme.code in ('A','B','C','D','E','F','G','H','I','J','K','L','M','N','O','P','Q','R')))
    and theme.archived_at is null and question.archived_at is null;

  select count(distinct response.question_id),
         count(*) filter (where response.answer = 'no'),
         round(
           sum(case when response.answer = 'yes' then question.weight * 100 else 0 end)
           / nullif(sum(question.weight) filter (where response.answer <> 'na'), 0), 2
         )
  into response_count, gap_count, computed_score
  from public.project_audit_responses response
  join public.project_audit_questions question on question.id = response.question_id
  join public.project_audit_themes theme on theme.id = response.theme_id
  where response.audit_id = target_audit_id
    and response.organization_id = target_organization_id
    and question.organization_id = target_organization_id
    and theme.organization_id = target_organization_id
    and response.archived_at is null
    and question.archived_at is null
    and theme.archived_at is null
    and theme.audit_scope = target_scope
    and ((target_scope = 'avv' and theme.code in ('AVV-OPP','AVV-REP','AVV-CTR','AVV-PRO'))
      or (target_scope = 'delivery' and theme.code in ('A','B','C','D','E','F','G','H','I','J','K','L','M','N','O','P','Q','R')));

  update public.project_audits
  set overall_score = computed_score,
      previous_score = (
        select previous.overall_score
        from public.project_audits previous
        where previous.organization_id = target_organization_id
          and previous.project_id = target_project_id
          and previous.audit_type = target_audit_type
          and previous.id <> target_audit_id
          and previous.audit_date < target_audit_date
          and previous.overall_score is not null
          and previous.archived_at is null
        order by previous.audit_date desc, previous.created_at desc
        limit 1
      ),
      decision = case
        when computed_score is null then null
        when computed_score >= 80 then 'Conforme'
        when computed_score >= 65 then 'Partiellement conforme'
        else 'Non conforme' end,
      checklist_status = case
        when coalesce(response_count, 0) = 0 then 'not_started'
        when response_count < question_count then 'in_progress'
        else 'completed' end,
      status = case
        when coalesce(response_count, 0) = 0 then 'planned'
        when response_count < question_count or coalesce(gap_count, 0) > 0 then 'in_progress'
        else 'completed' end,
      action_plan_required = coalesce(gap_count, 0) > 0,
      action_plan_status = case when coalesce(gap_count, 0) > 0 then 'open' else 'not_required' end,
      updated_at = now()
  where id = target_audit_id;
end;
$$;

create or replace function public.refresh_project_audit_score_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.refresh_project_audit_score(old.audit_id);
  else
    perform public.refresh_project_audit_score(new.audit_id);
  end if;
  return null;
end;
$$;

create or replace function public.refresh_project_progress_from_task()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.recalculate_project_physical_progress(coalesce(new.project_id, old.project_id));
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

CREATE OR REPLACE FUNCTION public.reject_hr_absence_request(target_request_id uuid, rejection_comment text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  request_record record;
  actor_user_id uuid := auth.uid();
begin
  select *
  into request_record
  from public.hr_absence_requests
  where id = target_request_id
  for update;

  if not found then
    raise exception 'Demande d’absence introuvable.';
  end if;

  if request_record.status not in ('submitted', 'manager_approved') then
    raise exception 'La demande ne peut être refusée que si elle est en validation.';
  end if;

  update public.hr_absence_requests
  set
    status = 'rejected',
    manager_comment = case when request_record.status = 'submitted' then coalesce(rejection_comment, manager_comment) else manager_comment end,
    hr_comment = case when request_record.status = 'manager_approved' then coalesce(rejection_comment, hr_comment) else hr_comment end,
    updated_by = actor_user_id,
    updated_at = now()
  where id = target_request_id;

  insert into public.hr_absence_approvals (
    organization_id,
    request_id,
    approver_employee_id,
    action,
    previous_status,
    next_status,
    actor_role,
    comment,
    created_by,
    updated_by
  )
  values (
    request_record.organization_id,
    target_request_id,
    request_record.manager_employee_id,
    'reject',
    request_record.status,
    'rejected',
    case when request_record.status = 'submitted' then 'manager' else 'hr' end,
    rejection_comment,
    actor_user_id,
    actor_user_id
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.reject_hr_absence_request(target_request_id uuid, actor_user_id uuid DEFAULT NULL::uuid, actor_employee_id uuid DEFAULT NULL::uuid, action_comment text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  previous_status text;
begin
  if nullif(action_comment, '') is null then
    raise exception 'Un commentaire est obligatoire pour refuser une demande.';
  end if;

  select status
    into previous_status
  from public.hr_absence_requests
  where id = target_request_id
  for update;

  if previous_status is null then
    raise exception 'Demande d’absence introuvable.';
  end if;

  if previous_status in ('approved', 'rejected', 'cancelled') then
    raise exception 'Cette demande ne peut plus être refusée. Statut actuel : %', previous_status;
  end if;

  update public.hr_absence_requests
  set
    status = 'rejected',
    manager_comment = coalesce(manager_comment, nullif(action_comment, '')),
    hr_comment = case when previous_status = 'manager_approved' then coalesce(hr_comment, nullif(action_comment, '')) else hr_comment end,
    updated_by = actor_user_id,
    updated_at = now()
  where id = target_request_id;

  insert into public.hr_absence_approvals (
    request_id,
    actor_user_id,
    actor_employee_id,
    action,
    previous_status,
    next_status,
    actor_role,
    comment,
    created_at
  ) values (
    target_request_id,
    actor_user_id,
    actor_employee_id,
    'reject',
    previous_status,
    'rejected',
    case when previous_status = 'manager_approved' then 'hr' else 'manager' end,
    nullif(action_comment, ''),
    now()
  );
end;
$function$;

create or replace function public.seed_default_hr_architecture(
  target_organization_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.hr_settings (
    organization_id
  )
  values (
    target_organization_id
  )
  on conflict (organization_id) do nothing;

  insert into public.hr_sites (
    organization_id,
    code,
    name,
    is_head_office
  )
  values (
    target_organization_id,
    'SIEGE',
    'Siège social',
    true
  )
  on conflict (organization_id, code) do nothing;

  insert into public.hr_job_families (
    organization_id,
    code,
    name,
    display_order
  )
  values
    (
      target_organization_id,
      'DIRECTION',
      'Direction et management',
      10
    ),
    (
      target_organization_id,
      'PROJECT',
      'Gestion de projet',
      20
    ),
    (
      target_organization_id,
      'ENGINEERING',
      'Ingénierie',
      30
    ),
    (
      target_organization_id,
      'QUALITY',
      'Qualité',
      40
    ),
    (
      target_organization_id,
      'COMMERCIAL',
      'Commerce',
      50
    ),
    (
      target_organization_id,
      'FINANCE',
      'Finance et administration',
      60
    ),
    (
      target_organization_id,
      'HR',
      'Ressources humaines',
      70
    ),
    (
      target_organization_id,
      'SUPPORT',
      'Fonctions support',
      80
    )
  on conflict (organization_id, code) do nothing;

  insert into public.hr_contract_types (
    organization_id,
    code,
    name,
    employment_category,
    employment_status,
    is_permanent,
    is_external,
    default_probation_months,
    display_order
  )
  values
    (
      target_organization_id,
      'CDI_CADRE',
      'CDI Cadre',
      'employee',
      'cadre',
      true,
      false,
      4,
      10
    ),
    (
      target_organization_id,
      'CDI_NON_CADRE',
      'CDI Non-cadre',
      'employee',
      'non_cadre',
      true,
      false,
      2,
      20
    ),
    (
      target_organization_id,
      'CDD_CADRE',
      'CDD Cadre',
      'employee',
      'cadre',
      false,
      false,
      1,
      30
    ),
    (
      target_organization_id,
      'CDD_NON_CADRE',
      'CDD Non-cadre',
      'employee',
      'non_cadre',
      false,
      false,
      1,
      40
    ),
    (
      target_organization_id,
      'ALTERNANCE',
      'Alternance',
      'apprentice',
      'non_cadre',
      false,
      false,
      1,
      50
    ),
    (
      target_organization_id,
      'STAGE',
      'Stage',
      'intern',
      'not_applicable',
      false,
      false,
      0,
      60
    ),
    (
      target_organization_id,
      'FREELANCE',
      'Freelance',
      'freelance',
      'independent',
      false,
      true,
      0,
      70
    ),
    (
      target_organization_id,
      'SOUS_TRAITANT',
      'Sous-traitant',
      'subcontractor',
      'not_applicable',
      false,
      true,
      0,
      80
    ),
    (
      target_organization_id,
      'INTERIM',
      'Intérim',
      'temporary_worker',
      'non_cadre',
      false,
      true,
      0,
      90
    )
  on conflict (organization_id, code) do nothing;

  insert into public.hr_work_schedules (
    organization_id,
    code,
    name,
    schedule_type,
    weekly_hours,
    annual_working_days,
    working_days_per_week,
    monday_hours,
    tuesday_hours,
    wednesday_hours,
    thursday_hours,
    friday_hours,
    saturday_hours,
    sunday_hours,
    is_default
  )
  values
    (
      target_organization_id,
      '35H',
      'Temps plein 35 heures',
      'weekly_hours',
      35,
      null,
      5,
      7,
      7,
      7,
      7,
      7,
      0,
      0,
      true
    ),
    (
      target_organization_id,
      '37H',
      'Temps plein 37 heures',
      'weekly_hours',
      37,
      null,
      5,
      7.4,
      7.4,
      7.4,
      7.4,
      7.4,
      0,
      0,
      false
    ),
    (
      target_organization_id,
      '39H',
      'Temps plein 39 heures',
      'weekly_hours',
      39,
      null,
      5,
      7.8,
      7.8,
      7.8,
      7.8,
      7.8,
      0,
      0,
      false
    ),
    (
      target_organization_id,
      '40H',
      'Temps plein 40 heures',
      'weekly_hours',
      40,
      null,
      5,
      8,
      8,
      8,
      8,
      8,
      0,
      0,
      false
    ),
    (
      target_organization_id,
      'FORFAIT_218',
      'Forfait annuel 218 jours',
      'annual_days',
      null,
      218,
      5,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      false
    ),
    (
      target_organization_id,
      'FORFAIT_220',
      'Forfait annuel 220 jours',
      'annual_days',
      null,
      220,
      5,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      false
    ),
    (
      target_organization_id,
      'FORFAIT_210',
      'Forfait annuel 210 jours',
      'annual_days',
      null,
      210,
      5,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      false
    )
  on conflict (organization_id, code) do nothing;

  insert into public.hr_absence_types (
    organization_id,
    code,
    name,
    category,
    unit,
    reduces_capacity,
    requires_manager_approval,
    requires_hr_review,
    hr_review_is_blocking,
    requires_document,
    is_paid,
    color,
    display_order
  )
  values
    (
      target_organization_id,
      'CP',
      'Congés payés',
      'leave',
      'day',
      true,
      true,
      true,
      false,
      false,
      true,
      '#0EA5E9',
      10
    ),
    (
      target_organization_id,
      'RTT',
      'Réduction du temps de travail',
      'rtt',
      'day',
      true,
      true,
      true,
      false,
      false,
      true,
      '#8B5CF6',
      20
    ),
    (
      target_organization_id,
      'MALADIE',
      'Maladie',
      'sickness',
      'day',
      true,
      true,
      true,
      false,
      true,
      true,
      '#EF4444',
      30
    ),
    (
      target_organization_id,
      'FORMATION',
      'Formation',
      'training',
      'day',
      true,
      true,
      true,
      false,
      false,
      true,
      '#10B981',
      40
    ),
    (
      target_organization_id,
      'TELETRAVAIL',
      'Télétravail',
      'remote_work',
      'day',
      false,
      true,
      true,
      false,
      false,
      true,
      '#14B8A6',
      50
    ),
    (
      target_organization_id,
      'DEPLACEMENT',
      'Déplacement professionnel',
      'business_trip',
      'day',
      false,
      true,
      true,
      false,
      false,
      true,
      '#F59E0B',
      60
    ),
    (
      target_organization_id,
      'SANS_SOLDE',
      'Congé sans solde',
      'unpaid_leave',
      'day',
      true,
      true,
      true,
      false,
      false,
      false,
      '#64748B',
      70
    ),
    (
      target_organization_id,
      'MATERNITE',
      'Congé maternité',
      'maternity',
      'day',
      true,
      true,
      true,
      false,
      true,
      true,
      '#EC4899',
      80
    ),
    (
      target_organization_id,
      'PATERNITE',
      'Congé paternité',
      'paternity',
      'day',
      true,
      true,
      true,
      false,
      true,
      true,
      '#6366F1',
      90
    ),
    (
      target_organization_id,
      'EVT_FAMILIAL',
      'Évènement familial',
      'family_event',
      'day',
      true,
      true,
      true,
      false,
      true,
      true,
      '#F97316',
      100
    )
  on conflict (organization_id, code) do nothing;

  insert into public.hr_holiday_calendars (
    organization_id,
    code,
    name,
    country_code,
    is_default
  )
  values (
    target_organization_id,
    'FR_DEFAULT',
    'France - calendrier principal',
    'FR',
    true
  )
  on conflict (organization_id, code) do nothing;
end;
$$;

create or replace function
public.seed_default_hr_charge_profiles(
  target_organization_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.hr_employer_charge_profiles (
    organization_id,
    code,
    name,
    description,
    charge_rate,
    is_default,
    is_system_preset,
    display_order
  )
  values
    (
      target_organization_id,
      'CUSTOM',
      'Saisie manuelle',
      'Taux libre défini par l’entreprise.',
      0,
      false,
      true,
      10
    ),
    (
      target_organization_id,
      'ESTIMATE_25',
      'Estimation légère — 25 %',
      'Hypothèse indicative de pilotage.',
      0.25,
      false,
      true,
      20
    ),
    (
      target_organization_id,
      'ESTIMATE_35',
      'Estimation intermédiaire — 35 %',
      'Hypothèse indicative de pilotage.',
      0.35,
      false,
      true,
      30
    ),
    (
      target_organization_id,
      'ESTIMATE_42',
      'Estimation standard — 42 %',
      'Hypothèse par défaut modifiable.',
      0.42,
      true,
      true,
      40
    ),
    (
      target_organization_id,
      'ESTIMATE_45',
      'Estimation renforcée — 45 %',
      'Hypothèse indicative de pilotage.',
      0.45,
      false,
      true,
      50
    ),
    (
      target_organization_id,
      'ESTIMATE_50',
      'Estimation prudente — 50 %',
      'Hypothèse haute intégrant une marge de prudence.',
      0.50,
      false,
      true,
      60
    )
  on conflict (
    organization_id,
    code
  )
  do nothing;
end;
$$;

create or replace function public.set_finance_expense_report_number()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  report_year integer := extract(year from coalesce(new.expense_month, current_date))::integer;
  next_sequence integer;
begin
  if nullif(btrim(coalesce(new.report_number, '')), '') is not null then return new; end if;
  perform pg_advisory_xact_lock(hashtext(new.organization_id::text || ':NDF:' || report_year::text));
  select coalesce(max((regexp_match(report_number, '^NDF-' || report_year::text || '-([0-9]+)$'))[1]::integer), 0) + 1
    into next_sequence
  from public.finance_expense_reports
  where organization_id = new.organization_id;
  new.report_number := 'NDF-' || report_year::text || '-' || lpad(next_sequence::text, 4, '0');
  return new;
end;
$$;

create or replace function public.set_hr_absence_calculation()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  calculation record;
begin
  select *
  into calculation
  from public.calculate_hr_absence_amount(
    new.employee_id,
    new.start_date,
    new.end_date,
    new.start_period,
    new.end_period
  );

  new.calendar_days :=
    calculation.calendar_days;

  new.working_days :=
    calculation.working_days;

  new.holiday_days :=
    calculation.holiday_days;

  new.non_working_days :=
    calculation.non_working_days;

  new.requested_amount :=
    calculation.requested_amount;

  new.holiday_calendar_id :=
    calculation.holiday_calendar_id;

  new.work_schedule_id :=
    calculation.work_schedule_id;

  new.contract_type_id :=
    calculation.contract_type_id;

  new.calculation_details :=
    calculation.calculation_details;

  return new;
end;
$$;

create or replace function public.set_hr_absence_request_archived(
  target_request_id uuid,
  archived boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target_organization_id uuid;
begin
  select request.organization_id
  into target_organization_id
  from public.hr_absence_requests request
  where request.id = target_request_id;

  if target_organization_id is null then
    raise exception
      'La demande d’absence est introuvable.';
  end if;

  if not public.has_organization_role(
    target_organization_id,
    array[
      'owner',
      'admin',
      'super_admin',
      'rh',
      'hr',
      'direction'
    ]
  ) then
    raise exception
      'Vous ne disposez pas des droits nécessaires.';
  end if;

  update public.hr_absence_requests
  set
    is_archived = archived,

    archived_at =
      case
        when archived then now()
        else null
      end,

    archived_by =
      case
        when archived then auth.uid()
        else null
      end,

    updated_by = auth.uid(),

    updated_at = now()
  where id = target_request_id;
end;
$$;

create or replace function public.set_hr_absence_workflow_dates()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'submitted'
      and new.submitted_at is null
    then
      new.submitted_at = now();
    end if;

    return new;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'submitted' then
      new.submitted_at = coalesce(
        new.submitted_at,
        now()
      );
    end if;

    if new.status = 'manager_approved' then
      new.manager_reviewed_at = coalesce(
        new.manager_reviewed_at,
        now()
      );
    end if;

    if new.status = 'approved' then
      new.approved_at = coalesce(
        new.approved_at,
        now()
      );
    end if;

    if new.status = 'rejected' then
      new.rejected_at = coalesce(
        new.rejected_at,
        now()
      );
    end if;

    if new.status = 'cancelled' then
      new.cancelled_at = coalesce(
        new.cancelled_at,
        now()
      );
    end if;
  end if;

  return new;
end;
$$;

create function public.set_hr_employee_archived(
  target_employee_id uuid,
  archived boolean
)
returns table (
  employee_id uuid,
  employment_status text,
  is_active boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  current_employee public.hr_employees%rowtype;
begin
  if auth.uid() is null then
    raise exception
      'Vous devez être authentifié.';
  end if;

  select *
  into current_employee
  from public.hr_employees employee
  where employee.id = target_employee_id
  for update;

  if not found then
    raise exception
      'Le collaborateur demandé est introuvable.';
  end if;

  if not public.has_organization_role(
    current_employee.organization_id,
    array[
      'owner',
      'admin',
      'super_admin',
      'rh',
      'hr',
      'direction'
    ]
  ) then
    raise exception
      'Vous ne disposez pas des droits nécessaires.';
  end if;

  update public.hr_employees
  set
    employment_status =
      case
        when archived then 'archived'
        else 'active'
      end,

    is_active = not archived,

    updated_by = auth.uid(),
    updated_at = now()

  where id = target_employee_id;

  if archived then
    update public.hr_employee_contracts
    set
      status = 'archived',
      is_active = false,
      updated_by = auth.uid(),
      updated_at = now()
    where employee_id = target_employee_id
      and organization_id =
          current_employee.organization_id
      and is_active = true;
  end if;

  return query
  select
    employee.id,
    employee.employment_status,
    employee.is_active
  from public.hr_employees employee
  where employee.id = target_employee_id;
end;
$$;

create or replace function public.set_hr_employee_number()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.employee_number is null
     or length(trim(new.employee_number)) = 0 then
    new.employee_number :=
      public.generate_hr_employee_number(new.organization_id);
  end if;

  return new;
end;
$$;

create or replace function public.set_project_financial_derived_values()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.pca_amount := greatest(0, coalesce(new.invoiced_amount, 0) - coalesce(new.production_amount, 0));
  new.unbilled_revenue_amount := greatest(0, coalesce(new.production_amount, 0) - coalesce(new.invoiced_amount, 0));
  new.period_margin_amount := coalesce(new.production_amount, 0) - coalesce(new.actual_cost, 0);
  new.period_margin_percent := case when coalesce(new.production_amount, 0) = 0 then 0 else round(((new.production_amount - new.actual_cost) / new.production_amount) * 100, 4) end;
  new.outstanding_amount := greatest(0, coalesce(new.invoiced_amount, 0) - coalesce(new.collected_amount, 0));
  new.cash_outflow_amount := coalesce(new.actual_cost, 0) + coalesce(new.purchase_amount, 0) + coalesce(new.expense_amount, 0);
  if new.period_start is not null and new.payment_terms_days is not null and new.next_invoice_date is null then
    new.next_invoice_date := (new.period_start + make_interval(days => new.payment_terms_days))::date;
  end if;
  if new.invoice_date is not null and new.invoice_due_date is null then
    new.invoice_due_date := (new.invoice_date + make_interval(days => coalesce(new.payment_terms_days, 30)))::date;
  end if;
  if coalesce(new.outstanding_amount, 0) <= 0 and coalesce(new.collected_amount, 0) > 0 then
    new.collection_status := 'collected';
  elsif new.invoice_due_date is not null and new.invoice_due_date < current_date and coalesce(new.outstanding_amount, 0) > 0 and new.collection_status = 'not_due' then
    new.collection_status := 'due';
  end if;
  return new;
end;
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.sync_expense_report_totals()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.recalculate_expense_report_totals(old.report_id);
    return old;
  end if;
  if tg_op = 'UPDATE' and old.report_id is distinct from new.report_id then
    perform public.recalculate_expense_report_totals(old.report_id);
  end if;
  perform public.recalculate_expense_report_totals(new.report_id);
  return new;
end;
$$;

create or replace function public.sync_hr_absence_request_balance()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  selected_balance_id uuid;
begin
  if tg_op = 'DELETE' then
    if old.balance_id is not null then
      perform
        public.recalculate_hr_absence_balance(
          old.balance_id
        );
    end if;

    return old;
  end if;

  selected_balance_id :=
    public.ensure_hr_absence_balance(
      new.id
    );

  if old.balance_id is not null
    and old.balance_id is distinct from
      selected_balance_id
  then
    perform
      public.recalculate_hr_absence_balance(
        old.balance_id
      );
  end if;

  if selected_balance_id is not null then
    perform
      public.recalculate_hr_absence_balance(
        selected_balance_id
      );
  end if;

  return new;
end;
$$;

create or replace function public.sync_project_from_opportunity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  source_row jsonb;
  opportunity_year integer;
  opportunity_sequence integer;
  estimated_amount numeric;
begin
  if new.source_id is null or to_regclass('public.prospects') is null then
    return new;
  end if;

  execute 'select to_jsonb(p) from public.prospects p where p.id = $1 and p.organization_id = $2 limit 1'
    into source_row using new.source_id, new.organization_id;

  if source_row is null then
    return new;
  end if;

  opportunity_year := coalesce(
    case when coalesce(source_row ->> 'created_at', '') ~ '^[0-9]{4}-' then substring(source_row ->> 'created_at' from 1 for 4)::integer end,
    extract(year from coalesce(new.start_date, current_date))::integer
  );
  opportunity_sequence := case
    when coalesce(source_row ->> 'opp_number', '') ~ '^[0-9]+$' then (source_row ->> 'opp_number')::integer
    else null
  end;
  estimated_amount := coalesce(
    case when coalesce(source_row ->> 'montant', '') ~ '^[0-9]+([.,][0-9]+)?$' then replace(source_row ->> 'montant', ',', '.')::numeric end,
    case when coalesce(source_row ->> 'ca_estime_k€', '') ~ '^[0-9]+([.,][0-9]+)?$' then replace(source_row ->> 'ca_estime_k€', ',', '.')::numeric * 1000 end,
    case when coalesce(source_row ->> 'ca_estime', '') ~ '^[0-9]+([.,][0-9]+)?$' then replace(source_row ->> 'ca_estime', ',', '.')::numeric end
  );

  new.opportunity_id := new.source_id;
  new.opportunity_number := coalesce(
    nullif(new.opportunity_number, ''),
    nullif(new.source_reference, ''),
    case when opportunity_sequence is not null then 'OPP-' || opportunity_year::text || '-' || lpad(opportunity_sequence::text, 4, '0') end
  );
  new.source_reference := coalesce(nullif(new.source_reference, ''), new.opportunity_number);
  new.source_type := coalesce(nullif(new.source_type, ''), 'opportunity');
  new.name := coalesce(nullif(new.name, ''), nullif(source_row ->> 'titre', ''), 'Projet issu de l''opportunité');
  new.ordered_budget := case when coalesce(new.ordered_budget, 0) = 0 then coalesce(estimated_amount, 0) else new.ordered_budget end;
  new.sold_amount := case when coalesce(new.sold_amount, 0) = 0 then estimated_amount else new.sold_amount end;
  new.source_snapshot := source_row;
  new.source_sync_status := 'synchronized';
  new.source_sync_at := now();
  return new;
end;
$$;

create function public.update_hr_absence_request_status_dynamic(
  target_request_id uuid,
  next_status text,
  actor_user_id uuid default null,
  action_comment text default null
)
returns table (
  organization_id uuid,
  previous_status text,
  final_status text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  target_organization_id uuid;
  current_status text;
  set_clause text;
  update_sql text;
begin
  select request.organization_id, request.status
  into target_organization_id, current_status
  from public.hr_absence_requests request
  where request.id = target_request_id
  for update;

  if target_organization_id is null then
    raise exception 'Demande d''absence introuvable : %', target_request_id;
  end if;

  set_clause := format('status = %L', next_status);

  if public.hr_absence_request_has_column('updated_at') then
    set_clause := set_clause || ', updated_at = now()';
  end if;

  if actor_user_id is not null and public.hr_absence_request_has_column('updated_by') then
    set_clause := set_clause || format(', updated_by = %L::uuid', actor_user_id);
  end if;

  if next_status = 'manager_approved' then
    if public.hr_absence_request_has_column('manager_approved_at') then
      set_clause := set_clause || ', manager_approved_at = now()';
    end if;

    if public.hr_absence_request_has_column('manager_comment') then
      set_clause := set_clause || format(', manager_comment = %L', nullif(coalesce(action_comment, ''), ''));
    end if;
  elsif next_status = 'approved' then
    if public.hr_absence_request_has_column('approved_at') then
      set_clause := set_clause || ', approved_at = now()';
    end if;

    if public.hr_absence_request_has_column('hr_comment') then
      set_clause := set_clause || format(', hr_comment = %L', nullif(coalesce(action_comment, ''), ''));
    end if;
  elsif next_status = 'rejected' then
    if public.hr_absence_request_has_column('rejected_at') then
      set_clause := set_clause || ', rejected_at = now()';
    end if;

    if public.hr_absence_request_has_column('manager_comment') then
      set_clause := set_clause || format(', manager_comment = coalesce(manager_comment, %L)', nullif(coalesce(action_comment, ''), ''));
    end if;

    if public.hr_absence_request_has_column('hr_comment') then
      set_clause := set_clause || format(', hr_comment = coalesce(hr_comment, %L)', nullif(coalesce(action_comment, ''), ''));
    end if;
  end if;

  update_sql := format(
    'update public.hr_absence_requests set %s where id = %L::uuid',
    set_clause,
    target_request_id
  );

  execute update_sql;

  organization_id := target_organization_id;
  previous_status := current_status;
  final_status := next_status;

  return next;
end;
$$;

create or replace function public.update_hr_absence_request_status_dynamic_v6(
  target_request_id uuid,
  next_status text,
  actor_user_id uuid default null,
  action_comment text default null
)
returns table (
  organization_id uuid,
  previous_status text,
  final_status text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  request_organization_id uuid;
  request_previous_status text;
  request_final_status text;
  set_clause text := 'status = $1';
begin
  select request.organization_id, request.status
  into request_organization_id, request_previous_status
  from public.hr_absence_requests request
  where request.id = target_request_id
  for update;

  if request_organization_id is null then
    raise exception 'Demande d’absence introuvable.';
  end if;

  if public.hr_absence_request_has_column('updated_at') then
    set_clause := set_clause || ', updated_at = now()';
  end if;

  if public.hr_absence_request_has_column('updated_by') then
    set_clause := set_clause || ', updated_by = $2';
  end if;

  if next_status = 'manager_approved' then
    if public.hr_absence_request_has_column('manager_approved_at') then
      set_clause := set_clause || ', manager_approved_at = now()';
    end if;
    if public.hr_absence_request_has_column('manager_comment') then
      set_clause := set_clause || ', manager_comment = coalesce($4, manager_comment)';
    end if;
  end if;

  if next_status = 'approved' then
    if public.hr_absence_request_has_column('approved_at') then
      set_clause := set_clause || ', approved_at = now()';
    end if;
    if public.hr_absence_request_has_column('hr_comment') then
      set_clause := set_clause || ', hr_comment = coalesce($4, hr_comment)';
    end if;
  end if;

  if next_status = 'rejected' then
    if public.hr_absence_request_has_column('rejected_at') then
      set_clause := set_clause || ', rejected_at = now()';
    end if;
    if public.hr_absence_request_has_column('manager_comment') then
      set_clause := set_clause || ', manager_comment = coalesce($4, manager_comment)';
    end if;
    if public.hr_absence_request_has_column('hr_comment') then
      set_clause := set_clause || ', hr_comment = coalesce($4, hr_comment)';
    end if;
  end if;

  execute format(
    'update public.hr_absence_requests set %s where id = $3 returning status',
    set_clause
  )
  using next_status, actor_user_id, target_request_id, action_comment
  into request_final_status;

  organization_id := request_organization_id;
  previous_status := request_previous_status;
  final_status := request_final_status;
  return next;
end;
$$;

create function public.update_hr_employee_with_contract(
  target_employee_id uuid,
  changes jsonb
)
returns table (
  employee_id uuid,
  employee_number text,
  contract_id uuid
)
language plpgsql
security definer
set search_path = public
as $$
declare
  current_employee public.hr_employees%rowtype;
  current_contract public.hr_employee_contracts%rowtype;

  selected_site_id uuid;
  selected_department_id uuid;
  selected_job_id uuid;
  selected_function_id uuid;
  selected_manager_id uuid;

  selected_contract_type_id uuid;
  selected_work_schedule_id uuid;
  selected_charge_profile_id uuid;

  updated_contract_id uuid;
begin
  if auth.uid() is null then
    raise exception
      'Vous devez être authentifié.';
  end if;

  select *
  into current_employee
  from public.hr_employees employee
  where employee.id = target_employee_id
  for update;

  if not found then
    raise exception
      'Le collaborateur demandé est introuvable.';
  end if;

  if not public.has_organization_role(
    current_employee.organization_id,
    array[
      'owner',
      'admin',
      'super_admin',
      'rh',
      'hr',
      'direction'
    ]
  ) then
    raise exception
      'Vous ne disposez pas des droits nécessaires.';
  end if;

  select *
  into current_contract
  from public.hr_employee_contracts contract
  where contract.employee_id = target_employee_id
    and contract.organization_id =
        current_employee.organization_id
    and contract.is_primary = true
    and contract.is_active = true
  order by contract.created_at desc
  limit 1
  for update;

  -- ==========================================================
  -- Référentiels collaborateurs
  -- ==========================================================

  selected_site_id :=
    case
      when changes ? 'site_id'
      then nullif(changes ->> 'site_id', '')::uuid
      else current_employee.site_id
    end;

  selected_department_id :=
    case
      when changes ? 'department_id'
      then nullif(
        changes ->> 'department_id',
        ''
      )::uuid
      else current_employee.department_id
    end;

  selected_job_id :=
    case
      when changes ? 'job_id'
      then nullif(changes ->> 'job_id', '')::uuid
      else current_employee.job_id
    end;

  selected_function_id :=
    case
      when changes ? 'function_id'
      then nullif(
        changes ->> 'function_id',
        ''
      )::uuid
      else current_employee.function_id
    end;

  selected_manager_id :=
    case
      when changes ? 'manager_id'
      then nullif(changes ->> 'manager_id', '')::uuid
      else current_employee.manager_employee_id
    end;

  if selected_site_id is not null
     and not exists (
       select 1
       from public.hr_sites site
       where site.id = selected_site_id
         and site.organization_id =
             current_employee.organization_id
         and site.is_active = true
     ) then
    raise exception
      'Le site sélectionné est invalide.';
  end if;

  if selected_department_id is not null
     and not exists (
       select 1
       from public.hr_departments department
       where department.id =
             selected_department_id
         and department.organization_id =
             current_employee.organization_id
         and department.is_active = true
     ) then
    raise exception
      'Le département sélectionné est invalide.';
  end if;

  if selected_job_id is not null
     and not exists (
       select 1
       from public.hr_jobs job
       where job.id = selected_job_id
         and job.organization_id =
             current_employee.organization_id
         and job.is_active = true
     ) then
    raise exception
      'Le métier sélectionné est invalide.';
  end if;

  if selected_function_id is not null
     and not exists (
       select 1
       from public.hr_functions function_row
       where function_row.id =
             selected_function_id
         and function_row.organization_id =
             current_employee.organization_id
         and function_row.is_active = true
     ) then
    raise exception
      'La fonction sélectionnée est invalide.';
  end if;

  if selected_manager_id = target_employee_id then
    raise exception
      'Un collaborateur ne peut pas être son propre manager.';
  end if;

  if selected_manager_id is not null
     and not exists (
       select 1
       from public.hr_employees manager
       where manager.id = selected_manager_id
         and manager.organization_id =
             current_employee.organization_id
         and manager.is_active = true
     ) then
    raise exception
      'Le manager sélectionné est invalide.';
  end if;

  -- ==========================================================
  -- Contrôles métier
  -- ==========================================================

  if changes ? 'first_name'
     and length(
       trim(changes ->> 'first_name')
     ) = 0 then
    raise exception
      'Le prénom est obligatoire.';
  end if;

  if changes ? 'last_name'
     and length(
       trim(changes ->> 'last_name')
     ) = 0 then
    raise exception
      'Le nom est obligatoire.';
  end if;

  if changes ? 'professional_email'
     and nullif(
       trim(changes ->> 'professional_email'),
       ''
     ) is not null
     and exists (
       select 1
       from public.hr_employees employee
       where employee.organization_id =
             current_employee.organization_id
         and employee.id <> target_employee_id
         and lower(employee.professional_email) =
             lower(
               trim(
                 changes ->> 'professional_email'
               )
             )
     ) then
    raise exception
      'Cette adresse email professionnelle est déjà utilisée.';
  end if;

  -- ==========================================================
  -- Mise à jour du collaborateur
  -- ==========================================================

  update public.hr_employees
  set
    title =
      case
        when changes ? 'title'
        then nullif(
          trim(changes ->> 'title'),
          ''
        )
        else title
      end,

    first_name =
      case
        when changes ? 'first_name'
        then trim(changes ->> 'first_name')
        else first_name
      end,

    last_name =
      case
        when changes ? 'last_name'
        then trim(changes ->> 'last_name')
        else last_name
      end,

    preferred_name =
      case
        when changes ? 'preferred_name'
        then nullif(
          trim(changes ->> 'preferred_name'),
          ''
        )
        else preferred_name
      end,

    professional_email =
      case
        when changes ? 'professional_email'
        then nullif(
          lower(
            trim(
              changes ->> 'professional_email'
            )
          ),
          ''
        )
        else professional_email
      end,

    professional_phone =
      case
        when changes ? 'professional_phone'
        then nullif(
          trim(
            changes ->> 'professional_phone'
          ),
          ''
        )
        else professional_phone
      end,

    personal_email =
      case
        when changes ? 'personal_email'
        then nullif(
          lower(
            trim(
              changes ->> 'personal_email'
            )
          ),
          ''
        )
        else personal_email
      end,

    personal_phone =
      case
        when changes ? 'personal_phone'
        then nullif(
          trim(changes ->> 'personal_phone'),
          ''
        )
        else personal_phone
      end,

    arrival_date =
      case
        when changes ? 'arrival_date'
        then nullif(
          changes ->> 'arrival_date',
          ''
        )::date
        else arrival_date
      end,

    departure_date =
      case
        when changes ? 'departure_date'
        then nullif(
          changes ->> 'departure_date',
          ''
        )::date
        else departure_date
      end,

    experience_years =
      case
        when changes ? 'experience_years'
        then coalesce(
          nullif(
            changes ->> 'experience_years',
            ''
          )::numeric,
          0
        )
        else experience_years
      end,

    employment_status =
      case
        when changes ? 'employment_status'
        then changes ->> 'employment_status'
        else employment_status
      end,

    site_id = selected_site_id,
    department_id = selected_department_id,
    job_id = selected_job_id,
    function_id = selected_function_id,
    manager_employee_id = selected_manager_id,

    comments =
      case
        when changes ? 'comments'
        then nullif(
          trim(changes ->> 'comments'),
          ''
        )
        else comments
      end,

    updated_by = auth.uid(),
    updated_at = now()

  where id = target_employee_id;

  -- ==========================================================
  -- Mise à jour du contrat principal
  -- ==========================================================

  if current_contract.id is not null then
    selected_contract_type_id :=
      case
        when changes ? 'contract_type_id'
        then nullif(
          changes ->> 'contract_type_id',
          ''
        )::uuid
        else current_contract.contract_type_id
      end;

    selected_work_schedule_id :=
      case
        when changes ? 'work_schedule_id'
        then nullif(
          changes ->> 'work_schedule_id',
          ''
        )::uuid
        else current_contract.work_schedule_id
      end;

    selected_charge_profile_id :=
      case
        when changes ?
             'employer_charge_profile_id'
        then nullif(
          changes ->>
          'employer_charge_profile_id',
          ''
        )::uuid
        else
          current_contract.employer_charge_profile_id
      end;

    if selected_contract_type_id is not null
       and not exists (
         select 1
         from public.hr_contract_types contract_type
         where contract_type.id =
               selected_contract_type_id
           and contract_type.organization_id =
               current_employee.organization_id
           and contract_type.is_active = true
       ) then
      raise exception
        'Le type de contrat sélectionné est invalide.';
    end if;

    if selected_work_schedule_id is not null
       and not exists (
         select 1
         from public.hr_work_schedules schedule
         where schedule.id =
               selected_work_schedule_id
           and schedule.organization_id =
               current_employee.organization_id
           and schedule.is_active = true
       ) then
      raise exception
        'Le rythme de travail sélectionné est invalide.';
    end if;

    if selected_charge_profile_id is not null
       and not exists (
         select 1
         from public.hr_employer_charge_profiles profile
         where profile.id =
               selected_charge_profile_id
           and profile.organization_id =
               current_employee.organization_id
           and profile.is_active = true
       ) then
      raise exception
        'Le profil de charges est invalide.';
    end if;

    update public.hr_employee_contracts
    set
      contract_type_id =
        selected_contract_type_id,

      work_schedule_id =
        selected_work_schedule_id,

      start_date =
        case
          when changes ? 'contract_start_date'
          then nullif(
            changes ->> 'contract_start_date',
            ''
          )::date
          else start_date
        end,

      end_date =
        case
          when changes ? 'contract_end_date'
          then nullif(
            changes ->> 'contract_end_date',
            ''
          )::date
          else end_date
        end,

      status =
        case
          when changes ? 'contract_status'
          then changes ->> 'contract_status'
          else status
        end,

      employment_status =
        case
          when changes ?
               'contract_employment_status'
          then changes ->>
               'contract_employment_status'
          else employment_status
        end,

      working_time_type =
        case
          when changes ? 'working_time_type'
          then changes ->> 'working_time_type'
          else working_time_type
        end,

      activity_rate =
        case
          when changes ? 'activity_rate'
          then nullif(
            changes ->> 'activity_rate',
            ''
          )::numeric
          else activity_rate
        end,

      weekly_hours =
        case
          when changes ? 'weekly_hours'
          then nullif(
            changes ->> 'weekly_hours',
            ''
          )::numeric
          else weekly_hours
        end,

      annual_working_days =
        case
          when changes ? 'annual_working_days'
          then nullif(
            changes ->> 'annual_working_days',
            ''
          )::integer
          else annual_working_days
        end,

      daily_working_hours =
        case
          when changes ? 'daily_working_hours'
          then nullif(
            changes ->> 'daily_working_hours',
            ''
          )::numeric
          else daily_working_hours
        end,

      compensation_mode =
        case
          when changes ? 'compensation_mode'
          then changes ->> 'compensation_mode'
          else compensation_mode
        end,

      annual_gross_salary =
        case
          when changes ? 'annual_gross_salary'
          then nullif(
            changes ->> 'annual_gross_salary',
            ''
          )::numeric
          else annual_gross_salary
        end,

      employer_charge_profile_id =
        selected_charge_profile_id,

      employer_charge_rate =
        case
          when changes ? 'employer_charge_rate'
          then coalesce(
            nullif(
              changes ->> 'employer_charge_rate',
              ''
            )::numeric,
            0
          )
          else employer_charge_rate
        end,

      external_daily_rate =
        case
          when changes ? 'external_daily_rate'
          then nullif(
            changes ->> 'external_daily_rate',
            ''
          )::numeric
          else external_daily_rate
        end,

      external_hourly_rate =
        case
          when changes ? 'external_hourly_rate'
          then nullif(
            changes ->> 'external_hourly_rate',
            ''
          )::numeric
          else external_hourly_rate
        end,

      external_overhead_rate =
        case
          when changes ?
               'external_overhead_rate'
          then coalesce(
            nullif(
              changes ->
              'external_overhead_rate',
              'null'::jsonb
            )::text::numeric,
            0
          )
          else external_overhead_rate
        end,

      comments =
        case
          when changes ? 'contract_comments'
          then nullif(
            trim(
              changes ->> 'contract_comments'
            ),
            ''
          )
          else comments
        end,

      updated_by = auth.uid(),
      updated_at = now()

    where id = current_contract.id

    returning id
    into updated_contract_id;
  end if;

  return query
  select
    current_employee.id,
    current_employee.employee_number,
    updated_contract_id;
end;
$$;

create or replace function public.validate_hr_absence_request_periods()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.start_date = new.end_date then
    if (
      new.start_period = 'morning'
      and new.end_period = 'afternoon'
    ) then
      raise exception
        'Une demande sur une seule journée ne peut pas commencer le matin et se terminer uniquement après-midi.';
    end if;

    if (
      new.start_period = 'afternoon'
      and new.end_period = 'morning'
    ) then
      raise exception
        'La période de fin ne peut pas précéder la période de début.';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.validate_hr_absence_request_scope()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  employee_organization_id uuid;
  absence_type_organization_id uuid;
  balance_organization_id uuid;
  balance_employee_id uuid;
  balance_absence_type_id uuid;
  manager_organization_id uuid;
begin
  select employee.organization_id
  into employee_organization_id
  from public.hr_employees employee
  where employee.id = new.employee_id;

  if employee_organization_id is null then
    raise exception
      'Le collaborateur sélectionné est introuvable.';
  end if;

  if employee_organization_id <> new.organization_id then
    raise exception
      'Le collaborateur ne appartient pas à cette organisation.';
  end if;

  select absence_type.organization_id
  into absence_type_organization_id
  from public.hr_absence_types absence_type
  where absence_type.id = new.absence_type_id;

  if absence_type_organization_id is null then
    raise exception
      'Le type absence sélectionné est introuvable.';
  end if;

  if absence_type_organization_id <> new.organization_id then
    raise exception
      'Le type absence ne appartient pas à cette organisation.';
  end if;

  if new.balance_id is not null then
    select
      balance.organization_id,
      balance.employee_id,
      balance.absence_type_id
    into
      balance_organization_id,
      balance_employee_id,
      balance_absence_type_id
    from public.hr_absence_balances balance
    where balance.id = new.balance_id;

    if balance_organization_id is null then
      raise exception
        'Le solde sélectionné est introuvable.';
    end if;

    if balance_organization_id <> new.organization_id then
      raise exception
        'Le solde ne appartient pas à cette organisation.';
    end if;

    if balance_employee_id <> new.employee_id then
      raise exception
        'Le solde ne correspond pas au collaborateur sélectionné.';
    end if;

    if balance_absence_type_id <> new.absence_type_id then
      raise exception
        'Le solde ne correspond pas au type absence sélectionné.';
    end if;
  end if;

  if new.manager_employee_id is not null then
    select manager.organization_id
    into manager_organization_id
    from public.hr_employees manager
    where manager.id = new.manager_employee_id;

    if manager_organization_id is null then
      raise exception
        'Le manager sélectionné est introuvable.';
    end if;

    if manager_organization_id <> new.organization_id then
      raise exception
        'Le manager ne appartient pas à cette organisation.';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.validate_hr_absence_status_transition()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if tg_op <> 'UPDATE' then
    return new;
  end if;

  if new.status = old.status then
    return new;
  end if;

  if old.status = 'draft'
    and new.status in (
      'submitted',
      'cancelled'
    )
  then
    return new;
  end if;

  if old.status = 'submitted'
    and new.status in (
      'manager_approved',
      'rejected',
      'cancelled'
    )
  then
    return new;
  end if;

  if old.status = 'manager_approved'
    and new.status in (
      'approved',
      'rejected',
      'cancelled'
    )
  then
    return new;
  end if;

  if old.status = 'rejected'
    and new.status = 'draft'
  then
    return new;
  end if;

  raise exception
    'Transition de statut interdite : % vers %.',
    old.status,
    new.status;
end;
$$;

create or replace function public.validate_hr_employee_contract_relations()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public.hr_employees employee
    where employee.id = new.employee_id
      and employee.organization_id = new.organization_id
  ) then
    raise exception
      'Le collaborateur ne correspond pas à l''organisation.';
  end if;

  if new.contract_type_id is not null
     and not exists (
       select 1
       from public.hr_contract_types contract_type
       where contract_type.id = new.contract_type_id
         and contract_type.organization_id = new.organization_id
     ) then
    raise exception
      'Le type de contrat ne correspond pas à l''organisation.';
  end if;

  if new.work_schedule_id is not null
     and not exists (
       select 1
       from public.hr_work_schedules work_schedule
       where work_schedule.id = new.work_schedule_id
         and work_schedule.organization_id = new.organization_id
     ) then
    raise exception
      'Le rythme de travail ne correspond pas à l''organisation.';
  end if;

  return new;
end;
$$;

create or replace function public.validate_hr_employee_relations()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.site_id is not null
     and not exists (
       select 1
       from public.hr_sites site
       where site.id = new.site_id
         and site.organization_id = new.organization_id
     ) then
    raise exception
      'Le site sélectionné ne correspond pas à l''organisation.';
  end if;

  if new.department_id is not null
     and not exists (
       select 1
       from public.hr_departments department
       where department.id = new.department_id
         and department.organization_id = new.organization_id
     ) then
    raise exception
      'Le département sélectionné ne correspond pas à l''organisation.';
  end if;

  if new.job_id is not null
     and not exists (
       select 1
       from public.hr_jobs job
       where job.id = new.job_id
         and job.organization_id = new.organization_id
     ) then
    raise exception
      'Le métier sélectionné ne correspond pas à l''organisation.';
  end if;

  if new.function_id is not null
     and not exists (
       select 1
       from public.hr_functions function_row
       where function_row.id = new.function_id
         and function_row.organization_id = new.organization_id
     ) then
    raise exception
      'La fonction sélectionnée ne correspond pas à l''organisation.';
  end if;

  if new.manager_employee_id is not null
     and not exists (
       select 1
       from public.hr_employees manager
       where manager.id = new.manager_employee_id
         and manager.organization_id = new.organization_id
     ) then
    raise exception
      'Le manager sélectionné ne correspond pas à l''organisation.';
  end if;

  return new;
end;
$$;

-- Views.
CREATE VIEW "public"."hr_absence_request_overview" WITH (security_invoker=true) AS
 SELECT request.id,
    request.organization_id,
    request.employee_id,
    employee.employee_number,
    employee.first_name,
    employee.last_name,
    employee.photo_url,
    employee.professional_email,
    concat_ws(' '::text, NULLIF(TRIM(BOTH FROM employee.first_name), ''::text), NULLIF(TRIM(BOTH FROM employee.last_name), ''::text)) AS employee_name,
    employee.site_id,
    site.name AS site_name,
    site.country_code AS site_country_code,
    employee.department_id,
    department.name AS department_name,
    request.manager_employee_id,
    concat_ws(' '::text, NULLIF(TRIM(BOTH FROM manager.first_name), ''::text), NULLIF(TRIM(BOTH FROM manager.last_name), ''::text)) AS manager_name,
    request.contract_type_id,
    contract_type.name AS contract_type_name,
    request.work_schedule_id,
    work_schedule.name AS work_schedule_name,
    request.holiday_calendar_id,
    holiday_calendar.name AS holiday_calendar_name,
    holiday_calendar.country_code AS holiday_country_code,
    holiday_calendar.region_code AS holiday_region_code,
    request.absence_type_id,
    absence_type.code AS absence_type_code,
    absence_type.name AS absence_type_name,
    absence_type.category AS absence_category,
    absence_type.unit AS absence_unit,
    absence_type.color AS absence_color,
    absence_type.reduces_capacity,
    absence_type.requires_manager_approval,
    absence_type.requires_hr_review,
    absence_type.hr_review_is_blocking,
    absence_type.requires_document,
    absence_type.is_paid,
    request.balance_id,
    request.start_date,
    request.end_date,
    request.start_period,
    request.end_period,
    request.calendar_days,
    request.working_days,
    request.holiday_days,
    request.non_working_days,
    request.requested_amount,
    request.calculation_details,
    request.reason,
    request.employee_comment,
    request.manager_comment,
    request.hr_comment,
    request.document_url,
    request.document_name,
    request.status,
    request.submitted_at,
    request.manager_reviewed_at,
    request.manager_reviewed_by,
    request.hr_reviewed_at,
    request.hr_reviewed_by,
    request.approved_at,
    request.rejected_at,
    request.cancelled_at,
    request.is_archived,
    request.archived_at,
    request.archived_by,
    request.created_at,
    request.updated_at,
    request.created_by,
    request.updated_by,
    balance.period_start AS balance_period_start,
    balance.period_end AS balance_period_end,
    COALESCE(balance.annual_entitlement, (0)::numeric) AS annual_entitlement,
    COALESCE(balance.opening_balance, (0)::numeric) AS opening_balance,
    COALESCE(balance.carried_over_amount, (0)::numeric) AS carried_over_amount,
    COALESCE(balance.accrued_amount, (0)::numeric) AS accrued_amount,
    COALESCE(balance.adjustment_amount, (0)::numeric) AS adjustment_amount,
    COALESCE(balance.consumed_amount, (0)::numeric) AS consumed_amount,
    COALESCE(balance.pending_amount, (0)::numeric) AS pending_amount,
    (((((COALESCE(balance.opening_balance, (0)::numeric) + COALESCE(balance.carried_over_amount, (0)::numeric)) + COALESCE(balance.accrued_amount, (0)::numeric)) + COALESCE(balance.adjustment_amount, (0)::numeric)) - COALESCE(balance.consumed_amount, (0)::numeric)) - COALESCE(balance.pending_amount, (0)::numeric)) AS available_balance
   FROM (((((((((hr_absence_requests request
     JOIN hr_employees employee ON (((employee.id = request.employee_id) AND (employee.organization_id = request.organization_id))))
     JOIN hr_absence_types absence_type ON (((absence_type.id = request.absence_type_id) AND (absence_type.organization_id = request.organization_id))))
     LEFT JOIN hr_employees manager ON (((manager.id = request.manager_employee_id) AND (manager.organization_id = request.organization_id))))
     LEFT JOIN hr_sites site ON (((site.id = employee.site_id) AND (site.organization_id = request.organization_id))))
     LEFT JOIN hr_departments department ON (((department.id = employee.department_id) AND (department.organization_id = request.organization_id))))
     LEFT JOIN hr_contract_types contract_type ON (((contract_type.id = request.contract_type_id) AND (contract_type.organization_id = request.organization_id))))
     LEFT JOIN hr_work_schedules work_schedule ON (((work_schedule.id = request.work_schedule_id) AND (work_schedule.organization_id = request.organization_id))))
     LEFT JOIN hr_holiday_calendars holiday_calendar ON (((holiday_calendar.id = request.holiday_calendar_id) AND (holiday_calendar.organization_id = request.organization_id))))
     LEFT JOIN hr_absence_balances balance ON (((balance.id = request.balance_id) AND (balance.organization_id = request.organization_id))));;

CREATE VIEW "public"."hr_employee_audit_history" AS
 SELECT log.id,
    log.organization_id,
    log.employee_id,
    log.entity_type,
    log.entity_id,
    log.action,
    log.changed_fields,
    log.old_values,
    log.new_values,
    log.performed_by,
    log.performed_at,
    COALESCE(profile.full_name, profile.email, 'Utilisateur inconnu'::text) AS performed_by_name
   FROM (hr_audit_logs log
     LEFT JOIN profiles profile ON ((profile.id = log.performed_by)));;

CREATE VIEW "public"."hr_employee_overview" WITH (security_invoker=true) AS
 SELECT employee.id,
    employee.organization_id,
    employee.user_id,
    employee.employee_number,
    employee.title,
    employee.first_name,
    employee.last_name,
    employee.preferred_name,
    concat_ws(' '::text, NULLIF(TRIM(BOTH FROM employee.first_name), ''::text), NULLIF(TRIM(BOTH FROM employee.last_name), ''::text)) AS full_name,
    employee.professional_email,
    employee.professional_phone,
    employee.photo_url,
    employee.arrival_date,
    employee.departure_date,
    employee.experience_years,
    employee.employment_status,
    employee.profile_visibility,
    employee.is_active,
    site.id AS site_id,
    site.code AS site_code,
    site.name AS site_name,
    department.id AS department_id,
    department.code AS department_code,
    department.name AS department_name,
    job.id AS job_id,
    job.code AS job_code,
    job.name AS job_name,
    function_row.id AS function_id,
    function_row.code AS function_code,
    function_row.name AS function_name,
    manager.id AS manager_id,
    concat_ws(' '::text, NULLIF(TRIM(BOTH FROM manager.first_name), ''::text), NULLIF(TRIM(BOTH FROM manager.last_name), ''::text)) AS manager_name,
    contract.id AS primary_contract_id,
    contract.start_date AS contract_start_date,
    contract.end_date AS contract_end_date,
    contract.status AS contract_status,
    contract.employment_status AS contract_employment_status,
    contract.working_time_type,
    contract.activity_rate,
    contract.weekly_hours,
    contract.annual_working_days,
    contract.compensation_mode,
    contract.annual_gross_salary,
    contract.monthly_gross_salary,
    contract.employer_charge_rate,
    contract.external_daily_rate,
    contract.external_hourly_rate,
    contract.external_overhead_rate,
    contract.gross_hourly_rate,
    contract.loaded_hourly_cost,
    contract.loaded_daily_cost,
    contract.daily_working_hours,
    contract.probation_start_date,
    contract.probation_end_date,
    contract_type.id AS contract_type_id,
    contract_type.code AS contract_type_code,
    contract_type.name AS contract_type_name,
    work_schedule.id AS work_schedule_id,
    work_schedule.code AS work_schedule_code,
    work_schedule.name AS work_schedule_name,
    employee.created_at,
    employee.updated_at,
    employee.site_free_text,
    employee.department_free_text,
    employee.job_free_text,
    employee.function_free_text,
    contract.weekly_pattern,
    contract.weekly_work_pattern
   FROM ((((((((hr_employees employee
     LEFT JOIN hr_sites site ON ((site.id = employee.site_id)))
     LEFT JOIN hr_departments department ON ((department.id = employee.department_id)))
     LEFT JOIN hr_jobs job ON ((job.id = employee.job_id)))
     LEFT JOIN hr_functions function_row ON ((function_row.id = employee.function_id)))
     LEFT JOIN hr_employees manager ON ((manager.id = employee.manager_employee_id)))
     LEFT JOIN hr_employee_contracts contract ON (((contract.employee_id = employee.id) AND (contract.is_primary = true) AND (contract.is_active = true) AND (contract.status <> ALL (ARRAY['ended'::text, 'cancelled'::text, 'archived'::text])))))
     LEFT JOIN hr_contract_types contract_type ON ((contract_type.id = contract.contract_type_id)))
     LEFT JOIN hr_work_schedules work_schedule ON ((work_schedule.id = contract.work_schedule_id)));;

CREATE VIEW "public"."project_financial_performance" WITH (security_invoker=true) AS
 SELECT f.organization_id,
    f.project_id,
    p.code AS project_code,
    p.name AS project_name,
    f.period_start,
    f.period_end,
    f.baseline_budget AS bac,
    f.planned_value AS pv,
    f.earned_value AS ev,
    f.actual_cost AS ac,
    (f.earned_value - f.actual_cost) AS cost_variance,
    (f.earned_value - f.planned_value) AS schedule_variance,
        CASE
            WHEN (f.actual_cost = (0)::numeric) THEN NULL::numeric
            ELSE round((f.earned_value / f.actual_cost), 4)
        END AS cpi,
        CASE
            WHEN (f.planned_value = (0)::numeric) THEN NULL::numeric
            ELSE round((f.earned_value / f.planned_value), 4)
        END AS spi,
        CASE
            WHEN ((f.earned_value = (0)::numeric) OR (f.actual_cost = (0)::numeric)) THEN NULL::numeric
            ELSE round((f.baseline_budget / NULLIF((f.earned_value / f.actual_cost), (0)::numeric)), 2)
        END AS estimate_at_completion,
        CASE
            WHEN (f.forecast_to_complete IS NOT NULL) THEN f.forecast_to_complete
            WHEN ((f.earned_value = (0)::numeric) OR (f.actual_cost = (0)::numeric)) THEN NULL::numeric
            ELSE round(((f.baseline_budget / NULLIF((f.earned_value / f.actual_cost), (0)::numeric)) - f.actual_cost), 2)
        END AS estimate_to_complete,
    f.production_amount,
    f.invoiced_amount,
    f.collected_amount,
    GREATEST((f.production_amount - f.invoiced_amount), (0)::numeric) AS fae,
    GREATEST((f.invoiced_amount - f.production_amount), (0)::numeric) AS pca,
    (f.production_amount - f.actual_cost) AS project_margin,
        CASE
            WHEN (f.production_amount = (0)::numeric) THEN NULL::numeric
            ELSE round(((f.production_amount - f.actual_cost) / f.production_amount), 4)
        END AS margin_rate,
    f.purchase_amount,
    f.expense_amount,
    f.comment,
    f.delivery_note_amount,
    f.billing_authorization_amount,
    GREATEST((f.invoiced_amount - f.collected_amount), (0)::numeric) AS outstanding_amount,
    f.target_margin_rate,
    f.reporting_reliability_percent,
    (f.baseline_budget -
        CASE
            WHEN ((f.earned_value = (0)::numeric) OR (f.actual_cost = (0)::numeric)) THEN f.baseline_budget
            ELSE round((f.baseline_budget / NULLIF((f.earned_value / f.actual_cost), (0)::numeric)), 2)
        END) AS variance_at_completion,
        CASE
            WHEN (f.earned_value >= f.baseline_budget) THEN NULL::numeric
            ELSE round(((f.baseline_budget - f.earned_value) / NULLIF((f.baseline_budget - f.actual_cost), (0)::numeric)), 4)
        END AS tcpi
   FROM (project_financial_periods f
     JOIN project_projects p ON (((p.id = f.project_id) AND (p.organization_id = f.organization_id))))
  WHERE (f.archived_at IS NULL);;

CREATE VIEW "public"."project_financial_metrics" WITH (security_invoker=true) AS
 SELECT organization_id,
    project_id,
    project_code,
    project_name,
    period_start,
    period_end,
    bac,
    pv,
    ev,
    ac,
    cost_variance,
    schedule_variance,
    cpi,
    spi,
    estimate_at_completion,
    estimate_to_complete,
    production_amount,
    invoiced_amount,
    collected_amount,
    fae,
    pca,
    project_margin,
    margin_rate,
    purchase_amount,
    expense_amount,
    comment,
    delivery_note_amount,
    billing_authorization_amount,
    outstanding_amount,
    target_margin_rate,
    reporting_reliability_percent,
    variance_at_completion,
    tcpi
   FROM project_financial_performance;;

CREATE VIEW "public"."project_staffing_employee_overview" AS
 SELECT e.organization_id,
    e.id AS employee_id,
    e.full_name,
    e.employee_number,
    e.employment_status,
    e.is_active,
    e.site_name,
    e.department_name,
    e.job_name,
    e.function_name,
    e.manager_name,
    COALESCE(sum(a.planned_hours), (0)::numeric) AS assigned_hours,
    count(DISTINCT a.project_id) AS assigned_project_count,
    count(DISTINCT a.id) AS assignment_count,
    COALESCE(avg(a.allocation_percent), (0)::numeric) AS average_allocation_percent,
    COALESCE(max(e.loaded_hourly_cost), (0)::numeric) AS loaded_hourly_cost,
    COALESCE(max(e.loaded_daily_cost), (0)::numeric) AS loaded_daily_cost
   FROM (hr_employee_overview e
     LEFT JOIN project_staffing_assignments a ON (((a.employee_id = e.id) AND (a.assignment_status = ANY (ARRAY['planned'::text, 'confirmed'::text, 'active'::text])))))
  GROUP BY e.organization_id, e.id, e.full_name, e.employee_number, e.employment_status, e.is_active, e.site_name, e.department_name, e.job_name, e.function_name, e.manager_name;;

CREATE VIEW "public"."project_staffing_project_overview" AS
 SELECT p.organization_id,
    p.id AS project_id,
    p.code AS project_code,
    p.name AS project_name,
    p.status AS project_status,
    p.priority,
    p.start_date,
    p.end_date,
    p.project_manager_employee_id,
    count(DISTINCT n.id) AS staffing_need_count,
    count(DISTINCT a.id) AS assignment_count,
    COALESCE(sum(n.requested_hours), (0)::numeric) AS requested_hours,
    COALESCE(sum(a.planned_hours), (0)::numeric) AS assigned_hours,
    GREATEST((COALESCE(sum(n.requested_hours), (0)::numeric) - COALESCE(sum(a.planned_hours), (0)::numeric)), (0)::numeric) AS remaining_to_staff_hours,
        CASE
            WHEN (COALESCE(sum(n.requested_hours), (0)::numeric) = (0)::numeric) THEN (0)::numeric
            ELSE round((COALESCE(sum(a.planned_hours), (0)::numeric) / NULLIF(COALESCE(sum(n.requested_hours), (0)::numeric), (0)::numeric)), 4)
        END AS staffing_coverage_rate
   FROM ((project_projects p
     LEFT JOIN project_staffing_needs n ON ((n.project_id = p.id)))
     LEFT JOIN project_staffing_assignments a ON ((a.project_id = p.id)))
  GROUP BY p.organization_id, p.id, p.code, p.name, p.status, p.priority, p.start_date, p.end_date, p.project_manager_employee_id;;

CREATE VIEW "public"."project_staffing_skill_match_overview" AS
 SELECT n.organization_id,
    n.id AS staffing_need_id,
    n.project_id,
    n.title AS staffing_need_title,
    n.start_date,
    n.end_date,
    n.requested_hours,
    e.id AS employee_id,
    e.full_name,
    e.employee_number,
    e.job_name,
    e.function_name,
    e.department_name,
    count(ns.skill_id) AS required_skill_count,
    count(es.skill_id) FILTER (WHERE (es.level >= ns.required_level)) AS matched_skill_count,
        CASE
            WHEN (count(ns.skill_id) = 0) THEN (1)::numeric
            ELSE round(((count(es.skill_id) FILTER (WHERE (es.level >= ns.required_level)))::numeric / (NULLIF(count(ns.skill_id), 0))::numeric), 4)
        END AS skill_match_rate,
    max(e.loaded_daily_cost) AS loaded_daily_cost,
    max(e.loaded_hourly_cost) AS loaded_hourly_cost
   FROM (((project_staffing_needs n
     JOIN hr_employee_overview e ON (((e.organization_id = n.organization_id) AND (e.is_active = true))))
     LEFT JOIN project_staffing_need_skills ns ON ((ns.staffing_need_id = n.id)))
     LEFT JOIN hr_employee_skills es ON (((es.employee_id = e.id) AND (es.skill_id = ns.skill_id) AND (es.validation_status = ANY (ARRAY['manager_validated'::text, 'hr_validated'::text])))))
  WHERE (n.staffing_status = ANY (ARRAY['open'::text, 'partially_staffed'::text]))
  GROUP BY n.organization_id, n.id, n.project_id, n.title, n.start_date, n.end_date, n.requested_hours, e.id, e.full_name, e.employee_number, e.job_name, e.function_name, e.department_name;;

-- Row-level security state and policies.
ALTER TABLE "public"."companies" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."finance_expense_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."finance_expense_reports" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_absence_approvals" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_absence_balances" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_absence_entitlement_rules" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_absence_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_absence_types" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_audit_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_contract_types" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_departments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_employee_contracts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_employee_sequences" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_employee_skills" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_employees" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_employer_charge_profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_functions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_holiday_calendars" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_holidays" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_job_families" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_jobs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_onboarding_plans" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_review_cycles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_review_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_sites" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_skill_catalog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_skill_domains" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_skills" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_time_activity_entries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."hr_work_schedules" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."organization_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."pilotage_objective_measurements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."pilotage_objectives" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."pilotage_reports" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."platform_access_grants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."platform_ai_agents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."platform_document_catalog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_access_grants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_actions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_audit_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_audit_questions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_audit_responses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_audit_themes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_audits" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_baselines" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_clients" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_commerce_links" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_deliverables" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_dependencies" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_financial_periods" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_health_snapshots" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_milestones" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_nonconformities" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_number_sequences" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_portfolios" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_programs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_projects" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_risks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_satisfaction_surveys" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_skill_requirements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_staffing_assignments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_staffing_audit_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_staffing_need_skills" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_staffing_needs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_task_assignments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_tasks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_time_entries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."project_work_packages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."projects" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."tasks" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Autoriser lecture" ON "public"."clients" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "Les utilisateurs voient leur propre entreprise." ON "public"."companies" AS PERMISSIVE FOR SELECT TO "public" USING ((id = ( SELECT profiles.company_id
   FROM profiles
  WHERE (profiles.id = auth.uid()))));
CREATE POLICY "Seuls les Super Admins gèrent les entreprises." ON "public"."companies" AS PERMISSIVE FOR ALL TO "public" USING ((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = auth.uid())) = 'Super Admin'::user_role));
CREATE POLICY "finance_expense_items_tenant_delete" ON "public"."finance_expense_items" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "finance_expense_items_tenant_insert" ON "public"."finance_expense_items" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "finance_expense_items_tenant_select" ON "public"."finance_expense_items" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "finance_expense_items_tenant_update" ON "public"."finance_expense_items" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "finance_expense_reports_tenant_delete" ON "public"."finance_expense_reports" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "finance_expense_reports_tenant_insert" ON "public"."finance_expense_reports" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "finance_expense_reports_tenant_select" ON "public"."finance_expense_reports" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "finance_expense_reports_tenant_update" ON "public"."finance_expense_reports" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "hr_absence_approvals_select_authenticated" ON "public"."hr_absence_approvals" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "organization_members_can_insert" ON "public"."hr_absence_approvals" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "organization_members_can_read" ON "public"."hr_absence_approvals" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "organization_hr_can_manage" ON "public"."hr_absence_balances" AS PERMISSIVE FOR ALL TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text])) WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_members_can_read" ON "public"."hr_absence_balances" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "organization_hr_can_manage" ON "public"."hr_absence_entitlement_rules" AS PERMISSIVE FOR ALL TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text])) WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_members_can_read" ON "public"."hr_absence_entitlement_rules" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "hr_absence_requests_select_authenticated" ON "public"."hr_absence_requests" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "organization_hr_can_delete" ON "public"."hr_absence_requests" AS PERMISSIVE FOR DELETE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text]));
CREATE POLICY "organization_members_can_insert" ON "public"."hr_absence_requests" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((is_organization_member(organization_id) AND ((created_by = auth.uid()) OR (created_by IS NULL) OR has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]))));
CREATE POLICY "organization_members_can_read" ON "public"."hr_absence_requests" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "organization_members_can_update" ON "public"."hr_absence_requests" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "organization_managers_can_delete" ON "public"."hr_absence_types" AS PERMISSIVE FOR DELETE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text]));
CREATE POLICY "organization_managers_can_insert" ON "public"."hr_absence_types" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_managers_can_update" ON "public"."hr_absence_types" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text])) WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_members_can_read" ON "public"."hr_absence_types" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "hr_audit_logs_insert_system" ON "public"."hr_audit_logs" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "hr_audit_logs_select_members" ON "public"."hr_audit_logs" AS PERMISSIVE FOR SELECT TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text, 'manager'::text, 'member'::text]));
CREATE POLICY "organization_managers_can_delete" ON "public"."hr_contract_types" AS PERMISSIVE FOR DELETE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text]));
CREATE POLICY "organization_managers_can_insert" ON "public"."hr_contract_types" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_managers_can_update" ON "public"."hr_contract_types" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text])) WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_members_can_read" ON "public"."hr_contract_types" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "organization_managers_can_delete" ON "public"."hr_departments" AS PERMISSIVE FOR DELETE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text]));
CREATE POLICY "organization_managers_can_insert" ON "public"."hr_departments" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_managers_can_update" ON "public"."hr_departments" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text])) WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_members_can_read" ON "public"."hr_departments" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "organization_admins_can_delete_contracts" ON "public"."hr_employee_contracts" AS PERMISSIVE FOR DELETE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text]));
CREATE POLICY "organization_hr_can_insert_contracts" ON "public"."hr_employee_contracts" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_hr_can_read_contracts" ON "public"."hr_employee_contracts" AS PERMISSIVE FOR SELECT TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text, 'manager'::text]));
CREATE POLICY "organization_hr_can_update_contracts" ON "public"."hr_employee_contracts" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text])) WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_managers_can_insert" ON "public"."hr_employee_sequences" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_managers_can_update" ON "public"."hr_employee_sequences" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text])) WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_members_can_read" ON "public"."hr_employee_sequences" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "hr_employee_skills_select_authenticated" ON "public"."hr_employee_skills" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "onepilot_lot2_delete_hr_employee_skills" ON "public"."hr_employee_skills" AS PERMISSIVE FOR DELETE TO "authenticated" USING (true);
CREATE POLICY "onepilot_lot2_insert_hr_employee_skills" ON "public"."hr_employee_skills" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (true);
CREATE POLICY "onepilot_lot2_select_hr_employee_skills" ON "public"."hr_employee_skills" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "onepilot_lot2_update_hr_employee_skills" ON "public"."hr_employee_skills" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (true) WITH CHECK (true);
CREATE POLICY "organization_admins_can_delete" ON "public"."hr_employees" AS PERMISSIVE FOR DELETE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text]));
CREATE POLICY "organization_hr_can_insert" ON "public"."hr_employees" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_hr_can_update" ON "public"."hr_employees" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text])) WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_members_can_read" ON "public"."hr_employees" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "organization_admins_can_delete" ON "public"."hr_employer_charge_profiles" AS PERMISSIVE FOR DELETE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text]));
CREATE POLICY "organization_hr_can_insert" ON "public"."hr_employer_charge_profiles" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_hr_can_update" ON "public"."hr_employer_charge_profiles" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text])) WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_members_can_read" ON "public"."hr_employer_charge_profiles" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "organization_managers_can_delete" ON "public"."hr_functions" AS PERMISSIVE FOR DELETE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text]));
CREATE POLICY "organization_managers_can_insert" ON "public"."hr_functions" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_managers_can_update" ON "public"."hr_functions" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text])) WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_members_can_read" ON "public"."hr_functions" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "organization_managers_can_delete" ON "public"."hr_holiday_calendars" AS PERMISSIVE FOR DELETE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text]));
CREATE POLICY "organization_managers_can_insert" ON "public"."hr_holiday_calendars" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_managers_can_update" ON "public"."hr_holiday_calendars" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text])) WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_members_can_read" ON "public"."hr_holiday_calendars" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "organization_managers_can_delete" ON "public"."hr_holidays" AS PERMISSIVE FOR DELETE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text]));
CREATE POLICY "organization_managers_can_insert" ON "public"."hr_holidays" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_managers_can_update" ON "public"."hr_holidays" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text])) WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_members_can_read" ON "public"."hr_holidays" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "organization_managers_can_delete" ON "public"."hr_job_families" AS PERMISSIVE FOR DELETE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text]));
CREATE POLICY "organization_managers_can_insert" ON "public"."hr_job_families" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_managers_can_update" ON "public"."hr_job_families" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text])) WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_members_can_read" ON "public"."hr_job_families" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "organization_managers_can_delete" ON "public"."hr_jobs" AS PERMISSIVE FOR DELETE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text]));
CREATE POLICY "organization_managers_can_insert" ON "public"."hr_jobs" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_managers_can_update" ON "public"."hr_jobs" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text])) WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_members_can_read" ON "public"."hr_jobs" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "onepilot_lot2_delete_hr_onboarding_plans" ON "public"."hr_onboarding_plans" AS PERMISSIVE FOR DELETE TO "authenticated" USING (true);
CREATE POLICY "onepilot_lot2_insert_hr_onboarding_plans" ON "public"."hr_onboarding_plans" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (true);
CREATE POLICY "onepilot_lot2_select_hr_onboarding_plans" ON "public"."hr_onboarding_plans" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "onepilot_lot2_update_hr_onboarding_plans" ON "public"."hr_onboarding_plans" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (true) WITH CHECK (true);
CREATE POLICY "onepilot_lot2_delete_hr_review_cycles" ON "public"."hr_review_cycles" AS PERMISSIVE FOR DELETE TO "authenticated" USING (true);
CREATE POLICY "onepilot_lot2_insert_hr_review_cycles" ON "public"."hr_review_cycles" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (true);
CREATE POLICY "onepilot_lot2_select_hr_review_cycles" ON "public"."hr_review_cycles" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "onepilot_lot2_update_hr_review_cycles" ON "public"."hr_review_cycles" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (true) WITH CHECK (true);
CREATE POLICY "onepilot_lot2_delete_hr_review_items" ON "public"."hr_review_items" AS PERMISSIVE FOR DELETE TO "authenticated" USING (true);
CREATE POLICY "onepilot_lot2_insert_hr_review_items" ON "public"."hr_review_items" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (true);
CREATE POLICY "onepilot_lot2_select_hr_review_items" ON "public"."hr_review_items" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "onepilot_lot2_update_hr_review_items" ON "public"."hr_review_items" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (true) WITH CHECK (true);
CREATE POLICY "organization_managers_can_delete" ON "public"."hr_settings" AS PERMISSIVE FOR DELETE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text]));
CREATE POLICY "organization_managers_can_insert" ON "public"."hr_settings" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_managers_can_update" ON "public"."hr_settings" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text])) WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_members_can_read" ON "public"."hr_settings" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "organization_managers_can_delete" ON "public"."hr_sites" AS PERMISSIVE FOR DELETE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text]));
CREATE POLICY "organization_managers_can_insert" ON "public"."hr_sites" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_managers_can_update" ON "public"."hr_sites" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text])) WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_members_can_read" ON "public"."hr_sites" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "onepilot_lot2_delete_hr_skill_catalog" ON "public"."hr_skill_catalog" AS PERMISSIVE FOR DELETE TO "authenticated" USING (true);
CREATE POLICY "onepilot_lot2_insert_hr_skill_catalog" ON "public"."hr_skill_catalog" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (true);
CREATE POLICY "onepilot_lot2_select_hr_skill_catalog" ON "public"."hr_skill_catalog" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "onepilot_lot2_update_hr_skill_catalog" ON "public"."hr_skill_catalog" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (true) WITH CHECK (true);
CREATE POLICY "hr_skill_domains_select_authenticated" ON "public"."hr_skill_domains" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "hr_skills_select_authenticated" ON "public"."hr_skills" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "onepilot_lot2_delete_hr_time_activity_entries" ON "public"."hr_time_activity_entries" AS PERMISSIVE FOR DELETE TO "authenticated" USING (true);
CREATE POLICY "onepilot_lot2_insert_hr_time_activity_entries" ON "public"."hr_time_activity_entries" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (true);
CREATE POLICY "onepilot_lot2_select_hr_time_activity_entries" ON "public"."hr_time_activity_entries" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "onepilot_lot2_update_hr_time_activity_entries" ON "public"."hr_time_activity_entries" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (true) WITH CHECK (true);
CREATE POLICY "organization_managers_can_delete" ON "public"."hr_work_schedules" AS PERMISSIVE FOR DELETE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text]));
CREATE POLICY "organization_managers_can_insert" ON "public"."hr_work_schedules" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_managers_can_update" ON "public"."hr_work_schedules" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text])) WITH CHECK (has_organization_role(organization_id, ARRAY['owner'::text, 'admin'::text, 'super_admin'::text, 'rh'::text, 'hr'::text, 'direction'::text]));
CREATE POLICY "organization_members_can_read" ON "public"."hr_work_schedules" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "Owners and admins can insert memberships" ON "public"."organization_members" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM organization_members om
  WHERE ((om.organization_id = organization_members.organization_id) AND (om.user_id = auth.uid()) AND (om.role = ANY (ARRAY['owner'::text, 'admin'::text]))))));
CREATE POLICY "Owners and admins can update memberships" ON "public"."organization_members" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM organization_members om
  WHERE ((om.organization_id = organization_members.organization_id) AND (om.user_id = auth.uid()) AND (om.role = ANY (ARRAY['owner'::text, 'admin'::text]))))));
CREATE POLICY "Users can view their own memberships" ON "public"."organization_members" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((auth.uid() = user_id));
CREATE POLICY "Authenticated users can create organizations" ON "public"."organizations" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((auth.uid() = owner_user_id));
CREATE POLICY "Members can view their organizations" ON "public"."organizations" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM organization_members om
  WHERE ((om.organization_id = organizations.id) AND (om.user_id = auth.uid())))));
CREATE POLICY "Owners can update their organizations" ON "public"."organizations" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM organization_members om
  WHERE ((om.organization_id = organizations.id) AND (om.user_id = auth.uid()) AND (om.role = ANY (ARRAY['owner'::text, 'admin'::text]))))));
CREATE POLICY "pilotage_objective_measurements_tenant_delete" ON "public"."pilotage_objective_measurements" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "pilotage_objective_measurements_tenant_insert" ON "public"."pilotage_objective_measurements" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "pilotage_objective_measurements_tenant_select" ON "public"."pilotage_objective_measurements" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "pilotage_objective_measurements_tenant_update" ON "public"."pilotage_objective_measurements" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "pilotage_objectives_tenant_delete" ON "public"."pilotage_objectives" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "pilotage_objectives_tenant_insert" ON "public"."pilotage_objectives" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "pilotage_objectives_tenant_select" ON "public"."pilotage_objectives" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "pilotage_objectives_tenant_update" ON "public"."pilotage_objectives" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "pilotage_reports_tenant_delete" ON "public"."pilotage_reports" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "pilotage_reports_tenant_insert" ON "public"."pilotage_reports" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "pilotage_reports_tenant_select" ON "public"."pilotage_reports" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "pilotage_reports_tenant_update" ON "public"."pilotage_reports" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "platform_access_grants_tenant_delete" ON "public"."platform_access_grants" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "platform_access_grants_tenant_insert" ON "public"."platform_access_grants" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "platform_access_grants_tenant_select" ON "public"."platform_access_grants" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "platform_access_grants_tenant_update" ON "public"."platform_access_grants" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "platform_ai_agents_tenant_delete" ON "public"."platform_ai_agents" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "platform_ai_agents_tenant_insert" ON "public"."platform_ai_agents" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "platform_ai_agents_tenant_select" ON "public"."platform_ai_agents" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "platform_ai_agents_tenant_update" ON "public"."platform_ai_agents" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "platform_document_catalog_tenant_delete" ON "public"."platform_document_catalog" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "platform_document_catalog_tenant_insert" ON "public"."platform_document_catalog" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "platform_document_catalog_tenant_select" ON "public"."platform_document_catalog" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "platform_document_catalog_tenant_update" ON "public"."platform_document_catalog" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "Les Super Admins et Admins peuvent modifier les profils." ON "public"."profiles" AS PERMISSIVE FOR ALL TO "public" USING ((( SELECT profiles_1.role
   FROM profiles profiles_1
  WHERE (profiles_1.id = auth.uid())) = ANY (ARRAY['Super Admin'::user_role, 'Admin'::user_role])));
CREATE POLICY "Les utilisateurs voient les membres de leur entreprise." ON "public"."profiles" AS PERMISSIVE FOR SELECT TO "public" USING ((company_id = ( SELECT profiles_1.company_id
   FROM profiles profiles_1
  WHERE (profiles_1.id = auth.uid()))));
CREATE POLICY "project_access_grants_tenant_delete" ON "public"."project_access_grants" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_access_grants_tenant_insert" ON "public"."project_access_grants" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_access_grants_tenant_select" ON "public"."project_access_grants" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_access_grants_tenant_update" ON "public"."project_access_grants" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_actions_tenant_delete" ON "public"."project_actions" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_actions_tenant_insert" ON "public"."project_actions" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_actions_tenant_select" ON "public"."project_actions" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_actions_tenant_update" ON "public"."project_actions" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_audit_events_tenant_select" ON "public"."project_audit_events" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_audit_questions_tenant_delete" ON "public"."project_audit_questions" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_audit_questions_tenant_insert" ON "public"."project_audit_questions" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_audit_questions_tenant_select" ON "public"."project_audit_questions" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_audit_questions_tenant_update" ON "public"."project_audit_questions" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_audit_responses_tenant_delete" ON "public"."project_audit_responses" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_audit_responses_tenant_insert" ON "public"."project_audit_responses" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_audit_responses_tenant_select" ON "public"."project_audit_responses" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_audit_responses_tenant_update" ON "public"."project_audit_responses" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_audit_themes_tenant_delete" ON "public"."project_audit_themes" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_audit_themes_tenant_insert" ON "public"."project_audit_themes" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_audit_themes_tenant_select" ON "public"."project_audit_themes" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_audit_themes_tenant_update" ON "public"."project_audit_themes" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_audits_tenant_delete" ON "public"."project_audits" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_audits_tenant_insert" ON "public"."project_audits" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_audits_tenant_select" ON "public"."project_audits" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_audits_tenant_update" ON "public"."project_audits" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_baselines_tenant_delete" ON "public"."project_baselines" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_baselines_tenant_insert" ON "public"."project_baselines" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_baselines_tenant_select" ON "public"."project_baselines" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_baselines_tenant_update" ON "public"."project_baselines" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_clients_tenant_delete" ON "public"."project_clients" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_clients_tenant_insert" ON "public"."project_clients" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_clients_tenant_select" ON "public"."project_clients" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_clients_tenant_update" ON "public"."project_clients" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_commerce_links_tenant_delete" ON "public"."project_commerce_links" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_commerce_links_tenant_insert" ON "public"."project_commerce_links" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_commerce_links_tenant_select" ON "public"."project_commerce_links" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_commerce_links_tenant_update" ON "public"."project_commerce_links" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_deliverables_tenant_delete" ON "public"."project_deliverables" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_deliverables_tenant_insert" ON "public"."project_deliverables" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_deliverables_tenant_select" ON "public"."project_deliverables" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_deliverables_tenant_update" ON "public"."project_deliverables" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_dependencies_tenant_delete" ON "public"."project_dependencies" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_dependencies_tenant_insert" ON "public"."project_dependencies" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_dependencies_tenant_select" ON "public"."project_dependencies" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_dependencies_tenant_update" ON "public"."project_dependencies" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_financial_periods_tenant_delete" ON "public"."project_financial_periods" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_financial_periods_tenant_insert" ON "public"."project_financial_periods" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_financial_periods_tenant_select" ON "public"."project_financial_periods" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_financial_periods_tenant_update" ON "public"."project_financial_periods" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_health_snapshots_tenant_delete" ON "public"."project_health_snapshots" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_health_snapshots_tenant_insert" ON "public"."project_health_snapshots" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_health_snapshots_tenant_select" ON "public"."project_health_snapshots" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_health_snapshots_tenant_update" ON "public"."project_health_snapshots" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_milestones_tenant_delete" ON "public"."project_milestones" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_milestones_tenant_insert" ON "public"."project_milestones" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_milestones_tenant_select" ON "public"."project_milestones" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_milestones_tenant_update" ON "public"."project_milestones" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_nonconformities_tenant_delete" ON "public"."project_nonconformities" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_nonconformities_tenant_insert" ON "public"."project_nonconformities" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_nonconformities_tenant_select" ON "public"."project_nonconformities" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_nonconformities_tenant_update" ON "public"."project_nonconformities" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_number_sequences_tenant_select" ON "public"."project_number_sequences" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_portfolios_tenant_delete" ON "public"."project_portfolios" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_portfolios_tenant_insert" ON "public"."project_portfolios" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_portfolios_tenant_select" ON "public"."project_portfolios" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_portfolios_tenant_update" ON "public"."project_portfolios" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_programs_tenant_delete" ON "public"."project_programs" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_programs_tenant_insert" ON "public"."project_programs" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_programs_tenant_select" ON "public"."project_programs" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_programs_tenant_update" ON "public"."project_programs" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_projects_tenant_delete" ON "public"."project_projects" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_projects_tenant_insert" ON "public"."project_projects" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_projects_tenant_select" ON "public"."project_projects" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_projects_tenant_update" ON "public"."project_projects" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_risks_tenant_delete" ON "public"."project_risks" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_risks_tenant_insert" ON "public"."project_risks" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_risks_tenant_select" ON "public"."project_risks" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_risks_tenant_update" ON "public"."project_risks" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_satisfaction_surveys_tenant_delete" ON "public"."project_satisfaction_surveys" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_satisfaction_surveys_tenant_insert" ON "public"."project_satisfaction_surveys" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_satisfaction_surveys_tenant_select" ON "public"."project_satisfaction_surveys" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_satisfaction_surveys_tenant_update" ON "public"."project_satisfaction_surveys" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_skill_requirements_tenant_delete" ON "public"."project_skill_requirements" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_skill_requirements_tenant_insert" ON "public"."project_skill_requirements" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_skill_requirements_tenant_select" ON "public"."project_skill_requirements" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_skill_requirements_tenant_update" ON "public"."project_skill_requirements" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_staffing_assignments_tenant_delete" ON "public"."project_staffing_assignments" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_staffing_assignments_tenant_insert" ON "public"."project_staffing_assignments" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_staffing_assignments_tenant_select" ON "public"."project_staffing_assignments" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_staffing_assignments_tenant_update" ON "public"."project_staffing_assignments" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_staffing_audit_events_tenant_delete" ON "public"."project_staffing_audit_events" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_staffing_audit_events_tenant_insert" ON "public"."project_staffing_audit_events" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_staffing_audit_events_tenant_select" ON "public"."project_staffing_audit_events" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_staffing_audit_events_tenant_update" ON "public"."project_staffing_audit_events" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_staffing_need_skills_tenant_delete" ON "public"."project_staffing_need_skills" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_staffing_need_skills_tenant_insert" ON "public"."project_staffing_need_skills" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_staffing_need_skills_tenant_select" ON "public"."project_staffing_need_skills" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_staffing_need_skills_tenant_update" ON "public"."project_staffing_need_skills" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_staffing_needs_tenant_delete" ON "public"."project_staffing_needs" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_staffing_needs_tenant_insert" ON "public"."project_staffing_needs" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_staffing_needs_tenant_select" ON "public"."project_staffing_needs" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_staffing_needs_tenant_update" ON "public"."project_staffing_needs" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_task_assignments_tenant_delete" ON "public"."project_task_assignments" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_task_assignments_tenant_insert" ON "public"."project_task_assignments" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_task_assignments_tenant_select" ON "public"."project_task_assignments" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_task_assignments_tenant_update" ON "public"."project_task_assignments" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_tasks_tenant_delete" ON "public"."project_tasks" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_tasks_tenant_insert" ON "public"."project_tasks" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_tasks_tenant_select" ON "public"."project_tasks" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_tasks_tenant_update" ON "public"."project_tasks" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_time_entries_tenant_delete" ON "public"."project_time_entries" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_time_entries_tenant_insert" ON "public"."project_time_entries" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_time_entries_tenant_select" ON "public"."project_time_entries" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_time_entries_tenant_update" ON "public"."project_time_entries" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_work_packages_tenant_delete" ON "public"."project_work_packages" AS PERMISSIVE FOR DELETE TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_work_packages_tenant_insert" ON "public"."project_work_packages" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "project_work_packages_tenant_select" ON "public"."project_work_packages" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_organization_member(organization_id));
CREATE POLICY "project_work_packages_tenant_update" ON "public"."project_work_packages" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (is_organization_member(organization_id)) WITH CHECK (is_organization_member(organization_id));
CREATE POLICY "Organization admins can delete projects" ON "public"."projects" AS PERMISSIVE FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM organization_members om
  WHERE ((om.organization_id = projects.organization_id) AND (om.user_id = auth.uid()) AND (om.role = ANY (ARRAY['owner'::text, 'admin'::text]))))));
CREATE POLICY "Organization members can create projects" ON "public"."projects" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (((created_by = auth.uid()) AND (EXISTS ( SELECT 1
   FROM organization_members om
  WHERE ((om.organization_id = projects.organization_id) AND (om.user_id = auth.uid()))))));
CREATE POLICY "Organization members can update projects" ON "public"."projects" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM organization_members om
  WHERE ((om.organization_id = projects.organization_id) AND (om.user_id = auth.uid()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM organization_members om
  WHERE ((om.organization_id = projects.organization_id) AND (om.user_id = auth.uid())))));
CREATE POLICY "Organization members can view projects" ON "public"."projects" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM organization_members om
  WHERE ((om.organization_id = projects.organization_id) AND (om.user_id = auth.uid())))));
CREATE POLICY "Organization admins can delete tasks" ON "public"."tasks" AS PERMISSIVE FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM organization_members om
  WHERE ((om.organization_id = tasks.organization_id) AND (om.user_id = auth.uid()) AND (om.role = ANY (ARRAY['owner'::text, 'admin'::text]))))));
CREATE POLICY "Organization members can create tasks" ON "public"."tasks" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (((created_by = auth.uid()) AND (EXISTS ( SELECT 1
   FROM organization_members om
  WHERE ((om.organization_id = tasks.organization_id) AND (om.user_id = auth.uid()))))));
CREATE POLICY "Organization members can update tasks" ON "public"."tasks" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM organization_members om
  WHERE ((om.organization_id = tasks.organization_id) AND (om.user_id = auth.uid()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM organization_members om
  WHERE ((om.organization_id = tasks.organization_id) AND (om.user_id = auth.uid())))));
CREATE POLICY "Organization members can view tasks" ON "public"."tasks" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM organization_members om
  WHERE ((om.organization_id = tasks.organization_id) AND (om.user_id = auth.uid())))));

-- Application triggers.
CREATE TRIGGER finance_expense_items_sync_totals AFTER INSERT OR DELETE OR UPDATE ON finance_expense_items FOR EACH ROW EXECUTE FUNCTION sync_expense_report_totals();
CREATE TRIGGER set_finance_expense_items_updated_at BEFORE UPDATE ON finance_expense_items FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER finance_expense_reports_number BEFORE INSERT ON finance_expense_reports FOR EACH ROW EXECUTE FUNCTION set_finance_expense_report_number();
CREATE TRIGGER set_finance_expense_reports_updated_at BEFORE UPDATE ON finance_expense_reports FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER hr_absence_balances_set_updated_at BEFORE UPDATE ON hr_absence_balances FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER hr_absence_entitlement_rules_set_updated_at BEFORE UPDATE ON hr_absence_entitlement_rules FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER hr_absence_recalculate_balances_v5_8_trigger AFTER INSERT OR DELETE OR UPDATE ON hr_absence_requests FOR EACH ROW EXECUTE FUNCTION hr_absence_recalculate_balances_trigger_v5_8();
CREATE TRIGGER hr_absence_requests_audit_transition AFTER INSERT OR UPDATE OF status ON hr_absence_requests FOR EACH ROW EXECUTE FUNCTION audit_hr_absence_request_transition();
CREATE TRIGGER hr_absence_requests_set_calculation BEFORE INSERT OR UPDATE OF employee_id, start_date, end_date, start_period, end_period ON hr_absence_requests FOR EACH ROW EXECUTE FUNCTION set_hr_absence_calculation();
CREATE TRIGGER hr_absence_requests_set_updated_at BEFORE UPDATE ON hr_absence_requests FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER hr_absence_requests_set_workflow_dates BEFORE INSERT OR UPDATE ON hr_absence_requests FOR EACH ROW EXECUTE FUNCTION set_hr_absence_workflow_dates();
CREATE TRIGGER hr_absence_requests_sync_balance AFTER INSERT OR DELETE OR UPDATE OF employee_id, absence_type_id, start_date, status, requested_amount, is_archived ON hr_absence_requests FOR EACH ROW EXECUTE FUNCTION sync_hr_absence_request_balance();
CREATE TRIGGER hr_absence_requests_validate_periods BEFORE INSERT OR UPDATE ON hr_absence_requests FOR EACH ROW EXECUTE FUNCTION validate_hr_absence_request_periods();
CREATE TRIGGER hr_absence_requests_validate_scope BEFORE INSERT OR UPDATE ON hr_absence_requests FOR EACH ROW EXECUTE FUNCTION validate_hr_absence_request_scope();
CREATE TRIGGER hr_absence_requests_validate_status BEFORE UPDATE OF status ON hr_absence_requests FOR EACH ROW EXECUTE FUNCTION validate_hr_absence_status_transition();
CREATE TRIGGER hr_absence_types_set_updated_at BEFORE UPDATE ON hr_absence_types FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER hr_contract_types_set_updated_at BEFORE UPDATE ON hr_contract_types FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER hr_departments_set_updated_at BEFORE UPDATE ON hr_departments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER hr_employee_contracts_calculate_costs BEFORE INSERT OR UPDATE OF compensation_mode, annual_gross_salary, employer_charge_profile_id, employer_charge_rate, external_daily_rate, external_hourly_rate, external_overhead_rate, work_schedule_id, weekly_hours, annual_working_days, daily_working_hours ON hr_employee_contracts FOR EACH ROW EXECUTE FUNCTION calculate_hr_employee_contract_costs();
CREATE TRIGGER hr_employee_contracts_set_updated_at BEFORE UPDATE ON hr_employee_contracts FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER hr_employee_contracts_validate_relations BEFORE INSERT OR UPDATE ON hr_employee_contracts FOR EACH ROW EXECUTE FUNCTION validate_hr_employee_contract_relations();
CREATE TRIGGER trigger_audit_hr_employee_contracts AFTER INSERT OR DELETE OR UPDATE ON hr_employee_contracts FOR EACH ROW EXECUTE FUNCTION audit_hr_contract_changes();
CREATE TRIGGER audit_hr_employee_skills AFTER INSERT OR DELETE OR UPDATE ON hr_employee_skills FOR EACH ROW EXECUTE FUNCTION log_project_staffing_audit_event();
CREATE TRIGGER set_updated_at_hr_employee_skills BEFORE UPDATE ON hr_employee_skills FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER hr_employees_set_employee_number BEFORE INSERT ON hr_employees FOR EACH ROW EXECUTE FUNCTION set_hr_employee_number();
CREATE TRIGGER hr_employees_set_updated_at BEFORE UPDATE ON hr_employees FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER hr_employees_validate_relations BEFORE INSERT OR UPDATE ON hr_employees FOR EACH ROW EXECUTE FUNCTION validate_hr_employee_relations();
CREATE TRIGGER trigger_audit_hr_employees AFTER INSERT OR DELETE OR UPDATE ON hr_employees FOR EACH ROW EXECUTE FUNCTION audit_hr_employee_changes();
CREATE TRIGGER hr_employer_charge_profiles_set_updated_at BEFORE UPDATE ON hr_employer_charge_profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER hr_functions_set_updated_at BEFORE UPDATE ON hr_functions FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER hr_holiday_calendars_set_updated_at BEFORE UPDATE ON hr_holiday_calendars FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER hr_holidays_set_updated_at BEFORE UPDATE ON hr_holidays FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER hr_job_families_set_updated_at BEFORE UPDATE ON hr_job_families FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER hr_jobs_set_updated_at BEFORE UPDATE ON hr_jobs FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER hr_settings_set_updated_at BEFORE UPDATE ON hr_settings FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER hr_sites_set_updated_at BEFORE UPDATE ON hr_sites FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_updated_at_hr_skill_domains BEFORE UPDATE ON hr_skill_domains FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER audit_hr_skills AFTER INSERT OR DELETE OR UPDATE ON hr_skills FOR EACH ROW EXECUTE FUNCTION log_project_staffing_audit_event();
CREATE TRIGGER set_updated_at_hr_skills BEFORE UPDATE ON hr_skills FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER hr_work_schedules_set_updated_at BEFORE UPDATE ON hr_work_schedules FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER organizations_initialize_hr AFTER INSERT ON organizations FOR EACH ROW EXECUTE FUNCTION initialize_hr_after_organization_insert();
CREATE TRIGGER set_pilotage_objective_measurements_updated_at BEFORE UPDATE ON pilotage_objective_measurements FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_pilotage_objectives_updated_at BEFORE UPDATE ON pilotage_objectives FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_pilotage_reports_updated_at BEFORE UPDATE ON pilotage_reports FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_platform_access_grants_updated_at BEFORE UPDATE ON platform_access_grants FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_platform_ai_agents_updated_at BEFORE UPDATE ON platform_ai_agents FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_platform_document_catalog_updated_at BEFORE UPDATE ON platform_document_catalog FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_project_access_grants_updated_at BEFORE UPDATE ON project_access_grants FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER audit_pmo_project_actions AFTER INSERT OR DELETE OR UPDATE ON project_actions FOR EACH ROW EXECUTE FUNCTION log_project_audit_event();
CREATE TRIGGER set_project_actions_updated_at BEFORE UPDATE ON project_actions FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER refresh_project_audit_score_after_response AFTER INSERT OR DELETE OR UPDATE ON project_audit_responses FOR EACH ROW EXECUTE FUNCTION refresh_project_audit_score_trigger();
CREATE TRIGGER audit_pmo_project_baselines AFTER INSERT OR DELETE OR UPDATE ON project_baselines FOR EACH ROW EXECUTE FUNCTION log_project_audit_event();
CREATE TRIGGER audit_project_clients AFTER INSERT OR DELETE OR UPDATE ON project_clients FOR EACH ROW EXECUTE FUNCTION log_project_staffing_audit_event();
CREATE TRIGGER set_updated_at_project_clients BEFORE UPDATE ON project_clients FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER audit_pmo_project_commerce_links AFTER INSERT OR DELETE OR UPDATE ON project_commerce_links FOR EACH ROW EXECUTE FUNCTION log_project_audit_event();
CREATE TRIGGER set_project_commerce_links_updated_at BEFORE UPDATE ON project_commerce_links FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER audit_pmo_project_deliverables AFTER INSERT OR DELETE OR UPDATE ON project_deliverables FOR EACH ROW EXECUTE FUNCTION log_project_audit_event();
CREATE TRIGGER set_project_deliverables_updated_at BEFORE UPDATE ON project_deliverables FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER audit_pmo_project_dependencies AFTER INSERT OR DELETE OR UPDATE ON project_dependencies FOR EACH ROW EXECUTE FUNCTION log_project_audit_event();
CREATE TRIGGER audit_pmo_project_financial_periods AFTER INSERT OR DELETE OR UPDATE ON project_financial_periods FOR EACH ROW EXECUTE FUNCTION log_project_audit_event();
CREATE TRIGGER project_financial_periods_derived_values BEFORE INSERT OR UPDATE ON project_financial_periods FOR EACH ROW EXECUTE FUNCTION set_project_financial_derived_values();
CREATE TRIGGER set_project_financial_periods_updated_at BEFORE UPDATE ON project_financial_periods FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER audit_pmo_project_health_snapshots AFTER INSERT OR DELETE OR UPDATE ON project_health_snapshots FOR EACH ROW EXECUTE FUNCTION log_project_audit_event();
CREATE TRIGGER set_project_health_updated_at BEFORE UPDATE ON project_health_snapshots FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER audit_pmo_project_milestones AFTER INSERT OR DELETE OR UPDATE ON project_milestones FOR EACH ROW EXECUTE FUNCTION log_project_audit_event();
CREATE TRIGGER set_project_milestones_updated_at BEFORE UPDATE ON project_milestones FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER audit_pmo_project_nonconformities AFTER INSERT OR DELETE OR UPDATE ON project_nonconformities FOR EACH ROW EXECUTE FUNCTION log_project_audit_event();
CREATE TRIGGER set_project_nonconformities_updated_at BEFORE UPDATE ON project_nonconformities FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_project_number_sequences_updated_at BEFORE UPDATE ON project_number_sequences FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_updated_at_project_portfolios BEFORE UPDATE ON project_portfolios FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER audit_pmo_project_programs AFTER INSERT OR DELETE OR UPDATE ON project_programs FOR EACH ROW EXECUTE FUNCTION log_project_audit_event();
CREATE TRIGGER set_project_programs_updated_at BEFORE UPDATE ON project_programs FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER audit_pmo_project_projects AFTER INSERT OR DELETE OR UPDATE ON project_projects FOR EACH ROW EXECUTE FUNCTION log_project_audit_event();
CREATE TRIGGER audit_project_projects AFTER INSERT OR DELETE OR UPDATE ON project_projects FOR EACH ROW EXECUTE FUNCTION log_project_staffing_audit_event();
CREATE TRIGGER set_project_projects_updated_at BEFORE UPDATE ON project_projects FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_updated_at_project_projects BEFORE UPDATE ON project_projects FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER sync_project_from_opportunity_before_write BEFORE INSERT OR UPDATE OF source_id, source_reference, opportunity_number, start_date ON project_projects FOR EACH ROW EXECUTE FUNCTION sync_project_from_opportunity();
CREATE TRIGGER audit_pmo_project_risks AFTER INSERT OR DELETE OR UPDATE ON project_risks FOR EACH ROW EXECUTE FUNCTION log_project_audit_event();
CREATE TRIGGER set_project_risks_updated_at BEFORE UPDATE ON project_risks FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER audit_pmo_project_satisfaction_surveys AFTER INSERT OR DELETE OR UPDATE ON project_satisfaction_surveys FOR EACH ROW EXECUTE FUNCTION log_project_audit_event();
CREATE TRIGGER set_project_satisfaction_surveys_updated_at BEFORE UPDATE ON project_satisfaction_surveys FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER audit_pmo_project_skill_requirements AFTER INSERT OR DELETE OR UPDATE ON project_skill_requirements FOR EACH ROW EXECUTE FUNCTION log_project_audit_event();
CREATE TRIGGER set_project_skill_requirements_updated_at BEFORE UPDATE ON project_skill_requirements FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER audit_project_staffing_assignments AFTER INSERT OR DELETE OR UPDATE ON project_staffing_assignments FOR EACH ROW EXECUTE FUNCTION log_project_staffing_audit_event();
CREATE TRIGGER set_updated_at_project_staffing_assignments BEFORE UPDATE ON project_staffing_assignments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER audit_project_staffing_needs AFTER INSERT OR DELETE OR UPDATE ON project_staffing_needs FOR EACH ROW EXECUTE FUNCTION log_project_staffing_audit_event();
CREATE TRIGGER set_updated_at_project_staffing_needs BEFORE UPDATE ON project_staffing_needs FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER audit_pmo_project_task_assignments AFTER INSERT OR DELETE OR UPDATE ON project_task_assignments FOR EACH ROW EXECUTE FUNCTION log_project_audit_event();
CREATE TRIGGER set_project_task_assignments_updated_at BEFORE UPDATE ON project_task_assignments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER audit_pmo_project_tasks AFTER INSERT OR DELETE OR UPDATE ON project_tasks FOR EACH ROW EXECUTE FUNCTION log_project_audit_event();
CREATE TRIGGER audit_project_tasks AFTER INSERT OR DELETE OR UPDATE ON project_tasks FOR EACH ROW EXECUTE FUNCTION log_project_staffing_audit_event();
CREATE TRIGGER refresh_project_progress_after_task_change AFTER INSERT OR DELETE ON project_tasks FOR EACH ROW EXECUTE FUNCTION refresh_project_progress_from_task();
CREATE TRIGGER refresh_project_progress_after_task_update AFTER UPDATE OF progress_percent, physical_weight, archived_at ON project_tasks FOR EACH ROW EXECUTE FUNCTION refresh_project_progress_from_task();
CREATE TRIGGER set_project_tasks_updated_at BEFORE UPDATE ON project_tasks FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_updated_at_project_tasks BEFORE UPDATE ON project_tasks FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER audit_project_time_entries AFTER INSERT OR DELETE OR UPDATE ON project_time_entries FOR EACH ROW EXECUTE FUNCTION log_project_staffing_audit_event();
CREATE TRIGGER set_updated_at_project_time_entries BEFORE UPDATE ON project_time_entries FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER audit_project_work_packages AFTER INSERT OR DELETE OR UPDATE ON project_work_packages FOR EACH ROW EXECUTE FUNCTION log_project_staffing_audit_event();
CREATE TRIGGER set_updated_at_project_work_packages BEFORE UPDATE ON project_work_packages FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER handle_projects_updated_at BEFORE UPDATE ON projects FOR EACH ROW EXECUTE FUNCTION extensions.moddatetime('updated_at');
CREATE TRIGGER handle_tasks_updated_at BEFORE UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION extensions.moddatetime('updated_at');

-- Comments.
COMMENT ON TABLE "public"."finance_expense_reports" IS 'En-têtes mensuels de notes de frais, avec workflow manager et Finance.';
COMMENT ON TABLE "public"."pilotage_objective_measurements" IS 'Historique multi-tenant des mesures d’objectifs, avec cible, confiance et preuve de source.';
COMMENT ON TABLE "public"."pilotage_objectives" IS 'Objectifs stratégiques reliés aux sources Commerce, Projets, RH, Qualité et Finance.';
COMMENT ON TABLE "public"."pilotage_reports" IS 'Rapports de management versionnés par période, avec fiabilité, décisions et recommandations.';
COMMENT ON TABLE "public"."platform_access_grants" IS 'Autorisations transverses multi-modules et multi-sous-modules, utilisables avec ou sans souscription au module RH.';
COMMENT ON TABLE "public"."platform_ai_agents" IS 'Catalogue des assistants et agents IA gouvernés, avec entrées, sorties et garde-fous.';
COMMENT ON TABLE "public"."platform_document_catalog" IS 'Catalogue des modèles, procédures, processus et références téléchargeables de ONEPILOT.';
COMMENT ON TABLE "public"."project_access_grants" IS 'Droits explicites de lecture, modification ou administration sur un projet, utilisables avec ou sans module RH.';
COMMENT ON COLUMN "public"."hr_employee_skills"."initial_level" IS 'Niveau constaté à la première évaluation, conservé pour mesurer l évolution de la ressource.';
COMMENT ON COLUMN "public"."hr_review_items"."review_year" IS 'Année métier de l’entretien. Une seule fiche active est autorisée par ressource et par année.';
COMMENT ON COLUMN "public"."platform_access_grants"."permission_matrix" IS 'Droits par sous-module, par exemple {"Portefeuille":"edit","Performance":"view"}. Le droit du module reste la valeur par défaut.';
COMMENT ON COLUMN "public"."project_actions"."action_category" IS 'Type d’action : corrective, préventive, amélioration ou décision.';
COMMENT ON COLUMN "public"."project_audit_themes"."audit_scope" IS 'Sépare strictement les quatre revues AVV du référentiel Delivery Gestion des exigences à PMP.';
COMMENT ON COLUMN "public"."project_deliverables"."first_time_right_date" IS 'Date de validation du bon du premier coup utilisée pour le calcul OQD.';

-- Explicit relation grants captured from ACL expansion.
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."audit_logs" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."audit_logs" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."audit_logs" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."clients" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."clients" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."clients" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."commande_lignes" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."commande_lignes" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."commande_lignes" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."commande_revues" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."commande_revues" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."commande_revues" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."commandes" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."commandes" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."commandes" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."companies" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."companies" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."companies" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."finance_expense_items" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."finance_expense_items" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."finance_expense_items" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."finance_expense_reports" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."finance_expense_reports" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."finance_expense_reports" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."fournisseurs" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."fournisseurs" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."fournisseurs" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_absence_approvals" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_absence_approvals" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_absence_approvals" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_absence_balances" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_absence_balances" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_absence_balances" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_absence_entitlement_rules" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_absence_entitlement_rules" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_absence_entitlement_rules" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_absence_request_overview" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_absence_request_overview" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_absence_request_overview" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_absence_requests" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_absence_requests" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_absence_requests" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_absence_types" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_absence_types" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_absence_types" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_audit_logs" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_audit_logs" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_audit_logs" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_contract_types" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_contract_types" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_contract_types" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_departments" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_departments" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_departments" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_employee_audit_history" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_employee_audit_history" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_employee_audit_history" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_employee_contracts" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_employee_contracts" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_employee_contracts" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_employee_overview" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_employee_overview" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_employee_overview" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_employee_sequences" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_employee_sequences" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_employee_sequences" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_employee_skills" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_employee_skills" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_employee_skills" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_employees" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_employees" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_employees" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_employer_charge_profiles" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_employer_charge_profiles" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_employer_charge_profiles" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_functions" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_functions" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_functions" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_holiday_calendars" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_holiday_calendars" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_holiday_calendars" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_holidays" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_holidays" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_holidays" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_job_families" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_job_families" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_job_families" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_jobs" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_jobs" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_jobs" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_onboarding_plans" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_onboarding_plans" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_onboarding_plans" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_review_cycles" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_review_cycles" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_review_cycles" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_review_items" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_review_items" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_review_items" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_settings" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_settings" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_settings" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_sites" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_sites" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_sites" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_skill_catalog" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_skill_catalog" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_skill_catalog" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_skill_domains" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_skill_domains" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_skill_domains" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_skills" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_skills" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_skills" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_time_activity_entries" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_time_activity_entries" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_time_activity_entries" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_work_schedules" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_work_schedules" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."hr_work_schedules" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."offres" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."offres" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."offres" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."offres_fiche_technique" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."offres_fiche_technique" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."offres_fiche_technique" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."offres_gonogo" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."offres_gonogo" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."offres_gonogo" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."organization_members" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."organization_members" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."organization_members" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."organizations" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."organizations" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."organizations" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pilotage_objective_measurements" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pilotage_objective_measurements" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pilotage_objective_measurements" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pilotage_objectives" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pilotage_objectives" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pilotage_objectives" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pilotage_reports" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pilotage_reports" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."pilotage_reports" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."platform_access_grants" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."platform_access_grants" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."platform_access_grants" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."platform_ai_agents" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."platform_ai_agents" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."platform_ai_agents" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."platform_document_catalog" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."platform_document_catalog" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."platform_document_catalog" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."profiles" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."profiles" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."profiles" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_access_grants" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_access_grants" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_access_grants" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_actions" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_actions" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_actions" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_audit_events" TO "anon";
GRANT MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE ON "public"."project_audit_events" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_audit_events" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_audit_questions" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_audit_questions" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_audit_questions" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_audit_responses" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_audit_responses" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_audit_responses" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_audit_themes" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_audit_themes" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_audit_themes" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_audits" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_audits" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_audits" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_baselines" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_baselines" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_baselines" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_clients" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_clients" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_clients" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_commerce_links" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_commerce_links" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_commerce_links" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_deliverables" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_deliverables" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_deliverables" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_dependencies" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_dependencies" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_dependencies" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_financial_metrics" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_financial_metrics" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_financial_metrics" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_financial_performance" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_financial_performance" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_financial_performance" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_financial_periods" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_financial_periods" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_financial_periods" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_health_snapshots" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_health_snapshots" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_health_snapshots" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_milestones" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_milestones" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_milestones" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_nonconformities" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_nonconformities" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_nonconformities" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_number_sequences" TO "anon";
GRANT MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE ON "public"."project_number_sequences" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_number_sequences" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_portfolios" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_portfolios" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_portfolios" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_programs" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_programs" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_programs" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_projects" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_projects" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_projects" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_risks" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_risks" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_risks" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_satisfaction_surveys" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_satisfaction_surveys" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_satisfaction_surveys" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_skill_requirements" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_skill_requirements" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_skill_requirements" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_staffing_assignments" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_staffing_assignments" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_staffing_assignments" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_staffing_audit_events" TO "anon";
GRANT MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE ON "public"."project_staffing_audit_events" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_staffing_audit_events" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_staffing_employee_overview" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_staffing_employee_overview" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_staffing_employee_overview" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_staffing_need_skills" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_staffing_need_skills" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_staffing_need_skills" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_staffing_needs" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_staffing_needs" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_staffing_needs" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_staffing_project_overview" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_staffing_project_overview" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_staffing_project_overview" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_staffing_skill_match_overview" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_staffing_skill_match_overview" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_staffing_skill_match_overview" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_task_assignments" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_task_assignments" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_task_assignments" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_tasks" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_tasks" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_tasks" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_time_entries" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_time_entries" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_time_entries" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_work_packages" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_work_packages" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."project_work_packages" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."projects" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."projects" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."projects" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."prospects" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."prospects" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."prospects" TO "service_role";
GRANT SELECT, UPDATE, USAGE ON "public"."prospects_opp_number_seq" TO "anon";
GRANT SELECT, UPDATE, USAGE ON "public"."prospects_opp_number_seq" TO "authenticated";
GRANT SELECT, UPDATE, USAGE ON "public"."prospects_opp_number_seq" TO "service_role";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."tasks" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."tasks" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON "public"."tasks" TO "service_role";

-- Function EXECUTE grants.
GRANT EXECUTE ON FUNCTION public.approve_hr_absence_request_hr(uuid,text) TO "anon";
GRANT EXECUTE ON FUNCTION public.approve_hr_absence_request_hr(uuid,text) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.approve_hr_absence_request_hr(uuid,text) TO "service_role";
GRANT EXECUTE ON FUNCTION public.approve_hr_absence_request_hr(uuid,uuid,uuid,text) TO "anon";
GRANT EXECUTE ON FUNCTION public.approve_hr_absence_request_hr(uuid,uuid,uuid,text) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.approve_hr_absence_request_hr(uuid,uuid,uuid,text) TO "service_role";
GRANT EXECUTE ON FUNCTION public.approve_hr_absence_request_manager(uuid,text) TO "anon";
GRANT EXECUTE ON FUNCTION public.approve_hr_absence_request_manager(uuid,text) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.approve_hr_absence_request_manager(uuid,text) TO "service_role";
GRANT EXECUTE ON FUNCTION public.approve_hr_absence_request_manager(uuid,uuid,uuid,text) TO "anon";
GRANT EXECUTE ON FUNCTION public.approve_hr_absence_request_manager(uuid,uuid,uuid,text) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.approve_hr_absence_request_manager(uuid,uuid,uuid,text) TO "service_role";
GRANT EXECUTE ON FUNCTION public.archive_hr_absence_request(uuid,text) TO "anon";
GRANT EXECUTE ON FUNCTION public.archive_hr_absence_request(uuid,text) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.archive_hr_absence_request(uuid,text) TO "service_role";
GRANT EXECUTE ON FUNCTION public.audit_hr_absence_request_transition() TO "anon";
GRANT EXECUTE ON FUNCTION public.audit_hr_absence_request_transition() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.audit_hr_absence_request_transition() TO "service_role";
GRANT EXECUTE ON FUNCTION public.audit_hr_contract_changes() TO "anon";
GRANT EXECUTE ON FUNCTION public.audit_hr_contract_changes() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.audit_hr_contract_changes() TO "service_role";
GRANT EXECUTE ON FUNCTION public.audit_hr_employee_changes() TO "anon";
GRANT EXECUTE ON FUNCTION public.audit_hr_employee_changes() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.audit_hr_employee_changes() TO "service_role";
GRANT EXECUTE ON FUNCTION public.auto_archive_completed_hr_absence_requests() TO "anon";
GRANT EXECUTE ON FUNCTION public.auto_archive_completed_hr_absence_requests() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.auto_archive_completed_hr_absence_requests() TO "service_role";
GRANT EXECUTE ON FUNCTION public.calculate_hr_absence_amount(uuid,date,date,text,text) TO "anon";
GRANT EXECUTE ON FUNCTION public.calculate_hr_absence_amount(uuid,date,date,text,text) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.calculate_hr_absence_amount(uuid,date,date,text,text) TO "service_role";
GRANT EXECUTE ON FUNCTION public.calculate_hr_employee_contract_costs() TO "anon";
GRANT EXECUTE ON FUNCTION public.calculate_hr_employee_contract_costs() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.calculate_hr_employee_contract_costs() TO "service_role";
GRANT EXECUTE ON FUNCTION public.create_hr_employee_with_contract(uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text,uuid,uuid,uuid,uuid,uuid,date,numeric,text,text,uuid,uuid,date,date,text,text,numeric,numeric,integer,numeric,text,numeric,uuid,numeric,numeric,numeric,numeric,date,date,numeric,boolean,numeric,text,text) TO "anon";
GRANT EXECUTE ON FUNCTION public.create_hr_employee_with_contract(uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text,uuid,uuid,uuid,uuid,uuid,date,numeric,text,text,uuid,uuid,date,date,text,text,numeric,numeric,integer,numeric,text,numeric,uuid,numeric,numeric,numeric,numeric,date,date,numeric,boolean,numeric,text,text) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.create_hr_employee_with_contract(uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text,uuid,uuid,uuid,uuid,uuid,date,numeric,text,text,uuid,uuid,date,date,text,text,numeric,numeric,integer,numeric,text,numeric,uuid,numeric,numeric,numeric,numeric,date,date,numeric,boolean,numeric,text,text) TO "service_role";
GRANT EXECUTE ON FUNCTION public.ensure_default_absence_balances_2026_2027(uuid) TO "anon";
GRANT EXECUTE ON FUNCTION public.ensure_default_absence_balances_2026_2027(uuid) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.ensure_default_absence_balances_2026_2027(uuid) TO "service_role";
GRANT EXECUTE ON FUNCTION public.ensure_hr_absence_balance(uuid) TO "anon";
GRANT EXECUTE ON FUNCTION public.ensure_hr_absence_balance(uuid) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.ensure_hr_absence_balance(uuid) TO "service_role";
GRANT EXECUTE ON FUNCTION public.generate_hr_employee_number(uuid) TO "anon";
GRANT EXECUTE ON FUNCTION public.generate_hr_employee_number(uuid) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.generate_hr_employee_number(uuid) TO "service_role";
GRANT EXECUTE ON FUNCTION public.get_french_easter_date(integer) TO "anon";
GRANT EXECUTE ON FUNCTION public.get_french_easter_date(integer) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.get_french_easter_date(integer) TO "service_role";
GRANT EXECUTE ON FUNCTION public.get_hr_absence_day_amount(date,date,date,text,text) TO "anon";
GRANT EXECUTE ON FUNCTION public.get_hr_absence_day_amount(date,date,date,text,text) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.get_hr_absence_day_amount(date,date,date,text,text) TO "service_role";
GRANT EXECUTE ON FUNCTION public.get_hr_absence_entitlement_rule(uuid,uuid,uuid) TO "anon";
GRANT EXECUTE ON FUNCTION public.get_hr_absence_entitlement_rule(uuid,uuid,uuid) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.get_hr_absence_entitlement_rule(uuid,uuid,uuid) TO "service_role";
GRANT EXECUTE ON FUNCTION public.get_hr_employee_active_contract(uuid,date) TO "anon";
GRANT EXECUTE ON FUNCTION public.get_hr_employee_active_contract(uuid,date) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.get_hr_employee_active_contract(uuid,date) TO "service_role";
GRANT EXECUTE ON FUNCTION public.get_hr_employee_holiday_calendar(uuid) TO "anon";
GRANT EXECUTE ON FUNCTION public.get_hr_employee_holiday_calendar(uuid) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.get_hr_employee_holiday_calendar(uuid) TO "service_role";
GRANT EXECUTE ON FUNCTION public.has_organization_role(uuid,text[]) TO "anon";
GRANT EXECUTE ON FUNCTION public.has_organization_role(uuid,text[]) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.has_organization_role(uuid,text[]) TO "service_role";
GRANT EXECUTE ON FUNCTION public.hr_absence_recalculate_balances_trigger_v5_8() TO "anon";
GRANT EXECUTE ON FUNCTION public.hr_absence_recalculate_balances_trigger_v5_8() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.hr_absence_recalculate_balances_trigger_v5_8() TO "service_role";
GRANT EXECUTE ON FUNCTION public.hr_absence_request_has_column(text) TO "anon";
GRANT EXECUTE ON FUNCTION public.hr_absence_request_has_column(text) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.hr_absence_request_has_column(text) TO "service_role";
GRANT EXECUTE ON FUNCTION public.hr_table_has_column(text,text) TO "anon";
GRANT EXECUTE ON FUNCTION public.hr_table_has_column(text,text) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.hr_table_has_column(text,text) TO "service_role";
GRANT EXECUTE ON FUNCTION public.initialize_hr_after_organization_insert() TO "anon";
GRANT EXECUTE ON FUNCTION public.initialize_hr_after_organization_insert() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.initialize_hr_after_organization_insert() TO "service_role";
GRANT EXECUTE ON FUNCTION public.is_french_public_holiday(date) TO "anon";
GRANT EXECUTE ON FUNCTION public.is_french_public_holiday(date) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.is_french_public_holiday(date) TO "service_role";
GRANT EXECUTE ON FUNCTION public.is_hr_absence_non_working_day(date) TO "anon";
GRANT EXECUTE ON FUNCTION public.is_hr_absence_non_working_day(date) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.is_hr_absence_non_working_day(date) TO "service_role";
GRANT EXECUTE ON FUNCTION public.is_hr_capacity_working_day(date) TO "anon";
GRANT EXECUTE ON FUNCTION public.is_hr_capacity_working_day(date) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.is_hr_capacity_working_day(date) TO "service_role";
GRANT EXECUTE ON FUNCTION public.is_organization_member(uuid) TO "anon";
GRANT EXECUTE ON FUNCTION public.is_organization_member(uuid) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.is_organization_member(uuid) TO "service_role";
GRANT EXECUTE ON FUNCTION public.jsonb_changed_fields(jsonb,jsonb) TO "anon";
GRANT EXECUTE ON FUNCTION public.jsonb_changed_fields(jsonb,jsonb) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.jsonb_changed_fields(jsonb,jsonb) TO "service_role";
GRANT EXECUTE ON FUNCTION public.log_project_audit_event() TO "anon";
GRANT EXECUTE ON FUNCTION public.log_project_audit_event() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.log_project_audit_event() TO "service_role";
GRANT EXECUTE ON FUNCTION public.log_project_staffing_audit_event() TO "anon";
GRANT EXECUTE ON FUNCTION public.log_project_staffing_audit_event() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.log_project_staffing_audit_event() TO "service_role";
GRANT EXECUTE ON FUNCTION public.next_project_code(uuid,integer,text) TO "anon";
GRANT EXECUTE ON FUNCTION public.next_project_code(uuid,integer,text) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.next_project_code(uuid,integer,text) TO "service_role";
GRANT EXECUTE ON FUNCTION public.recalculate_existing_hr_absence_requests_v4() TO "anon";
GRANT EXECUTE ON FUNCTION public.recalculate_existing_hr_absence_requests_v4() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.recalculate_existing_hr_absence_requests_v4() TO "service_role";
GRANT EXECUTE ON FUNCTION public.recalculate_existing_hr_absence_requests_v5() TO "anon";
GRANT EXECUTE ON FUNCTION public.recalculate_existing_hr_absence_requests_v5() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.recalculate_existing_hr_absence_requests_v5() TO "service_role";
GRANT EXECUTE ON FUNCTION public.recalculate_expense_report_totals(uuid) TO "anon";
GRANT EXECUTE ON FUNCTION public.recalculate_expense_report_totals(uuid) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.recalculate_expense_report_totals(uuid) TO "service_role";
GRANT EXECUTE ON FUNCTION public.recalculate_hr_absence_balance(uuid) TO "anon";
GRANT EXECUTE ON FUNCTION public.recalculate_hr_absence_balance(uuid) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.recalculate_hr_absence_balance(uuid) TO "service_role";
GRANT EXECUTE ON FUNCTION public.recalculate_hr_absence_balances_v5_8(uuid) TO "anon";
GRANT EXECUTE ON FUNCTION public.recalculate_hr_absence_balances_v5_8(uuid) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.recalculate_hr_absence_balances_v5_8(uuid) TO "service_role";
GRANT EXECUTE ON FUNCTION public.recalculate_hr_absence_balances_v5_9(uuid) TO "anon";
GRANT EXECUTE ON FUNCTION public.recalculate_hr_absence_balances_v5_9(uuid) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.recalculate_hr_absence_balances_v5_9(uuid) TO "service_role";
GRANT EXECUTE ON FUNCTION public.recalculate_project_physical_progress(uuid) TO "anon";
GRANT EXECUTE ON FUNCTION public.recalculate_project_physical_progress(uuid) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.recalculate_project_physical_progress(uuid) TO "service_role";
GRANT EXECUTE ON FUNCTION public.refresh_project_audit_score_trigger() TO "anon";
GRANT EXECUTE ON FUNCTION public.refresh_project_audit_score_trigger() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.refresh_project_audit_score_trigger() TO "service_role";
GRANT EXECUTE ON FUNCTION public.refresh_project_audit_score(uuid) TO "anon";
GRANT EXECUTE ON FUNCTION public.refresh_project_audit_score(uuid) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.refresh_project_audit_score(uuid) TO "service_role";
GRANT EXECUTE ON FUNCTION public.refresh_project_progress_from_task() TO "anon";
GRANT EXECUTE ON FUNCTION public.refresh_project_progress_from_task() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.refresh_project_progress_from_task() TO "service_role";
GRANT EXECUTE ON FUNCTION public.reject_hr_absence_request(uuid,text) TO "anon";
GRANT EXECUTE ON FUNCTION public.reject_hr_absence_request(uuid,text) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.reject_hr_absence_request(uuid,text) TO "service_role";
GRANT EXECUTE ON FUNCTION public.reject_hr_absence_request(uuid,uuid,uuid,text) TO "anon";
GRANT EXECUTE ON FUNCTION public.reject_hr_absence_request(uuid,uuid,uuid,text) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.reject_hr_absence_request(uuid,uuid,uuid,text) TO "service_role";
GRANT EXECUTE ON FUNCTION public.seed_default_hr_architecture(uuid) TO "anon";
GRANT EXECUTE ON FUNCTION public.seed_default_hr_architecture(uuid) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.seed_default_hr_architecture(uuid) TO "service_role";
GRANT EXECUTE ON FUNCTION public.seed_default_hr_charge_profiles(uuid) TO "anon";
GRANT EXECUTE ON FUNCTION public.seed_default_hr_charge_profiles(uuid) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.seed_default_hr_charge_profiles(uuid) TO "service_role";
GRANT EXECUTE ON FUNCTION public.set_finance_expense_report_number() TO "anon";
GRANT EXECUTE ON FUNCTION public.set_finance_expense_report_number() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.set_finance_expense_report_number() TO "service_role";
GRANT EXECUTE ON FUNCTION public.set_hr_absence_calculation() TO "anon";
GRANT EXECUTE ON FUNCTION public.set_hr_absence_calculation() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.set_hr_absence_calculation() TO "service_role";
GRANT EXECUTE ON FUNCTION public.set_hr_absence_request_archived(uuid,boolean) TO "anon";
GRANT EXECUTE ON FUNCTION public.set_hr_absence_request_archived(uuid,boolean) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.set_hr_absence_request_archived(uuid,boolean) TO "service_role";
GRANT EXECUTE ON FUNCTION public.set_hr_absence_workflow_dates() TO "anon";
GRANT EXECUTE ON FUNCTION public.set_hr_absence_workflow_dates() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.set_hr_absence_workflow_dates() TO "service_role";
GRANT EXECUTE ON FUNCTION public.set_hr_employee_archived(uuid,boolean) TO "anon";
GRANT EXECUTE ON FUNCTION public.set_hr_employee_archived(uuid,boolean) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.set_hr_employee_archived(uuid,boolean) TO "service_role";
GRANT EXECUTE ON FUNCTION public.set_hr_employee_number() TO "anon";
GRANT EXECUTE ON FUNCTION public.set_hr_employee_number() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.set_hr_employee_number() TO "service_role";
GRANT EXECUTE ON FUNCTION public.set_project_financial_derived_values() TO "anon";
GRANT EXECUTE ON FUNCTION public.set_project_financial_derived_values() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.set_project_financial_derived_values() TO "service_role";
GRANT EXECUTE ON FUNCTION public.set_updated_at() TO "anon";
GRANT EXECUTE ON FUNCTION public.set_updated_at() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.set_updated_at() TO "service_role";
GRANT EXECUTE ON FUNCTION public.sync_expense_report_totals() TO "anon";
GRANT EXECUTE ON FUNCTION public.sync_expense_report_totals() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.sync_expense_report_totals() TO "service_role";
GRANT EXECUTE ON FUNCTION public.sync_hr_absence_request_balance() TO "anon";
GRANT EXECUTE ON FUNCTION public.sync_hr_absence_request_balance() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.sync_hr_absence_request_balance() TO "service_role";
GRANT EXECUTE ON FUNCTION public.sync_project_from_opportunity() TO "anon";
GRANT EXECUTE ON FUNCTION public.sync_project_from_opportunity() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.sync_project_from_opportunity() TO "service_role";
GRANT EXECUTE ON FUNCTION public.update_hr_absence_request_status_dynamic_v6(uuid,text,uuid,text) TO "anon";
GRANT EXECUTE ON FUNCTION public.update_hr_absence_request_status_dynamic_v6(uuid,text,uuid,text) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.update_hr_absence_request_status_dynamic_v6(uuid,text,uuid,text) TO "service_role";
GRANT EXECUTE ON FUNCTION public.update_hr_absence_request_status_dynamic(uuid,text,uuid,text) TO "anon";
GRANT EXECUTE ON FUNCTION public.update_hr_absence_request_status_dynamic(uuid,text,uuid,text) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.update_hr_absence_request_status_dynamic(uuid,text,uuid,text) TO "service_role";
GRANT EXECUTE ON FUNCTION public.update_hr_employee_with_contract(uuid,jsonb) TO "anon";
GRANT EXECUTE ON FUNCTION public.update_hr_employee_with_contract(uuid,jsonb) TO "authenticated";
GRANT EXECUTE ON FUNCTION public.update_hr_employee_with_contract(uuid,jsonb) TO "service_role";
GRANT EXECUTE ON FUNCTION public.validate_hr_absence_request_periods() TO "anon";
GRANT EXECUTE ON FUNCTION public.validate_hr_absence_request_periods() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.validate_hr_absence_request_periods() TO "service_role";
GRANT EXECUTE ON FUNCTION public.validate_hr_absence_request_scope() TO "anon";
GRANT EXECUTE ON FUNCTION public.validate_hr_absence_request_scope() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.validate_hr_absence_request_scope() TO "service_role";
GRANT EXECUTE ON FUNCTION public.validate_hr_absence_status_transition() TO "anon";
GRANT EXECUTE ON FUNCTION public.validate_hr_absence_status_transition() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.validate_hr_absence_status_transition() TO "service_role";
GRANT EXECUTE ON FUNCTION public.validate_hr_employee_contract_relations() TO "anon";
GRANT EXECUTE ON FUNCTION public.validate_hr_employee_contract_relations() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.validate_hr_employee_contract_relations() TO "service_role";
GRANT EXECUTE ON FUNCTION public.validate_hr_employee_relations() TO "anon";
GRANT EXECUTE ON FUNCTION public.validate_hr_employee_relations() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.validate_hr_employee_relations() TO "service_role";

-- Exact routine ACL normalization for functions whose remote ACL removes PostgreSQL's default PUBLIC EXECUTE.
REVOKE EXECUTE ON FUNCTION public.create_hr_employee_with_contract(uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text,uuid,uuid,uuid,uuid,uuid,date,numeric,text,text,uuid,uuid,date,date,text,text,numeric,numeric,integer,numeric,text,numeric,uuid,numeric,numeric,numeric,numeric,date,date,numeric,boolean,numeric,text,text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.generate_hr_employee_number(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.has_organization_role(uuid,text[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_organization_member(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.log_project_audit_event() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.next_project_code(uuid,integer,text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.recalculate_expense_report_totals(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.recalculate_project_physical_progress(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.refresh_project_audit_score(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.refresh_project_progress_from_task() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.seed_default_hr_architecture(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.set_hr_absence_request_archived(uuid,boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.set_hr_employee_archived(uuid,boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.update_hr_employee_with_contract(uuid,jsonb) FROM PUBLIC;
-- End of schema-only baseline candidate.
