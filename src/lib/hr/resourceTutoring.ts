export type ResourceTutoringDecision='pending'|'validated'|'with_reservations'|'rejected';
export type ResourceTutoring={objective:string;expected_knowledge:string;importance:'normal'|'important'|'critical';project_id:string|null;skill_ids:string[];decision:ResourceTutoringDecision;decision_note:string;validated_by?:string;validated_at?:string};
export const resourceTutoringDecisions={pending:'À valider',validated:'Validé',with_reservations:'Validé avec réserves',rejected:'Non validé'} as const;
/** A typed view of a checklist extension, not a Skills evaluation or task. */
export function resourceTutoring(value:unknown):ResourceTutoring|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const row=value as Record<string,unknown>;
 return {objective:String(row.objective??''),expected_knowledge:String(row.expected_knowledge??''),importance:row.importance==='critical'?'critical':row.importance==='important'?'important':'normal',project_id:typeof row.project_id==='string'?row.project_id:null,skill_ids:Array.isArray(row.skill_ids)?row.skill_ids.filter((id):id is string=>typeof id==='string'):[],decision:Object.hasOwn(resourceTutoringDecisions,String(row.decision))?row.decision as ResourceTutoringDecision:'pending',decision_note:String(row.decision_note??''),...(typeof row.validated_by==='string'?{validated_by:row.validated_by}:{}),...(typeof row.validated_at==='string'?{validated_at:row.validated_at}:{})};
}
export function resourceTutoringError(value:unknown):string|null{
 const row=resourceTutoring(value);if(!row)return null;
 if(!row.objective.trim()||!row.expected_knowledge.trim())return 'Renseignez l’objet du tutorat et les connaissances attendues.';
 if([row.objective,row.expected_knowledge,row.decision_note].some(text=>text.length>4000)||row.skill_ids.length>50)return 'Le tutorat dépasse les limites de saisie.';
 if(['with_reservations','rejected'].includes(row.decision)&&!row.decision_note.trim())return 'Précisez les réserves ou le motif de non-validation.';
 return null;
}
