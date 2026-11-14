"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import {
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
} from "lucide-react";
import { createPortal } from "react-dom";
import {useP6ExportPolicy} from '@/components/p6/P6ExportPolicy';
import {authorizeP6Export} from '@/lib/p6-ui/exportAuthorization';
import OnepilotPdfButton from "@/components/projects/OnepilotPdfButton";
import * as XLSX from "xlsx";
import { goldenExcelButtonClassName } from "@/components/golden/GoldenPage";
import {escapeP6CsvValue as escapeCsvValue} from '@/lib/p6-ui/csvExport';
import {getP6AnalyticsCopy, p6ExportFailure, p6ExportRows} from '@/lib/p6-ui/analyticsCopy';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';

export type ExportColumn<T> = {
  key: string;
  label: string;

  value: (
    row: T,
  ) =>
    | string
    | number
    | boolean
    | null
    | undefined;
};

type DataExportMenuProps<T> = {
  data: T[];
  columns: ExportColumn<T>[];

  fileName: string;
  sheetName?: string;

  disabled?: boolean;
  disabledReason?: string;
  presentation?: "menu" | "golden-header";
  /** Explicit opt-in formats; existing consumers keep Excel/CSV unchanged. */
  extraFormats?: readonly {label:string;onSelect:()=>void|Promise<void>}[];
};

