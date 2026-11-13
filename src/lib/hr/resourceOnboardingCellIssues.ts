/** Inline feedback for the existing onboarding RPC contract. The server remains
 * authoritative for permissions, references, independent decisions and CAS. */
export function resourceOnboardingCellIssues(step:Record<string,unknown>,start:string,end:string,today:string){
 const issues:Record<string,string>={};
 const date=(value:unknown)=>{if(value==null||value==='')return null;const text=String(value),parsed=new Date(text+'T00:00:00Z');return /^\d{4}-\d{2}-\d{2}$/.test(text)&&Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===text?text:false;};
 const due=date(step.due_date),planned=date(step.planned_start_date),completed=date(step.completed_date);
 if(!String(step.label??'').trim())issues.label='Renseignez le libellé de l’étape.';
 if(due===false||(due&&(due<start||due>end)))issues.due_date='L’échéance doit appartenir à la période du plan.';
 if(planned===false||(planned&&(planned<start||planned>end||(due&&planned>due))))issues.planned_start_date='Le début doit appartenir à la période et précéder l’échéance.';
 if(completed===false||(completed&&(completed<start||completed>today||step.status!=='done')))issues.completed_date='La date réelle concerne une étape réalisée, entre le début du plan et aujourd’hui.';
 if(step.status==='done'&&step.requires_proof===true&&!String(step.proof_reference??'').trim())issues.proof_reference='Une preuve est requise pour cette étape réalisée.';
 return issues;
}
