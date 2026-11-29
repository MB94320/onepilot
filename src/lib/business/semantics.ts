/** Single semantic palette for status, KPI and business visuals. No business authorization here. */
export const ColorRegistry = {
  success: 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200',
  warning: 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200',
  danger: 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950 dark:text-rose-200',
  info: 'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-700 dark:bg-sky-950 dark:text-sky-200',
  neutral: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200',
} as const;
export type BusinessTone = keyof typeof ColorRegistry;
/** Presentation within a lifecycle; does not turn a draft into a successful or failed decision. */
export const BadgeStateColors={transmission:'border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-700 dark:bg-indigo-950 dark:text-indigo-200',provisional:'border-orange-300 bg-orange-50 text-orange-800 dark:border-orange-700 dark:bg-orange-950 dark:text-orange-200',preparation:'border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-700 dark:bg-violet-950 dark:text-violet-200',confirmation:'border-cyan-300 bg-cyan-50 text-cyan-800 dark:border-cyan-700 dark:bg-cyan-950 dark:text-cyan-200',active:'border-green-300 bg-green-50 text-green-800 dark:border-green-700 dark:bg-green-950 dark:text-green-200',completion:'border-teal-300 bg-teal-50 text-teal-800 dark:border-teal-700 dark:bg-teal-950 dark:text-teal-200'} as const;
export type BadgeStateColor=keyof typeof BadgeStateColors;

export const semanticStates: Readonly<Record<string, BusinessTone>> = {
  critical:'danger',overdue:'danger',at_risk:'warning',inactive:'neutral',draft:'neutral',active:'success',archived:'neutral',planned:'info',actual:'success',forecast:'warning',
};
export const PlanVisualRegistry = {
  start: { accent:'border-cyan-400 dark:border-cyan-700', surface:'bg-cyan-50 dark:bg-cyan-950/40', column:'p6-offer-solo' },
  solo: { accent:'border-sky-400 dark:border-sky-700', surface:'bg-sky-50 dark:bg-sky-950/40', column:'p6-offer-solo' },
  pro: { accent:'border-indigo-500 dark:border-indigo-400', surface:'bg-indigo-50 dark:bg-indigo-950/40', column:'p6-offer-pro' },
  'business-360': { accent:'border-emerald-500 dark:border-emerald-700', surface:'bg-emerald-50 dark:bg-emerald-950/40', column:'p6-offer-business' },
  enterprise: { accent:'border-slate-400 dark:border-slate-500', surface:'bg-slate-100 dark:bg-slate-800', column:'p6-offer-enterprise' },
} as const;
/** These are concepts/metrics, not invented lifecycle statuses. */
export const BadgeConceptRegistry = {
  purchased:{label:'Licences souscrites',tone:'info'},used:{label:'Utilisées',tone:'success'},reserved:{label:'Réservées',tone:'warning'},available:{label:'Disponibles',tone:'neutral'},
  subscribed:{label:'Abonnement',tone:'success'},launch:{label:'Tarif de lancement',tone:'info'},standard:{label:'Tarif standard futur',tone:'neutral'},guarantee:{label:'Garantie tarifaire',tone:'info'},
  entitlement:{label:'Capacité incluse',tone:'success'},plannedAI:{label:'IA prévue · LOT11',tone:'warning'},resourceOnly:{label:'Ressource sans compte',tone:'neutral'},accountLinked:{label:'Compte rattaché',tone:'success'},
} as const satisfies Record<string,{label:string;tone:BusinessTone}>;
/** Lucide names resolved in one UI adapter; formula metadata never imports React. */
export const IconRegistry = {
  OTD:'PackageCheck',OQD:'BadgeCheck',DoD:'Timer',DSO:'HandCoins',InvoiceLag:'ReceiptText',risk:'ShieldAlert',quality:'BadgeCheck',finance:'CircleDollarSign',resource:'Users',delivery:'PackageCheck',invoice:'ReceiptText',document:'Files',audit:'ClipboardCheck',CAPA:'ListChecks',AI:'Sparkles',performance:'ChartNoAxesCombined',capacity:'Users',planning:'CalendarDays',margin:'CircleDollarSign',
} as const;
export type BusinessIconKey = keyof typeof IconRegistry;

