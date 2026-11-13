import {p6WorkflowLabel} from './cellPresentation.ts';
/** Validation, not deduplication: distinct business views must be named at their source. */
export function p6WorkflowOptionConflicts(items:readonly {key:string;label:string;group?:string}[]){
 const keys=new Set<string>(),labels=new Set<string>();const conflicts:{key:string;kind:'key'|'label';label:string}[]=[];
 for(const item of items){const label=p6WorkflowLabel(item.label).trim().toLocaleLowerCase('fr');if(keys.has(item.key))conflicts.push({key:item.key,kind:'key',label});if(labels.has(label))conflicts.push({key:item.key,kind:'label',label});keys.add(item.key);labels.add(label);}
 return conflicts;
}
