import {normalizeDocumentIdentifier} from '../business/documentReferences.ts';
import {closureReviewStatuses,type ClosureReviewAssignment,type ClosureReviewStatus} from './closureReviewWorkflow.ts';

export const closureControlKeys=['pca','fae','fnp','cca','reconciliations','adjustments','reversals'] as const;
export type ClosureControlKey=typeof closureControlKeys[number];
type Proof={documentId:string;versionId:string};
export type ClosureControl={
 key:ClosureControlKey;status:ClosureReviewStatus;assignment:'none'|'self'|'other';dueDate:string|null;
 comment:string;action:string;proof:Proof|null;hasProof:boolean;
};
export type ClosureChecklistState={revision:number|null;canWrite:boolean;controls:ClosureControl[]};
export type ClosureControlChanges={
 key:ClosureControlKey;status:ClosureReviewStatus;assignment:ClosureReviewAssignment;dueDate:string|null;
 comment:string;action:string;
}&({proofChange:'keep'|'remove'}|({proofChange:'replace'}&Proof));

const record=(value:unknown):value is Record<string,unknown>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const revision=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>0;
const unavailable=()=>new Error('FINANCE_CLOSURE_CHECKLIST_UNAVAILABLE');

export function parseClosureChecklist(value:unknown):ClosureChecklistState{
 if(!record(value)||(value.revision!==null&&!revision(value.revision))||typeof value.canWrite!=='boolean'
  ||!Array.isArray(value.controls)||value.controls.length>closureControlKeys.length
  ||value.revision===null&&(value.canWrite||value.controls.length))throw unavailable();
 const keys=new Set<ClosureControlKey>();
 const controls=value.controls.map((entry:unknown):ClosureControl=>{
  if(!record(entry))throw unavailable();
  const key=closureControlKeys.find(key=>key===entry.key);
  const status=closureReviewStatuses.find(status=>status===entry.status);
  const {assignment,dueDate,comment,action,hasProof}=entry;
  if(!key||keys.has(key)||!status||(assignment!=='none'&&assignment!=='self'&&assignment!=='other')
   ||(dueDate!==null&&(typeof dueDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)))
   ||typeof comment!=='string'||comment.length>1000||typeof action!=='string'||action.length>300||typeof hasProof!=='boolean')throw unavailable();
  const proof=entry.proof;
  const documentId=record(proof)?normalizeDocumentIdentifier(proof.documentId):null;
  const versionId=record(proof)?normalizeDocumentIdentifier(proof.versionId):null;
  if(proof!==null&&(!hasProof||!documentId||!versionId))throw unavailable();
  keys.add(key);
  return {key,status,assignment,dueDate,comment,action,hasProof,proof:documentId&&versionId?{documentId,versionId}:null};
 });
 return {revision:value.revision,canWrite:value.canWrite,controls};
}

/** Accept an exact fiche identifier or the existing GED link for this tenant. */
export function closureEvidenceDocumentId(value:string,organization:string){
 const direct=normalizeDocumentIdentifier(value);
 if(direct)return direct;
 try{
  const path=new URL(value,'https://p6one.invalid');
  const segments=path.pathname.split('/');
  const ids=path.searchParams.getAll('ged_document');
  if(segments.length!==4||decodeURIComponent(segments[1])!==organization||segments[2]!=='documents'||segments[3]!=='bibliotheque'||ids.length!==1)return null;
  return normalizeDocumentIdentifier(ids[0]);
 }catch{return null;}
}
