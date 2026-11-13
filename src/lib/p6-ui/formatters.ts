export type P6Locale = "fr" | "en" | "es";

export type P6UnitKey =
  | "percent"
  | "currency"
  | "currencyPerHour"
  | "currencyPerDay"
  | "hours"
  | "days"
  | "months"
  | "count"
  | "millionsCurrency";

export type P6MetricFormat = Readonly<{
  unit: P6UnitKey;
  precision?: number;
  currency?: string;
  locale?: P6Locale;
}>;

const localeIds: Record<P6Locale, string> = {
  fr: "fr-FR",
  en: "en-GB",
  es: "es-ES",
};

const unavailableByLocale: Record<P6Locale, string> = {
  fr: "Non renseigné",
  en: "Not provided",
  es: "No indicado",
};

function finite(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value);
}
/** Read-boundary coercion only. Absence, booleans and invalid values never become zero. */
export function p6MeasuredNumber(value:unknown):number|null {
  if(typeof value!=='number'&&typeof value!=='string'||typeof value==='string'&&!value.trim())return null;
  const number=Number(value);return Number.isFinite(number)?number:null;
}
/** Totals of recorded values only. An empty/unknown dataset has no asserted zero total. */
export function p6SumMeasuredNumbers(values:readonly unknown[]):number|null {
  const measured=values.map(p6MeasuredNumber).filter((value):value is number=>value!==null);
  return measured.length?measured.reduce((sum,value)=>sum+value,0):null;
}

function calendarParts(value: string | number | Date, timeZone: string) {
  if (typeof value === "string") {
    const plainDate = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
    if (plainDate && !value.includes("T")) {
      return { year: plainDate[1], month: plainDate[2], day: plainDate[3] };
    }
  }
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).formatToParts(parsed);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value;
  const year = get("year");
  const month = get("month");
  const day = get("day");
  return year && month && day ? { year, month, day } : null;
}

/** Canonical UI date: FR dd/mm/yyyy, EN and ES yyyy/mm/dd. DB values stay unchanged. */
export function formatP6Date(
  value: string | number | Date | null | undefined,
  options: Readonly<{ locale?: P6Locale; timeZone?: string; fallback?: string }> = {},
) {
  const locale = options.locale ?? "fr";
  if (value === null || value === undefined || value === "") {
    return options.fallback ?? unavailableByLocale[locale];
  }
  const parts = calendarParts(value, options.timeZone ?? "UTC");
  if (!parts) return options.fallback ?? unavailableByLocale[locale];
  return locale === "fr"
    ? `${parts.day}/${parts.month}/${parts.year}`
    : `${parts.year}/${parts.month}/${parts.day}`;
}

export function formatP6DateTime(
  value: string | number | Date | null | undefined,
  options: Readonly<{ locale?: P6Locale; timeZone?: string; fallback?: string }> = {},
) {
  const locale = options.locale ?? "fr";
  if (value === null || value === undefined || value === "") {
    return options.fallback ?? unavailableByLocale[locale];
  }
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return options.fallback ?? unavailableByLocale[locale];
  const timeZone = options.timeZone ?? "UTC";
  const date = formatP6Date(parsed, { locale, timeZone, fallback: options.fallback });
  const time = new Intl.DateTimeFormat(localeIds[locale], {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  }).format(parsed);
  return `${date} · ${time}`;
}

export function formatP6Month(
  value: string | number | Date | null | undefined,
  options: Readonly<{ locale?: P6Locale; timeZone?: string; fallback?: string }> = {},
) {
  const locale = options.locale ?? "fr";
  if (value === null || value === undefined || value === "") {
    return options.fallback ?? unavailableByLocale[locale];
  }
  const parsed = value instanceof Date
    ? value
    : typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? new Date(`${value}T12:00:00Z`)
      : new Date(value);
  if (Number.isNaN(parsed.getTime())) return options.fallback ?? unavailableByLocale[locale];
  return new Intl.DateTimeFormat(localeIds[locale], {
    month: "short",
    year: "numeric",
    timeZone: options.timeZone ?? "UTC",
  }).format(parsed);
}

export function formatP6Number(
  value: number | null | undefined,
  options: Readonly<{ locale?: P6Locale; precision?: number; fallback?: string }> = {},
) {
  const locale = options.locale ?? "fr";
  if (!finite(value)) return options.fallback ?? unavailableByLocale[locale];
  const precision = options.precision ?? 0;
  return new Intl.NumberFormat(localeIds[locale], {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  }).format(value as number);
}

export function formatP6Currency(
  value: number | null | undefined,
  options: Readonly<{
    locale?: P6Locale;
    precision?: number;
    currency?: string;
    fallback?: string;
  }> = {},
) {
  const locale = options.locale ?? "fr";
  if (!finite(value)) return options.fallback ?? unavailableByLocale[locale];
  const precision = options.precision ?? 0;
  return new Intl.NumberFormat(localeIds[locale], {
    style: "currency",
    currency: options.currency ?? "EUR",
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  }).format(value as number);
}

export function formatP6Percent(
  value: number | null | undefined,
  options: Readonly<{ locale?: P6Locale; precision?: number; fallback?: string }> = {},
) {
  if (!finite(value)) {
    const locale = options.locale ?? "fr";
    return options.fallback ?? unavailableByLocale[locale];
  }
  return `${formatP6Number(value, options)} %`;
}

/** Format a numeric business value from shared unit metadata; never stores a decorated string. */
export function formatP6Metric(
  value: number | null | undefined,
  metadata: P6MetricFormat,
) {
  const locale = metadata.locale ?? "fr";
  const precision = metadata.precision ?? (metadata.unit === "percent" ? 1 : 0);
  const number = () => formatP6Number(value, { locale, precision });
  if (!finite(value)) return unavailableByLocale[locale];
  switch (metadata.unit) {
    case "currency":
      return formatP6Currency(value, { locale, precision, currency: metadata.currency });
    case "percent":
      return `${number()} %`;
    case "currencyPerHour":
      return `${number()} ${metadata.currency ?? "€"}/h`;
    case "currencyPerDay":
      return `${number()} ${metadata.currency ?? "€"}/${locale === "fr" ? "j" : "d"}`;
    case "hours":
      return `${number()} h`;
    case "days":
      return `${number()} ${locale === "fr" ? "j" : "d"}`;
    case "months":
      return `${number()} ${locale === "en" ? "mo" : locale === "es" ? "mes." : "mois"}`;
    case "millionsCurrency":
      return `${number()} M${metadata.currency ?? "€"}`;
    case "count":
      return `${number()} ${locale === "en" ? (value === 1 ? "unit" : "units") : locale === "es" ? (value === 1 ? "unidad" : "unidades") : (value === 1 ? "unité" : "unités")}`;
  }
}

export const P6UnitRegistry = {
  percent: { unit: "percent", label: "%", defaultPrecision: 1 },
  currency: { unit: "currency", label: "€", defaultPrecision: 0 },
  currencyPerHour: { unit: "currencyPerHour", label: "€/h", defaultPrecision: 2 },
  currencyPerDay: { unit: "currencyPerDay", label: "€/j", defaultPrecision: 0 },
  hours: { unit: "hours", label: "h", defaultPrecision: 1 },
  days: { unit: "days", label: "j", defaultPrecision: 0 },
  months: { unit: "months", label: "mois", defaultPrecision: 0 },
  count: { unit: "count", label: "unités", defaultPrecision: 0 },
  millionsCurrency: { unit: "millionsCurrency", label: "M€", defaultPrecision: 1 },
} as const satisfies Record<P6UnitKey, { unit: P6UnitKey; label: string; defaultPrecision: number }>;
