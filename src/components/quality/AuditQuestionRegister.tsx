'use client';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {P6Button,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import type {AuditQuestionRegisterRow} from '@/lib/projects/auditQuestionRegister';

export function AuditQuestionRegister({rows,auditNumber,onOpen}:{rows:AuditQuestionRegisterRow[];auditNumber:string;onOpen:(question:Record<string,unknown>)=>void}){
 const text={kind:'text'} as const,choice={kind:'status'} as const;
 return <P6DataTable label="Registre exhaustif des questions" rows={rows} pageSize={25} stickyFirst exportConfig={{fileName:`p6one-audit-${auditNumber}-questions`}} columns={[
  {key:'code',label:'ID question',value:r=>r.code,filter:text},
  {key:'domain',label:'Domaine',value:r=>r.domain,filter:choice},
  {key:'theme',label:'Thème',value:r=>r.theme,filter:choice},
  {key:'title',label:'Question',value:r=>r.title,filter:text,cellClassName:'min-w-80 whitespace-normal'},
  {key:'criticality',label:'Criticité',value:r=>r.criticality,filter:choice},
  {key:'applicability',label:'Applicabilité',value:r=>r.applicability,filter:choice},
  {key:'answer',label:'Réponse',value:r=>r.answer,filter:choice},
  {key:'conformity',label:'Conformité',value:r=>r.conformity,filter:choice,render:r=><P6SemanticBadge label={r.conformity} tone={r.conformityState==='conform'?'success':r.conformityState==='partial'?'warning':r.conformityState==='nonconform'||r.conformityState==='blocked'?'danger':'neutral'}/>},
  {key:'comment',label:'Commentaire',value:r=>r.comment,filter:text},
  {key:'evidence',label:'Preuve',value:r=>r.evidence,filter:text},
  {key:'finding',label:'Constat',value:r=>r.finding,filter:text},
  {key:'nc',label:'NC',value:r=>r.nc,filter:text},
  {key:'actions',label:'Actions liées',value:r=>r.actions,filter:{kind:'number'}},
  {key:'openActions',label:'Actions ouvertes',value:r=>r.openActions,filter:{kind:'number'}},
  {key:'owner',label:'Responsable',value:r=>r.owner,filter:choice},
  {key:'auditor',label:'Auditeur',value:r=>r.auditor,filter:choice},
  {key:'workflow',label:'Statut validation',value:r=>r.workflow,filter:choice},
  {key:'reevaluation',label:'À réévaluer',value:r=>r.reevaluation,filter:choice},
  {key:'overdue',label:'Action en retard',value:r=>r.overdue,filter:choice},
  {key:'reviewedAt',label:'Dernière revue',value:r=>r.reviewedAt,render:r=>formatP6Date(r.reviewedAt),filter:{kind:'date'}},
 ]} onSelect={r=>onOpen(r.question)} actions={r=><P6Button onClick={()=>onOpen(r.question)}>Ouvrir la question</P6Button>}/>;
}
