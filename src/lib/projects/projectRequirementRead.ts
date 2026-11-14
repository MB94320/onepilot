import type {ProjectRequirement} from '../business/projectRequirements.ts';

type Choice={id:string;label:string};
type Delivery=Choice&{task_id:string|null;validation:string;acceptance:string|null;acceptance_date:string|null;evidence:string|null};
export type ProjectRequirementRead={
 canWrite:boolean;requirements:ProjectRequirement[];people:{id:string;name:string}[];
 tasks:Choice[];deliverables:Delivery[];gates:(Choice&{target_type:string;target_id:string})[];
};
type State='denied'|'authority'|'projection'|'unknown';
export class ProjectRequirementReadError extends Error {
 readonly state:State;
 constructor(state:State){
  super(state);
  this.name='ProjectRequirementReadError';
  this.state=state;
 }
}

const object=(value:unknown):value is Record<string,unknown>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const collection=(value:unknown):value is {id:string}[]=>Array.isArray(value)&&value.every(row=>object(row)&&typeof row.id==='string'&&row.id.length>0);

export async function readProjectRequirementResponse(response:Pick<Response,'ok'|'status'|'json'>):Promise<ProjectRequirementRead>{
 const data:unknown=await response.json().catch(()=>null);
 const code=object(data)?data.error:null;
 if(!response.ok){
  if(response.status===401||response.status===403||code==='MFA_REQUIRED')throw new ProjectRequirementReadError('denied');
  if(code==='SOURCE_OF_TRUTH_UNAVAILABLE'||code==='AUTHORIZATION_BACKEND_ERROR')throw new ProjectRequirementReadError('authority');
  if(response.status>=500)throw new ProjectRequirementReadError('projection');
  throw new ProjectRequirementReadError('unknown');
 }
 if(!object(data)||typeof data.canWrite!=='boolean'||!collection(data.requirements)||!collection(data.people)||
    !collection(data.tasks)||!collection(data.deliverables)||!collection(data.gates))throw new ProjectRequirementReadError('projection');
 return data as ProjectRequirementRead;
}

export function projectRequirementReadCopy(error:unknown,english:boolean){
 const state=error instanceof ProjectRequirementReadError?error.state:'unknown';
 const copy=english?{
  denied:{title:'Project access not confirmed',description:'Check the selected organization and your Project read permission, then try again.'},
  authority:{title:'Project permission decision unavailable',description:'The application could not confirm permissions for this Project register. Retry the protected read.'},
  projection:{title:'Project requirements source unavailable',description:'The protected service could not return the complete requirements register and its references. Retry to check this project again.'},
  unknown:{title:'Project requirements could not be read',description:'The request did not complete. Retry on the same project or close the selected requirement.'},
  retry:'Retry protected read',back:'Close selected requirement',loading:'Checking requirements and permissions…',
 }:{
  denied:{title:'Accès Projet non confirmé',description:'Vérifiez l’organisation sélectionnée et votre droit de lecture Projet, puis réessayez.'},
  authority:{title:'Décision d’autorisation Projet indisponible',description:'L’application n’a pas pu confirmer les droits sur ce registre Projet. Relancez la lecture protégée.'},
  projection:{title:'Source des exigences Projet indisponible',description:'Le service protégé n’a pas renvoyé le registre complet des exigences et ses références. Réessayez pour ce projet.'},
  unknown:{title:'Lecture des exigences Projet interrompue',description:'La lecture n’a pas abouti. Réessayez sur le même projet ou fermez la sélection de l’exigence.'},
  retry:'Relancer la lecture protégée',back:'Fermer la sélection de l’exigence',loading:'Vérification des exigences et des droits…',
 };
 return {...copy[state],retry:copy.retry,back:copy.back,loading:copy.loading};
}
