"use client";

import {P6Button,P6PropertyGrid} from '@/components/p6/P6Primitives';
import {GoldenFormSection,goldenInputClassName} from '@/components/golden/GoldenPage';
import type {ResourceWeekReference} from '@/lib/hr/resourceWeekReference';

export type WorkDayKey =
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday"
  | "sunday";

export type WorkDayPattern = {
  morningHours: string;
  afternoonHours: string;
};

export type WeeklyWorkPatternValue = {
  fullTimeReference?:ResourceWeekReference|null;
  days: Record<
    WorkDayKey,
    WorkDayPattern
  >;
};

export type WeeklyWorkPatternSummary = {
  weeklyHours: number;
  workedDays: number;
  averageDailyHours: number;
  mondayHours: number;
  tuesdayHours: number;
  wednesdayHours: number;
  thursdayHours: number;
  fridayHours: number;
  saturdayHours: number;
  sundayHours: number;
};

type HrWeeklyWorkPatternFieldsProps = {
  value: WeeklyWorkPatternValue;
  workingTimeType: string;
  referenceLabel?: string;
  referenceWeeklyHours?: number | null;

  onChange: (
    value: WeeklyWorkPatternValue,
    summary: WeeklyWorkPatternSummary,
  ) => void;
};

const dayDefinitions: Array<{
  key: WorkDayKey;
  label: string;
}> = [
  {
    key: "monday",
    label: "Lundi",
  },
  {
    key: "tuesday",
    label: "Mardi",
  },
  {
    key: "wednesday",
    label: "Mercredi",
  },
  {
    key: "thursday",
    label: "Jeudi",
  },
  {
    key: "friday",
    label: "Vendredi",
  },
  {
    key: "saturday",
    label: "Samedi",
  },
  {
    key: "sunday",
    label: "Dimanche",
  },
];


const emptyPattern: Record<
  WorkDayKey,
  WorkDayPattern
> = {
  monday: {
    morningHours: "0",
    afternoonHours: "0",
  },
  tuesday: {
    morningHours: "0",
    afternoonHours: "0",
  },
  wednesday: {
    morningHours: "0",
    afternoonHours: "0",
  },
  thursday: {
    morningHours: "0",
    afternoonHours: "0",
  },
  friday: {
    morningHours: "0",
    afternoonHours: "0",
  },
  saturday: {
    morningHours: "0",
    afternoonHours: "0",
  },
  sunday: {
    morningHours: "0",
    afternoonHours: "0",
  },
};

function parseHours(value: string) {
  const normalizedValue = value
    .trim()
    .replace(",", ".");

  if (
    normalizedValue.length === 0
  ) {
    return NaN;
  }

  const parsedValue = Number(
    normalizedValue,
  );

  return Number.isFinite(
    parsedValue,
  )
    && parsedValue>=0 && parsedValue<=12 ? parsedValue : NaN;
}

function formatHours(value: number) {
  if(!Number.isFinite(value))return 'Non renseigné';
  return new Intl.NumberFormat(
    "fr-FR",
    {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    },
  ).format(value);
}

function clonePattern(
  pattern: Record<
    WorkDayKey,
    WorkDayPattern
  >,
) {
  return {
    monday: {
      ...pattern.monday,
    },
    tuesday: {
      ...pattern.tuesday,
    },
    wednesday: {
      ...pattern.wednesday,
    },
    thursday: {
      ...pattern.thursday,
    },
    friday: {
      ...pattern.friday,
    },
    saturday: {
      ...pattern.saturday,
    },
    sunday: {
      ...pattern.sunday,
    },
  };
}

/** @deprecated A default has no contractual authority. Choose an explicit reference. */
export function createDefaultWeeklyWorkPattern():WeeklyWorkPatternValue {return createUnspecifiedWeeklyWorkPattern();}

export function createEmptyWeeklyWorkPattern(): WeeklyWorkPatternValue {
  return {
    days: clonePattern(
      emptyPattern,
    ),
  };
}

export function createUnspecifiedWeeklyWorkPattern():WeeklyWorkPatternValue {
  return {days:Object.fromEntries(dayDefinitions.map(day=>[day.key,{morningHours:'',afternoonHours:''}])) as WeeklyWorkPatternValue['days']};
}

export function calculateWeeklyWorkPatternSummary(
  value: WeeklyWorkPatternValue,
): WeeklyWorkPatternSummary {
  const dayHours = {
    mondayHours:
      parseHours(
        value.days.monday
          .morningHours,
      ) +
      parseHours(
        value.days.monday
          .afternoonHours,
      ),

    tuesdayHours:
      parseHours(
        value.days.tuesday
          .morningHours,
      ) +
      parseHours(
        value.days.tuesday
          .afternoonHours,
      ),

    wednesdayHours:
      parseHours(
        value.days.wednesday
          .morningHours,
      ) +
      parseHours(
        value.days.wednesday
          .afternoonHours,
      ),

    thursdayHours:
      parseHours(
        value.days.thursday
          .morningHours,
      ) +
      parseHours(
        value.days.thursday
          .afternoonHours,
      ),

    fridayHours:
      parseHours(
        value.days.friday
          .morningHours,
      ) +
      parseHours(
        value.days.friday
          .afternoonHours,
      ),

    saturdayHours:
      parseHours(
        value.days.saturday
          .morningHours,
      ) +
      parseHours(
        value.days.saturday
          .afternoonHours,
      ),

    sundayHours:
      parseHours(
        value.days.sunday
          .morningHours,
      ) +
      parseHours(
        value.days.sunday
          .afternoonHours,
      ),
  };

  const weeklyHours =
    dayHours.mondayHours +
    dayHours.tuesdayHours +
    dayHours.wednesdayHours +
    dayHours.thursdayHours +
    dayHours.fridayHours +
    dayHours.saturdayHours +
    dayHours.sundayHours;

  const workedDays =
    Number.isFinite(weeklyHours)?Object.values(dayHours).filter(
      (hours) => hours > 0,
    ).length:NaN;

  const averageDailyHours =
    workedDays > 0
      ? weeklyHours / workedDays
      : Number.isFinite(weeklyHours)?0:NaN;

  return {
    weeklyHours,
    workedDays,
    averageDailyHours,
    ...dayHours,
  };
}


