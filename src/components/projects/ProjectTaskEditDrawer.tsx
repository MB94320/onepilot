"use client";

import { goldenInputClassName } from "@/components/golden/GoldenPage";

import { useMemo, useState } from "react";
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';

import {
  HrInfo,
  hrInputClassName,
  hrSelectClassName,
} from "@/components/hr/HrReferenceUi";
import { mutateProjectRecord } from "@/lib/projects/projectMutations";
import { GoldenDrawer } from "@/components/golden/GoldenPage";
import { GoldenFormActions } from "@/components/golden/GoldenForms";
import { useP6CanonicalDirtyGuard } from "@/components/p6/useP6DirtyGuard";
import { P6DateInput } from "@/components/p6/P6DateInput";
import {P6Button,P6CoverageNotice} from '@/components/p6/P6Primitives';
import { taskEditPatch } from '@/lib/projects/taskEditPatch';
import {taskDependencyAvailability,taskDependencyBaseline,taskDependencyCycleCandidates,taskDependencyPatch,taskDependencyTypes,type TaskDependencyParameters} from '@/lib/projects/taskDependencies';
import { qualitySelectOptions } from '@/lib/business/taxonomies';
import { projectStatusSemantic } from '@/lib/projects/projectSemantics';
import { projectFieldOptions } from '@/lib/projects/projectFieldReferences';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Dynamic Supabase rows bridge legacy and canonical schemas.
type DynamicValue = any;
type AnyRow = Record<string, DynamicValue>;

