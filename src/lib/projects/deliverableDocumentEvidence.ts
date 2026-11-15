import {normalizeDocumentIdentifier} from '../business/documentReferences.ts';
import {deliverableReadDecision} from './deliverableReadDecision.ts';
import {projectPlanningTaskId} from './projectDetailNavigation.ts';

export type DeliverableEvidenceKind='recorded'|'decision';
export type DeliverableEvidenceScope={projectId:string;recordId:string;kind:DeliverableEvidenceKind};
type EvidenceRow=Parameters<typeof deliverableReadDecision>[0];

function single(search:Pick<URLSearchParams,'getAll'>,key:string){
 const [value,...rest]=search.getAll(key);
 return rest.length?undefined:value;
}

export function readDeliverableEvidenceScope(search:Pick<URLSearchParams,'getAll'>):DeliverableEvidenceScope|null{
 const projectId=projectPlanningTaskId(single(search,'project'));
 const recordId=projectPlanningTaskId(single(search,'record'));
 const kind=single(search,'kind');
 return single(search,'view')==='delivery-evidence'&&projectId&&recordId&&(kind==='recorded'||kind==='decision')
  ?{projectId,recordId,kind}:null;
}

export function deliverableEvidencePath(orgId:string,scope:DeliverableEvidenceScope){
 const query=new URLSearchParams({view:'delivery-evidence',project:scope.projectId,record:scope.recordId,kind:scope.kind});
 return `/api/organizations/${encodeURIComponent(orgId)}/documents/catalog?${query}`;
}

function documentCode(value:string|null){
 const code=value?.trim();
 return code&&/^[a-z0-9][a-z0-9._-]{0,119}$/i.test(code)?code:null;
}

export function deliverableEvidenceCode(row:EvidenceRow,kind:DeliverableEvidenceKind){
 const {evidence}=deliverableReadDecision(row,'fr');
 return documentCode(kind==='recorded'?evidence.recordedReference:evidence.decisionReference);
}

type DocumentEvidence={id:string;code:string;title:string;status:string|null;fileReferenced:boolean};
type EvidenceResult={state:'unmatched'|'ambiguous'}|{state:'verified';document:DocumentEvidence};
type EvidenceData=Record<string,unknown>;
function object(value:unknown):value is EvidenceData{
 return Boolean(value&&typeof value==='object'&&!Array.isArray(value));
}

function readEvidenceDocument(row:unknown,reference:string):DocumentEvidence{
 if(!object(row)||row.code!==reference||typeof row.id!=='string'||normalizeDocumentIdentifier(row.id)!==row.id||
    typeof row.title!=='string'||!row.title.trim()||(row.status!==null&&typeof row.status!=='string')||
    typeof row.fileReferenced!=='boolean')throw Error('EVIDENCE_SOURCE_UNAVAILABLE');
 return {id:row.id,code:reference,title:row.title,status:row.status,fileReferenced:row.fileReferenced};
}

export function projectCatalogueEvidence(rows:readonly EvidenceData[],organizationId:string,reference:string):EvidenceResult{
 if(rows.length>2||rows.some(row=>row.organization_id!==organizationId||row.archived_at!==null||row.code!==reference))throw Error('EVIDENCE_SOURCE_UNAVAILABLE');
 if(!rows.length)return {state:'unmatched'};
 if(rows.length!==1)return {state:'ambiguous'};
 const row=rows[0];
 const document=readEvidenceDocument({...row,fileReferenced:typeof row.download_url==='string'&&Boolean(row.download_url.trim())},reference);
 return {state:'verified',document};
}

export async function readDeliverableEvidenceResponse(response:Pick<Response,'ok'|'status'|'json'>,organizationId:string,scope:DeliverableEvidenceScope,expectedCode:string){
 if(!response.ok)throw Error(response.status===401||response.status===403||response.status===404?'EVIDENCE_READ_DENIED':'EVIDENCE_SOURCE_UNAVAILABLE');
 const result:unknown=await response.json();
 if(!object(result)||result.organizationId!==organizationId||result.projectId!==scope.projectId||result.recordId!==scope.recordId||result.kind!==scope.kind)
  throw Error('EVIDENCE_SOURCE_UNAVAILABLE');
 if(result.reference!==expectedCode)throw Error('EVIDENCE_REFERENCE_CHANGED');
 if(result.state==='unmatched'||result.state==='ambiguous')return {state:result.state} as const;
 if(result.state!=='verified')throw Error('EVIDENCE_SOURCE_UNAVAILABLE');
 return {state:'verified',document:readEvidenceDocument(result.document,expectedCode)} as const;
}
