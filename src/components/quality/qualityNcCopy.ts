import { qualityReferenceLabel } from '../../lib/business/taxonomies.ts';

const enReferences={
 action_status:{draft:'Draft',open:'Open',todo:'To do',planned:'Planned',active:'Active',in_progress:'In progress',pending:'Pending',on_hold:'On hold',blocked:'Blocked',review:'Under review',done:'Completed',completed:'Completed',closed:'Closed',cancelled:'Cancelled',archived:'Archived'},
 action_priority:{low:'Low',normal:'Normal',medium:'Normal',high:'High',critical:'Critical'},
 action_origin:{risk:'Risk',nonconformity:'Nonconformity',non_conformity:'Nonconformity',audit:'Audit',audit_response:'Audit question',gate:'Gate',review:'Review',requirement:'Requirement',project:'Project',avv:'Presales',capa:'CAPA',finance:'Finance',customer:'Customer',quality:'Quality',management:'Management',generic:'Generic',manual:'Manual action'},
 action_type:{preventive:'Prevention',probability_reduction:'Probability reduction',impact_reduction:'Impact reduction',transfer:'Transfer',contingency:'Contingency',monitoring:'Monitoring',opportunity_exploitation:'Opportunity exploitation',containment:'Containment',corrective:'Permanent correction',recurrence_prevention:'Recurrence prevention',other:'Other'},
 nc_status:{open:'Open',in_progress:'In treatment',pending:'Pending',review:'Under verification',completed:'Treated',closed:'Closed',cancelled:'Cancelled'},
 nc_severity:{observation:'Observation',minor:'Minor',major:'Major',critical:'Critical'},
 effectiveness:{pending:'To verify',effective:'Effective',ineffective:'Ineffective',not_applicable:'Not applicable',compliant:'Declared conformity, effectiveness unverified',partially_compliant:'Partial conformity, effectiveness unverified',non_compliant:'Nonconforming'},
};

export function qualityNcLabel(reference:keyof typeof enReferences,value:unknown,english:boolean) {
 if(reference==='effectiveness'&&value==='partially_effective')return english?'Partially effective':'Partiellement efficace';
 if(!english)return qualityReferenceLabel(reference,value);
 if(value==null||value==='')return 'Not provided';
 const key=String(value);
 const values:Record<string,string>=enReferences[reference];
 return Object.hasOwn(values,key)?values[key]:'Unclassified legacy value';
}

export const qualityNcCopy=(english:boolean)=>english?{
 scope:'Quality scope',project:'Project',projectNumber:'Project no.',projectName:'Project name',registerDetails:'Visible nonconformity register',statusDetails:'Recorded treatment statuses',ownerUnavailable:'Owner unavailable',empty:'No nonconformities in scope',edit:'Edit nonconformity',archive:'Archive nonconformity',allProjects:'All projects',allStatuses:'All statuses',inScope:'Nonconformities in scope',treated:'Closed / treated',overdue:'Overdue',critical:'Critical',retry:'Retry',unavailable:'Nonconformities unavailable',
 charts:{count:'Count',severity:'Nonconformities by severity',severityDetail:'Impact of recorded issues on operations and customers.',status:'Nonconformities by status',statusDetail:'Progress from detection to verified closure.',effectiveness:'Effectiveness of corrective actions',effectivenessDetail:'Effectiveness checks recorded after correction.',trend:'Trends in volume and severity',trendDetail:'Monthly trend for tracked nonconformities and critical issues.'},
 title:'Nonconformities',description:'Review nonconformities, root causes, CAPA and effectiveness checks.',create:'Create a nonconformity',
 actions:'Linked CAPA',openAction:'Open linked action',source:'Source record',reference:'Reference',object:'Title',owner:'Owner',status:'Status',priority:'Priority',due:'Due date',origin:'Origin',missing:'Not provided',unassigned:'Unassigned',
}: {
 scope:'Périmètre Qualité',project:'Projet',projectNumber:'N° projet',projectName:'Intitulé projet',registerDetails:'Registre des non-conformités visibles',statusDetails:'Statuts de traitement constatés',ownerUnavailable:'Responsable indisponible',empty:'Aucune non-conformité dans le périmètre',edit:'Modifier la non-conformité',archive:'Archiver la non-conformité',allProjects:'Tous les projets',allStatuses:'Tous les statuts',inScope:'Non-conformités du périmètre',treated:'Clôturées / traitées',overdue:'Échéances dépassées',critical:'Critiques',retry:'Réessayer',unavailable:'Non-conformités indisponibles',
 charts:{count:'Nombre',severity:'Non-conformités par gravité',severityDetail:'Priorisation des écarts selon leur conséquence métier et client.',status:'Non-conformités par statut',statusDetail:'Progression de la détection jusqu’à la clôture vérifiée.',effectiveness:'Efficacité des actions NC',effectivenessDetail:'Résultat du contrôle d’efficacité après correction.',trend:'Évolution du volume et des criticités',trendDetail:'Tendance mensuelle des non-conformités suivies et des points critiques.'},
 title:'Non-conformités',description:'Consultez les écarts, causes racines, CAPA et contrôles d’efficacité.',create:'Créer une non-conformité',
 actions:'CAPA liées',openAction:'Ouvrir l’action liée',source:'Objet source',reference:'Référence',object:'Intitulé',owner:'Responsable',status:'Statut',priority:'Priorité',due:'Échéance',origin:'Origine',missing:'Non renseigné',unassigned:'Non affecté',
};
