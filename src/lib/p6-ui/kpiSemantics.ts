import type {BusinessTone} from '../business/semantics.ts';

/** Presentation only. Never infer a result, completion or permission from color. */
export const kpiSemantics={
 volume:{tone:'neutral',icon:'volume'},
 in_progress:{tone:'warning',icon:'progress'},
 completed:{tone:'success',icon:'complete'},
 open_actions:{tone:'info',icon:'actions'},
 review:{tone:'warning',icon:'review'},
 missing:{tone:'warning',icon:'missing'},
 overdue:{tone:'danger',icon:'alert'},
 critical:{tone:'danger',icon:'alert'},
 context:{tone:'info',icon:'context'},
 unknown:{tone:'neutral',icon:'unknown'},
} as const satisfies Record<string,{tone:BusinessTone;icon:string}>;
export type KpiMeaning=keyof typeof kpiSemantics;
