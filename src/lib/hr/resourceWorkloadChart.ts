/** Stable business dimensions: selecting a unit never selects different series.
 * Project task effort is the dated, per-resource planned source. Needs remain
 * role-level demand. Neither is relabelled as an employee assignment.
 */
export const resourceWorkloadSeries=[
 {key:'capacity',label:'Capacité prévisionnelle nette',color:'#2563eb',source:'Contrat et rythme datés, calendrier applicable, absences approuvées connues à la lecture.',calculation:'Capacité brute − absences applicables. Projection selon les événements connus, distincte de la présence constatée.'},
 {key:'observedCapacity',label:'Capacité réelle reconstituée',color:'#10b981',source:'Même moteur canonique et événements datés, sur une période entièrement écoulée uniquement.',calculation:'Reconstitution de la capacité nette selon les sources disponibles à la date de lecture ; ce n’est ni du Temps travaillé ni une preuve de présence. Période ouverte ou future : mesure non disponible.'},
 {key:'planned',label:'Charge prévisionnelle recensée',color:'#d97706',source:'Heures planifiées des tâches feuilles Projet attribuées à une ressource et datées. Les besoins Staffing restent une demande par rôle/projet.',calculation:'Effort planifié réparti selon le rythme canonique applicable ; parents non recomptés. Plan absent, inaccessible ou incomplet : non disponible, jamais remplacé par l’affecté.'},
 {key:'assigned',label:'Charge affectée',color:'#8b5cf6',source:'Affectations canoniques Projet.',calculation:'Heures engagées réparties selon le rythme applicable sur leur période.'},
 {key:'actual',label:'Charge réelle approuvée recensée',color:'#0ea5e9',source:'Temps canonique approuvé uniquement.',calculation:'Somme des temps approuvés sur la période ; absence de saisie ≠ zéro.'},
 {key:'available',label:'Disponibilité après affectations',color:'#0284c7',source:'Capacité et affectations du même périmètre.',calculation:'Capacité nette − charge affectée ; valeur négative conservée.'},
 {key:'overload',label:'Surcharge individuelle cumulée',color:'#e11d48',source:'Soldes individuels capacité/affectation.',calculation:'Somme des max(affecté − capacité nette, 0), sans compensation entre personnes.'},
] as const;
const englishWorkloadSeries={
 capacity:{label:'Forecast net capacity',source:'Dated contracts and work schedules, applicable calendar and approved absences known at read time.',calculation:'Gross capacity minus applicable absences. Projection based on the recorded inputs.'},
 observedCapacity:{label:'Reconstructed net capacity',source:'Dated contractual and calendar data for elapsed periods.',calculation:'Reconstructed net capacity using available sources. A current or future period is unavailable.'},
 planned:{label:'Recorded planned workload',source:'Dated project leaf tasks assigned to a resource.',calculation:'Planned effort spread by the applicable work schedule, with parent tasks excluded.'},
 assigned:{label:'Assigned workload',source:'Project staffing assignments.',calculation:'Committed hours distributed across the applicable work schedule.'},
 actual:{label:'Recorded approved time',source:'Approved time entries.',calculation:'Sum of approved hours. A missing entry leaves the measure unavailable.'},
 available:{label:'Availability after assignments',source:'Capacity and assignments for the same population.',calculation:'Net capacity minus committed hours, including other accessible projects.'},
 overload:{label:'Cumulative individual overload',source:'Individual capacity and assignment balances.',calculation:'Sum of positive individual workload excesses, without offset between people.'},
} satisfies Record<typeof resourceWorkloadSeries[number]['key'],{label:string;source:string;calculation:string}>;

export function resourceLocalizedWorkloadSeries(english:boolean){
 return resourceWorkloadSeries.map(item=>english?{...item,...englishWorkloadSeries[item.key]}:{...item});
}

