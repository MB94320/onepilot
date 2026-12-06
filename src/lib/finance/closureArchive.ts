import {normalizeDocumentIdentifier} from '../business/documentReferences.ts';
import {closureReviewPeriod,type ClosureReviewKind} from './closureReviewWorkflow.ts';

export type ClosureArchiveScope={kind:ClosureReviewKind;period:string;revision:number;language:'FR'|'EN'};
export type ClosureArchiveLink={documentId:string;versionId:string;revision:number;status:'archived'};
export type ClosureArchiveReservation=Omit<ClosureArchiveLink,'status'>&{status:'reserved';bucket:'p6one-demo360-private';path:string};

export function closureArchiveScope(value:unknown):ClosureArchiveScope|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const {kind,period,revision,language}=value as Record<string,unknown>;
 if(Object.keys(value).length!==4||(kind!=='month'&&kind!=='year')||(language!=='FR'&&language!=='EN')||
    typeof period!=='string'||closureReviewPeriod(kind,period.slice(0,kind==='year'?4:7))!==period||
    typeof revision!=='number'||!Number.isSafeInteger(revision)||revision<1||revision>2147483647)return null;
 return {kind,period,revision,language};
}

export function parseClosureArchive(value:unknown,scope:ClosureArchiveScope,tenant:string):ClosureArchiveLink|ClosureArchiveReservation{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('FINANCE_REVIEW_ARCHIVE_INVALID');
 const row=value as Record<string,unknown>;
 const documentId=typeof row.documentId==='string'?normalizeDocumentIdentifier(row.documentId):null;
 const versionId=typeof row.versionId==='string'?normalizeDocumentIdentifier(row.versionId):null;
 if(!documentId||!versionId||row.revision!==scope.revision)throw Error('FINANCE_REVIEW_ARCHIVE_INVALID');
 if(row.status==='archived')return {documentId,versionId,revision:scope.revision,status:'archived'};
 const path=[tenant,documentId,versionId,'finance-closure-review.pdf'].join('/');
 if(row.status==='reserved'&&row.bucket==='p6one-demo360-private'&&row.path===path)
  return {documentId,versionId,revision:scope.revision,status:'reserved',bucket:row.bucket,path};
 throw Error('FINANCE_REVIEW_ARCHIVE_INVALID');
}

export function closureArchiveQuery(scope:ClosureArchiveScope){
 return new URLSearchParams({kind:scope.kind,period:scope.period,revision:String(scope.revision),language:scope.language});
}
