'use client';
import {processRaci,RaciRoles,type BusinessProcess} from '@/lib/business/processes';
import {P6DataTable} from './P6DataTable';
const raciColors={R:'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200',A:'border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-600 dark:bg-indigo-900 dark:text-indigo-100',C:'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200',I:'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-700 dark:bg-sky-950 dark:text-sky-200'};
const raciLabels={R:'Réalise',A:'Responsable final',C:'Consulté',I:'Informé'};
export function P6RaciBadge({code}:{code:keyof typeof raciLabels}){
 return <span aria-label={raciLabels[code]} title={raciLabels[code]} className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold ${raciColors[code]}`}>{code}</span>;
}
export function P6RaciMatrix({process}:{process:BusinessProcess}){
 const rows=processRaci(process);
 return <section className="space-y-2"><p className="text-xs text-slate-600 dark:text-slate-300">R : réalise · A : responsable final · C : consulté · I : informé. Un A maximum par étape ; un R requis sur les adaptations. Ce référentiel ne change ni les rôles IAM ni les affectations réelles.</p><P6DataTable label={`RACI — ${process.name}`} rows={rows} pageSize={50} exportConfig={{fileName:`p6one-raci-${process.processId.toLowerCase()}-v${process.version}`}} columns={[{key:'label',label:'Étape',value:r=>r.label,filter:{kind:'text'}},...RaciRoles.map(role=>({key:role,label:role,value:(r:typeof rows[number])=>r.assignments[role]??'—',render:(r:typeof rows[number])=>{const code=r.assignments[role];return code?<span aria-label={raciLabels[code]} title={raciLabels[code]} className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold ${raciColors[code]}`}>{code}</span>:<span>—</span>;},filter:{kind:'text' as const}}))]}/></section>;
}
