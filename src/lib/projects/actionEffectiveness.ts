/** A declared conformity is not an effectiveness verification. Unknown stays unknown. */
export function actionEffectiveness(rows:readonly {status?:unknown;effectiveness_status?:unknown}[]){
 const closed=rows.filter(row=>['done','closed','completed'].includes(String(row.status)));
 const verified=closed.filter(row=>['effective','ineffective'].includes(String(row.effectiveness_status)));
 const effective=verified.filter(row=>row.effectiveness_status==='effective').length;
 return {rate:verified.length?effective/verified.length*100:null,verified:verified.length,unverified:closed.length-verified.length};
}