export default function ProjectTaskEditDrawer({
  task,
  organizationId,
  employees,
  tasks,
  dependencies,
  onClose,
  onSaved,
}: {
  task: AnyRow;
  organizationId: string;
  employees: AnyRow[];
  tasks: AnyRow[];
  dependencies: AnyRow[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const english=useP6SelectorLanguage()==='EN';
  const scopeEdges=useMemo(()=>dependencies.filter(row=>row.organization_id===organizationId&&row.project_id===task.project_id),
    [dependencies,organizationId,task.project_id]);
  const cycleCandidates=useMemo(()=>taskDependencyCycleCandidates(String(task.id),scopeEdges),[task.id,scopeEdges]);
  const [initialLinks]=useState(()=>taskDependencyBaseline(scopeEdges.filter(row=>row.successor_task_id===task.id).map(row=>({id:String(row.id),predecessor_task_id:String(row.predecessor_task_id),dependency_type:String(row.dependency_type),lag_days:Number(row.lag_days),is_critical:Boolean(row.is_critical)}))));
  const [initialUpdatedAt]=useState(()=>String(task.updated_at??''));
  const currentPredecessors=initialLinks.map(link=>link.predecessor_task_id);
  const [linkEdits,setLinkEdits]=useState<Record<string,TaskDependencyParameters>>({});
  const [values, setValues] = useState({
    name: String(task.name || ""),
    description: String(task.description || ""),
    wbs_code: String(task.wbs_code || ""),
    deliverable_reference: String(task.deliverable_reference || ""),
    owner: String(task.assignee_employee_id || ""),
    start_date: String(task.start_date || "").slice(0, 10),
    due_date: String(task.due_date || "").slice(0, 10),
    planned_hours: String(task.planned_hours || 0),
    actual_hours: String(task.actual_hours ?? ''),
    remaining_hours: String(task.remaining_hours ?? ''),
    progress_percent: String(task.progress_percent || 0),
    status: String(task.status || "todo"),
    task_type: String(task.task_type || 'delivery'),
    priority: String(task.priority ?? 'normal'),
    milestone: String(task.task_kind) === "milestone",
    critical: Boolean(task.is_critical),
    comments: String(task.acceptance_criteria || ""),
  });
  const [predecessors, setPredecessors] =
    useState<string[]>(currentPredecessors);
  const [saving, setSaving] = useState(false);
  const [initialValues] = useState(values);
  const dependencyPatch=taskDependencyPatch(initialLinks,predecessors,linkEdits);
  const {candidates,unavailable,availablePredecessors}=taskDependencyAvailability(organizationId,String(task.project_id),String(task.id),tasks,predecessors);
  const dependencyRepairRequired=dependencyPatch.dependencies!==undefined&&unavailable.length>0;
  const repairReason=english?'Remove the unavailable predecessors before changing dependency links.':'Retirez les prédécesseurs indisponibles avant de modifier les liens.';
  const dirty = JSON.stringify(values) !== JSON.stringify(initialValues) || dependencyPatch.dependencies!==undefined;
  const cycleReason=english?'This task is already downstream. Using it as a predecessor would create a dependency cycle.'
    :'Cette tâche est déjà en aval. L’ajouter comme prédécesseur créerait un cycle de dépendances.';
  const createsCycle=predecessors.some(id=>!currentPredecessors.includes(id)&&cycleCandidates.has(id.toLowerCase()));
  const { canDiscard, confirmation } = useP6CanonicalDirtyGuard(dirty, saving);
  const cancel = () => { void canDiscard().then(allowed => { if (allowed) onClose(); }); };
  const set = (key: keyof typeof values, value: string | boolean) =>
    setValues((current) => ({ ...current, [key]: value }));
  async function save() {
    if(saving||createsCycle||dependencyRepairRequired)return;
    setSaving(true);
    try {
      const patch = taskEditPatch(initialValues,values);
      await mutateProjectRecord({
        orgId: organizationId,
        projectId: String(task.project_id),
        recordId: String(task.id),
        table: "project_tasks",
        operation: "modify",
        patch: Object.keys(patch).length ? patch : {name:values.name.trim()},
        ...dependencyPatch,
        expectedUpdatedAt:initialUpdatedAt||undefined,
      });
      onSaved();
      onClose();
    } catch (error) {
      window.alert(
        error instanceof Error
          ? error.message
          : "Impossible de modifier la tâche.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <GoldenDrawer size="large" expandable title={`${task.code} · Modifier la tâche`} subtitle="Toute modification est répercutée dans le WBS, le Gantt, le PERT et le cockpit projet." onClose={cancel} footer={<GoldenFormActions onCancel={cancel} onSave={() => void save()} saving={saving} disabled={!dirty || !values.name.trim()||createsCycle||dependencyRepairRequired} disabledReason={createsCycle?cycleReason:dependencyRepairRequired?repairReason:undefined} />}>
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <HrInfo
              label="Code automatique"
              value={task.code}
              accent="indigo"
            />
            <HrInfo
              label="Projet"
              value={task.project_code || task.project_name}
              accent="sky"
            />
            <HrInfo
              label="Synchronisation"
              value="WBS · Gantt · PERT"
              accent="emerald"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Nom de la tâche
              </span>
              <input
                value={values.name}
                onChange={(event) => set("name", event.target.value)}
                className={`${hrInputClassName} mt-1 w-full`}
              />
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Code WBS
              </span>
              <input
                value={values.wbs_code}
                onChange={(event) => set("wbs_code", event.target.value)}
                className={`${hrInputClassName} mt-1 w-full`}
              />
            </label>
            <label className="sm:col-span-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Description
              </span>
              <textarea
                value={values.description}
                onChange={(event) => set("description", event.target.value)}
                className={goldenInputClassName + " mt-1 min-h-24"}
              />
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Type de tâche</span>
              <select value={values.task_type} onChange={event=>set('task_type',event.target.value)} className={`${hrSelectClassName} mt-1 w-full`}>
                {projectFieldOptions('project_tasks','task_type',values.task_type)?.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Lot / livrable
              </span>
              <input
                value={values.deliverable_reference}
                onChange={(event) =>
                  set("deliverable_reference", event.target.value)
                }
                className={`${hrInputClassName} mt-1 w-full`}
              />
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Responsable
              </span>
              <select
                value={values.owner}
                onChange={(event) => set("owner", event.target.value)}
                className={`${hrSelectClassName} mt-1 w-full`}
              >
                <option value="">Non affecté</option>
                {employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.full_name ||
                      `${employee.first_name || ""} ${employee.last_name || ""}`.trim() ||
                      employee.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Date de début
              </span>
              <P6DateInput
                value={values.start_date}
                onValueChange={(value) => set("start_date", value)}
                className={`${hrInputClassName} mt-1 w-full`}
              />
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Date de fin
              </span>
              <P6DateInput
                value={values.due_date}
                onValueChange={(value) => set("due_date", value)}
                className={`${hrInputClassName} mt-1 w-full`}
              />
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Charge prévue (h)
              </span>
              <input
                type="number"
                min="0"
                step="any"
                value={values.planned_hours}
                onChange={(event) => set("planned_hours", event.target.value)}
                className={`${hrInputClassName} mt-1 w-full`}
              />
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Temps consommés historiques (h)
              </span>
              <input
                type="number"
                min="0"
                value={values.actual_hours}
                readOnly
                className={`${hrInputClassName} mt-1 w-full`}
              />
              <p className="text-xs text-slate-500 dark:text-slate-400">Le réalisé approuvé se saisit dans Ressources. Cette valeur historique ne constitue pas une saisie de temps et n’est pas réécrite ici.</p>
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Reste à faire estimé (h)</span>
              <input type="number" min="0" step="any" value={values.remaining_hours} onChange={event=>set('remaining_hours',event.target.value)} className={`${hrInputClassName} mt-1 w-full`}/>
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Avancement physique (%)
              </span>
              <input
                type="number"
                min="0"
                max="100"
                step="any"
                value={values.progress_percent}
                onChange={(event) =>
                  set("progress_percent", event.target.value)
                }
                className={`${hrInputClassName} mt-1 w-full`}
              />
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Statut
              </span>
              <select
                value={values.status}
                onChange={(event) => set("status", event.target.value)}
                className={`${hrSelectClassName} mt-1 w-full`}
              >
                {!projectFieldOptions('project_tasks','status',values.status)?.some(option=>option.value===values.status)&&<option value={values.status}>{projectStatusSemantic(values.status).label}</option>}
                {projectFieldOptions('project_tasks','status',values.status)?.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <fieldset className="sm:col-span-2">
              <legend className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {english?'Predecessors':'Prédécesseurs'}
              </legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {candidates.map((row) => {
                    const blocked=cycleCandidates.has(String(row.id).toLowerCase())&&!currentPredecessors.includes(String(row.id));
                    return <label
                      key={row.id}
                      className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold dark:border-slate-600"
                    >
                      <input
                        type="checkbox"
                        checked={predecessors.includes(String(row.id))}
                        disabled={blocked&&!predecessors.includes(String(row.id))}
                        onChange={(event) =>
                          setPredecessors((current) =>
                            event.target.checked
                              ? [...current, String(row.id)]
                              : current.filter((id) => id !== String(row.id)),
                          )
                        }
                      />
                      <span>
                        {row.code} · {row.name}
                        {blocked&&<span className="block font-normal">{cycleReason}</span>}
                      </span>
                    </label>;
                  })}
              </div>
            </fieldset>
            {unavailable.length>0&&<div className="sm:col-span-2">
              <P6CoverageNotice title={english?'Archived or unavailable predecessors':'Prédécesseurs archivés ou indisponibles'} tone="warning"
                action={<P6Button type="button" disabled={saving} onClick={()=>setPredecessors(availablePredecessors)}>
                  {english?'Remove unavailable links':'Retirer les liens indisponibles'}
                </P6Button>}>
                <p>{english?'These existing links cannot be kept when changing dependencies. Review the resulting critical path after saving.':'Ces liens ne peuvent pas être conservés si vous modifiez les dépendances. Vérifiez le chemin critique après l’enregistrement.'}</p>
                <ul className="mt-2 list-inside list-disc">
                  {unavailable.flatMap(({id,archived})=>archived?[<li key={id}>{[archived.code,archived.name].filter(Boolean).join(' · ')} · {english?'Archived':'Archivé'}</li>]:[])}
                  {unavailable.some(link=>!link.archived)&&<li>{unavailable.filter(link=>!link.archived).length} · {english?'Unavailable in the project scope':'Indisponible dans le périmètre du projet'}</li>}
                </ul>
              </P6CoverageNotice>
            </div>}
            {availablePredecessors.length>0&&<section className="sm:col-span-2 space-y-3" aria-label={english?'Predecessor link settings':'Paramètres des prédécesseurs'}><h3 className="text-sm font-semibold">{english?'Settings for retained and new links':'Paramètres des liens conservés / ajoutés'}</h3><p className="text-xs text-slate-500">{english?'Unchanged links retain their identity, type, lag and history. The task and its links are saved in one transaction.':'Les liens inchangés conservent leur identité, leur type, leur décalage et leur historique. La tâche et les liens sont enregistrés dans une seule transaction.'}</p>{availablePredecessors.map(id=>{
              const link=initialLinks.find(link=>link.predecessor_task_id===id),edits=linkEdits[id]??{},type=edits.dependency_type??link?.dependency_type??'FS',lag=edits.lag_days??link?.lag_days??0,critical=edits.is_critical??link?.is_critical??false;
              const predecessor=candidates.find(row=>String(row.id).toLowerCase()===id.toLowerCase()),name=String(predecessor?.code??id);
              const change=(patch:TaskDependencyParameters)=>setLinkEdits(current=>({...current,[id]:{...current[id],...patch}}));
              return <fieldset key={id} className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-3 dark:border-slate-700"><legend className="px-1 text-xs">{name} · {predecessor?.name}</legend><label className="text-xs">Type de lien<select aria-label={`Type de lien ${name}`} className={`${hrSelectClassName} mt-1 w-full`} value={type} onChange={event=>change({dependency_type:event.target.value})}>{!taskDependencyTypes.some(option=>option.value===type)&&<option value={type}>Type historique conservé</option>}{taskDependencyTypes.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label><label className="text-xs">Décalage (jours)<input aria-label={`Décalage du lien ${name} (jours)`} type="number" step="1" className={`${hrInputClassName} mt-1 w-full`} value={lag} onChange={event=>change({lag_days:Number(event.target.value)})}/></label><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={critical} onChange={event=>change({is_critical:event.target.checked})}/>Lien critique · {name}</label></fieldset>;
            })}</section>}
            <div className="sm:col-span-2 grid gap-2 sm:grid-cols-3">
              <label className="flex items-center gap-2 rounded-xl border border-sky-100 bg-sky-50/55 p-3 text-xs font-semibold text-sky-700">
                <input
                  type="checkbox"
                  checked={values.milestone}
                  onChange={(event) => set("milestone", event.target.checked)}
                />
                Jalon
              </label>
              <label className="text-sm">Priorité<select className={`${hrSelectClassName} mt-1 w-full`} value={values.priority} onChange={event=>set('priority',event.target.value)}>{qualitySelectOptions('action_priority',values.priority).map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
              <label className="flex items-center gap-2 rounded-xl border border-rose-100 bg-rose-50/55 p-3 text-xs font-semibold text-rose-700">
                <input
                  type="checkbox"
                  checked={values.critical}
                  onChange={(event) => set("critical", event.target.checked)}
                />
                Chemin critique
              </label>
            </div>
            <label className="sm:col-span-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Critères d’acceptation / commentaires
              </span>
              <textarea
                value={values.comments}
                onChange={(event) => set("comments", event.target.value)}
                className={goldenInputClassName + " mt-1 min-h-24"}
              />
            </label>
          </div>
        </div>
    {confirmation}</GoldenDrawer>
  );
}