const frChart={
 view:'Vue',chartLabel:'Graphique',representation:'Représentation du plan de charge',shapeCombined:'Combiné',shapeBars:'Barres',shapeLines:'Courbes',scenario:'Scénario de charge',forecast:'Prévisionnel',operational:'Réel opérationnel',comparison:'Comparaison prévu / réel',
 unit:'Unité',workloadUnit:'Unité du plan de charge',hours:'Heures',days:'Jours contractuels',fte:'ETP',
 unitLabels:{hours:'h',days:'j contractuels',fte:'ETP de référence'},unitShort:{hours:'h',days:'j contractuels',fte:'ETP'},
 hideDelta:'Masquer les sous/surcharges',showDelta:'Afficher les sous/surcharges',
 period:'Période',from:'Du',to:'Au',previous:'Période précédente',next:'Période suivante',today:'Aujourd’hui',navigation:'Navigation temporelle',
 periodModes:{legacy:'Horizon glissant · filtres ci-dessus',week:'Semaine ISO',month:'Mois',quarter:'Trimestre',semester:'Semestre',year:'Année',rolling3:'3 mois, mois courant inclus',rolling6:'6 mois, mois courant inclus',rolling12:'12 mois, mois courant inclus',custom:'Personnalisée'},
 legend:'Légende des séries',seriesShort:{capacity:'Capacité prévue',observedCapacity:'Capacité reconstituée',planned:'Planifié recensé',assigned:'Affecté',actual:'Réel approuvé',available:'Disponibilité',overload:'Surcharge individuelle'},
 forecastDelta:'Écart prévisionnel · charge / capacité',assignedDelta:'Écart affecté · périmètre affiché',
 underload:'Sous-charge du périmètre',overload:'Surcharge du périmètre',
 explainDelta:'Les hachures indiquent l’écart entre charge et capacité sur le périmètre affiché. La disponibilité tient compte des autres engagements.',
 scoped:'Le planifié, l’affecté et le réalisé portent sur les projets filtrés. La disponibilité et la surcharge incluent tous les engagements accessibles de ces ressources.',
 portfolio:'Le prévisionnel des tâches Projet, les affectations et le Temps approuvé restent distincts.',
 partialSources:'La couverture du graphique indique pour quelles ressources les sources du plan et du temps approuvé sont disponibles.',
 partial:'Comparaison partielle sur les ressources calculables',
 conversion:'Conversion par ressource et période avant agrégation.',
 unitDetails:{hours:'Plan Projet et Temps approuvé distincts des affectations.',days:'Conversion selon la durée contractuelle de chaque journée.',fte:'Les ETP de périodes différentes ne s’additionnent pas.'},
 noVisibleMeasures:'Aucune mesure dans les séries affichées. Changez de vue ou réactivez une série dans la légende.',
 unavailable:'Mesure non disponible',invalidPeriod:'Vérifiez les dates de début et de fin de la période.',
 planActual:'Couverture du plan et du réel',measures:'Couverture des mesures',datedSources:'Ressources disposant d’une source datée par période. Un total recensé peut être partiel.',
 known:'Ressources calculables',population:'Ressources du périmètre',totalCapacity:'Total capacité complet',totalAssigned:'Total affecté complet',excluded:'Affecté hors comparaison (h)',
 withPlan:'Avec plan Projet daté',withActual:'Avec Temps approuvé',
 sourceDetails:'Sources, calculs et disponibilité des séries',last:'Dernier',peak:'Pic',constant:'constante',missing:'non renseignées',
 limits:(n:number)=>`Minima, maxima et couverture des ${n} séries`,
 tooltipCoverage:(known:string,total:string)=>`Capacité et affecté calculables pour ${known}/${total} ressources. Plan et temps approuvé issus des sources disponibles.`,
};
const enChart:typeof frChart={
 view:'View',chartLabel:'Chart',representation:'Workload chart representation',shapeCombined:'Combined',shapeBars:'Bars',shapeLines:'Lines',scenario:'Workload scenario',forecast:'Forecast',operational:'Operational actuals',comparison:'Forecast and actuals',
 unit:'Unit',workloadUnit:'Workload unit',hours:'Hours',days:'Contractual days',fte:'FTE',
 unitLabels:{hours:'h',days:'contractual days',fte:'reference FTE'},unitShort:{hours:'h',days:'contractual days',fte:'FTE'},
 hideDelta:'Hide workload gaps',showDelta:'Show workload gaps',
 period:'Period',from:'From',to:'To',previous:'Previous period',next:'Next period',today:'Today',navigation:'Period navigation',
 periodModes:{legacy:'Rolling horizon from the filters',week:'ISO week',month:'Month',quarter:'Quarter',semester:'Half-year',year:'Year',rolling3:'3 months including the current month',rolling6:'6 months including the current month',rolling12:'12 months including the current month',custom:'Custom'},
 legend:'Series legend',seriesShort:{capacity:'Forecast capacity',observedCapacity:'Reconstructed capacity',planned:'Recorded plan',assigned:'Assigned workload',actual:'Approved time',available:'Availability',overload:'Individual overload'},
 forecastDelta:'Forecast workload gap',assignedDelta:'Assignment gap for selected scope',
 underload:'Underload in scope',overload:'Overload in scope',
 explainDelta:'Hatching shows the workload gap in the displayed scope. Availability also accounts for other commitments.',
 scoped:'Plan, assignments and actuals follow the filtered projects. Availability and overload include all accessible commitments for those resources.',
 portfolio:'Project task effort, assignments and approved time remain separate.',
 partialSources:'Use chart coverage to see which resources have planned effort and approved time recorded for the period.',
 partial:'Partial comparison for measurable resources',
 conversion:'Amounts are converted for each resource and period before aggregation.',
 unitDetails:{hours:'Project task effort and approved time are shown separately from assignments.',days:'Conversion uses each contractual working day.',fte:'FTE values from separate periods cannot be added.'},
 noVisibleMeasures:'The visible series have no measures. Change the view or re-enable a series in the legend.',
 unavailable:'Measure unavailable',invalidPeriod:'Check the start and end dates for the period.',
 planActual:'Plan and actual coverage',measures:'Measurement coverage',datedSources:'Resources with a dated source in each period. Recorded totals may cover only part of the scope.',
 known:'Measurable resources',population:'Resources in scope',totalCapacity:'Full capacity total',totalAssigned:'Full assigned total',excluded:'Assignments outside comparison (h)',
 withPlan:'With dated project plan',withActual:'With approved time',
 sourceDetails:'Series sources, calculations and availability',last:'Last',peak:'Peak',constant:'constant',missing:'missing',
 limits:n=>`Minimums, maximums and coverage for ${n} series`,
 tooltipCoverage:(known,total)=>`Capacity and assignments are measurable for ${known}/${total} resources. Plan and approved time use recorded sources.`,
};
export const resourceWorkloadChartCopy=(english:boolean)=>english?enChart:frChart;

