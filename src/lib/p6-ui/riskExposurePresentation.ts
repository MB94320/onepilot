import { formatP6Number } from "./formatters.ts";

const copy = {
  fr: {
    gross: "Exposition brute pondérée",
    residual: "Exposition résiduelle pondérée",
    missing: "Non calculable",
    scope: "Estimation de gestion : impact financier enregistré × criticité / 16. Le registre ne renseigne ni la devise ni l’impact financier résiduel.",
  },
  en: {
    gross: "Weighted gross exposure",
    residual: "Weighted residual exposure",
    missing: "Cannot calculate",
    scope: "Management estimate: recorded financial impact × criticality / 16. Currency and residual financial impact are unavailable in the register.",
  },
} as const;

export function riskExposureCopy(english: boolean) {
  return copy[english ? "en" : "fr"];
}

export function formatRiskExposure(amount: number | null, english: boolean) {
  const decimals = amount?.toFixed(6).replace(/0+$/, "").split(".")[1]?.length ?? 0;
  return formatP6Number(amount, {
    locale: english ? "en" : "fr",
    precision: Math.max(2, decimals),
    fallback: riskExposureCopy(english).missing,
  });
}
