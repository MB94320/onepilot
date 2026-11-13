'use client';
import {GoldenFormSection,goldenInputClassName} from '@/components/golden/GoldenPage';
import {p6Typography} from '@/lib/p6-ui/typography';
import type {ResourceLeaveReferences} from '@/lib/hr/resourceLeaveReferences';
export function ResourceLeaveFields({value,onChange}:{value:ResourceLeaveReferences;onChange:<K extends keyof ResourceLeaveReferences>(key:K,value:ResourceLeaveReferences[K])=>void}){
 const number=(key:'paidLeaveAnnualEntitlement'|'rttEmployerAnnualEntitlement'|'rttEmployeeAnnualEntitlement'|'maximumLeaveCarryover',label:string)=><label className="block space-y-1"><span className={p6Typography.label}>{label}</span><input type="number" min="0" step="any" className={goldenInputClassName} value={value[key]} placeholder="Non renseigné" onChange={e=>onChange(key,e.target.value)}/></label>;
 const boolean=(key:'leaveProrataOnArrival'|'leaveProrataOnDeparture'|'leaveCarryoverAllowed',label:string)=><label className="block space-y-1"><span className={p6Typography.label}>{label}</span><select className={goldenInputClassName} value={value[key]===null?'':String(value[key])} onChange={e=>onChange(key,e.target.value===''?null:e.target.value==='true')}><option value="">Non renseigné</option><option value="true">Oui</option><option value="false">Non</option></select></label>;
 return <GoldenFormSection title="Références d’absence du contrat" description="Règles locales uniquement si elles sont renseignées. Aucune acquisition légale ni durée annuelle n’est déduite ; la capacité utilise les absences approuvées.">
  <label className="block space-y-1"><span className={p6Typography.label}>Début période d’acquisition</span><select className={goldenInputClassName} value={value.leaveAcquisitionStartMonth} onChange={e=>onChange('leaveAcquisitionStartMonth',e.target.value)}><option value="">Non renseigné</option>{['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'].map((month,index)=><option key={index} value={index+1}>{month}</option>)}</select></label>
  {number('paidLeaveAnnualEntitlement','Congés payés annuels')}{number('rttEmployerAnnualEntitlement','RTT employeur annuels')}{number('rttEmployeeAnnualEntitlement','RTT employé annuels')}{number('maximumLeaveCarryover','Report maximum renseigné')}
  {boolean('leaveProrataOnArrival','Prorata entrée')}{boolean('leaveProrataOnDeparture','Prorata sortie')}{boolean('leaveCarryoverAllowed','Report autorisé')}
 </GoldenFormSection>;
}