export type ResourceChartShape='combined'|'bars'|'lines';
/** Short axis/readout only; the selected horizon and full date range remain in
 * controls, tooltip and exported rows. No dataset or period calculation here. */
export type ResourceWorkloadAxisScale='day'|'week'|'month'|'quarter'|'semester'|'year';
export function resourceWorkloadPeriodLabel(from:string,to:string,fallback:string,scale?:ResourceWorkloadAxisScale,locale:'en'|'fr'='fr'){
 const parse=(value:string)=>{const date=new Date(value+'T00:00:00Z');return /^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value?date:null;};
 const first=parse(from),last=parse(to);
 if(!first||!last||from>to)return fallback;
 const date=(value:string)=>value.slice(8,10)+'/'+value.slice(5,7);
 // Reporting grain is supplied by the caller. A partial month/week must not
 // silently become a daily bucket; this never changes source period bounds.
 if(scale==='week'){
  const thursday=new Date(first.getTime());
  thursday.setUTCDate(thursday.getUTCDate()+3-((thursday.getUTCDay()+6)%7));
  const yearStart=Date.UTC(thursday.getUTCFullYear(),0,1);
  return (locale==='en'?'W':'S')+String(Math.ceil(((thursday.getTime()-yearStart)/86400000+1)/7)).padStart(2,'0');
 }
 if(scale==='month')return new Intl.DateTimeFormat(locale==='en'?'en-GB':'fr-FR',{month:'short',timeZone:'UTC'}).format(first);
 if(scale==='quarter')return (locale==='en'?'Q':'T')+(Math.floor(first.getUTCMonth()/3)+1);
 if(scale==='semester')return (locale==='en'?'H':'S')+(Math.floor(first.getUTCMonth()/6)+1)+' · '+first.getUTCFullYear();
 if(scale==='year')return String(first.getUTCFullYear());
 if(scale==='day')return date(from);
 if(from===to)return date(from);
 return from.slice(0,7)===to.slice(0,7)?from.slice(8,10)+'–'+date(to):date(from)+'–'+date(to);
}
export function resourceSeriesMark(shape:ResourceChartShape,key:typeof resourceWorkloadSeries[number]['key']){
 return shape==='bars'||(shape==='combined'&&['planned','assigned','actual'].includes(key))?'bar':'line';
}
/** A projection of the already converted canonical capacity, never a second
 * calendar calculation or an invented attendance measure. Today's open day is
 * deliberately not declared complete. Each unit retains the same series. */
