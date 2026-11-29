import {dateDay} from './calendar.ts';
import {operationalStatusIsTerminal} from './taxonomies.ts';

/** Projected current date; the initial planned commitment stays unchanged. */
export function deliveryEffectiveDate(row:{planned_date:string|null;replanned_date?:string|null}){
 return row.replanned_date??row.planned_date;
}

type DeliveryTiming = {
 planned_date?: unknown;
 replanned_date?: unknown;
 actual_delivery_date?: unknown;
 actual_date?: unknown;
 accepted_date?: unknown;
 archived_at?: unknown;
 status?: unknown;
};

export function deliveryIsOverdue(row: DeliveryTiming, today: string) {
 if(row.archived_at||row.actual_delivery_date||row.actual_date||row.accepted_date||operationalStatusIsTerminal(row.status))return false;
 const due=row.replanned_date??row.planned_date;
 if(typeof due!=='string')return false;
 try{return dateDay(due)<dateDay(today);}
 catch{return false;}
}

/** Control decisions are not a transmission or a client acceptance. */
export function deliveryInternalApproval(row:{status:string;internalChecksComplete?:boolean}){
 return row.status.trim().toUpperCase()==='DRAFT'&&row.internalChecksComplete===true;
}

export function deliveryValidationLabel(row:Parameters<typeof deliveryInternalApproval>[0],locale:'fr'|'en'='fr'){
 if(!deliveryInternalApproval(row))return row.status;
 return locale==='en'?'Internal checks approved':'Contrôles internes validés';
}
