import {qualityFieldReferences,qualityReferenceEntry,riskScore,riskStrategyOptions} from './taxonomies.ts';
import {PROJECT_MUTATION_FIELDS} from '../projects/projectMutationContract.ts';
import {qualityNcActionLinks} from '../projects/qualityNcNavigation.ts';
import {isPlanningDate} from '../projects/planningRecord.ts';

export function qualityProjectProjectionFailure(error: {code: string; message: string}|null, data: unknown) {
 if(error?.code==='PGRST202'||error?.code==='42883')return 'QUALITY_PROJECT_PROJECTION_MISSING';
 if(error?.code==='42501')return /^permission denied for /i.test(error.message)?'QUALITY_PROJECT_PROJECTION_PRIVILEGE_UNAVAILABLE':'QUALITY_PROJECT_DENIED';
 if(error||!data)return 'QUALITY_PROJECT_PROJECTION_UNAVAILABLE';
 return null;
}

function qualityProjectionRows<K extends string>(projection:unknown,field:string,keys:readonly K[],failure:string):Record<K,string>[] {
 const rows=object(projection)?projection[field]:null;
 if(!Array.isArray(rows)||rows.some(row=>!object(row)||keys.some(key=>typeof row[key]!=='string')))throw Error(failure);
 return rows as Record<K,string>[];
}

export function qualityProjectionPeople(value:unknown) {
 return qualityProjectionRows(value,'people',['id','name'],'QUALITY_PROJECT_PROJECTION_INCOMPATIBLE');
}

export function qualityProjectionReferences(value:unknown) {
 const failure='QUALITY_REQUIREMENT_PROJECTION_INCOMPATIBLE';
 return {
  gates:qualityProjectionRows(value,'gates',['id','label','target_type','target_id'],failure),
  requirements:qualityProjectionRows(value,'requirements',['id','code','title'],failure),
 };
}

export const qualityRecordTables=['project_risks','project_nonconformities','project_actions'] as const;
export type QualityRecordTable=typeof qualityRecordTables[number];
export type WhyNode={id:string;parentId:string|null;cause:string;nature:'occurrence'|'escape';category:'method'|'people'|'machine'|'material'|'environment'|'measurement'|'other';validated:boolean;evidence:string};
export type WhyTree={version:1;nodes:WhyNode[]};
export const eightDSteps=[['d1','Constituer l’équipe'],['d2','Décrire le problème'],['d3','Contenir / sécuriser'],['d4','Valider les causes racines'],['d5','Choisir les corrections permanentes'],['d6','Implémenter et vérifier l’efficacité'],['d7','Prévenir la récurrence'],['d8','Clôturer et capitaliser']] as const;
export type EightDKey=typeof eightDSteps[number][0];
export type EightD={version:1;steps:Record<EightDKey,{status:'not_started'|'in_progress'|'completed';summary:string;evidence:string}>;team:{employeeId:string;role:'leader'|'member'|'expert'|'verifier'}[];problem:{what:string;who:string;where:string;when:string;quantity:string;detection:string};effectiveness:{expected:string;criterion:string;reviewDate:string;verifierId:string;result:string;effective:boolean|null;comment:string};capitalization:string};
export function emptyEightD():EightD{return {version:1,steps:Object.fromEntries(eightDSteps.map(([key])=>[key,{status:'not_started',summary:'',evidence:''}])) as EightD['steps'],team:[],problem:{what:'',who:'',where:'',when:'',quantity:'',detection:''},effectiveness:{expected:'',criterion:'',reviewDate:'',verifierId:'',result:'',effective:null,comment:''},capitalization:''};}
const uuid=(value:unknown)=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const narrative=(value:unknown,max=10000)=>typeof value==='string'&&value.length<=max;
const object=(value:unknown):value is Record<string,unknown>=>Boolean(value)&&typeof value==='object'&&!Array.isArray(value);
const keys=(value:Record<string,unknown>,allowed:readonly string[])=>Object.keys(value).every(key=>allowed.includes(key));

