import { timezoneCountries } from './timezoneCountries.ts';
export { normalizeSearch } from './search.ts';
export const timezoneGroups=['Europe','Afrique','Amériques','Moyen-Orient','Asie','Océanie','UTC'] as const;
const cities:Readonly<Record<string,string>>={'Europe/Paris':'Paris','Europe/London':'Londres','America/New_York':'New York','America/Montreal':'Montréal','Africa/Casablanca':'Casablanca','Africa/Dakar':'Dakar','Asia/Dubai':'Dubaï','Asia/Riyadh':'Riyad','Asia/Singapore':'Singapour','Asia/Tokyo':'Tokyo','Australia/Sydney':'Sydney'};
const aliases:Readonly<Record<string,string>>={'America/Montreal':'CA','Asia/Calcutta':'IN','Asia/Katmandu':'NP','Europe/Kiev':'UA','Asia/Rangoon':'MM','Asia/Saigon':'VN','America/Buenos_Aires':'AR','America/Godthab':'GL'};
const middleEast=new Set(['AE','SA','QA','BH','OM','KW','IL','PS','JO','LB','SY','IQ','IR','YE']);
const regionNames=new Intl.DisplayNames(['fr'],{type:'region'});
const searchRegionNames=['en','es'].map(locale=>new Intl.DisplayNames([locale],{type:'region'}));
export type TimezoneOption={value:string;label:string;group:string;keywords:string};
export function timezoneOption(value:string):TimezoneOption {
 const country=timezoneCountries[value]??aliases[value]??'';
 const city=cities[value]??value.split('/').slice(-1)[0].replaceAll('_',' ');const label=value==='UTC'?'UTC — Temps universel':city+(country?' — '+regionNames.of(country):'');
 const region=value.split('/')[0];const group=value==='UTC'||region==='Etc'?'UTC':middleEast.has(country)?'Moyen-Orient':region==='Europe'?'Europe':region==='Africa'?'Afrique':region==='America'?'Amériques':['Australia','Pacific','Antarctica'].includes(region)?'Océanie':region==='Atlantic'?(['CV','SH'].includes(country)?'Afrique':['BM','FK','GS'].includes(country)?'Amériques':'Europe'):region==='Indian'&&['MG','MU','RE','YT','KM','SC'].includes(country)?'Afrique':'Asie';
 return {value,label,group,keywords:[value,city,label,country,...(country?searchRegionNames.map(names=>names.of(country)??''):[])].join(' ')};
}
export function timezoneOptions(selected:string):TimezoneOption[]{return [...new Set([...Intl.supportedValuesOf('timeZone'),'UTC','America/Montreal',selected])].filter(Boolean).map(timezoneOption).sort((a,b)=>timezoneGroups.indexOf(a.group as typeof timezoneGroups[number])-timezoneGroups.indexOf(b.group as typeof timezoneGroups[number])||a.label.localeCompare(b.label,'fr'));}
