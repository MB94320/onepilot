import {dateDay} from '../business/calendar.ts';

type PilotageDateRegister='reports'|'objectives';

function record(value:unknown):Record<string,unknown>{
  return value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
}

export function pilotageRegisterFilterDate(value:unknown):string|null{
  const candidate=typeof value==='string'?value.trim():'';
  if(candidate.length!==10)return null;
  try{return dateDay(candidate),candidate;}catch{return null;}
}

/** A dated register filter includes only rows with a canonical date on or
 * before the selected boundary. Undated and malformed rows are not silently
 * mixed into a dated result. Invalid filter input is ignored. */
export function pilotageRecordMatchesEndDate(register:PilotageDateRegister,value:unknown,end:unknown){
  const boundary=pilotageRegisterFilterDate(end);
  if(!boundary)return true;
  const row=record(value);
  const rowDate=pilotageRegisterFilterDate(register==='reports'?row.period_end:row.target_date);
  return rowDate!==null&&rowDate<=boundary;
}
