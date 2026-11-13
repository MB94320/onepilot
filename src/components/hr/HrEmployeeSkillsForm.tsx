"use client";

import { useMemo, useState } from "react";

import {P6Drawer,P6Button,P6FilterBar,P6PropertyGrid,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {ResourceWorkflowSelector as P6WorkflowSelector} from "@/components/hr/HrReferenceUi";
import {ResourceAuditPanel} from './ResourceAuditPanel';
import { createClient } from "@/lib/supabase/client";
import {resourceSkillLevel,resourceSkillAssessmentIndex} from '@/lib/hr/resourceSkills';
import {useResourceCapabilities} from './ResourceCapabilities';
import { hrInputClassName, hrSelectClassName } from "@/components/hr/HrReferenceUi";

type AnyRow = Record<string, any>;
const supabase = createClient();
const levels = [0, 1, 2, 3, 4];
const levelNames = ["Aucune pratique démontrée", "Sensibilisé", "Autonome encadré", "Confirmé", "Expert"];

function alpha(value: unknown) { return String(value || "Non classé"); }
function unique(values: string[]) { return [...new Set(values)].sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base" })); }
function expected(skill: AnyRow, level: number) {
  const source = skill.level_expectations || skill.level_evidence || {};
  return source[String(level)] || source[`level_${level}`] || source[`niveau_${level}`] || "Attendu non renseigné dans le référentiel canonique.";
}

export default function HrEmployeeSkillsForm({ organizationId, employees, catalog, assessments, initialEmployeeId, onClose, onSaved }: { organizationId: string; employees: AnyRow[]; catalog: AnyRow[]; assessments: AnyRow[]; initialEmployeeId?: string; onClose: () => void; onSaved: () => void }) {
  const {canWrite}=useResourceCapabilities();
  const sortedCatalog = useMemo(() => catalog.filter((item) => item.is_active !== false).slice().sort((a, b) => alpha(a.family).localeCompare(alpha(b.family), "fr") || alpha(a.category).localeCompare(alpha(b.category), "fr") || alpha(a.name).localeCompare(alpha(b.name), "fr")), [catalog]);
  const chapters = useMemo(() => unique(sortedCatalog.map((skill) => alpha(skill.family))), [sortedCatalog]);
  const [employeeId, setEmployeeId] = useState(String(initialEmployeeId || employees[0]?.id || ""));
  const [chapter, setChapter] = useState(chapters[0] || "");
  const subchapters = useMemo(() => unique(sortedCatalog.filter((skill) => alpha(skill.family) === chapter).map((skill) => alpha(skill.category))), [sortedCatalog, chapter]);
  const [subchapter, setSubchapter] = useState(subchapters[0] || "");
  const [search, setSearch] = useState("");
  const [levelFilter, setLevelFilter] = useState("all");
  const [skillFilters, setSkillFilters] = useState<Record<string, string[]>>({});
  const [editedInitialLevels, setEditedInitialLevels] = useState<Record<string, number>>({});
  const [editedLevels, setEditedLevels] = useState<Record<string, number>>({});
  const [editedTargets,setEditedTargets]=useState<Record<string,number|null>>({});
  const [evidence, setEvidence] = useState<Record<string, string>>({});
  const [selectedSkill,setSelectedSkill]=useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const employeeRows = useMemo(() => assessments.filter((row) => String(row.employee_id) === employeeId), [assessments, employeeId]);
  const assessmentIndex=useMemo(()=>resourceSkillAssessmentIndex(employeeRows),[employeeRows]);
  const rowFor = (skillId:string)=>assessmentIndex.get(JSON.stringify([employeeId,skillId]));
  const initialLevel = (skill: AnyRow) => {
    const existing = rowFor(skill.id);
    return resourceSkillLevel(editedInitialLevels[skill.id] ?? existing?.initial_level);
  };
  const currentLevel = (skill: AnyRow) => {
    const existing = rowFor(skill.id);
    return resourceSkillLevel(editedLevels[skill.id] ?? existing?.current_level ?? existing?.level ?? editedInitialLevels[skill.id]);
  };
  const scope = useMemo(() => sortedCatalog.filter((skill) => alpha(skill.family) === chapter && alpha(skill.category) === subchapter), [sortedCatalog, chapter, subchapter]);
  const filtered = scope.filter((skill) => (!search.trim() || `${skill.name} ${skill.description || ""}`.toLowerCase().includes(search.trim().toLowerCase()))
    && (levelFilter === "all" || currentLevel(skill) === Number(levelFilter))
    && (!skillFilters.skill?.length || skillFilters.skill.includes(String(skill.name || "—")))
    && (!skillFilters.initial?.length || skillFilters.initial.includes(String(initialLevel(skill))))
    && (!skillFilters.current?.length || skillFilters.current.includes(String(currentLevel(skill)))));
  const completedChapters = chapters.filter((name) => sortedCatalog.filter((skill) => alpha(skill.family) === name).every((skill) => Boolean(rowFor(skill.id)))).length;
  const allSubchapters = unique(sortedCatalog.map((skill) => `${alpha(skill.family)}|||${alpha(skill.category)}`));
  const completedSubchapters = allSubchapters.filter((key) => { const [family, category] = key.split("|||"); return sortedCatalog.filter((skill) => alpha(skill.family) === family && alpha(skill.category) === category).every((skill) => Boolean(rowFor(skill.id))); }).length;
  const assessed = sortedCatalog.filter((skill) => Boolean(rowFor(skill.id))).length;
  const progress = sortedCatalog.length ? Math.round(assessed / sortedCatalog.length * 100) : 0;
  const hasFilters = Boolean(search.trim() || levelFilter !== "all" || Object.values(skillFilters).some((values) => values.length));

  async function save() {
    if(!canWrite){setError('Cette fiche est en lecture seule.');return;}
    if (!employeeId) { setError("Sélectionnez une ressource."); return; }
    const changed = scope.filter(skill => skill.id in editedInitialLevels || skill.id in editedLevels || skill.id in evidence || skill.id in editedTargets);
    if(changed.some(skill=>assessmentIndex.has(JSON.stringify([employeeId,skill.id]))&&rowFor(skill.id)===null)){setError('Plusieurs évaluations actives sont en conflit. Aucune version n’est choisie arbitrairement ; rechargez la fiche et faites vérifier ces références.');return;}
    if (!changed.length) { setError("Renseignez explicitement un niveau ou une preuve avant d’enregistrer. Aucune compétence absente n’est créée au niveau zéro."); return; }
    if (changed.some(skill => !rowFor(skill.id) && !(skill.id in editedInitialLevels))) { setError("Choisissez explicitement le niveau initial de chaque nouvelle évaluation."); return; }
    if(changed.some(skill=>currentLevel(skill)===null)){setError('Choisissez explicitement un niveau actuel pour chaque évaluation modifiée.');return;}
    setSaving(true); setError("");
    const commands=changed.map(skill=>{
      const existing = rowFor(skill.id);
      const level = currentLevel(skill);
      const payload = { canonical_skill_id: skill.id, level, current_level: level, initial_level: initialLevel(skill), target_level:Object.hasOwn(editedTargets,skill.id)?editedTargets[skill.id]:resourceSkillLevel(existing?.target_level), assessment_date: new Date().toISOString().slice(0, 10), assessor_type: "other", validation_status: "declared", evidence: evidence[skill.id] ?? existing?.evidence ?? null, status: "active", archived_at: null };
      return {id:existing?.id??crypto.randomUUID(),expected_updated_at:existing?.updated_at??null,values:payload};
    });
    const result=await supabase.rpc('p6one_hr_save_skills' as never,{p_organization_id:organizationId,p_employee_id:employeeId,p_entries:commands} as never);
    if(result.error){setError(result.error.message==='RH_SKILL_CONCURRENT_UPDATE'?'Une évaluation a changé. Rechargez-la avant de réessayer.':'La sauvegarde du sous-chapitre a été refusée. Aucune modification n’a été enregistrée. Vérifiez les niveaux et vos autorisations.');setSaving(false);return;}
    const saved=new Set(changed.map(item=>String(item.id)));
    const retain=<T,>(values:Record<string,T>)=>Object.fromEntries(Object.entries(values).filter(([id])=>!saved.has(id)));
    setEditedInitialLevels(retain);setEditedLevels(retain);setEditedTargets(retain);setEvidence(retain);
    setSaving(false); onSaved();
  }

  const skill=filtered.find(item=>item.id===selectedSkill)??filtered[0];
  const existing=skill?rowFor(skill.id):undefined;
  const initial=skill?initialLevel(skill):null,current=skill?currentLevel(skill):null;
  const evolution=initial===null||current===null?null:current-initial;
  const pending=scope.filter(item=>item.id in editedInitialLevels||item.id in editedLevels||item.id in editedTargets||item.id in evidence).length;
  return <P6Drawer title="Modifier les compétences" subtitle="Édition ciblée · le registre, la matrice et les analyses restent dans le workspace." onClose={onClose} size="large" expandable footer={<><P6Button onClick={onClose}>Annuler</P6Button><P6Button variant="primary" loading={saving} disabled={!canWrite||!employeeId||!scope.length||!pending} onClick={()=>void save()}>Enregistrer ce sous-chapitre{pending?' ('+pending+')':''}</P6Button></>}>
   <div className="space-y-4">
    <P6PropertyGrid items={[{label:'Chapitres évalués',value:completedChapters+' / '+chapters.length},{label:'Sous-chapitres évalués',value:completedSubchapters+' / '+allSubchapters.length},{label:'Compétences renseignées',value:assessed+' / '+sortedCatalog.length},{label:'Couverture des évaluations',value:sortedCatalog.length?progress+' %':'Non calculable'}]}/>
    <p className="text-xs text-slate-600 dark:text-slate-300">Une déclaration ne vaut pas validation de compétence. Une donnée absente reste non évaluée ; zéro est un choix explicite.</p>
    <div className="grid gap-3 sm:grid-cols-2">
     <label className="text-sm">Ressource<select value={employeeId} onChange={event=>{setEmployeeId(event.target.value);setEditedInitialLevels({});setEditedLevels({});setEditedTargets({});setEvidence({});setSelectedSkill('');}} className={hrSelectClassName+' mt-1 w-full'}><option value="">Sélectionner une ressource</option>{employees.slice().sort((a,b)=>alpha(a.full_name).localeCompare(alpha(b.full_name),'fr')).map(employee=><option key={employee.id} value={employee.id}>{employee.full_name||employee.employee_number||employee.id}</option>)}</select></label>
     <label className="text-sm">Chapitre<select value={chapter} onChange={event=>{const next=event.target.value;setChapter(next);setSubchapter(unique(sortedCatalog.filter(item=>alpha(item.family)===next).map(item=>alpha(item.category)))[0]||'');setSelectedSkill('');}} className={hrSelectClassName+' mt-1 w-full'}>{chapters.map(value=><option key={value}>{value}</option>)}</select></label>
     <label className="text-sm">Sous-chapitre<select value={subchapter} onChange={event=>{setSubchapter(event.target.value);setSelectedSkill('');}} className={hrSelectClassName+' mt-1 w-full'}>{subchapters.map(value=><option key={value}>{value}</option>)}</select></label>
    </div>
    <P6FilterBar search={search} onSearch={setSearch} resultCount={filtered.length} totalCount={scope.length} active={hasFilters} onReset={()=>{setSearch('');setLevelFilter('all');setSkillFilters({});}}>
     <label className="text-sm">Niveau actuel<select value={levelFilter} onChange={event=>setLevelFilter(event.target.value)} className={hrSelectClassName+' ml-2'}><option value="all">Tous les niveaux</option>{levels.map(value=><option key={value} value={value}>N{value} · {levelNames[value]}</option>)}</select></label>
    </P6FilterBar>
    {skill?<><P6WorkflowSelector label="Compétence à modifier" value={String(skill.id)} items={filtered.map(item=>({key:String(item.id),label:String(item.name)}))} onChange={setSelectedSkill}/>
     <section className="space-y-4 rounded-lg border border-slate-200 p-4 dark:border-slate-700">
      <header><h3 className="text-sm font-semibold">{skill.name}</h3><p className="mt-1 whitespace-pre-wrap text-xs text-slate-600 dark:text-slate-300">{skill.description||'Description non renseignée dans le catalogue.'}</p></header>
      {assessmentIndex.has(JSON.stringify([employeeId,skill.id]))&&existing===null&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">Conflit de versions actives : aucune sauvegarde n’est permise sur cette référence.</p>}
      <div className="grid gap-4 sm:grid-cols-3">
       <label className="text-sm">Niveau initial{existing?<p className="mt-2 font-medium">{initial===null?'Non évalué':'N'+initial}</p>:<select aria-label={'Niveau initial '+skill.name} disabled={!canWrite} className={hrSelectClassName+' mt-1 w-full'} value={initial??''} onChange={event=>{const value=Number(event.target.value);setEditedInitialLevels(values=>({...values,[skill.id]:value}));setEditedLevels(values=>({...values,[skill.id]:value}));}}><option value="" disabled>Choisir explicitement</option>{levels.map(value=><option key={value} value={value}>N{value} · {levelNames[value]}</option>)}</select>}</label>
       <label className="text-sm">Niveau actuel{existing?<select aria-label={'Niveau actuel '+skill.name} disabled={!canWrite} className={hrSelectClassName+' mt-1 w-full'} value={current??''} onChange={event=>setEditedLevels(values=>({...values,[skill.id]:Number(event.target.value)}))}><option value="" disabled>Non évalué</option>{levels.map(value=><option key={value} value={value}>N{value} · {levelNames[value]}</option>)}</select>:<p className="mt-2 font-medium">{current===null?'Non évalué':'N'+current+' · initial repris explicitement'}</p>}</label>
       <label className="text-sm">Niveau cible<select aria-label={'Niveau cible '+skill.name} disabled={!canWrite} className={hrSelectClassName+' mt-1 w-full'} value={(Object.hasOwn(editedTargets,skill.id)?editedTargets[skill.id]:resourceSkillLevel(existing?.target_level))??''} onChange={event=>setEditedTargets(values=>({...values,[skill.id]:event.target.value===''?null:Number(event.target.value)}))}><option value="">Non renseigné</option>{levels.map(value=><option key={value} value={value}>N{value} · {levelNames[value]}</option>)}</select></label>
      </div>
      <P6PropertyGrid columns={2} items={[{label:'Évolution initial / actuel',value:evolution===null?'Non calculable':(evolution>0?'+':'')+evolution},{label:'Dernière évaluation',value:existing?.assessment_date||'Date non renseignée'},{label:'État de validation',value:existing?.validation_status||'Aucune évaluation enregistrée'},{label:'Validité datée',value:'Échéance de validité non supportée par le schéma actuel ; aucun délai inventé.'}]}/>
      <label className="block text-sm">Preuve ou commentaire<textarea aria-label={'Preuve '+skill.name} disabled={!canWrite} value={evidence[skill.id]??existing?.evidence??''} onChange={event=>setEvidence(values=>({...values,[skill.id]:event.target.value}))} className={hrInputClassName+' mt-1 min-h-24 w-full'} placeholder="Expérience, certification, projet ou référence de preuve"/></label>
      <details className="rounded-lg border p-3 text-xs"><summary className="cursor-pointer font-medium">Attendus du référentiel, niveaux 0 à 4</summary><dl className="mt-3 space-y-3">{levels.map(value=><div key={value}><dt className="font-medium">N{value} · {levelNames[value]}</dt><dd className="mt-1">{expected(skill,value)}</dd></div>)}</dl></details>
      {existing?.id&&<details className="text-xs"><summary className="cursor-pointer font-medium">Historique serveur de cette évaluation</summary><div className="mt-3"><ResourceAuditPanel organizationId={organizationId} employeeId={employeeId} entityId={String(existing.id)}/></div></details>}
     </section>
    </>:<p role="status" className="rounded-lg border p-4 text-sm">Aucune compétence dans ce périmètre. Modifiez les filtres ou complétez le référentiel canonique.</p>}
    {pending>0&&<P6SemanticBadge label={pending+' évaluation(s) modifiée(s) dans le sous-chapitre courant'} tone="info"/>}
    {error&&<p role="alert" className="rounded-lg border border-rose-300 p-3 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
   </div>
  </P6Drawer>;
}
