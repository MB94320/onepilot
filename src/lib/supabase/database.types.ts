export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      external_organizations: {
        Row: {
          id: string
          organization_id: string
          legal_name: string
          trade_name: string | null
          roles: string[]
          registration_identifier: string | null
          vat_number: string | null
          email: string | null
          phone: string | null
          address: Json
          status: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          legal_name: string
          trade_name?: string | null
          roles?: string[]
          registration_identifier?: string | null
          vat_number?: string | null
          email?: string | null
          phone?: string | null
          address?: Json
          status?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          legal_name?: string
          trade_name?: string | null
          roles?: string[]
          registration_identifier?: string | null
          vat_number?: string | null
          email?: string | null
          phone?: string | null
          address?: Json
          status?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: [{
          foreignKeyName: "external_organizations_organization_id_fkey"
          columns: ["organization_id"]
          isOneToOne: false
          referencedRelation: "organizations"
          referencedColumns: ["id"]
        }]
      }
      audit_logs: {
        Row: {
          action: string
          created_at: string | null
          details: string | null
          id: string
          organization_id: string | null
          user_email: string
        }
        Insert: {
          action: string
          created_at?: string | null
          details?: string | null
          id?: string
          organization_id?: string | null
          user_email: string
        }
        Update: {
          action?: string
          created_at?: string | null
          details?: string | null
          id?: string
          organization_id?: string | null
          user_email?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      authorization_audit_logs: {
        Row: {
          action_key: string
          decision: string
          decision_source: string
          id: string
          metadata: Json
          module_key: string
          occurred_at: string
          organization_id: string | null
          reason: string
          request_id: string | null
          resource_id: string | null
          resource_type: string | null
          submodule_key: string | null
          user_id: string | null
        }
        Insert: {
          action_key: string
          decision: string
          decision_source: string
          id?: string
          metadata?: Json
          module_key: string
          occurred_at?: string
          organization_id?: string | null
          reason: string
          request_id?: string | null
          resource_id?: string | null
          resource_type?: string | null
          submodule_key?: string | null
          user_id?: string | null
        }
        Update: {
          action_key?: string
          decision?: string
          decision_source?: string
          id?: string
          metadata?: Json
          module_key?: string
          occurred_at?: string
          organization_id?: string | null
          reason?: string
          request_id?: string | null
          resource_id?: string | null
          resource_type?: string | null
          submodule_key?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "authorization_audit_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          address: string | null
          city: string | null
          contact: string | null
          contact_role: string | null
          country: string | null
          created_at: string | null
          email: string | null
          id: string
          name: string | null
          notes: string | null
          organization_id: string | null
          phone: string | null
          sector: string | null
          service: string | null
          zip: string | null
        }
        Insert: {
          address?: string | null
          city?: string | null
          contact?: string | null
          contact_role?: string | null
          country?: string | null
          created_at?: string | null
          email?: string | null
          id?: string
          name?: string | null
          notes?: string | null
          organization_id?: string | null
          phone?: string | null
          sector?: string | null
          service?: string | null
          zip?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          contact?: string | null
          contact_role?: string | null
          country?: string | null
          created_at?: string | null
          email?: string | null
          id?: string
          name?: string | null
          notes?: string | null
          organization_id?: string | null
          phone?: string | null
          sector?: string | null
          service?: string | null
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clients_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      commande_lignes: {
        Row: {
          commande_id: string
          created_at: string | null
          date_livraison: string | null
          designation: string
          id: string
          montant_total: number
          montant_unitaire: number
          num_lot: string | null
          quantite: number
        }
        Insert: {
          commande_id: string
          created_at?: string | null
          date_livraison?: string | null
          designation: string
          id?: string
          montant_total?: number
          montant_unitaire?: number
          num_lot?: string | null
          quantite?: number
        }
        Update: {
          commande_id?: string
          created_at?: string | null
          date_livraison?: string | null
          designation?: string
          id?: string
          montant_total?: number
          montant_unitaire?: number
          num_lot?: string | null
          quantite?: number
        }
        Relationships: [
          {
            foreignKeyName: "commande_lignes_commande_id_fkey"
            columns: ["commande_id"]
            isOneToOne: false
            referencedRelation: "commandes"
            referencedColumns: ["id"]
          },
        ]
      }
      commande_revues: {
        Row: {
          commande_id: string
          commentaire_general: string | null
          created_at: string | null
          critere_commentaires: Json
          critere_valeurs: Json
          date_revue: string | null
          id: string
          score_pourcent: number
          statut_conformite: string
        }
        Insert: {
          commande_id: string
          commentaire_general?: string | null
          created_at?: string | null
          critere_commentaires?: Json
          critere_valeurs?: Json
          date_revue?: string | null
          id?: string
          score_pourcent?: number
          statut_conformite?: string
        }
        Update: {
          commande_id?: string
          commentaire_general?: string | null
          created_at?: string | null
          critere_commentaires?: Json
          critere_valeurs?: Json
          date_revue?: string | null
          id?: string
          score_pourcent?: number
          statut_conformite?: string
        }
        Relationships: [
          {
            foreignKeyName: "commande_revues_commande_id_fkey"
            columns: ["commande_id"]
            isOneToOne: true
            referencedRelation: "commandes"
            referencedColumns: ["id"]
          },
        ]
      }
      commandes: {
        Row: {
          client_id: string | null
          commentaire: string | null
          created_at: string | null
          date_commande: string | null
          date_livraison_prevue: string | null
          date_validation_ptf: string | null
          fournisseur_id: string | null
          id: string
          montant_total: number | null
          numero_commande: string | null
          organization_id: string | null
          projet_id: string | null
          prospect_id: string | null
          statut: string | null
          titre_commande: string | null
          type_commande: string | null
        }
        Insert: {
          client_id?: string | null
          commentaire?: string | null
          created_at?: string | null
          date_commande?: string | null
          date_livraison_prevue?: string | null
          date_validation_ptf?: string | null
          fournisseur_id?: string | null
          id?: string
          montant_total?: number | null
          numero_commande?: string | null
          organization_id?: string | null
          projet_id?: string | null
          prospect_id?: string | null
          statut?: string | null
          titre_commande?: string | null
          type_commande?: string | null
        }
        Update: {
          client_id?: string | null
          commentaire?: string | null
          created_at?: string | null
          date_commande?: string | null
          date_livraison_prevue?: string | null
          date_validation_ptf?: string | null
          fournisseur_id?: string | null
          id?: string
          montant_total?: number | null
          numero_commande?: string | null
          organization_id?: string | null
          projet_id?: string | null
          prospect_id?: string | null
          statut?: string | null
          titre_commande?: string | null
          type_commande?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "commandes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commandes_fournisseur_id_fkey"
            columns: ["fournisseur_id"]
            isOneToOne: false
            referencedRelation: "fournisseurs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commandes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commandes_projet_id_fkey"
            columns: ["projet_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commandes_prospect_id_fkey"
            columns: ["prospect_id"]
            isOneToOne: false
            referencedRelation: "prospects"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          created_at: string
          id: string
          name: string
          slug: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      finance_expense_items: {
        Row: {
          amount_eur: number
          amount_excluding_tax: number
          amount_including_tax: number
          archived_at: string | null
          billable_to_client: boolean
          client_name: string | null
          control_comment: string | null
          created_at: string
          currency: string
          exchange_rate: number
          expense_date: string
          guest_names: string | null
          id: string
          is_compliant: boolean | null
          justification: string | null
          meeting_purpose: string | null
          mileage_km: number
          mission_reference: string | null
          nature: string
          organization_id: string
          payment_method: string
          project_id: string | null
          receipt_number: string | null
          receipt_status: string
          receipt_url: string | null
          report_id: string
          supplier_name: string | null
          travel_location: string | null
          updated_at: string
          vat_amount: number
        }
        Insert: {
          amount_eur?: number
          amount_excluding_tax?: number
          amount_including_tax?: number
          archived_at?: string | null
          billable_to_client?: boolean
          client_name?: string | null
          control_comment?: string | null
          created_at?: string
          currency?: string
          exchange_rate?: number
          expense_date: string
          guest_names?: string | null
          id?: string
          is_compliant?: boolean | null
          justification?: string | null
          meeting_purpose?: string | null
          mileage_km?: number
          mission_reference?: string | null
          nature: string
          organization_id: string
          payment_method?: string
          project_id?: string | null
          receipt_number?: string | null
          receipt_status?: string
          receipt_url?: string | null
          report_id: string
          supplier_name?: string | null
          travel_location?: string | null
          updated_at?: string
          vat_amount?: number
        }
        Update: {
          amount_eur?: number
          amount_excluding_tax?: number
          amount_including_tax?: number
          archived_at?: string | null
          billable_to_client?: boolean
          client_name?: string | null
          control_comment?: string | null
          created_at?: string
          currency?: string
          exchange_rate?: number
          expense_date?: string
          guest_names?: string | null
          id?: string
          is_compliant?: boolean | null
          justification?: string | null
          meeting_purpose?: string | null
          mileage_km?: number
          mission_reference?: string | null
          nature?: string
          organization_id?: string
          payment_method?: string
          project_id?: string | null
          receipt_number?: string | null
          receipt_status?: string
          receipt_url?: string | null
          report_id?: string
          supplier_name?: string | null
          travel_location?: string | null
          updated_at?: string
          vat_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "finance_expense_items_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_expense_items_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_expense_items_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "finance_expense_items_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "finance_expense_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_expense_reports: {
        Row: {
          agency_name: string | null
          approved_at: string | null
          archived_at: string | null
          billable_to_client: boolean
          client_name: string | null
          company_name: string | null
          created_at: string
          employee_id: string | null
          employee_name: string
          employee_number: string | null
          expense_month: string
          finance_approved_at: string | null
          finance_approved_by: string | null
          finance_comment: string | null
          id: string
          manager_approved_at: string | null
          manager_approved_by: string | null
          manager_comment: string | null
          organization_id: string
          paid_at: string | null
          payment_method: string | null
          project_id: string | null
          reimbursable_amount: number
          reimbursement_reference: string | null
          report_number: string
          status: string
          submitted_at: string | null
          total_amount: number
          training_related: boolean
          updated_at: string
        }
        Insert: {
          agency_name?: string | null
          approved_at?: string | null
          archived_at?: string | null
          billable_to_client?: boolean
          client_name?: string | null
          company_name?: string | null
          created_at?: string
          employee_id?: string | null
          employee_name: string
          employee_number?: string | null
          expense_month: string
          finance_approved_at?: string | null
          finance_approved_by?: string | null
          finance_comment?: string | null
          id?: string
          manager_approved_at?: string | null
          manager_approved_by?: string | null
          manager_comment?: string | null
          organization_id: string
          paid_at?: string | null
          payment_method?: string | null
          project_id?: string | null
          reimbursable_amount?: number
          reimbursement_reference?: string | null
          report_number: string
          status?: string
          submitted_at?: string | null
          total_amount?: number
          training_related?: boolean
          updated_at?: string
        }
        Update: {
          agency_name?: string | null
          approved_at?: string | null
          archived_at?: string | null
          billable_to_client?: boolean
          client_name?: string | null
          company_name?: string | null
          created_at?: string
          employee_id?: string | null
          employee_name?: string
          employee_number?: string | null
          expense_month?: string
          finance_approved_at?: string | null
          finance_approved_by?: string | null
          finance_comment?: string | null
          id?: string
          manager_approved_at?: string | null
          manager_approved_by?: string | null
          manager_comment?: string | null
          organization_id?: string
          paid_at?: string | null
          payment_method?: string | null
          project_id?: string | null
          reimbursable_amount?: number
          reimbursement_reference?: string | null
          report_number?: string
          status?: string
          submitted_at?: string | null
          total_amount?: number
          training_related?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "finance_expense_reports_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_expense_reports_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "finance_expense_reports_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_expense_reports_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "finance_expense_reports_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "finance_expense_reports_finance_approved_by_fkey"
            columns: ["finance_approved_by"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_expense_reports_finance_approved_by_fkey"
            columns: ["finance_approved_by"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "finance_expense_reports_finance_approved_by_fkey"
            columns: ["finance_approved_by"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_expense_reports_finance_approved_by_fkey"
            columns: ["finance_approved_by"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "finance_expense_reports_finance_approved_by_fkey"
            columns: ["finance_approved_by"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "finance_expense_reports_manager_approved_by_fkey"
            columns: ["manager_approved_by"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_expense_reports_manager_approved_by_fkey"
            columns: ["manager_approved_by"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "finance_expense_reports_manager_approved_by_fkey"
            columns: ["manager_approved_by"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_expense_reports_manager_approved_by_fkey"
            columns: ["manager_approved_by"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "finance_expense_reports_manager_approved_by_fkey"
            columns: ["manager_approved_by"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "finance_expense_reports_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_expense_reports_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_expense_reports_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
        ]
      }
      fournisseurs: {
        Row: {
          address: string | null
          city: string | null
          contact: string | null
          contact_role: string | null
          country: string | null
          created_at: string | null
          email: string | null
          id: string
          name: string
          notes: string | null
          organization_id: string | null
          phone: string | null
          sector: string | null
          service: string | null
          zip: string | null
        }
        Insert: {
          address?: string | null
          city?: string | null
          contact?: string | null
          contact_role?: string | null
          country?: string | null
          created_at?: string | null
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          organization_id?: string | null
          phone?: string | null
          sector?: string | null
          service?: string | null
          zip?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          contact?: string | null
          contact_role?: string | null
          country?: string | null
          created_at?: string | null
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          organization_id?: string | null
          phone?: string | null
          sector?: string | null
          service?: string | null
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fournisseurs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_absence_approvals: {
        Row: {
          action: string
          actor_employee_id: string | null
          actor_role: string | null
          actor_user_id: string | null
          comment: string | null
          created_at: string
          id: string
          next_status: string
          organization_id: string
          previous_status: string | null
          request_id: string
        }
        Insert: {
          action: string
          actor_employee_id?: string | null
          actor_role?: string | null
          actor_user_id?: string | null
          comment?: string | null
          created_at?: string
          id?: string
          next_status: string
          organization_id: string
          previous_status?: string | null
          request_id: string
        }
        Update: {
          action?: string
          actor_employee_id?: string | null
          actor_role?: string | null
          actor_user_id?: string | null
          comment?: string | null
          created_at?: string
          id?: string
          next_status?: string
          organization_id?: string
          previous_status?: string | null
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_absence_approvals_actor_employee_id_fkey"
            columns: ["actor_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_approvals_actor_employee_id_fkey"
            columns: ["actor_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "hr_absence_approvals_actor_employee_id_fkey"
            columns: ["actor_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_approvals_actor_employee_id_fkey"
            columns: ["actor_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_absence_approvals_actor_employee_id_fkey"
            columns: ["actor_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_absence_approvals_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_approvals_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "hr_absence_request_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_approvals_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "hr_absence_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_absence_balances: {
        Row: {
          absence_type_id: string
          accrued_amount: number
          adjustment_amount: number
          annual_entitlement: number
          calculated_at: string | null
          carried_over_amount: number
          consumed_amount: number
          created_at: string
          created_by: string | null
          employee_id: string
          entitlement_rule_id: string | null
          id: string
          notes: string | null
          opening_balance: number
          organization_id: string
          pending_amount: number
          period_end: string
          period_start: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          absence_type_id: string
          accrued_amount?: number
          adjustment_amount?: number
          annual_entitlement?: number
          calculated_at?: string | null
          carried_over_amount?: number
          consumed_amount?: number
          created_at?: string
          created_by?: string | null
          employee_id: string
          entitlement_rule_id?: string | null
          id?: string
          notes?: string | null
          opening_balance?: number
          organization_id: string
          pending_amount?: number
          period_end: string
          period_start: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          absence_type_id?: string
          accrued_amount?: number
          adjustment_amount?: number
          annual_entitlement?: number
          calculated_at?: string | null
          carried_over_amount?: number
          consumed_amount?: number
          created_at?: string
          created_by?: string | null
          employee_id?: string
          entitlement_rule_id?: string | null
          id?: string
          notes?: string | null
          opening_balance?: number
          organization_id?: string
          pending_amount?: number
          period_end?: string
          period_start?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_absence_balances_absence_type_id_fkey"
            columns: ["absence_type_id"]
            isOneToOne: false
            referencedRelation: "hr_absence_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_balances_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_balances_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "hr_absence_balances_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_balances_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_absence_balances_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_absence_balances_entitlement_rule_id_fkey"
            columns: ["entitlement_rule_id"]
            isOneToOne: false
            referencedRelation: "hr_absence_entitlement_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_balances_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_absence_entitlement_rules: {
        Row: {
          absence_type_id: string
          accrual_frequency: string
          accrual_start_month: number
          annual_entitlement: number
          carryover_allowed: boolean
          contract_type_id: string | null
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          maximum_carryover: number | null
          notes: string | null
          organization_id: string
          prorata_on_arrival: boolean
          prorata_on_departure: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          absence_type_id: string
          accrual_frequency?: string
          accrual_start_month?: number
          annual_entitlement?: number
          carryover_allowed?: boolean
          contract_type_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          maximum_carryover?: number | null
          notes?: string | null
          organization_id: string
          prorata_on_arrival?: boolean
          prorata_on_departure?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          absence_type_id?: string
          accrual_frequency?: string
          accrual_start_month?: number
          annual_entitlement?: number
          carryover_allowed?: boolean
          contract_type_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          maximum_carryover?: number | null
          notes?: string | null
          organization_id?: string
          prorata_on_arrival?: boolean
          prorata_on_departure?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_absence_entitlement_rules_absence_type_id_fkey"
            columns: ["absence_type_id"]
            isOneToOne: false
            referencedRelation: "hr_absence_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_entitlement_rules_contract_type_id_fkey"
            columns: ["contract_type_id"]
            isOneToOne: false
            referencedRelation: "hr_contract_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_entitlement_rules_contract_type_id_fkey"
            columns: ["contract_type_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["contract_type_id"]
          },
          {
            foreignKeyName: "hr_absence_entitlement_rules_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_absence_requests: {
        Row: {
          absence_type_id: string
          approved_at: string | null
          archived_at: string | null
          archived_by: string | null
          balance_id: string | null
          calculation_details: Json
          calendar_days: number
          cancelled_at: string | null
          contract_type_id: string | null
          created_at: string
          created_by: string | null
          document_name: string | null
          document_url: string | null
          employee_comment: string | null
          employee_id: string
          end_date: string
          end_period: string
          holiday_calendar_id: string | null
          holiday_days: number
          hr_comment: string | null
          hr_reviewed_at: string | null
          hr_reviewed_by: string | null
          id: string
          is_archived: boolean
          manager_comment: string | null
          manager_employee_id: string | null
          manager_reviewed_at: string | null
          manager_reviewed_by: string | null
          non_working_days: number
          organization_id: string
          reason: string | null
          rejected_at: string | null
          requested_amount: number
          start_date: string
          start_period: string
          status: string
          submitted_at: string | null
          updated_at: string
          updated_by: string | null
          work_schedule_id: string | null
          working_days: number
        }
        Insert: {
          absence_type_id: string
          approved_at?: string | null
          archived_at?: string | null
          archived_by?: string | null
          balance_id?: string | null
          calculation_details?: Json
          calendar_days?: number
          cancelled_at?: string | null
          contract_type_id?: string | null
          created_at?: string
          created_by?: string | null
          document_name?: string | null
          document_url?: string | null
          employee_comment?: string | null
          employee_id: string
          end_date: string
          end_period?: string
          holiday_calendar_id?: string | null
          holiday_days?: number
          hr_comment?: string | null
          hr_reviewed_at?: string | null
          hr_reviewed_by?: string | null
          id?: string
          is_archived?: boolean
          manager_comment?: string | null
          manager_employee_id?: string | null
          manager_reviewed_at?: string | null
          manager_reviewed_by?: string | null
          non_working_days?: number
          organization_id: string
          reason?: string | null
          rejected_at?: string | null
          requested_amount: number
          start_date: string
          start_period?: string
          status?: string
          submitted_at?: string | null
          updated_at?: string
          updated_by?: string | null
          work_schedule_id?: string | null
          working_days?: number
        }
        Update: {
          absence_type_id?: string
          approved_at?: string | null
          archived_at?: string | null
          archived_by?: string | null
          balance_id?: string | null
          calculation_details?: Json
          calendar_days?: number
          cancelled_at?: string | null
          contract_type_id?: string | null
          created_at?: string
          created_by?: string | null
          document_name?: string | null
          document_url?: string | null
          employee_comment?: string | null
          employee_id?: string
          end_date?: string
          end_period?: string
          holiday_calendar_id?: string | null
          holiday_days?: number
          hr_comment?: string | null
          hr_reviewed_at?: string | null
          hr_reviewed_by?: string | null
          id?: string
          is_archived?: boolean
          manager_comment?: string | null
          manager_employee_id?: string | null
          manager_reviewed_at?: string | null
          manager_reviewed_by?: string | null
          non_working_days?: number
          organization_id?: string
          reason?: string | null
          rejected_at?: string | null
          requested_amount?: number
          start_date?: string
          start_period?: string
          status?: string
          submitted_at?: string | null
          updated_at?: string
          updated_by?: string | null
          work_schedule_id?: string | null
          working_days?: number
        }
        Relationships: [
          {
            foreignKeyName: "hr_absence_requests_absence_type_id_fkey"
            columns: ["absence_type_id"]
            isOneToOne: false
            referencedRelation: "hr_absence_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_requests_balance_id_fkey"
            columns: ["balance_id"]
            isOneToOne: false
            referencedRelation: "hr_absence_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_requests_contract_type_id_fkey"
            columns: ["contract_type_id"]
            isOneToOne: false
            referencedRelation: "hr_contract_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_requests_contract_type_id_fkey"
            columns: ["contract_type_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["contract_type_id"]
          },
          {
            foreignKeyName: "hr_absence_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "hr_absence_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_absence_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_absence_requests_holiday_calendar_id_fkey"
            columns: ["holiday_calendar_id"]
            isOneToOne: false
            referencedRelation: "hr_holiday_calendars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_requests_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_requests_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "hr_absence_requests_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_requests_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_absence_requests_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_absence_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_requests_work_schedule_id_fkey"
            columns: ["work_schedule_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["work_schedule_id"]
          },
          {
            foreignKeyName: "hr_absence_requests_work_schedule_id_fkey"
            columns: ["work_schedule_id"]
            isOneToOne: false
            referencedRelation: "hr_work_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_absence_types: {
        Row: {
          category: string
          code: string
          color: string
          created_at: string
          created_by: string | null
          description: string | null
          display_order: number
          hr_review_is_blocking: boolean
          id: string
          is_active: boolean
          is_paid: boolean
          is_visible_to_employee: boolean
          name: string
          organization_id: string
          reduces_capacity: boolean
          requires_document: boolean
          requires_hr_review: boolean
          requires_manager_approval: boolean
          unit: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          category?: string
          code: string
          color?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          hr_review_is_blocking?: boolean
          id?: string
          is_active?: boolean
          is_paid?: boolean
          is_visible_to_employee?: boolean
          name: string
          organization_id: string
          reduces_capacity?: boolean
          requires_document?: boolean
          requires_hr_review?: boolean
          requires_manager_approval?: boolean
          unit?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category?: string
          code?: string
          color?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          hr_review_is_blocking?: boolean
          id?: string
          is_active?: boolean
          is_paid?: boolean
          is_visible_to_employee?: boolean
          name?: string
          organization_id?: string
          reduces_capacity?: boolean
          requires_document?: boolean
          requires_hr_review?: boolean
          requires_manager_approval?: boolean
          unit?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_absence_types_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_audit_logs: {
        Row: {
          action: string
          changed_fields: string[]
          created_at: string | null
          employee_id: string | null
          entity_id: string
          entity_type: string
          id: string
          metadata: Json
          new_values: Json | null
          old_values: Json | null
          organization_id: string
          performed_at: string
          performed_by: string | null
        }
        Insert: {
          action: string
          changed_fields?: string[]
          created_at?: string | null
          employee_id?: string | null
          entity_id: string
          entity_type: string
          id?: string
          metadata?: Json
          new_values?: Json | null
          old_values?: Json | null
          organization_id: string
          performed_at?: string
          performed_by?: string | null
        }
        Update: {
          action?: string
          changed_fields?: string[]
          created_at?: string | null
          employee_id?: string | null
          entity_id?: string
          entity_type?: string
          id?: string
          metadata?: Json
          new_values?: Json | null
          old_values?: Json | null
          organization_id?: string
          performed_at?: string
          performed_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_audit_logs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_audit_logs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "hr_audit_logs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_audit_logs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_audit_logs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_audit_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_contract_types: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          default_notice_months: number
          default_probation_months: number
          description: string | null
          display_order: number
          employment_category: string
          employment_status: string
          id: string
          is_active: boolean
          is_external: boolean
          is_permanent: boolean
          name: string
          organization_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          default_notice_months?: number
          default_probation_months?: number
          description?: string | null
          display_order?: number
          employment_category?: string
          employment_status?: string
          id?: string
          is_active?: boolean
          is_external?: boolean
          is_permanent?: boolean
          name: string
          organization_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          default_notice_months?: number
          default_probation_months?: number
          description?: string | null
          display_order?: number
          employment_category?: string
          employment_status?: string
          id?: string
          is_active?: boolean
          is_external?: boolean
          is_permanent?: boolean
          name?: string
          organization_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_contract_types_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_departments: {
        Row: {
          code: string
          cost_center_code: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean
          name: string
          organization_id: string
          parent_department_id: string | null
          site_id: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          code: string
          cost_center_code?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          organization_id: string
          parent_department_id?: string | null
          site_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code?: string
          cost_center_code?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          organization_id?: string
          parent_department_id?: string | null
          site_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_departments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_departments_parent_department_id_fkey"
            columns: ["parent_department_id"]
            isOneToOne: false
            referencedRelation: "hr_departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_departments_parent_department_id_fkey"
            columns: ["parent_department_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["department_id"]
          },
          {
            foreignKeyName: "hr_departments_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["site_id"]
          },
          {
            foreignKeyName: "hr_departments_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "hr_sites"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_employee_contracts: {
        Row: {
          cost_currency: string | null
          activity_rate: number
          annual_employer_cost: number | null
          annual_gross_salary: number | null
          annual_working_days: number | null
          comments: string | null
          compensation_mode: string
          contract_number: string | null
          contract_type_id: string | null
          created_at: string
          created_by: string | null
          daily_cost: number | null
          daily_working_hours: number | null
          employee_id: string
          employer_charge_profile_id: string | null
          employer_charge_rate: number
          employment_status: string
          end_date: string | null
          external_daily_rate: number | null
          external_hourly_rate: number | null
          external_overhead_rate: number
          gross_hourly_rate: number | null
          hourly_cost: number | null
          id: string
          is_active: boolean
          is_primary: boolean
          leave_acquisition_end_day: number | null
          leave_acquisition_end_month: number | null
          leave_acquisition_start_day: number | null
          leave_acquisition_start_month: number | null
          leave_carryover_allowed: boolean | null
          leave_carryover_max_days: number | null
          leave_prorata_on_arrival: boolean | null
          leave_prorata_on_departure: boolean | null
          leave_prorate_on_entry: boolean | null
          leave_prorate_on_exit: boolean | null
          loaded_daily_cost: number | null
          loaded_hourly_cost: number | null
          maximum_leave_carryover: number | null
          monthly_employer_cost: number | null
          monthly_gross_salary: number | null
          notice_duration_months: number | null
          organization_id: string
          paid_leave_annual_days: number | null
          paid_leave_annual_entitlement: number | null
          probation_duration_months: number | null
          probation_end_date: string | null
          probation_renewable: boolean
          probation_renewed: boolean
          probation_start_date: string | null
          rtt_annual_entitlement: number | null
          rtt_employee_annual_days: number | null
          rtt_employee_annual_entitlement: number | null
          rtt_employer_annual_days: number | null
          rtt_employer_annual_entitlement: number | null
          start_date: string
          status: string
          updated_at: string
          updated_by: string | null
          weekly_hours: number | null
          weekly_pattern: Json | null
          weekly_work_pattern: Json | null
          work_schedule_id: string | null
          working_time_type: string
        }
        Insert: {
          cost_currency?: string | null
          activity_rate?: number
          annual_employer_cost?: number | null
          annual_gross_salary?: number | null
          annual_working_days?: number | null
          comments?: string | null
          compensation_mode?: string
          contract_number?: string | null
          contract_type_id?: string | null
          created_at?: string
          created_by?: string | null
          daily_cost?: number | null
          daily_working_hours?: number | null
          employee_id: string
          employer_charge_profile_id?: string | null
          employer_charge_rate?: number
          employment_status?: string
          end_date?: string | null
          external_daily_rate?: number | null
          external_hourly_rate?: number | null
          external_overhead_rate?: number
          gross_hourly_rate?: number | null
          hourly_cost?: number | null
          id?: string
          is_active?: boolean
          is_primary?: boolean
          leave_acquisition_end_day?: number | null
          leave_acquisition_end_month?: number | null
          leave_acquisition_start_day?: number | null
          leave_acquisition_start_month?: number | null
          leave_carryover_allowed?: boolean | null
          leave_carryover_max_days?: number | null
          leave_prorata_on_arrival?: boolean | null
          leave_prorata_on_departure?: boolean | null
          leave_prorate_on_entry?: boolean | null
          leave_prorate_on_exit?: boolean | null
          loaded_daily_cost?: number | null
          loaded_hourly_cost?: number | null
          maximum_leave_carryover?: number | null
          monthly_employer_cost?: number | null
          monthly_gross_salary?: number | null
          notice_duration_months?: number | null
          organization_id: string
          paid_leave_annual_days?: number | null
          paid_leave_annual_entitlement?: number | null
          probation_duration_months?: number | null
          probation_end_date?: string | null
          probation_renewable?: boolean
          probation_renewed?: boolean
          probation_start_date?: string | null
          rtt_annual_entitlement?: number | null
          rtt_employee_annual_days?: number | null
          rtt_employee_annual_entitlement?: number | null
          rtt_employer_annual_days?: number | null
          rtt_employer_annual_entitlement?: number | null
          start_date: string
          status?: string
          updated_at?: string
          updated_by?: string | null
          weekly_hours?: number | null
          weekly_pattern?: Json | null
          weekly_work_pattern?: Json | null
          work_schedule_id?: string | null
          working_time_type?: string
        }
        Update: {
          cost_currency?: string | null
          activity_rate?: number
          annual_employer_cost?: number | null
          annual_gross_salary?: number | null
          annual_working_days?: number | null
          comments?: string | null
          compensation_mode?: string
          contract_number?: string | null
          contract_type_id?: string | null
          created_at?: string
          created_by?: string | null
          daily_cost?: number | null
          daily_working_hours?: number | null
          employee_id?: string
          employer_charge_profile_id?: string | null
          employer_charge_rate?: number
          employment_status?: string
          end_date?: string | null
          external_daily_rate?: number | null
          external_hourly_rate?: number | null
          external_overhead_rate?: number
          gross_hourly_rate?: number | null
          hourly_cost?: number | null
          id?: string
          is_active?: boolean
          is_primary?: boolean
          leave_acquisition_end_day?: number | null
          leave_acquisition_end_month?: number | null
          leave_acquisition_start_day?: number | null
          leave_acquisition_start_month?: number | null
          leave_carryover_allowed?: boolean | null
          leave_carryover_max_days?: number | null
          leave_prorata_on_arrival?: boolean | null
          leave_prorata_on_departure?: boolean | null
          leave_prorate_on_entry?: boolean | null
          leave_prorate_on_exit?: boolean | null
          loaded_daily_cost?: number | null
          loaded_hourly_cost?: number | null
          maximum_leave_carryover?: number | null
          monthly_employer_cost?: number | null
          monthly_gross_salary?: number | null
          notice_duration_months?: number | null
          organization_id?: string
          paid_leave_annual_days?: number | null
          paid_leave_annual_entitlement?: number | null
          probation_duration_months?: number | null
          probation_end_date?: string | null
          probation_renewable?: boolean
          probation_renewed?: boolean
          probation_start_date?: string | null
          rtt_annual_entitlement?: number | null
          rtt_employee_annual_days?: number | null
          rtt_employee_annual_entitlement?: number | null
          rtt_employer_annual_days?: number | null
          rtt_employer_annual_entitlement?: number | null
          start_date?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
          weekly_hours?: number | null
          weekly_pattern?: Json | null
          weekly_work_pattern?: Json | null
          work_schedule_id?: string | null
          working_time_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_employee_contracts_contract_type_id_fkey"
            columns: ["contract_type_id"]
            isOneToOne: false
            referencedRelation: "hr_contract_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employee_contracts_contract_type_id_fkey"
            columns: ["contract_type_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["contract_type_id"]
          },
          {
            foreignKeyName: "hr_employee_contracts_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employee_contracts_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "hr_employee_contracts_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employee_contracts_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_employee_contracts_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_employee_contracts_employer_charge_profile_id_fkey"
            columns: ["employer_charge_profile_id"]
            isOneToOne: false
            referencedRelation: "hr_employer_charge_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employee_contracts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employee_contracts_work_schedule_id_fkey"
            columns: ["work_schedule_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["work_schedule_id"]
          },
          {
            foreignKeyName: "hr_employee_contracts_work_schedule_id_fkey"
            columns: ["work_schedule_id"]
            isOneToOne: false
            referencedRelation: "hr_work_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_employee_sequences: {
        Row: {
          last_value: number
          organization_id: string
          updated_at: string
        }
        Insert: {
          last_value?: number
          organization_id: string
          updated_at?: string
        }
        Update: {
          last_value?: number
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_employee_sequences_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_employee_skills: {
        Row: {
          archived_at: string | null
          assessment_date: string | null
          assessor_type: string | null
          comments: string | null
          created_at: string
          current_level: number | null
          employee_id: string
          evidence: string | null
          evidence_url: string | null
          id: string
          initial_level: number | null
          interest_level: number | null
          last_self_assessment_at: string | null
          last_used_on: string | null
          level: number
          organization_id: string
          project_context: string | null
          skill_id: string
          status: string | null
          target_level: number | null
          updated_at: string
          validated_at: string | null
          validated_by_employee_id: string | null
          validation_status: string
          years_experience: number | null
        }
        Insert: {
          archived_at?: string | null
          assessment_date?: string | null
          assessor_type?: string | null
          comments?: string | null
          created_at?: string
          current_level?: number | null
          employee_id: string
          evidence?: string | null
          evidence_url?: string | null
          id?: string
          initial_level?: number | null
          interest_level?: number | null
          last_self_assessment_at?: string | null
          last_used_on?: string | null
          level?: number
          organization_id: string
          project_context?: string | null
          skill_id: string
          status?: string | null
          target_level?: number | null
          updated_at?: string
          validated_at?: string | null
          validated_by_employee_id?: string | null
          validation_status?: string
          years_experience?: number | null
        }
        Update: {
          archived_at?: string | null
          assessment_date?: string | null
          assessor_type?: string | null
          comments?: string | null
          created_at?: string
          current_level?: number | null
          employee_id?: string
          evidence?: string | null
          evidence_url?: string | null
          id?: string
          initial_level?: number | null
          interest_level?: number | null
          last_self_assessment_at?: string | null
          last_used_on?: string | null
          level?: number
          organization_id?: string
          project_context?: string | null
          skill_id?: string
          status?: string | null
          target_level?: number | null
          updated_at?: string
          validated_at?: string | null
          validated_by_employee_id?: string | null
          validation_status?: string
          years_experience?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_employee_skills_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employee_skills_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "hr_employee_skills_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employee_skills_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_employee_skills_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_employee_skills_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employee_skills_skill_id_fkey"
            columns: ["skill_id"]
            isOneToOne: false
            referencedRelation: "hr_skills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employee_skills_validated_by_employee_id_fkey"
            columns: ["validated_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employee_skills_validated_by_employee_id_fkey"
            columns: ["validated_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "hr_employee_skills_validated_by_employee_id_fkey"
            columns: ["validated_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employee_skills_validated_by_employee_id_fkey"
            columns: ["validated_by_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_employee_skills_validated_by_employee_id_fkey"
            columns: ["validated_by_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
        ]
      }
      hr_employees: {
        Row: {
          address_line_1: string | null
          address_line_2: string | null
          arrival_date: string | null
          birth_city: string | null
          birth_country_code: string | null
          birth_date: string | null
          city: string | null
          comments: string | null
          country_code: string
          created_at: string
          created_by: string | null
          department_free_text: string | null
          department_id: string | null
          departure_date: string | null
          employee_number: string
          employment_status: string
          experience_years: number
          first_name: string
          function_free_text: string | null
          function_id: string | null
          id: string
          is_active: boolean
          job_free_text: string | null
          job_id: string | null
          last_name: string
          manager_employee_id: string | null
          organization_id: string
          personal_email: string | null
          personal_phone: string | null
          photo_url: string | null
          postal_code: string | null
          preferred_name: string | null
          professional_email: string | null
          professional_phone: string | null
          profile_visibility: string
          region: string | null
          site_free_text: string | null
          site_id: string | null
          title: string | null
          updated_at: string
          updated_by: string | null
          user_id: string | null
        }
        Insert: {
          address_line_1?: string | null
          address_line_2?: string | null
          arrival_date?: string | null
          birth_city?: string | null
          birth_country_code?: string | null
          birth_date?: string | null
          city?: string | null
          comments?: string | null
          country_code?: string
          created_at?: string
          created_by?: string | null
          department_free_text?: string | null
          department_id?: string | null
          departure_date?: string | null
          employee_number: string
          employment_status?: string
          experience_years?: number
          first_name: string
          function_free_text?: string | null
          function_id?: string | null
          id?: string
          is_active?: boolean
          job_free_text?: string | null
          job_id?: string | null
          last_name: string
          manager_employee_id?: string | null
          organization_id: string
          personal_email?: string | null
          personal_phone?: string | null
          photo_url?: string | null
          postal_code?: string | null
          preferred_name?: string | null
          professional_email?: string | null
          professional_phone?: string | null
          profile_visibility?: string
          region?: string | null
          site_free_text?: string | null
          site_id?: string | null
          title?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
        }
        Update: {
          address_line_1?: string | null
          address_line_2?: string | null
          arrival_date?: string | null
          birth_city?: string | null
          birth_country_code?: string | null
          birth_date?: string | null
          city?: string | null
          comments?: string | null
          country_code?: string
          created_at?: string
          created_by?: string | null
          department_free_text?: string | null
          department_id?: string | null
          departure_date?: string | null
          employee_number?: string
          employment_status?: string
          experience_years?: number
          first_name?: string
          function_free_text?: string | null
          function_id?: string | null
          id?: string
          is_active?: boolean
          job_free_text?: string | null
          job_id?: string | null
          last_name?: string
          manager_employee_id?: string | null
          organization_id?: string
          personal_email?: string | null
          personal_phone?: string | null
          photo_url?: string | null
          postal_code?: string | null
          preferred_name?: string | null
          professional_email?: string | null
          professional_phone?: string | null
          profile_visibility?: string
          region?: string | null
          site_free_text?: string | null
          site_id?: string | null
          title?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_employees_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "hr_departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employees_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["department_id"]
          },
          {
            foreignKeyName: "hr_employees_function_id_fkey"
            columns: ["function_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["function_id"]
          },
          {
            foreignKeyName: "hr_employees_function_id_fkey"
            columns: ["function_id"]
            isOneToOne: false
            referencedRelation: "hr_functions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employees_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["job_id"]
          },
          {
            foreignKeyName: "hr_employees_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "hr_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employees_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employees_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "hr_employees_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employees_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_employees_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_employees_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employees_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["site_id"]
          },
          {
            foreignKeyName: "hr_employees_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "hr_sites"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_employer_charge_profiles: {
        Row: {
          charge_rate: number
          code: string
          created_at: string
          created_by: string | null
          description: string | null
          display_order: number
          id: string
          is_active: boolean
          is_default: boolean
          is_system_preset: boolean
          name: string
          organization_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          charge_rate?: number
          code: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          is_default?: boolean
          is_system_preset?: boolean
          name: string
          organization_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          charge_rate?: number
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          is_default?: boolean
          is_system_preset?: boolean
          name?: string
          organization_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_employer_charge_profiles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_functions: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          description: string | null
          display_order: number
          id: string
          is_active: boolean
          is_managerial: boolean
          job_id: string | null
          management_level: number
          name: string
          organization_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          is_managerial?: boolean
          job_id?: string | null
          management_level?: number
          name: string
          organization_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          is_managerial?: boolean
          job_id?: string | null
          management_level?: number
          name?: string
          organization_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_functions_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["job_id"]
          },
          {
            foreignKeyName: "hr_functions_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "hr_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_functions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_holiday_calendars: {
        Row: {
          code: string
          country_code: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          is_default: boolean
          name: string
          organization_id: string
          region_code: string | null
          site_id: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          code: string
          country_code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          name: string
          organization_id: string
          region_code?: string | null
          site_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code?: string
          country_code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          name?: string
          organization_id?: string
          region_code?: string | null
          site_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_holiday_calendars_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_holiday_calendars_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["site_id"]
          },
          {
            foreignKeyName: "hr_holiday_calendars_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "hr_sites"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_holidays: {
        Row: {
          calendar_id: string
          created_at: string
          created_by: string | null
          holiday_date: string
          hours_override: number | null
          id: string
          is_working_day: boolean
          name: string
          organization_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          calendar_id: string
          created_at?: string
          created_by?: string | null
          holiday_date: string
          hours_override?: number | null
          id?: string
          is_working_day?: boolean
          name: string
          organization_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          calendar_id?: string
          created_at?: string
          created_by?: string | null
          holiday_date?: string
          hours_override?: number | null
          id?: string
          is_working_day?: boolean
          name?: string
          organization_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_holidays_calendar_id_fkey"
            columns: ["calendar_id"]
            isOneToOne: false
            referencedRelation: "hr_holiday_calendars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_holidays_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_job_families: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          description: string | null
          display_order: number
          id: string
          is_active: boolean
          name: string
          organization_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          name: string
          organization_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          name?: string
          organization_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_job_families_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_jobs: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          default_experience_years: number | null
          description: string | null
          display_order: number
          id: string
          is_active: boolean
          job_family_id: string | null
          name: string
          organization_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          default_experience_years?: number | null
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          job_family_id?: string | null
          name: string
          organization_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          default_experience_years?: number | null
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          job_family_id?: string | null
          name?: string
          organization_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_jobs_job_family_id_fkey"
            columns: ["job_family_id"]
            isOneToOne: false
            referencedRelation: "hr_job_families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_jobs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_onboarding_plans: {
        Row: {
          archived_at: string | null
          checklist_items: Json
          created_at: string
          created_by: string | null
          decision_comment: string | null
          decision_score: number | null
          employee_id: string
          hr_validation_status: string | null
          id: string
          manager_employee_id: string | null
          manager_validation_status: string | null
          notes: string | null
          onboarding_decision_note: string | null
          onboarding_risk_comment: string | null
          organization_id: string
          probation_validation_comment: string | null
          probation_validation_status: string | null
          progress_percent: number
          recruiter_employee_id: string | null
          risk_comment: string | null
          risk_level: string
          start_date: string | null
          status: string
          target_end_date: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          archived_at?: string | null
          checklist_items?: Json
          created_at?: string
          created_by?: string | null
          decision_comment?: string | null
          decision_score?: number | null
          employee_id: string
          hr_validation_status?: string | null
          id?: string
          manager_employee_id?: string | null
          manager_validation_status?: string | null
          notes?: string | null
          onboarding_decision_note?: string | null
          onboarding_risk_comment?: string | null
          organization_id: string
          probation_validation_comment?: string | null
          probation_validation_status?: string | null
          progress_percent?: number
          recruiter_employee_id?: string | null
          risk_comment?: string | null
          risk_level?: string
          start_date?: string | null
          status?: string
          target_end_date?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          archived_at?: string | null
          checklist_items?: Json
          created_at?: string
          created_by?: string | null
          decision_comment?: string | null
          decision_score?: number | null
          employee_id?: string
          hr_validation_status?: string | null
          id?: string
          manager_employee_id?: string | null
          manager_validation_status?: string | null
          notes?: string | null
          onboarding_decision_note?: string | null
          onboarding_risk_comment?: string | null
          organization_id?: string
          probation_validation_comment?: string | null
          probation_validation_status?: string | null
          progress_percent?: number
          recruiter_employee_id?: string | null
          risk_comment?: string | null
          risk_level?: string
          start_date?: string | null
          status?: string
          target_end_date?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_onboarding_plans_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_onboarding_plans_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "hr_onboarding_plans_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_onboarding_plans_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_onboarding_plans_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_onboarding_plans_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_onboarding_plans_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "hr_onboarding_plans_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_onboarding_plans_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_onboarding_plans_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_onboarding_plans_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_onboarding_plans_recruiter_employee_id_fkey"
            columns: ["recruiter_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_onboarding_plans_recruiter_employee_id_fkey"
            columns: ["recruiter_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "hr_onboarding_plans_recruiter_employee_id_fkey"
            columns: ["recruiter_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_onboarding_plans_recruiter_employee_id_fkey"
            columns: ["recruiter_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_onboarding_plans_recruiter_employee_id_fkey"
            columns: ["recruiter_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
        ]
      }
      hr_review_cycles: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string | null
          id: string
          name: string
          organization_id: string
          period_end: string | null
          period_start: string | null
          review_type: string
          status: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          organization_id: string
          period_end?: string | null
          period_start?: string | null
          review_type?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          organization_id?: string
          period_end?: string | null
          period_start?: string | null
          review_type?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_review_cycles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_review_items: {
        Row: {
          archived_at: string | null
          completed_at: string | null
          completed_objective_count: number
          created_at: string
          created_by: string | null
          cycle_id: string | null
          employee_comment: string | null
          employee_id: string
          employee_validated_at: string | null
          global_rating: number | null
          hr_validated_at: string | null
          id: string
          interview_date: string | null
          manager_comment: string | null
          manager_employee_id: string | null
          manager_validated_at: string | null
          objective_count: number
          organization_id: string
          review_details: Json
          review_year: number
          sent_to_manager_at: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          archived_at?: string | null
          completed_at?: string | null
          completed_objective_count?: number
          created_at?: string
          created_by?: string | null
          cycle_id?: string | null
          employee_comment?: string | null
          employee_id: string
          employee_validated_at?: string | null
          global_rating?: number | null
          hr_validated_at?: string | null
          id?: string
          interview_date?: string | null
          manager_comment?: string | null
          manager_employee_id?: string | null
          manager_validated_at?: string | null
          objective_count?: number
          organization_id: string
          review_details?: Json
          review_year?: number
          sent_to_manager_at?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          archived_at?: string | null
          completed_at?: string | null
          completed_objective_count?: number
          created_at?: string
          created_by?: string | null
          cycle_id?: string | null
          employee_comment?: string | null
          employee_id?: string
          employee_validated_at?: string | null
          global_rating?: number | null
          hr_validated_at?: string | null
          id?: string
          interview_date?: string | null
          manager_comment?: string | null
          manager_employee_id?: string | null
          manager_validated_at?: string | null
          objective_count?: number
          organization_id?: string
          review_details?: Json
          review_year?: number
          sent_to_manager_at?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_review_items_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "hr_review_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_review_items_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_review_items_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "hr_review_items_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_review_items_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_review_items_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_review_items_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_review_items_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "hr_review_items_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_review_items_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_review_items_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_review_items_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_settings: {
        Row: {
          absence_hr_approval_optional: boolean
          absence_manager_approval_required: boolean
          annual_review_automation_enabled: boolean
          created_at: string
          created_by: string | null
          default_annual_working_days: number
          default_country_code: string
          default_currency: string
          default_daily_hours: number
          default_employer_charge_rate: number
          default_locale: string
          default_timezone: string
          default_weekly_hours: number
          default_working_days_per_week: number
          id: string
          organization_id: string
          probation_review_automation_enabled: boolean
          professional_review_automation_enabled: boolean
          project_time_hr_approval_required: boolean
          project_time_manager_approval_required: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          absence_hr_approval_optional?: boolean
          absence_manager_approval_required?: boolean
          annual_review_automation_enabled?: boolean
          created_at?: string
          created_by?: string | null
          default_annual_working_days?: number
          default_country_code?: string
          default_currency?: string
          default_daily_hours?: number
          default_employer_charge_rate?: number
          default_locale?: string
          default_timezone?: string
          default_weekly_hours?: number
          default_working_days_per_week?: number
          id?: string
          organization_id: string
          probation_review_automation_enabled?: boolean
          professional_review_automation_enabled?: boolean
          project_time_hr_approval_required?: boolean
          project_time_manager_approval_required?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          absence_hr_approval_optional?: boolean
          absence_manager_approval_required?: boolean
          annual_review_automation_enabled?: boolean
          created_at?: string
          created_by?: string | null
          default_annual_working_days?: number
          default_country_code?: string
          default_currency?: string
          default_daily_hours?: number
          default_employer_charge_rate?: number
          default_locale?: string
          default_timezone?: string
          default_weekly_hours?: number
          default_working_days_per_week?: number
          id?: string
          organization_id?: string
          probation_review_automation_enabled?: boolean
          professional_review_automation_enabled?: boolean
          project_time_hr_approval_required?: boolean
          project_time_manager_approval_required?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_sites: {
        Row: {
          address_line_1: string | null
          address_line_2: string | null
          city: string | null
          code: string
          country_code: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          is_head_office: boolean
          name: string
          organization_id: string
          postal_code: string | null
          region: string | null
          timezone: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          address_line_1?: string | null
          address_line_2?: string | null
          city?: string | null
          code: string
          country_code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          is_head_office?: boolean
          name: string
          organization_id: string
          postal_code?: string | null
          region?: string | null
          timezone?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          address_line_1?: string | null
          address_line_2?: string | null
          city?: string | null
          code?: string
          country_code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          is_head_office?: boolean
          name?: string
          organization_id?: string
          postal_code?: string | null
          region?: string | null
          timezone?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_sites_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_skill_catalog: {
        Row: {
          archived_at: string | null
          category: string | null
          chapter_code: string | null
          code: string | null
          created_at: string
          created_by: string | null
          criticality: string
          description: string | null
          family: string | null
          id: string
          is_active: boolean
          level_evidence: Json
          level_expectations: Json | null
          name: string
          organization_id: string
          source_version: string | null
          subchapter_code: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          archived_at?: string | null
          category?: string | null
          chapter_code?: string | null
          code?: string | null
          created_at?: string
          created_by?: string | null
          criticality?: string
          description?: string | null
          family?: string | null
          id?: string
          is_active?: boolean
          level_evidence?: Json
          level_expectations?: Json | null
          name: string
          organization_id: string
          source_version?: string | null
          subchapter_code?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          archived_at?: string | null
          category?: string | null
          chapter_code?: string | null
          code?: string | null
          created_at?: string
          created_by?: string | null
          criticality?: string
          description?: string | null
          family?: string | null
          id?: string
          is_active?: boolean
          level_evidence?: Json
          level_expectations?: Json | null
          name?: string
          organization_id?: string
          source_version?: string | null
          subchapter_code?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_skill_catalog_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_skill_domains: {
        Row: {
          code: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          organization_id: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_skill_domains_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_skills: {
        Row: {
          code: string
          created_at: string
          description: string | null
          domain_id: string | null
          id: string
          is_active: boolean
          name: string
          organization_id: string
          skill_type: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          domain_id?: string | null
          id?: string
          is_active?: boolean
          name: string
          organization_id: string
          skill_type?: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          domain_id?: string | null
          id?: string
          is_active?: boolean
          name?: string
          organization_id?: string
          skill_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_skills_domain_id_fkey"
            columns: ["domain_id"]
            isOneToOne: false
            referencedRelation: "hr_skill_domains"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_skills_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_time_activity_entries: {
        Row: {
          cost_currency: string | null
          purchase_currency: string | null
          expense_currency: string | null
          cost_contract_id: string | null
          cost_reference_recorded_at: string | null
          canonical_project_id: string | null
          absence_label: string | null
          activity_date: string
          activity_type: string
          archived_at: string | null
          avv_cost: number | null
          avv_hours: number | null
          comments: string | null
          created_at: string
          created_by: string | null
          description: string | null
          duration_hours: number
          employee_id: string | null
          expense_cost: number | null
          expense_hours: number | null
          finalized_at: string | null
          id: string
          intercontract_cost: number | null
          intercontract_hours: number | null
          loaded_hourly_rate: number | null
          management_cost: number | null
          management_hours: number | null
          manager_comment: string | null
          manager_rejected_at: string | null
          manager_rejection_reason: string | null
          manager_validated_at: string | null
          manager_validated_by: string | null
          manager_validation_due_at: string | null
          month_label: string | null
          month_number: number | null
          organization_id: string
          production_cost: number | null
          production_hours: number | null
          project_assignment_reference: string | null
          project_designation: string | null
          project_end_date: string | null
          project_id: string | null
          project_number: string | null
          project_start_date: string | null
          project_status: string | null
          purchase_cost: number | null
          rework_cost: number | null
          rework_hours: number | null
          status: string
          submitted_at: string | null
          time_entry_status: string | null
          total_cost: number | null
          total_hours: number | null
          training_cost: number | null
          training_hours: number | null
          updated_at: string
          updated_by: string | null
          validation_manager_comment: string | null
          validation_manager_status: string | null
          week_number: number | null
        }
        Insert: {
          cost_currency?: string | null
          purchase_currency?: string | null
          expense_currency?: string | null
          cost_contract_id?: string | null
          cost_reference_recorded_at?: string | null
          canonical_project_id?: string | null
          absence_label?: string | null
          activity_date: string
          activity_type?: string
          archived_at?: string | null
          avv_cost?: number | null
          avv_hours?: number | null
          comments?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          duration_hours?: number
          employee_id?: string | null
          expense_cost?: number | null
          expense_hours?: number | null
          finalized_at?: string | null
          id?: string
          intercontract_cost?: number | null
          intercontract_hours?: number | null
          loaded_hourly_rate?: number | null
          management_cost?: number | null
          management_hours?: number | null
          manager_comment?: string | null
          manager_rejected_at?: string | null
          manager_rejection_reason?: string | null
          manager_validated_at?: string | null
          manager_validated_by?: string | null
          manager_validation_due_at?: string | null
          month_label?: string | null
          month_number?: number | null
          organization_id: string
          production_cost?: number | null
          production_hours?: number | null
          project_assignment_reference?: string | null
          project_designation?: string | null
          project_end_date?: string | null
          project_id?: string | null
          project_number?: string | null
          project_start_date?: string | null
          project_status?: string | null
          purchase_cost?: number | null
          rework_cost?: number | null
          rework_hours?: number | null
          status?: string
          submitted_at?: string | null
          time_entry_status?: string | null
          total_cost?: number | null
          total_hours?: number | null
          training_cost?: number | null
          training_hours?: number | null
          updated_at?: string
          updated_by?: string | null
          validation_manager_comment?: string | null
          validation_manager_status?: string | null
          week_number?: number | null
        }
        Update: {
          cost_currency?: string | null
          purchase_currency?: string | null
          expense_currency?: string | null
          cost_contract_id?: string | null
          cost_reference_recorded_at?: string | null
          canonical_project_id?: string | null
          absence_label?: string | null
          activity_date?: string
          activity_type?: string
          archived_at?: string | null
          avv_cost?: number | null
          avv_hours?: number | null
          comments?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          duration_hours?: number
          employee_id?: string | null
          expense_cost?: number | null
          expense_hours?: number | null
          finalized_at?: string | null
          id?: string
          intercontract_cost?: number | null
          intercontract_hours?: number | null
          loaded_hourly_rate?: number | null
          management_cost?: number | null
          management_hours?: number | null
          manager_comment?: string | null
          manager_rejected_at?: string | null
          manager_rejection_reason?: string | null
          manager_validated_at?: string | null
          manager_validated_by?: string | null
          manager_validation_due_at?: string | null
          month_label?: string | null
          month_number?: number | null
          organization_id?: string
          production_cost?: number | null
          production_hours?: number | null
          project_assignment_reference?: string | null
          project_designation?: string | null
          project_end_date?: string | null
          project_id?: string | null
          project_number?: string | null
          project_start_date?: string | null
          project_status?: string | null
          purchase_cost?: number | null
          rework_cost?: number | null
          rework_hours?: number | null
          status?: string
          submitted_at?: string | null
          time_entry_status?: string | null
          total_cost?: number | null
          total_hours?: number | null
          training_cost?: number | null
          training_hours?: number | null
          updated_at?: string
          updated_by?: string | null
          validation_manager_comment?: string | null
          validation_manager_status?: string | null
          week_number?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_time_activity_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_time_activity_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "hr_time_activity_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_time_activity_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_time_activity_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_time_activity_entries_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_time_activity_entries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_work_schedules: {
        Row: {
          annual_working_days: number | null
          code: string
          created_at: string
          created_by: string | null
          description: string | null
          friday_hours: number
          id: string
          is_active: boolean
          is_default: boolean
          monday_hours: number
          name: string
          organization_id: string
          saturday_hours: number
          schedule_type: string
          sunday_hours: number
          thursday_hours: number
          tuesday_hours: number
          updated_at: string
          updated_by: string | null
          wednesday_hours: number
          weekly_hours: number | null
          working_days_per_week: number
        }
        Insert: {
          annual_working_days?: number | null
          code: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          friday_hours?: number
          id?: string
          is_active?: boolean
          is_default?: boolean
          monday_hours?: number
          name: string
          organization_id: string
          saturday_hours?: number
          schedule_type?: string
          sunday_hours?: number
          thursday_hours?: number
          tuesday_hours?: number
          updated_at?: string
          updated_by?: string | null
          wednesday_hours?: number
          weekly_hours?: number | null
          working_days_per_week?: number
        }
        Update: {
          annual_working_days?: number | null
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          friday_hours?: number
          id?: string
          is_active?: boolean
          is_default?: boolean
          monday_hours?: number
          name?: string
          organization_id?: string
          saturday_hours?: number
          schedule_type?: string
          sunday_hours?: number
          thursday_hours?: number
          tuesday_hours?: number
          updated_at?: string
          updated_by?: string | null
          wednesday_hours?: number
          weekly_hours?: number | null
          working_days_per_week?: number
        }
        Relationships: [
          {
            foreignKeyName: "hr_work_schedules_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      offres: {
        Row: {
          commentaire: string | null
          commercial: string | null
          contact_client: string | null
          created_at: string | null
          date_diffusion: string | null
          date_diffusion_previsionnelle: string | null
          date_validation_client: string | null
          entreprise: string | null
          id: string
          num_offre: string | null
          organization_id: string | null
          pays: string | null
          prospect_id: string | null
          statut_gonogo: string | null
          statut_offre: string
          sujet: string | null
          ville: string | null
        }
        Insert: {
          commentaire?: string | null
          commercial?: string | null
          contact_client?: string | null
          created_at?: string | null
          date_diffusion?: string | null
          date_diffusion_previsionnelle?: string | null
          date_validation_client?: string | null
          entreprise?: string | null
          id?: string
          num_offre?: string | null
          organization_id?: string | null
          pays?: string | null
          prospect_id?: string | null
          statut_gonogo?: string | null
          statut_offre?: string
          sujet?: string | null
          ville?: string | null
        }
        Update: {
          commentaire?: string | null
          commercial?: string | null
          contact_client?: string | null
          created_at?: string | null
          date_diffusion?: string | null
          date_diffusion_previsionnelle?: string | null
          date_validation_client?: string | null
          entreprise?: string | null
          id?: string
          num_offre?: string | null
          organization_id?: string | null
          pays?: string | null
          prospect_id?: string | null
          statut_gonogo?: string | null
          statut_offre?: string
          sujet?: string | null
          ville?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "offres_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offres_prospect_id_fkey"
            columns: ["prospect_id"]
            isOneToOne: false
            referencedRelation: "prospects"
            referencedColumns: ["id"]
          },
        ]
      }
      offres_fiche_technique: {
        Row: {
          created_at: string | null
          id: string
          lignes_analyse_couts: Json | null
          lignes_frais_annexes: Json | null
          lignes_prix_vente: Json | null
          marge_brute_calculee_pourcent: number | null
          num_ft: string
          offre_id: string | null
          total_couts_achats: number | null
          total_couts_ressources: number | null
          total_jours_charge: number | null
          total_prix_vente_ca: number | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          lignes_analyse_couts?: Json | null
          lignes_frais_annexes?: Json | null
          lignes_prix_vente?: Json | null
          marge_brute_calculee_pourcent?: number | null
          num_ft: string
          offre_id?: string | null
          total_couts_achats?: number | null
          total_couts_ressources?: number | null
          total_jours_charge?: number | null
          total_prix_vente_ca?: number | null
        }
        Update: {
          created_at?: string | null
          id?: string
          lignes_analyse_couts?: Json | null
          lignes_frais_annexes?: Json | null
          lignes_prix_vente?: Json | null
          marge_brute_calculee_pourcent?: number | null
          num_ft?: string
          offre_id?: string | null
          total_couts_achats?: number | null
          total_couts_ressources?: number | null
          total_jours_charge?: number | null
          total_prix_vente_ca?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "offres_fiche_technique_offre_id_fkey"
            columns: ["offre_id"]
            isOneToOne: true
            referencedRelation: "offres"
            referencedColumns: ["id"]
          },
        ]
      }
      offres_gonogo: {
        Row: {
          client_nom_service: string | null
          comm_alignement_technique: string | null
          comm_ca: string | null
          comm_ca_conforme: string | null
          comm_charge_capacite: string | null
          comm_coherence_delais: string | null
          comm_competences_internes: string | null
          comm_conformite_besoin: string | null
          comm_couts_avv: string | null
          comm_date_demarrage: string | null
          comm_date_remise: string | null
          comm_duree_travaux: string | null
          comm_existence_budget: string | null
          comm_export_controle: string | null
          comm_importance_projet: string | null
          comm_interet_strategique: string | null
          comm_interlocuteur_achat: string | null
          comm_interlocuteur_technique: string | null
          comm_intitule_travaux: string | null
          comm_limites_responsabilite: string | null
          comm_liste_penalites: string | null
          comm_localisation_travaux: string | null
          comm_marge: string | null
          comm_marge_conforme: string | null
          comm_mode_engagement: string | null
          comm_nb_ressources: string | null
          comm_nearshore_offshore: string | null
          comm_num_ptf: string | null
          comm_potentiel_st: string | null
          comm_pourcent_risques: string | null
          comm_projets_similaires: string | null
          comm_ref_projet: string | null
          comm_relecture_offre: string | null
          comm_risque_maitrise: string | null
          comm_societes_concurrentes: string | null
          comm_volume_annuel: string | null
          commentaires_opportunite: string | null
          created_at: string | null
          critere_date_demarrage: string | null
          critere_date_remise: string | null
          critere_duree_travaux: string | null
          critere_existence_budget: string | null
          critere_export_controle: string | null
          critere_importance_projet: string | null
          critere_interet_strategique: string | null
          critere_mode_engagement: string | null
          critere_nearshore_offshore: string | null
          critere_projets_similaires: string | null
          critere_societes_concurrentes: string | null
          critere_volume_annuel: string | null
          date_demarrage_prevue: string | null
          date_passage_gonogo: string | null
          date_remise_offre: string | null
          decision_calculee: string | null
          id: string
          info_ca: string | null
          info_conformite_besoin: string | null
          info_couts_avv: string | null
          info_limites_responsabilite: string | null
          info_liste_penalites: string | null
          info_nb_ressources: string | null
          info_num_ptf: string | null
          info_potentiel_st: string | null
          info_pourcent_risques: string | null
          info_ref_projet: string | null
          info_relecture_offre: string | null
          interlocuteur_achat: string | null
          interlocuteur_technique: string | null
          intitule_travaux: string | null
          localisation_travaux: string | null
          num_cdc_mail: string | null
          num_cl_gonogo: string
          offre_id: string | null
          score_alignement_technique: string | null
          score_ca_conforme: string | null
          score_charge_capacite: string | null
          score_coherence_delais: string | null
          score_competences_internes: string | null
          score_global_pourcent: number | null
          score_marge_conforme: string | null
          score_risque_maitrise: string | null
        }
        Insert: {
          client_nom_service?: string | null
          comm_alignement_technique?: string | null
          comm_ca?: string | null
          comm_ca_conforme?: string | null
          comm_charge_capacite?: string | null
          comm_coherence_delais?: string | null
          comm_competences_internes?: string | null
          comm_conformite_besoin?: string | null
          comm_couts_avv?: string | null
          comm_date_demarrage?: string | null
          comm_date_remise?: string | null
          comm_duree_travaux?: string | null
          comm_existence_budget?: string | null
          comm_export_controle?: string | null
          comm_importance_projet?: string | null
          comm_interet_strategique?: string | null
          comm_interlocuteur_achat?: string | null
          comm_interlocuteur_technique?: string | null
          comm_intitule_travaux?: string | null
          comm_limites_responsabilite?: string | null
          comm_liste_penalites?: string | null
          comm_localisation_travaux?: string | null
          comm_marge?: string | null
          comm_marge_conforme?: string | null
          comm_mode_engagement?: string | null
          comm_nb_ressources?: string | null
          comm_nearshore_offshore?: string | null
          comm_num_ptf?: string | null
          comm_potentiel_st?: string | null
          comm_pourcent_risques?: string | null
          comm_projets_similaires?: string | null
          comm_ref_projet?: string | null
          comm_relecture_offre?: string | null
          comm_risque_maitrise?: string | null
          comm_societes_concurrentes?: string | null
          comm_volume_annuel?: string | null
          commentaires_opportunite?: string | null
          created_at?: string | null
          critere_date_demarrage?: string | null
          critere_date_remise?: string | null
          critere_duree_travaux?: string | null
          critere_existence_budget?: string | null
          critere_export_controle?: string | null
          critere_importance_projet?: string | null
          critere_interet_strategique?: string | null
          critere_mode_engagement?: string | null
          critere_nearshore_offshore?: string | null
          critere_projets_similaires?: string | null
          critere_societes_concurrentes?: string | null
          critere_volume_annuel?: string | null
          date_demarrage_prevue?: string | null
          date_passage_gonogo?: string | null
          date_remise_offre?: string | null
          decision_calculee?: string | null
          id?: string
          info_ca?: string | null
          info_conformite_besoin?: string | null
          info_couts_avv?: string | null
          info_limites_responsabilite?: string | null
          info_liste_penalites?: string | null
          info_nb_ressources?: string | null
          info_num_ptf?: string | null
          info_potentiel_st?: string | null
          info_pourcent_risques?: string | null
          info_ref_projet?: string | null
          info_relecture_offre?: string | null
          interlocuteur_achat?: string | null
          interlocuteur_technique?: string | null
          intitule_travaux?: string | null
          localisation_travaux?: string | null
          num_cdc_mail?: string | null
          num_cl_gonogo: string
          offre_id?: string | null
          score_alignement_technique?: string | null
          score_ca_conforme?: string | null
          score_charge_capacite?: string | null
          score_coherence_delais?: string | null
          score_competences_internes?: string | null
          score_global_pourcent?: number | null
          score_marge_conforme?: string | null
          score_risque_maitrise?: string | null
        }
        Update: {
          client_nom_service?: string | null
          comm_alignement_technique?: string | null
          comm_ca?: string | null
          comm_ca_conforme?: string | null
          comm_charge_capacite?: string | null
          comm_coherence_delais?: string | null
          comm_competences_internes?: string | null
          comm_conformite_besoin?: string | null
          comm_couts_avv?: string | null
          comm_date_demarrage?: string | null
          comm_date_remise?: string | null
          comm_duree_travaux?: string | null
          comm_existence_budget?: string | null
          comm_export_controle?: string | null
          comm_importance_projet?: string | null
          comm_interet_strategique?: string | null
          comm_interlocuteur_achat?: string | null
          comm_interlocuteur_technique?: string | null
          comm_intitule_travaux?: string | null
          comm_limites_responsabilite?: string | null
          comm_liste_penalites?: string | null
          comm_localisation_travaux?: string | null
          comm_marge?: string | null
          comm_marge_conforme?: string | null
          comm_mode_engagement?: string | null
          comm_nb_ressources?: string | null
          comm_nearshore_offshore?: string | null
          comm_num_ptf?: string | null
          comm_potentiel_st?: string | null
          comm_pourcent_risques?: string | null
          comm_projets_similaires?: string | null
          comm_ref_projet?: string | null
          comm_relecture_offre?: string | null
          comm_risque_maitrise?: string | null
          comm_societes_concurrentes?: string | null
          comm_volume_annuel?: string | null
          commentaires_opportunite?: string | null
          created_at?: string | null
          critere_date_demarrage?: string | null
          critere_date_remise?: string | null
          critere_duree_travaux?: string | null
          critere_existence_budget?: string | null
          critere_export_controle?: string | null
          critere_importance_projet?: string | null
          critere_interet_strategique?: string | null
          critere_mode_engagement?: string | null
          critere_nearshore_offshore?: string | null
          critere_projets_similaires?: string | null
          critere_societes_concurrentes?: string | null
          critere_volume_annuel?: string | null
          date_demarrage_prevue?: string | null
          date_passage_gonogo?: string | null
          date_remise_offre?: string | null
          decision_calculee?: string | null
          id?: string
          info_ca?: string | null
          info_conformite_besoin?: string | null
          info_couts_avv?: string | null
          info_limites_responsabilite?: string | null
          info_liste_penalites?: string | null
          info_nb_ressources?: string | null
          info_num_ptf?: string | null
          info_potentiel_st?: string | null
          info_pourcent_risques?: string | null
          info_ref_projet?: string | null
          info_relecture_offre?: string | null
          interlocuteur_achat?: string | null
          interlocuteur_technique?: string | null
          intitule_travaux?: string | null
          localisation_travaux?: string | null
          num_cdc_mail?: string | null
          num_cl_gonogo?: string
          offre_id?: string | null
          score_alignement_technique?: string | null
          score_ca_conforme?: string | null
          score_charge_capacite?: string | null
          score_coherence_delais?: string | null
          score_competences_internes?: string | null
          score_global_pourcent?: number | null
          score_marge_conforme?: string | null
          score_risque_maitrise?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "offres_gonogo_offre_id_fkey"
            columns: ["offre_id"]
            isOneToOne: true
            referencedRelation: "offres"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          access_type: string
          created_at: string
          entitlement_keys: string[]
          ends_at: string | null
          justification: string | null
          module_keys: string[]
          organization_id: string
          revoked_at: string | null
          role: string
          scope_keys: string[]
          starts_at: string
          status: string
          suspended_at: string | null
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        Insert: {
          access_type?: string
          created_at?: string
          entitlement_keys?: string[]
          ends_at?: string | null
          justification?: string | null
          module_keys?: string[]
          organization_id: string
          revoked_at?: string | null
          role?: string
          scope_keys?: string[]
          starts_at?: string
          status?: string
          suspended_at?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          access_type?: string
          created_at?: string
          entitlement_keys?: string[]
          ends_at?: string | null
          justification?: string | null
          module_keys?: string[]
          organization_id?: string
          revoked_at?: string | null
          role?: string
          scope_keys?: string[]
          starts_at?: string
          status?: string
          suspended_at?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_admin_capacity: {
        Row: {
          billing_cycle: string | null
          billing_status: string
          current_period_end: string | null
          organization_id: string
          plan_version_id: string | null
          plan_key: string | null
          price_reference: string | null
          seats_limit: number | null
          subscription_ends_at: string | null
          subscription_starts_at: string | null
          trial_starts_at: string | null
          trial_ends_at: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          billing_cycle?: string | null
          billing_status?: string
          current_period_end?: string | null
          organization_id: string
          plan_version_id?: string | null
          plan_key?: string | null
          price_reference?: string | null
          seats_limit?: number | null
          subscription_ends_at?: string | null
          subscription_starts_at?: string | null
          trial_starts_at?: string | null
          trial_ends_at?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          billing_cycle?: string | null
          billing_status?: string
          current_period_end?: string | null
          organization_id?: string
          plan_version_id?: string | null
          plan_key?: string | null
          price_reference?: string | null
          seats_limit?: number | null
          subscription_ends_at?: string | null
          subscription_starts_at?: string | null
          trial_starts_at?: string | null
          trial_ends_at?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      platform_plans: {
        Row: {
          archived_at: string | null
          code: string
          created_at: string
          created_by: string | null
          description: string | null
          display_order: number
          featured: boolean
          id: string
          is_public: boolean
          is_qa_only: boolean
          name: string
          quote_only: boolean
          self_service_enabled: boolean
          status: string
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          code: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          featured?: boolean
          id?: string
          is_public?: boolean
          is_qa_only?: boolean
          name: string
          quote_only?: boolean
          self_service_enabled?: boolean
          status?: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          featured?: boolean
          id?: string
          is_public?: boolean
          is_qa_only?: boolean
          name?: string
          quote_only?: boolean
          self_service_enabled?: boolean
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      platform_plan_versions: {
        Row: {
          benefits: Json
          created_at: string
          created_by: string | null
          currency: string
          effective_from: string
          effective_to: string | null
          entitlements: Json
          id: string
          included_seats: number
          plan_id: string
          price_annual: number | null
          price_monthly: number | null
          quotas: Json
          trial_days: number
          version: number
        }
        Insert: {
          benefits?: Json
          created_at?: string
          created_by?: string | null
          currency?: string
          effective_from?: string
          effective_to?: string | null
          entitlements?: Json
          id?: string
          included_seats: number
          plan_id: string
          price_annual?: number | null
          price_monthly?: number | null
          quotas?: Json
          trial_days?: number
          version: number
        }
        Update: {
          benefits?: Json
          created_at?: string
          created_by?: string | null
          currency?: string
          effective_from?: string
          effective_to?: string | null
          entitlements?: Json
          id?: string
          included_seats?: number
          plan_id?: string
          price_annual?: number | null
          price_monthly?: number | null
          quotas?: Json
          trial_days?: number
          version?: number
        }
        Relationships: []
      }
      platform_subscriptions: {
        Row: {
          billing_cycle: string
          cancel_at_period_end: boolean
          created_at: string
          created_by: string | null
          ends_at: string | null
          id: string
          is_current: boolean
          organization_id: string
          plan_version_id: string
          renews_at: string | null
          reason: string
          source: string
          starts_at: string
          status: string
          updated_at: string
        }
        Insert: {
          billing_cycle?: string
          cancel_at_period_end?: boolean
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          is_current?: boolean
          organization_id: string
          plan_version_id: string
          renews_at?: string | null
          reason: string
          source?: string
          starts_at?: string
          status?: string
          updated_at?: string
        }
        Update: {
          billing_cycle?: string
          cancel_at_period_end?: boolean
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          is_current?: boolean
          organization_id?: string
          plan_version_id?: string
          renews_at?: string | null
          reason?: string
          source?: string
          starts_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      account_privacy_requests: {
        Row: {
          completed_at: string | null
          created_at: string
          handled_at: string | null
          handled_by: string | null
          id: string
          organization_id: string
          reason: string
          request_type: string
          resolution: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          organization_id: string
          reason: string
          request_type: string
          resolution?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          organization_id?: string
          reason?: string
          request_type?: string
          resolution?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      privacy_retention_policies: {
        Row: {
          action_after_expiry: string
          created_at: string
          created_by: string
          data_category: string
          id: string
          legal_basis: string
          organization_id: string | null
          retention_months: number
          status: string
          updated_at: string
        }
        Insert: {
          action_after_expiry: string
          created_at?: string
          created_by: string
          data_category: string
          id?: string
          legal_basis: string
          organization_id?: string | null
          retention_months: number
          status?: string
          updated_at?: string
        }
        Update: {
          action_after_expiry?: string
          created_at?: string
          created_by?: string
          data_category?: string
          id?: string
          legal_basis?: string
          organization_id?: string | null
          retention_months?: number
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          name: string
          owner_user_id: string | null
          slug: string | null
          type: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          owner_user_id?: string | null
          slug?: string | null
          type?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          owner_user_id?: string | null
          slug?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      pilotage_objective_measurements: {
        Row: {
          confidence_percent: number
          created_at: string
          id: string
          management_comment: string | null
          measured_on: string
          measured_value: number
          objective_id: string
          organization_id: string
          source_module: string | null
          source_snapshot: Json
          target_value: number | null
          updated_at: string
        }
        Insert: {
          confidence_percent?: number
          created_at?: string
          id?: string
          management_comment?: string | null
          measured_on: string
          measured_value?: number
          objective_id: string
          organization_id: string
          source_module?: string | null
          source_snapshot?: Json
          target_value?: number | null
          updated_at?: string
        }
        Update: {
          confidence_percent?: number
          created_at?: string
          id?: string
          management_comment?: string | null
          measured_on?: string
          measured_value?: number
          objective_id?: string
          organization_id?: string
          source_module?: string | null
          source_snapshot?: Json
          target_value?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pilotage_objective_measurements_objective_id_fkey"
            columns: ["objective_id"]
            isOneToOne: false
            referencedRelation: "pilotage_objectives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pilotage_objective_measurements_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pilotage_objective_measurements_tenant_objective_fkey"
            columns: ["organization_id", "objective_id"]
            isOneToOne: false
            referencedRelation: "pilotage_objectives"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      pilotage_objectives: {
        Row: {
          archived_at: string | null
          baseline_value: number
          calculation_rule: string | null
          code: string
          confidence_percent: number
          created_at: string
          critical_threshold: number | null
          current_value: number
          description: string | null
          id: string
          improvement_direction: string
          last_review_at: string | null
          management_comment: string | null
          organization_id: string
          owner_employee_id: string | null
          owner_name: string | null
          priority: string
          refresh_frequency: string
          source_entity_id: string | null
          source_metric_key: string | null
          source_module: string | null
          start_date: string | null
          status: string
          strategic_axis: string
          target_date: string | null
          target_value: number
          title: string
          unit: string
          updated_at: string
          warning_threshold: number | null
        }
        Insert: {
          archived_at?: string | null
          baseline_value?: number
          calculation_rule?: string | null
          code: string
          confidence_percent?: number
          created_at?: string
          critical_threshold?: number | null
          current_value?: number
          description?: string | null
          id?: string
          improvement_direction?: string
          last_review_at?: string | null
          management_comment?: string | null
          organization_id: string
          owner_employee_id?: string | null
          owner_name?: string | null
          priority?: string
          refresh_frequency?: string
          source_entity_id?: string | null
          source_metric_key?: string | null
          source_module?: string | null
          start_date?: string | null
          status?: string
          strategic_axis?: string
          target_date?: string | null
          target_value?: number
          title: string
          unit?: string
          updated_at?: string
          warning_threshold?: number | null
        }
        Update: {
          archived_at?: string | null
          baseline_value?: number
          calculation_rule?: string | null
          code?: string
          confidence_percent?: number
          created_at?: string
          critical_threshold?: number | null
          current_value?: number
          description?: string | null
          id?: string
          improvement_direction?: string
          last_review_at?: string | null
          management_comment?: string | null
          organization_id?: string
          owner_employee_id?: string | null
          owner_name?: string | null
          priority?: string
          refresh_frequency?: string
          source_entity_id?: string | null
          source_metric_key?: string | null
          source_module?: string | null
          start_date?: string | null
          status?: string
          strategic_axis?: string
          target_date?: string | null
          target_value?: number
          title?: string
          unit?: string
          updated_at?: string
          warning_threshold?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pilotage_objectives_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pilotage_objectives_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pilotage_objectives_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "pilotage_objectives_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pilotage_objectives_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "pilotage_objectives_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
        ]
      }
      pilotage_reports: {
        Row: {
          approved_at: string | null
          archived_at: string | null
          code: string
          created_at: string
          decisions: string | null
          executive_summary: string | null
          frequency: string
          generated_at: string | null
          id: string
          last_refresh_at: string | null
          organization_id: string
          owner_employee_id: string | null
          owner_name: string | null
          period_end: string | null
          period_start: string | null
          published_at: string | null
          recommended_actions: string | null
          reliability_percent: number
          report_type: string
          scope_filter: Json
          sections: Json
          source_modules: string[]
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          archived_at?: string | null
          code: string
          created_at?: string
          decisions?: string | null
          executive_summary?: string | null
          frequency?: string
          generated_at?: string | null
          id?: string
          last_refresh_at?: string | null
          organization_id: string
          owner_employee_id?: string | null
          owner_name?: string | null
          period_end?: string | null
          period_start?: string | null
          published_at?: string | null
          recommended_actions?: string | null
          reliability_percent?: number
          report_type?: string
          scope_filter?: Json
          sections?: Json
          source_modules?: string[]
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          archived_at?: string | null
          code?: string
          created_at?: string
          decisions?: string | null
          executive_summary?: string | null
          frequency?: string
          generated_at?: string | null
          id?: string
          last_refresh_at?: string | null
          organization_id?: string
          owner_employee_id?: string | null
          owner_name?: string | null
          period_end?: string | null
          period_start?: string | null
          published_at?: string | null
          recommended_actions?: string | null
          reliability_percent?: number
          report_type?: string
          scope_filter?: Json
          sections?: Json
          source_modules?: string[]
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pilotage_reports_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pilotage_reports_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pilotage_reports_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "pilotage_reports_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pilotage_reports_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "pilotage_reports_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
        ]
      }
      platform_access_grants: {
        Row: {
          access_level: string
          access_type: string
          action_keys: string[]
          archived_at: string | null
          can_export: boolean
          can_share: boolean
          created_at: string
          effect: string
          employee_id: string | null
          ends_at: string | null
          external_email: string | null
          external_name: string | null
          granted_by: string | null
          id: string
          justification: string | null
          module_key: string
          organization_id: string
          permission_matrix: Json
          reviewed_at: string | null
          reviewed_by: string | null
          starts_at: string
          status: string
          submodule_keys: string[]
          suspended_at: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          access_level?: string
          access_type?: string
          action_keys?: string[]
          archived_at?: string | null
          can_export?: boolean
          can_share?: boolean
          created_at?: string
          effect?: string
          employee_id?: string | null
          ends_at?: string | null
          external_email?: string | null
          external_name?: string | null
          granted_by?: string | null
          id?: string
          justification?: string | null
          module_key: string
          organization_id: string
          permission_matrix?: Json
          reviewed_at?: string | null
          reviewed_by?: string | null
          starts_at?: string
          status?: string
          submodule_keys?: string[]
          suspended_at?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          access_level?: string
          access_type?: string
          action_keys?: string[]
          archived_at?: string | null
          can_export?: boolean
          can_share?: boolean
          created_at?: string
          effect?: string
          employee_id?: string | null
          ends_at?: string | null
          external_email?: string | null
          external_name?: string | null
          granted_by?: string | null
          id?: string
          justification?: string | null
          module_key?: string
          organization_id?: string
          permission_matrix?: Json
          reviewed_at?: string | null
          reviewed_by?: string | null
          starts_at?: string
          status?: string
          submodule_keys?: string[]
          suspended_at?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "platform_access_grants_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_ai_agents: {
        Row: {
          archived_at: string | null
          autonomy_level: string
          code: string
          created_at: string
          description: string | null
          domain: string
          id: string
          input_contract: Json
          last_run_at: string | null
          name: string
          next_run_at: string | null
          organization_id: string
          output_contract: Json
          safeguards: Json
          status: string
          success_rate_percent: number
          trigger_type: string
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          autonomy_level?: string
          code: string
          created_at?: string
          description?: string | null
          domain: string
          id?: string
          input_contract?: Json
          last_run_at?: string | null
          name: string
          next_run_at?: string | null
          organization_id: string
          output_contract?: Json
          safeguards?: Json
          status?: string
          success_rate_percent?: number
          trigger_type?: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          autonomy_level?: string
          code?: string
          created_at?: string
          description?: string | null
          domain?: string
          id?: string
          input_contract?: Json
          last_run_at?: string | null
          name?: string
          next_run_at?: string | null
          organization_id?: string
          output_contract?: Json
          safeguards?: Json
          status?: string
          success_rate_percent?: number
          trigger_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_ai_agents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_document_catalog: {
        Row: {
          ai_generation_supported: boolean
          archived_at: string | null
          category: string
          code: string
          created_at: string
          description: string | null
          download_url: string | null
          file_format: string
          id: string
          is_mandatory: boolean
          module_key: string
          organization_id: string
          owner_name: string | null
          phase: string
          source_reference: string | null
          status: string
          tags: string[]
          title: string
          updated_at: string
          version: string
        }
        Insert: {
          ai_generation_supported?: boolean
          archived_at?: string | null
          category?: string
          code: string
          created_at?: string
          description?: string | null
          download_url?: string | null
          file_format?: string
          id?: string
          is_mandatory?: boolean
          module_key: string
          organization_id: string
          owner_name?: string | null
          phase?: string
          source_reference?: string | null
          status?: string
          tags?: string[]
          title: string
          updated_at?: string
          version?: string
        }
        Update: {
          ai_generation_supported?: boolean
          archived_at?: string | null
          category?: string
          code?: string
          created_at?: string
          description?: string | null
          download_url?: string | null
          file_format?: string
          id?: string
          is_mandatory?: boolean
          module_key?: string
          organization_id?: string
          owner_name?: string | null
          phase?: string
          source_reference?: string | null
          status?: string
          tags?: string[]
          title?: string
          updated_at?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_document_catalog_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_superadmins: {
        Row: {
          approved_by: string | null
          created_at: string
          ends_at: string | null
          reason: string
          revoked_at: string | null
          starts_at: string
          status: string
          suspended_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          approved_by?: string | null
          created_at?: string
          ends_at?: string | null
          reason: string
          revoked_at?: string | null
          starts_at?: string
          status?: string
          suspended_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          approved_by?: string | null
          created_at?: string
          ends_at?: string | null
          reason?: string
          revoked_at?: string | null
          starts_at?: string
          status?: string
          suspended_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          company_id: string | null
          company_name: string | null
          created_at: string
          custom_modules: Json | null
          email: string
          full_name: string | null
          id: string
          name: string | null
          override_rights: boolean | null
          plan: string | null
          role: Database["public"]["Enums"]["user_role"]
          status: string | null
          sub_end: string | null
          sub_start: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          company_id?: string | null
          company_name?: string | null
          created_at?: string
          custom_modules?: Json | null
          email: string
          full_name?: string | null
          id: string
          name?: string | null
          override_rights?: boolean | null
          plan?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          status?: string | null
          sub_end?: string | null
          sub_start?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          company_id?: string | null
          company_name?: string | null
          created_at?: string
          custom_modules?: Json | null
          email?: string
          full_name?: string | null
          id?: string
          name?: string | null
          override_rights?: boolean | null
          plan?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          status?: string | null
          sub_end?: string | null
          sub_start?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      project_access_grants: {
        Row: {
          access_level: string
          archived_at: string | null
          created_at: string
          employee_id: string | null
          ends_at: string | null
          external_email: string | null
          external_name: string | null
          granted_by: string | null
          id: string
          organization_id: string
          project_id: string
          scopes: string[]
          starts_at: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          access_level?: string
          archived_at?: string | null
          created_at?: string
          employee_id?: string | null
          ends_at?: string | null
          external_email?: string | null
          external_name?: string | null
          granted_by?: string | null
          id?: string
          organization_id: string
          project_id: string
          scopes?: string[]
          starts_at?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          access_level?: string
          archived_at?: string | null
          created_at?: string
          employee_id?: string | null
          ends_at?: string | null
          external_email?: string | null
          external_name?: string | null
          granted_by?: string | null
          id?: string
          organization_id?: string
          project_id?: string
          scopes?: string[]
          starts_at?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_access_grants_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_access_grants_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_access_grants_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
        ]
      }
      project_actions: {
        Row: {
          action_category: string
          action_type: string
          actual_completion_date: string | null
          actual_result: string | null
          archived_at: string | null
          closed_at: string | null
          closure_comment: string | null
          closure_validated: boolean
          closure_validated_at: string | null
          closure_validated_by: string | null
          code: string
          comments: string | null
          contributor_ids: Json
          contributors_text: string | null
          created_at: string
          decision: string | null
          description: string | null
          due_date: string | null
          effectiveness_comment: string | null
          effectiveness_review_date: string | null
          effectiveness_status: string | null
          evidence_url: string | null
          expected_result: string | null
          generic_reason: string | null
          id: string
          impact: string | null
          opened_at: string
          organization_id: string
          origin_id: string | null
          origin_reference: string | null
          origin_type: string
          owner_employee_id: string | null
          owner_name: string | null
          priority: string
          progress_percent: number
          project_id: string | null
          proof_reference: string | null
          recommendation: string | null
          reopened_count: number
          replanned_due_date: string | null
          root_cause: string | null
          root_cause_method: string | null
          source_entity_id: string | null
          source_entity_type: string | null
          source_reference: string | null
          status: string
          synchronization_status: string
          title: string
          updated_at: string
        }
        Insert: {
          action_category?: string
          action_type?: string
          actual_completion_date?: string | null
          actual_result?: string | null
          archived_at?: string | null
          closed_at?: string | null
          closure_comment?: string | null
          closure_validated?: boolean
          closure_validated_at?: string | null
          closure_validated_by?: string | null
          code: string
          comments?: string | null
          contributor_ids?: Json
          contributors_text?: string | null
          created_at?: string
          decision?: string | null
          description?: string | null
          due_date?: string | null
          effectiveness_comment?: string | null
          effectiveness_review_date?: string | null
          effectiveness_status?: string | null
          evidence_url?: string | null
          expected_result?: string | null
          generic_reason?: string | null
          id?: string
          impact?: string | null
          opened_at?: string
          organization_id: string
          origin_id?: string | null
          origin_reference?: string | null
          origin_type?: string
          owner_employee_id?: string | null
          owner_name?: string | null
          priority?: string
          progress_percent?: number
          project_id?: string | null
          proof_reference?: string | null
          recommendation?: string | null
          reopened_count?: number
          replanned_due_date?: string | null
          root_cause?: string | null
          root_cause_method?: string | null
          source_entity_id?: string | null
          source_entity_type?: string | null
          source_reference?: string | null
          status?: string
          synchronization_status?: string
          title: string
          updated_at?: string
        }
        Update: {
          action_category?: string
          action_type?: string
          actual_completion_date?: string | null
          actual_result?: string | null
          archived_at?: string | null
          closed_at?: string | null
          closure_comment?: string | null
          closure_validated?: boolean
          closure_validated_at?: string | null
          closure_validated_by?: string | null
          code?: string
          comments?: string | null
          contributor_ids?: Json
          contributors_text?: string | null
          created_at?: string
          decision?: string | null
          description?: string | null
          due_date?: string | null
          effectiveness_comment?: string | null
          effectiveness_review_date?: string | null
          effectiveness_status?: string | null
          evidence_url?: string | null
          expected_result?: string | null
          generic_reason?: string | null
          id?: string
          impact?: string | null
          opened_at?: string
          organization_id?: string
          origin_id?: string | null
          origin_reference?: string | null
          origin_type?: string
          owner_employee_id?: string | null
          owner_name?: string | null
          priority?: string
          progress_percent?: number
          project_id?: string | null
          proof_reference?: string | null
          recommendation?: string | null
          reopened_count?: number
          replanned_due_date?: string | null
          root_cause?: string | null
          root_cause_method?: string | null
          source_entity_id?: string | null
          source_entity_type?: string | null
          source_reference?: string | null
          status?: string
          synchronization_status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_actions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_actions_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_actions_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_actions_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_actions_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_actions_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_actions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_actions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
        ]
      }
      project_audit_events: {
        Row: {
          action: string
          actor_user_id: string | null
          after_data: Json | null
          before_data: Json | null
          business_context: string | null
          created_at: string
          entity_id: string | null
          entity_table: string
          id: string
          organization_id: string
          project_id: string | null
        }
        Insert: {
          action: string
          actor_user_id?: string | null
          after_data?: Json | null
          before_data?: Json | null
          business_context?: string | null
          created_at?: string
          entity_id?: string | null
          entity_table: string
          id?: string
          organization_id: string
          project_id?: string | null
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          after_data?: Json | null
          before_data?: Json | null
          business_context?: string | null
          created_at?: string
          entity_id?: string | null
          entity_table?: string
          id?: string
          organization_id?: string
          project_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_audit_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_audit_events_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_audit_events_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
        ]
      }
      project_audit_questions: {
        Row: {
          archived_at: string | null
          code: string
          created_at: string
          default_answer: string | null
          default_comment: string | null
          id: string
          organization_id: string
          question_order: number
          question_text: string
          theme_id: string
          updated_at: string
          weight: number
        }
        Insert: {
          archived_at?: string | null
          code: string
          created_at?: string
          default_answer?: string | null
          default_comment?: string | null
          id?: string
          organization_id: string
          question_order: number
          question_text: string
          theme_id: string
          updated_at?: string
          weight?: number
        }
        Update: {
          archived_at?: string | null
          code?: string
          created_at?: string
          default_answer?: string | null
          default_comment?: string | null
          id?: string
          organization_id?: string
          question_order?: number
          question_text?: string
          theme_id?: string
          updated_at?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "project_audit_questions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_audit_questions_theme_id_fkey"
            columns: ["theme_id"]
            isOneToOne: false
            referencedRelation: "project_audit_themes"
            referencedColumns: ["id"]
          },
        ]
      }
      project_audit_responses: {
        Row: {
          answer: string
          archived_at: string | null
          audit_id: string
          comment: string | null
          created_at: string
          evidence_reference: string | null
          id: string
          organization_id: string
          project_id: string
          question_id: string
          score: number | null
          theme_id: string
          updated_at: string
        }
        Insert: {
          answer: string
          archived_at?: string | null
          audit_id: string
          comment?: string | null
          created_at?: string
          evidence_reference?: string | null
          id?: string
          organization_id: string
          project_id: string
          question_id: string
          score?: number | null
          theme_id: string
          updated_at?: string
        }
        Update: {
          answer?: string
          archived_at?: string | null
          audit_id?: string
          comment?: string | null
          created_at?: string
          evidence_reference?: string | null
          id?: string
          organization_id?: string
          project_id?: string
          question_id?: string
          score?: number | null
          theme_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_audit_responses_audit_id_fkey"
            columns: ["audit_id"]
            isOneToOne: false
            referencedRelation: "project_audits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_audit_responses_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_audit_responses_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_audit_responses_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "project_audit_responses_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "project_audit_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_audit_responses_theme_id_fkey"
            columns: ["theme_id"]
            isOneToOne: false
            referencedRelation: "project_audit_themes"
            referencedColumns: ["id"]
          },
        ]
      }
      project_audit_themes: {
        Row: {
          archived_at: string | null
          audit_scope: string
          code: string
          created_at: string
          description: string | null
          display_order: number
          id: string
          name: string
          organization_id: string
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          audit_scope?: string
          code: string
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          name: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          audit_scope?: string
          code?: string
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          name?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_audit_themes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      project_audits: {
        Row: {
          action_plan_required: boolean
          action_plan_status: string
          archived_at: string | null
          audit_date: string
          audit_number: string
          audit_type: string
          auditor_name: string | null
          checklist_status: string
          comments: string | null
          created_at: string
          decision: string | null
          id: string
          organization_id: string
          overall_score: number | null
          previous_score: number | null
          project_id: string
          responsible_employee_id: string | null
          responsible_name: string | null
          status: string
          updated_at: string
        }
        Insert: {
          action_plan_required?: boolean
          action_plan_status?: string
          archived_at?: string | null
          audit_date: string
          audit_number: string
          audit_type?: string
          auditor_name?: string | null
          checklist_status?: string
          comments?: string | null
          created_at?: string
          decision?: string | null
          id?: string
          organization_id: string
          overall_score?: number | null
          previous_score?: number | null
          project_id: string
          responsible_employee_id?: string | null
          responsible_name?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          action_plan_required?: boolean
          action_plan_status?: string
          archived_at?: string | null
          audit_date?: string
          audit_number?: string
          audit_type?: string
          auditor_name?: string | null
          checklist_status?: string
          comments?: string | null
          created_at?: string
          decision?: string | null
          id?: string
          organization_id?: string
          overall_score?: number | null
          previous_score?: number | null
          project_id?: string
          responsible_employee_id?: string | null
          responsible_name?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_audits_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_audits_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_audits_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "project_audits_responsible_employee_id_fkey"
            columns: ["responsible_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_audits_responsible_employee_id_fkey"
            columns: ["responsible_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_audits_responsible_employee_id_fkey"
            columns: ["responsible_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_audits_responsible_employee_id_fkey"
            columns: ["responsible_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_audits_responsible_employee_id_fkey"
            columns: ["responsible_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
        ]
      }
      project_baselines: {
        Row: {
          approved_at: string | null
          approved_by_employee_id: string | null
          baseline_date: string
          budget_amount: number | null
          created_at: string
          id: string
          label: string
          organization_id: string
          planned_end_date: string | null
          planned_hours: number | null
          planned_start_date: string | null
          project_id: string
          snapshot: Json
          status: string
          version: number
        }
        Insert: {
          approved_at?: string | null
          approved_by_employee_id?: string | null
          baseline_date?: string
          budget_amount?: number | null
          created_at?: string
          id?: string
          label: string
          organization_id: string
          planned_end_date?: string | null
          planned_hours?: number | null
          planned_start_date?: string | null
          project_id: string
          snapshot?: Json
          status?: string
          version?: number
        }
        Update: {
          approved_at?: string | null
          approved_by_employee_id?: string | null
          baseline_date?: string
          budget_amount?: number | null
          created_at?: string
          id?: string
          label?: string
          organization_id?: string
          planned_end_date?: string | null
          planned_hours?: number | null
          planned_start_date?: string | null
          project_id?: string
          snapshot?: Json
          status?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "project_baselines_approved_by_employee_id_fkey"
            columns: ["approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_baselines_approved_by_employee_id_fkey"
            columns: ["approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_baselines_approved_by_employee_id_fkey"
            columns: ["approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_baselines_approved_by_employee_id_fkey"
            columns: ["approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_baselines_approved_by_employee_id_fkey"
            columns: ["approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_baselines_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_baselines_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_baselines_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
        ]
      }
      project_clients: {
        Row: {
          billing_currency: string
          client_type: string
          code: string
          created_at: string
          default_payment_terms_days: number
          id: string
          legal_name: string | null
          name: string
          organization_id: string
          status: string
          updated_at: string
        }
        Insert: {
          billing_currency?: string
          client_type?: string
          code: string
          created_at?: string
          default_payment_terms_days?: number
          id?: string
          legal_name?: string | null
          name: string
          organization_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          billing_currency?: string
          client_type?: string
          code?: string
          created_at?: string
          default_payment_terms_days?: number
          id?: string
          legal_name?: string | null
          name?: string
          organization_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_clients_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      project_commerce_links: {
        Row: {
          archived_at: string | null
          client_id: string | null
          client_name: string | null
          created_at: string
          currency: string
          id: string
          metadata: Json
          ordered_amount: number | null
          organization_id: string
          project_id: string
          source_entity_id: string | null
          source_entity_type: string
          source_label: string | null
          source_module: string
          source_reference: string | null
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          client_id?: string | null
          client_name?: string | null
          created_at?: string
          currency?: string
          id?: string
          metadata?: Json
          ordered_amount?: number | null
          organization_id: string
          project_id: string
          source_entity_id?: string | null
          source_entity_type: string
          source_label?: string | null
          source_module?: string
          source_reference?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          client_id?: string | null
          client_name?: string | null
          created_at?: string
          currency?: string
          id?: string
          metadata?: Json
          ordered_amount?: number | null
          organization_id?: string
          project_id?: string
          source_entity_id?: string | null
          source_entity_type?: string
          source_label?: string | null
          source_module?: string
          source_reference?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_commerce_links_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "project_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_commerce_links_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_commerce_links_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_commerce_links_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
        ]
      }
      project_deliverables: {
        Row: {
          acceptance_comment: string | null
          acceptance_criteria: string | null
          acceptance_decision: string | null
          accepted_date: string | null
          actual_delivery_date: string | null
          approver_employee_id: string | null
          approver_name: string | null
          archived_at: string | null
          code: string
          created_at: string
          delay_business_days: number
          deliverable_type: string
          description: string | null
          evidence_url: string | null
          first_time_right: boolean | null
          first_time_right_date: string | null
          id: string
          milestone_id: string | null
          name: string
          organization_id: string
          owner_employee_id: string | null
          owner_name: string | null
          planned_date: string
          project_id: string
          quality_status: string
          rejection_reason: string | null
          replanned_date: string | null
          status: string
          task_id: string | null
          updated_at: string
        }
        Insert: {
          acceptance_comment?: string | null
          acceptance_criteria?: string | null
          acceptance_decision?: string | null
          accepted_date?: string | null
          actual_delivery_date?: string | null
          approver_employee_id?: string | null
          approver_name?: string | null
          archived_at?: string | null
          code: string
          created_at?: string
          delay_business_days?: number
          deliverable_type?: string
          description?: string | null
          evidence_url?: string | null
          first_time_right?: boolean | null
          first_time_right_date?: string | null
          id?: string
          milestone_id?: string | null
          name: string
          organization_id: string
          owner_employee_id?: string | null
          owner_name?: string | null
          planned_date: string
          project_id: string
          quality_status?: string
          rejection_reason?: string | null
          replanned_date?: string | null
          status?: string
          task_id?: string | null
          updated_at?: string
        }
        Update: {
          acceptance_comment?: string | null
          acceptance_criteria?: string | null
          acceptance_decision?: string | null
          accepted_date?: string | null
          actual_delivery_date?: string | null
          approver_employee_id?: string | null
          approver_name?: string | null
          archived_at?: string | null
          code?: string
          created_at?: string
          delay_business_days?: number
          deliverable_type?: string
          description?: string | null
          evidence_url?: string | null
          first_time_right?: boolean | null
          first_time_right_date?: string | null
          id?: string
          milestone_id?: string | null
          name?: string
          organization_id?: string
          owner_employee_id?: string | null
          owner_name?: string | null
          planned_date?: string
          project_id?: string
          quality_status?: string
          rejection_reason?: string | null
          replanned_date?: string | null
          status?: string
          task_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_deliverables_approver_employee_id_fkey"
            columns: ["approver_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_deliverables_approver_employee_id_fkey"
            columns: ["approver_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_deliverables_approver_employee_id_fkey"
            columns: ["approver_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_deliverables_approver_employee_id_fkey"
            columns: ["approver_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_deliverables_approver_employee_id_fkey"
            columns: ["approver_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_deliverables_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: false
            referencedRelation: "project_milestones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_deliverables_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_deliverables_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_deliverables_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_deliverables_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_deliverables_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_deliverables_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_deliverables_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_deliverables_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "project_deliverables_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "project_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      project_dependencies: {
        Row: {
          created_at: string
          dependency_type: string
          id: string
          is_critical: boolean
          lag_days: number
          organization_id: string
          predecessor_task_id: string
          project_id: string
          successor_task_id: string
        }
        Insert: {
          created_at?: string
          dependency_type?: string
          id?: string
          is_critical?: boolean
          lag_days?: number
          organization_id: string
          predecessor_task_id: string
          project_id: string
          successor_task_id: string
        }
        Update: {
          created_at?: string
          dependency_type?: string
          id?: string
          is_critical?: boolean
          lag_days?: number
          organization_id?: string
          predecessor_task_id?: string
          project_id?: string
          successor_task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_dependencies_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_dependencies_predecessor_task_id_fkey"
            columns: ["predecessor_task_id"]
            isOneToOne: false
            referencedRelation: "project_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_dependencies_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_dependencies_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "project_dependencies_successor_task_id_fkey"
            columns: ["successor_task_id"]
            isOneToOne: false
            referencedRelation: "project_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      project_financial_periods: {
        Row: {
          actual_cost: number
          archived_at: string | null
          baseline_budget: number
          billing_authorization_amount: number
          cash_outflow_amount: number
          collected_amount: number
          collection_owner_name: string | null
          collection_status: string
          comment: string | null
          created_at: string
          delivery_note_amount: number
          dispute_reason: string | null
          earned_value: number
          expense_amount: number
          forecast_collection_date: string | null
          forecast_cost_amount: number
          forecast_invoice_amount: number
          forecast_production_amount: number
          forecast_to_complete: number | null
          id: string
          invoice_date: string | null
          invoice_due_date: string | null
          invoice_reference: string | null
          invoiced_amount: number
          last_reminder_at: string | null
          next_invoice_date: string | null
          next_reminder_date: string | null
          organization_id: string
          outstanding_amount: number
          payment_terms_days: number
          pca_amount: number
          period_end: string
          period_margin_amount: number
          period_margin_percent: number
          period_start: string
          planned_value: number
          production_amount: number
          project_id: string
          purchase_amount: number
          reporting_reliability_percent: number
          target_margin_rate: number | null
          unbilled_revenue_amount: number
          updated_at: string
        }
        Insert: {
          actual_cost?: number
          archived_at?: string | null
          baseline_budget?: number
          billing_authorization_amount?: number
          cash_outflow_amount?: number
          collected_amount?: number
          collection_owner_name?: string | null
          collection_status?: string
          comment?: string | null
          created_at?: string
          delivery_note_amount?: number
          dispute_reason?: string | null
          earned_value?: number
          expense_amount?: number
          forecast_collection_date?: string | null
          forecast_cost_amount?: number
          forecast_invoice_amount?: number
          forecast_production_amount?: number
          forecast_to_complete?: number | null
          id?: string
          invoice_date?: string | null
          invoice_due_date?: string | null
          invoice_reference?: string | null
          invoiced_amount?: number
          last_reminder_at?: string | null
          next_invoice_date?: string | null
          next_reminder_date?: string | null
          organization_id: string
          outstanding_amount?: number
          payment_terms_days?: number
          pca_amount?: number
          period_end: string
          period_margin_amount?: number
          period_margin_percent?: number
          period_start: string
          planned_value?: number
          production_amount?: number
          project_id: string
          purchase_amount?: number
          reporting_reliability_percent?: number
          target_margin_rate?: number | null
          unbilled_revenue_amount?: number
          updated_at?: string
        }
        Update: {
          actual_cost?: number
          archived_at?: string | null
          baseline_budget?: number
          billing_authorization_amount?: number
          cash_outflow_amount?: number
          collected_amount?: number
          collection_owner_name?: string | null
          collection_status?: string
          comment?: string | null
          created_at?: string
          delivery_note_amount?: number
          dispute_reason?: string | null
          earned_value?: number
          expense_amount?: number
          forecast_collection_date?: string | null
          forecast_cost_amount?: number
          forecast_invoice_amount?: number
          forecast_production_amount?: number
          forecast_to_complete?: number | null
          id?: string
          invoice_date?: string | null
          invoice_due_date?: string | null
          invoice_reference?: string | null
          invoiced_amount?: number
          last_reminder_at?: string | null
          next_invoice_date?: string | null
          next_reminder_date?: string | null
          organization_id?: string
          outstanding_amount?: number
          payment_terms_days?: number
          pca_amount?: number
          period_end?: string
          period_margin_amount?: number
          period_margin_percent?: number
          period_start?: string
          planned_value?: number
          production_amount?: number
          project_id?: string
          purchase_amount?: number
          reporting_reliability_percent?: number
          target_margin_rate?: number | null
          unbilled_revenue_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_financial_periods_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_financial_periods_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_financial_periods_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
        ]
      }
      project_health_snapshots: {
        Row: {
          archived_at: string | null
          cost_score: number
          cpi: number | null
          created_at: string
          customer_score: number | null
          data_reliability_score: number | null
          estimate_at_completion: number | null
          estimate_to_complete: number | null
          executive_comment: string | null
          health_score_details: Json
          health_status: string
          id: string
          margin_score: number | null
          organization_id: string
          progress_percent: number
          project_health_score: number | null
          project_id: string
          quality_score: number
          recommendation: string | null
          resource_score: number
          risk_score: number
          schedule_score: number
          scope_score: number
          snapshot_date: string
          spi: number | null
          updated_at: string
          variance_at_completion: number | null
        }
        Insert: {
          archived_at?: string | null
          cost_score?: number
          cpi?: number | null
          created_at?: string
          customer_score?: number | null
          data_reliability_score?: number | null
          estimate_at_completion?: number | null
          estimate_to_complete?: number | null
          executive_comment?: string | null
          health_score_details?: Json
          health_status?: string
          id?: string
          margin_score?: number | null
          organization_id: string
          progress_percent?: number
          project_health_score?: number | null
          project_id: string
          quality_score?: number
          recommendation?: string | null
          resource_score?: number
          risk_score?: number
          schedule_score?: number
          scope_score?: number
          snapshot_date?: string
          spi?: number | null
          updated_at?: string
          variance_at_completion?: number | null
        }
        Update: {
          archived_at?: string | null
          cost_score?: number
          cpi?: number | null
          created_at?: string
          customer_score?: number | null
          data_reliability_score?: number | null
          estimate_at_completion?: number | null
          estimate_to_complete?: number | null
          executive_comment?: string | null
          health_score_details?: Json
          health_status?: string
          id?: string
          margin_score?: number | null
          organization_id?: string
          progress_percent?: number
          project_health_score?: number | null
          project_id?: string
          quality_score?: number
          recommendation?: string | null
          resource_score?: number
          risk_score?: number
          schedule_score?: number
          scope_score?: number
          snapshot_date?: string
          spi?: number | null
          updated_at?: string
          variance_at_completion?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "project_health_snapshots_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_health_snapshots_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_health_snapshots_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
        ]
      }
      project_milestones: {
        Row: {
          acceptance_criteria: string | null
          actual_date: string | null
          archived_at: string | null
          code: string
          created_at: string
          critical: boolean
          description: string | null
          evidence_url: string | null
          forecast_date: string | null
          id: string
          milestone_type: string
          name: string
          organization_id: string
          owner_employee_id: string | null
          planned_date: string
          project_id: string
          status: string
          updated_at: string
        }
        Insert: {
          acceptance_criteria?: string | null
          actual_date?: string | null
          archived_at?: string | null
          code: string
          created_at?: string
          critical?: boolean
          description?: string | null
          evidence_url?: string | null
          forecast_date?: string | null
          id?: string
          milestone_type?: string
          name: string
          organization_id: string
          owner_employee_id?: string | null
          planned_date: string
          project_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          acceptance_criteria?: string | null
          actual_date?: string | null
          archived_at?: string | null
          code?: string
          created_at?: string
          critical?: boolean
          description?: string | null
          evidence_url?: string | null
          forecast_date?: string | null
          id?: string
          milestone_type?: string
          name?: string
          organization_id?: string
          owner_employee_id?: string | null
          planned_date?: string
          project_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_milestones_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_milestones_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_milestones_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_milestones_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_milestones_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_milestones_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_milestones_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_milestones_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
        ]
      }
      project_nonconformities: {
        Row: {
          analysis_method: string
          archived_at: string | null
          closed_at: string | null
          code: string
          containment_action: string | null
          correction_action: string | null
          corrective_action: string | null
          created_at: string
          description: string | null
          detected_at: string
          due_date: string | null
          effectiveness_comment: string | null
          effectiveness_date: string | null
          effectiveness_status: string | null
          eight_d: Json
          evidence_url: string | null
          five_whys: Json
          id: string
          impact_description: string | null
          nonconformity_type: string
          organization_id: string
          owner_employee_id: string | null
          owner_name: string | null
          preventive_action: string | null
          project_id: string | null
          quality_entity_id: string | null
          recurrence_count: number
          root_cause: string | null
          severity: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          analysis_method?: string
          archived_at?: string | null
          closed_at?: string | null
          code: string
          containment_action?: string | null
          correction_action?: string | null
          corrective_action?: string | null
          created_at?: string
          description?: string | null
          detected_at?: string
          due_date?: string | null
          effectiveness_comment?: string | null
          effectiveness_date?: string | null
          effectiveness_status?: string | null
          eight_d?: Json
          evidence_url?: string | null
          five_whys?: Json
          id?: string
          impact_description?: string | null
          nonconformity_type?: string
          organization_id: string
          owner_employee_id?: string | null
          owner_name?: string | null
          preventive_action?: string | null
          project_id?: string | null
          quality_entity_id?: string | null
          recurrence_count?: number
          root_cause?: string | null
          severity?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          analysis_method?: string
          archived_at?: string | null
          closed_at?: string | null
          code?: string
          containment_action?: string | null
          correction_action?: string | null
          corrective_action?: string | null
          created_at?: string
          description?: string | null
          detected_at?: string
          due_date?: string | null
          effectiveness_comment?: string | null
          effectiveness_date?: string | null
          effectiveness_status?: string | null
          eight_d?: Json
          evidence_url?: string | null
          five_whys?: Json
          id?: string
          impact_description?: string | null
          nonconformity_type?: string
          organization_id?: string
          owner_employee_id?: string | null
          owner_name?: string | null
          preventive_action?: string | null
          project_id?: string | null
          quality_entity_id?: string | null
          recurrence_count?: number
          root_cause?: string | null
          severity?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_nonconformities_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_nonconformities_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_nonconformities_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_nonconformities_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_nonconformities_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_nonconformities_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_nonconformities_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_nonconformities_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
        ]
      }
      project_number_sequences: {
        Row: {
          created_at: string
          last_value: number
          organization_id: string
          sequence_kind: string
          sequence_year: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          last_value?: number
          organization_id: string
          sequence_kind?: string
          sequence_year: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          last_value?: number
          organization_id?: string
          sequence_kind?: string
          sequence_year?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_number_sequences_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      project_portfolios: {
        Row: {
          code: string
          created_at: string
          description: string | null
          id: string
          name: string
          organization_id: string
          owner_employee_id: string | null
          status: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          organization_id: string
          owner_employee_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          organization_id?: string
          owner_employee_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_portfolios_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_portfolios_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_portfolios_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_portfolios_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_portfolios_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_portfolios_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
        ]
      }
      project_programs: {
        Row: {
          archived_at: string | null
          budget_amount: number
          code: string
          created_at: string
          currency: string
          description: string | null
          end_date: string | null
          governance: Json
          id: string
          name: string
          objectives: Json
          organization_id: string
          portfolio_id: string | null
          program_manager_employee_id: string | null
          program_manager_name: string | null
          sponsor_employee_id: string | null
          sponsor_name: string | null
          start_date: string | null
          status: string
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          budget_amount?: number
          code: string
          created_at?: string
          currency?: string
          description?: string | null
          end_date?: string | null
          governance?: Json
          id?: string
          name: string
          objectives?: Json
          organization_id: string
          portfolio_id?: string | null
          program_manager_employee_id?: string | null
          program_manager_name?: string | null
          sponsor_employee_id?: string | null
          sponsor_name?: string | null
          start_date?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          budget_amount?: number
          code?: string
          created_at?: string
          currency?: string
          description?: string | null
          end_date?: string | null
          governance?: Json
          id?: string
          name?: string
          objectives?: Json
          organization_id?: string
          portfolio_id?: string | null
          program_manager_employee_id?: string | null
          program_manager_name?: string | null
          sponsor_employee_id?: string | null
          sponsor_name?: string | null
          start_date?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_programs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_programs_portfolio_id_fkey"
            columns: ["portfolio_id"]
            isOneToOne: false
            referencedRelation: "project_portfolios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_programs_program_manager_employee_id_fkey"
            columns: ["program_manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_programs_program_manager_employee_id_fkey"
            columns: ["program_manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_programs_program_manager_employee_id_fkey"
            columns: ["program_manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_programs_program_manager_employee_id_fkey"
            columns: ["program_manager_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_programs_program_manager_employee_id_fkey"
            columns: ["program_manager_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_programs_sponsor_employee_id_fkey"
            columns: ["sponsor_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_programs_sponsor_employee_id_fkey"
            columns: ["sponsor_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_programs_sponsor_employee_id_fkey"
            columns: ["sponsor_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_programs_sponsor_employee_id_fkey"
            columns: ["sponsor_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_programs_sponsor_employee_id_fkey"
            columns: ["sponsor_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
        ]
      }
      project_projects: {
        Row: {
          client_organization_id: string | null
          actual_cost: number
          actual_cost_total: number
          actual_hours: number
          archived_at: string | null
          baseline_budget: number
          baseline_end_date: string | null
          baseline_start_date: string | null
          billing_model: string
          budget_amount: number | null
          business_unit_name: string | null
          client_id: string | null
          client_name: string | null
          code: string
          consumed_budget: number
          created_at: string
          currency: string
          data_confidence_percent: number
          description: string | null
          earned_value: number
          end_date: string | null
          executive_comment: string | null
          forecast_cost: number | null
          governance_status: string
          health_status: string
          id: string
          iso9001_critical: boolean
          last_reporting_at: string | null
          last_reviewed_at: string | null
          name: string
          next_review_date: string | null
          opportunity_id: string | null
          opportunity_number: string | null
          ordered_budget: number
          organization_id: string
          physical_progress_percent: number
          planned_value: number
          portfolio_id: string | null
          priority: string
          program_id: string | null
          progress_percent: number
          project_manager_employee_id: string | null
          project_manager_name: string | null
          project_type: string
          ptf_reference: string | null
          quality_plan_required: boolean
          quality_status: string
          remaining_hours: number
          reporting_comment: string | null
          reporting_reliability_percent: number
          risk_level: string
          schedule_progress_percent: number
          schedule_variance_days: number
          sector_name: string | null
          sold_amount: number | null
          source_id: string | null
          source_reference: string | null
          source_snapshot: Json
          source_sync_at: string | null
          source_sync_status: string
          source_type: string | null
          sponsor_employee_id: string | null
          sponsor_name: string | null
          start_date: string | null
          status: string
          target_margin_rate: number | null
          updated_at: string
        }
        Insert: {
          actual_cost?: number
          actual_cost_total?: number
          client_organization_id?: string | null
          actual_hours?: number
          archived_at?: string | null
          baseline_budget?: number
          baseline_end_date?: string | null
          baseline_start_date?: string | null
          billing_model?: string
          budget_amount?: number | null
          business_unit_name?: string | null
          client_id?: string | null
          client_name?: string | null
          code: string
          consumed_budget?: number
          created_at?: string
          currency?: string
          data_confidence_percent?: number
          description?: string | null
          earned_value?: number
          end_date?: string | null
          executive_comment?: string | null
          forecast_cost?: number | null
          governance_status?: string
          health_status?: string
          id?: string
          iso9001_critical?: boolean
          last_reporting_at?: string | null
          last_reviewed_at?: string | null
          name: string
          next_review_date?: string | null
          opportunity_id?: string | null
          opportunity_number?: string | null
          ordered_budget?: number
          organization_id: string
          physical_progress_percent?: number
          planned_value?: number
          portfolio_id?: string | null
          priority?: string
          program_id?: string | null
          progress_percent?: number
          project_manager_employee_id?: string | null
          project_manager_name?: string | null
          project_type?: string
          ptf_reference?: string | null
          quality_plan_required?: boolean
          quality_status?: string
          remaining_hours?: number
          reporting_comment?: string | null
          reporting_reliability_percent?: number
          risk_level?: string
          schedule_progress_percent?: number
          schedule_variance_days?: number
          sector_name?: string | null
          sold_amount?: number | null
          source_id?: string | null
          source_reference?: string | null
          source_snapshot?: Json
          source_sync_at?: string | null
          source_sync_status?: string
          source_type?: string | null
          sponsor_employee_id?: string | null
          sponsor_name?: string | null
          start_date?: string | null
          status?: string
          target_margin_rate?: number | null
          updated_at?: string
        }
        Update: {
          actual_cost?: number
          actual_cost_total?: number
          client_organization_id?: string | null
          actual_hours?: number
          archived_at?: string | null
          baseline_budget?: number
          baseline_end_date?: string | null
          baseline_start_date?: string | null
          billing_model?: string
          budget_amount?: number | null
          business_unit_name?: string | null
          client_id?: string | null
          client_name?: string | null
          code?: string
          consumed_budget?: number
          created_at?: string
          currency?: string
          data_confidence_percent?: number
          description?: string | null
          earned_value?: number
          end_date?: string | null
          executive_comment?: string | null
          forecast_cost?: number | null
          governance_status?: string
          health_status?: string
          id?: string
          iso9001_critical?: boolean
          last_reporting_at?: string | null
          last_reviewed_at?: string | null
          name?: string
          next_review_date?: string | null
          opportunity_id?: string | null
          opportunity_number?: string | null
          ordered_budget?: number
          organization_id?: string
          physical_progress_percent?: number
          planned_value?: number
          portfolio_id?: string | null
          priority?: string
          program_id?: string | null
          progress_percent?: number
          project_manager_employee_id?: string | null
          project_manager_name?: string | null
          project_type?: string
          ptf_reference?: string | null
          quality_plan_required?: boolean
          quality_status?: string
          remaining_hours?: number
          reporting_comment?: string | null
          reporting_reliability_percent?: number
          risk_level?: string
          schedule_progress_percent?: number
          schedule_variance_days?: number
          sector_name?: string | null
          sold_amount?: number | null
          source_id?: string | null
          source_reference?: string | null
          source_snapshot?: Json
          source_sync_at?: string | null
          source_sync_status?: string
          source_type?: string | null
          sponsor_employee_id?: string | null
          sponsor_name?: string | null
          start_date?: string | null
          status?: string
          target_margin_rate?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_projects_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "project_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_projects_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_projects_portfolio_id_fkey"
            columns: ["portfolio_id"]
            isOneToOne: false
            referencedRelation: "project_portfolios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_projects_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "project_programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_projects_project_manager_employee_id_fkey"
            columns: ["project_manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_projects_project_manager_employee_id_fkey"
            columns: ["project_manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_projects_project_manager_employee_id_fkey"
            columns: ["project_manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_projects_project_manager_employee_id_fkey"
            columns: ["project_manager_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_projects_project_manager_employee_id_fkey"
            columns: ["project_manager_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_projects_sponsor_employee_id_fkey"
            columns: ["sponsor_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_projects_sponsor_employee_id_fkey"
            columns: ["sponsor_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_projects_sponsor_employee_id_fkey"
            columns: ["sponsor_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_projects_sponsor_employee_id_fkey"
            columns: ["sponsor_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_projects_sponsor_employee_id_fkey"
            columns: ["sponsor_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
        ]
      }
      project_risks: {
        Row: {
          archived_at: string | null
          category: string
          closed_at: string | null
          code: string
          contingency_plan: string | null
          cost_impact_amount: number
          created_at: string
          description: string | null
          id: string
          impact: number
          inherent_score: number | null
          mitigation_plan: string | null
          organization_id: string
          owner_employee_id: string | null
          owner_name: string | null
          probability: number
          project_id: string
          residual_impact: number | null
          residual_probability: number | null
          response_strategy: string | null
          revenue_impact_amount: number
          review_date: string | null
          risk_type: string
          schedule_impact_days: number
          status: string
          task_id: string | null
          title: string
          trigger_condition: string | null
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          category?: string
          closed_at?: string | null
          code: string
          contingency_plan?: string | null
          cost_impact_amount?: number
          created_at?: string
          description?: string | null
          id?: string
          impact?: number
          inherent_score?: number | null
          mitigation_plan?: string | null
          organization_id: string
          owner_employee_id?: string | null
          owner_name?: string | null
          probability?: number
          project_id: string
          residual_impact?: number | null
          residual_probability?: number | null
          response_strategy?: string | null
          revenue_impact_amount?: number
          review_date?: string | null
          risk_type?: string
          schedule_impact_days?: number
          status?: string
          task_id?: string | null
          title: string
          trigger_condition?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          category?: string
          closed_at?: string | null
          code?: string
          contingency_plan?: string | null
          cost_impact_amount?: number
          created_at?: string
          description?: string | null
          id?: string
          impact?: number
          inherent_score?: number | null
          mitigation_plan?: string | null
          organization_id?: string
          owner_employee_id?: string | null
          owner_name?: string | null
          probability?: number
          project_id?: string
          residual_impact?: number | null
          residual_probability?: number | null
          response_strategy?: string | null
          revenue_impact_amount?: number
          review_date?: string | null
          risk_type?: string
          schedule_impact_days?: number
          status?: string
          task_id?: string | null
          title?: string
          trigger_condition?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_risks_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_risks_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_risks_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_risks_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_risks_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_risks_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_risks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_risks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "project_risks_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "project_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      project_satisfaction_surveys: {
        Row: {
          archived_at: string | null
          created_at: string
          customer_listening_score: number | null
          id: string
          improvement_actions: string | null
          monitoring_score: number | null
          organization_id: string
          overall_score: number | null
          planning_score: number | null
          project_id: string
          respondent_name: string | null
          respondent_role: string | null
          risk_management_score: number | null
          survey_month: string
          technical_skills_score: number | null
          updated_at: string
          verbatim: string | null
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          customer_listening_score?: number | null
          id?: string
          improvement_actions?: string | null
          monitoring_score?: number | null
          organization_id: string
          overall_score?: number | null
          planning_score?: number | null
          project_id: string
          respondent_name?: string | null
          respondent_role?: string | null
          risk_management_score?: number | null
          survey_month: string
          technical_skills_score?: number | null
          updated_at?: string
          verbatim?: string | null
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          customer_listening_score?: number | null
          id?: string
          improvement_actions?: string | null
          monitoring_score?: number | null
          organization_id?: string
          overall_score?: number | null
          planning_score?: number | null
          project_id?: string
          respondent_name?: string | null
          respondent_role?: string | null
          risk_management_score?: number | null
          survey_month?: string
          technical_skills_score?: number | null
          updated_at?: string
          verbatim?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_satisfaction_surveys_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_satisfaction_surveys_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_satisfaction_surveys_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
        ]
      }
      project_skill_requirements: {
        Row: {
          archived_at: string | null
          coverage_percent: number
          created_at: string
          id: string
          importance: string
          justification: string | null
          minimum_people: number
          organization_id: string
          planned_hours: number
          project_id: string
          required_level: number
          skill_chapter: string | null
          skill_code: string | null
          skill_family: string | null
          skill_id: string | null
          skill_name: string
          skill_subchapter: string | null
          staffing_need_id: string | null
          task_id: string | null
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          coverage_percent?: number
          created_at?: string
          id?: string
          importance?: string
          justification?: string | null
          minimum_people?: number
          organization_id: string
          planned_hours?: number
          project_id: string
          required_level?: number
          skill_chapter?: string | null
          skill_code?: string | null
          skill_family?: string | null
          skill_id?: string | null
          skill_name: string
          skill_subchapter?: string | null
          staffing_need_id?: string | null
          task_id?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          coverage_percent?: number
          created_at?: string
          id?: string
          importance?: string
          justification?: string | null
          minimum_people?: number
          organization_id?: string
          planned_hours?: number
          project_id?: string
          required_level?: number
          skill_chapter?: string | null
          skill_code?: string | null
          skill_family?: string | null
          skill_id?: string | null
          skill_name?: string
          skill_subchapter?: string | null
          staffing_need_id?: string | null
          task_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_skill_requirements_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_skill_requirements_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_skill_requirements_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "project_skill_requirements_staffing_need_id_fkey"
            columns: ["staffing_need_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_needs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_skill_requirements_staffing_need_id_fkey"
            columns: ["staffing_need_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["staffing_need_id"]
          },
          {
            foreignKeyName: "project_skill_requirements_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "project_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      project_staffing_assignments: {
        Row: {
          function_id: string | null
          allocation_percent: number
          approved_at: string | null
          approved_by_employee_id: string | null
          assignment_reason: string | null
          assignment_status: string
          billable: boolean
          created_at: string
          employee_id: string
          end_date: string
          id: string
          iso9001_decision_trace: string | null
          margin_rate: number | null
          organization_id: string
          planned_daily_cost: number | null
          planned_daily_rate: number | null
          planned_hourly_cost: number | null
          planned_hours: number
          project_id: string
          proposed_by_employee_id: string | null
          staffing_need_id: string | null
          start_date: string
          task_id: string | null
          updated_at: string
          work_package_id: string | null
        }
        Insert: {
          function_id?: string | null
          allocation_percent?: number
          approved_at?: string | null
          approved_by_employee_id?: string | null
          assignment_reason?: string | null
          assignment_status?: string
          billable?: boolean
          created_at?: string
          employee_id: string
          end_date: string
          id?: string
          iso9001_decision_trace?: string | null
          margin_rate?: number | null
          organization_id: string
          planned_daily_cost?: number | null
          planned_daily_rate?: number | null
          planned_hourly_cost?: number | null
          planned_hours?: number
          project_id: string
          proposed_by_employee_id?: string | null
          staffing_need_id?: string | null
          start_date: string
          task_id?: string | null
          updated_at?: string
          work_package_id?: string | null
        }
        Update: {
          function_id?: string | null
          allocation_percent?: number
          approved_at?: string | null
          approved_by_employee_id?: string | null
          assignment_reason?: string | null
          assignment_status?: string
          billable?: boolean
          created_at?: string
          employee_id?: string
          end_date?: string
          id?: string
          iso9001_decision_trace?: string | null
          margin_rate?: number | null
          organization_id?: string
          planned_daily_cost?: number | null
          planned_daily_rate?: number | null
          planned_hourly_cost?: number | null
          planned_hours?: number
          project_id?: string
          proposed_by_employee_id?: string | null
          staffing_need_id?: string | null
          start_date?: string
          task_id?: string | null
          updated_at?: string
          work_package_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_staffing_assignments_approved_by_employee_id_fkey"
            columns: ["approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_assignments_approved_by_employee_id_fkey"
            columns: ["approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_staffing_assignments_approved_by_employee_id_fkey"
            columns: ["approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_assignments_approved_by_employee_id_fkey"
            columns: ["approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_staffing_assignments_approved_by_employee_id_fkey"
            columns: ["approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_staffing_assignments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_assignments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_staffing_assignments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_assignments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_staffing_assignments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_staffing_assignments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_assignments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_assignments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "project_staffing_assignments_proposed_by_employee_id_fkey"
            columns: ["proposed_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_assignments_proposed_by_employee_id_fkey"
            columns: ["proposed_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_staffing_assignments_proposed_by_employee_id_fkey"
            columns: ["proposed_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_assignments_proposed_by_employee_id_fkey"
            columns: ["proposed_by_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_staffing_assignments_proposed_by_employee_id_fkey"
            columns: ["proposed_by_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_staffing_assignments_staffing_need_id_fkey"
            columns: ["staffing_need_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_needs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_assignments_staffing_need_id_fkey"
            columns: ["staffing_need_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["staffing_need_id"]
          },
          {
            foreignKeyName: "project_staffing_assignments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "project_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_assignments_work_package_id_fkey"
            columns: ["work_package_id"]
            isOneToOne: false
            referencedRelation: "project_work_packages"
            referencedColumns: ["id"]
          },
        ]
      }
      project_staffing_audit_events: {
        Row: {
          action: string
          actor_user_id: string | null
          after_data: Json | null
          before_data: Json | null
          created_at: string
          entity_id: string | null
          entity_table: string
          event_description: string | null
          event_title: string | null
          id: string
          iso9001_control_point: string | null
          organization_id: string
        }
        Insert: {
          action: string
          actor_user_id?: string | null
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_table: string
          event_description?: string | null
          event_title?: string | null
          id?: string
          iso9001_control_point?: string | null
          organization_id: string
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_table?: string
          event_description?: string | null
          event_title?: string | null
          id?: string
          iso9001_control_point?: string | null
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_staffing_audit_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      project_staffing_need_skills: {
        Row: {
          canonical_skill_id: string | null
          created_at: string
          id: string
          importance: string
          organization_id: string
          required_level: number
          skill_id: string
          staffing_need_id: string
        }
        Insert: {
          canonical_skill_id?: string | null
          created_at?: string
          id?: string
          importance?: string
          organization_id: string
          required_level?: number
          skill_id: string
          staffing_need_id: string
        }
        Update: {
          canonical_skill_id?: string | null
          created_at?: string
          id?: string
          importance?: string
          organization_id?: string
          required_level?: number
          skill_id?: string
          staffing_need_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_staffing_need_skills_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_need_skills_skill_id_fkey"
            columns: ["skill_id"]
            isOneToOne: false
            referencedRelation: "hr_skills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_need_skills_staffing_need_id_fkey"
            columns: ["staffing_need_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_needs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_need_skills_staffing_need_id_fkey"
            columns: ["staffing_need_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["staffing_need_id"]
          },
        ]
      }
      project_staffing_needs: {
        Row: {
          approved_at: string | null
          approved_by_employee_id: string | null
          code: string
          created_at: string
          decision_comment: string | null
          description: string | null
          end_date: string
          id: string
          iso9001_justification: string | null
          location_requirement: string | null
          maximum_daily_cost: number | null
          organization_id: string
          priority: string
          project_id: string
          remote_allowed: boolean
          requested_by_employee_id: string | null
          requested_capacity_percent: number
          requested_function_id: string | null
          requested_hours: number
          requested_job_id: string | null
          seniority_level: string
          staffing_status: string
          start_date: string
          target_daily_rate: number | null
          target_margin_rate: number | null
          task_id: string | null
          title: string
          updated_at: string
          work_package_id: string | null
        }
        Insert: {
          approved_at?: string | null
          approved_by_employee_id?: string | null
          code: string
          created_at?: string
          decision_comment?: string | null
          description?: string | null
          end_date: string
          id?: string
          iso9001_justification?: string | null
          location_requirement?: string | null
          maximum_daily_cost?: number | null
          organization_id: string
          priority?: string
          project_id: string
          remote_allowed?: boolean
          requested_by_employee_id?: string | null
          requested_capacity_percent?: number
          requested_function_id?: string | null
          requested_hours?: number
          requested_job_id?: string | null
          seniority_level?: string
          staffing_status?: string
          start_date: string
          target_daily_rate?: number | null
          target_margin_rate?: number | null
          task_id?: string | null
          title: string
          updated_at?: string
          work_package_id?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by_employee_id?: string | null
          code?: string
          created_at?: string
          decision_comment?: string | null
          description?: string | null
          end_date?: string
          id?: string
          iso9001_justification?: string | null
          location_requirement?: string | null
          maximum_daily_cost?: number | null
          organization_id?: string
          priority?: string
          project_id?: string
          remote_allowed?: boolean
          requested_by_employee_id?: string | null
          requested_capacity_percent?: number
          requested_function_id?: string | null
          requested_hours?: number
          requested_job_id?: string | null
          seniority_level?: string
          staffing_status?: string
          start_date?: string
          target_daily_rate?: number | null
          target_margin_rate?: number | null
          task_id?: string | null
          title?: string
          updated_at?: string
          work_package_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_staffing_needs_approved_by_employee_id_fkey"
            columns: ["approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_needs_approved_by_employee_id_fkey"
            columns: ["approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_staffing_needs_approved_by_employee_id_fkey"
            columns: ["approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_needs_approved_by_employee_id_fkey"
            columns: ["approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_staffing_needs_approved_by_employee_id_fkey"
            columns: ["approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_staffing_needs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_needs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_needs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "project_staffing_needs_requested_by_employee_id_fkey"
            columns: ["requested_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_needs_requested_by_employee_id_fkey"
            columns: ["requested_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_staffing_needs_requested_by_employee_id_fkey"
            columns: ["requested_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_needs_requested_by_employee_id_fkey"
            columns: ["requested_by_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_staffing_needs_requested_by_employee_id_fkey"
            columns: ["requested_by_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_staffing_needs_requested_function_id_fkey"
            columns: ["requested_function_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["function_id"]
          },
          {
            foreignKeyName: "project_staffing_needs_requested_function_id_fkey"
            columns: ["requested_function_id"]
            isOneToOne: false
            referencedRelation: "hr_functions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_needs_requested_job_id_fkey"
            columns: ["requested_job_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["job_id"]
          },
          {
            foreignKeyName: "project_staffing_needs_requested_job_id_fkey"
            columns: ["requested_job_id"]
            isOneToOne: false
            referencedRelation: "hr_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_needs_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "project_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_needs_work_package_id_fkey"
            columns: ["work_package_id"]
            isOneToOne: false
            referencedRelation: "project_work_packages"
            referencedColumns: ["id"]
          },
        ]
      }
      project_task_assignments: {
        Row: {
          actual_hourly_cost: number | null
          actual_hours: number
          allocation_percent: number
          archived_at: string | null
          assignment_role: string | null
          assignment_status: string
          created_at: string
          employee_id: string | null
          end_date: string | null
          id: string
          organization_id: string
          planned_hourly_cost: number | null
          planned_hours: number
          project_id: string
          resource_name: string
          start_date: string | null
          task_id: string
          updated_at: string
        }
        Insert: {
          actual_hourly_cost?: number | null
          actual_hours?: number
          allocation_percent?: number
          archived_at?: string | null
          assignment_role?: string | null
          assignment_status?: string
          created_at?: string
          employee_id?: string | null
          end_date?: string | null
          id?: string
          organization_id: string
          planned_hourly_cost?: number | null
          planned_hours?: number
          project_id: string
          resource_name: string
          start_date?: string | null
          task_id: string
          updated_at?: string
        }
        Update: {
          actual_hourly_cost?: number | null
          actual_hours?: number
          allocation_percent?: number
          archived_at?: string | null
          assignment_role?: string | null
          assignment_status?: string
          created_at?: string
          employee_id?: string | null
          end_date?: string | null
          id?: string
          organization_id?: string
          planned_hourly_cost?: number | null
          planned_hours?: number
          project_id?: string
          resource_name?: string
          start_date?: string | null
          task_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_task_assignments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_task_assignments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_task_assignments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_task_assignments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_task_assignments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_task_assignments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_task_assignments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_task_assignments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "project_task_assignments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "project_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      project_tasks: {
        Row: {
          acceptance_criteria: string | null
          actual_cost: number
          actual_end_date: string | null
          actual_hours: number
          actual_start_date: string | null
          archived_at: string | null
          assignee_employee_id: string | null
          baseline_end_date: string | null
          baseline_start_date: string | null
          code: string
          constraint_date: string | null
          constraint_type: string | null
          created_at: string
          deliverable_reference: string | null
          description: string | null
          due_date: string | null
          free_float_days: number | null
          id: string
          is_critical: boolean
          iso9001_evidence_required: boolean
          name: string
          organization_id: string
          owner_name: string | null
          parent_task_id: string | null
          physical_weight: number
          planned_cost: number
          planned_hours: number
          priority: string
          progress_percent: number
          project_id: string
          quality_evidence_url: string | null
          remaining_hours: number
          reviewer_employee_id: string | null
          sequence_order: number
          start_date: string | null
          status: string
          task_kind: string
          task_type: string
          total_float_days: number | null
          updated_at: string
          wbs_code: string | null
          work_package_id: string | null
        }
        Insert: {
          acceptance_criteria?: string | null
          actual_cost?: number
          actual_end_date?: string | null
          actual_hours?: number
          actual_start_date?: string | null
          archived_at?: string | null
          assignee_employee_id?: string | null
          baseline_end_date?: string | null
          baseline_start_date?: string | null
          code: string
          constraint_date?: string | null
          constraint_type?: string | null
          created_at?: string
          deliverable_reference?: string | null
          description?: string | null
          due_date?: string | null
          free_float_days?: number | null
          id?: string
          is_critical?: boolean
          iso9001_evidence_required?: boolean
          name: string
          organization_id: string
          owner_name?: string | null
          parent_task_id?: string | null
          physical_weight?: number
          planned_cost?: number
          planned_hours?: number
          priority?: string
          progress_percent?: number
          project_id: string
          quality_evidence_url?: string | null
          remaining_hours?: number
          reviewer_employee_id?: string | null
          sequence_order?: number
          start_date?: string | null
          status?: string
          task_kind?: string
          task_type?: string
          total_float_days?: number | null
          updated_at?: string
          wbs_code?: string | null
          work_package_id?: string | null
        }
        Update: {
          acceptance_criteria?: string | null
          actual_cost?: number
          actual_end_date?: string | null
          actual_hours?: number
          actual_start_date?: string | null
          archived_at?: string | null
          assignee_employee_id?: string | null
          baseline_end_date?: string | null
          baseline_start_date?: string | null
          code?: string
          constraint_date?: string | null
          constraint_type?: string | null
          created_at?: string
          deliverable_reference?: string | null
          description?: string | null
          due_date?: string | null
          free_float_days?: number | null
          id?: string
          is_critical?: boolean
          iso9001_evidence_required?: boolean
          name?: string
          organization_id?: string
          owner_name?: string | null
          parent_task_id?: string | null
          physical_weight?: number
          planned_cost?: number
          planned_hours?: number
          priority?: string
          progress_percent?: number
          project_id?: string
          quality_evidence_url?: string | null
          remaining_hours?: number
          reviewer_employee_id?: string | null
          sequence_order?: number
          start_date?: string | null
          status?: string
          task_kind?: string
          task_type?: string
          total_float_days?: number | null
          updated_at?: string
          wbs_code?: string | null
          work_package_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_tasks_assignee_employee_id_fkey"
            columns: ["assignee_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_assignee_employee_id_fkey"
            columns: ["assignee_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_tasks_assignee_employee_id_fkey"
            columns: ["assignee_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_assignee_employee_id_fkey"
            columns: ["assignee_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_tasks_assignee_employee_id_fkey"
            columns: ["assignee_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_tasks_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_parent_task_id_fkey"
            columns: ["parent_task_id"]
            isOneToOne: false
            referencedRelation: "project_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "project_tasks_reviewer_employee_id_fkey"
            columns: ["reviewer_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_reviewer_employee_id_fkey"
            columns: ["reviewer_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_tasks_reviewer_employee_id_fkey"
            columns: ["reviewer_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_reviewer_employee_id_fkey"
            columns: ["reviewer_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_tasks_reviewer_employee_id_fkey"
            columns: ["reviewer_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_tasks_work_package_id_fkey"
            columns: ["work_package_id"]
            isOneToOne: false
            referencedRelation: "project_work_packages"
            referencedColumns: ["id"]
          },
        ]
      }
      project_time_entries: {
        Row: {
          assignment_id: string | null
          created_at: string
          description: string | null
          employee_id: string
          entry_date: string
          hours: number
          hr_approved_at: string | null
          hr_approved_by_employee_id: string | null
          id: string
          manager_approved_at: string | null
          manager_approved_by_employee_id: string | null
          organization_id: string
          project_id: string
          rejection_reason: string | null
          status: string
          submitted_at: string | null
          task_id: string | null
          updated_at: string
          work_package_id: string | null
        }
        Insert: {
          assignment_id?: string | null
          created_at?: string
          description?: string | null
          employee_id: string
          entry_date: string
          hours: number
          hr_approved_at?: string | null
          hr_approved_by_employee_id?: string | null
          id?: string
          manager_approved_at?: string | null
          manager_approved_by_employee_id?: string | null
          organization_id: string
          project_id: string
          rejection_reason?: string | null
          status?: string
          submitted_at?: string | null
          task_id?: string | null
          updated_at?: string
          work_package_id?: string | null
        }
        Update: {
          assignment_id?: string | null
          created_at?: string
          description?: string | null
          employee_id?: string
          entry_date?: string
          hours?: number
          hr_approved_at?: string | null
          hr_approved_by_employee_id?: string | null
          id?: string
          manager_approved_at?: string | null
          manager_approved_by_employee_id?: string | null
          organization_id?: string
          project_id?: string
          rejection_reason?: string | null
          status?: string
          submitted_at?: string | null
          task_id?: string | null
          updated_at?: string
          work_package_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_time_entries_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_time_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_time_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_time_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_time_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_time_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_time_entries_hr_approved_by_employee_id_fkey"
            columns: ["hr_approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_time_entries_hr_approved_by_employee_id_fkey"
            columns: ["hr_approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_time_entries_hr_approved_by_employee_id_fkey"
            columns: ["hr_approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_time_entries_hr_approved_by_employee_id_fkey"
            columns: ["hr_approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_time_entries_hr_approved_by_employee_id_fkey"
            columns: ["hr_approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_time_entries_manager_approved_by_employee_id_fkey"
            columns: ["manager_approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_time_entries_manager_approved_by_employee_id_fkey"
            columns: ["manager_approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_time_entries_manager_approved_by_employee_id_fkey"
            columns: ["manager_approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_time_entries_manager_approved_by_employee_id_fkey"
            columns: ["manager_approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_time_entries_manager_approved_by_employee_id_fkey"
            columns: ["manager_approved_by_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_time_entries_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_time_entries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_time_entries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "project_time_entries_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "project_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_time_entries_work_package_id_fkey"
            columns: ["work_package_id"]
            isOneToOne: false
            referencedRelation: "project_work_packages"
            referencedColumns: ["id"]
          },
        ]
      }
      project_work_packages: {
        Row: {
          code: string
          created_at: string
          description: string | null
          end_date: string | null
          id: string
          name: string
          organization_id: string
          owner_employee_id: string | null
          parent_work_package_id: string | null
          planned_amount: number | null
          planned_hours: number
          project_id: string
          start_date: string | null
          status: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          end_date?: string | null
          id?: string
          name: string
          organization_id: string
          owner_employee_id?: string | null
          parent_work_package_id?: string | null
          planned_amount?: number | null
          planned_hours?: number
          project_id: string
          start_date?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          end_date?: string | null
          id?: string
          name?: string
          organization_id?: string
          owner_employee_id?: string | null
          parent_work_package_id?: string | null
          planned_amount?: number | null
          planned_hours?: number
          project_id?: string
          start_date?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_work_packages_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_work_packages_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_work_packages_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_work_packages_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_work_packages_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_work_packages_owner_employee_id_fkey"
            columns: ["owner_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_work_packages_parent_work_package_id_fkey"
            columns: ["parent_work_package_id"]
            isOneToOne: false
            referencedRelation: "project_work_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_work_packages_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_work_packages_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
        ]
      }
      projects: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          id: string
          name: string
          organization_id: string
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          name: string
          organization_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          name?: string
          organization_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      prospects: {
        Row: {
          "ca_estime_k€": number | null
          client_id: string | null
          commentaire: string | null
          commercial_id: string | null
          created_at: string | null
          date_cible: string | null
          id: string
          is_projet_genere: boolean | null
          opp_number: number
          organization_id: string | null
          probabilite_gain: number | null
          rex_commentaires: string | null
          rex_human_score: number | null
          rex_note_global: number | null
          rex_price_score: number | null
          rex_tech_score: number | null
          rex_timing_score: number | null
          source: string | null
          statut: string | null
          titre: string
        }
        Insert: {
          "ca_estime_k€"?: number | null
          client_id?: string | null
          commentaire?: string | null
          commercial_id?: string | null
          created_at?: string | null
          date_cible?: string | null
          id?: string
          is_projet_genere?: boolean | null
          opp_number?: number
          organization_id?: string | null
          probabilite_gain?: number | null
          rex_commentaires?: string | null
          rex_human_score?: number | null
          rex_note_global?: number | null
          rex_price_score?: number | null
          rex_tech_score?: number | null
          rex_timing_score?: number | null
          source?: string | null
          statut?: string | null
          titre: string
        }
        Update: {
          "ca_estime_k€"?: number | null
          client_id?: string | null
          commentaire?: string | null
          commercial_id?: string | null
          created_at?: string | null
          date_cible?: string | null
          id?: string
          is_projet_genere?: boolean | null
          opp_number?: number
          organization_id?: string | null
          probabilite_gain?: number | null
          rex_commentaires?: string | null
          rex_human_score?: number | null
          rex_note_global?: number | null
          rex_price_score?: number | null
          rex_tech_score?: number | null
          rex_timing_score?: number | null
          source?: string | null
          statut?: string | null
          titre?: string
        }
        Relationships: [
          {
            foreignKeyName: "prospects_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prospects_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          created_at: string
          created_by: string
          details: string | null
          id: string
          organization_id: string
          project_id: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          details?: string | null
          id?: string
          organization_id: string
          project_id: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          details?: string | null
          id?: string
          organization_id?: string
          project_id?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      hr_absence_request_overview: {
        Row: {
          absence_category: string | null
          absence_color: string | null
          absence_type_code: string | null
          absence_type_id: string | null
          absence_type_name: string | null
          absence_unit: string | null
          accrued_amount: number | null
          adjustment_amount: number | null
          annual_entitlement: number | null
          approved_at: string | null
          archived_at: string | null
          archived_by: string | null
          available_balance: number | null
          balance_id: string | null
          balance_period_end: string | null
          balance_period_start: string | null
          calculation_details: Json | null
          calendar_days: number | null
          cancelled_at: string | null
          carried_over_amount: number | null
          consumed_amount: number | null
          contract_type_id: string | null
          contract_type_name: string | null
          created_at: string | null
          created_by: string | null
          department_id: string | null
          department_name: string | null
          document_name: string | null
          document_url: string | null
          employee_comment: string | null
          employee_id: string | null
          employee_name: string | null
          employee_number: string | null
          end_date: string | null
          end_period: string | null
          first_name: string | null
          holiday_calendar_id: string | null
          holiday_calendar_name: string | null
          holiday_country_code: string | null
          holiday_days: number | null
          holiday_region_code: string | null
          hr_comment: string | null
          hr_review_is_blocking: boolean | null
          hr_reviewed_at: string | null
          hr_reviewed_by: string | null
          id: string | null
          is_archived: boolean | null
          is_paid: boolean | null
          last_name: string | null
          manager_comment: string | null
          manager_employee_id: string | null
          manager_name: string | null
          manager_reviewed_at: string | null
          manager_reviewed_by: string | null
          non_working_days: number | null
          opening_balance: number | null
          organization_id: string | null
          pending_amount: number | null
          photo_url: string | null
          professional_email: string | null
          reason: string | null
          reduces_capacity: boolean | null
          rejected_at: string | null
          requested_amount: number | null
          requires_document: boolean | null
          requires_hr_review: boolean | null
          requires_manager_approval: boolean | null
          site_country_code: string | null
          site_id: string | null
          site_name: string | null
          start_date: string | null
          start_period: string | null
          status: string | null
          submitted_at: string | null
          updated_at: string | null
          updated_by: string | null
          work_schedule_id: string | null
          work_schedule_name: string | null
          working_days: number | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_absence_requests_absence_type_id_fkey"
            columns: ["absence_type_id"]
            isOneToOne: false
            referencedRelation: "hr_absence_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_requests_balance_id_fkey"
            columns: ["balance_id"]
            isOneToOne: false
            referencedRelation: "hr_absence_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_requests_contract_type_id_fkey"
            columns: ["contract_type_id"]
            isOneToOne: false
            referencedRelation: "hr_contract_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_requests_contract_type_id_fkey"
            columns: ["contract_type_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["contract_type_id"]
          },
          {
            foreignKeyName: "hr_absence_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "hr_absence_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_absence_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_absence_requests_holiday_calendar_id_fkey"
            columns: ["holiday_calendar_id"]
            isOneToOne: false
            referencedRelation: "hr_holiday_calendars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_requests_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_requests_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "hr_absence_requests_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_requests_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_absence_requests_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_absence_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_absence_requests_work_schedule_id_fkey"
            columns: ["work_schedule_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["work_schedule_id"]
          },
          {
            foreignKeyName: "hr_absence_requests_work_schedule_id_fkey"
            columns: ["work_schedule_id"]
            isOneToOne: false
            referencedRelation: "hr_work_schedules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employees_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "hr_departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employees_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["department_id"]
          },
          {
            foreignKeyName: "hr_employees_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["site_id"]
          },
          {
            foreignKeyName: "hr_employees_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "hr_sites"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_employee_audit_history: {
        Row: {
          action: string | null
          changed_fields: string[] | null
          employee_id: string | null
          entity_id: string | null
          entity_type: string | null
          id: string | null
          new_values: Json | null
          old_values: Json | null
          organization_id: string | null
          performed_at: string | null
          performed_by: string | null
          performed_by_name: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_audit_logs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_audit_logs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "hr_audit_logs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_audit_logs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_audit_logs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "hr_audit_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_employee_overview: {
        Row: {
          activity_rate: number | null
          annual_gross_salary: number | null
          annual_working_days: number | null
          arrival_date: string | null
          compensation_mode: string | null
          contract_employment_status: string | null
          contract_end_date: string | null
          contract_start_date: string | null
          contract_status: string | null
          contract_type_code: string | null
          contract_type_id: string | null
          contract_type_name: string | null
          created_at: string | null
          daily_working_hours: number | null
          department_code: string | null
          department_free_text: string | null
          department_id: string | null
          department_name: string | null
          departure_date: string | null
          employee_number: string | null
          employer_charge_rate: number | null
          employment_status: string | null
          experience_years: number | null
          external_daily_rate: number | null
          external_hourly_rate: number | null
          external_overhead_rate: number | null
          first_name: string | null
          full_name: string | null
          function_code: string | null
          function_free_text: string | null
          function_id: string | null
          function_name: string | null
          gross_hourly_rate: number | null
          id: string | null
          is_active: boolean | null
          job_code: string | null
          job_free_text: string | null
          job_id: string | null
          job_name: string | null
          last_name: string | null
          loaded_daily_cost: number | null
          loaded_hourly_cost: number | null
          manager_id: string | null
          manager_name: string | null
          monthly_gross_salary: number | null
          organization_id: string | null
          photo_url: string | null
          preferred_name: string | null
          primary_contract_id: string | null
          probation_end_date: string | null
          probation_start_date: string | null
          professional_email: string | null
          professional_phone: string | null
          profile_visibility: string | null
          site_code: string | null
          site_free_text: string | null
          site_id: string | null
          site_name: string | null
          title: string | null
          updated_at: string | null
          user_id: string | null
          weekly_hours: number | null
          weekly_pattern: Json | null
          weekly_work_pattern: Json | null
          work_schedule_code: string | null
          work_schedule_id: string | null
          work_schedule_name: string | null
          working_time_type: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_employees_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      project_financial_metrics: {
        Row: {
          forecast_production_amount: number | null
          forecast_cost_amount: number | null
          forecast_invoice_amount: number | null
          ac: number | null
          bac: number | null
          billing_authorization_amount: number | null
          collected_amount: number | null
          comment: string | null
          cost_variance: number | null
          cpi: number | null
          delivery_note_amount: number | null
          estimate_at_completion: number | null
          estimate_to_complete: number | null
          ev: number | null
          expense_amount: number | null
          fae: number | null
          invoiced_amount: number | null
          margin_rate: number | null
          organization_id: string | null
          outstanding_amount: number | null
          pca: number | null
          period_end: string | null
          period_start: string | null
          production_amount: number | null
          project_code: string | null
          project_id: string | null
          project_margin: number | null
          project_name: string | null
          purchase_amount: number | null
          pv: number | null
          reporting_reliability_percent: number | null
          schedule_variance: number | null
          spi: number | null
          target_margin_rate: number | null
          tcpi: number | null
          variance_at_completion: number | null
        }
        Relationships: [
          {
            foreignKeyName: "project_financial_periods_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_financial_periods_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_financial_periods_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
        ]
      }
      project_financial_performance: {
        Row: {
          ac: number | null
          bac: number | null
          billing_authorization_amount: number | null
          collected_amount: number | null
          comment: string | null
          cost_variance: number | null
          cpi: number | null
          delivery_note_amount: number | null
          estimate_at_completion: number | null
          estimate_to_complete: number | null
          ev: number | null
          expense_amount: number | null
          fae: number | null
          invoiced_amount: number | null
          margin_rate: number | null
          organization_id: string | null
          outstanding_amount: number | null
          pca: number | null
          period_end: string | null
          period_start: string | null
          production_amount: number | null
          project_code: string | null
          project_id: string | null
          project_margin: number | null
          project_name: string | null
          purchase_amount: number | null
          pv: number | null
          reporting_reliability_percent: number | null
          schedule_variance: number | null
          spi: number | null
          target_margin_rate: number | null
          tcpi: number | null
          variance_at_completion: number | null
        }
        Relationships: [
          {
            foreignKeyName: "project_financial_periods_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_financial_periods_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_financial_periods_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
        ]
      }
      project_staffing_employee_overview: {
        Row: {
          assigned_hours: number | null
          assigned_project_count: number | null
          assignment_count: number | null
          average_allocation_percent: number | null
          department_name: string | null
          employee_id: string | null
          employee_number: string | null
          employment_status: string | null
          full_name: string | null
          function_name: string | null
          is_active: boolean | null
          job_name: string | null
          loaded_daily_cost: number | null
          loaded_hourly_cost: number | null
          manager_name: string | null
          organization_id: string | null
          site_name: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_employees_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      project_staffing_project_overview: {
        Row: {
          assigned_hours: number | null
          assignment_count: number | null
          end_date: string | null
          organization_id: string | null
          priority: string | null
          project_code: string | null
          project_id: string | null
          project_manager_employee_id: string | null
          project_name: string | null
          project_status: string | null
          remaining_to_staff_hours: number | null
          requested_hours: number | null
          staffing_coverage_rate: number | null
          staffing_need_count: number | null
          start_date: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_projects_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_projects_project_manager_employee_id_fkey"
            columns: ["project_manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_projects_project_manager_employee_id_fkey"
            columns: ["project_manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employee_overview"
            referencedColumns: ["manager_id"]
          },
          {
            foreignKeyName: "project_projects_project_manager_employee_id_fkey"
            columns: ["project_manager_employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_projects_project_manager_employee_id_fkey"
            columns: ["project_manager_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_employee_overview"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "project_projects_project_manager_employee_id_fkey"
            columns: ["project_manager_employee_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_skill_match_overview"
            referencedColumns: ["employee_id"]
          },
        ]
      }
      project_staffing_skill_match_overview: {
        Row: {
          department_name: string | null
          employee_id: string | null
          employee_number: string | null
          end_date: string | null
          full_name: string | null
          function_name: string | null
          job_name: string | null
          loaded_daily_cost: number | null
          loaded_hourly_cost: number | null
          matched_skill_count: number | null
          organization_id: string | null
          project_id: string | null
          requested_hours: number | null
          required_skill_count: number | null
          skill_match_rate: number | null
          staffing_need_id: string | null
          staffing_need_title: string | null
          start_date: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_staffing_needs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_needs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_staffing_needs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_staffing_project_overview"
            referencedColumns: ["project_id"]
          },
        ]
      }
    }
    Functions: {
      p6one_hr_skill_matrix_write_access: {
        Args: { p_organization_id: string; p_employee_ids: string[] }
        Returns: string[]
      }
      p6one_hr_skill_matrix_save_targets: {
        Args: { p_organization_id: string; p_edits: Json }
        Returns: string[]
      }
      p6_organization_nc_create: {
        Args: {p_tenant: string; p_id: string; p_title: string; p_description: string; p_severity: string}
        Returns: Json
      }
      manage_platform_plan: {
        Args: {
          p_plan_id: string | null
          p_code: string
          p_name: string
          p_description: string | null
          p_status: string
          p_currency: string
          p_price_monthly: number | null
          p_price_annual: number | null
          p_included_seats: number
          p_trial_days: number
          p_entitlements: Json
          p_quotas: Json
          p_featured: boolean
          p_display_order: number
          p_reason: string
        }
        Returns: Json
      }
      assign_platform_subscription: {
        Args: {
          p_organization_id: string
          p_plan_version_id: string
          p_billing_cycle: string
          p_status: string
          p_starts_at: string | null
          p_renews_at: string | null
          p_ends_at: string | null
          p_reason: string
        }
        Returns: Json
      }
      list_my_applicable_retention_policies: {
        Args: never
        Returns: {
          action_after_expiry: string
          data_category: string
          legal_basis: string
          retention_months: number
          scope_label: string
          status: string
        }[]
      }
      submit_account_privacy_request: {
        Args: {
          p_organization_id: string
          p_request_type: string
          p_reason: string
        }
        Returns: Json
      }
      get_platform_admin_control_plane: {
        Args: never
        Returns: Json
      }
      get_account_subscription_summary: {
        Args: { p_organization_id: string }
        Returns: Json
      }
      operate_platform_access_grant: {
        Args: {
          p_grant_id: string
          p_operation: string
          p_reason: string
          p_access_level?: string | null
          p_submodule_keys?: string[] | null
          p_action_keys?: string[] | null
          p_can_export?: boolean | null
          p_can_share?: boolean | null
          p_starts_at?: string | null
          p_ends_at?: string | null
          p_clear_ends_at?: boolean
        }
        Returns: Json
      }
      approve_hr_absence_request_hr:
        | {
            Args: {
              action_comment?: string
              actor_employee_id?: string
              actor_user_id?: string
              target_request_id: string
            }
            Returns: undefined
          }
        | {
            Args: { approval_comment?: string; target_request_id: string }
            Returns: undefined
          }
      approve_hr_absence_request_hr_v2: {
        Args: { action_comment?: string; target_request_id: string }
        Returns: string
      }
      approve_hr_absence_request_manager:
        | {
            Args: {
              action_comment?: string
              actor_employee_id?: string
              actor_user_id?: string
              target_request_id: string
            }
            Returns: undefined
          }
        | {
            Args: { approval_comment?: string; target_request_id: string }
            Returns: undefined
          }
      approve_hr_absence_request_manager_v2: {
        Args: { action_comment?: string; target_request_id: string }
        Returns: string
      }
      archive_hr_absence_request: {
        Args: { archive_comment?: string; target_request_id: string }
        Returns: undefined
      }
      archive_hr_absence_request_v2: {
        Args: { action_comment?: string; target_request_id: string }
        Returns: string
      }
      auto_archive_completed_hr_absence_requests: {
        Args: never
        Returns: number
      }
      calculate_hr_absence_amount: {
        Args: {
          target_employee_id: string
          target_end_date: string
          target_end_period?: string
          target_start_date: string
          target_start_period?: string
        }
        Returns: {
          calculation_details: Json
          calendar_days: number
          contract_type_id: string
          holiday_calendar_id: string
          holiday_days: number
          non_working_days: number
          requested_amount: number
          work_schedule_id: string
          working_days: number
        }[]
      }
      create_hr_employee_with_contract: {
        Args: {
          contract_activity_rate?: number
          contract_annual_gross_salary?: number
          contract_annual_working_days?: number
          contract_comments?: string
          contract_compensation_mode?: string
          contract_daily_working_hours?: number
          contract_employer_charge_profile_id?: string
          contract_employer_charge_rate?: number
          contract_employment_status?: string
          contract_end_date?: string
          contract_external_daily_rate?: number
          contract_external_hourly_rate?: number
          contract_external_overhead_rate?: number
          contract_notice_duration_months?: number
          contract_probation_duration_months?: number
          contract_probation_end_date?: string
          contract_probation_renewable?: boolean
          contract_probation_start_date?: string
          contract_start_date?: string
          contract_status?: string
          contract_type_id_value?: string
          contract_weekly_hours?: number
          contract_working_time_type?: string
          employee_address_line_1?: string
          employee_address_line_2?: string
          employee_arrival_date?: string
          employee_birth_city?: string
          employee_birth_country_code?: string
          employee_birth_date?: string
          employee_city?: string
          employee_comments?: string
          employee_country_code?: string
          employee_department_id?: string
          employee_employment_status?: string
          employee_experience_years?: number
          employee_first_name: string
          employee_function_id?: string
          employee_job_id?: string
          employee_last_name: string
          employee_manager_id?: string
          employee_personal_email?: string
          employee_personal_phone?: string
          employee_postal_code?: string
          employee_preferred_name?: string
          employee_professional_email?: string
          employee_professional_phone?: string
          employee_region?: string
          employee_site_id?: string
          employee_title?: string
          target_organization_id: string
          work_schedule_id_value?: string
        }
        Returns: {
          contract_id: string
          employee_id: string
          employee_number: string
        }[]
      }
      current_hr_employee_id: {
        Args: { target_organization_id: string }
        Returns: string
      }
      current_organization_role: {
        Args: { target_organization_id: string }
        Returns: string
      }
      ensure_default_absence_balances_2026_2027: {
        Args: { target_organization_id: string }
        Returns: number
      }
      ensure_hr_absence_balance: {
        Args: { target_request_id: string }
        Returns: string
      }
      generate_hr_employee_number: {
        Args: { target_organization_id: string }
        Returns: string
      }
      get_french_easter_date: { Args: { target_year: number }; Returns: string }
      get_hr_absence_day_amount: {
        Args: {
          target_date: string
          target_end_date: string
          target_end_period: string
          target_start_date: string
          target_start_period: string
        }
        Returns: number
      }
      get_hr_absence_entitlement_rule: {
        Args: {
          target_absence_type_id: string
          target_contract_type_id: string
          target_organization_id: string
        }
        Returns: {
          absence_type_id: string
          accrual_frequency: string
          accrual_start_month: number
          annual_entitlement: number
          carryover_allowed: boolean
          contract_type_id: string | null
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          maximum_carryover: number | null
          notes: string | null
          organization_id: string
          prorata_on_arrival: boolean
          prorata_on_departure: boolean
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "hr_absence_entitlement_rules"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      get_hr_employee_active_contract: {
        Args: { reference_date?: string; target_employee_id: string }
        Returns: {
          contract_id: string
          contract_type_id: string
          work_schedule_id: string
        }[]
      }
      get_hr_employee_holiday_calendar: {
        Args: { target_employee_id: string }
        Returns: string
      }
      has_organization_role: {
        Args: { allowed_roles: string[]; target_organization_id: string }
        Returns: boolean
      }
      has_platform_access: {
        Args: {
          target_action: string
          target_module: string
          target_organization_id: string
          target_submodule: string
        }
        Returns: boolean
      }
      hr_absence_request_has_column: {
        Args: { column_name: string }
        Returns: boolean
      }
      hr_table_has_column: {
        Args: { target_column: string; target_table: string }
        Returns: boolean
      }
      is_french_public_holiday: {
        Args: { target_date: string }
        Returns: boolean
      }
      is_hr_absence_non_working_day: {
        Args: { target_date: string }
        Returns: boolean
      }
      is_hr_capacity_working_day: {
        Args: { target_date: string }
        Returns: boolean
      }
      is_organization_member: {
        Args: { target_organization_id: string }
        Returns: boolean
      }
      is_platform_superadmin: { Args: never; Returns: boolean }
      jsonb_changed_fields: {
        Args: { new_values: Json; old_values: Json }
        Returns: string[]
      }
      next_project_code: {
        Args: {
          code_prefix?: string
          target_organization_id: string
          target_year?: number
        }
        Returns: string
      }
      recalculate_existing_hr_absence_requests_v4: {
        Args: never
        Returns: number
      }
      recalculate_existing_hr_absence_requests_v5: {
        Args: never
        Returns: number
      }
      recalculate_expense_report_totals: {
        Args: { target_report_id: string }
        Returns: undefined
      }
      recalculate_hr_absence_balance: {
        Args: { target_balance_id: string }
        Returns: undefined
      }
      recalculate_hr_absence_balances_v5_8: {
        Args: { target_organization_id?: string }
        Returns: undefined
      }
      recalculate_hr_absence_balances_v5_9: {
        Args: { target_organization_id?: string }
        Returns: undefined
      }
      recalculate_project_physical_progress: {
        Args: { target_project_id: string }
        Returns: number
      }
      refresh_project_audit_score: {
        Args: { target_audit_id: string }
        Returns: undefined
      }
      reject_hr_absence_request:
        | {
            Args: {
              action_comment?: string
              actor_employee_id?: string
              actor_user_id?: string
              target_request_id: string
            }
            Returns: undefined
          }
        | {
            Args: { rejection_comment?: string; target_request_id: string }
            Returns: undefined
          }
      reject_hr_absence_request_v2: {
        Args: { action_comment: string; target_request_id: string }
        Returns: string
      }
      seed_default_hr_architecture: {
        Args: { target_organization_id: string }
        Returns: undefined
      }
      seed_default_hr_charge_profiles: {
        Args: { target_organization_id: string }
        Returns: undefined
      }
      set_hr_absence_request_archived: {
        Args: { archived: boolean; target_request_id: string }
        Returns: undefined
      }
      set_hr_employee_archived: {
        Args: { archived: boolean; target_employee_id: string }
        Returns: {
          employee_id: string
          employment_status: string
          is_active: boolean
        }[]
      }
      transition_hr_absence_request_v2: {
        Args: {
          action_comment?: string
          target_action: string
          target_request_id: string
        }
        Returns: string
      }
      update_hr_absence_request_status_dynamic: {
        Args: {
          action_comment?: string
          actor_user_id?: string
          next_status: string
          target_request_id: string
        }
        Returns: {
          final_status: string
          organization_id: string
          previous_status: string
        }[]
      }
      update_hr_absence_request_status_dynamic_v6: {
        Args: {
          action_comment?: string
          actor_user_id?: string
          next_status: string
          target_request_id: string
        }
        Returns: {
          final_status: string
          organization_id: string
          previous_status: string
        }[]
      }
      update_hr_employee_with_contract: {
        Args: { changes: Json; target_employee_id: string }
        Returns: {
          contract_id: string
          employee_id: string
          employee_number: string
        }[]
      }
    }
    Enums: {
      user_role: "Super Admin" | "Admin" | "Manager" | "User"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      user_role: ["Super Admin", "Admin", "Manager", "User"],
    },
  },
} as const
