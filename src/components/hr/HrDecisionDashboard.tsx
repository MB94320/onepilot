"use client";

import {P6ChartGrid} from "@/components/p6/P6ChartGrid";
import {
  type ComponentType,
  type ReactNode,
} from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CircleAlert,
  Gauge,
  Lightbulb,
  TrendingUp,
  Users,
} from "lucide-react";
import {Bar,BarChart,CartesianGrid,Cell,Legend,Line,LineChart,Pie,PieChart,PolarAngleAxis,PolarGrid,PolarRadiusAxis,Radar,RadarChart,ResponsiveContainer} from 'recharts';
import {P6ChartTooltip as Tooltip,P6ChartXAxis as XAxis,P6ChartYAxis as YAxis} from '@/components/p6/P6ChartFormatting';
import {
  getEmployeeDepartment,
  getEmployeeFunction,
  getEmployeeJob,
  getEmployeeSite,
  type HrDirectoryEmployee,
} from "@/components/hr/HrDirectory";
import {ResourceChartCard} from './ResourceChartCard';
import {resourceCurrency,formatResourceMoney} from '@/lib/hr/resourceMoney';
import {resourceDirectoryCostAverages} from '@/lib/hr/resourceDirectoryCurrency';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {goldenInputClassName} from '@/components/golden/GoldenPage';

type HrDecisionDashboardProps = {
  employees: HrDirectoryEmployee[];
  totalEmployees: number;
};

type ChartItem = {
  name: string;
  value: number;
};

type ChartExportKind =
  | "donut"
  | "line"
  | "verticalBar"
  | "horizontalBar"
  | "radar";

type ChartExportItem = {
  name: string;
  value: number;
};

type ChartExportConfig = {
  kind: ChartExportKind;
  data: ChartExportItem[];
  valueLabel: string;
  unit?: "count" | "currency" | "percent";
  currency?:string;
};

type InsightCardProps = {
  title: string;
  description: string;
  level: "info" | "warning" | "success";
};

const chartColors = [
  "#a5b4fc", // indigo doux
  "#6ee7b7", // emerald doux
  "#fcd34d", // amber doux
  "#fda4af", // rose doux
  "#7dd3fc", // sky doux
  "#c4b5fd",
  "#99f6e4",
  "#fecdd3",
];

function percentage(completeItems: number, totalItems: number) {
  if (totalItems === 0) {
    return 0;
  }

  return Math.round((completeItems / totalItems) * 100);
}

function getStatusLabel(status: string) {
  const labels: Record<string, string> = {
    draft: "Brouillon",
    preboarding: "Pré-intégration",
    probation: "Période d’essai",
    active: "Actif",
    suspended: "Suspendu",
    notice_period: "Préavis",
    departed: "Sorti",
    archived: "Archivé",
  };

  return labels[status] ?? status;
}