/** Stable categorical colors, distinct from health/status and never dataset-index colors. */
export const BadgeCategoryColors={
 finance:'border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-700 dark:bg-violet-950 dark:text-violet-200',
 customer:'border-cyan-300 bg-cyan-50 text-cyan-800 dark:border-cyan-700 dark:bg-cyan-950 dark:text-cyan-200',
 project:'border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-700 dark:bg-indigo-950 dark:text-indigo-200',
 audit:'border-teal-300 bg-teal-50 text-teal-800 dark:border-teal-700 dark:bg-teal-950 dark:text-teal-200',
 risk:'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200',
 nonconformity:'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950 dark:text-rose-200',
 requirement:'border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-700 dark:bg-blue-950 dark:text-blue-200',
 gate:'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-700 dark:bg-sky-950 dark:text-sky-200',
 review:'border-fuchsia-300 bg-fuchsia-50 text-fuchsia-800 dark:border-fuchsia-700 dark:bg-fuchsia-950 dark:text-fuchsia-200',
 supplier:'border-orange-300 bg-orange-50 text-orange-800 dark:border-orange-700 dark:bg-orange-950 dark:text-orange-200',
 product:'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200',
 process:'border-purple-300 bg-purple-50 text-purple-800 dark:border-purple-700 dark:bg-purple-950 dark:text-purple-200',
 technical:'border-lime-300 bg-lime-50 text-lime-900 dark:border-lime-700 dark:bg-lime-950 dark:text-lime-200',
 planning:'border-yellow-300 bg-yellow-50 text-yellow-900 dark:border-yellow-700 dark:bg-yellow-950 dark:text-yellow-200',
 resources:'border-green-300 bg-green-50 text-green-800 dark:border-green-700 dark:bg-green-950 dark:text-green-200',
 skills:'border-pink-300 bg-pink-50 text-pink-800 dark:border-pink-700 dark:bg-pink-950 dark:text-pink-200',
 quality:'border-red-300 bg-red-50 text-red-800 dark:border-red-700 dark:bg-red-950 dark:text-red-200',
 contractual:'border-slate-400 bg-slate-50 text-slate-800 dark:border-slate-500 dark:bg-slate-900 dark:text-slate-200',
 security:'border-zinc-400 bg-zinc-100 text-zinc-800 dark:border-zinc-500 dark:bg-zinc-900 dark:text-zinc-200',
 organization:'border-stone-400 bg-stone-100 text-stone-800 dark:border-stone-500 dark:bg-stone-900 dark:text-stone-200',
 other:'border-gray-300 bg-gray-50 text-gray-700 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200',

} as const;
export function badgeCategory(value:string):keyof typeof BadgeCategoryColors|null{
 const key=value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/[ _/]+/g,'-');
 const aliases:Record<string,keyof typeof BadgeCategoryColors>={quote:'review',devis:'review',order:'product',commande:'product',contract:'contractual',contrat:'contractual',planning:'planning',planification:'planning',resources:'resources',ressources:'resources',skills:'skills',competences:'skills',quality:'quality',qualite:'quality',commercial:'review',contractual:'contractual',contractuel:'contractual',security:'security',securite:'security',organization:'organization',organisation:'organization',other:'other',autre:'other',finance:'finance',financial:'finance',financier:'finance',client:'customer',customer:'customer',project:'project',projet:'project',audit:'audit',risk:'risk',risque:'risk',menace:'nonconformity',threat:'nonconformity',opportunite:'product',opportunity:'product',nonconformity:'nonconformity','non-conformite':'nonconformity','non-conformity':'nonconformity',requirement:'requirement',exigence:'requirement',gate:'gate',review:'review',revue:'review',supplier:'supplier',fournisseur:'supplier',product:'product',produit:'product','produit-livrable':'product',process:'process',processus:'process',technical:'technical',technique:'technical',document:'requirement',rapport:'audit',logiciel:'technical',software:'technical',materiel:'product',hardware:'product'};
 return Object.hasOwn(aliases,key)?aliases[key]:null;
}
/** Category metadata is presentation-only; it never changes codes, sort, exports or permissions. */
export type BusinessBadgeKind='semantic'|'category';
export type BusinessBadgeMetadata={kind:BusinessBadgeKind;namespace?:string};
const normalizeBadgeKey=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/[ _/]+/g,'-');
export function isMissingCategoryValue(value:unknown){
 const key=normalizeBadgeKey(String(value??''));
 return !key||['-','—','n-a','na','null','unknown','inconnu','inconnue','non-renseigne','non-renseignee','unite-non-renseignee','unite-inconnue','unknown-unit','non-applicable','non-disponible','valeur-historique-a-requalifier'].includes(key);
}
/** All nominal fields can opt in, including organisation-specific catalogues not known in code. */
export function businessBadgeMetadata(column:{key:string;label:string;badge?:BusinessBadgeMetadata|false;filter?:{kind:string;options?:readonly unknown[]}}):BusinessBadgeMetadata|undefined{
 if(column.badge!==undefined)return column.badge||undefined;
 const key=normalizeBadgeKey(column.key),label=normalizeBadgeKey(column.label);
 // References and identities can contain category words without being categorical fields.
 if(/(^|-)(id|reference|ref|code|url|uri|path|filename|file|fichier)(-|$)/.test(key)||/^(reference|code|identifiant|numero|intitule|nom|description|commentaire|date|debut|fin|montant|volume|charge|cout|taux)(-|$)/.test(label))return undefined;
 if(/(^|-)(status|statut|state|etat|priority|priorite|validation|decision|severity|severite|criticite|health|sante|effectiveness)(-|$)/.test(key)||/^(statut|etat|priorite|validation|decision|severite|criticite|sante|efficacite)(-|$)/.test(label))return {kind:'semantic'};
 if(/(^|-)(unit|units|unite|unites|uom)(-|$)/.test(key)||/^(unit|units|unite|unites)(-|$)/.test(label))return {kind:'category',namespace:'measurement_unit'};
 if(/(^|-)(category|categorie|categories|type|kind|nature|family|famille|origin|origine|source|channel|canal|method|methode|strategy|strategie|role|profil|profile|country|pays|currency|devise|mode|format|domain|domaine|module|sector|secteur|classification|referentiel|unit|unite|site|department|departement|service|function|fonction|job|metier|contract|contrat|calendar|calendrier)(-|$)/.test(key)||/^(categorie|type|nature|famille|origine|source|canal|methode|strategie|role|profil|pays|devise|mode|format|domaine|module|secteur|classification|referentiel|unit|unite|site|department|departement|service|function|fonction|job|metier|contract|contrat|calendar|calendrier)(-|$)/.test(label)||column.filter?.options?.length||['status','role','plan','organization'].includes(column.filter?.kind??''))return {kind:'category',namespace:key};
 return undefined;
}
export function isBusinessBadgeColumn(key:string,label:string){return Boolean(businessBadgeMetadata({key,label}));}
/** Canonical aliases share a color across modules; other category codes stay stable across sort/filter/F5. */
/** Governed nominal lists: stable canonical values, distinct colors within each list. */
export const CategoryValueColorRegistry:Readonly<Record<string,Readonly<Record<string,keyof typeof BadgeCategoryColors>>>>={
 document_category:{template:'requirement',procedure:'process',instruction:'supplier',process:'review',reference:'project',record:'product',evidence:'audit',report:'risk',quality:'quality'},
 document_phase:{avv:'review',delivery:'project',transverse:'audit','avv et delivery':'process','avv & delivery':'process',launch:'product',closure:'contractual'},
 business_domain:{admin:'organization',profile:'customer',pilotage:'audit',commerce:'review',projects:'project',resources:'resources',hr:'resources',quality:'quality',finance:'finance',documents:'requirement'},
 measurement_unit:{hour:'requirement',day:'finance',half_day:'customer',fte:'audit',minute:'risk',week:'project',month:'supplier',year:'resources'},
 opportunity_stage:{discovery:'finance',qualification:'customer',proposal:'project',negotiation:'risk',won:'product',lost:'nonconformity'},
};
/** Unit identity is display-only: aliases never perform a quantity conversion. */
const measurementUnitAliases:Readonly<Record<string,string>>={
 h:'hour',hr:'hour',hrs:'hour',hour:'hour',hours:'hour',heure:'hour',heures:'hour',
 d:'day',j:'day',day:'day',days:'day',jour:'day',jours:'day','jour-homme':'day','jours-homme':'day','jours-hommes':'day','person-day':'day','person-days':'day','man-day':'day','man-days':'day','j.h':'day','j.h.':'day',
 'half-day':'half_day','half-days':'half_day','demi-journee':'half_day','demi-journees':'half_day','demi-j':'half_day',
 fte:'fte',etp:'fte','fte-reference':'fte','etp-de-reference':'fte',
 min:'minute',minute:'minute',minutes:'minute',week:'week',weeks:'week',semaine:'week',semaines:'week',month:'month',months:'month',mois:'month',year:'year',years:'year',an:'year',ans:'year',annee:'year',annees:'year',
};
export function measurementUnitBadgeColor(value:unknown):keyof typeof BadgeCategoryColors|null{
 const key=normalizeBadgeKey(String(value??'')),unit=Object.hasOwn(measurementUnitAliases,key)?measurementUnitAliases[key]:undefined;
 return unit?CategoryValueColorRegistry.measurement_unit[unit]:null;
}
export function categoryBadgeColor(value:unknown,label=String(value??''),reference?:string){
 if(isMissingCategoryValue(value)||isMissingCategoryValue(label))return null;
 const unitReference=reference&&/(^|-)(measurement-unit|unit|units|unite|unites|uom)(-|$)/.test(normalizeBadgeKey(reference));
 if(unitReference){const unitColor=measurementUnitBadgeColor(value)??measurementUnitBadgeColor(label);if(unitColor)return unitColor;}
 const catalogue=reference&&Object.hasOwn(CategoryValueColorRegistry,reference)?CategoryValueColorRegistry[reference]:undefined;
 const key=String(value??'');if(catalogue&&Object.hasOwn(catalogue,key))return catalogue[key];
 const known=badgeCategory(String(value))??badgeCategory(label);if(known)return known;
 const slots=Object.keys(BadgeCategoryColors) as (keyof typeof BadgeCategoryColors)[];
 let hash=2166136261;for(const char of normalizeBadgeKey(String(value)))hash=Math.imul(hash^char.charCodeAt(0),16777619);
 return slots[(hash>>>0)%slots.length];
}