/** Bound size/depth; reject cycles, disconnected nodes and claimed validation without evidence. */
export function validateWhyTree(value:unknown):value is WhyTree{
 if(!object(value)||!keys(value,['version','nodes'])||value.version!==1||!Array.isArray(value.nodes)||value.nodes.length>100)return false;
 const nodes=value.nodes as WhyNode[],ids=new Set(nodes.map(node=>node?.id));
 if(ids.size!==nodes.length)return false;
 for(const node of nodes){
  if(!object(node)||!keys(node,['id','parentId','cause','nature','category','validated','evidence'])||!uuid(node.id)||(node.parentId!==null&&!ids.has(node.parentId))||!narrative(node.cause,2000)||!node.cause.trim()||!['occurrence','escape'].includes(node.nature)||!['method','people','machine','material','environment','measurement','other'].includes(node.category)||typeof node.validated!=='boolean'||!narrative(node.evidence,4000)||(node.validated&&!node.evidence.trim()))return false;
  const visited=new Set([node.id]);let parent=node.parentId;
  while(parent!==null){if(visited.has(parent))return false;visited.add(parent);parent=nodes.find(candidate=>candidate.id===parent)?.parentId??null;}
 }
 return true;
}
export function validateEightD(value:unknown):value is EightD{
 if(!object(value)||!keys(value,['version','steps','team','problem','effectiveness','capitalization'])||value.version!==1||!object(value.steps)||!keys(value.steps,eightDSteps.map(([key])=>key))||!Array.isArray(value.team)||value.team.length>30||!object(value.problem)||!keys(value.problem,['what','who','where','when','quantity','detection'])||!object(value.effectiveness)||!keys(value.effectiveness,['expected','criterion','reviewDate','verifierId','result','effective','comment'])||!narrative(value.capitalization))return false;
 for(const [key] of eightDSteps){const step=value.steps[key];if(!object(step)||!keys(step,['status','summary','evidence'])||!['not_started','in_progress','completed'].includes(String(step.status))||!narrative(step.summary)||!narrative(step.evidence,4000)||(step.status==='completed'&&!String(step.summary).trim()))return false;}
 if(value.team.some(member=>!object(member)||!keys(member,['employeeId','role'])||!uuid(member.employeeId)||!['leader','member','expert','verifier'].includes(String(member.role))))return false;
 for(const key of ['what','who','where','when','quantity','detection'])if(!narrative(value.problem[key],4000))return false;
 for(const key of ['expected','criterion','reviewDate','verifierId','result','comment'])if(!narrative(value.effectiveness[key],4000))return false;
 if(value.effectiveness.verifierId!==''&&!uuid(value.effectiveness.verifierId))return false;
 if(![null,true,false].includes(value.effectiveness.effective as boolean|null))return false;
 return true;
}

