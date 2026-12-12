import {resourceEmploymentPeriodError} from './resourceContracts.ts';
import {staffingNeedVersionAdvanced} from './staffingNeedReceipt.ts';

type EmploymentExit={departureDate:string;status:string};
type StoredExit={departure_date?:string|null;employment_status?:string|null};

export function resourceEmploymentExitChanged(before:StoredExit,next:EmploymentExit){
 const status=before.employment_status??'active';
 return (before.departure_date??'')!==next.departureDate
  || status!==next.status&&(['notice_period','departed'].includes(status)||['notice_period','departed'].includes(next.status));
}

export function resourceEmploymentExitIssue(before:StoredExit,next:EmploymentExit,today:string){
 if(!resourceEmploymentExitChanged(before,next)||next.status!=='departed')return null;
 if(!next.departureDate)return 'departure-required';
 if(next.departureDate>today)return 'departure-future';
 return null;
}

export function resourceCanPlanNotice(arrival:string,next:EmploymentExit,today:string){
 return next.departureDate>today&&['active','probation','preboarding'].includes(next.status)
  &&!resourceEmploymentPeriodError(arrival,next.departureDate);
}

export function resourceEmploymentExitConfirmed(
 identity:{organizationId:string;employeeId:string;expectedVersion:string},
 next:EmploymentExit,
 row:(StoredExit&{organization_id:string;id:string;updated_at:string})|null,
){
 return !!row&&row.id===identity.employeeId&&row.organization_id===identity.organizationId
  &&staffingNeedVersionAdvanced(identity.expectedVersion,row.updated_at)
  &&row.departure_date===(next.departureDate||null)&&row.employment_status===next.status;
}