function sanitizeFileName(
  value: string,
) {
  return value
    .trim()
    .replace(
      /[<>:"/\\|?*\u0000-\u001F]/g,
      "-",
    )
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_");
}

function formatDateForFileName() {
  return new Intl.DateTimeFormat(
    "fr-CA",
    {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    },
  ).format(new Date());
}

function downloadBlob(
  blob: Blob,
  fileName: string,
) {
  const url =
    URL.createObjectURL(blob);

  const link =
    document.createElement("a");

  link.href = url;
  link.download = fileName;

  document.body.appendChild(link);
  link.click();
  link.remove();

  return url;
}

export default function DataExportMenu<T>({
  data,
  columns,
  fileName,
  sheetName: customSheetName,
  disabled = false,
  disabledReason,
  presentation = "menu",
  extraFormats = [],
}: DataExportMenuProps<T>) {
  const language = useP6SelectorLanguage() === 'EN' ? 'EN' : 'FR';
  const copy = getP6AnalyticsCopy(language);
  const sheetName = customSheetName ?? copy.data;
  const exportPolicy=useP6ExportPolicy();
  const effectiveDisabled=disabled||Boolean(exportPolicy&&!exportPolicy.allowed);
  const [
    isOpen,
    setIsOpen,
  ] = useState(false);

  const [
    isExporting,
    setIsExporting,
  ] =
    useState<
      "xlsx" | "csv" | null
    >(null);

  const [failure, setFailure] = useState<{ cause: unknown } | null>(null);
  const [csvArtifact,setCsvArtifact]=useState<{url:string;fileName:string;rows:number;scopeSignature:string}|null>(null);
  // Keep the generated artifact alive until replacement/unmount. Immediate revocation
  // races Chromium's asynchronous download dispatch. No data is uploaded or persisted.
  useEffect(()=>()=>{if(csvArtifact)URL.revokeObjectURL(csvArtifact.url);},[csvArtifact]);
  const panelRef = useRef<HTMLDivElement>(null);
  const [portalRoot,setPortalRoot]=useState<Element|null>(null);
  const [position,setPosition] = useState({left:8,top:8});
  const containerRef =
    useRef<HTMLDivElement>(null);

  const isDisabled =
    effectiveDisabled ||
    data.length === 0 ||
    isExporting !== null;
  const unavailableId = useId();
  const unavailableReason = isExporting ? copy.exportBusy : data.length === 0 ? copy.exportEmpty
    : effectiveDisabled ? disabledReason ?? copy.exportUnavailable : undefined;

  useEffect(() => {
    function handleOutsideClick(
      event: MouseEvent,
    ) {
      if (
        containerRef.current &&
        !containerRef.current.contains(
          event.target as Node,
        ) && !panelRef.current?.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    function handleEscape(
      event: KeyboardEvent,
    ) {
      if (
        event.key === "Escape"
      ) {
        setIsOpen(false);
      }
    }

    document.addEventListener(
      "mousedown",
      handleOutsideClick,
    );

    document.addEventListener(
      "keydown",
      handleEscape,
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        handleOutsideClick,
      );

      document.removeEventListener(
        "keydown",
        handleEscape,
      );
    };
  }, []);

  function buildRows() {
    return data.map((row) => {
      const exportRow: Record<
        string,
        | string
        | number
        | boolean
        | null
      > = {};

      columns.forEach(
        (column) => {
          const value =
            column.value(row);

          exportRow[
            column.label
          ] =
            value === undefined
              ? null
              : value;
        },
      );

      return exportRow;
    });
  }

  async function exportExcel() {
    try {
      setFailure(null);
      setIsExporting("xlsx");
      setIsOpen(false);
      await authorizeP6Export(exportPolicy);

      const rows =
        buildRows();

      const worksheet =
        XLSX.utils.json_to_sheet(
          rows,
        );

      const workbook =
        XLSX.utils.book_new();

      const safeSheetName =
        sheetName
          .trim()
          .replace(/[\\/?*\[\]:]/g, "-")
          .slice(0, 31) ||
        "Données";

      XLSX.utils.book_append_sheet(
        workbook,
        worksheet,
        safeSheetName,
      );

      const columnWidths =
        columns.map(
          (column) => {
            const longestValue =
              Math.max(
                column.label
                  .length,

                ...data.map(
                  (row) => {
                    const value =
                      column.value(
                        row,
                      );

                    return value ===
                      null ||
                      value ===
                        undefined
                      ? 0
                      : String(
                          value,
                        ).length;
                  },
                ),
              );

            return {
              wch: Math.min(
                Math.max(
                  longestValue +
                    2,
                  12,
                ),
                45,
              ),
            };
          },
        );

      worksheet["!cols"] =
        columnWidths;

      worksheet[
        "!autofilter"
      ] = {
        ref:
          worksheet["!ref"] ??
          "A1:A1",
      };

      worksheet["!freeze"] = {
        xSplit: 0,
        ySplit: 1,
        topLeftCell: "A2",
        activePane:
          "bottomLeft",
        state: "frozen",
      };

      const normalizedFileName =
        sanitizeFileName(
          fileName,
        );

      XLSX.writeFile(
        workbook,
        `${normalizedFileName}_${formatDateForFileName()}.xlsx`,
        {
          compression: true,
        },
      );
    } catch (cause) {
      setFailure({ cause });
    } finally {
      setIsExporting(null);
    }
  }

  async function exportCsv() {
    try {
      setFailure(null);
      setIsExporting("csv");
      setIsOpen(false);
      await authorizeP6Export(exportPolicy);

      const separator = ";";

      const header =
        columns
          .map((column) =>
            escapeCsvValue(
              column.label,
            ),
          )
          .join(separator);

      const lines =
        data.map((row) =>
          columns
            .map((column) =>
              escapeCsvValue(
                column.value(
                  row,
                ),
              ),
            )
            .join(separator),
        );

      const csvContent = [
        header,
        ...lines,
      ].join("\r\n");

      const utf8Bom =
        "\uFEFF";

      const blob =
        new Blob(
          [
            utf8Bom,
            csvContent,
          ],
          {
            type:
              "text/csv;charset=utf-8;",
          },
        );

      const normalizedFileName =
        sanitizeFileName(
          fileName,
        );

      const csvFileName=`${normalizedFileName}_${formatDateForFileName()}.csv`;
      const url=downloadBlob(blob,csvFileName);
      setCsvArtifact({url,fileName:csvFileName,rows:data.length,scopeSignature:JSON.stringify([columns.map(column=>[column.key,column.label]),data.map(row=>columns.map(column=>column.value(row)))])});
    } catch (cause) {
      setFailure({ cause });
    } finally {
      setIsExporting(null);
    }
  }

  if (presentation === "golden-header") {
    return <div title={unavailableReason}>
      {unavailableReason&&<span id={unavailableId} className="sr-only">{unavailableReason}</span>}
      <OnepilotPdfButton disabled={isDisabled} describedBy={unavailableReason?unavailableId:undefined} fileName={fileName} config={{title:sheetName,subtitle:copy.exportBusiness,context:"ONEPILOT",filters:{[copy.scope]:copy.filteredData},kpis:[{label:copy.rows,value:data.length}],tables:[{title:sheetName,columns:columns.map(column=>column.label),rows:data.map(row=>columns.map(column=>column.value(row)))}]}} />
    </div>;
  }

  return (
    <div
      ref={containerRef}
      className="relative"
      title={unavailableReason}
    >
      {unavailableReason && <span id={unavailableId} className="sr-only">{unavailableReason}</span>}
      {csvArtifact&&csvArtifact.scopeSignature===JSON.stringify([columns.map(column=>[column.key,column.label]),data.map(row=>columns.map(column=>column.value(row)))])&&!effectiveDisabled&&<span role="status" className="mt-1 block text-xs text-slate-600 dark:text-slate-300">{copy.csvReady} · {p6ExportRows(csvArtifact.rows,language)} · <a href={csvArtifact.url} download={csvArtifact.fileName} className="font-semibold underline underline-offset-2" onClick={async event=>{event.stopPropagation();if(exportPolicy){event.preventDefault();try{await authorizeP6Export(exportPolicy);const link=document.createElement('a');link.href=csvArtifact.url;link.download=csvArtifact.fileName;link.click();}catch(cause){setFailure({ cause });}}}}>{copy.downloadCsv}</a></span>}
      {failure && <span role="alert" className="text-xs text-rose-700 dark:text-rose-300">{p6ExportFailure(failure.cause, language)}</span>}
      <button
        type="button"
        disabled={isDisabled}
        aria-describedby={unavailableReason ? unavailableId : undefined}
        title={unavailableReason}
        onClick={event => {
          event.stopPropagation();
          setPortalRoot(event.currentTarget.closest('[role="dialog"]') || document.fullscreenElement || document.body);
          const rect=event.currentTarget.getBoundingClientRect();
          setPosition({left:Math.max(8,Math.min(innerWidth-296,rect.right-288)),top:Math.max(8,Math.min(innerHeight-280,rect.bottom+4))});
          setIsOpen(value=>!value);
        }}
        className={`${goldenExcelButtonClassName} disabled:cursor-not-allowed disabled:opacity-50`}
      >
        {isExporting ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Download className="h-3.5 w-3.5" />
        )}

        <span>
          {copy.export}
        </span>

        <ChevronDown
          className={`h-3.5 w-3.5 transition ${
            isOpen
              ? "rotate-180"
              : ""
          }`}
        />
      </button>

      {isOpen &&
        !isDisabled && portalRoot && createPortal(
          <div ref={panelRef} style={{...position,zIndex:400}} className="fixed w-72 overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-800 dark:bg-slate-950">
            <div className="px-3 py-2">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                {copy.exportResults}
              </p>

              <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                {p6ExportRows(data.length, language, true)}
              </p>
            </div>

            <button
              type="button"
              onClick={
                exportExcel
              }
              className="flex w-full items-start gap-3 rounded-xl px-3 py-3 text-left transition hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
            >
              <div className="rounded-lg bg-emerald-100 p-2 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                <FileSpreadsheet className="h-4 w-4" />
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Excel
                </p>

                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                  {copy.xlsxDetails}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={
                exportCsv
              }
              className="flex w-full items-start gap-3 rounded-xl px-3 py-3 text-left transition hover:bg-sky-50 dark:hover:bg-sky-950/30"
            >
              <div className="rounded-lg bg-sky-100 p-2 text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                <FileText className="h-4 w-4" />
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  CSV
                </p>

                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                  {copy.csvDetails}
                </p>
              </div>
            </button>
            {extraFormats.map(format=><button key={format.label} type="button" className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-slate-900 hover:bg-slate-50 dark:text-white dark:hover:bg-slate-900" onClick={async()=>{setIsOpen(false);setFailure(null);try{await authorizeP6Export(exportPolicy);await format.onSelect();}catch(cause){setFailure({ cause });}}}><Download aria-hidden className="h-4 w-4"/>{format.label}</button>)}
          </div>, portalRoot
        )}
    </div>
  );
}
