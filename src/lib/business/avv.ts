/** AVV uses canonical requirements, Risk and Skill Need records, not PTF prose. */
export const avvOperations=['SAVE_AVV_REQUIREMENT','SAVE_AVV_RISK','SAVE_AVV_SKILL_NEED'] as const;
export type AvvOperation=typeof avvOperations[number];
export const avvErrors:Record<string,string>={AVV_STALE_REVISION:'Cet objet a changé. Rechargez le dossier avant de modifier.',REVIEWED_AVV_IMMUTABLE:'Le dossier AVV est déjà décidé. Les objets transmis restent consultables ; ne réécrivez pas la base approuvée.',IMMUTABLE_AVV_ORIGIN:'Le rattachement d’origine AVV ne peut pas être remplacé.'};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isAvvWorkDate(value:unknown):value is string{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith('0000-'))return false;
 const date=new Date(value+'T00:00:00Z');
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
}
export function validateAvvPayload(operation:AvvOperation,payload:Record<string,unknown>){
 const common=['id','revision'];
 const keys=operation==='SAVE_AVV_REQUIREMENT'?['title','description','acceptanceCriteria','sourceReference']:operation==='SAVE_AVV_RISK'?['title','description','probability','impact','mitigationPlan','reviewDate']:['skillId','requiredLevel','minimumPeople','plannedHours','justification','plannedStartDate','plannedEndDate'];
 if(Object.keys(payload).some(key=>![...common,...keys].includes(key)))throw Error('VALIDATION_ERROR');
 if(payload.id!==undefined&&(!uuid.test(String(payload.id))||!Number.isInteger(payload.revision)||Number(payload.revision)<1))throw Error('VALIDATION_ERROR');
 for(const key of keys.filter(key=>!['probability','impact','requiredLevel','minimumPeople','plannedHours'].includes(key))){
  if(payload[key]!==undefined&&(typeof payload[key]!=='string'||String(payload[key]).length>5000))throw Error('VALIDATION_ERROR');
 }
 const required=operation==='SAVE_AVV_REQUIREMENT'?['title','acceptanceCriteria','sourceReference']:operation==='SAVE_AVV_RISK'?['title','mitigationPlan']:['skillId'];
 if(required.some(key=>typeof payload[key]!=='string'||!String(payload[key]).trim()))throw Error('VALIDATION_ERROR');
 if(operation==='SAVE_AVV_RISK'&&['probability','impact'].some(key=>!Number.isInteger(payload[key])||Number(payload[key])<1||Number(payload[key])>4))throw Error('VALIDATION_ERROR');
 if(operation==='SAVE_AVV_SKILL_NEED'&&(!uuid.test(String(payload.skillId))||!Number.isInteger(payload.requiredLevel)||Number(payload.requiredLevel)<0||Number(payload.requiredLevel)>4||!Number.isInteger(payload.minimumPeople)||Number(payload.minimumPeople)<1||Number(payload.minimumPeople)>1000||typeof payload.plannedHours!=='number'||!Number.isFinite(payload.plannedHours)||payload.plannedHours<=0))throw Error('VALIDATION_ERROR');
 if(operation==='SAVE_AVV_SKILL_NEED'&&('plannedStartDate' in payload||'plannedEndDate' in payload)){
  const {plannedStartDate:start,plannedEndDate:end}=payload;
  if(!(start===''&&end==='')&&(!isAvvWorkDate(start)||!isAvvWorkDate(end)||start>end))throw Error('VALIDATION_ERROR');
 }
 if(payload.reviewDate&&(!/^\d{4}-\d{2}-\d{2}$/.test(String(payload.reviewDate))||Number.isNaN(Date.parse(String(payload.reviewDate)))))throw Error('VALIDATION_ERROR');
 return payload;
}