export function resourceReconstructedCapacity(value:number|null,from:string,to:string,measurementDate:string,english=false){
 const validDate=(date:string)=>/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date+'T00:00:00Z'))&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date;
 if(![from,to,measurementDate].every(validDate)||from>to)return {value:null,reason:english?'Invalid reconstruction period.':'Période de reconstitution invalide.'};
 if(to>=measurementDate)return {value:null,reason:english?'Reconstructed capacity requires a fully elapsed period.':'La période n’est pas entièrement écoulée ; aucune capacité réelle future n’est supposée.'};
 if(value===null||!Number.isFinite(value))return {value:null,reason:english?'Required contract, calendar or event data is incomplete.':'Les contrats, calendriers ou événements nécessaires ne sont pas tous renseignés.'};
 return {value,reason:null};
}

export type ResourceWorkloadFocus='loads'|'deltas';
/** Global capacity/assignment balance only. It never replaces the canonical
 * sum of individual overloads, which may coexist with global spare capacity. */
export function resourceWorkloadDeltaBands(capacity:number|null,assigned:number|null,availability?:number|null){
 // A project shows only its own assignment bars, but spare capacity includes every project.
 const committed=availability===undefined?assigned:capacity===null||availability===null?null:capacity-availability;
 if(capacity===null||committed===null||!Number.isFinite(capacity)||!Number.isFinite(committed))return {underloadBand:null,overloadBand:null,underload:null,overload:null};
 const rawBalance=capacity-committed;
 // Arithmetic noise is not a business overload. Retain all material deltas.
 const balance=Math.abs(rawBalance)<=Number.EPSILON*32*Math.max(1,Math.abs(capacity),Math.abs(committed))?0:rawBalance;
 return {underloadBand:balance>0?[committed,capacity] as [number,number]:null,overloadBand:balance<0?[capacity,committed] as [number,number]:null,underload:Math.max(balance,0),overload:Math.max(-balance,0)};
}
export function resourceCombinedSeries(key:typeof resourceWorkloadSeries[number]['key']){return !['available','overload'].includes(key);}

/** View choices never relabel assigned commitments as approved actual Time. */
export type ResourceWorkloadScenario='forecast'|'actual'|'both';
export function resourceScenarioSeries(scenario:ResourceWorkloadScenario,key:typeof resourceWorkloadSeries[number]['key'],showApproved=false){
 if(key==='actual')return scenario!=='forecast'&&showApproved;
 if(key==='capacity'||key==='planned')return scenario!=='actual';
 if(key==='observedCapacity'||key==='assigned')return scenario!=='forecast';
 return false;
}
export function resourceVisibleComparisonBands(focus:ResourceWorkloadFocus,scenario:ResourceWorkloadScenario,hidden:readonly string[]){
 const enabled=focus==='deltas';
 return {
  forecast:enabled&&scenario!=='actual'&&!hidden.includes('capacity')&&!hidden.includes('planned'),
  actual:enabled&&scenario!=='forecast'&&!hidden.includes('observedCapacity')&&!hidden.includes('assigned'),
 };
}
export function resourceWorkloadCapacityDisplay(comparable:number|null,total:number|null,absencesKnown:boolean){
 return absencesKnown?comparable??total:null;
}
export function resourceWorkloadComparisonBands(row:{capacity:number|null;observedCapacity:number|null;planned:number|null;assigned:number|null;available:number|null;forecastComparable?:boolean|number;assignmentComparable?:boolean|number}){
 const forecast=resourceWorkloadDeltaBands(row.forecastComparable===false||row.forecastComparable===0?null:row.capacity,row.planned);
 // The shaded interval must match the displayed bar/curve. Global availability
 // remains a distinct canonical measure and is never overwritten by this scope gap.
 const actual=resourceWorkloadDeltaBands(row.assignmentComparable===false||row.assignmentComparable===0?null:row.observedCapacity,row.assigned);
 return {forecastDeltaBand:forecast.underloadBand??forecast.overloadBand,forecastOverloaded:(forecast.overload??0)>0,actualDeltaBand:actual.underloadBand??actual.overloadBand,actualOverloaded:(actual.overload??0)>0,forecastUnderload:forecast.underload,forecastOverload:forecast.overload,actualUnderload:actual.underload,actualOverload:actual.overload};
}
