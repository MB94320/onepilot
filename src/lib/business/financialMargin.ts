function measuredNumber(value:unknown){
  if(typeof value!=="number"&&(typeof value!=="string"||!value.trim()))return null;
  const number=Number(value);
  return Number.isFinite(number)?number:null;
}

export function financialMarginRate(production:unknown,cost:unknown,reported?:unknown){
  const measuredProduction=measuredNumber(production);
  if(measuredProduction===null||measuredProduction===0)return null;
  const reportedRate=measuredNumber(reported);
  if(reportedRate!==null)return reportedRate;
  const measuredCost=measuredNumber(cost);
  return measuredCost===null?null:(measuredProduction-measuredCost)/measuredProduction*100;
}
