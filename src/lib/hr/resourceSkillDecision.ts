export type SkillDecision='manager_validated'|'hr_validated';
type Assessment={id:string;employee_id:string;updated_at:string;archived_at?:unknown;current_level:unknown;validation_status?:unknown;valid_until?:string|null};
/** Presentation command for the existing transactional Skills RPC. Identity,
 * authority, independent validator, timestamp and audit remain server-owned. */
export function resourceSkillDecision(row:Assessment,decision:SkillDecision,evidence:string,comment:string,level:unknown=row.current_level,validUntil:string|null|undefined=row.valid_until){
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 if(!uuid.test(row.id)||!uuid.test(row.employee_id)||!row.updated_at||row.archived_at)throw Error('Évaluation active introuvable. Rechargez le registre.');
 if(typeof level!=='number'||!Number.isInteger(level)||level<0||level>4)throw Error('Un niveau actuel explicite est nécessaire.');
 if(!['manager_validated','hr_validated'].includes(decision)||!evidence.trim()||!comment.trim())throw Error('Choisissez la validation, une preuve et une justification.');
 if(validUntil){const date=new Date(validUntil+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(validUntil)||!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==validUntil)throw Error('La date de validité est invalide.');}
 if(row.validation_status===decision&&level===row.current_level&&(validUntil??null)===(row.valid_until??null))throw Error('Cette validation est déjà enregistrée.');
 return {id:row.id,expected_updated_at:row.updated_at,values:{validation_status:decision,evidence:evidence.trim(),comments:comment.trim(),...(level!==row.current_level?{current_level:level}:{}),...(validUntil!==row.valid_until?{valid_until:validUntil??null}:{})}};
}
