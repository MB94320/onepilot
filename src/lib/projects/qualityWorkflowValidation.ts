type Row=Record<string,unknown>;

const terminalActionStatuses=new Set(['done','completed','closed']);
const governedActionSources=new Set(['risk','nonconformity','audit','capa','gate','review','requirement','project']);

/** Mirrors the local, user-visible preconditions enforced by the canonical
 * Quality command. The server remains authoritative for permissions, scope,
 * concurrency and closure signatures. */
export function qualityActionWorkflowFailures(row:Row){
 const failures:string[]=[];
 const status=String(row.status??'');
 const sourceType=String(row.source_entity_type??row.origin_type??'manual');
 const sourceId=row.source_entity_id??row.origin_id;
 const governed=governedActionSources.has(sourceType)&&(sourceType!=='gate'&&sourceType!=='review'&&sourceType!=='requirement'&&sourceType!=='project'||Boolean(sourceId));
 const proof=String(row.proof_reference??'').trim()||String(row.evidence_url??'').trim();
 if(terminalActionStatuses.has(status)&&governed&&!proof)failures.push('Ajoutez une preuve avant de terminer l’action liée.');
 if(status==='closed'&&sourceType==='nonconformity'&&['corrective','recurrence_prevention'].includes(String(row.action_category))){
  if(row.effectiveness_status!=='effective'||!String(row.effectiveness_review_date??'').match(/^\d{4}-\d{2}-\d{2}$/)||!String(row.actual_result??'').trim())failures.push('Vérifiez l’efficacité, sa date et le résultat obtenu avant la clôture corrective.');
 }
 return failures;
}

export function qualityNcClosing(row:Row,draft:Row){
 return ['closed','completed'].includes(String(draft.status))&&(!row.id||draft.status!==row.status);
}