export function parseQualityPatch(table:QualityRecordTable,value:unknown):Record<string,unknown>{
 if(!object(value)||!Object.keys(value).length||Object.keys(value).length>60)throw Error('QUALITY_INVALID_FIELDS');
 const allowed=new Set<string>([...PROJECT_MUTATION_FIELDS[table],'owner_employee_id',...(table==='project_nonconformities'?['five_whys','eight_d']:[]),...(table==='project_actions'?['action_type','source_entity_type','source_entity_id','source_reference','origin_id','evidence_url']:[])]);
 const patch:Record<string,unknown>={};
 for(const [key,entry] of Object.entries(value)){
  if(key==='code')throw Error('BUSINESS_REFERENCE_IMMUTABLE');
  if(!allowed.has(key))throw Error('QUALITY_FIELD_DENIED');
  if(key==='five_whys'){if(!validateWhyTree(entry))throw Error('QUALITY_INVALID_CAUSE_TREE');patch[key]=entry;continue;}
  if(key==='eight_d'){if(!validateEightD(entry))throw Error('QUALITY_INVALID_8D');patch[key]=entry;continue;}
  if(entry!==null&&typeof entry!=='string'&&typeof entry!=='number'&&typeof entry!=='boolean')throw Error('QUALITY_INVALID_VALUE');
  if(typeof entry==='string'&&entry.length>20000||typeof entry==='number'&&!Number.isFinite(entry))throw Error('QUALITY_INVALID_VALUE');
  const reference=qualityFieldReferences[table]?.[key];if(reference&&entry!==null&&!qualityReferenceEntry(reference,entry))throw Error('QUALITY_INVALID_REFERENCE');
  if(key.endsWith('_id')&&entry!==null&&!uuid(entry))throw Error('QUALITY_INVALID_ID');
  if(['revenue_impact_amount','cost_impact_amount','schedule_impact_days','recurrence_count'].includes(key)&&entry!==null&&(typeof entry!=='number'||entry<0))throw Error('QUALITY_INVALID_NUMBER');
  if(key==='progress_percent'&&(typeof entry!=='number'||entry<0||entry>100))throw Error('QUALITY_INVALID_PROGRESS');
  patch[key]=entry;
 }
 return patch;
}
export function qualityRiskHasAcceptance(row:Record<string,unknown>){
 return row.response_strategy==='accept'||row.status==='accepted';
}

export function qualityRiskNeedsApproval(row:Record<string,unknown>){
 const score=riskScore(row.probability,row.impact);
 return qualityRiskHasAcceptance(row)&&score!==null&&score>=8;
}

export function qualityRiskFailures(row:Record<string,unknown>){
 const issues:('QUALITY_RISK_SCALE_REQUIRED'|'QUALITY_RESIDUAL_PAIR_REQUIRED'|'QUALITY_RESIDUAL_SCALE_INVALID'
  |'QUALITY_STRATEGY_MISMATCH'|'QUALITY_ACCEPTANCE_JUSTIFICATION_REQUIRED')[]=[];
 if(riskScore(row.probability,row.impact)===null)issues.push('QUALITY_RISK_SCALE_REQUIRED');
 if((row.residual_probability==null)!==(row.residual_impact==null))issues.push('QUALITY_RESIDUAL_PAIR_REQUIRED');
 else if(row.residual_probability!=null&&riskScore(row.residual_probability,row.residual_impact)===null)
  issues.push('QUALITY_RESIDUAL_SCALE_INVALID');
 if(row.response_strategy&&!riskStrategyOptions(row.risk_type).some(option=>option.value===row.response_strategy))
  issues.push('QUALITY_STRATEGY_MISMATCH');
 if(qualityRiskHasAcceptance(row)&&!String(row.mitigation_plan??'').trim())issues.push('QUALITY_ACCEPTANCE_JUSTIFICATION_REQUIRED');
 return issues;
}

export function validateQualityRecord(table:QualityRecordTable,row:Record<string,unknown>){
 if(!String(row.title??'').trim())throw Error('QUALITY_TITLE_REQUIRED');
 if(table==='project_risks'){
  const [issue]=qualityRiskFailures(row);
  if(issue)throw Error(issue);
 }
}
export function qualityActionNeedsEffectiveness(row:Record<string,unknown>):boolean{
 const source=String(row.source_entity_type??'').trim()||String(row.origin_type??'').trim();
 const category=String(row.action_category??'').trim()||String(row.action_type??'').trim();
 return ['nonconformity','audit_response'].includes(source)&&['corrective','recurrence_prevention'].includes(category);
}

export function qualityActionHasEvidence(row:Record<string,unknown>):boolean{
 return [row.proof_reference,row.evidence_url].some(value=>typeof value==='string'&&Boolean(value.trim()));
}

export function qualityActionHasDatedResult(row:Record<string,unknown>):boolean{
 return isPlanningDate(row.effectiveness_review_date)&&typeof row.actual_result==='string'&&Boolean(row.actual_result.trim());
}

