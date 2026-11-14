'use client';
import Link from 'next/link';
import {P6Button} from '@/components/p6/P6Primitives';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import type {QualityRecordTable} from '@/lib/business/qualityRecords';
import {auditRecordHref} from '@/lib/projects/auditWorkspaceNavigation';
import {qualityActionRiskSource} from '@/lib/projects/qualityRiskNavigation';
import {qualityNcActionParent} from '@/lib/projects/qualityNcNavigation';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
type Row=Record<string,unknown>;
export function QualityRecordSourceLinks({orgId,projectId,table,row,risks,ncs,audits=[],onRecord}:{orgId:string;projectId:string;table:QualityRecordTable;row:Row;risks:Row[];ncs:Row[];audits?:{auditId:string;auditNumber:string;questionId:string;questionCode:string;ncId:string|null}[];onRecord:(table:QualityRecordTable,row:Row)=>void}){
 const english=useP6SelectorLanguage()==='EN';
 const type=String(row.source_entity_type??row.origin_type??''),sourceId=row.source_entity_id??row.origin_id;
 const actionHasRiskSource=table==='project_actions'&&(row.source_entity_type==='risk'||row.origin_type==='risk');
 const riskSource=actionHasRiskSource?qualityActionRiskSource(row,projectId,risks):type==='risk'?risks.find(r=>r.id===sourceId):undefined;
 const actionHasNcSource=table==='project_actions'&&(row.source_entity_type==='nonconformity'||row.origin_type==='nonconformity');
 const ncSource=actionHasNcSource?qualityNcActionParent(row,ncs,projectId):null;
 const riskSourceUnavailable=(actionHasRiskSource||type==='risk'&&Boolean(sourceId))&&!riskSource;
 const ncSourceUnavailable=actionHasNcSource&&!ncSource;
 const auditId=type==='audit_response'?row.origin_id:type==='audit'?sourceId:null;
 const related=table==='project_nonconformities'?audits.filter(a=>a.ncId===row.id):[];
 return <div className="flex flex-wrap gap-2">
  <Link className={goldenSecondaryButtonClassName} href={`/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId)}`}>{english?'Open project':'Ouvrir le projet'}</Link>
  {riskSource&&<P6Button onClick={()=>onRecord('project_risks',riskSource)}>{english?'View risk':'Voir le risque'} · {String(riskSource.code)}</P6Button>}
  {ncSource&&<P6Button onClick={()=>onRecord('project_nonconformities',ncSource)}>{english?'View nonconformity':'Voir la NC'} · {String(ncSource.code)}</P6Button>}
  {(riskSourceUnavailable||ncSourceUnavailable)&&
    <p className="text-xs">{english?'The source could not be confirmed in the current scope.':'L’objet source n’a pas pu être confirmé dans le périmètre actuel.'}</p>}
  {Boolean(sourceId)&&['gate','review'].includes(type)&&<Link className={goldenSecondaryButtonClassName} href={`/${encodeURIComponent(orgId)}/projects/workflow?section=reviews&reviewId=${encodeURIComponent(String(sourceId))}`}>{english?'Open source review':'Ouvrir la revue source'}</Link>}
  {Boolean(auditId)&&<Link className={goldenSecondaryButtonClassName} href={auditRecordHref(orgId,String(auditId),undefined,type==='audit_response'?String(sourceId):undefined)}>{english?(type==='audit_response'?'Open audit and source question':'Open audit'):(type==='audit_response'?'Ouvrir l’audit et la question source':'Ouvrir l’audit')}</Link>}
  {related.map(a=><Link key={`${a.auditId}-${a.questionId}`} className={goldenSecondaryButtonClassName} href={auditRecordHref(orgId,a.auditId,undefined,a.questionId)}>{a.auditNumber} · {a.questionCode}</Link>)}
 </div>;
}