function groupByValue(
  employees: HrDirectoryEmployee[],
  selector: (employee: HrDirectoryEmployee) => string | null | undefined,
  fallbackLabel: string,
): ChartItem[] {
  const values = new Map<string, number>();

  employees.forEach((employee) => {
    const rawValue = selector(employee)?.trim();
    const label = rawValue || fallbackLabel;

    values.set(label, (values.get(label) ?? 0) + 1);
  });

  return Array.from(values.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((firstItem, secondItem) => secondItem.value - firstItem.value);
}

function formatMonthLabel(date: Date) {
  return new Intl.DateTimeFormat("fr-FR", { month: "short", year: "2-digit" })
    .format(date)
    .replace(".", "");
}

function getMonthKey(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function getMonthlySeries(
  employees: HrDirectoryEmployee[],
  selector: (employee: HrDirectoryEmployee) => string | null | undefined,
) {
  const now = new Date();
  const months = Array.from({ length: 12 }).map((_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (11 - index), 1);

    return {
      key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
      name: formatMonthLabel(date),
      value: 0,
    };
  });

  const monthMap = new Map(months.map((month) => [month.key, month]));

  employees.forEach((employee) => {
    const key = getMonthKey(selector(employee));
    const currentMonth = key ? monthMap.get(key) : null;

    if (currentMonth) {
      currentMonth.value += 1;
    }
  });

  return months;
}



function getDecisionMetrics(employees: HrDirectoryEmployee[]) {
  const employeesWithoutStructure = employees.filter(
    (employee) =>
      !getEmployeeSite(employee) ||
      !getEmployeeDepartment(employee) ||
      (!getEmployeeJob(employee) && !getEmployeeFunction(employee)),
  ).length;

  const employeesWithoutManager = employees.filter((employee) => !employee.manager_name).length;
  const employeesWithoutCost = employees.filter(
    (employee) => employee.loaded_hourly_cost === null || employee.loaded_hourly_cost === undefined || !resourceCurrency(employee.cost_currency),
  ).length;

  const structureComplete = employees.filter(
    (employee) =>
      Boolean(getEmployeeSite(employee)) &&
      Boolean(getEmployeeDepartment(employee)) &&
      Boolean(getEmployeeJob(employee) || getEmployeeFunction(employee)),
  ).length;

  const managementComplete = employees.filter((employee) => Boolean(employee.manager_name)).length;
  const costComplete = employees.filter(
    (employee) => typeof employee.loaded_hourly_cost === "number" && Number.isFinite(employee.loaded_hourly_cost) && !!resourceCurrency(employee.cost_currency),
  ).length;
  const contractComplete = employees.filter((employee) => Boolean(employee.contract_type_name)).length;
  const contactComplete = employees.filter(
    (employee) => Boolean(employee.professional_email) && Boolean(employee.professional_phone),
  ).length;

  const radarData = [
    { subject: "Structure", value: percentage(structureComplete, employees.length) },
    { subject: "Management", value: percentage(managementComplete, employees.length) },
    { subject: "Coûts", value: percentage(costComplete, employees.length) },
    { subject: "Contrats", value: percentage(contractComplete, employees.length) },
    { subject: "Contacts", value: percentage(contactComplete, employees.length) },
  ];

  const qualityScore = radarData.reduce((total, item) => total + item.value, 0) / radarData.length;
  const alerts: InsightCardProps[] = [];

  if (employeesWithoutStructure > 0) {
    alerts.push({
      title: "Rattachements incomplets",
      description: `${employeesWithoutStructure} collaborateur(s) sans structure organisationnelle complète.`,
      level: "warning",
    });
  }

  if (employeesWithoutManager > 0) {
    alerts.push({
      title: "Managers non renseignés",
      description: `${employeesWithoutManager} collaborateur(s) sans manager N+1.`,
      level: "info",
    });
  }

  if (employeesWithoutCost > 0) {
    alerts.push({
      title: "Coûts incomplets",
      description: `${employeesWithoutCost} collaborateur(s) sans taux horaire chargé exploitable.`,
      level: "warning",
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      title: "Données RH complètes",
      description: "Les principaux champs nécessaires au pilotage sont renseignés.",
      level: "success",
    });
  }

  return { radarData, qualityScore, alerts };
}

function InsightCard({ title, description, level }: InsightCardProps) {
  const styles = {
    info: {
      container: "border-sky-100 bg-sky-50/60 dark:border-sky-900/50 dark:bg-sky-950/20",
      icon: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
      badge: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
      label: "À suivre",
      Icon: CircleAlert,
    },
    warning: {
      container: "border-amber-100 bg-amber-50/60 dark:border-amber-900/50 dark:bg-amber-950/20",
      icon: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
      badge: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
      label: "Risque",
      Icon: AlertTriangle,
    },
    success: {
      container: "border-emerald-100 bg-emerald-50/60 dark:border-emerald-900/50 dark:bg-emerald-950/20",
      icon: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
      badge: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
      label: "OK",
      Icon: CheckCircle2,
    },
  } as const;

  const selectedStyle = styles[level];
  const Icon = selectedStyle.Icon;

  return (
    <article className={`rounded-xl border px-3.5 py-3 ${selectedStyle.container}`} title={`${title} — ${description}`}>
      <div className="flex items-start gap-3">
        <div className={`rounded-lg p-1.5 ${selectedStyle.icon}`}>
          <Icon className="h-3.5 w-3.5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h4 className="overflow-hidden text-xs font-black leading-snug text-slate-950 [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] dark:text-slate-100" title={title}>{title}</h4>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wide ${selectedStyle.badge}`}>
              {selectedStyle.label}
            </span>
          </div>

          <p className="mt-1 overflow-hidden text-[11px] leading-snug text-slate-600 [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] dark:text-slate-300" title={description}>{description}</p>
        </div>
      </div>
    </article>
  );
}

function DecisionPanel({
  icon: Icon,
  title,
  description,
  accent,
  children,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  description: string;
  accent: "indigo" | "emerald" | "amber";
  children: ReactNode;
}) {
  const accents = {
    indigo: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/45 dark:text-indigo-200",
    emerald: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200",
    amber: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-200",
  } as const;

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-600/60 dark:bg-slate-600/65">
      <div className="border-b border-slate-100 bg-gradient-to-r from-sky-50/70 via-white to-indigo-50/60 px-5 py-4 dark:border-slate-600/55 dark:from-sky-900/25 dark:via-slate-700/85 dark:to-indigo-900/25">
        <div className="flex items-start gap-3">
          <div className={`rounded-xl p-2.5 ${accents[accent]}`}>
            <Icon className="h-4 w-4" />
          </div>

          <div className="min-w-0">
            <h3 className="truncate text-sm font-black text-slate-950 dark:text-slate-100" title={title}>{title}</h3>
            <p className="mt-1 truncate whitespace-nowrap text-xs text-slate-500 dark:text-slate-300" title={description}>{description}</p>
          </div>
        </div>
      </div>

      <div className="space-y-3 p-4">{children}</div>
    </section>
  );
}

