'use client';
import Link from 'next/link';
import {CheckCircle2,Clock3,Euro,Hourglass} from 'lucide-react';
import PageHelp from '@/components/ui/PageHelp';
import {ResourceKpiCard} from './ResourceKpiCard';
import {useQuery} from '@tanstack/react-query';
import {useAuth} from '@/lib/AuthContext';
import {createClient} from '@/lib/supabase/client';
import {nexaApprovedTimeMatches,nexaStaffingProject,nexaTimeProject,readNexaFounderRecord,type NexaFounderSection} from '@/lib/hr/nexaFounderRecords';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {P6Button,P6CoverageNotice,P6Drawer,P6EmptyState,P6FilterBar,P6Loading,P6KpiGrid,P6PageHeader,P6PageShell,P6PropertyGrid} from '@/components/p6/P6Primitives';
import {BusinessWorkflowNav} from '@/components/layout/BusinessLocalNav';
import {hrInputClassName,hrSelectClassName,ResourceWorkflowSelector} from './HrReferenceUi';
import {ResourceTimeProjectHoursChart} from './ResourceChartCard';
import {resourceTimeExactMonth} from '@/lib/hr/resourceTimeProjects';
import {formatP6Currency,formatP6Date,formatP6Number} from '@/lib/p6-ui/formatters';
import {ResourceDataTable} from './ResourceDataTable';
import {ResourceWeeklyTimeReview} from './ResourceWeeklyTimeReview';
import {resourceSkillMatrixCell} from '@/lib/hr/resourceSkillMatrixPresentation';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';

function useNexaRecord<S extends NexaFounderSection>(section:S) {
  const account=useAuth().rawUser?.id;
  return useQuery({
    queryKey:['nexa-founder-individual-read',account,section],enabled:!!account,retry:false,
    queryFn:()=>readNexaFounderRecord((name,args)=>createClient().rpc(name as never,args as never),section),
  });
}

function ReadState({pending,error}:{pending:boolean;error:Error|null}) {
  const en=useP6SelectorLanguage()==='EN';
  if(pending) return <P6Loading label={en?'Checking access…':'Vérification de l’accès…'}/>;
  if(error?.message==='NEXA_PROJECTION_DENIED') return <P6EmptyState title={en?'Access restricted':'Accès restreint'}/>;
  return <P6EmptyState title={error?(en?'Source unavailable':'Source indisponible'):(en?'No record in this scope':'Aucune fiche dans ce périmètre')}/>;
}

