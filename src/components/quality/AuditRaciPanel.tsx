'use client';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {P6RaciBadge} from '@/components/p6/P6RaciMatrix';
import {P6Button,P6EmptyState} from '@/components/p6/P6Primitives';
import {auditRaciMatrices,type RaciSnapshot} from '@/lib/projects/auditRaciMatrix';
export type AuditRaciSnapshot=RaciSnapshot;
const legend='A : décide / responsabilité finale · R : réalise · C : consulté / contribue · I : informé. Une combinaison A/R reste dans la même cellule. Aucun droit IAM ni aucune personne ne sont attribués.';
function Assignment({codes}:{codes:string}){
 if(!codes)return <span aria-label="Aucune attribution capturée">—</span>;
 if(!/^[RACI]+$/.test(codes))return <span>{codes}</span>;
 return <span className="inline-flex flex-wrap gap-1" aria-label={`Responsabilités ${codes.split('').join('/')} capturées`}>{codes.split('').map((code,index)=><P6RaciBadge key={`${code}-${index}`} code={code as 'R'|'A'|'C'|'I'}/>)}</span>;
}
export function AuditRaciPanel({snapshot,themeOrder,themeName,auditNumber,onCapture,disabled}:{snapshot:AuditRaciSnapshot|null;themeOrder:number;themeName:string;auditNumber:string;onCapture:()=>void;disabled:boolean}){
 if(!snapshot)return <P6EmptyState title="RACI du référentiel non encore capturé" description="L’audit conserve sa version de questions V1. Une capture explicite ajoute le complément RACI P6ONE V1 daté, sans réécrire le référentiel ni affecter automatiquement des personnes." action={<P6Button disabled={disabled} disabledReason="Le droit d’écriture est requis ; un audit validé ou clos reste immuable." onClick={onCapture}>Capturer le RACI P6ONE V1</P6Button>}/>;
 const matrices=auditRaciMatrices(snapshot,themeOrder);
 if(!matrices.length)return <P6EmptyState title="RACI non disponible pour ce thème" description="Aucune responsabilité n’est inventée depuis un thème voisin."/>;
 return <div className="space-y-3"><p className="text-xs text-slate-500 dark:text-slate-400">RACI P6ONE V{snapshot.version}. Les responsabilités du snapshot sont conservées ; la présentation matricielle ne réécrit aucun historique.</p>{matrices.map(matrix=><div key={matrix.key} className="space-y-2">
  <P6DataTable label={`RACI P6ONE · ${themeName}${matrix.label?` · ${matrix.label}`:''}`} rows={matrix.rows} legend={legend} heightMode="content" minWidthClassName={matrix.roles.length>6?'min-w-[1360px]':'min-w-[960px]'} exportConfig={{fileName:`p6one-audit-${auditNumber}-raci-${themeOrder}-${matrix.key}`}} pageSize={50} columns={[
   {key:'practice',label:'Pratique',value:row=>row.practice,cellClassName:'min-w-80 max-w-96 whitespace-normal',filter:{kind:'text'}},
   ...matrix.roles.map(role=>({key:role,label:role,value:(row:typeof matrix.rows[number])=>row.assignments[role]||'—',render:(row:typeof matrix.rows[number])=><Assignment codes={row.assignments[role]??''}/>,cellClassName:'min-w-24 text-center',headerClassName:'[&>div]:flex-wrap [&>div]:gap-1 [&>div>button]:w-full [&_button]:whitespace-normal',filter:{kind:'text' as const}})),
  ]}/>
  {matrix.anomalies.length>0&&<details className="text-xs text-amber-700 dark:text-amber-300"><summary className="cursor-pointer">{matrix.anomalies.length} répartition(s) source atypique(s) conservée(s)</summary><ul className="mt-2 list-inside list-disc space-y-1">{matrix.anomalies.map(item=><li key={item.id}>{item.practice} : {item.accountable} rôle(s) A, {item.responsible} rôle(s) R. À gouverner dans l’adaptation projet ; aucune lettre ajoutée.</li>)}</ul></details>}
 </div>)}<p className="text-xs text-slate-500 dark:text-slate-400">Les affectations WBS réelles restent dans le registre RACI canonique du projet. Le référentiel décrit des rôles métier, pas des affectations de personnes.</p></div>;
}
