import type {EightD} from '../../lib/business/qualityRecords.ts';
import {dateDay} from '../../lib/business/calendar.ts';

export function qualityEightDEffectiveness(eightD:EightD|null){
 if(!eightD)return 'legacy';
 const {effectiveness,steps}=eightD;
 if(effectiveness.effective===null)return 'pending';
 try{dateDay(effectiveness.reviewDate);}catch{return 'incomplete';}
 if(![effectiveness.expected,effectiveness.criterion,effectiveness.result,effectiveness.verifierId,steps.d6.evidence].every(value=>value.trim()))return 'incomplete';
 return effectiveness.effective?'effective':'ineffective';
}