export function NexaFounderResourceDirectory({orgId,selected,onSelect,search,onSearch}:{orgId:string;selected:string;onSelect:(id:string)=>void;search:string;onSearch:(value:string)=>void}) {
  const en=useP6SelectorLanguage()==='EN';
  const query=useNexaRecord('resource');
  if(!query.data) return <ReadState pending={query.isPending} error={query.error}/>;
  const row=query.data;
  const fullName=row.first_name+' '+row.last_name;
  const visible=[row.employee_number,fullName].some(value=>value.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const assignmentPath='/'+encodeURIComponent(orgId)+'/projects/'+nexaStaffingProject+'?'+new URLSearchParams({
    view:'team',projectStaffingAssignment:row.assignment_id,
  });
  const skillsPath='/'+encodeURIComponent(orgId)+'/rh/competences?tab=assessments';
  const availabilityPath='/'+encodeURIComponent(orgId)+'/rh/charge?'+new URLSearchParams({
    projectId:nexaStaffingProject,charge_resource:row.id,
  });
  return <>
    <P6FilterBar title={en?'Resource scope':'Périmètre Ressources'} search={search} onSearch={onSearch}
      active={Boolean(search)} onReset={()=>onSearch('')} resultCount={visible?1:0} totalCount={1}/>
    <ResourceDataTable label={en?'Resource directory':'Annuaire des ressources'} rows={visible?[row]:[]}
      canExport={false} canCopy={false} columns={[
        {key:'employee_number',label:en?'Employee number':'Matricule',value:item=>item.employee_number},
        {key:'name',label:en?'Name':'Collaborateur',value:item=>item.first_name+' '+item.last_name},
      ]}
      actions={item=><P6Button onClick={()=>onSelect(item.id)}>{en?'Open record':'Ouvrir la fiche'}</P6Button>}/>
    {visible&&selected===row.id&&<P6Drawer title={row.employee_number+' · '+fullName} onClose={()=>onSelect('')}>
      <p>{en?'Synthetic resource · read-only':'Ressource synthétique · lecture seule'}</p>
      <div className="flex flex-wrap gap-2">
        <Link href={assignmentPath} className={goldenSecondaryButtonClassName}>{en?'Open project assignment':'Ouvrir l’affectation du projet'}</Link>
        <Link href={availabilityPath} className={goldenSecondaryButtonClassName}>{en?'View authorized availability':'Voir la disponibilité autorisée'}</Link>
        <Link href={skillsPath} className={goldenSecondaryButtonClassName}>{en?'Open the skills comparison':'Ouvrir la comparaison des compétences'}</Link>
      </div>
    </P6Drawer>}
  </>;
}

export type NexaTimeFilters={search:string;status:string;resource:string;project:string;period:string;currency:string;valuation:string;coverage:string};
type NexaTimeView='entries'|'validations'|'graphs'|'alerts'|'summaries';
export function NexaFounderTimeRegister({orgId,filters,onChange,detail,onDetail,view,onViewChange}:{
  orgId:string;filters:NexaTimeFilters;onChange:(filters:NexaTimeFilters)=>void;detail:string|null;onDetail:(value:string)=>void;
  view:NexaTimeView;onViewChange:(value:NexaTimeView)=>void;
}) {
  const en=useP6SelectorLanguage()==='EN';
  const locale=en?'en':'fr';
  const copy=(fr:string,eng:string)=>en?eng:fr;
  const query=useNexaRecord('approved-time');
  const employee=useNexaRecord('resource');
  const row=query.data;
  const resource=employee.data;
  const fullName=resource?resource.first_name+' '+resource.last_name:null;
  const month=row?.activity_date.slice(0,7)??'';
  const projectKey='project:'+nexaTimeProject;
  const detailKey='summary-'+projectKey;
  const base='/'+encodeURIComponent(orgId);
  const projectCode='PRJ-2026-001';
  const money=row?.currency&&row.cost!==null?formatP6Currency(row.cost,{currency:row.currency,locale,precision:2}):copy('Indisponible','Unavailable');
  const fields={...filters,search:filters.search.trim()};
  const hasFilters=Boolean(fields.search||fields.status!=='all'||fields.project!=='all'||fields.resource!=='all'||fields.period!=='all'||fields.currency!=='all'||fields.valuation!=='all'||fields.coverage!=='all');
  const reset=()=>onChange({search:'',status:'all',resource:'all',project:'all',period:'all',currency:'all',valuation:'all',coverage:'all'});
  const matches=row!==undefined&&row!==null&&nexaApprovedTimeMatches(row,resource??null,fields);
  const views={
    entries:copy('Pointages','Time entries'),
    validations:copy('Validations','Approvals'),
    graphs:copy('Graphiques','Charts'),
    alerts:copy('Alertes','Alerts'),
    summaries:copy('Synthèses','Summaries'),
  };
  const tableColumns=[
    {key:'project',label:copy('Projet','Project'),value:()=>projectCode},
    {key:'resource',label:copy('Ressource','Resource'),value:()=>resource?.employee_number??copy('Accès restreint','Access restricted')},
    {key:'date',label:copy('Date d’activité','Activity date'),value:()=>row?formatP6Date(row.activity_date,{locale}):''},
    {key:'hours',label:copy('Heures approuvées','Approved hours'),value:()=>row?formatP6Number(row.hours,{locale,precision:row.hours%1===0?0:2})+' h':''},
    {key:'cost',label:copy('Coût historisé','Recorded cost'),value:()=>money},
  ];
  const links=<div className="flex flex-wrap gap-2">
    <Link className={goldenSecondaryButtonClassName} href={base+'/finance?'+new URLSearchParams({finance_view:'analyses',finance_project:nexaTimeProject,finance_year:month.slice(0,4),time_cost_month:month})}>{copy('Ouvrir Finance','Open Finance')}</Link>
    <Link className={goldenSecondaryButtonClassName} href={base+'/pilotage?'+new URLSearchParams({pilotage_project:nexaTimeProject,pilotage_year:month.slice(0,4),time_cost_month:month})}>{copy('Ouvrir Pilotage','Open Executive Dashboard')}</Link>
  </div>;
  return <P6PageShell composition={{
    header:<P6PageHeader title={copy('Temps et activités','Time and activities')}
      subtitle={copy('Consultation DEMO · pointage approuvé et coût historisé','DEMO read-only · approved time and recorded cost')}
      actions={!query.isFetching&&!query.isError&&!employee.isFetching&&!employee.isError&&row&&resource&&
        <ResourceWeeklyTimeReview organizationId={orgId}
          resources={fields.resource==='all'||fields.resource===resource.id?[{id:resource.id,label:resource.employee_number+' · '+fullName}]:[]}
          rows={matches?[{id:row.id,organizationId:orgId,resourceId:resource.id,date:row.activity_date,project:projectCode,hours:row.hours,status:'approved'}]:[]}/>}
      helpAction={<PageHelp title={copy('Temps et activités','Time and activities')} content={{
        objective:copy('Retrouver un pointage approuvé et son coût historisé.','Find an approved time entry and its recorded cost.'),
        audience:[copy('Consultation Founder DEMO','Founder DEMO read-only view')],
        whenToUse:[copy('Contrôler la valorisation du projet sur un mois précis.','Review a project’s recorded costs for a specific month.')],
        whyItMatters:copy('Le coût historisé reste indépendant des taux RH actuels.','The recorded cost does not depend on current HR rates.'),
        howToRead:[copy('Filtrez par projet, ressource ou mois. Ouvrez une ligne pour lire le détail.','Filter by project, resource or month. Open a row to see its details.')],
        recommendedActions:[copy('Ouvrez Consulter une semaine pour retrouver les heures approuvées de la ressource autorisée. La saisie hebdomadaire et les validations nécessitent une session métier habilitée.','Open Review a time week to view the approved hours for the authorized resource. Weekly entry and approvals require an authorized business session.')],
        commonMistakes:[copy('Les heures en attente ne sont pas couvertes par cette lecture.','Pending hours are outside this read scope.')],
        practicalExample:copy('Sélectionnez novembre 2026 et PRJ-2026-001.','Select November 2026 and PRJ-2026-001.'),
      }}/>}/>,
    kpis:<P6KpiGrid>
      <ResourceKpiCard icon={Clock3} label={copy('Heures réalisées','Actual hours')} description={copy('Total de toutes les heures saisies.','Total for all time entries.')} value={null}/>
      <ResourceKpiCard icon={Hourglass} label={copy('Heures en attente','Pending hours')} description={copy('Pointages soumis à validation, hors de la projection autorisée.','Entries pending approval, outside the authorized projection.')} value={null}/>
      <ResourceKpiCard icon={CheckCircle2} label={copy('Heures approuvées','Approved hours')} meaning="completed"
        description={copy('Ligne approuvée dans le périmètre filtré.','Approved entry in the filtered scope.')}
        value={matches&&row?formatP6Number(row.hours,{locale})+' h':null}/>
      <ResourceKpiCard icon={Euro} label={copy('Coût valorisé','Recorded cost')}
        description={copy('Montant et devise historisés sur le pointage.','Amount and currency stored on the time entry.')}
        value={matches&&row&&row.cost!==null&&row.currency?money:null}/>
    </P6KpiGrid>,
    selector:<><BusinessWorkflowNav/>
      <ResourceWorkflowSelector<NexaTimeView> label={copy('Espace Temps','Time workspace')} value={view} onChange={onViewChange}
        items={(Object.keys(views) as NexaTimeView[]).map(key=>({key,label:views[key]}))}/>
    </>,
    scope:row?<P6FilterBar title={copy('Périmètre des pointages','Time entry scope')} search={filters.search}
      onSearch={search=>onChange({...filters,search})} active={hasFilters} onReset={reset}
      resultCount={matches?1:0} totalCount={1}>
      <label className="grid gap-1 text-xs">{copy('Projet','Project')}
        <select className={hrSelectClassName} value={filters.project} onChange={e=>onChange({...filters,project:e.target.value})}>
          <option value="all">{copy('Tous les projets autorisés','All authorized projects')}</option>
          <option value={projectKey}>{projectCode}</option>
          {filters.project!=='all'&&filters.project!==projectKey&&<option value={filters.project}>{copy('Projet hors périmètre','Project out of scope')}</option>}
        </select>
      </label>
      <label className="grid gap-1 text-xs">{copy('Ressource','Resource')}
        <select className={hrSelectClassName} value={filters.resource} onChange={e=>onChange({...filters,resource:e.target.value})}>
          <option value="all">{copy('Toutes les ressources autorisées','All authorized resources')}</option>
          {resource&&<option value={resource.id}>{resource.employee_number} · {fullName}</option>}
          {filters.resource!=='all'&&filters.resource!==resource?.id&&<option value={filters.resource}>{copy('Ressource hors périmètre','Resource out of scope')}</option>}
        </select>
      </label>
      <label className="grid gap-1 text-xs">{copy('Mois des pointages','Time entry month')}
        <input className={hrInputClassName} type="month" value={resourceTimeExactMonth(filters.period)??''}
          onChange={e=>onChange({...filters,period:e.target.value?'month:'+e.target.value:'all'})}/>
      </label>
      {filters.period!=='all'&&!resourceTimeExactMonth(filters.period)&&<P6Button onClick={()=>onChange({...filters,period:'all'})}>{copy('Retirer le filtre de période','Clear period filter')}</P6Button>}
    </P6FilterBar>:undefined,
  }}>
    <P6CoverageNotice title={copy('Lecture limitée aux pointages autorisés','Authorized time entries only')}>
      {copy('Ce registre présente les éléments de recette accessibles. La valorisation est celle enregistrée à la date du pointage.','This register shows the available demo records. The cost uses the valuation stored on the entry date.')}
    </P6CoverageNotice>
    {view!=='entries'&&view!=='graphs'?
      <P6EmptyState title={views[view]} description={copy('La projection DEMO couvre uniquement les pointages approuvés. Une session métier habilitée est requise pour consulter ce sous-espace.','The DEMO projection covers approved time entries only. This view requires an authorized business session.')}
        action={<P6Button onClick={()=>onViewChange('entries')}>{copy('Revenir aux pointages','Back to time entries')}</P6Button>}/>
      :!row?<ReadState pending={query.isPending} error={query.error}/>
      :!matches?<P6EmptyState title={copy('Aucun pointage dans les filtres sélectionnés','No time entries match these filters')}
        action={<P6Button onClick={reset}>{copy('Réinitialiser les filtres','Reset filters')}</P6Button>}/>
      :view==='graphs'?<>
        <ResourceTimeProjectHoursChart title={copy('Heures approuvées par projet','Approved hours by project')}
          description={copy('Pointages approuvés dans le périmètre filtré.','Approved time entries in the filtered scope.')}
          points={[{name:projectCode,hours:row.hours}]} allowDataTransfer={false}/>
        {links}
      </>:<>
        <ResourceDataTable label={copy('Pointages approuvés','Approved time entries')} rows={[row]} canCopy={false} canExport={false}
          columns={tableColumns} actions={()=> <P6Button onClick={()=>onDetail(detailKey)}>{copy('Voir le pointage','View time entry')}</P6Button>}/>
        {links}
        {detail===detailKey&&<P6Drawer title={copy('Pointage approuvé','Approved time entry')} subtitle={projectCode} onClose={()=>onDetail('')}>
          <P6PropertyGrid columns={2} items={tableColumns.map(column=>({label:column.label,value:column.value()}))}/>
          {links}
        </P6Drawer>}
      </>}
  </P6PageShell>;
}

export function NexaFounderSkillsAssessment({orgId,catalog,search}:{orgId:string;catalog:readonly {id:string;name:string}[];search:string}) {
  const en=useP6SelectorLanguage()==='EN';
  const assessment=useNexaRecord('skill');
  const resource=useNexaRecord('resource');
  if(!assessment.data||!resource.data) return <ReadState pending={assessment.isPending||resource.isPending} error={assessment.error??resource.error}/>;
  const row=assessment.data;
  const employee=resource.data;
  const skill=catalog.find(item=>item.id===row.canonical_skill_id);
  if(!skill||employee.id!==row.employee_id) return <ReadState pending={false} error={Error('NEXA_PROJECTION_UNAVAILABLE')}/>;
  const person=employee.employee_number+' · '+employee.first_name+' '+employee.last_name;
  const matches=[person,skill.name].some(value=>value.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const comparison=resourceSkillMatrixCell(row,'gap',row.required_level,false,undefined,en?'en':'fr',true);
  const href='/'+encodeURIComponent(orgId)+'/projects/'+nexaStaffingProject+'/ressources?resource_projection=skills&matrix_dimension=gap';
  return <ResourceDataTable label={en?'Skill assessments':'Évaluations des compétences'} rows={matches?[row]:[]}
    canExport={false} canCopy={false} columns={[
      {key:'employee',label:en?'Resource':'Ressource',value:()=>person},
      {key:'skill',label:en?'Skill':'Compétence',value:()=>skill.name},
      {key:'gap',label:en?'Requirement comparison':'Comparaison au besoin',value:()=>comparison.label},
    ]} actions={()=> <Link className={goldenSecondaryButtonClassName} href={href}>{en?'Open the project skills matrix':'Ouvrir la matrice du projet'}</Link>}/>;
}
