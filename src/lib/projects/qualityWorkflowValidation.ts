import {validateEightD,validateWhyTree,type EightD,type WhyTree} from '../business/qualityRecords.ts';

type Row=Record<string,unknown>;

const terminalActionStatuses=new Set(['done','completed','closed']);
const governedActionSources=new Set(['risk','nonconformity','audit','audit_response','capa','gate','review','requirement','project']);
const linkedActionSources=new Set(['gate','review','requirement','project']);
const correctiveActionTypes=new Set(['corrective','recurrence_prevention']);

export type QualityActionWorkflowFailure='proof_required'|'effectiveness_required';
export type QualityEightDDraftFailure='invalid_eight_d'|'invalid_cause_tree';

function nonEmptyText(value:unknown){return typeof value==='string'&&value.trim()?value.trim():'';}

/** Mirrors the local, user-visible preconditions enforced by the canonical
 * Quality command. The server remains authoritative for permissions, scope,
 * concurrency and closure signatures. */
export function qualityActionWorkflowFailures(row:Row):QualityActionWorkflowFailure[]{
 const failures:QualityActionWorkflowFailure[]=[];
 const status=String(row.status??'');
 const sourceType=nonEmptyText(row.source_entity_type)||nonEmptyText(row.origin_type)||'manual';
 const sourceId=nonEmptyText(row.source_entity_id)||nonEmptyText(row.origin_id);
 const governed=governedActionSources.has(sourceType)&&(!linkedActionSources.has(sourceType)||Boolean(sourceId));
 const proof=nonEmptyText(row.proof_reference)||nonEmptyText(row.evidence_url);
 if(terminalActionStatuses.has(status)&&governed&&!proof)failures.push('proof_required');
 const actionType=nonEmptyText(row.action_category)||nonEmptyText(row.action_type);
 if(status==='closed'&&['nonconformity','audit_response'].includes(sourceType)&&correctiveActionTypes.has(actionType)){
  if(row.effectiveness_status!=='effective'||!nonEmptyText(row.effectiveness_review_date).match(/^\d{4}-\d{2}-\d{2}$/)||!nonEmptyText(row.actual_result))failures.push('effectiveness_required');
 }
 return failures;
}

export function qualityNcClosing(row:Row,draft:Row){
 return ['closed','completed'].includes(String(draft.status))&&(!row.id||draft.status!==row.status);
}

export function qualityEightDDraftFailures(eightD:EightD,tree:WhyTree):QualityEightDDraftFailure[]{
 const failures:QualityEightDDraftFailure[]=[];
 if(!validateEightD(eightD))failures.push('invalid_eight_d');
 if(!validateWhyTree(tree))failures.push('invalid_cause_tree');
 return failures;
}

export function removeDraftEightDTeamMember(eightD:EightD,index:number,savedCount:number):EightD{
 if(!Number.isInteger(index)||index<savedCount||index>=eightD.team.length)return eightD;
 return {...eightD,team:eightD.team.filter((_,memberIndex)=>memberIndex!==index)};
}

/** Cancel a new branch as a unit without removing or leaving any saved cause orphaned. */
export function removeDraftWhyBranch(tree:WhyTree,branchId:string,savedIds:ReadonlySet<string>):WhyTree{
 if(savedIds.has(branchId)||!tree.nodes.some(node=>node.id===branchId))return tree;
 const removed=new Set([branchId]);
 for(const id of removed){
  if(savedIds.has(id))return tree;
  for(const node of tree.nodes){if(node.parentId===id)removed.add(node.id);}
 }
 return {...tree,nodes:tree.nodes.filter(node=>!removed.has(node.id))};
}
