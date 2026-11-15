export type SkillDecision='manager_validated'|'hr_validated';
type Assessment={id:string;employee_id:string;updated_at:string;archived_at?:unknown;status?:unknown;canonical_skill_id?:unknown;current_level:unknown;validation_status?:unknown;valid_until?:string|null};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Presentation command for the existing transactional Skills RPC. Identity,
 * authority, independent validator, timestamp and audit remain server-owned. */
export function resourceSkillDecision(row:Assessment,decision:SkillDecision,evidence:string,comment:string,level:unknown=row.current_level,validUntil:string|null|undefined=row.valid_until){
 if(!uuid.test(row.id)||!uuid.test(row.employee_id)||skillVersion(row.updated_at)===null||row.archived_at||row.status==='archived')throw Error('Évaluation active introuvable. Rechargez le registre.');
 if(typeof level!=='number'||!Number.isInteger(level)||level<0||level>4)throw Error('Un niveau actuel explicite est nécessaire.');
 if(!['manager_validated','hr_validated'].includes(decision)||!evidence.trim()||!comment.trim())throw Error('Choisissez la validation, une preuve et une justification.');
 if(validUntil){const date=new Date(validUntil+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(validUntil)||!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==validUntil)throw Error('La date de validité est invalide.');}
 if(row.validation_status===decision&&level===row.current_level&&(validUntil??null)===(row.valid_until??null))throw Error('Cette validation est déjà enregistrée.');
 return {id:row.id,expected_updated_at:row.updated_at,values:{validation_status:decision,evidence:evidence.trim(),comments:comment.trim(),...(level!==row.current_level?{current_level:level}:{}),...(validUntil!==row.valid_until?{valid_until:validUntil??null}:{})}};
}

function skillVersion(value:unknown){
 if(typeof value!=='string')return null;
 const instant=Date.parse(value);
 if(!Number.isFinite(instant))return null;
 const micros=value.match(/\.(\d{1,6})(?:Z|[+-]\d{2}:\d{2})$/)?.[1]??'';
 return BigInt(instant)*BigInt(1000)+BigInt(micros.padEnd(6,'0').slice(3,6));
}

export type SkillDecisionReadback=Assessment&{organization_id:string;validated_at:unknown;validated_by_employee_id:unknown;evidence:unknown;comments:unknown};

export function resourceSkillDecisionReadback(
 organizationId:string,before:Assessment,command:ReturnType<typeof resourceSkillDecision>,current:SkillDecisionReadback|null,
){
 const previous=skillVersion(command.expected_updated_at),revision=skillVersion(current?.updated_at),attested=skillVersion(current?.validated_at);
 if(!organizationId||!current||current.id!==command.id||command.id!==before.id||command.expected_updated_at!==before.updated_at||
    current.organization_id!==organizationId||current.employee_id!==before.employee_id||current.archived_at||current.status==='archived'||
    (before.canonical_skill_id!==undefined&&current.canonical_skill_id!==before.canonical_skill_id)||
    typeof current.validated_by_employee_id!=='string'||!uuid.test(current.validated_by_employee_id)||
    current.validated_by_employee_id.toLowerCase()===before.employee_id.toLowerCase()||
    previous===null||revision===null||attested===null||attested<=previous||revision<attested)return false;
 const values=command.values;
 const validity='valid_until' in values?values.valid_until:before.valid_until??null;
 return current.validation_status===values.validation_status&&current.current_level===(values.current_level??before.current_level)&&
  current.evidence===values.evidence&&current.comments===values.comments&&(current.valid_until??null)===validity;
}

export function resourceSkillDecisionAcknowledged(command:ReturnType<typeof resourceSkillDecision>,result:unknown){
 return Array.isArray(result)&&result.length===1&&result[0]===command.id;
}
