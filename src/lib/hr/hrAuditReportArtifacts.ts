import { p6WorksheetRows } from '../p6-ui/exportDisplay.ts';
import { buildOnepilotPdf } from '../projects/onepilotPdf.ts';
import type { HrAuditReportLanguage, projectHrAuditReport } from './hrAuditReport.ts';

export type HrAuditReportFormat = 'pdf' | 'xlsx';

export async function renderHrAuditReport(
  report: ReturnType<typeof projectHrAuditReport>,
  format: HrAuditReportFormat,
  language: HrAuditReportLanguage,
) {
  if (format === 'pdf') return buildOnepilotPdf(report.pdf);
  const xlsx = await import('xlsx');
  const workbook = xlsx.utils.book_new();
  const summary = xlsx.utils.aoa_to_sheet([
    [language === 'en' ? 'Metric' : 'Indicateur', language === 'en' ? 'Value' : 'Valeur'],
    ...report.summary,
  ]);
  summary['!cols'] = [{ wch: 48 }, { wch: 55 }];
  xlsx.utils.book_append_sheet(workbook, summary, report.summarySheet);
  const { values, widths } = p6WorksheetRows(report.questions, report.columns);
  const questions = xlsx.utils.aoa_to_sheet(values);
  questions['!cols'] = widths;
  if (questions['!ref']) questions['!autofilter'] = { ref: questions['!ref'] };
  xlsx.utils.book_append_sheet(workbook, questions, report.questionsSheet);
  return xlsx.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
}
