'use client';

import {P6Button,P6Drawer,P6EmptyState} from '@/components/p6/P6Primitives';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {formatP6Date,formatP6Number} from '@/lib/p6-ui/formatters';
import {resourceWeeklyTimeReview,type WeeklyTimeReviewRow} from '@/lib/hr/resourceWeeklyTimeReview';
import {hrSelectClassName,HrStatusBadge} from './HrReferenceUi';
import {ResourceDataTable} from './ResourceDataTable';

const defaults={timeReview:'',timeReviewResource:'',timeReviewWeek:''};
const statusEnglish:Record<string,string>={
  draft:'Draft',submitted:'Pending approval',manager_approved:'Approved',
  hr_approved:'Approved',approved:'Approved',rejected:'Rejected',archived:'Archived',
};

export function ResourceWeeklyTimeReview({organizationId,resources,rows}:{
  organizationId:string;
  resources:readonly {id:string;label:string}[];
  rows:readonly WeeklyTimeReviewRow[];
}){
  const english=useP6SelectorLanguage()==='EN';
  const locale=english?'en':'fr';
  const copy=(fr:string,en:string)=>english?en:fr;
  const [context,update]=useWorkspaceQuery(defaults);
  const open=context.timeReview==='open';
  const title=copy('Consulter une semaine','Review a time week');
  const unknown=copy('Non renseigné','Not provided');
  const week=open?resourceWeeklyTimeReview(rows,resources,organizationId,context.timeReviewResource,context.timeReviewWeek,new Date().toISOString().slice(0,10)):null;
  return <>
    <P6Button onClick={()=>update({timeReview:'open'})}>{title}</P6Button>
    {week&&<P6Drawer title={title} subtitle={copy('Lecture seule · pointages du périmètre filtré','Read-only · time entries in the filtered scope')}
      onClose={()=>update({timeReview:'',timeReviewResource:'',timeReviewWeek:''})} size="xl" expandable>
      <div className="flex flex-wrap gap-3">
        <label className="grid gap-1 text-xs">
          {copy('Collaborateur','Team member')}
          <select className={hrSelectClassName} value={week.resourceId}
            onChange={event=>update({timeReviewResource:event.target.value,timeReviewWeek:''})}>
            <option value="" disabled>{copy('Choisir un collaborateur autorisé','Select an authorized team member')}</option>
            {resources.map(resource=><option key={resource.id} value={resource.id}>{resource.label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs">
          {copy('Date dans la semaine','Date in the week')}
          <P6DateInput value={week.from} locale={locale}
            onValueChange={date=>update({timeReviewWeek:date})} disabled={!week.resourceId}/>
        </label>
      </div>
      {!week.resourceId
        ?<P6EmptyState title={resources.length?copy('Sélectionnez un collaborateur autorisé','Select an authorized team member'):copy('Aucun collaborateur dans ce périmètre','No team member in this scope')}/>
        :<>
          <p role="status" className="text-sm">{formatP6Date(week.from,{locale})} – {formatP6Date(week.to,{locale})}</p>
          {week.rows.length?<ResourceDataTable label={copy('Pointages de la semaine','Weekly time entries')} rows={week.rows} canExport={false} canCopy={false}
            columns={[
              {key:'date',label:copy('Date','Date'),value:row=>formatP6Date(row.date,{locale})},
              {key:'project',label:copy('Projet ou activité','Project or activity'),value:row=>row.project||unknown},
              {key:'hours',label:copy('Heures pointées','Recorded hours'),value:row=>row.hours===null?unknown:formatP6Number(row.hours,{locale})+' h'},
              {key:'status',label:copy('Statut','Status'),value:row=>english?(statusEnglish[row.status??'']??(row.status||unknown)):(row.status||unknown),
                render:row=><HrStatusBadge status={row.status} label={english?(statusEnglish[row.status??'']??(row.status||unknown)):undefined}/>},
            ]}/>
            :<P6EmptyState title={copy('Aucun pointage autorisé pour cette semaine','No authorized time entries for this week')}/>}
        </>}
    </P6Drawer>}
  </>;
}
