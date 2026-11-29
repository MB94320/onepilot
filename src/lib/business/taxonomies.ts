import type {BusinessTone,BadgeStateColor} from './semantics.ts';
import {projectStatusSemantic} from '../projects/projectSemantics.ts';
export type SemanticEntry={label:string;tone:BusinessTone;badgeColor?:BadgeStateColor};
export const SemanticRegistry:Record<string,SemanticEntry>={
 SENT_TO_MANAGER:{label:'Transmis au manager',tone:'info',badgeColor:'transmission'},MANAGER_APPROVED:{label:'Validé manager',tone:'success',badgeColor:'confirmation'},HR_PROVISIONAL:{label:'Validé RH (provisoire)',tone:'warning',badgeColor:'provisional'},
 PROPOSED:{label:'Proposé',tone:'info',badgeColor:'preparation'},CONFIRMED:{label:'Confirmé',tone:'success',badgeColor:'confirmation'},PARTIALLY_STAFFED:{label:'Partiellement couvert',tone:'warning'},STAFFED:{label:'Couvert',tone:'success'},PREPARED:{label:'Préparé',tone:'info'},REVIEW:{label:'En revue',tone:'warning'},PAUSED:{label:'En pause',tone:'warning'},ERROR:{label:'En erreur',tone:'danger'},
 WON:{label:'Gagnée',tone:'success'},LOST:{label:'Perdue',tone:'danger'},ABANDONED:{label:'Abandonnée',tone:'neutral'},INACTIVE:{label:'Inactif',tone:'neutral'},OPEN:{label:'Ouvert',tone:'info'},CLOSED:{label:'Clos',tone:'neutral'},IN_PROGRESS:{label:'En cours',tone:'warning'},PLANNED:{label:'Planifié',tone:'info'},DONE:{label:'Terminé',tone:'success',badgeColor:'completion'},COMPLETED:{label:'Terminé',tone:'success',badgeColor:'completion'},VALIDATED:{label:'Validé',tone:'success'},APPROVED:{label:'Approuvé',tone:'success'},OVERDUE:{label:'En retard',tone:'danger'},LATE:{label:'En retard',tone:'danger'},NOT_EVALUATED:{label:'Non évalué',tone:'neutral'},PARTIALLY_COMPLIANT:{label:'Partiellement conforme',tone:'warning'},
 ACCEPTED:{label:'Accepté',tone:'success'},ACCEPTED_WITH_RESERVE:{label:'Accepté avec réserves',tone:'warning'},REJECTED:{label:'Refusé',tone:'danger'},COMPLIANT:{label:'Conforme',tone:'success'},PARTIAL:{label:'Partiellement conforme',tone:'warning'},NON_COMPLIANT:{label:'Non conforme',tone:'danger'},NOT_APPLICABLE:{label:'Non applicable',tone:'neutral'},UNASSESSED:{label:'Non évalué',tone:'neutral'},
 ACTIVE:{label:'Actif',tone:'success',badgeColor:'active'},PENDING:{label:'En attente',tone:'warning'},PUBLISHED:{label:'Publié',tone:'success'},DELIVERED:{label:'Livré',tone:'success'},CANCELLED:{label:'Annulé',tone:'neutral'},MATCH:{label:'Concordant',tone:'success'},MINOR_VARIANCE:{label:'Écart mineur',tone:'info'},MAJOR_VARIANCE:{label:'Écart majeur',tone:'warning'},CRITICAL_VARIANCE:{label:'Écart critique',tone:'danger'},SUSPENDED:{label:'Suspendu',tone:'warning'},REVOKED:{label:'Révoqué',tone:'danger'},ARCHIVED:{label:'Archivé',tone:'neutral'},DRAFT:{label:'Brouillon',tone:'neutral',badgeColor:'preparation'},IN_REVIEW:{label:'En revue',tone:'warning'},
 GO_RECOMMENDED:{label:'GO recommandé',tone:'success'},CONDITIONAL_GO:{label:'GO sous conditions',tone:'warning'},NO_GO_RECOMMENDED:{label:'NO-GO recommandé',tone:'danger'},GO_APPROVED:{label:'GO approuvé',tone:'success'},NO_GO_APPROVED:{label:'NO-GO approuvé',tone:'danger'},SUBMITTED_TO_CLIENT:{label:'Soumis au client',tone:'info'},CLIENT_ACCEPTED:{label:'Accepté par le client',tone:'success'},CLIENT_REJECTED:{label:'Refusé par le client',tone:'danger'},EXPIRED:{label:'Expiré',tone:'danger'},
 SELF_CHECK_PENDING:{label:'Auto-contrôle attendu',tone:'warning'},SELF_CHECK_OK:{label:'Auto-contrôle conforme',tone:'success'},CROSS_CHECK_PENDING:{label:'Contrôle croisé attendu',tone:'warning'},CROSS_CHECK_OK:{label:'Contrôle croisé conforme',tone:'success'},CORRECTION_REQUIRED:{label:'Correction requise',tone:'danger'},APPROVAL_PENDING:{label:'Approbation attendue',tone:'warning'},APPROVED_INTERNAL:{label:'Approuvé en interne',tone:'success'},SENT_TO_CLIENT:{label:'Diffusé au client',tone:'info'},
 CRITICAL:{label:'Critique',tone:'danger'},HIGH:{label:'Élevé',tone:'danger'},MEDIUM:{label:'Moyen',tone:'warning'},LOW:{label:'Faible',tone:'info'},BLOCKED:{label:'Bloqué',tone:'danger'},OK:{label:'Conforme',tone:'success'},KO:{label:'Non conforme',tone:'danger'},NA:{label:'Non applicable',tone:'neutral'},
 GO:{label:'GO',tone:'success'},NO_GO:{label:'NO-GO',tone:'danger'},CONFORME:{label:'Conforme',tone:'success'},CONFORME_AVEC_RESERVES:{label:'Conforme avec réserves',tone:'warning'},NON_CONFORME:{label:'Non conforme',tone:'danger'},EN_ATTENTE_INFORMATION:{label:'Information attendue',tone:'warning'},
};
export function semanticEntry(value:string):SemanticEntry|undefined{
 const key=value.toUpperCase();if(Object.hasOwn(SemanticRegistry,key))return SemanticRegistry[key];
 const normalize=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const normalized=normalize(value);
 const aliases:Record<string,string>={proposee:'PROPOSED',confirmee:'CONFIRMED',approuvee:'APPROVED',validee:'VALIDATED',acceptee:'ACCEPTED',refusee:'REJECTED',planifiee:'PLANNED',livree:'DELIVERED',expiree:'EXPIRED',revoquee:'REVOKED',suspendue:'SUSPENDED',haute:'HIGH',elevee:'HIGH',moyenne:'MEDIUM',basse:'LOW',faible:'LOW','a valider':'PENDING',terminee:'COMPLETED',cloturee:'CLOSED',archivee:'ARCHIVED',annulee:'CANCELLED',bloquee:'BLOCKED',active:'ACTIVE'};
 if(Object.hasOwn(aliases,normalized))return {...SemanticRegistry[aliases[normalized]],label:value};
 const entry=Object.values(SemanticRegistry).find(item=>normalize(item.label)===normalized);
 return entry?{...entry,label:value}:undefined;
}

