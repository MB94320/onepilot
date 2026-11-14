import {staffingRecordId} from './staffingRecordNavigation.ts';
const calendarDay=/^\d{4}-\d{2}-\d{2}$/;

const resource360Sections=['overview','assignments','skills','history'];
export const resource360TimeDefaults={timeResourceFrom:'',timeResourceTo:'',timeResourceSection:''};

export function validResource360Period(from:string,to:string) {
 const validDay=(day:string)=>{
  if(!calendarDay.test(day))return false;
  const date=new Date(day+'T00:00:00Z');
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===day;
 };
 return validDay(from)&&validDay(to)&&from<=to&&(Date.parse(to)-Date.parse(from))/86_400_000<=366;
}

export function resource360TimeHref(orgId:string,employeeId:string,from:string,to:string,section:string){
 const resource=staffingRecordId(employeeId);
 if(!orgId||!resource||!validResource360Period(from,to)||!resource360Sections.includes(section))return null;
 const query=new URLSearchParams({tab:'entries',resource,timeResourceFrom:from,timeResourceTo:to,timeResourceSection:section});
 return `/${encodeURIComponent(orgId)}/rh/temps-activites?${query}`;
}

export function resource360TimeContext(orgId:string,search:Pick<URLSearchParams,'getAll'>,employees:readonly {id:string}[]){
 const keys=['resource',...Object.keys(resource360TimeDefaults)];
 const references=keys.map(key=>search.getAll(key));
 if(!orgId||references.some(values=>values.length!==1))return null;
 const [[value],[from],[to],[section]]=references;
 const employeeId=staffingRecordId(value);
 if(!employeeId||!employees.some(employee=>employee.id===employeeId)||!validResource360Period(from,to)||!resource360Sections.includes(section))return null;
 const query=new URLSearchParams({resource:employeeId,'resource.from':from,'resource.to':to,'resource.section':section});
 return {employeeId,from,to,returnHref:`/${encodeURIComponent(orgId)}/rh/ressources?${query}`};
}

export function resource360TimeCopy(english:boolean){
 return english
  ? {open:'View time entries for this period', period:'Resource 360 period',back:'Return to Resource 360',checking:'Checking the Resource 360 period…',unavailable:'Resource context unavailable',unavailableDetail:'The resource and period could not be confirmed. Clear this context to return to the time register.',clear:'Clear Resource 360 period'}
  : {open:'Voir les pointages de cette période',period:'Période Ressource 360',back:'Revenir à Ressource 360',checking:'Vérification de la période Ressource 360…',unavailable:'Contexte de la ressource indisponible',unavailableDetail:'La ressource et la période n’ont pas pu être confirmées. Retirez ce contexte pour revenir au registre des pointages.',clear:'Retirer la période Ressource 360'};
}
