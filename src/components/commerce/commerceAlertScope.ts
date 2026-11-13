export const commerceAlertIssues=['missingDate','missingClient','missingRevenue','missingProbability'] as const;
export type CommerceAlertIssue=(typeof commerceAlertIssues)[number];

type AlertRow={
 target_date:string|null;
 third_party_id:string|null;
 amount:number|null;
 probability_percent:number|null;
};

export function commerceAlertIssue(value:string):CommerceAlertIssue|''{
 return commerceAlertIssues.includes(value as CommerceAlertIssue)?value as CommerceAlertIssue:'';
}

/** Filter only the measured missing fields in the currently loaded Commerce scope. */
export function commerceAlertRows<T extends AlertRow>(rows:readonly T[],knownOrganizations:{has(id:string):boolean},issue:CommerceAlertIssue|''){
 return rows.filter(row=>{
  const missingDate=!row.target_date;
  const missingClient=!row.third_party_id||!knownOrganizations.has(row.third_party_id);
  const missingRevenue=row.amount===null;
  const missingProbability=row.probability_percent===null;
  return issue==='missingDate'?missingDate
   :issue==='missingClient'?missingClient
   :issue==='missingRevenue'?missingRevenue
   :issue==='missingProbability'?missingProbability
   :missingDate||missingClient||missingRevenue||missingProbability;
 });
}
