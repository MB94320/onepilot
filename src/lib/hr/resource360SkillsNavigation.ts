import {staffingRecordId} from './staffingRecordNavigation.ts';
import {resource360TimeContext,resource360TimeHref} from './resource360TimeNavigation.ts';

export const resource360SkillsDefaults={skillResourceOrigin:'',skillResourceFrom:'',skillResourceTo:'',skillResourceSection:''};
type SkillsSearch=Pick<URLSearchParams,'getAll'>;

export function resource360SkillsHref(orgId:string,employeeId:string,from:string,to:string,section:string){
 const resource=staffingRecordId(employeeId);
 if(!resource||!resource360TimeHref(orgId,resource,from,to,section))return null;
 const query=new URLSearchParams({tab:'library',library_view:'resource',skill_resource:resource,
  skillResourceOrigin:resource,skillResourceFrom:from,skillResourceTo:to,skillResourceSection:section});
 return `/${encodeURIComponent(orgId)}/rh/competences?${query}`;
}

export function resource360SkillsReturnHref(orgId:string,search:SkillsSearch,people:readonly {id:string}[]){
 const values=['skill_resource',...Object.keys(resource360SkillsDefaults)].map(key=>search.getAll(key));
 if(values.some(value=>value.length!==1))return null;
 const [[resource],[origin],[from],[to],[section]]=values;
 if(!staffingRecordId(resource)||staffingRecordId(resource)!==staffingRecordId(origin))return null;
 const timeContext=resource360TimeContext(orgId,new URLSearchParams({resource,timeResourceFrom:from,timeResourceTo:to,timeResourceSection:section}),people);
 return timeContext?.returnHref??null;
}

export function resource360SkillsCopy(english:boolean){
 return english?{open:'Open this resource’s skills',back:'Return to Resource 360',unavailable:'The Resource 360 skills context is unavailable.'}
  :{open:'Ouvrir les compétences de cette ressource',back:'Revenir à Ressource 360',unavailable:'Le contexte Compétences de Ressource 360 est indisponible.'};
}