export function qualityActionHasEffectiveResult(row:Record<string,unknown>):boolean{
 return row.effectiveness_status==='effective'&&qualityActionHasDatedResult(row);
}

export type QualityNcClosureFailure='incomplete_8d'|'root_cause_required'|'team_leader_required'|'effectiveness_required'|'lessons_required'|'capa_link_unverified'|'capa_required'|'capa_not_verified';

/** Closure requires evidence from CAPA whose relation to this NC can be confirmed. */
export function qualityClosureFailures(row:Record<string,unknown>,actions:Record<string,unknown>[]){
 const eightD=row.eight_d,tree=row.five_whys,failures:QualityNcClosureFailure[]=[];
 if(!validateEightD(eightD)||eightDSteps.some(([key])=>eightD.steps[key].status!=='completed'))failures.push('incomplete_8d');
 if(!validateWhyTree(tree)||!tree.nodes.some(node=>node.validated))failures.push('root_cause_required');
 if(validateEightD(eightD)){
  if(!eightD.team.some(member=>member.role==='leader'))failures.push('team_leader_required');
  const efficacy=eightD.effectiveness;
  if(efficacy.effective!==true||!efficacy.expected.trim()||!efficacy.criterion.trim()||!efficacy.result.trim()||!isPlanningDate(efficacy.reviewDate)||!efficacy.verifierId||!eightD.steps.d6.evidence.trim())failures.push('effectiveness_required');
  if(!eightD.capitalization.trim())failures.push('lessons_required');
 }
 const isCorrective=(action:Record<string,unknown>)=>['corrective','recurrence_prevention'].includes(String(action.action_category??'').trim()||String(action.action_type??'').trim());
 const {rows,unverified}=qualityNcActionLinks(row,actions);
 const corrective=rows.filter(isCorrective);
 if(unverified.some(isCorrective))failures.push('capa_link_unverified');
 if(!corrective.length)failures.push('capa_required');
 if(corrective.some(action=>action.status!=='closed'||action.closure_validated!==true||!qualityActionHasEffectiveResult(action)||!qualityActionHasEvidence(action)))failures.push('capa_not_verified');
 return failures;
}
export function isQualityRecordTable(value:unknown):value is QualityRecordTable{return qualityRecordTables.includes(value as QualityRecordTable);}

/** Implementation (Done) is not approved closure of a critical reservation. */
export function actionBlocksCloseout(row:Record<string,unknown>):boolean{
 if(row.archived_at||row.priority!=='critical'||['cancelled','archived'].includes(String(row.status)))return false;
 return !(row.status==='closed'&&row.closure_validated===true&&row.closure_validated_by&&row.closure_validated_at&&row.closed_at&&(String(row.proof_reference??'').trim()||String(row.evidence_url??'').trim()));
}

/** One lifecycle predicate for Project, Quality and action-plan projections.
 * A critical Done/Closed without approved proof remains an open reservation. */
export function qualityActionIsOpen(row:Record<string,unknown>):boolean{
 if(row.archived_at||['cancelled','archived'].includes(String(row.status)))return false;
 if(actionBlocksCloseout(row)||!['done','completed','closed'].includes(String(row.status)))return true;
 return qualityActionNeedsEffectiveness(row)
  &&!(row.status==='closed'&&row.closure_validated===true&&row.closure_validated_by
    &&row.closure_validated_at&&row.closed_at&&qualityActionHasEvidence(row)&&qualityActionHasEffectiveResult(row));
}
export function qualityActionDueDate(row:Record<string,unknown>):string|null{
 const value=row.replanned_due_date||row.due_date;
 return typeof value==='string'&&value.trim()?value.trim().slice(0,10):null;
}

