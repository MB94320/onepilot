'use client';
import Link from 'next/link';
import PageHelp from '@/components/ui/PageHelp';
import {staffingWorkflowHelp} from '@/lib/hr/staffingNeedCopy';
import {BusinessWorkflowNav} from '@/components/layout/BusinessLocalNav';
import {P6PageHeader,P6PageShell,P6CoverageNotice} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {useSearchParams} from 'next/navigation';
import {ProjectStaffingCapacityTotals} from '@/components/projects/ProjectStaffingCapacityTotals';
import {nexaDemoEmployee,nexaStaffingProject,nexaStaffingWeek,readNexaCapacityScope} from '@/lib/hr/nexaFounderRecords';
import {goldenDatasetSelectClassName,goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';

export function NexaCapacityWorkspace({orgId,view,embedded=false}:{orgId:string;view:'staffing'|'absences';embedded?:boolean}) {
  const en=useP6SelectorLanguage()==='EN';
  const copy=(fr:string,eng:string)=>en?eng:fr;
  const search=useSearchParams();
  const [,setScope]=useWorkspaceQuery({projectId:'',charge_from:'',charge_to:'',charge_period:'',charge_resource:'',resource:'',absence_from:'',absence_to:''});
  const scope=readNexaCapacityScope(search);
  const absenceOnly=view==='absences';
  const base='/'+encodeURIComponent(orgId);
  const query=new URLSearchParams({projectId:nexaStaffingProject,charge_from:scope.from,charge_to:scope.to,charge_period:'custom'});
  const other=base+'/rh/'+(absenceOnly?'charge':'absences')+'?'+query;
  const project=base+'/projects/'+nexaStaffingProject+'/ressources?'+new URLSearchParams({capacity_from:scope.from,capacity_to:scope.to});
  const initial=scope.valid?scope:nexaStaffingWeek;
  const header=<P6PageHeader title={absenceOnly?copy('Absences','Absences'):copy('Staffing & capacité','Staffing and capacity')}
      subtitle={copy('Consultation DEMO · PRJ-2026-004 · EMP-000001','DEMO read-only · PRJ-2026-004 · EMP-000001')}
      helpAction={!absenceOnly&&<PageHelp title={copy('Staffing & capacité','Staffing and capacity')} content={staffingWorkflowHelp(en?'EN':'FR')}/>}/>;
  const content=<>
    <P6CoverageNotice title={copy('Périmètre autorisé','Authorized scope')}>
      {absenceOnly
        ?copy('La projection indique les heures d’absence approuvées déduites de la capacité du projet. Les demandes et motifs individuels restent protégés.','The projection reports approved absence hours deducted from project capacity. Individual requests and reasons remain protected.')
        :copy('Les mesures couvrent le projet et la ressource de recette. La consolidation de toute l’organisation reste indisponible dans ce périmètre.','Metrics cover the demo project and resource. Organization-wide consolidation is unavailable in this scope.')}
    </P6CoverageNotice>
    <div className="flex flex-wrap gap-3">
      <label className="grid gap-1 text-xs">{copy('Projet','Project')}
        <select className={goldenDatasetSelectClassName} value={search.get('projectId')??'all'}
          onChange={event=>setScope({projectId:event.target.value})}>
          <option value="all">{copy('Tous les projets autorisés','All authorized projects')}</option>
          <option value={nexaStaffingProject}>PRJ-2026-004</option>
          {search.get('projectId')&&!['all',nexaStaffingProject].includes(search.get('projectId')!)&&
            <option value={search.get('projectId')!}>{copy('Projet hors périmètre','Project out of scope')}</option>}
        </select>
      </label>
      <label className="grid gap-1 text-xs">{copy('Ressource','Resource')}
        <select className={goldenDatasetSelectClassName} value={search.get('charge_resource')??search.get('resource')??'all'}
          onChange={event=>setScope({charge_resource:event.target.value,resource:''})}>
          <option value="all">{copy('Toutes les ressources autorisées','All authorized resources')}</option>
          <option value={nexaDemoEmployee}>EMP-000001</option>
        </select>
      </label>
    </div>
    {scope.valid
      ?<ProjectStaffingCapacityTotals key={scope.from+':'+scope.to} organizationId={orgId} projectId={nexaStaffingProject}
        initialStart={scope.from} initialEnd={scope.to} english={en} showPeriodChart={!absenceOnly} showStaffingKpis={!absenceOnly} absenceOnly={absenceOnly}
        onPeriodChange={(charge_from,charge_to)=>setScope({projectId:nexaStaffingProject,charge_from,charge_to,charge_period:'custom',absence_from:'',absence_to:''})}/>
      :<P6CoverageNotice tone="warning" title={copy('Périmètre non disponible','Scope unavailable')}
        action={<button type="button" className={goldenSecondaryButtonClassName}
          onClick={()=>setScope({projectId:nexaStaffingProject,charge_from:initial.from,charge_to:initial.to,charge_period:'custom',charge_resource:'',resource:'',absence_from:'',absence_to:''})}>
          {copy('Revenir au projet et à la semaine autorisés','Return to the authorized project and week')}
        </button>}>
        {copy('Vérifiez le projet, la ressource et les dates dans le filtre.','Check the project, resource and dates in the filter.')}
      </P6CoverageNotice>}
    <div className="flex flex-wrap gap-2">
      <Link className={goldenSecondaryButtonClassName} href={other}>{absenceOnly?copy('Voir le Staffing','View Staffing'):copy('Voir les absences déduites','View deducted absences')}</Link>
      <Link className={goldenSecondaryButtonClassName} href={project}>{copy('Voir les ressources du projet','View project resources')}</Link>
      <Link className={goldenSecondaryButtonClassName} href={base+'/rh/ressources'}>{copy('Annuaire des ressources','Resource directory')}</Link>
      <Link className={goldenSecondaryButtonClassName} href={base+'/rh/competences?tab=assessments'}>{copy('Évaluations des compétences','Skill assessments')}</Link>
      <Link className={goldenSecondaryButtonClassName} href={base+'/finance?finance_project='+nexaStaffingProject}>{copy('Finance du projet','Project finance')}</Link>
      <Link className={goldenSecondaryButtonClassName} href={base+'/pilotage?pilotage_project='+nexaStaffingProject}>{copy('Pilotage du projet','Project dashboard')}</Link>
    </div>
  </>;
  return embedded?<section aria-label={copy("Capacité DEMO limitée","Limited demo capacity")} className="space-y-4">{content}</section>
    :<P6PageShell composition={{header,selector:<BusinessWorkflowNav/>}}>{content}</P6PageShell>;
}