/** Governed UI catalogues for the existing, shared Quality masters. Codes stay unchanged in storage. */
export const QualityReferences = {
 skill_requirement_importance:[['critical','Critique','danger'],['required','Requise','info'],['useful','Utile','neutral']],
 audit_type:[['avv','Avant-vente','info'],['delivery','Exécution Projet','info'],['closure','Clôture','info'],['internal','Interne','info'],['client','Client','info']],
 audit_status:[['planned','Planifié','info'],['in_progress','En cours','warning'],['completed','Terminé','success'],['validated','Validé','success'],['closed','Clôturé','neutral'],['blocked','Bloqué','danger'],['cancelled','Annulé','neutral']],
 risk_status:[['open','Ouvert','info'],['in_progress','En analyse','info'],['mitigating','En traitement','warning'],['monitoring','Sous surveillance','warning'],['accepted','Accepté','success'],['closed','Clos','neutral']],
 risk_type:[['threat','Menace','warning'],['opportunity','Opportunité','info']],
 risk_category:[['project','Projet','neutral'],['technical','Technique','neutral'],['planning','Planning','neutral'],['resources','Ressources','neutral'],['skills','Compétences','neutral'],['quality','Qualité','neutral'],['commercial','Commercial','neutral'],['contractual','Contractuel','neutral'],['financial','Financier','neutral'],['supplier','Fournisseur','neutral'],['customer','Client','neutral'],['security','Sécurité','neutral'],['organization','Organisation','neutral'],['other','Autre','neutral']],
 risk_strategy:[['avoid','Éviter','info'],['mitigate','Réduire / Atténuer','info'],['transfer','Transférer','info'],['share','Partager','info'],['accept','Accepter','warning'],['exploit','Exploiter','info'],['enhance','Améliorer','info']],
 risk_scale:[['1','1 — Faible','neutral'],['2','2 — Modérée','info'],['3','3 — Élevée','warning'],['4','4 — Très élevée','danger']],
 action_status:[['draft','Brouillon','neutral'],['open','Ouverte','info'],['todo','À faire','info'],['planned','Planifiée','info'],['active','Active','success'],['in_progress','En cours','warning'],['pending','En attente','warning'],['on_hold','En pause','warning'],['blocked','Bloquée','danger'],['review','En revue','warning'],['done','Terminée','success'],['completed','Terminée','success'],['closed','Clôturée','neutral'],['cancelled','Annulée','neutral'],['archived','Archivée','neutral']],
 action_priority:[['low','Faible','info'],['normal','Moyenne','warning'],['medium','Moyenne','warning'],['high','Haute','danger'],['critical','Critique','danger']],
 action_origin:[['risk','Risque','warning'],['nonconformity','Non-conformité','warning'],['non_conformity','Non-conformité','warning'],['audit','Audit','info'],['audit_response','Question d’audit','info'],['gate','Gate','info'],['review','Revue','info'],['requirement','Exigence','info'],['project','Projet','info'],['avv','Avant-vente','info'],['capa','CAPA','info'],['finance','Finance','info'],['customer','Client','info'],['quality','Qualité','info'],['management','Direction','info'],['generic','Générique','neutral'],['manual','Action manuelle','neutral']],
 action_type:[['preventive','Prévention','info'],['probability_reduction','Réduction de probabilité','info'],['impact_reduction','Réduction d’impact','info'],['transfer','Transfert','info'],['contingency','Contingence','warning'],['monitoring','Surveillance','info'],['opportunity_exploitation','Exploitation d’opportunité','info'],['containment','Confinement / sécurisation','warning'],['corrective','Correction permanente','info'],['recurrence_prevention','Prévention de récurrence','info'],['other','Autre','neutral']],
 nc_status:[['open','Ouverte','info'],['in_progress','En traitement','warning'],['pending','En attente','warning'],['review','En vérification','warning'],['completed','Traitée','success'],['closed','Clôturée','neutral'],['cancelled','Annulée','neutral']],
 nc_type:[['project','Projet','neutral'],['product','Produit / livrable','neutral'],['process','Processus','neutral'],['supplier','Fournisseur','neutral'],['customer','Client','neutral'],['other','Autre','neutral']],
 nc_severity:[['observation','Observation','neutral'],['minor','Mineure','info'],['major','Majeure','warning'],['critical','Critique','danger']],
 effectiveness:[['pending','À vérifier','warning'],['effective','Efficace','success'],['ineffective','Inefficace','danger'],['not_applicable','Non applicable','neutral'],['compliant','Conformité déclarée — efficacité non vérifiée','info'],['partially_compliant','Conformité partielle — efficacité non vérifiée','warning'],['non_compliant','Non conforme','danger']],
 analysis_method:[['8D + 5 pourquoi','8D + 5 Pourquoi','info'],['5 pourquoi','5 Pourquoi','info'],['Ishikawa','Ishikawa / 5M','info'],['other','Autre','neutral']],
} as const;
export type QualityReference=keyof typeof QualityReferences;
/** Nominal categories use distinct colors; ordinal scales and lifecycle keep authoritative tones. */
export function qualityReferenceIsCategory(reference:QualityReference){
 return !(['skill_requirement_importance','audit_status','risk_status','risk_scale','action_status','action_priority','nc_status','nc_severity','effectiveness'] as QualityReference[]).includes(reference);
}
export const qualityFieldReferences:Readonly<Record<string,Readonly<Record<string,QualityReference>>>>={
 project_audits:{status:'audit_status',audit_type:'audit_type'},
 project_risks:{status:'risk_status',category:'risk_category',risk_type:'risk_type',probability:'risk_scale',impact:'risk_scale',residual_probability:'risk_scale',residual_impact:'risk_scale',response_strategy:'risk_strategy'},
 project_actions:{status:'action_status',priority:'action_priority',action_category:'action_type',origin_type:'action_origin',effectiveness_status:'effectiveness'},
 project_nonconformities:{status:'nc_status',nonconformity_type:'nc_type',severity:'nc_severity',effectiveness_status:'effectiveness',analysis_method:'analysis_method'},
};
export function qualityReferenceOptions(reference:QualityReference){return QualityReferences[reference].map(([value,label,tone])=>({value,label,tone}));}
export function qualityReferenceEntry(reference:QualityReference,value:unknown){return qualityReferenceOptions(reference).find(entry=>entry.value===String(value??''));}
/** One user-facing choice per meaning; preserve an explicitly selected historical alias. */
export function qualitySelectOptions(reference:QualityReference,current:unknown){
 const options=qualityReferenceOptions(reference),selected=options.find(option=>option.value===String(current??''));
 const labels=new Set<string>();
 return options.filter(option=>{if(selected&&option.label===selected.label&&option.value!==selected.value)return false;if(labels.has(option.label))return false;labels.add(option.label);return true;});
}
export function qualityReferenceLabel(reference:QualityReference,value:unknown){return qualityReferenceEntry(reference,value)?.label??(value==null||value===''?'Non renseigné':'Valeur historique à requalifier');}
/** Legacy projections delegate to shared catalogues; never infer success by a substring. */
export function operationalStatusEntry(value:unknown,table?:string):SemanticEntry {
 const reference=table?qualityFieldReferences[table]?.status:undefined;
 if(reference){const entry=qualityReferenceEntry(reference,value);return entry?{label:entry.label,tone:entry.tone}:{label:value==null||value===''?'Non renseigné':'Valeur historique à requalifier',tone:'neutral'};}
 if(table==='project_deliverables'){
  const entry=projectStatusSemantic(value==null?null:String(value));
  return {label:entry.label,tone:({sky:'info',amber:'warning',emerald:'success',rose:'danger',slate:'neutral'} as const)[entry.tone]};
 }
 const key=String(value??'').trim().toLowerCase().replaceAll(' ','_');
 const aliases:Record<string,string>={conform:'COMPLIANT',non_conform:'NON_COMPLIANT',manager_approved:'APPROVED_INTERNAL',finance_approved:'APPROVED_INTERNAL',paid:'PAID',submitted:'SUBMITTED_TO_CLIENT'};
 if(key==='paid')return {label:'Remboursé',tone:'success'};
 const entry=semanticEntry(Object.hasOwn(aliases,key)?aliases[key]:key);
 if(entry)return entry;
 const risk=qualityReferenceEntry('risk_status',key);if(risk)return {label:risk.label,tone:risk.tone};
 const status=projectStatusSemantic(key);
 const tones:Record<string,BusinessTone>={sky:'info',amber:'warning',emerald:'success',rose:'danger',slate:'neutral'};
 return {label:key?status.label:'Non renseigné',tone:tones[status.tone]??'neutral'};
}
/** Lifecycle predicates are independent of badge color: closed is neutral, active is not complete. */
export function operationalStatusIsMastered(value:unknown){
 const key=String(value??'').trim().toLowerCase().replaceAll(' ','_');
 return ['closed','completed','done','accepted','delivered','validated','approved','approved_internal','manager_approved','finance_approved','paid','conform','conforme','compliant','ok'].includes(key);
}
export function operationalStatusIsTerminal(value:unknown){
 const key=String(value??'').trim().toLowerCase().replaceAll(' ','_');
 return operationalStatusIsMastered(key)||['cancelled','canceled','archived','revoked','lost','abandoned'].includes(key);
}
export function riskStrategyOptions(type:unknown){const allowed=type==='opportunity'?['exploit','enhance','share','accept']:['avoid','mitigate','transfer','share','accept'];return qualityReferenceOptions('risk_strategy').filter(option=>allowed.includes(option.value));}
function riskScaleValue(value:unknown){
 if(typeof value!=='number'&&typeof value!=='string')return null;
 const parsed=Number(value);
 return Number.isInteger(parsed)&&parsed>=1&&parsed<=4?parsed:null;
}
export function riskScore(probability:unknown,impact:unknown){
 const p=riskScaleValue(probability),i=riskScaleValue(impact);
 return p===null||i===null?null:p*i;
}
export function riskCriticalityEntry(score:number|null):SemanticEntry{return score==null?{label:'Non évalué',tone:'neutral'}:score>=12?{label:'Inacceptable',tone:'danger'}:score>=8?{label:'Critique',tone:'danger'}:score>=4?{label:'Significatif',tone:'warning'}:{label:'Négligeable',tone:'success'};}
export type GraphContract={title:string;x:{label:string;unit:string};yLeft:{label:string;unit:string};yRight?:{label:string;unit:string};legend:string[];series:{key:string;label:string;color:BusinessTone;axis:'left'|'right'}[];period:{start:string;end:string};source:string;emptyMessage:string;tooltip:true;fullscreen:true;exportFormats:('CSV'|'XLSX'|'PNG'|'PDF')[]};
export function validateGraphContract(g:GraphContract){if(!g.title.trim()||!g.x.label.trim()||!g.yLeft.label.trim()||!g.yLeft.unit||!g.source.trim()||!g.series.length||!g.emptyMessage.trim()||!g.period.start||!g.period.end||g.period.start>g.period.end||g.series.some(s=>s.axis==='right'&&!g.yRight)||g.legend.length!==g.series.length)throw new Error('INVALID_GRAPH_CONTRACT');return g;}