function ChartCard({
  title,
  description,
  exportConfig,
  children,
}: {
  title: string;
  description: string;
  exportConfig: ChartExportConfig;
  children: ReactNode;
}) {
  const type=exportConfig.kind==='horizontalBar'||exportConfig.kind==='verticalBar'?'bar':exportConfig.kind;
  return <ResourceChartCard title={title} description={description} config={{type,data:exportConfig.data.map(row=>({name:row.name,value:row.value})),nameKey:'name',series:[{key:'value',label:exportConfig.valueLabel,color:'#6366f1'}],unit:exportConfig.unit==='currency'?exportConfig.currency||'devise non sélectionnée':exportConfig.unit==='percent'?'%':undefined}}>{children}</ResourceChartCard>;
}

export function HrDecisionInsightPanels({ employees }: { employees: HrDirectoryEmployee[] }) {
  const { qualityScore, alerts } = getDecisionMetrics(employees);
  const currencies=[...new Set(employees.flatMap(row=>resourceCurrency(row.cost_currency)?[row.cost_currency!]:[]))];
  const averageCosts=currencies.flatMap(currency=>resourceDirectoryCostAverages(employees.map(row=>({name:'Coût horaire',amount:row.loaded_hourly_cost,currency:row.cost_currency})),currency).map(row=>formatResourceMoney(row.value,currency))).join(' · ')||'Mesure non disponible';

  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <DecisionPanel icon={Gauge} title="Synthèse" description="Lecture rapide de la qualité et du coût" accent="indigo">
        <div className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-3 dark:border-slate-600/60 dark:bg-slate-600/55">
          <p className="text-[9px] font-black uppercase tracking-wide text-slate-400">Coût horaire moyen</p>
          <p className="mt-1.5 text-sm font-semibold text-indigo-700 dark:text-indigo-300">{averageCosts}</p>
          <p className="mt-1 text-xs text-slate-500">Par devise renseignée ; aucune conversion ni moyenne multidevise.</p>
        </div>

        <div className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-3 dark:border-slate-600/60 dark:bg-slate-600/55">
          <p className="text-[9px] font-black uppercase tracking-wide text-slate-400">Qualité globale</p>
          <p className="mt-1.5 text-xl font-black text-emerald-700 dark:text-emerald-300">{Math.round(qualityScore)} %</p>
        </div>
      </DecisionPanel>

      <DecisionPanel icon={AlertTriangle} title="Alertes" description="Points nécessitant une vérification ou une action." accent="emerald">
        {alerts.map((alert) => (
          <InsightCard key={alert.title} {...alert} />
        ))}
      </DecisionPanel>

      <DecisionPanel icon={Lightbulb} title="Recommandations" description="Actions suggérées pour améliorer le pilotage." accent="amber">
        <InsightCard
          title="Améliorer les données les plus faibles"
          description="Le radar identifie immédiatement les dimensions nécessitant une campagne de complétion."
          level={qualityScore >= 80 ? "success" : "info"}
        />

        {currencies.length > 0 && (
          <InsightCard
            title="Comparer coût et facturation"
            description={`Moyennes des sources renseignées : ${averageCosts}. Comparer uniquement des montants de même devise.`}
            level="success"
          />
        )}
      </DecisionPanel>
    </div>
  );
}

