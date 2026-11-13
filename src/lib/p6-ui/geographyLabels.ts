import type {P6MetricFormat,P6Locale} from './formatters.ts';

const localeId:Record<P6Locale,string>={fr:'fr-FR',en:'en-GB',es:'es-ES'};

/** Compact visible label for map markers; exact values remain in tooltip and table. */
export function formatP6MapMarker(value:number,format:P6MetricFormat,locale:P6Locale){
 const options:Intl.NumberFormatOptions={notation:'compact',maximumFractionDigits:1};
 if(format.unit==='currency'||format.unit==='millionsCurrency'){
  const amount=format.unit==='millionsCurrency'?value*1_000_000:value;
  return new Intl.NumberFormat(localeId[locale],{...options,style:'currency',currency:format.currency??'EUR',currencyDisplay:'narrowSymbol'}).format(amount);
 }
 const measured=new Intl.NumberFormat(localeId[locale],options).format(value);
 if(format.unit==='percent')return `${measured} %`;
 if(format.unit==='hours')return `${measured} h`;
 if(format.unit==='days')return `${measured} j`;
 if(format.unit==='months')return `${measured} mois`;
 if(format.unit==='currencyPerHour')return `${measured} ${format.currency??'EUR'}/h`;
 if(format.unit==='currencyPerDay')return `${measured} ${format.currency??'EUR'}/j`;
 return measured;
}
