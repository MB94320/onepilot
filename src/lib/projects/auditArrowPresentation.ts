import {auditAssessmentLabels,auditDecisionLabel,type AuditAssessmentState} from './auditAssessment.ts';
import {auditArrowReference} from '../p6-ui/auditArrowGeometry.ts';

export const auditReferenceScores=Object.fromEntries(auditArrowReference.map(segment=>[segment.key,null]));

const frenchLabels:Record<string,string>={
 'AVV-OPP':'Revue Opportunité','AVV-REP':'Pilotage Réponse','AVV-CTR':'Revue Contrat','AVV-PRO':'Revue Proposition',
 A:'Exigences',B:'Risques',C:'Planning',D:'KPI',E:'Réunions',F:'Vérif. & Validation',G:'Capitalisation',H:'Configuration',I:'Documents',J:'Sécurité Pers.',K:'Sécurité Données',L:'Ressources',M:'Sous-traitance',N:'X-Shore',O:'Transnat.',P:'NC',Q:'Insatisfactions',R:'PMP',
};
const englishLabels:Record<string,string>={
 'AVV-OPP':'Opportunity review','AVV-REP':'Response planning','AVV-CTR':'Contract review','AVV-PRO':'Proposal review',
 A:'Requirements',B:'Risks',C:'Schedule',D:'KPI',E:'Meetings',F:'Verification & validation',G:'Lessons learned',H:'Configuration',I:'Documents',J:'Personnel security',K:'Data security',L:'Resources',M:'Subcontracting',N:'X-Shore',O:'Transnational work',P:'NC',Q:'Customer complaints',R:'PMP',
};
const states={
 fr:{not_assessed:'Non évalué',incomplete:'Incomplet',non_applicable:'NA',invalid:'Référentiel invalide',blocked:'Bloqué',conform:'Conforme',partial:'Partiellement conforme',nonconform:'Non conforme',unavailable:'Indisponible'},
 en:{not_assessed:'Not assessed',incomplete:'Incomplete',non_applicable:'N/A',invalid:'Invalid reference',blocked:'Blocked',conform:'Compliant',partial:'Partially compliant',nonconform:'Non-compliant',unavailable:'Unavailable'},
} satisfies Record<string,Record<AuditAssessmentState|'unavailable',string>>;

export function auditArrowThemeLabel(key:string,locale:'fr'|'en',capturedLabel?:string,expanded=false){
 const known=(locale==='en'?englishLabels:frenchLabels)[key];
 const fallback=locale==='en'?'Theme':'Thème';
 return (expanded?capturedLabel||known:known||capturedLabel)||fallback;
}

export function auditArrowStateLabel(state:AuditAssessmentState|'unavailable',locale:'fr'|'en',historical=false){
 if(historical)return locale==='en'?'Historical result was not captured':'Résultat historique non capturé';
 return states[locale][state];
}

/** Keep captured French wording, and translate governed states for EN surfaces. */
export function auditProjectionStateLabel(metrics:{state:AuditAssessmentState;label:string},locale:'fr'|'en'){
 return locale==='fr'?metrics.label:auditArrowStateLabel(metrics.state,locale,metrics.label==='Résultat historique non capturé');
}

export function auditRegisterDecisionLabel(value:unknown,locale:'fr'|'en'){
 if(locale==='fr')return auditDecisionLabel(value);
 const recorded=String(value??'');
 const state=(Object.keys(auditAssessmentLabels) as AuditAssessmentState[])
  .find(key=>auditAssessmentLabels[key]===recorded);
 if(state)return auditArrowStateLabel(state,'en');
 return ({approved:'Approved',approved_with_actions:'Approved with actions',rejected:'Rejected',pending:'Pending',GO:'GO',NO_GO:'NO-GO'} as Record<string,string>)[recorded]??'Not assessed';
}
