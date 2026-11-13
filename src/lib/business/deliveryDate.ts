/** Projected current date; the initial planned commitment stays unchanged. */
export function deliveryEffectiveDate(row:{planned_date:string|null;replanned_date?:string|null}){
 return row.replanned_date??row.planned_date;
}

export function deliveryIsOverdue(row: Parameters<typeof deliveryEffectiveDate>[0] & {status: string; actual_date?: string|null}, today: string) {
 const due=deliveryEffectiveDate(row);
 return Boolean(due && due<today && !row.actual_date && !["accepted","cancelled","delivered"].includes(row.status.toLowerCase()));
}

/** Control decisions are not a transmission or a client acceptance. */
export function deliveryValidationLabel(row:{status:string;internalChecksComplete?:boolean}){
 return row.status==='DRAFT'&&row.internalChecksComplete?'Contrôles internes validés':row.status;
}
