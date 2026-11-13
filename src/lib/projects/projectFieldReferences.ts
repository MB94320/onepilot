import {projectStatusSemantic} from './projectSemantics.ts';

/** Shared UI/validation catalogues. Existing stored codes and historical values are preserved. */
const lifecycle=['draft','open','todo','planned','active','in_progress','pending','on_hold','blocked','review','done','completed','closed','cancelled','archived'];
export const projectFieldReferences={
 project_tasks:{status:lifecycle.map(value=>({value,label:projectStatusSemantic(value).label})),task_type:[{value:'delivery',label:'Livraison'},{value:'analysis',label:'Analyse'},{value:'design',label:'Conception'},{value:'build',label:'Réalisation'},{value:'test',label:'Test / vérification'},{value:'run',label:'Exploitation'},{value:'support',label:'Support'},{value:'management',label:'Pilotage'},{value:'quality',label:'Qualité'},{value:'other',label:'Autre'}]},
 project_milestones:{status:lifecycle.map(value=>({value,label:projectStatusSemantic(value).label})),milestone_type:[{value:'delivery',label:'Livraison'},{value:'gate',label:'Gate'},{value:'review',label:'Revue'},{value:'contractual',label:'Contractuel'},{value:'billing',label:'Facturation'},{value:'other',label:'Autre'}]},
 project_deliverables:{status:lifecycle.map(value=>({value,label:projectStatusSemantic(value).label})),deliverable_type:[{value:'document',label:'Document'},{value:'report',label:'Rapport'},{value:'software',label:'Logiciel'},{value:'hardware',label:'Matériel'},{value:'service',label:'Prestation'},{value:'other',label:'Autre'}]},
} as const;
export function projectFieldOptions(table:string,key:string,current?:unknown){
 const fields=(projectFieldReferences as Record<string,Record<string,readonly {value:string;label:string}[]>>)[table];
 const choices=fields?.[key];if(!choices)return null;
 const selected=choices.find(item=>item.value===String(current??'')),labels=new Set<string>();
 return choices.filter(item=>{if(selected&&item.label===selected.label&&item.value!==selected.value)return false;if(labels.has(item.label))return false;labels.add(item.label);return true;});
}
