type Option=readonly [string,string];
/** Presentation only: stored reference group/impact codes are unchanged. */
export const resourceReferenceGroupLabels={all:'Toutes',structure:'Organisation',jobs:'Métiers',contracts:'Contrats',time:'Temps',absences:'Absences'} as const;
export const resourceReferenceImpactLabels={all:'Tous',employee:'Ressources',capacity:'Capacité',project:'Projet',audit:'Audit'} as const;
export type ResourceReferenceField={key:string;label:string;kind:'text'|'number'|'boolean'|'date'|'choice'|'relation';required?:boolean;useDatabaseDefault?:boolean;options?:readonly Option[];table?:string;min?:number;max?:number;step?:number};
const text=(key:string,label:string,required=false):ResourceReferenceField=>({key,label,kind:'text',required});
const number=(key:string,label:string,min=0,max?:number,required=false):ResourceReferenceField=>({key,label,kind:'number',min,max,required,step:0.01});
const bool=(key:string,label:string):ResourceReferenceField=>({key,label,kind:'boolean'});
const relation=(key:string,label:string,table:string,required=false):ResourceReferenceField=>({key,label,kind:'relation',table,required});
const choice=(key:string,label:string,options:readonly Option[]):ResourceReferenceField=>({key,label,kind:'choice',options,required:true});
const identity=[text('code','Code',true),text('name','Nom',true)];
const description=text('description','Description');
const order={...number('display_order','Ordre d’affichage',0,undefined),useDatabaseDefault:true};
/** Exact existing P6ONE reference fields. No identity/permission edit channel,
 * no invented country/calendar/hour defaults. Blank optional numbers stay null. */