export default function HrWeeklyWorkPatternFields({
  value,
  workingTimeType,
  referenceLabel,
  referenceWeeklyHours,
  onChange,
}: HrWeeklyWorkPatternFieldsProps) {
  const summary =
    calculateWeeklyWorkPatternSummary(
      value,
    );

  const referenceHours = value.fullTimeReference
    ? Object.values(value.fullTimeReference.dailyHours).reduce((sum,hours)=>sum+hours,0)
    : workingTimeType==='full_time' ? summary.weeklyHours : NaN;

  const activityRate =
    referenceHours > 0
      ? (summary.weeklyHours / referenceHours) * 100
      : NaN;

  function emitChange(
    nextValue: WeeklyWorkPatternValue,
  ) {
    onChange(
      nextValue,
      calculateWeeklyWorkPatternSummary(
        nextValue,
      ),
    );
  }

  function handleDayChange(
    dayKey: WorkDayKey,
    field:
      | "morningHours"
      | "afternoonHours",
    fieldValue: string,
  ) {
    const nextValue: WeeklyWorkPatternValue =
      {
        ...value,
        days: {
          ...value.days,

          [dayKey]: {
            ...value.days[dayKey],
            [field]: fieldValue,
          },
        },
      };

    emitChange(nextValue);
  }

  function clearHours() {
    emitChange({...value,days:createUnspecifiedWeeklyWorkPattern().days});
  }

return <GoldenFormSection title="Semaine contractuelle" description="Heures explicites par demi-journée. Une case vide reste non renseignée ; saisir 0 pour une demi-journée non travaillée.">
 <div className="min-w-0 space-y-3 md:col-span-2">
  <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span>Référence : {referenceLabel??'non renseignée'} · {formatHours(referenceHours)} h par semaine</span><P6Button onClick={clearHours}>Effacer les horaires</P6Button></div>
  {value.fullTimeReference&&referenceWeeklyHours!=null&&Number.isFinite(referenceWeeklyHours)&&Math.abs(referenceHours-referenceWeeklyHours)>0.000001&&<p role="note" className="text-xs text-amber-700 dark:text-amber-300">Le référentiel porte maintenant {formatHours(referenceWeeklyHours)} h. Le contrat conserve sa référence datée de {formatHours(referenceHours)} h.</p>}
  <P6PropertyGrid items={[{label:'Organisation du temps',value:workingTimeType==='part_time'?'Temps partiel':workingTimeType==='annual_days'?'Forfait jours':workingTimeType==='custom'?'Personnalisé':workingTimeType==='full_time'?'Temps plein':'Non renseignée'},{label:'Heures hebdomadaires',value:Number.isFinite(summary.weeklyHours)?formatHours(summary.weeklyHours)+' h':'Non renseigné'},{label:'Jours travaillés',value:Number.isFinite(summary.workedDays)?formatHours(summary.workedDays):'Non renseigné'},{label:'Quotité calculable',value:Number.isFinite(activityRate)?new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(activityRate)+' %':'Non renseignée'}]}/>
  <div className="max-w-full overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
   <table className="w-full min-w-[340px] text-xs"><caption className="sr-only">Rythme contractuel · heures du matin et de l’après-midi pour chaque jour</caption><thead className="bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300"><tr>{['Jour','Matin (h)','Après-midi (h)','Total (h)'].map(label=><th scope="col" key={label} className="px-2 py-2 text-left font-medium">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-200 dark:divide-slate-700">
   {dayDefinitions.map(day=>{const pattern=value.days[day.key],total=parseHours(pattern.morningHours)+parseHours(pattern.afternoonHours);return <tr key={day.key}><th scope="row" className="px-2 py-2 text-left font-medium">{day.label}<span className="mt-0.5 block text-[11px] font-normal text-slate-500">{!Number.isFinite(total)?'Non renseigné':total>0?'Travaillé':'Non travaillé'}</span></th>{(['morningHours','afternoonHours'] as const).map(part=><td key={part} className="px-2 py-2"><input type="text" inputMode="decimal" aria-label={day.label+(part==='morningHours'?' matin (heures)':' après-midi (heures)')} value={pattern[part]} onChange={event=>handleDayChange(day.key,part,event.target.value)} className={goldenInputClassName+' min-w-0 text-right'}/></td>)}<td className="px-2 py-2 text-right tabular-nums">{formatHours(total)}</td></tr>;})}
   </tbody></table>
  </div>
  <p className="text-xs text-slate-500 dark:text-slate-400">La capacité applique ensuite calendrier et absences approuvées. La disponibilité déduit les engagements ; le réel vient exclusivement du Temps validé.</p>
 </div>
 </GoldenFormSection>;
}