/** Same scoped masters; an unassessed residual never enters a low-risk bucket. */
export function qualityPlanKpis(risks:Record<string,unknown>[],actions:Record<string,unknown>[],nonconformities:Record<string,unknown>[],today:string){
 const currentRisks=risks.filter(row=>!row.archived_at),currentActions=actions.filter(row=>!row.archived_at);
 const openActions=currentActions.filter(qualityActionIsOpen),next=new Date(`${today}T12:00:00Z`);next.setUTCDate(next.getUTCDate()+7);
 const actionDeadlines=openActions.map(qualityActionDueDate);
 const end=next.toISOString().slice(0,10),openRisks=currentRisks.filter(row=>!['closed','accepted'].includes(String(row.status)));
 return {
  risks:{total:currentRisks.length,open:openRisks.length,treating:currentRisks.filter(row=>['in_progress','mitigating'].includes(String(row.status))).length,critical:openRisks.filter(row=>(riskScore(row.probability,row.impact)??0)>=8).length,accepted:currentRisks.filter(row=>row.status==='accepted').length,closed:currentRisks.filter(row=>row.status==='closed').length,withoutActions:openRisks.filter(row=>!qualityLinkedActions(row,'risk',currentActions).length).length,residualUnknown:currentRisks.filter(row=>riskScore(row.residual_probability,row.residual_impact)===null).length},
  actions:{total:currentActions.length,open:openActions.length,late:actionDeadlines.filter(due=>due!==null&&due<today).length,withoutDeadline:actionDeadlines.filter(due=>due===null).length,critical:openActions.filter(row=>row.priority==='critical').length,dueSoon:actionDeadlines.filter(due=>due!==null&&due>=today&&due<=end).length,closed:currentActions.filter(row=>row.status==='closed'&&!qualityActionIsOpen(row)).length,ineffective:currentActions.filter(row=>row.effectiveness_status==='ineffective').length,byOrigin:Object.fromEntries([...new Set(currentActions.map(row=>String(row.source_entity_type??row.origin_type??'manual')))].map(origin=>[origin,currentActions.filter(row=>String(row.source_entity_type??row.origin_type??'manual')===origin).length]))},
  nc:{open:nonconformities.filter(row=>!row.archived_at&&!['closed','completed','cancelled'].includes(String(row.status))).length,closedEightD:nonconformities.filter(row=>!row.archived_at&&row.status==='closed'&&validateEightD(row.eight_d)&&eightDSteps.every(([key])=>(row.eight_d as EightD).steps[key].status==='completed')).length},
 };
}

export function qualityLinkedActions(row:Record<string,unknown>,sourceType:string,actions:Record<string,unknown>[]){
 if(sourceType==='nonconformity')return qualityNcActionLinks(row,actions).rows;
 return actions.filter(action=>!action.archived_at&&action.organization_id===row.organization_id&&action.project_id===row.project_id&&((action.source_entity_type===sourceType&&action.source_entity_id===row.id)||(action.origin_type===sourceType&&action.origin_id===row.id)));
}
/** Read-only projections of the same JSON analysis and canonical actions, never duplicate masters. */
export function canonicalNcProjection<T extends Record<string,unknown>>(row:T,actions:Record<string,unknown>[]){
 const tree=row.five_whys,d=row.eight_d,linked=qualityLinkedActions(row,'nonconformity',actions);
 return {...row,
  root_cause:validateWhyTree(tree)?tree.nodes.filter(node=>node.validated).map(node=>node.cause).join('\n')||null:row.root_cause,
  corrective_action:linked.filter(action=>['corrective','recurrence_prevention'].includes(String(action.action_category??action.action_type))).map(action=>String(action.title)).join('\n')||row.corrective_action,
  effectiveness_status:validateEightD(d)?d.effectiveness.effective===true?'effective':d.effectiveness.effective===false?'ineffective':'pending':row.effectiveness_status,
  eight_d_completed:validateEightD(d)?eightDSteps.filter(([key])=>d.steps[key].status==='completed').length:null,
 };
}