export const resourceReferenceFields:Readonly<Record<string,readonly ResourceReferenceField[]>>={
 hr_sites:[...identity,text('address_line_1','Adresse'),text('address_line_2','Complément'),text('postal_code','Code postal'),text('city','Ville'),text('region','Région'),text('country_code','Code pays'),{...text('timezone','Fuseau horaire'),useDatabaseDefault:true},bool('is_head_office','Siège'),bool('is_active','Actif')],
 hr_departments:[...identity,description,relation('site_id','Site','hr_sites'),relation('parent_department_id','Service parent','hr_departments'),text('cost_center_code','Code centre de coûts'),bool('is_active','Actif')],
 hr_job_families:[...identity,description,order,bool('is_active','Actif')],
 hr_jobs:[...identity,description,relation('job_family_id','Famille de métiers','hr_job_families'),number('default_experience_years','Expérience de référence (années)'),order,bool('is_active','Actif')],
 hr_functions:[...identity,description,relation('job_id','Métier','hr_jobs'),{...number('management_level','Niveau de management',0,20),useDatabaseDefault:true},bool('is_managerial','Fonction de management'),order,bool('is_active','Actif')],
 hr_contract_types:[...identity,description,choice('employment_category','Catégorie',[['employee','Salarié'],['intern','Stagiaire'],['apprentice','Apprenti'],['freelance','Indépendant'],['subcontractor','Sous-traitant'],['temporary_worker','Intérim'],['other','Autre']]),choice('employment_status','Statut de référence',[['cadre','Cadre'],['non_cadre','Non cadre'],['dirigeant','Dirigeant'],['independent','Indépendant'],['not_applicable','Non applicable']]),bool('is_permanent','Permanent'),bool('is_external','Externe'),number('default_probation_months','Période d’essai de référence (mois)'),number('default_notice_months','Préavis de référence (mois)'),order,bool('is_active','Actif')],
 hr_work_schedules:[...identity,description,choice('schedule_type','Type de rythme',[['weekly_hours','Heures hebdomadaires'],['annual_days','Jours annuels'],['part_time','Temps partiel'],['custom','Personnalisé']]),number('weekly_hours','Heures hebdomadaires',0.01,80),{...number('annual_working_days','Jours annuels',1,366),step:1},number('working_days_per_week','Jours travaillés par semaine',0.01,7,true),...(['monday','tuesday','wednesday','thursday','friday','saturday','sunday'] as const).map((day,index)=>number(day+'_hours',['Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi','Dimanche'][index]+' (h)',0,24,true)),bool('is_default','Référence par défaut'),bool('is_active','Actif')],
 hr_holiday_calendars:[...identity,relation('site_id','Site','hr_sites'),text('country_code','Code pays',true),text('region_code','Code région'),bool('is_default','Référence par défaut'),bool('is_active','Actif')],
 hr_holidays:[relation('calendar_id','Calendrier','hr_holiday_calendars',true),{key:'holiday_date',label:'Date',kind:'date',required:true},text('name','Libellé',true),bool('is_working_day','Jour travaillé'),number('hours_override','Heures exceptionnelles',0,24)],
 hr_absence_types:[...identity,description,choice('category','Catégorie',[['leave','Congé'],['rtt','Repos'],['sickness','Maladie'],['training','Formation'],['remote_work','Télétravail'],['business_trip','Déplacement professionnel'],['family_event','Événement familial'],['unpaid_leave','Congé sans solde'],['maternity','Maternité'],['paternity','Paternité'],['compensatory_time','Récupération'],['other','Autre']]),choice('unit','Unité',[['hour','Heure'],['half_day','Demi-journée'],['day','Jour']]),bool('reduces_capacity','Réduit la capacité'),bool('requires_manager_approval','Validation manager requise'),bool('requires_hr_review','Revue RH requise'),bool('hr_review_is_blocking','Revue RH bloquante'),bool('requires_document','Document requis'),bool('is_paid','Rémunéré'),bool('is_visible_to_employee','Visible par la personne'),order,bool('is_active','Actif')],
 hr_employer_charge_profiles:[...identity,description,number('charge_rate','Taux de charges (fraction ; 0,45 = 45 %)',0,5,true),bool('is_default','Référence par défaut'),order,bool('is_active','Actif')],
};
export function resourceReferenceValues(table:string,draft:Readonly<Record<string,string>>,creating:boolean){
 const fields=resourceReferenceFields[table];if(!fields)throw Error('Référentiel non pris en charge.');
 const values:Record<string,string|number|boolean|null>={};
 for(const field of fields){
  if(!Object.hasOwn(draft,field.key))continue;
  const raw=draft[field.key].trim();
  if(!raw){if(field.required)throw Error(field.label+' est obligatoire.');if(field.useDatabaseDefault){if(!creating)throw Error(field.label+' doit être renseigné.');continue;}if(field.kind!=='boolean')values[field.key]=null;continue;}
  if(field.kind==='number'){
   const parsed=Number(raw.replace(',','.'));
   if(!Number.isFinite(parsed)||(field.min!==undefined&&parsed<field.min)||(field.max!==undefined&&parsed>field.max)||(field.step===1&&!Number.isInteger(parsed)))throw Error(field.label+' : valeur invalide.');
   values[field.key]=parsed;
  }else if(field.kind==='boolean'){
   if(!['true','false'].includes(raw))throw Error(field.label+' : choix invalide.');values[field.key]=raw==='true';
  }else if(field.kind==='choice'){
   if(!field.options?.some(([key])=>key===raw))throw Error(field.label+' : choix invalide.');values[field.key]=raw;
  }else if(field.kind==='relation'){
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw))throw Error(field.label+' : référence invalide.');values[field.key]=raw;
  }else if(field.kind==='date'){
   if(!/^\d{4}-\d{2}-\d{2}$/.test(raw)||!Number.isFinite(Date.parse(raw))||new Date(raw).toISOString().slice(0,10)!==raw)throw Error(field.label+' : date invalide.');values[field.key]=raw;
  }else values[field.key]=raw;
 }
 if(creating&&fields.some(field=>field.required&&!Object.hasOwn(values,field.key)))throw Error('Complétez les champs obligatoires du référentiel.');
 return values;
}

export function resourceFunctionDescriptionPatch(initial:Readonly<Record<string,string>>,draft:Readonly<Record<string,string>>){
 const changed=Object.fromEntries(Object.entries(draft).filter(([field,value])=>initial[field]!==value));
 if(Object.keys(changed).some(field=>field!=='name'&&field!=='description'))
  throw Error('Seuls le nom et la description peuvent être modifiés dans ce référentiel.');
 const values=resourceReferenceValues('hr_functions',changed,false);
 if(Object.values(values).some(value=>typeof value==='string'&&value.length>4000))
  throw Error('Le nom et la description sont limités à 4 000 caractères.');
 return values;
}
