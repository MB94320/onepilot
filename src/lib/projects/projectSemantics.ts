export type ProjectSemanticTone = "sky" | "amber" | "emerald" | "rose" | "slate";

export type ProjectSemantic = Readonly<{
  label: string;
  tone: ProjectSemanticTone;
  className: string;
}>;

const toneClasses: Record<ProjectSemanticTone, string> = {
  sky: "bg-sky-100 text-sky-800 dark:bg-sky-950/55 dark:text-sky-300",
  amber: "bg-amber-100 text-amber-800 dark:bg-amber-950/55 dark:text-amber-300",
  emerald: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/55 dark:text-emerald-300",
  rose: "bg-rose-100 text-rose-800 dark:bg-rose-950/55 dark:text-rose-300",
  slate: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

const statusDefinitions: Record<string, Omit<ProjectSemantic, "className">> = {
  delivered: { label: "Livré", tone: "emerald" },
  accepted: { label: "Accepté", tone: "emerald" },
  late: { label: "En retard", tone: "rose" },
  mitigating: { label: "En traitement", tone: "amber" },
  draft: { label: "Brouillon", tone: "slate" },
  planned: { label: "Planifié", tone: "sky" },
  open: { label: "Ouvert", tone: "sky" },
  todo: { label: "Ouvert", tone: "sky" },
  active: { label: "Actif", tone: "emerald" },
  actif: { label: "Actif", tone: "emerald" },
  compte_actif: { label: "Compte actif", tone: "emerald" },
  mfa_active: { label: "MFA activé", tone: "emerald" },
  allow: { label: "Autorisé", tone: "emerald" },
  success: { label: "Réussi", tone: "emerald" },
  in_progress: { label: "En cours", tone: "amber" },
  pending: { label: "En attente", tone: "amber" },
  en_attente: { label: "En attente", tone: "amber" },
  invitation_en_attente: { label: "Invitation en attente", tone: "amber" },
  review: { label: "En revue", tone: "amber" },
  on_hold: { label: "En pause", tone: "amber" },
  completed: { label: "Terminé", tone: "emerald" },
  done: { label: "Terminé", tone: "emerald" },
  closed: { label: "Clos", tone: "slate" },
  won: {label:'Gagnée',tone:'emerald'},
  lost: {label:'Perdue',tone:'rose'},
  abandoned: {label:'Abandonnée',tone:'slate'},
  approved: { label: "Validé", tone: "emerald" },
  validated: { label: "Validé", tone: "emerald" },
  blocked: { label: "Bloqué", tone: "rose" },
  suspended: { label: "Suspendu", tone: "rose" },
  suspendu: { label: "Suspendu", tone: "rose" },
  compte_suspendu: { label: "Compte suspendu", tone: "rose" },
  revoked: { label: "Révoqué", tone: "rose" },
  revoque: { label: "Révoqué", tone: "rose" },
  deny: { label: "Refusé", tone: "rose" },
  conflict: { label: "Conflit", tone: "rose" },
  conflit: { label: "Conflit", tone: "rose" },
  conflit_d_identite: { label: "Conflit d’identité", tone: "rose" },
  identity_conflict: { label: "Conflit d’identité", tone: "rose" },
  identity_ambiguous: { label: "Identité ambiguë", tone: "amber" },
  correspondance_d_identite_ambigue: { label: "Identité ambiguë", tone: "amber" },
  critical: { label: "Critique", tone: "rose" },
  red: { label: "Critique", tone: "rose" },
  archived: { label: "Archivé", tone: "slate" },
  inactive: { label: "Inactif", tone: "slate" },
  inactif: { label: "Inactif", tone: "slate" },
  unknown: { label: "Inconnu", tone: "slate" },
  unassessed: { label: "Non évalué", tone: "slate" },
  compliant: {label:'Conforme',tone:'emerald'},
  partially_compliant: {label:'Partiellement conforme',tone:'amber'},
  non_compliant: {label:'Non conforme',tone:'rose'},
  mfa_inconnu: { label: "MFA inconnu", tone: "slate" },
  mfa_desactive: { label: "MFA désactivé", tone: "amber" },
  resource_without_account: { label: "Ressource sans compte", tone: "sky" },
  ressource_sans_compte: { label: "Ressource sans compte", tone: "sky" },
  invited: { label: "Invité", tone: "sky" },
  invite: { label: "Invité", tone: "sky" },
  cancelled: { label: "Annulé", tone: "slate" },
  green: { label: "Maîtrisé", tone: "emerald" },
  amber: { label: "À surveiller", tone: "amber" },
};

const priorityDefinitions: Record<string, Omit<ProjectSemantic, "className">> = {
  low: { label: "Faible", tone: "sky" },
  faible: { label: "Faible", tone: "sky" },
  normal: { label: "Moyenne", tone: "amber" },
  medium: { label: "Moyenne", tone: "amber" },
  moyenne: { label: "Moyenne", tone: "amber" },
  high: { label: "Haute", tone: "rose" },
  haute: { label: "Haute", tone: "rose" },
  critical: { label: "Critique", tone: "rose" },
  critique: { label: "Critique", tone: "rose" },
};

function semantic(value: string | null | undefined, definitions: Record<string, Omit<ProjectSemantic, "className">>, fallback: string): ProjectSemantic {
  const key = String(value || "").trim().toLocaleLowerCase("fr").replaceAll(" ", "_");
  const definition = Object.hasOwn(definitions,key) ? definitions[key] : { label: value ? 'Valeur historique à requalifier' : fallback, tone: "slate" as const };
  return { ...definition, className: toneClasses[definition.tone] };
}

export function projectStatusSemantic(value?: string | null) {
  return semantic(value, statusDefinitions, "Non renseigné");
}

export function projectPrioritySemantic(value?: string | null) {
  return semantic(value, priorityDefinitions, "Non renseignée");
}

/** Shared UI labels only; stored enum values and workflow transitions are unchanged. */
export function projectValueLabel(value: unknown) {
  const key = String(value ?? "").trim().toLowerCase();
  const labels: Readonly<Record<string, string>> = {
    milestone: "Jalon", document: "Document", report: "Rapport", audit: "Audit", risk: "Risque", quality: "Qualité", project: "Projet",
    create: "Création", insert: "Création", update: "Modification", archive: "Archivage", delete: "Suppression",
    project_projects: "Projet", project_tasks: "Tâche", project_actions: "Action", project_deliverables: "Livrable", project_risks: "Risque",
    project_nonconformities: "Non-conformité", project_financial_periods: "Période financière", project_milestones: "Jalon",
    project_audits:"Audit",project_audit_responses:"Réponse d’audit",project_work_packages:"Lot WBS",project_task_assignments:"Affectation",
    major: "Majeure", minor: "Mineure", required: "Obligatoire", important: "Importante", nice_to_have: "Souhaitable",
    threat:"Menace",opportunity:"Opportunité",delivery:"Livraison",technical:"Technique",planning:"Planning",resources:"Ressources",skills:"Compétences",commercial:"Commercial",contractual:"Contractuel",financial:"Financier",supplier:"Fournisseur",customer:"Client",security:"Sécurité",organization:"Organisation",other:"Autre",mitigate:"Réduire / Atténuer",avoid:"Éviter",transfer:"Transférer",share:"Partager",accept:"Accepter",exploit:"Exploiter",enhance:"Améliorer",monitoring:"Sous surveillance",declared:"Déclarée",effective:"Efficace",ineffective:"Inefficace",
  };
  return labels[key] ?? statusDefinitions[key]?.label ?? priorityDefinitions[key]?.label ?? String(value || "Non renseigné");
}


type ProjectCommercialProvenance = {opportunity_id?:unknown;source_type?:unknown;source_id?:unknown};
const canonicalId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** An opportunity reference may be readable without a confirmed canonical link. */
export function projectOpportunityId(project:ProjectCommercialProvenance) {
 const {opportunity_id:id,source_type:sourceType,source_id:sourceId}=project;
 if(typeof id!=="string"||!canonicalId.test(id))return null;
 if(sourceType!=null&&sourceType!=="opportunity")return null;
 if(sourceId!=null&&(typeof sourceId!=="string"||sourceId.toLowerCase()!==id.toLowerCase()))return null;
 return id.toLowerCase();
}

/** The handover records the selected order, even when several documents share the opportunity. */
export function projectHandoverOrderId(project:ProjectCommercialProvenance & {source_snapshot?:unknown}) {
 const opportunityId = projectOpportunityId(project);
 const snapshot = project.source_snapshot;
 if(!opportunityId||!snapshot||typeof snapshot!=="object"||!("opportunity_id" in snapshot)||!("handover" in snapshot))return null;
 if(typeof snapshot.opportunity_id!=="string"||snapshot.opportunity_id.toLowerCase()!==opportunityId)return null;
 const handover = snapshot.handover;
 const id = handover&&typeof handover==="object"&&"order_id" in handover?handover.order_id:null;
 return typeof id==="string"&&canonicalId.test(id)?id.toLowerCase():null;
}

export function projectOpportunityLabel(project:{
 opportunity_number?: unknown;
 source_avv_reference?: unknown;
 opportunity_id?: unknown;
 source_reference?: unknown;
 source_type?: unknown;
 project_origin?: unknown;
}) {
 const text = (value:unknown) => typeof value === "string" ? value.trim() : "";
 const source = text(project.source_type).toLowerCase();
 const origin = text(project.project_origin).toUpperCase();
 const reference = text(project.opportunity_number) || text(project.source_avv_reference)
  || (source === "opportunity" ? text(project.source_reference) : "");
 if (reference) return reference;
 if (text(project.opportunity_id) || source === "opportunity" || origin === "COMMERCIAL") return "Référence d’opportunité non disponible";
 if (source === "manual" || origin === "INTERNAL") return "Création autonome";
 return "Origine non renseignée";
}
