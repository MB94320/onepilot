'use client';
import Link from 'next/link';
import {P6Button} from '@/components/p6/P6Primitives';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import type {QualityRecordTable} from '@/lib/business/qualityRecords';
import {auditRecordHref} from '@/lib/projects/auditWorkspaceNavigation';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
type Row=Record<string,unknown>;
export function QualityRecordSourceLinks({orgId,projectId,table,row,risks,ncs,audits=[],onRecord}:{orgId:string;projectId:string;table:QualityRecordTable;row:Row;risks:Row[];ncs:Row[];audits?:{auditId:string;auditNumber:string;questionId:string;questionCode:string;ncId:string|null}[];onRecord:(table:QualityRecordTable,row:Row)=>void}){
 const english=useP6SelectorLanguage()==='EN';
 const type=String(row.source_entity_type??row.origin_type??''),sourceId=row.source_entity_id??row.origin_id;
 const source=type==='risk'?risks.find(r=>r.id===sourceId):type==='nonconformity'?ncs.find(r=>r.id===sourceId):undefined;
 const auditId=type==='audit_response'?row.origin_id:type==='audit'?sourceId:null;
 const related=table==='project_nonconformities'?audits.filter(a=>a.ncId===row.id):[];
 return <div className="flex flex-wrap gap-2">
  <Link className={goldenSecondaryButtonClassName} href={`/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId)}`}>{english?'Open project':'Ouvrir le projet'}</Link>
  {source&&<P6Button onClick={()=>onRecord(type==='risk'?'project_risks':'project_nonconformities',source)}>{english?(type==='risk'?'View risk':'View nonconformity'):(type==='risk'?'Voir le risque':'Voir la NC')} · {String(source.code)}</P6Button>}
  {Boolean(sourceId)&&['risk','nonconformity'].includes(type)&&!source&&<p className="text-xs">{english?'The source is unavailable under current permissions.':'L’objet source est indisponible sous les droits actuels.'}</p>}
  {Boolean(sourceId)&&['gate','review'].includes(type)&&<Link className={goldenSecondaryButtonClassName} href={`/${encodeURIComponent(orgId)}/projects/workflow?section=reviews&reviewId=${encodeURIComponent(String(sourceId))}`}>{english?'Open source review':'Ouvrir la revue source'}</Link>}
  {Boolean(auditId)&&<Link className={goldenSecondaryButtonClassName} href={auditRecordHref(orgId,String(auditId),undefined,type==='audit_response'?String(sourceId):undefined)}>{english?(type==='audit_response'?'Open audit and source question':'Open audit'):(type==='audit_response'?'Ouvrir l’audit et la question source':'Ouvrir l’audit')}</Link>}
  {related.map(a=><Link key={`${a.auditId}-${a.questionId}`} className={goldenSecondaryButtonClassName} href={auditRecordHref(orgId,a.auditId,undefined,a.questionId)}>{a.auditNumber} · {a.questionCode}</Link>)}
 </div>;
}