export default function HrDecisionDashboard({ employees, totalEmployees }: HrDecisionDashboardProps) {
  const [moneyContext,setMoneyContext]=useWorkspaceQuery({currency:''},{currency:'resource_cost_currency'});
  const currencies=[...new Set(employees.flatMap(row=>resourceCurrency(row.cost_currency)?[row.cost_currency!]:[]))].sort();
  const currency=currencies.includes(moneyContext.currency)?moneyContext.currency:currencies.length===1?currencies[0]:'';
  const formatCurrency=(value:number)=>formatResourceMoney(value,currency);
  const statusData = groupByValue(
    employees,
    (employee) => getStatusLabel(employee.employment_status),
    "Non renseigné",
  );

  const contractData = groupByValue(employees, (employee) => employee.contract_type_name, "Type non renseigné").slice(0, 8);
  const departmentData = groupByValue(employees, (employee) => getEmployeeDepartment(employee), "Sans service").slice(0, 8);
  const jobData = groupByValue(employees, (employee) => getEmployeeJob(employee), "Métier non renseigné").slice(0, 10);
  const functionData = groupByValue(employees, (employee) => getEmployeeFunction(employee), "Fonction non renseignée").slice(0, 10);
  const managerData = groupByValue(employees, (employee) => employee.manager_name, "Manager non renseigné").slice(0, 10);
  const arrivalsByMonth = getMonthlySeries(employees, (employee) => employee.arrival_date);
  const departuresByMonth = getMonthlySeries(employees, (employee) => employee.departure_date);
  const salaryByJobData=resourceDirectoryCostAverages(employees.map(row=>({name:getEmployeeJob(row)||'Métier non renseigné',amount:row.annual_gross_salary,currency:row.cost_currency})),currency).slice(0,10);
  const loadedCostByJobData=resourceDirectoryCostAverages(employees.map(row=>({name:getEmployeeJob(row)||'Métier non renseigné',amount:row.loaded_hourly_cost,currency:row.cost_currency})),currency).slice(0,10);
  const { radarData } = getDecisionMetrics(employees);

  const filteredRatio = totalEmployees > 0 ? Math.round((employees.length / totalEmployees) * 100) : 0;

  return (
    <section className="space-y-6">
      <label className="block text-xs">Devise des analyses de coûts<select className={goldenInputClassName+' ml-2 max-w-64'} value={currency} onChange={event=>setMoneyContext({currency:event.target.value})}><option value="">Sélectionner une devise</option>{currencies.map(code=><option key={code} value={code}>{code}</option>)}</select><span className="mt-1 block text-slate-500">Sources du contrat de référence du registre, sans conversion. Les contrats sans devise restent non renseignés ; les moyennes ne couvrent que les montants connus de la devise choisie.</span></label>
      <div className="flex flex-col gap-3 rounded-2xl border border-sky-100 bg-gradient-to-r from-sky-50/90 via-white to-indigo-50/75 p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:border-sky-800/50 dark:from-sky-900/25 dark:via-slate-700/85 dark:to-indigo-900/25">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-lg font-black text-slate-950 dark:text-slate-100">Analyse décisionnelle</h2>
          </div>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-300">
            Les résultats suivent le périmètre filtré et donnent au responsable RH/recrutement une lecture complète des effectifs, mouvements, métiers, fonctions, coûts et qualité des données.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-xl border border-indigo-100 bg-white px-3 py-2 text-xs font-semibold text-indigo-700 shadow-sm dark:border-indigo-900 dark:bg-slate-600/55 dark:text-indigo-300">
          <Users className="h-4 w-4" />
          {employees.length} collaborateur{employees.length > 1 ? "s" : ""} — {filteredRatio}% de l’effectif
        </div>
      </div>

      <P6ChartGrid>
        <ChartCard title="Répartition par statut" description="Composition du cycle de vie des collaborateurs." exportConfig={{ kind: "donut", data: statusData, valueLabel: "Collaborateurs", unit: "count" }}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={statusData} dataKey="value" nameKey="name" cx="50%" cy="45%" innerRadius={65} outerRadius={100} paddingAngle={3}>
                {statusData.map((item, index) => (
                  <Cell key={item.name} fill={chartColors[index % chartColors.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend verticalAlign="bottom" />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Répartition par contrat" description="Volumes par mode de collaboration." exportConfig={{ kind: "donut", data: contractData, valueLabel: "Collaborateurs", unit: "count" }}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={contractData} dataKey="value" nameKey="name" cx="50%" cy="45%" innerRadius={65} outerRadius={100} paddingAngle={3}>
                {contractData.map((item, index) => (
                  <Cell key={item.name} fill={chartColors[index % chartColors.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend verticalAlign="bottom" />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Arrivées par mois" description="Suivi des intégrations sur les 12 derniers mois." exportConfig={{ kind: "line", data: arrivalsByMonth, valueLabel: "Arrivées", unit: "count" }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={arrivalsByMonth}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="value" name="Arrivées" stroke={chartColors[1]} strokeWidth={3} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Sorties par mois" description="Suivi des départs sur les 12 derniers mois." exportConfig={{ kind: "line", data: departuresByMonth, valueLabel: "Sorties", unit: "count" }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={departuresByMonth}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="value" name="Sorties" stroke={chartColors[3]} strokeWidth={3} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Coût chargé par métier" description="Moyenne simple des taux sources connus dans la devise choisie, distincte d’un coût réel de période." exportConfig={{ kind: "verticalBar", data: loadedCostByJobData, valueLabel: "Coût horaire moyen", unit: "currency",currency }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={loadedCostByJobData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-20} textAnchor="end" height={70} />
              <YAxis />
              <Tooltip formatter={(value) => formatCurrency(Number(value))} />
              <Legend />
              <Bar dataKey="value" name="Coût horaire moyen" radius={[8, 8, 0, 0]} fill={chartColors[4]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Collaborateurs par manager" description="Vision charge managériale et span of control." exportConfig={{ kind: "verticalBar", data: managerData, valueLabel: "Collaborateurs", unit: "count" }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={managerData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-20} textAnchor="end" height={70} />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Bar dataKey="value" name="Collaborateurs" radius={[8, 8, 0, 0]} fill={chartColors[0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Répartition par service" description="Concentrations organisationnelles." exportConfig={{ kind: "horizontalBar", data: departmentData, valueLabel: "Collaborateurs", unit: "count" }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={departmentData} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#cbd5e1" />
              <XAxis type="number" allowDecimals={false} />
              <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="value" name="Collaborateurs" radius={[0, 8, 8, 0]} fill={chartColors[4]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Répartition par métier" description="Lecture recrutement des métiers les plus représentés." exportConfig={{ kind: "horizontalBar", data: jobData, valueLabel: "Collaborateurs", unit: "count" }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={jobData} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#cbd5e1" />
              <XAxis type="number" allowDecimals={false} />
              <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="value" name="Collaborateurs" radius={[0, 8, 8, 0]} fill={chartColors[0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Répartition par fonction" description="Lecture opérationnelle des fonctions occupées." exportConfig={{ kind: "horizontalBar", data: functionData, valueLabel: "Collaborateurs", unit: "count" }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={functionData} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#cbd5e1" />
              <XAxis type="number" allowDecimals={false} />
              <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="value" name="Collaborateurs" radius={[0, 8, 8, 0]} fill={chartColors[1]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Répartition salaire moyen par métier" description="Moyenne simple des rémunérations sources connues de même devise, par métier." exportConfig={{ kind: "horizontalBar", data: salaryByJobData, valueLabel: "Salaire moyen", unit: "currency",currency }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={salaryByJobData} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#cbd5e1" />
              <XAxis type="number" />
              <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(value) => formatCurrency(Number(value))} />
              <Legend />
              <Bar dataKey="value" name="Salaire moyen" radius={[0, 8, 8, 0]} fill={chartColors[2]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Qualité des données RH" description="Complétude des informations nécessaires au pilotage." exportConfig={{ kind: "radar", data: radarData.map((item) => ({ name: item.subject, value: item.value })), valueLabel: "Complétude", unit: "percent" }}>
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radarData}>
              <PolarGrid />
              <PolarAngleAxis dataKey="subject" tick={{ fontSize: 11 }} />
              <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 10 }} />
              <Radar name="Complétude" dataKey="value" stroke={chartColors[0]} fill={chartColors[1]} fillOpacity={0.22} />
              <Tooltip />
              <Legend />
            </RadarChart>
          </ResponsiveContainer>
        </ChartCard>
      </P6ChartGrid>
    </section>
  );
}
