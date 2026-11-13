"use client";

import {useMemo,type ReactNode} from "react";
import {p6CurrencyOptions} from '@/lib/p6-ui/currencyOptions';
import {formatResourceMoney} from '@/lib/hr/resourceMoney';
import {GoldenFormSection,goldenInputClassName} from "@/components/golden/GoldenPage";
import {P6PropertyGrid} from "@/components/p6/P6Primitives";
import {ResourceWorkflowSelector as P6WorkflowSelector} from "@/components/hr/HrReferenceUi";
import {p6Typography} from "@/lib/p6-ui/typography";
import {
  BadgeEuro,
  BriefcaseBusiness,
  Calculator,
  Clock3,
  Euro,
  Percent,
  TrendingUp,
} from "lucide-react";

export type CompensationMode =
  | "salary"
  | "daily_rate"
  | "hourly_rate";

export type EmployerChargeProfile = {
  id: string;
  code: string;
  name: string;
  charge_rate: number;
  is_default: boolean;
};

export type HrCompensationValue = {
  costCurrency: string;
  compensationMode: CompensationMode;
  employerChargeProfileId: string;
  employerChargeRatePercent: string;
  annualGrossSalary: string;
  externalDailyRate: string;
  externalHourlyRate: string;
  externalOverheadRatePercent: string;
  dailyWorkingHours: string;
  weeklyHours: string;
  annualWorkingDays: string;
};

type HrCompensationFieldsProps = {
  value: HrCompensationValue;
  chargeProfiles: EmployerChargeProfile[];
  activityRatePercent?: string;

  onChange: (
    value: HrCompensationValue,
  ) => void;
};

const inputClassName = goldenInputClassName;
const selectClassName = goldenInputClassName;

function parseNumber(
  value: string | undefined,
  fallback = NaN,
) {
  const normalizedValue = String(
    value ?? "",
  )
    .trim()
    .replace(",", ".");

  if (
    normalizedValue.length === 0
  ) {
    return fallback;
  }

  const parsedValue = Number(
    normalizedValue,
  );

  return Number.isFinite(
    parsedValue,
  )
    ? parsedValue
    : fallback;
}


function formatNumber(
  value: number,
  maximumFractionDigits = 2,
) {
  if(!Number.isFinite(value))return 'Non renseigné';
  return new Intl.NumberFormat(
    "fr-FR",
    {
      minimumFractionDigits: 0,
      maximumFractionDigits,
    },
  ).format(value);
}

function deduplicateChargeProfiles(
  chargeProfiles: EmployerChargeProfile[],
) {
  const seen = new Set<string>();

  return chargeProfiles.filter(
    (profile) => {
      if (!profile.id) {
        return false;
      }

      if (seen.has(profile.id)) {
        return false;
      }

      seen.add(profile.id);

      return true;
    },
  );
}

function Field({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className={'mb-1 block '+p6Typography.label}>
        {label}
      </span>

      {children}

      {description && (
        <p className="mt-1.5 text-xs leading-5 text-slate-500 dark:text-slate-400">
          {description}
        </p>
      )}
    </label>
  );
}



function CalculationCard({label,value,description,formula}: {label:string;value:string;description:string;formula:string;icon:React.ComponentType<{className?:string;strokeWidth?:number}>;accent?:string}) {
  return <P6PropertyGrid columns={2} items={[{label,value:<span className={p6Typography.kpiValue}>{value}</span>},{label:'Base de calcul',value:<div className="space-y-1"><p className={p6Typography.metadata}>{description}</p><details className="text-xs text-slate-500 dark:text-slate-400"><summary className="cursor-pointer focus-visible:outline-2 focus-visible:outline-indigo-500">Formule de l’aperçu</summary><p className="mt-1 break-words">{formula}</p></details></div>}]} />;
}

