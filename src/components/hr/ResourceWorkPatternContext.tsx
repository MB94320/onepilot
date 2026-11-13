type WorkSummary={weeklyHours:number;workedDays:number;averageDailyHours:number};
const number=(value:number)=>new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(value);
/** Presentation only: quantities come from the existing canonical work-pattern calculation. */
export function ResourceWorkPatternContext({summary,issue}:{summary:WorkSummary;issue?:string|null}) {
 const complete=[summary.weeklyHours,summary.workedDays,summary.averageDailyHours].every(Number.isFinite);
 return <div className="space-y-1">
  {issue&&<p role="status" className="text-amber-800 dark:text-amber-300">{issue}</p>}
  {complete?<p>Rythme de travail : <span className="font-semibold">{number(summary.weeklyHours)} h / semaine · {number(summary.workedDays)} jour{summary.workedDays>1?'s':''} travaillé{summary.workedDays>1?'s':''} · {number(summary.averageDailyHours)} h / jour</span></p>:<p>Complétez le rythme dans « Contrat & temps » pour calculer les heures de travail.</p>}
 </div>;
}
