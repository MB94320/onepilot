import {resourceWeekDays,type ResourceWeekDay,type ResourceWeekReference} from './resourceWeekReference.ts';
/** Identity must come from persistence, never from a homonym lookup. */
export function createdResourceId(result: unknown): string {
  const row = Array.isArray(result) && result.length === 1 ? result[0] : result;
  const id = typeof row === 'string' ? row : row && typeof row === 'object' && !Array.isArray(row)
    ? (Object.hasOwn(row, 'employee_id') ? (row as Record<string, unknown>).employee_id
      : Object.hasOwn(row, 'id') ? (row as Record<string, unknown>).id : null) : null;
  if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error('La création ne fournit pas de référence vérifiable. Actualisez le registre avant toute nouvelle saisie ; aucune fiche homonyme ne sera modifiée.');
  }
  return id;
}

/** Blank is unknown, not a zero-hour or 35-hour schedule. Only a fully explicit
 * pattern may become a capacity source; partial input must not silently vanish. */
export function resourcePatternForSave(value:{days:Record<string,{morningHours:string;afternoonHours:string}>;fullTimeReference?:{sourceScheduleId:string;dailyHours:Record<string,number>}|null}) {
  const days=['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
  const fields=days.flatMap(day=>[value.days[day]?.morningHours,value.days[day]?.afternoonHours]);
  if(fields.every(item=>item===undefined||item.trim()===''))return null;
  if(fields.some(item=>item===undefined||item.trim()===''||!Number.isFinite(Number(item.replace(',','.')))||Number(item.replace(',','.'))<0||Number(item.replace(',','.'))>12))throw Error('Renseignez chaque demi-journée du rythme (0 pour une période non travaillée), ou laissez toutes les cases vides.');
  const reference=value.fullTimeReference;
  if(reference&&(!/^[0-9a-f-]{36}$/i.test(reference.sourceScheduleId)||days.some(day=>!Number.isFinite(reference.dailyHours[day])||reference.dailyHours[day]<0||reference.dailyHours[day]>24)||!days.some(day=>reference.dailyHours[day]>0)))throw Error('La référence temps plein doit contenir les sept journées explicites d’un rythme canonique.');
  return {days:Object.fromEntries(days.map(day=>[day,{morningHours:value.days[day].morningHours.replace(',','.'),afternoonHours:value.days[day].afternoonHours.replace(',','.')}])),...(reference?{fullTimeReference:{sourceScheduleId:reference.sourceScheduleId,dailyHours:Object.fromEntries(days.map(day=>[day,reference.dailyHours[day]]))}}:{})};
}
/** Editing adapter, not a capacity source: partial legacy data stays visible
 * with blank missing cells, and numeric JSON hours cannot crash controlled inputs. */
export function resourcePatternForEditor(value:unknown):{days:Record<ResourceWeekDay,{morningHours:string;afternoonHours:string}>;fullTimeReference?:ResourceWeekReference|null}|null{
 if(typeof value==='string'){try{value=JSON.parse(value);}catch{return null;}}
 const record=value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;
 const days=record?.days&&typeof record.days==='object'&&!Array.isArray(record.days)?record.days as Record<string,unknown>:null;
 if(!days)return null;
 const text=(value:unknown)=>typeof value==='string'||typeof value==='number'?String(value):'';
 const editable=Object.fromEntries(resourceWeekDays.map(day=>{const raw=days[day],row=raw&&typeof raw==='object'?raw as Record<string,unknown>:{};return [day,{morningHours:text(row.morningHours),afternoonHours:text(row.afternoonHours)}];})) as Record<ResourceWeekDay,{morningHours:string;afternoonHours:string}>;
 const rawReference=record?.fullTimeReference;
 if(rawReference==null)return {days:editable};
 const reference=typeof rawReference==='object'&&!Array.isArray(rawReference)?rawReference as Record<string,unknown>:null;
 const daily=reference?.dailyHours&&typeof reference.dailyHours==='object'?reference.dailyHours as Record<string,unknown>:null;
 if(!reference||typeof reference.sourceScheduleId!=='string'||!daily||resourceWeekDays.some(day=>typeof daily[day]!=='number'||!Number.isFinite(daily[day])||Number(daily[day])<0||Number(daily[day])>24)||!resourceWeekDays.some(day=>Number(daily[day])>0))throw Error('La référence temps plein enregistrée est incohérente. Faites vérifier le contrat avant modification.');
 return {days:editable,fullTimeReference:{sourceScheduleId:reference.sourceScheduleId,dailyHours:Object.fromEntries(resourceWeekDays.map(day=>[day,daily[day]])) as Record<ResourceWeekDay,number>}};
}
/** An unrelated edit must not erase legacy free text or rewrite historical JSON.
 * Clearing a previously populated pattern is an explicit change and stays null. */
export function resourceContractPatternPatch(value:NonNullable<ReturnType<typeof resourcePatternForEditor>>,modern:unknown,legacy:unknown){
 const original=resourcePatternForEditor(modern)??resourcePatternForEditor(legacy)??{days:Object.fromEntries(resourceWeekDays.map(day=>[day,{morningHours:'',afternoonHours:''}]))};
 if(JSON.stringify(value)===JSON.stringify(original))return {weekly_work_pattern:modern??null,weekly_pattern:legacy??null};
 const saved=resourcePatternForSave(value);return {weekly_work_pattern:saved,weekly_pattern:saved};
}
export const resourceWorkspaceDefaults = {workspace: 'directory', search: '', status: 'all', site: 'all', department: 'all', contract: 'all'};
export const resourceWorkspaceAliases = {workspace: 'resource_workspace', search: 'resource_search', status: 'resource_status', site: 'resource_site', department: 'resource_department', contract: 'resource_contract'};
export function resourceWorkspace(value: string): 'directory' | 'graphs' | 'alerts' {
  return value === 'graphs' || value === 'alerts' ? value : 'directory';
}
export type ResourceAuditRow = {
  id: string; organization_id: string; employee_id: string | null; entity_type: string;
  entity_id: string | null; action: string; performed_by_name: string | null; performed_by?: string | null; performed_at: string;
};
type AuditLocale = "fr" | "en";
type AuditLabel = readonly [string, string];
const auditTitles: Readonly<Record<string, AuditLabel>> = {
  created: ["Création", "Created"], updated: ["Modification", "Updated"], archived: ["Archivage", "Archived"],
  reactivated: ["Réactivation", "Reactivated"], deleted: ["Suppression", "Deleted"],
};
const auditEntityLabels: Readonly<Record<string, AuditLabel>> = {
  employee: ["Ressource", "Employee"], contract: ["Contrat", "Contract"], time_activity: ["Temps & activités", "Time and activities"],
  skill_assessment: ["Évaluation de compétence", "Skill assessment"], assignment: ["Affectation", "Assignment"],
  staffing_need: ["Besoin de staffing", "Staffing need"], staffing_need_skill: ["Compétence requise", "Required skill"],
  legacy_time_activity: ["Temps historique", "Historical time"], onboarding: ["Plan d’intégration", "Onboarding plan"],
  review: ["Entretien", "Review"], review_cycle: ["Cycle d’entretiens", "Review cycle"],
  recruitment: ["Recrutement", "Recruitment"], hr_reference: ["Référentiel RH", "HR reference data"],
};
function auditLabel(labels: Readonly<Record<string, AuditLabel>>, key: string, fallback: AuditLabel, locale: AuditLocale) {
  return (Object.hasOwn(labels, key) ? labels[key] : fallback)[locale === "en" ? 1 : 0];
}
export function resourceAuditEntityLabel(type: string, locale: AuditLocale = "fr") {
  return auditLabel(auditEntityLabels, type, ["Objet RH", "HR record"], locale);
}
/** Present a persisted event in the active locale. */
export function resourceAuditPresentation(row: ResourceAuditRow, locale: AuditLocale = "fr") {
  const entity = resourceAuditEntityLabel(row.entity_type, locale);
  const description = locale === "en" ? `Recorded event for ${entity}.`
    : row.entity_type === 'contract' ? 'Événement persisté sur le contrat.'
    : row.entity_type === 'employee' ? 'Événement persisté sur la fiche ressource.'
    : `Événement persisté : ${entity}.`;
  return {
    id: row.id, organization_id: row.organization_id, entity_type: row.entity_type,
    entity_id: row.entity_id, action: row.action,
    title: auditLabel(auditTitles, row.action, ["Événement RH", "HR event"], locale),
    description, actor_name: row.performed_by_name, created_at: row.performed_at,
  };
}
/** A blank rate is unknown; explicit zero is a valid source value. */
export function resourceRateFraction(value:string):number|null {
 if(!value.trim())return null;
 const number=Number(value.replace(',','.'));
 return Number.isFinite(number)&&number>=0?number/100:null;
}
/** All workspace sections share this input check; hiding a Contract section
 * must not turn its required date into an unexplained server failure. */
export function resourceContractInputError(start:string,end:string,activity:string,required=true):string|null {
 if(!required&&!start&&!end)return null;
 const validDate=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
 if(!validDate(start))return 'Contrat & temps : renseignez une date de début valide.';
 if(end&&(!validDate(end)||end<start))return 'Contrat & temps : la fin doit être une date valide postérieure ou égale au début.';
 const rate=resourceRateFraction(activity);
 if(rate===null||rate>1)return 'Contrat & temps : renseignez explicitement un taux d’activité compris entre 0 et 100 %.';
 return null;
}
/** Public form feedback only. Never echo a provider/SQL diagnostic or its data. */
export function resourceCommandError(cause:unknown){
 const text=cause&&typeof cause==='object'&&'message' in cause?String(cause.message):'';
 if(text==='RH_CREATE_CONFIRMED_REFRESH_REQUIRED')return 'Création confirmée. Le registre n’a pas pu être actualisé ; rechargez-le avant une nouvelle création.';
 if(text.includes('RH_EMPLOYMENT_DATE_CLEAR_REQUIRES_WORKFLOW'))return 'La suppression d’une date d’arrivée ou de départ enregistrée nécessite une correction de cycle de vie autorisée.';
 if(/RH_INVALID_EMPLOYEE_PERIOD|RH_RESOURCE_PERIOD_INVALID/.test(text))return 'La date de départ doit être postérieure ou égale à la date d’arrivée.';
 if(/RH_STALE_RESOURCE|RH_STALE_CONTRACT|CONCURRENT_UPDATE/.test(text))return 'La fiche ou son contrat a changé. Rechargez les données avant de réessayer.';
 if(/RH_FTE_/.test(text))return 'La référence temps plein ne correspond pas au rythme du contrat. Vérifiez le rythme et sa référence avant de réessayer.';
 if(text.includes('p6one_hr_contract_leave_reference_values_ck'))return 'Référence d’absence invalide : choisissez un mois de 1 à 12 et des valeurs positives ou nulles.';
 if(/RH_IDEMPOTENCY_CONFLICT/.test(text))return 'Une création avec cette référence a déjà été traitée. Actualisez le registre avant toute nouvelle création.';
 if(/duplicate key|unique constraint|RH_DUPLICATE/.test(text))return 'Cette référence professionnelle existe déjà. Vérifiez le matricule ou l’adresse professionnelle ; aucune fiche homonyme ne sera modifiée.';
 if(/DENIED|SOURCE_OF_TRUTH_UNAVAILABLE|permission denied|row-level security/i.test(text))return 'Modification refusée. Vérifiez votre autorisation Ressources et les références du même tenant.';
 const safe=[
  'Renseignez chaque demi-journée du rythme (0 pour une période non travaillée), ou laissez toutes les cases vides.',
  'La référence temps plein doit contenir les sept journées explicites d’un rythme canonique.',
  'La référence temps plein enregistrée est incohérente. Faites vérifier le contrat avant modification.',
 ];
 return safe.includes(text)?text:'La sauvegarde n’est pas confirmée. Actualisez le registre avant de réessayer ; aucune nouvelle création ne doit être déduite de cette erreur.';
}

/** Canonical employment dates are independent from any one contract. Unknown
 * stays null; a normal edit must never silently clear a recorded departure. */
export function resourceEmploymentPeriodError(arrival:string,departure:string):string|null {
 const valid=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
 if(arrival&&!valid(arrival))return 'Identité & organisation : renseignez une date d’arrivée valide.';
 if(departure&&(!valid(departure)||arrival&&departure<arrival))return 'Identité & organisation : le départ doit être une date valide postérieure ou égale à l’arrivée.';
 return null;
}

export type ResourceEmploymentDates={arrival_date?:string|null;departure_date?:string|null};
/** A form is a partial update, not a replacement record. Unchanged/unknown
 * bounds are absent. Clearing a recorded bound requires a separate authorized
 * lifecycle correction; this general editor must not imply that authority. */
export function resourceEmploymentDatesError(original:ResourceEmploymentDates,arrival:string,departure:string):string|null {
 const period=resourceEmploymentPeriodError(arrival,departure);if(period)return period;
 if(original.arrival_date&&!arrival)return 'Identité & organisation : la suppression d’une date d’arrivée enregistrée nécessite une correction de cycle de vie autorisée.';
 if(original.departure_date&&!departure)return 'Identité & organisation : la suppression d’une date de départ enregistrée nécessite une correction de cycle de vie autorisée.';
 return null;
}
export function resourceEmploymentDatesPatch(original:ResourceEmploymentDates,arrival:string,departure:string):ResourceEmploymentDates {
 const error=resourceEmploymentDatesError(original,arrival,departure);if(error)throw Error(error);
 const patch:ResourceEmploymentDates={};
 if(arrival&&(original.arrival_date??'')!==arrival)patch.arrival_date=arrival;
 if(departure&&(original.departure_date??'')!==departure)patch.departure_date=departure;
 return patch;
}