export default function HrCompensationFields({
  value,
  chargeProfiles,
  activityRatePercent,
  onChange,
}: HrCompensationFieldsProps) {
  const currencies=useMemo(()=>p6CurrencyOptions(value.costCurrency),[value.costCurrency]);
  const formatCurrency=(amount:number)=>formatResourceMoney(amount,value.costCurrency);
  const availableChargeProfiles =
    deduplicateChargeProfiles(
      chargeProfiles,
    );

  const annualGrossSalary =
    parseNumber(
      value.annualGrossSalary,
    );

  const activityRate =
    Math.min(
      1,
      Math.max(
        parseNumber(
          activityRatePercent,
          NaN,
        ) / 100,
        0,
      ),
    );

  const externalDailyRate =
    parseNumber(
      value.externalDailyRate,
    );

  const externalHourlyRate =
    parseNumber(
      value.externalHourlyRate,
    );

  const employerChargeRate =
    parseNumber(
      value.employerChargeRatePercent,
    ) / 100;

  const externalOverheadRate =
    parseNumber(
      value.externalOverheadRatePercent,
    ) / 100;

  const dailyWorkingHours =
    Math.max(
      parseNumber(
        value.dailyWorkingHours,
        NaN,
      ),
      0,
    );

  const annualWorkingDays =
    Math.max(
      parseNumber(
        value.annualWorkingDays,
        NaN,
      ),
      0,
    );

  const annualWorkingHours =
    annualWorkingDays > 0 && dailyWorkingHours > 0
      ? annualWorkingDays * dailyWorkingHours
      : NaN;

  const proratedAnnualGrossSalary =
    annualGrossSalary * activityRate;

  const monthlyGrossSalary =
    proratedAnnualGrossSalary / 12;

  const salaryAnnualLoadedCost =
    proratedAnnualGrossSalary *
    (1 + employerChargeRate);

  const salaryMonthlyLoadedCost =
    salaryAnnualLoadedCost / 12;

  const salaryGrossHourlyRate =
    annualWorkingHours > 0
      ? proratedAnnualGrossSalary /
        annualWorkingHours
      : NaN;

  const salaryGrossDailyCost =
    annualWorkingDays > 0
      ? proratedAnnualGrossSalary /
        annualWorkingDays
      : NaN;

  const salaryLoadedHourlyCost =
    annualWorkingHours > 0
      ? salaryAnnualLoadedCost /
        annualWorkingHours
      : NaN;

  const salaryLoadedDailyCost =
    annualWorkingDays > 0
      ? salaryAnnualLoadedCost /
        annualWorkingDays
      : NaN;

  const freelanceHourlyRate =
    externalDailyRate /
    dailyWorkingHours;

  const freelanceLoadedDailyCost =
    externalDailyRate *
    (1 + externalOverheadRate);

  const freelanceLoadedHourlyCost =
    freelanceLoadedDailyCost /
    dailyWorkingHours;

  const hourlyDailyRate =
    externalHourlyRate *
    dailyWorkingHours;

  const hourlyLoadedRate =
    externalHourlyRate *
    (1 + externalOverheadRate);

  const hourlyLoadedDailyCost =
    hourlyLoadedRate *
    dailyWorkingHours;

  const sourceAmount=value.compensationMode==='salary'?annualGrossSalary:value.compensationMode==='daily_rate'?externalDailyRate:externalHourlyRate;
  const sourceLabel=value.compensationMode==='salary'?'le salaire brut annuel de référence':value.compensationMode==='daily_rate'?'le tarif journalier d’achat':'le tarif horaire d’achat';
  function updateField<
    K extends keyof HrCompensationValue,
  >(
    field: K,
    fieldValue:
      HrCompensationValue[K],
  ) {
    onChange({
      ...value,
      [field]: fieldValue,
    });
  }

  function handleModeChange(
    compensationMode: CompensationMode,
  ) {
    onChange({
      ...value,
      compensationMode,
    });
  }

  function handleChargeProfileChange(
    profileId: string,
  ) {
    const selectedProfile =
      availableChargeProfiles.find(
        (profile) =>
          profile.id === profileId,
      );

    onChange({
      ...value,

      employerChargeProfileId:
        profileId,

      employerChargeRatePercent:
        selectedProfile
          ? String(
              Number(
                selectedProfile.charge_rate,
              ) * 100,
            )
          : value.employerChargeRatePercent,
    });
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2"><P6WorkflowSelector label="Base de rémunération" value={value.compensationMode} onChange={mode=>{if(mode==='salary'||mode==='daily_rate'||mode==='hourly_rate')handleModeChange(mode);}} items={[{key:'salary',label:'Salarié'},{key:'daily_rate',label:'Tarif journalier'},{key:'hourly_rate',label:'Tarif horaire'}]} /><p className={p6Typography.metadata}>Références de ce contrat daté. Ces aperçus ne constituent ni un réel comptable ni une mesure de capacité. Aucune conversion de devise.</p></div>
      <GoldenFormSection title="Devise contractuelle"><Field label="Devise des coûts contractuels" description="Source explicite pour la période de ce contrat. Aucune devise n’est déduite du pays ou de l’organisation."><select className={selectClassName} value={value.costCurrency} onChange={event=>updateField('costCurrency',event.target.value)}><option value="">Non renseignée</option>{currencies.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></Field></GoldenFormSection>

      {value.compensationMode ===
        "salary" && (
        <GoldenFormSection title="Base salariale">
            <Field
              label="Salaire brut annuel de référence"
              description="Base annuelle avant prorata éventuel du temps de travail."
            >
              <input
                type="number"
                min="0"
                step="0.01"
                value={
                  value.annualGrossSalary
                }
                onChange={(event) =>
                  updateField(
                    "annualGrossSalary",
                    event.target.value,
                  )
                }
                className={
                  inputClassName
                }
                placeholder="Ex. 42000"
              />
            </Field>

            <Field
              label="Profil de charges"
              description="Sélectionne un profil ou conserve le taux manuel."
            >
              <select
                value={
                  value.employerChargeProfileId
                }
                onChange={(event) =>
                  handleChargeProfileChange(
                    event.target.value,
                  )
                }
                className={
                  selectClassName
                }
              >
                <option value="">
                  Saisie manuelle
                </option>

                {availableChargeProfiles.map(
                  (profile) => (
                    <option
                      key={profile.id}
                      value={profile.id}
                    >
                      {profile.name}
                    </option>
                  ),
                )}
              </select>
            </Field>

            <Field
              label="Taux de charges employeur (%)"
              description="Taux utilisé pour calculer le coût chargé."
            >
              <input
                type="number"
                min="0"
                step="0.01"
                value={
                  value.employerChargeRatePercent
                }
                onChange={(event) =>
                  updateField(
                    "employerChargeRatePercent",
                    event.target.value,
                  )
                }
                className={
                  inputClassName
                }
                placeholder="Ex. 42"
              />
            </Field>

            <Field
              label="Heures hebdomadaires"
              description="Base calculée depuis la semaine de travail ou saisie manuellement."
            >
              <input
                type="number"
                min="0"
                step="0.01"
                value={
                  value.weeklyHours
                }
                onChange={(event) =>
                  updateField(
                    "weeklyHours",
                    event.target.value,
                  )
                }
                className={
                  inputClassName
                }
              />
            </Field>

            <Field
              label="Jours travaillés annuels"
              description="Base annuelle utilisée pour les coûts journaliers."
            >
              <input type="number" min="0" max="366" step="0.5" value={value.annualWorkingDays} onChange={event=>updateField('annualWorkingDays',event.target.value)} className={inputClassName} placeholder="Non renseignés" />
            </Field>

            <Field
              label="Heures par jour"
              description="Base de conversion contractuelle des tarifs ; la capacité et les absences restent calculées par le calendrier daté."
            >
              <input
                type="number"
                min="0"
                step="0.01"
                value={
                  value.dailyWorkingHours
                }
                onChange={(event) =>
                  updateField(
                    "dailyWorkingHours",
                    event.target.value,
                  )
                }
                className={
                  inputClassName
                }
              />
            </Field>
          </GoldenFormSection>
      )}

      {value.compensationMode ===
        "daily_rate" && (
        <GoldenFormSection title="Tarif journalier">
            <Field
              label="TJM d’achat"
              description="Tarif journalier contractuel de la ressource."
            >
              <input
                type="number"
                min="0"
                step="0.01"
                value={
                  value.externalDailyRate
                }
                onChange={(event) =>
                  updateField(
                    "externalDailyRate",
                    event.target.value,
                  )
                }
                className={
                  inputClassName
                }
                placeholder="Ex. 600"
              />
            </Field>

            <Field
              label="Heures par jour"
              description="Base de conversion du TJM en taux horaire."
            >
              <input
                type="number"
                min="0"
                step="0.01"
                value={
                  value.dailyWorkingHours
                }
                onChange={(event) =>
                  updateField(
                    "dailyWorkingHours",
                    event.target.value,
                  )
                }
                className={
                  inputClassName
                }
              />
            </Field>

            <Field
              label="Frais indirects (%)"
              description="Frais de portage, gestion ou marge d’achat."
            >
              <input
                type="number"
                min="0"
                step="0.01"
                value={
                  value.externalOverheadRatePercent
                }
                onChange={(event) =>
                  updateField(
                    "externalOverheadRatePercent",
                    event.target.value,
                  )
                }
                className={
                  inputClassName
                }
                placeholder="Ex. 5"
              />
            </Field>
          </GoldenFormSection>
      )}

      {value.compensationMode ===
        "hourly_rate" && (
        <GoldenFormSection title="Tarif horaire">
            <Field
              label="Taux horaire d’achat"
              description="Tarif horaire contractuel de la ressource."
            >
              <input
                type="number"
                min="0"
                step="0.01"
                value={
                  value.externalHourlyRate
                }
                onChange={(event) =>
                  updateField(
                    "externalHourlyRate",
                    event.target.value,
                  )
                }
                className={
                  inputClassName
                }
                placeholder="Ex. 85"
              />
            </Field>

            <Field
              label="Heures par jour"
              description="Base de conversion du taux horaire en coût journalier."
            >
              <input
                type="number"
                min="0"
                step="0.01"
                value={
                  value.dailyWorkingHours
                }
                onChange={(event) =>
                  updateField(
                    "dailyWorkingHours",
                    event.target.value,
                  )
                }
                className={
                  inputClassName
                }
              />
            </Field>

            <Field
              label="Frais indirects (%)"
              description="Frais de portage, gestion ou marge d’achat."
            >
              <input
                type="number"
                min="0"
                step="0.01"
                value={
                  value.externalOverheadRatePercent
                }
                onChange={(event) =>
                  updateField(
                    "externalOverheadRatePercent",
                    event.target.value,
                  )
                }
                className={
                  inputClassName
                }
                placeholder="Ex. 5"
              />
            </Field>
          </GoldenFormSection>
      )}

      <GoldenFormSection title="Aperçu contractuel" description="Valeurs indicatives calculées uniquement à partir des bases renseignées ; formules consultables.">{!Number.isFinite(sourceAmount)?<p className="text-sm text-slate-600 dark:text-slate-300 md:col-span-2">Renseignez {sourceLabel} pour afficher l’aperçu contractuel.</p>:!value.costCurrency.trim()?<p className="text-sm text-slate-600 dark:text-slate-300 md:col-span-2">Choisissez la devise des coûts contractuels pour afficher l’aperçu.</p>:<>

          {value.compensationMode ===
            "salary" && (
            <>
              <CalculationCard
                label="Brut annuel proratisé"
                value={formatCurrency(
                  proratedAnnualGrossSalary,
                )}
                description="Salaire annuel après prorata du temps de travail."
                formula={`Brut annuel de référence (${formatCurrency(
                  annualGrossSalary,
                )}) × taux d’activité (${formatNumber(
                  activityRate * 100,
                )} %)`}
                icon={Euro}
                accent="indigo"
              />

              <CalculationCard
                label="Brut mensuel indicatif"
                value={formatCurrency(
                  monthlyGrossSalary,
                )}
                description="Répartition indicative sur douze mois, sans échéancier de paie."
                formula={`Brut annuel réel (${formatCurrency(
                  proratedAnnualGrossSalary,
                )}) ÷ 12`}
                icon={Euro}
                accent="cyan"
              />

              <CalculationCard
                label="Coût mensuel chargé"
                value={formatCurrency(
                  salaryMonthlyLoadedCost,
                )}
                description="Coût mensuel avec charges employeur."
                formula={`Brut mensuel réel (${formatCurrency(
                  monthlyGrossSalary,
                )}) × (1 + taux de charges ${formatNumber(
                  employerChargeRate * 100,
                )} %)`}
                icon={TrendingUp}
                accent="violet"
              />

              <CalculationCard
                label="Taux horaire brut"
                value={formatCurrency(
                  salaryGrossHourlyRate,
                )}
                description={`${formatNumber(
                  annualWorkingHours,
                )} h annuelles estimées.`}
                formula={`Brut annuel réel (${formatCurrency(
                  proratedAnnualGrossSalary,
                )}) ÷ heures annuelles (${formatNumber(
                  annualWorkingHours,
                )})`}
                icon={Clock3}
                accent="cyan"
              />

              <CalculationCard
                label="Taux horaire chargé"
                value={formatCurrency(
                  salaryLoadedHourlyCost,
                )}
                description="Aperçu contractuel ; ne remplace pas une source Finance publiée."
                formula={`Coût annuel chargé (${formatCurrency(
                  salaryAnnualLoadedCost,
                )}) ÷ heures annuelles (${formatNumber(
                  annualWorkingHours,
                )})`}
                icon={BadgeEuro}
                accent="emerald"
              />

              <CalculationCard
                label="Coût journalier brut"
                value={formatCurrency(
                  salaryGrossDailyCost,
                )}
                description="Coût journalier avant charges."
                formula={`Brut annuel réel (${formatCurrency(
                  proratedAnnualGrossSalary,
                )}) ÷ jours annuels (${formatNumber(
                  annualWorkingDays,
                )})`}
                icon={BriefcaseBusiness}
                accent="amber"
              />

              <CalculationCard
                label="Coût journalier chargé"
                value={formatCurrency(
                  salaryLoadedDailyCost,
                )}
                description="Coût journalier complet."
                formula={`Coût annuel chargé (${formatCurrency(
                  salaryAnnualLoadedCost,
                )}) ÷ jours annuels (${formatNumber(
                  annualWorkingDays,
                )})`}
                icon={BriefcaseBusiness}
                accent="emerald"
              />

              <CalculationCard
                label="Taux d’activité"
                value={`${formatNumber(
                  activityRate * 100,
                )} %`}
                description="Prorata utilisé pour le salaire réel."
                formula="Taux calculé depuis la semaine de travail ou renseigné dans le contrat."
                icon={Percent}
                accent="rose"
              />
            </>
          )}

          {value.compensationMode ===
            "daily_rate" && (
            <>
              <CalculationCard
                label="TJM d’achat"
                value={formatCurrency(
                  externalDailyRate,
                )}
                description="Tarif journalier contractuel."
                formula="Valeur saisie dans le champ TJM d’achat."
                icon={Euro}
                accent="indigo"
              />

              <CalculationCard
                label="Taux horaire achat"
                value={formatCurrency(
                  freelanceHourlyRate,
                )}
                description={`${formatNumber(
                  dailyWorkingHours,
                )} h par jour.`}
                formula={`TJM (${formatCurrency(
                  externalDailyRate,
                )}) ÷ heures par jour (${formatNumber(
                  dailyWorkingHours,
                )})`}
                icon={Clock3}
                accent="cyan"
              />

              <CalculationCard
                label="Coût journalier chargé"
                value={formatCurrency(
                  freelanceLoadedDailyCost,
                )}
                description="TJM avec frais indirects."
                formula={`TJM (${formatCurrency(
                  externalDailyRate,
                )}) × (1 + frais indirects ${formatNumber(
                  externalOverheadRate * 100,
                )} %)`}
                icon={BadgeEuro}
                accent="emerald"
              />

              <CalculationCard
                label="Coût horaire chargé"
                value={formatCurrency(
                  freelanceLoadedHourlyCost,
                )}
                description="Base horaire pour staffing et marge projet."
                formula={`Coût journalier chargé (${formatCurrency(
                  freelanceLoadedDailyCost,
                )}) ÷ heures par jour (${formatNumber(
                  dailyWorkingHours,
                )})`}
                icon={Calculator}
                accent="violet"
              />
            </>
          )}

          {value.compensationMode ===
            "hourly_rate" && (
            <>
              <CalculationCard
                label="Taux horaire achat"
                value={formatCurrency(
                  externalHourlyRate,
                )}
                description="Tarif horaire contractuel."
                formula="Valeur saisie dans le champ taux horaire d’achat."
                icon={Euro}
                accent="indigo"
              />

              <CalculationCard
                label="Coût horaire chargé"
                value={formatCurrency(
                  hourlyLoadedRate,
                )}
                description="Taux horaire avec frais indirects."
                formula={`Taux horaire (${formatCurrency(
                  externalHourlyRate,
                )}) × (1 + frais indirects ${formatNumber(
                  externalOverheadRate * 100,
                )} %)`}
                icon={BadgeEuro}
                accent="emerald"
              />

              <CalculationCard
                label="Base journalière"
                value={formatCurrency(
                  hourlyDailyRate,
                )}
                description="Coût journalier avant frais."
                formula={`Taux horaire (${formatCurrency(
                  externalHourlyRate,
                )}) × heures par jour (${formatNumber(
                  dailyWorkingHours,
                )})`}
                icon={Clock3}
                accent="cyan"
              />

              <CalculationCard
                label="Coût journalier chargé"
                value={formatCurrency(
                  hourlyLoadedDailyCost,
                )}
                description="Coût journalier complet."
                formula={`Coût horaire chargé (${formatCurrency(
                  hourlyLoadedRate,
                )}) × heures par jour (${formatNumber(
                  dailyWorkingHours,
                )})`}
                icon={Calculator}
                accent="violet"
              />
            </>
          )}
        </>}</GoldenFormSection>
    </div>
  );
}
