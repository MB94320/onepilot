/** Keep the measured precision visible; missing progress is not a measured zero. */
export function progressPresentation(value:number|null|undefined){
 if(value==null||!Number.isFinite(value))return null;
 const bounded=Math.max(0,Math.min(100,value));
 return {value:bounded,label:`${new Intl.NumberFormat('fr-FR',{maximumFractionDigits:20}).format(bounded)} %`};
}
