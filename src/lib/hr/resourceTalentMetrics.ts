type Row=Record<string,unknown>;
export function resourceReviewMetrics(rows:readonly Row[]){
 const completed=rows.filter(r=>!r.archived_at&&r.status==='completed'&&r.completed_at&&r.manager_validated_at&&r.hr_validated_at);
 const valid=completed.filter(r=>Number.isInteger(r.objective_count)&&Number.isInteger(r.completed_objective_count)&&Number(r.objective_count)>0&&Number(r.completed_objective_count)>=0&&Number(r.completed_objective_count)<=Number(r.objective_count));
 const denominator=valid.reduce((sum,r)=>sum+Number(r.objective_count),0),numerator=valid.reduce((sum,r)=>sum+Number(r.completed_objective_count),0);
 return {completed:completed.length,objectives:denominator?Math.round(numerator*1000/denominator)/10:null,numerator,denominator};
}
export function resourceTalentAlerts(kind:'skills'|'reviews',rows:readonly Row[],today:string){
 return rows.filter(r=>!r.archived_at).flatMap(row=>{
  const alerts:{row:Row;reason:string;action:string}[]=[];
  if(kind==='skills'){
   if(row.validation_status==='expired')alerts.push({row,reason:'Évaluation expirée',action:'Réévaluer la compétence'});
   if(typeof row.gap==='number'&&row.gap>0)alerts.push({row,reason:`Écart au niveau cible : ${row.gap}`,action:'Examiner le développement'});
   if(row.current_level===null)alerts.push({row,reason:'Niveau actuel non renseigné',action:'Compléter l’évaluation'});
  }else{
   if(!row.manager_employee_id)alerts.push({row,reason:'Responsable non renseigné',action:'Vérifier le rattachement canonique'});
   if(row.status!=='completed'&&typeof row.interview_date==='string'&&row.interview_date<today)alerts.push({row,reason:'Date d’entretien passée, processus non clôturé',action:'Reprendre le processus'});
   if(row.status==='completed'&&(!row.completed_at||!row.manager_validated_at||!row.hr_validated_at))alerts.push({row,reason:'Clôture sans preuves complètes',action:'Examiner l’historique serveur'});
  }
  return alerts;
 });
}
