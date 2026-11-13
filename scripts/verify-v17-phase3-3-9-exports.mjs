import fs from "node:fs";
import path from "node:path";
import XLSX from "xlsx";

const downloadRoot = process.argv[2];
const outputPath = process.argv[3];
if (!downloadRoot || !outputPath) {
  throw new Error("Usage: node scripts/verify-v17-phase3-3-9-exports.mjs <download-root> <output-json>");
}

const startedAt = new Date("2026-09-08T16:26:00.000Z");
const files = fs
  .readdirSync(downloadRoot, { withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.(xlsx|csv)$/i.test(entry.name))
  .map((entry) => {
    const fullPath = path.join(downloadRoot, entry.name);
    return { name: entry.name, fullPath, stat: fs.statSync(fullPath) };
  })
  .filter((entry) => entry.stat.mtime >= startedAt)
  .sort((left, right) => left.stat.mtimeMs - right.stat.mtimeMs);

const results = files.map(({ name, fullPath, stat }) => {
  if (/\.csv$/i.test(name)) {
    const content = fs.readFileSync(fullPath, "utf8");
    const lines = content.replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
    return {
      name,
      format: "csv",
      bytes: stat.size,
      opens: true,
      columns: (lines[0] || "").split(";").length,
      dataRows: Math.max(0, lines.length - 1),
      sample: lines[1] || null,
    };
  }
  const workbook = XLSX.readFile(fullPath, { cellDates: true });
  const sheets = workbook.SheetNames.map((sheetName) => {
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null });
    return {
      sheetName,
      rows: rows.length,
      columns: Math.max(0, ...rows.map((row) => row.length)),
      firstDataRow: rows[1] || null,
    };
  });
  return { name, format: "xlsx", bytes: stat.size, opens: true, sheets };
});

const required = [
  "projets_filtres",
  "portfolio_table",
  "sante_portefeuille",
  "Décisions_et_actions_prioritaires",
  "Prochains_jalons_et_livrables",
  "Équipe_et_plan_de_charge",
  "Besoins_en_compétences",
  "Écarts_et_plan_de_développement",
  "Livrables_et_critères_d’acceptation",
  "Registre_des_risques",
  "Non-conformités_et_actions_correctives",
  "Qualité_et_efficacité",
  "Audit_et_conformité_projet",
  "Référentiel_et_résultats_détaillés_de_l’audit",
  "Historique_satisfaction",
];
const missing = required.filter((token) => !results.some((result) => result.name.includes(token)));
const failures = results.filter((result) => !result.opens || result.bytes === 0);
const report = {
  verifiedAt: new Date().toISOString(),
  downloadRoot,
  filesChecked: results.length,
  xlsxChecked: results.filter((result) => result.format === "xlsx").length,
  csvChecked: results.filter((result) => result.format === "csv").length,
  missingRequiredFamilies: missing,
  failures: failures.map((result) => result.name),
  status: missing.length === 0 && failures.length === 0 ? "PASS" : "FAIL",
  files: results,
};

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
console.log(JSON.stringify({
  status: report.status,
  filesChecked: report.filesChecked,
  xlsxChecked: report.xlsxChecked,
  csvChecked: report.csvChecked,
  missing: report.missingRequiredFamilies,
  failures: report.failures,
}));
if (report.status !== "PASS") process.exitCode = 1;
